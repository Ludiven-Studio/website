// The rated matches' journal (Pétanque Game, Raphaël, 18/12: « tout comme recommandé »): what each phone said of a live
// rated match and how the server ruled it, kept 72 hours on the stats server, then deleted. It answers a player's claim
// and shows who leaves before the end; each end's score lives here only, for the rulings (ratedMatch.ts agreedScore).
// A SQLite file in rated-match's own volume, never in a backup; deleted rows are overwritten (secure_delete). No IP, no
// nick: the Unity player ids only, as the matches' table already holds them.

import { DatabaseSync } from 'node:sqlite';
import type { Score } from './ratedMatch.ts';

/** How long an event is kept. */
export const KEEP_MS = 72 * 3600_000;

export type Kind = 'start' | 'score' | 'score late' | 'end' | 'ruling' | 'claim';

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

	/** Matches both phones reported the same score of, the later report older than `before`, with no word and no ruling
	 *  yet: those the silence rule may rule (ratedMatch.ts bySilence), oldest first. Reports that disagree, or of one phone
	 *  only (an older version on the other side), never hold the sweep's places. */
	silent(before: number, limit: number): string[] {
		const candidates = (this.#db.prepare(`
			select session from events s where kind = 'score'
			group by session
			having max(at) < ?
				and not exists (select 1 from events e where e.session = s.session and e.kind in ('end', 'ruling'))
			order by max(at) limit 500`).all(before) as { session: string }[]).map((r) => r.session);
		const due: string[] = [];
		for (const session of candidates) {
			const [a, b, more] = [...this.scores(session).values()];
			if (a && b && !more && a.end === b.end && a.me === b.them && a.them === b.me) due.push(session);
			if (due.length >= limit) break;
		}
		return due;
	}

	/** Everything kept of one match, in order. */
	session(session: string): Event[] {
		return (this.#db.prepare('select at, session, player, kind, data from events where session = ? order by id').all(session) as
			{ at: number; session: string; player: string | null; kind: Kind; data: string }[])
			.map((r) => ({ ...r, data: JSON.parse(r.data) }));
	}

	/** The players whose abandon a ruling counted since `since`, most first. */
	deserters(since: number): { player: string; abandons: number; last: number }[] {
		return this.#db.prepare(`
			select player, count(*) as abandons, max(at) as last from events
			where kind = 'ruling' and player is not null and at >= ?
			group by player order by abandons desc, last desc`).all(since) as { player: string; abandons: number; last: number }[];
	}

	/** Deletes what is older than KEEP_MS; how many events went. */
	purge(now: number): number {
		return Number(this.#db.prepare('delete from events where at < ?').run(now - KEEP_MS).changes);
	}

	/** A deleted account: every event it said, and every event naming it, goes at once. */
	forget(player: string): number {
		return Number(this.#db.prepare('delete from events where player = ? or instr(data, ?) > 0').run(player, JSON.stringify(player)).changes);
	}

	close(): void {
		this.#db.close();
	}
}

/** The journal at `path`, or null when it cannot be opened: the matches are then ruled on their words alone. */
export function openJournal(path: string, now: number): Journal | null {
	try {
		const j = new Journal(path);
		j.purge(now);
		return j;
	} catch (e) {
		console.error('rated journal', e instanceof Error ? e.message : e);
		return null;
	}
}

/** The optional facts a phone adds (1.0.34): its version, how its match stopped (LinkStop's name) and how many seconds
 *  before its word the link was cut. Anything else is left out. */
export function factsOf(b: Record<string, unknown>): Record<string, unknown> {
	const f: Record<string, unknown> = {};
	if (typeof b.version === 'string' && /^[0-9][0-9A-Za-z.-]{0,23}$/.test(b.version)) f.version = b.version;
	if (typeof b.stop === 'string' && /^[A-Za-z]{1,24}$/.test(b.stop)) f.stop = b.stop;
	if (Number.isInteger(b.cutS) && (b.cutS as number) >= 0 && (b.cutS as number) <= 86_400) f.cutS = b.cutS;
	return f;
}
