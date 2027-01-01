// tournament — Pétanque Game's daily tournaments and referral (1.0.41; the contract: docs/tournois-1041.md in the game's
// repo; the rules: supabase/mm-db/20261228020000_tournaments.sql). On the stats server beside the matchmaker, at
// /fn/tournament and /fn/referral. All state in mm-db (T_DB_*); Supabase (GAME_DB_*, as rated-match) is only read: the
// rated matches' rulings and the accounts being erased. Phones poll every 3 to 15 s (`next`).
//
// POST header x-unity-token (or Authorization: Bearer), body { action, ... }; every answer holds `now` (ms):
//   list    {}                              -> { now, slots }        the slots of the next 48 h
//   enter   { slot, nick, elo }             -> { now, slots }        free, again changes nothing; 409 closed
//   leave   { slot }                        -> { now, slots }        before the start
//   pay     { slot, by? }                   -> { now, state }        by 'coins' (default) | 'video'; from 30 min before;
//                                                                    409 early | late | unknown; the
//                                                                    phone takes its coins after this yes, once a slot
//   poll    { slot }                        -> { now, state }        a sign of life: present before the start, at its game
//   session { slot, game, session }         -> { now, state }        the host names its Unity game; 409 refused
//   result  { slot, game, word }            -> { now, state }        test slots only: won | lost, both phones; 409 refused
//   mine    {}                              -> { now, prizes }       the last 30 days, each with `taken`
//   code    {}                              -> { now, code, friends: [{ played, days }], games, days, rewarded, max,
//                                                                    reward }   made on first ask
//   use     { code, since? }                -> { now, ok }           since: the game's first launch (ms), not kept;
//                                                                    left out, the phone checked the 7 days itself;
//                                                                    409 unknown | self | used | played | full
//   game    { id, at? }                     -> { now, counted }      a finished match of any kind: the phone's random id,
//                                                                    when it ended (ms; sent later if offline); counted
//                                                                    ok | old | done | none; 409 soon
//   rewards {}                              -> { now, rewards }      the last 12 months, each with `taken`
//   take    { prize, attempt }              -> { now, take }         a prize's or reward's id, the attempt the phone wrote
//                                                                    down first (8-64 [A-Za-z0-9_-]); take yes | taken;
//                                                                    409 unknown (not yours, or past its time)
// The clock runs here every 10 s (t_tick): starts, draws, forfeits, late rounds; then the rulings read from rated_matches,
// the accounts erased every 10 minutes, the purge every hour.
// To switch tournaments or referral off, use version.json, never stop this service: its clock also forgets erased
// accounts and purges old rows. After a stop it catches up from rated-match's 30-day hashes and by age.
//
// Deploy:  on the stats server as the matchmaker (Raphaël's sentence); mm-db first gets the migration (psql -1 -f).
// Settings: T_DB_HOST, T_DB_PORT, T_DB_USER, T_DB_NAME, T_DB_MAX (4), T_DB_LOCAL=1 (mm-db on the private network);
//          GAME_DB_* or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY for Supabase (_shared/openDb.ts); UNITY_PROJECT_ID,
//          UNITY_ENVIRONMENT_ID. TOURNAMENT_TEST=1 (never on the server): x-test-player in place of a token, and the
//          test_* actions (tournament_local.sql).

import { createRemoteJWKSet, jwtVerify } from 'jsr:@panva/jose@6.1.0';
import { readBody } from '../_shared/asyncGames.ts';
import { connect, type Server } from '../_shared/gameDb.ts';
import { openDb } from '../_shared/openDb.ts';
import { cleanNick } from '../_shared/matchmaking.ts';
import { DbFailed, isCode, isMatchId, isSlot, logText, ratedRuling, type RatedRow, scoreOf } from '../_shared/tournament.ts';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, content-type, x-unity-token',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const env = (name: string): string => Deno.env.get(name) ?? '';
const TEST = env('TOURNAMENT_TEST') === '1';

/** mm-db, through the same code as the game servers' database, its settings under T_DB_*. */
const tenv = (k: string) => (k.startsWith('GAME_DB_') ? env('T_DB_' + k.slice(8)) : env(k));
// mm-db is the matchmaker's too: no statement of this service holds a connection longer than T_DB_STATEMENT_MS. Each call
// is one function, one transaction: one stopped leaves nothing half done, and the next tick runs it again.
const tdb = tenv('GAME_DB_HOST') && tenv('GAME_DB_LOCAL') === '1'
	? connect({
		host: tenv('GAME_DB_HOST'), port: Number(tenv('GAME_DB_PORT') || 5432), user: tenv('GAME_DB_USER'),
		database: tenv('GAME_DB_NAME') || 'postgres', max: Number(tenv('GAME_DB_MAX') || 4),
		connection: { statement_timeout: Number(env('T_DB_STATEMENT_MS') || 2000) },
	} as Server)
	: openDb(tenv);
