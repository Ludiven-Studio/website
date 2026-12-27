// The rated matches' journal (Pétanque Game, Raphaël, 18/12: « tout comme recommandé »): what each phone said of a live
// rated match and how the server ruled it, kept 72 hours on the stats server, then deleted. It answers a player's claim
// and shows who leaves before the end; each end's score lives here only, for the rulings (ratedMatch.ts agreedScore).
// A SQLite file in rated-match's own volume, never in a backup; deleted rows are overwritten (secure_delete). No IP, no
// nick: the Unity player ids only, as the matches' table already holds them.

import { DatabaseSync } from 'node:sqlite';
import type { Score } from './ratedMatch.ts';

/** How long an event is kept. */
export const KEEP_MS = 72 * 3600_000;

export type Kind = 'start' | 'score' | 'score late' | 'end' | 'ruling' | 'lift' | 'claim';

/** How a phone's match may stop (Pétanque Game's LinkStop): the only stop names kept. */
export const STOPS = new Set([
	'OpponentLeft', 'SelfCut', 'Outage', 'TeamReplaced', 'TeamOtherGone', 'TeamAllCut', 'HostLeft', 'GameFull', 'GameClosed',
	'TeamComputerPlays', 'OverWon', 'OverLost', 'EndUnsure',
]);

export interface Event {
	at: number;
	session: string;
	player: string | null;
	kind: Kind;
	data: Record<string, unknown>;
}

export class Journal {
	readonly #db: DatabaseSync;

