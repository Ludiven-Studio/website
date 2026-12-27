// rated-match — Pétanque Game's rated online matches ruled by the server (docs/classement-serveur.md in the game's repo;
// Raphaël, 15/12): each phone says a rated match started and how it ended; the server applies the rating to both and
// writes both ranking lines, so a player who leaves while losing takes the loss even if they never open the game again.
// Players are known by their Unity player id, proved by their Unity access token.
//
// POST header x-unity-token, body { action, ... }:
//   start { session, mode, other, tally, theirs, nick, version? }   -> { ok }   mode 'short' | 'classic'; tally { rating,
//                                       games, wins, losses, best } of this player in that mode; theirs: the other's rating as
//                                       read from their kit; sent as the other's kit comes (Rating.Begin)
//   end   { session, word, how?, ends?, me?, them?, version?, stop?, cutS? }   -> { ok, ruled }   word 'won' | 'lost' |
//                                       'void', as this phone ended it; how 'played' | 'left' | 'closed' | 'cut' | 'gone' |
//                                       'unsure' | 'conceded' (fair play; « conceded »: one side gave the match up, 1.0.36);
//                                       ends, me, them: the last score it saw, as `score`; ruled: the match
//                                       is ruled, now or before (a repeat after a lost reply says so too)
//   score { session, end, me, them }    -> { ok }   after each end (1.0.34): the end's number, this player's points and the
//                                       other's; only a later end replaces the last kept. The server rules from it only when
//                                       both phones' last reports are of one end and agree (ratedMatch.ts agreedScore)
// What each phone says of a match and how the server rules it go to the match's journal, kept 72 hours on the stats
// server and then deleted (_shared/ratedJournal.ts, the file RATED_JOURNAL); the scores live there only. version, stop
// (how the phone's match stopped) and cutS (seconds from the cut to the word) are kept there and nowhere else.
//   mine  { sessions? }                 -> { ratings: { short?, classic? }, pending, fairPlay: { abandons, closedUntil },
//                                       owed: [{ session, coins, nick }], ruled: [{ session, result }] }   the tallies the
//                                       server keeps, this player's matches not ruled yet, their abandons of the week, the
//                                       coins owed to them, and how each of the sessions asked (ten at most: those the phone
//                                       showed « à confirmer ») was ruled for this player, 'won' | 'lost' | 'void'; a session
//                                       ruled without them, or not ruled yet, is left out
//   claim { session }                   -> { ok }   the coins owed for that match credited by the phone: never owed again
//   forget {}                           -> { ok, hidden, finishes }   the account is being deleted: its ratings and lines to write again
//                                       deleted, its id and nick out of the matches kept (rated_forget), its ranking lines
//                                       made nameless and marked gone, as the phone's own deletion writes them; hidden false
//                                       when Unity did not take one (the phone writes them too). Safe to ask again. The
//                                       request is filed (account_erase_ask): 15 min on, the sweep deletes what Unity and
//                                       our tables still keep of the player, should the phone stop (_shared/accountErase.ts):
//                                       finishes true says so, and the phone may then forget the account at once
// POST header x-cron-key, body { action: 'sweep' }   -> { ok, finished }   pg_cron, every 2 minutes: the matches due and
//                                       up to three deletions due
// While rated play is closed to a player (fair play), their start answers 409 and the match counts for nobody. A deleted
// account's start answers 410, and no line of it is written again (M38, M41: its hash is kept 30 days).
// A call first rules the matches due (a word alone two or five minutes old, an agreed score with no word half an hour old,
// or nothing said in a day: ratedMatch.ts) and writes
// again the ranking lines Unity did not take, and those of matches ruled AGAIN_MS ago over the figure each phone wrote at
// its end (rated_board_again), at most every SWEEP_MS per worker.
//
// Deploy:  supabase functions deploy rated-match --no-verify-jwt, on the stats server as matchmaker (Raphaël's sentence)
// Tables:  migrations/20261216090000_rated_matches.sql, 20261216170000_rated_harden.sql, 20261216180000_rated_disputes.sql,
//          20261216190000_rated_fairplay.sql, 20261217160000_rated_uncap.sql, 20261217170000_rated_disputes_cuts.sql,
//          20261217180000_rated_void_yields.sql, 20261217200000_rated_board_again.sql, 20261217210000_rated_ahead.sql,
//          20261218090000_rated_forget.sql, 20261218100000_rated_apply_players.sql, 20261218120000_account_erase.sql,
//          20261218130000_rated_alone_first.sql, 20261218170000_rated_scores.sql, 20261227020000_account_erase_open_first.sql,
//          applied first
// Tests:   supabase/tests/rated_*_test.sql, account_erase_test.sql and rated_apply_race.sh, on a throwaway Postgres;
//          _shared/ratedJournal_test.ts
// Journal: RATED_JOURNAL, default /data/rated-journal.sqlite (the container's own volume); read with journal.ts
// Secrets: UNITY_PROJECT_ID, UNITY_ENVIRONMENT_ID, UNITY_SERVICE_KEY_ID, UNITY_SERVICE_SECRET (async-game's env file; the
//          service account with the roles accountErase.ts names), RATED_CRON_KEY (also in the vault as « rated_cron_key »);
//          GAME_DB_PASSWORD where it asks Postgres directly (_shared/openDb.ts)