const sdb = openDb(env);

const ISSUER = 'https://player-auth.services.api.unity.com';
const JWKS = createRemoteJWKSet(new URL(ISSUER + '/.well-known/jwks.json'));

/** The Unity player id of a valid, unexpired token of this project (and environment), else null. As the matchmaker. */
async function playerOf(req: Request): Promise<string | null> {
	if (TEST) {
		const p = req.headers.get('x-test-player') ?? '';
		if (/^[A-Za-z0-9_-]{1,64}$/.test(p)) return p;
	}
	const token = req.headers.get('x-unity-token') || (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
	if (!token) return null;
	try {
		const { payload } = await jwtVerify(token, JWKS, { issuer: ISSUER, algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'project_id'] });
		if (payload.project_id !== env('UNITY_PROJECT_ID')) return null;
		const envId = payload.env_id ?? payload.environment_id;
		if (envId !== undefined && envId !== env('UNITY_ENVIRONMENT_ID')) return null;
		return typeof payload.sub === 'string' && payload.sub.length > 0 && payload.sub.length <= 64 ? payload.sub : null;
	} catch {
		return null;
	}
}

class Refused extends Error {
	constructor(message: string, readonly status = 409) {
		super(message);
	}
}

const must = <T>(r: { data: T; error: { message: string; code?: string } | null }, what: string): T => {
	if (r.error) throw new DbFailed(what, r.error.code);
	return r.data;
};
const rpc = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => must(await tdb.rpc(name, args), name) as T;

/** At most CALLS calls a player per WINDOW_MS, per worker: a poll every 3 s at the most fits well under it. */
const CALLS = 10, WINDOW_MS = 10_000;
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

async function state(player: string, slot: number) {
	const s = await rpc<{ now: number; state: unknown } | null>('t_state', { p_player: player, p_t: slot });
	if (!s) throw new Refused('unknown', 404);
	return s;
}

async function handle(player: string, b: Record<string, unknown>): Promise<Response> {
	const action = String(b.action ?? '');
	const slot = isSlot(b.slot) ? b.slot : null;
	switch (action) {
		case 'list':
			return json(await rpc('t_slots', { p_player: player }));
		case 'enter': {
			if (slot === null) throw new Refused('bad slot', 400);
			const elo = typeof b.elo === 'number' && Number.isInteger(b.elo) && b.elo >= 0 && b.elo <= 4000 ? b.elo : 0;
			const r = await rpc<string>('t_enter', { p_player: player, p_t: slot, p_nick: cleanNick(b.nick), p_elo: elo });
			if (r !== 'ok') throw new Refused(r);
			return json(await rpc('t_slots', { p_player: player }));
		}
		case 'leave': {
			if (slot === null) throw new Refused('bad slot', 400);
			const r = await rpc<string>('t_leave', { p_player: player, p_t: slot });
			if (r !== 'ok') throw new Refused(r);
			return json(await rpc('t_slots', { p_player: player }));
		}
		case 'pay': {
			if (slot === null) throw new Refused('bad slot', 400);
			const by = b.by === 'video' ? 'video' : 'coins';
			const r = await rpc<string>('t_pay', { p_player: player, p_t: slot, p_by: by });
			if (r !== 'ok') throw new Refused(r);
			return json(await state(player, slot));
		}
		case 'poll': {
			if (slot === null) throw new Refused('bad slot', 400);
			await rpc('t_seen', { p_player: player });
			return json(await state(player, slot));
		}
		case 'session': {
			const game = b.game, session = b.session;
			if (slot === null || typeof game !== 'number' || !Number.isSafeInteger(game) || typeof session !== 'string' || !/^[A-Za-z0-9_-]{4,80}$/.test(session)) {
				throw new Refused('bad session', 400);
			}
			const r = await rpc<string>('t_session', { p_player: player, p_game: game, p_session: session });
			if (r !== 'ok') throw new Refused(r);
			return json(await state(player, slot));
		}
		case 'result': {
			// A test slot's game only (test builds never tell rated-match): the phone's own word, both needed.
			const game = b.game, word = b.word;
			if (slot === null || typeof game !== 'number' || !Number.isSafeInteger(game) || (word !== 'won' && word !== 'lost')) throw new Refused('bad result', 400);
			// With the score this phone saw at the end, kept when both phones' agree.
			const r = await rpc<string>('t_word', { p_player: player, p_game: game, p_word: word, p_me: scoreOf(b.me), p_them: scoreOf(b.them) });
			if (r !== 'ok') throw new Refused(r);
			return json(await state(player, slot));
		}
		case 'mine': {
			const r = await rpc<{ now: number; list: unknown[] }>('t_rewards_of', { p_player: player, p_kind: 'prize' });
			return json({ now: r.now, prizes: r.list });
		}
		case 'code': {
			await rpc('r_code', { p_player: player });
			const v = await rpc<Record<string, unknown>>('r_view', { p_player: player });
			return json({ now: Date.now(), ...v });
		}
		case 'use': {
			if (!isCode(b.code)) throw new Refused('unknown');
			// The game's first launch on this phone, as the phone says.
			const since = typeof b.since === 'number' && Number.isFinite(b.since) ? new Date(b.since).toISOString() : null;
			const r = await rpc<string>('r_enter', { p_friend: player, p_code: String(b.code).toUpperCase(), p_since: since });
			if (r !== 'ok') throw new Refused(r);
			return json({ now: Date.now(), ok: true });
		}
		case 'game': {
			// A finished match of any kind, the phone's word; its own random id makes a call sent again count once.
			if (!isMatchId(b.id)) throw new Refused('bad id', 400);
			const at = typeof b.at === 'number' && Number.isFinite(b.at) ? new Date(b.at).toISOString() : null;
			const r = await rpc<string>('r_game', { p_friend: player, p_match: b.id, p_at: at });
			if (r === 'soon') throw new Refused('soon');
			return json({ now: Date.now(), counted: r });
		}
		case 'take': {
			// A prize or a referral reward credited on the phone: `attempt` written down by the phone before this call.
			if (typeof b.prize !== 'string' || b.prize.length > 80 || !isMatchId(b.attempt)) throw new Refused('bad take', 400);
			const r = await rpc<string>('t_take', { p_player: player, p_id: b.prize, p_attempt: b.attempt });
			if (r === 'unknown') throw new Refused('unknown');
			return json({ now: Date.now(), take: r });
		}
		case 'rewards': {
			const r = await rpc<{ now: number; list: { id: string; coins: number; taken: boolean }[] }>('t_rewards_of', { p_player: player, p_kind: 'referral' });
			return json({ now: r.now, rewards: r.list.map((x) => ({ id: x.id, coins: x.coins, taken: x.taken })) });
		}
		default:
			if (TEST && action.startsWith('test_')) return json(await testAction(action, b));
			throw new Refused('unknown action', 400);
	}
}