	/** readOnly: to read the journal beside the server (journal.ts), never writing it. */
	constructor(path: string, readOnly = false) {
		this.#db = new DatabaseSync(path, { readOnly });
		// Another process on the file for a moment (journal.ts reading it, a copy): waited for, else a score said then is lost,
		// and the match may be ruled on the one before (seen once on 26/12: « database is locked »).
		this.#db.exec('pragma busy_timeout = 2000');
		if (readOnly) return;
		this.#db.exec(`
			pragma secure_delete = on;
			create table if not exists events (
				id integer primary key,
				at integer not null,
				session text not null,
				player text,
				kind text not null,
				data text not null
			);
			create index if not exists events_session on events (session, kind);
			create index if not exists events_at on events (at);
		`);
	}

	add(e: Event): void {
		this.#db.prepare('insert into events (at, session, player, kind, data) values (?, ?, ?, ?, ?)')
			.run(e.at, e.session, e.player, e.kind, JSON.stringify(e.data));
	}

	/** Each player's last score report of the match: its latest end, as first reported (one end's report never changes, and
	 *  an older one coming late never replaces a newer). */
	scores(session: string): Map<string, Score> {
		const rows = this.#db.prepare(`select at, player, data from events where session = ? and kind = 'score' order by id`)
			.all(session) as { at: number; player: string; data: string }[];
		const kept = new Map<string, Score>();
		for (const r of rows) {
			const d = JSON.parse(r.data) as { end: number; me: number; them: number };
			const was = kept.get(r.player);
			if (!was || d.end > was.end) kept.set(r.player, { end: d.end, me: d.me, them: d.them, at: r.at });
		}
		return kept;
	}

	/** The latest end both phones reported alike, each by its first report of that end: `one`'s points, `two`'s, and when the
	 *  later of the two came. An end one phone reported alone, or the two told apart, never hides an agreement before it
	 *  (Codex, 18/12: a lone report of end 99 made the 6-3 agreed on end 9 vanish). */
	agreed(session: string, one: string, two: string): { end: number; one: number; two: number; at: number } | null {
		const rows = this.#db.prepare(`select at, player, data from events where session = ? and kind = 'score' and player in (?, ?)
			order by id`).all(session, one, two) as { at: number; player: string; data: string }[];
		const first = new Map<string, Score>();
		for (const r of rows) {
			const d = JSON.parse(r.data) as { end: number; me: number; them: number };
			const key = `${r.player}|${d.end}`;
			if (!first.has(key)) first.set(key, { end: d.end, me: d.me, them: d.them, at: r.at });
		}
		let best: { end: number; one: number; two: number; at: number } | null = null;
		for (const [key, a] of first) {
			if (!key.startsWith(one + '|')) continue;
			const b = first.get(`${two}|${a.end}`);
			if (b && a.me === b.them && a.them === b.me && (!best || a.end > best.end)) {
				best = { end: a.end, one: a.me, two: b.me, at: Math.max(a.at, b.at) };
			}
		}
		return best;
	}

	/** Matches both phones reported the same score of, the later report older than `before`, with no word and no ruling
	 *  yet: those the silence rule may rule (ratedMatch.ts bySilence), oldest first. Reports that disagree, or of one phone
	 *  only (an older version on the other side), are passed over, never holding the sweep's places (Codex, 18/12). */
	silent(before: number, limit: number): string[] {
		const candidates = this.#db.prepare(`
			select session, min(player) as a, max(player) as b from events s where kind = 'score'
			group by session
			having max(at) < ? and count(distinct player) = 2
				and not exists (select 1 from events e where e.session = s.session and e.kind in ('end', 'ruling'))
			order by max(at)`).all(before) as { session: string; a: string; b: string }[];
		const due: string[] = [];
		for (const c of candidates) {
			if (this.agreed(c.session, c.a, c.b)) due.push(c.session);
			if (due.length >= limit) break;
		}
		return due;
	}

	/** Whether the match has an event of that kind. */
	has(session: string, kind: Kind): boolean {
		return this.#db.prepare('select 1 from events where session = ? and kind = ? limit 1').get(session, kind) !== undefined;
	}

	/** Everything kept of one match, in order; with `now`, nothing past KEEP_MS (a purge that has not run yet). */
	session(session: string, now?: number): Event[] {
		const from = now === undefined ? 0 : now - KEEP_MS;
		return (this.#db.prepare('select at, session, player, kind, data from events where session = ? and at >= ? order by id').all(session, from) as
			{ at: number; session: string; player: string | null; kind: Kind; data: string }[])
			.map((r) => ({ ...r, data: JSON.parse(r.data) }));
	}

	/** The players whose abandon a ruling counted since `since`, most first; an abandon lifted since (their own connection
	 *  failed, said late) is left out. */
	deserters(since: number): { player: string; abandons: number; last: number }[] {
		return this.#db.prepare(`
			select player, count(*) as abandons, max(at) as last from events r
			where kind = 'ruling' and player is not null and at >= ?
				and not exists (select 1 from events l where l.session = r.session and l.kind = 'lift' and l.player = r.player)
			group by player order by abandons desc, last desc`).all(since) as { player: string; abandons: number; last: number }[];
	}

	/** Deletes what is older than KEEP_MS; how many events went. */
	purge(now: number): number {
		return Number(this.#db.prepare('delete from events where at < ?').run(now - KEEP_MS).changes);
	}

	/** A deleted account: every event of it goes at once. Its id is only ever an event's player, never in its data. */
	forget(player: string): number {
		return Number(this.#db.prepare('delete from events where player = ?').run(player).changes);
	}

	close(): void {
		this.#db.close();
	}
}

/** The journal at `path`, or null when it cannot be opened: the matches are then ruled on their words alone. */
export function openJournal(path: string, now: number): Journal | null {
	let j: Journal | null = null;
	try {
		j = new Journal(path);
		j.purge(now);
		return j;
	} catch (e) {
		console.error('rated journal', e instanceof Error ? e.message : e);
		try {
			j?.close();
		} catch {
			// already unusable
		}
		return null;
	}
}

/** The optional facts a phone adds (1.0.34): its version, how its match stopped (LinkStop's name) and how many seconds
 *  before its word the link was cut. Anything else, or of another shape, is left out: no free text reaches the journal. */
export function factsOf(b: Record<string, unknown>): Record<string, unknown> {
	const f: Record<string, unknown> = {};
	if (typeof b.version === 'string' && /^[0-9]{1,2}\.[0-9]{1,3}\.[0-9]{1,4}(-(beta|dev))?$/.test(b.version)) f.version = b.version;
	if (typeof b.stop === 'string' && STOPS.has(b.stop)) f.stop = b.stop;
	if (Number.isInteger(b.cutS) && (b.cutS as number) >= 0 && (b.cutS as number) <= 86_400) f.cutS = b.cutS;
	return f;
}