import { createRemoteJWKSet, jwtVerify } from 'jsr:@panva/jose@6.1.0';
import { readBody } from '../_shared/asyncGames.ts';
import { inDoubt } from '../_shared/gameDb.ts';
import { openDb } from '../_shared/openDb.ts';
import {
	adminAuth, ERASE_DELAY_S, ERASE_PER_CALL, ERASE_PER_SWEEP, eraseCalls, eraseOne, erasedBy, type EraseStep, sameSecret,
} from '../_shared/accountErase.ts';
import {
	ABANDON_WINDOW_MS, abandoner, abandonLifted, agreedScore, AGAIN_MS, againLines, askedSessions, BOARDS, BOTH_SILENT_MS, CLEAR_MS, COMP_COINS,
	decide, disputed, fairPlay, type How, isGone, isHow, isMode, isPlayer, isSession, isWord, LAST_BOARD, type Match, MAX_RATING, type Mode,
	parseScore, parseTally, resultFor, results, ruling, type Score, scoresDiffer, seeds, type Side, STALE_MS, type Tally, TARGET, type Word,
} from '../_shared/ratedMatch.ts';
import { factsOf, type Journal, type Kind, openJournal } from '../_shared/ratedJournal.ts';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-unity-token',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const env = (name: string): string => Deno.env.get(name) ?? '';

const db = openDb(env);

const JOURNAL = env('RATED_JOURNAL') || '/data/rated-journal.sqlite';
let journalOpen: Journal | null = openJournal(JOURNAL, Date.now());
let journalTried = Date.now();

/** The matches' journal, opened again at most every minute while it cannot be: meanwhile the matches are ruled on their
 *  words alone, and each sweep says so in the log. */
function journal(): Journal | null {
	if (!journalOpen && Date.now() - journalTried >= 60_000) {
		journalTried = Date.now();
		journalOpen = openJournal(JOURNAL, journalTried);
	}
	return journalOpen;
}

/** One event in the journal; a failure there never fails the call. */
function note(session: string, player: string | null, kind: Kind, data: Record<string, unknown>, now: number): void {
	try {
		journal()?.add({ at: now, session, player, kind, data });
	} catch (e) {
		console.error('rated journal', e instanceof Error ? e.message : e);
	}
}

/** Each player's last score report of a match, from the journal; none while it cannot be opened. A read that fails
 *  throws: the match then waits rather than be ruled as if no score were said (Codex, 18/12). */
function scoresOf(session: string): Map<string, Score> {
	return journal()?.scores(session) ?? new Map();
}

/** The calls on one match, one after the other: a score, a word and a ruling never interleave at an await, so a ruling
 *  sees every report taken before it, and none taken after it counts (Codex, 18/12). */
const queues = new Map<string, Promise<void>>();

async function locked<T>(session: string, fn: () => Promise<T>): Promise<T> {
	const before = queues.get(session) ?? Promise.resolve();
	let release!: () => void;
	const mine = new Promise<void>((r) => (release = r));
	const chain = before.then(() => mine);
	queues.set(session, chain);
	await before;
	try {
		return await fn();
	} finally {
		release();
		if (queues.get(session) === chain) queues.delete(session);
	}
}

/** The winner of a ruled match as a side, for the journal: never an id. */
const sideOf = (r: Row, winner: string | null): 'one' | 'two' | null => winner === null ? null : winner === r.one_player ? 'one' : 'two';

const ISSUER = 'https://player-auth.services.api.unity.com';
const JWKS = createRemoteJWKSet(new URL(ISSUER + '/.well-known/jwks.json'));

/** The Unity player id of a valid, unexpired token of this project (and environment), else null. As matchmaker. */
async function playerOf(token: string): Promise<string | null> {
	if (!token) return null;
	try {
		const { payload } = await jwtVerify(token, JWKS, { issuer: ISSUER, algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'project_id'] });
		if (payload.project_id !== env('UNITY_PROJECT_ID')) return null;
		const envId = payload.env_id ?? payload.environment_id;
		if (envId !== undefined && envId !== env('UNITY_ENVIRONMENT_ID')) return null;
		return typeof payload.sub === 'string' && payload.sub.length > 0 ? payload.sub : null;
	} catch (e) {
		console.warn('token refused', e instanceof Error ? e.message : e);
		return null;
	}
}

class Refused extends Error {
	constructor(message: string, readonly status = 400) {
		super(message);
	}
}

const must = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
	if (r.error) throw new Error(what + ': ' + r.error.message);
	return r.data;
};

/** At most CALLS calls a player per WINDOW_MS, per worker: a match's start and end and a launch's read fit well under it. */
const CALLS = 10, WINDOW_MS = 60_000;
/** Rated matches of one player not ruled yet: a phone has one at a time, a few more while reports wait in its queue. */
const OPEN_MAX = 5;
/** The sweep runs at most this often per worker: a call then costs one query or two, not the sweep's. */
const SWEEP_MS = 30_000;
let swept = 0;
const calls = new Map<string, { since: number; n: number }>();

function tooMany(player: string, now: number): boolean {
	const c = calls.get(player);
	if (!c || now - c.since >= WINDOW_MS) {
		if (calls.size > 10_000) for (const [k, v] of calls) if (now - v.since >= WINDOW_MS) calls.delete(k);
		calls.set(player, { since: now, n: 1 });
		return false;
	}
	return ++c.n > CALLS;
}

// --- Unity's rankings, written with the service account (checked on 15/12: any player's line, the latest kept) ---

let service: { token: string; until: number } | null = null;