const SELECT = 'session, one_player, two_player, one_word, two_word, winner, ruled_at, started_at, one_score, two_score';

/** Supabase's answer within 5 s, else a failure: the clock never waits longer for it. */
async function soon<T>(query: PromiseLike<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([query, new Promise<never>((_, no) => timer = setTimeout(() => no(new DbFailed('supabase', 'slow')), 5000))]);
	} finally {
		clearTimeout(timer);
	}
}

/** The games whose host named their Unity game, ruled as rated-match ruled their match. */
async function readRulings(): Promise<number> {
	const waiting = await rpc<{ id: number; session: string }[]>('t_waiting');
	if (!waiting.length) return 0;
	let n = 0;
	for (let i = 0; i < waiting.length; i += 100) {
		const part = waiting.slice(i, i + 100);
		const rows = must(await soon(sdb.from('rated_matches').select(SELECT).in('session', part.map((w) => w.session)).not('ruled_at', 'is', null)), 'rulings') as RatedRow[];
		for (const row of rows) {
			const w = part.find((x) => x.session === row.session);
			const r = w && ratedRuling(row);
			if (w && r && await rpc<boolean>('t_rated', {
				p_game: w.id, p_session: row.session, p_started: row.started_at, p_one: r.one, p_two: r.two, p_winner: r.winner,
				p_one_score: r.oneScore, p_two_score: r.twoScore,
			})) n++;
		}
	}
	return n;
}

/** Games one side came to, then left without playing: the other wins, unless rated-match knows of any match of these two
 *  begun in the round, whatever its name. Supabase silent: nothing ruled. */
async function ruleUnmet(): Promise<number> {
	const unmet = await rpc<{ id: number; session: string | null; a: string; b: string; since: string }[]>('t_unmet');
	let n = 0;
	// At most 50 a run, asked at once: the next run takes the others.
	const some = unmet.slice(0, 50);
	if (!some.length) return 0;
	const rows = must(await soon(sdb.from('rated_matches').select('session, one_player, two_player, started_at').in('one_player', some.flatMap((u) => [u.a, u.b]))
		.gte('started_at', some.map((u) => u.since).sort()[0])), 'unmet') as { session: string; one_player: string; two_player: string | null; started_at: string }[];
	for (const u of some) {
		const pair = [u.a, u.b];
		// Told by one phone only, the second side is not known yet: this game's then by its name.
		if (rows.some((r) => pair.includes(r.one_player) && Date.parse(r.started_at) >= Date.parse(u.since) &&
			(r.two_player === null ? r.session === u.session : pair.includes(r.two_player)))) continue;
		if (await rpc<boolean>('t_absent', { p_game: u.id })) n++;
	}
	return n;
}