async function serviceToken(): Promise<string> {
	if (service && Date.now() < service.until) return service.token;
	const url = `https://services.api.unity.com/auth/v2/token-exchange?projectId=${env('UNITY_PROJECT_ID')}&environmentId=${env('UNITY_ENVIRONMENT_ID')}`;
	const basic = btoa(`${env('UNITY_SERVICE_KEY_ID')}:${env('UNITY_SERVICE_SECRET')}`);
	const res = await fetch(url, { method: 'POST', headers: { Authorization: `Basic ${basic}` } });
	if (!res.ok) throw new Error('token exchange ' + res.status);
	const token = String((await res.json()).accessToken ?? '');
	if (!token) throw new Error('token exchange: no token');
	service = { token, until: Date.now() + 30 * 60_000 };
	return token;
}

/** The player's line on one ranking, with their nick as the phone writes it; gone, nameless and marked as a deleted
 *  account's, which no ranking shows. False when Unity did not take it. */
async function writeLine(board: string, player: string, rating: number, nick: string, gone = false): Promise<boolean> {
	try {
		// A deleted account's line is never written again (M38); the sweep deletes the lines a write in flight left.
		if (!gone && await isErased(player)) return true;
		const url = `https://leaderboards.services.api.unity.com/v1/projects/${env('UNITY_PROJECT_ID')}/leaderboards/${board}/scores/players/${player}`;
		const res = await fetch(url, {
			method: 'POST',
			headers: { Authorization: `Bearer ${await serviceToken()}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ score: rating, metadata: gone ? { nick: '', gone: '1' } : { nick } }),
		});
		if (res.status === 401) service = null;
		if (!res.ok) console.warn('ranking', board, res.status);
		return res.ok;
	} catch (e) {
		console.warn('ranking', board, e instanceof Error ? e.message : e);
		return false;
	}
}

// --- The matches ---

interface Row {
	session: string;
	mode: Mode;
	started_at: string;
	one_player: string;
	other: string;
	one_tally: Tally;
	one_theirs: number;
	one_nick: string;
	one_word: Word | null;
	one_word_at: string | null;
	one_how: How | null;
	two_player: string | null;
	two_tally: Tally | null;
	two_theirs: number | null;
	two_nick: string;
	two_word: Word | null;
	two_word_at: string | null;
	two_how: How | null;
	ruled_at: string | null;
	winner: string | null;
	abandoned_by: string | null;
	comp_to: string | null;
	comp_claimed_at: string | null;
}

const ms = (t: string | null): number | null => (t ? Date.parse(t) : null);

/** The match as the rules read it: its row, each side's last score report from the journal, and the latest end both
 *  reported alike, read from the whole history (ratedJournal.ts agreed). */
function matchOf(r: Row, scores = scoresOf(r.session)): Match {
	const j = journal();
	const one: Side = {
		player: r.one_player, tally: r.one_tally, theirs: r.one_theirs, word: r.one_word, wordAt: ms(r.one_word_at), how: r.one_how,
		score: scores.get(r.one_player) ?? null,
	};
	const two: Side | null = r.two_player && r.two_tally
		? {
			player: r.two_player, tally: r.two_tally, theirs: r.two_theirs ?? 0, word: r.two_word, wordAt: ms(r.two_word_at), how: r.two_how,
			score: scores.get(r.two_player) ?? null,
		}
		: null;
	const agreed = j && r.two_player ? j.agreed(r.session, r.one_player, r.two_player) : null;
	return { startedAt: Date.parse(r.started_at), one, two, other: r.other, target: TARGET[r.mode], agreed };
}

/** The matches as last read, so that a score after each end reads nothing. This process alone writes them, and the calls on
 *  one match run one after the other (locked): each write here goes through `writing`, which drops the row; a deletion
 *  (`deleting`) drops them all; a ruling that finds its match moved (rated_apply's « retry ») reads it again. A write whose
 *  answer never came may still be carried out, nobody knows when: its match is never kept again, nor any for a while after a
 *  deletion's. Kept ROW_MS at most, for a row changed by hand in the database. */
const lastRead = new Map<string, { row: Row; at: number }>();
const ROW_MS = 10 * 60_000, ROWS_MAX = 5_000;
/** The matches with a write in doubt, read each time from then on; `nothingBefore`: until when none is kept, after a deletion's. */
const unsure = new Set<string>();
let nothingBefore = 0;
/** The reads under way: a row asked for before a write or a deletion, and come after it, is not kept. */
const reading = new Set<{ session: string; stale: boolean }>();

type Written = { error: { message: string; code?: string } | null };

async function writing<T extends Written>(session: string, write: () => PromiseLike<T>): Promise<T> {
	const drop = () => {
		for (const r of reading) if (r.session === session) r.stale = true;
		lastRead.delete(session);
	};
	drop();
	const r = await write();
	drop();
	if (inDoubt(r.error)) {
		if (unsure.size >= 10_000) unsure.delete(unsure.values().next().value!);
		unsure.add(session);
	}
	return r;
}

async function deleting<T extends Written>(write: () => PromiseLike<T>): Promise<T> {
	const drop = () => {
		for (const r of reading) r.stale = true;
		lastRead.clear();
	};
	drop();
	const r = await write();
	drop();
	if (inDoubt(r.error)) nothingBefore = Date.now() + ROW_MS;
	return r;
}

async function readMatch(session: string): Promise<Row | undefined> {
	const now = Date.now(), had = lastRead.get(session);
	if (had && now - had.at < ROW_MS) return had.row;
	const read = { session, stale: false };
	reading.add(read);
	let row: Row | undefined;
	try {
		row = (must(await db.from('rated_matches').select('*').eq('session', session), 'read') as Row[])[0];
	} finally {
		reading.delete(read);
	}
	lastRead.delete(session);
	if (row && !read.stale && nothingBefore <= now && !unsure.has(session)) {
		if (lastRead.size >= ROWS_MAX) lastRead.delete(lastRead.keys().next().value!);
		lastRead.set(session, { row, at: now });
	}
	return row;
}

/** Rules a match when it is due: its ruling, both ratings and the claim in one transaction (rated_apply),
 *  tried again when a rating or the match moved meanwhile; then the ranking lines. True once it is ruled, now or before. */
async function rule(session: string, now: number): Promise<boolean> {
	for (let attempt = 0; attempt < 3; attempt++) {
		const r = await readMatch(session);
		if (!r) return false;
		if (r.ruled_at) {
			// Ruled with no note here (a note lost, the process stopped): said once, so the sweep passes it by from now on.
			const j = journal();
			if (j && !j.has(session, 'ruling')) {
				note(session, r.abandoned_by, 'ruling', { winner: sideOf(r, r.winner), by: 'recovered' }, Date.parse(r.ruled_at));
			}
			return true;
		}
		const m = matchOf(r);
		const decided = decide(m, now);
		if (decided === undefined) return false;
		const winner = decided.winner;
		const players = m.two ? [m.one.player, m.two.player] : [m.one.player];
		const kept = must(await db.from('ratings').select('player, rating, games, wins, losses, best').eq('mode', r.mode)
			.in('player', players), 'ratings') as (Tally & { player: string })[];
		const held = new Map(kept.map((k) => [k.player, { rating: k.rating, games: k.games, wins: k.wins, losses: k.losses, best: k.best }]));
		const firsts = await firstStarts(r.mode, players.filter((p) => !held.has(p) && !isGone(p)));
		const rows = (winner !== null && m.two ? results(m, winner, held, firsts) : seeds(m, held, firsts)).map(({ player, tally }) => ({
			player, ...tally, nick: player === r.one_player ? r.one_nick : r.two_nick, from_games: held.get(player)?.games ?? null,
		}));
		const left = abandoner(m, winner, decided.by);
		const said = must(await writing(session, () => db.rpc('rated_apply', {
			p_session: session, p_winner: winner, p_at: new Date(now).toISOString(),
			p_words: { one: r.one_word, two: r.two_word, one_player: r.one_player, two_player: r.two_player }, p_rows: rows, p_abandon: left,
		})), 'apply') as string;
		if (said === 'retry') continue;
		if (said === 'ruled') {
			// Counted for nobody, and against both in rated_disputes, which the fair-play pass reads (Raphaël's B3, 16/12): the
			// flag ratedMatch.ts computes, so the view never has to follow its rules in SQL. A failed write leaves it null, and
			// the view then reads the match by the rules of before.
			const flagged = disputed(m);
			// The abandon is the event's player, so the journal's deserters read it (journal.ts deserters); the winner as a side.
			// Noted first: a lost reply below leaves the journal right.
			const agreed = agreedScore(m);
			note(session, left, 'ruling', {
				winner: sideOf(r, winner), by: decided.by, abandon: left !== null, disputed: flagged, scoresDiffer: scoresDiffer(m),
				score: agreed && { end: agreed.end, one: agreed.one, two: agreed.two },
			}, now);
			if (flagged) console.warn('rated-match dispute');
			const mark = await writing(session, () => db.from('rated_matches').update({ disputed: flagged }).eq('session', session));
			if (mark.error) console.error('rated-match dispute flag', mark.error.message);
			const held = new Set([...kept.map((k) => k.player), ...rows.map((x) => x.player)]);
			// Unity's lines after the match's lock is let go: the other phone's call never waits for them (Codex, 18/12).
			afterRuling(r, againLines(m, held), rows.map((x) => x.player), now).catch((e) =>
				console.error('rated-match after', e instanceof Error ? e.message : e));
		}
		return true;
	}
	return false;
}

/** A ruling's ranking lines: written again later, and now for each player whose rating moved. */
async function afterRuling(r: Row, lines: { player: string; rating: number | null }[], moved: string[], now: number): Promise<void> {
	await again(r.mode, lines.map((a) => ({ ...a, nick: a.player === r.one_player ? r.one_nick : r.two_nick })), now);
	for (const player of moved) {
		try {
			await syncLine(player, r.mode);
		} catch (e) {
			// Left unsynced: the sweep writes it again.
			console.error('rated-match line', e instanceof Error ? e.message : e);
		}
	}
}

/** Writes a player's ranking lines from the rating the server keeps, if Unity may not show it yet: the mode's board,
 *  and the board older versions read when this mode moved last. Marked done only for the rating written. */
async function syncLine(player: string, mode: Mode): Promise<void> {
	const rows = must(await db.from('ratings').select('mode, rating, games, nick, updated_at, board_synced').eq('player', player), 'line') as
		{ mode: Mode; rating: number; games: number; nick: string; updated_at: string; board_synced: boolean }[];
	const row = rows.find((x) => x.mode === mode);
	if (!row || row.board_synced) return;
	const newest = rows.every((x) => Date.parse(x.updated_at) <= Date.parse(row.updated_at));
	const ok = await writeLine(BOARDS[mode], player, row.rating, row.nick) && (!newest || await writeLine(LAST_BOARD, player, row.rating, row.nick));
	if (ok) must(await db.from('ratings').update({ board_synced: true }).eq('player', player).eq('mode', mode).eq('games', row.games), 'synced');
}

/** Lines to write again AGAIN_MS from now (rated_board_again); a failure only leaves the phone's figure up longer. */
async function again(mode: Mode, lines: { player: string; rating: number | null; nick: string }[], now: number): Promise<void> {
	if (lines.length === 0) return;
	const due_at = new Date(now + AGAIN_MS).toISOString();
	const r = await db.from('rated_board_again').upsert(lines.map((l) => ({ ...l, mode, due_at, tries: 0 })), { onConflict: 'player,mode' });
	if (r.error) console.error('rated-match again', r.error.message);
}

/** Writes a line again as the server keeps it (or as the phone said it at the start, for a player it keeps none of); done
 *  once Unity took it, else tried again five minutes on, five times at most. */
async function writeAgain(e: { player: string; mode: Mode; rating: number | null; nick: string; tries: number }, now: number): Promise<void> {
	const rows = must(await db.from('ratings').select('mode, rating, nick, updated_at').eq('player', e.player), 'again line') as
		{ mode: Mode; rating: number; nick: string; updated_at: string }[];
	const row = rows.find((x) => x.mode === e.mode);
	const rating = row?.rating ?? e.rating;
	// Only the line read as due: one asked again since, at the player's next ruling, has its own time and stays.
	const due = new Date(now).toISOString();
	const done = () => db.from('rated_board_again').delete().eq('player', e.player).eq('mode', e.mode).lte('due_at', due);
	// Forgotten after this line was asked (a ruling ending as the account was deleted): in no match any more.
	if (rating === null || (!row && !await inMatches(e.player))) {
		must(await done(), 'again none');
		return;
	}
	const nick = row?.nick ?? e.nick;
	const newest = !row || rows.every((x) => Date.parse(x.updated_at) <= Date.parse(row.updated_at));
	const ok = await writeLine(BOARDS[e.mode], e.player, rating, nick) && (!newest || await writeLine(LAST_BOARD, e.player, rating, nick));
	if (ok || e.tries + 1 >= 5) must(await done(), 'again done');
	else must(await db.from('rated_board_again').update({ tries: e.tries + 1, due_at: new Date(now + 5 * 60_000).toISOString() })
		.eq('player', e.player).eq('mode', e.mode).lte('due_at', due), 'again retry');
}

/** The matches due, oldest first: a word alone two minutes old (ruling() then says whether its wait is over), an agreed
 *  score with no word half an hour old (from the journal), or a day without any word. Only those, so matches still played or
 *  still waiting for a word never hold the sweep's places. Then the ranking lines Unity did not take, and the journal's
 *  events past 72 hours. */
async function sweep(now: number, erase = ERASE_PER_CALL): Promise<number> {
	if (now - swept < SWEEP_MS) return 0;
	swept = now;
	// The journal's 72 hours first, whatever else fails.
	let silent: string[] = [];
	try {
		const j = journal();
		if (!j) console.error('rated journal: not open, the matches are ruled on their words alone');
		j?.purge(now);
		silent = j?.silent(now - BOTH_SILENT_MS, 20) ?? [];
	} catch (e) {
		console.error('rated journal', e instanceof Error ? e.message : e);
	}
	const alone = new Date(now - CLEAR_MS).toISOString(), stale = new Date(now - STALE_MS).toISOString();
	const due = must(await db.from('rated_matches').select('session').is('ruled_at', null)
		.or(`one_word_at.lt."${alone}",two_word_at.lt."${alone}",and(started_at.lt."${stale}",one_word_at.is.null,two_word_at.is.null)`)
		.order('started_at').limit(20), 'sweep') as { session: string }[];
	for (const session of new Set([...due.map((d) => d.session), ...silent])) {
		try {
			await locked(session, () => rule(session, now));
		} catch (e) {
			console.error('rated-match sweep', e instanceof Error ? e.message : e);
		}
	}
	const unsynced = must(await db.from('ratings').select('player, mode').eq('board_synced', false).order('updated_at').limit(10), 'unsynced') as
		{ player: string; mode: Mode }[];
	for (const { player, mode } of unsynced) {
		try {
			await syncLine(player, mode);
		} catch (e) {
			console.error('rated-match lines', e instanceof Error ? e.message : e);
		}
	}
	const lines = must(await db.from('rated_board_again').select('player, mode, rating, nick, tries').lte('due_at', new Date(now).toISOString())
		.order('due_at').limit(10), 'again due') as { player: string; mode: Mode; rating: number | null; nick: string; tries: number }[];
	for (const e of lines) {
		try {
			await writeAgain(e, now);
		} catch (x) {
			console.error('rated-match again', x instanceof Error ? x.message : x);
		}
	}
	try {
		return await eraseDue(erase);
	} catch (x) {
		console.error('rated-match erase', x instanceof Error ? x.message : x);
		return 0;
	}
}

// --- A deleted account, finished here should the phone stop (_shared/accountErase.ts) ---

/** Whether this player's account was deleted in the last 30 days. */
async function isErased(player: string): Promise<boolean> {
	return must(await db.rpc('account_erased_has', { p_player: player }), 'erased') === true;
}

/** One step of a deletion: Unity's Admin calls, with the service account, or our tables. Never logs the player. */
async function eraseStep(player: string, step: EraseStep): Promise<boolean> {
	if (step === 'tables') {
		must(await deleting(() => db.rpc('account_erase_tables', { p_player: player })), 'erase tables');
		// Again here, should the phone's forget have stopped before the journal; not done while the journal cannot be opened
		// (Codex, 18/12): its file may still hold the player.
		const j = journal();
		if (!j) return false;
		try {
			j.forget(player);
		} catch (e) {
			console.error('rated journal', e instanceof Error ? e.message : e);
			return false;
		}
		return true;
	}
	const auth = adminAuth(env('UNITY_SERVICE_KEY_ID'), env('UNITY_SERVICE_SECRET'));
	for (const url of eraseCalls(step, env('UNITY_PROJECT_ID'), env('UNITY_ENVIRONMENT_ID'), player)) {
		const res = await fetch(url, { method: 'DELETE', headers: { Authorization: auth } });
		await res.body?.cancel();
		if (!erasedBy(res.status)) {
			console.warn('erase', step, res.status);
			return false;
		}
	}
	return true;
}

/** Runs up to `limit` deletions due; each taken pushes its next try back first, so a failure waits on its own. */
async function eraseDue(limit: number): Promise<number> {
	const due = must(await db.rpc('account_erase_due', { p_limit: limit }), 'erase due') as { player: string; done: string[] }[];
	let finished = 0;
	for (const { player, done } of due) {
		const mark = async (step: EraseStep) =>
			must(await db.rpc('account_erase_step', { p_player: player, p_step: step }), 'erase step') === true;
		if (await eraseOne(done ?? [], (step) => eraseStep(player, step), mark)) finished++;
	}
	return finished;
}

const nickOf = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 40) : '');

async function start(player: string, b: Record<string, unknown>): Promise<Response> {
	const tally = parseTally(b.tally);
	const theirs = b.theirs;
	if (!isSession(b.session) || !isMode(b.mode) || !isPlayer(b.other) || b.other === player || !tally ||
		!Number.isInteger(theirs) || (theirs as number) < 0 || (theirs as number) > MAX_RATING) throw new Refused('bad start');
	const nick = nickOf(b.nick);
	// 410: a deleted account is in no match again (M41); the phone drops it.
	if (await isErased(player)) throw new Refused('account deleted', 410);
	// 409: the phone drops it; the match then counts for nobody (one start alone).
	if ((await fairPlayOf(player, Date.now())).closedUntil) throw new Refused('rated play closed', 409);
	for (let attempt = 0; attempt < 2; attempt++) {
		const r = await readMatch(b.session);
		if (!r) {
			// Ruled and purged already: a start sent again so late is no new match.
			if (await seen(b.session)) return json({ ok: true });
			if (await openOf(player) >= OPEN_MAX) throw new Refused('too many open matches', 429);
			const ins = await writing(b.session, () => db.from('rated_matches').insert({
				session: b.session, mode: b.mode, one_player: player, other: b.other, one_tally: tally, one_theirs: theirs, one_nick: nick,
			}));
			if (!ins.error) {
				note(b.session, player, 'start', { mode: b.mode, side: 'one', ...factsOf(b) }, Date.now());
				return json({ ok: true });
			}
			// Only the other phone's start come in between tries again: any other failure is a 500, and the phone sends its start
			// again, where a 409 drops the match (a database that takes no write, Codex, 27/12).
			if (ins.error.code !== '23505') throw new Error('first start: ' + ins.error.message);
			continue;
		}
		if (r.one_player === player || r.two_player === player) return json({ ok: true });
		// Ruled already, or due before this start came (counted for nobody: it came too late), so no second side joins it.
		if (r.ruled_at || await rule(b.session, Date.now())) return json({ ok: true });
		if (r.two_player || r.other !== player || b.other !== r.one_player || r.mode !== b.mode) throw new Refused('not this match', 409);
		const joined = must(await writing(r.session, () => db.from('rated_matches')
			.update({ two_player: player, two_tally: tally, two_theirs: theirs, two_nick: nick })
			.eq('session', r.session).is('two_player', null).is('ruled_at', null).select('session')), 'second start') as unknown[];
		if (joined.length === 0) continue;
		note(b.session, player, 'start', { mode: b.mode, side: 'two', ...factsOf(b) }, Date.now());
		return json({ ok: true });
	}
	throw new Refused('busy', 409);
}

async function end(player: string, b: Record<string, unknown>, now: number): Promise<Response> {
	if (!isSession(b.session) || !isWord(b.word) || (b.how !== undefined && !isHow(b.how))) throw new Refused('bad end');
	// « unsure » is a void's only (the guest's EndUnsure).
	if (b.how === 'unsure' && b.word !== 'void') throw new Refused('bad end');
	// « conceded » ends a match one side gave up: a win or a loss, never a void.
	if (b.how === 'conceded' && b.word === 'void') throw new Refused('bad end');
	// The score it last saw, when it says one: kept as a report, never a reason to refuse the word.
	const told = b.ends === undefined ? null : parseScore(b, 'ends');
	let r = await readMatch(b.session);
	if (!r && await seen(b.session)) return json({ ok: true, ruled: true });
	// 410, not 404: the phone keeps a report while the address itself answers 404 (the function not installed yet).
	if (!r) throw new Refused('no such match', 410);
	const one = r.one_player === player;
	if (!one && r.two_player !== player) throw new Refused('not this match', 409);
	const at = new Date(now).toISOString();
	// Its score first, read on the match before this word: once the word is in, the match may be due and take no score.
	if (told) keepScore(r, player, told, now);
	// Due already: ruled first on what was said before, as a pass at its deadline would have (Codex, 18/12); this word then
	// comes late.
	if (!r.ruled_at && await rule(b.session, now)) r = (await readMatch(b.session)) ?? r;
	const first = (one ? r.one_word : r.two_word) === null;
	// The first word stands: a phone sending its end again changes nothing.
	if (first) {
		const column = one ? 'one_word' : 'two_word';
		must(await writing(r.session, () => db.from('rated_matches')
			.update({ [column]: b.word, [column + '_at']: at, [one ? 'one_how' : 'two_how']: b.how ?? null })
			.eq('session', b.session).is(column, null)), 'word');
	}
	note(b.session, player, 'end', {
		word: b.word, how: b.how ?? null, ...factsOf(b), ...(first ? {} : { again: true }), ...(r.ruled_at ? { late: true } : {}),
	}, now);
	// An abandon counted while its player was silent goes once their late word says their own connection failed (M32).
	if (r.ruled_at && r.abandoned_by === player) {
		const late = await readMatch(b.session);
		if (late && abandonLifted(matchOf(late), late.abandoned_by)) {
			const lifted = must(await writing(late.session, () => db.from('rated_matches').update({ abandoned_by: null }).eq('session', late.session)
				.eq('abandoned_by', player).select('session')), 'lift') as unknown[];
			if (lifted.length > 0) note(b.session, player, 'lift', {}, now);
		}
	}
	// A word on a match ruled already: its phone wrote its own figure as it said it, written over a while later.
	if (r.ruled_at) await again(r.mode, [{ player, rating: null, nick: one ? r.one_nick : r.two_nick }], now);
	// Ruled on the match read again: the other phone's word may have come in since this one read it.
	return json({ ok: true, ruled: await rule(b.session, now) });
}

/** A side's report of an end, kept when it is of a later end than the one kept: one end's report never changes, and an
 *  older one coming late never replaces a newer. Once the match is ruled or due it is only noted, as « score late »: a pass
 *  may have ruled it on what was said before, and the ruling must not change with what came after (ratedMatch.ts
 *  aloneFirst, bySilence). */
function keepScore(r: Row, player: string, s: { end: number; me: number; them: number }, now: number): void {
	const scores = scoresOf(r.session);
	const kept = scores.get(player);
	if (kept && kept.end >= s.end) return;
	const late = r.ruled_at !== null || ruling(matchOf(r, scores), now) !== undefined;
	note(r.session, player, late ? 'score late' : 'score', { end: s.end, me: s.me, them: s.them }, now);
}

/** After each end, this phone's score: kept for the rulings (ratedMatch.ts agreedScore). A match ruled, unknown or not this
 *  player's answers ok all the same: the phone sends it and forgets it. */
async function score(player: string, b: Record<string, unknown>, now: number): Promise<Response> {
	const s = parseScore(b);
	if (!isSession(b.session) || !s) throw new Refused('bad score');
	const r = await readMatch(b.session);
	if (!r || (r.one_player !== player && r.two_player !== player)) return json({ ok: true });
	keepScore(r, player, s, now);
	return json({ ok: true });
}

/** Each player's tally at their first start in `mode`, the oldest match kept: where a player the server keeps nothing of
 *  starts, whatever order their matches are ruled in. */
async function firstStarts(mode: string, players: string[]): Promise<Map<string, Tally>> {
	const firsts = new Map<string, Tally>();
	for (const player of players) {
		const rows = must(await db.from('rated_matches').select('one_player, one_tally, two_tally').eq('mode', mode)
			.or(`one_player.eq.${player},two_player.eq.${player}`).order('started_at', { ascending: true }).limit(1), 'first start') as
			{ one_player: string; one_tally: Tally | null; two_tally: Tally | null }[];
		const t = rows[0] ? (rows[0].one_player === player ? rows[0].one_tally : rows[0].two_tally) : null;
		if (t) firsts.set(player, t);
	}
	return firsts;
}

/** Whether the player is in a match kept: a deleted account's id is in none (rated_forget). */
async function inMatches(player: string): Promise<boolean> {
	const r = await db.from('rated_matches').select('session', { count: 'exact', head: true })
		.or(`one_player.eq.${player},two_player.eq.${player}`);
	if (r.error) throw new Error('in matches: ' + r.error.message);
	return (r.count ?? 0) > 0;
}

/** The account is being deleted: nothing of it left to rule or write, then its lines hidden on the rankings it held. */
async function forget(player: string): Promise<Response> {
	// Filed first: its hash keeps every write of the player out from now on, and the sweep finishes the deletion.
	must(await db.rpc('account_erase_ask', { p_player: player, p_delay_s: ERASE_DELAY_S }), 'erase ask');
	const said = must(await deleting(() => db.rpc('rated_forget', { p_player: player })), 'forget') as { modes: Mode[]; matches: number };
	try {
		journal()?.forget(player);
	} catch (e) {
		console.error('rated journal', e instanceof Error ? e.message : e);
	}
	const boards = said.modes.map((m) => BOARDS[m]);
	if (boards.length > 0) boards.push(LAST_BOARD);
	let hidden = true;
	for (const board of boards) hidden = await writeLine(board, player, 0, '', true) && hidden;
	return json({ ok: true, hidden, finishes: true });
}

/** The matches of this player not ruled yet. */
async function openOf(player: string): Promise<number> {
	const r = await db.from('rated_matches').select('session', { count: 'exact', head: true }).is('ruled_at', null)
		.or(`one_player.eq.${player},two_player.eq.${player}`);
	if (r.error) throw new Error('open: ' + r.error.message);
	return r.count ?? 0;
}

async function seen(session: string): Promise<boolean> {
	return (must(await db.from('rated_seen').select('session').eq('session', session), 'seen') as unknown[]).length > 0;
}

/** A player's abandons of the week and until when rated play stays closed to them. */
async function fairPlayOf(player: string, now: number): Promise<{ abandons: number; closedUntil: number }> {
	// A day more than the week: an abandon just out of it may still hold a 24 h closing.
	const since = new Date(now - ABANDON_WINDOW_MS - 24 * 3600_000).toISOString();
	const rows = must(await db.from('rated_matches').select('ruled_at').eq('abandoned_by', player).gt('ruled_at', since), 'abandons') as
		{ ruled_at: string }[];
	return fairPlay(rows.map((x) => Date.parse(x.ruled_at)), now);
}

/** The coins owed to this player for matches the other abandoned, not claimed yet, with the other's nick. */
async function owedTo(player: string): Promise<{ session: string; coins: number; nick: string }[]> {
	const rows = must(await db.from('rated_matches').select('session, one_player, one_nick, two_nick').eq('comp_to', player)
		.is('comp_claimed_at', null).order('ruled_at').limit(10), 'owed') as { session: string; one_player: string; one_nick: string; two_nick: string }[];
	return rows.map((x) => ({ session: x.session, coins: COMP_COINS, nick: x.one_player === player ? x.two_nick : x.one_nick }));
}

async function claim(player: string, b: Record<string, unknown>, now: number): Promise<Response> {
	if (!isSession(b.session)) throw new Refused('bad claim');
	const session = b.session;
	const claimed = must(await writing(session, () => db.from('rated_matches').update({ comp_claimed_at: new Date(now).toISOString() })
		.eq('session', session).eq('comp_to', player).is('comp_claimed_at', null).select('session')), 'claim') as unknown[];
	if (claimed.length > 0) note(b.session, player, 'claim', {}, now);
	return json({ ok: true });
}

/** How the matches asked were ruled for this player: their own matches only, once ruled. */
async function ruledOf(player: string, sessions: string[]): Promise<{ session: string; result: Word }[]> {
	if (sessions.length === 0) return [];
	const rows = must(await db.from('rated_matches').select('session, winner').in('session', sessions).not('ruled_at', 'is', null)
		.or(`one_player.eq.${player},two_player.eq.${player}`), 'ruled') as { session: string; winner: string | null }[];
	return rows.map((x) => ({ session: x.session, result: resultFor(x.winner, player) }));
}

async function mine(player: string, b: Record<string, unknown>, now: number): Promise<Response> {
	// The matches waiting first: a ruling that ends between the two reads then shows in the ratings, never as none waiting
	// beside the ratings before it.
	const pending = await openOf(player);
	const kept = must(await db.from('ratings').select('mode, rating, games, wins, losses, best').eq('player', player), 'mine') as
		(Tally & { mode: Mode })[];
	const ratings: Partial<Record<Mode, Tally>> = {};
	for (const k of kept) ratings[k.mode] = { rating: k.rating, games: k.games, wins: k.wins, losses: k.losses, best: k.best };
	const fair = await fairPlayOf(player, now);
	return json({
		ratings, pending, owed: await owedTo(player),
		fairPlay: { abandons: fair.abandons, closedUntil: fair.closedUntil ? new Date(fair.closedUntil).toISOString() : null },
		ruled: await ruledOf(player, askedSessions(b.sessions)),
	});
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
	const body = await readBody(req, 4_000);
	if (body === 'too big') return json({ error: 'too big' }, 413);
	if (!body) return json({ error: 'invalid JSON body' }, 400);
	if (body.action === 'sweep') {
		if (!sameSecret(req.headers.get('x-cron-key') ?? '', env('RATED_CRON_KEY'))) return json({ error: 'forbidden' }, 403);
		try {
			swept = 0;
			return json({ ok: true, finished: await sweep(Date.now(), ERASE_PER_SWEEP) });
		} catch (e) {
			console.error('rated-match cron', e instanceof Error ? e.message : e);
			return json({ error: 'failed' }, 500);
		}
	}
	const player = await playerOf(req.headers.get('x-unity-token') ?? '');
	if (!player || !isPlayer(player)) return json({ error: 'sign in first' }, 401);
	const now = Date.now();
	if (tooMany(player, now)) return json({ error: 'too many calls' }, 429);
	try {
		await sweep(now);
		switch (String(body.action ?? '')) {
			case 'start':
				return await locked(String(body.session), () => start(player, body));
			case 'end':
				return await locked(String(body.session), () => end(player, body, now));
			case 'score':
				return await locked(String(body.session), () => score(player, body, now));
			case 'mine':
				return await mine(player, body, now);
			case 'claim':
				return await claim(player, body, now);
			case 'forget':
				return await forget(player);
			default:
				throw new Refused('unknown action');
		}
	} catch (e) {
		if (e instanceof Refused) return json({ error: e.message }, e.status);
		console.error('rated-match', e instanceof Error ? e.message : e);
		return json({ error: 'failed' }, 500);
	}
});