/** Games the tournament ruled « nobody » at the cutoff that rated-match ruled later: counted (t_days.late), never changed. */
async function countLate(): Promise<void> {
	const named = await rpc<{ id: number; session: string }[]>('t_unruled_named');
	for (let i = 0; i < named.length; i += 100) {
		const part = named.slice(i, i + 100);
		const rows = must(await sdb.from('rated_matches').select('session').in('session', part.map((w) => w.session)).not('ruled_at', 'is', null), 'late') as { session: string }[];
		for (const r of rows) {
			const w = part.find((x) => x.session === r.session);
			if (w && await rpc<boolean>('t_late', { p_game: w.id })) console.warn('tournament: a game ruled after its round, counted for nobody');
		}
	}
}

/** The accounts rated-match is erasing: their tournament and referral rows go here too; and from the hashes it keeps 30
 *  days, those erased while this service was off. */
async function forgetErased(): Promise<void> {
	const rows = must(await sdb.from('account_erasures').select('player').limit(1000), 'erasures') as { player: string }[];
	if (rows.length) await rpc('t_forget', { p_players: rows.map((r) => r.player) });
	const hashes = must(await sdb.from('account_erased').select('id_hash').limit(5000), 'erased') as { id_hash: string }[];
	if (hashes.length) await rpc('t_forget_hashes', { p_hashes: hashes.map((h) => h.id_hash) });
}

async function testAction(action: string, b: Record<string, unknown>): Promise<unknown> {
	switch (action) {
		case 'test_clock':
			return await rpc('t_test_clock', { p_seconds: Number(b.seconds) || 0 });
		case 'test_rule':
			return await rpc('t_rule', {
				p_game: Number(b.game), p_winner: typeof b.winner === 'string' ? b.winner : null, p_how: 'rated', p_won: scoreOf(b.won), p_lost: scoreOf(b.lost),
			});
		case 'test_slot':
			return await rpc('t_test_slot', { p_in_minutes: Number(b.inMinutes) || 1, p_players: Number.isInteger(b.players) ? Number(b.players) : 7 });
		case 'test_tick':
			return await tick();
		default:
			throw new Refused('unknown action', 400);
	}
}

let ticks = 0;
/** The clock: every 10 s; the friends every 5 minutes, the erasures every 10, the purge every hour. */
async function tick(): Promise<unknown> {
	// Bots before the clock (present at the start) and after it (at their new games).
	if (TEST) await rpc('t_test_bots');
	// rated-match's rulings first: one given just before a round's cutoff counts, never « nobody » by the clock.
	// Supabase silent: the starts, the forfeits and the trials go on all the same, and the matches played wait for it.
	let ruled = 0, blind: unknown = null;
	try {
		ruled = await readRulings();
	} catch (e) {
		blind = e;
	}
	const t = await rpc('t_tick_blind', { p_blind: blind !== null });
	if (blind !== null) throw blind;
	if (TEST) await rpc('t_test_bots');
	ruled += await readRulings();
	ruled += await ruleUnmet();
	if (ticks % 6 === 0 || TEST) await countLate();
	if (ticks % 60 === 0) await forgetErased();
	if (ticks % 360 === 0) await rpc('t_purge');
	ticks++;
	return { tick: t, ruled };
}

let ticking = false;
setInterval(async () => {
	if (ticking) return;
	ticking = true;
	try {
		await tick();
	} catch (e) {
		console.error('tournament tick', logText(e));
	} finally {
		ticking = false;
	}
}, 10_000);

Deno.serve({ port: Number(env('PORT') || 8000), hostname: env('HOST') || '0.0.0.0' }, async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
	const body = await readBody(req, 4_000);
	if (body === 'too big') return json({ error: 'too big' }, 413);
	if (!body) return json({ error: 'invalid JSON body' }, 400);
	const player = await playerOf(req);
	if (!player) return json({ error: 'sign in first' }, 401);
	const testCall = TEST && String(body.action ?? '').startsWith('test_');
	if (!testCall && tooMany(player, Date.now())) return json({ error: 'too many calls' }, 429);
	try {
		return await handle(player, body);
	} catch (e) {
		if (e instanceof Refused) return json({ error: e.message }, e.status);
		console.error('tournament', logText(e));
		return json({ error: 'failed' }, 500);
	}
});
