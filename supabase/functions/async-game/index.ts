// async-game — Pétanque Game's games over days (owner's call, 2026-12-02). Two players, a turn of 1 or 3 days each,
// a turn not played in time losing the game; the moves are kept here and each phone replays the other's. The phone
// that throws rules its own throw (its ruling and the pitch at rest go with the move); the server checks only whose
// turn it is and the moves' order. Players are known by their Unity player id, proved by their Unity access token.
//
// POST header x-unity-token, body { action, ... }:
//   create { mode, points, proto, kit, surface, pitch } -> { game }     a friend's game, its code to give, its ground
//   join   { code, proto, kit }                   -> { game }
//   seek   { mode, points, proto, kit }           -> { game }           joins the oldest public game waiting, else opens one
//   list   {}                                    -> { games }          this player's games, open, under way, over (30 days)
//   get    { id, from }                          -> { game, state, moves }  the last state at or before `from`, the moves after it
//   move   { id, n, move, ruling, next, score, over, winner } -> { game }
//   state  { id, k, state }                      -> { ok }             the pitch at rest once k moves are applied
//   seen   { id, n }                             -> { ok }
//   resign { id }                                -> { game }
//   cancel { id }                                -> { ok }             an open game of one's own, nobody in it yet
//   forget {}                                    -> { ok }             the account is deleted: its games under way are lost
//
// Deploy:  supabase functions deploy async-game --no-verify-jwt   (the game holds no Supabase session)
// Table:   migrations/20261209200000_async_games.sql and 20261209200100_async_games_ground.sql, applied first
// Secrets: UNITY_PROJECT_ID, UNITY_ENVIRONMENT_ID (as shot-prizes)

import { createClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { createRemoteJWKSet, jwtVerify } from 'jsr:@panva/jose@6.1.0';
import {
	CODE_RE,
	deadline,
	isId,
	isMode,
	isPoints,
	isProto,
	isReplay,
	jsonOk,
	MAX_ACTIVE,
	mayMove,
	mayScore,
	newCode,
	nextDeadline,
	parseKit,
	parseMove,
	parseGround,
	readBody,
	sideOf,
	firstTurn,
	view,
} from '../_shared/asyncGames.ts';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-unity-token',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const env = (name: string): string => Deno.env.get(name) ?? '';

const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

const ISSUER = 'https://player-auth.services.api.unity.com';
const JWKS = createRemoteJWKSet(new URL(ISSUER + '/.well-known/jwks.json'));

/** The Unity player id of a valid, unexpired token of this project (and environment), else null. As shot-prizes. */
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

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;

async function expire() {
	must(await db.rpc('async_expire'), 'expire');
}

async function active(player: string): Promise<number> {
	const r = await db.from('async_games').select('id', { count: 'exact', head: true })
		.in('status', ['open', 'playing']).or(`host.eq.${player},guest.eq.${player}`);
	if (r.error) throw new Error('count: ' + r.error.message);
	return r.count ?? 0;
}

async function game(id: string, player: string): Promise<{ g: Record<string, unknown>; side: 0 | 1 }> {
	if (!isId(id)) throw new Refused('bad id');
	const g = must(await db.from('async_games').select('*').eq('id', id).maybeSingle(), 'game') as Record<string, unknown> | null;
	if (!g) throw new Refused('no such game', 404);
	const side = sideOf(g as { host: string; guest: string | null }, player);
	if (side === null) throw new Refused('not your game', 403);
	return { g, side };
}

async function open(player: string, b: Record<string, unknown>, isPublic: boolean) {
	if (!isMode(b.mode) || !isPoints(b.points) || !isProto(b.proto)) throw new Refused('bad game');
	const kit = parseKit(b.kit);
	if (!kit) throw new Refused('bad kit');
	if (await active(player) >= MAX_ACTIVE) throw new Refused('too many games', 409);
	for (let i = 0; i < 5; i++) {
		const r = await db.from('async_games').insert({
			mode: b.mode, points: b.points, proto: b.proto, public: isPublic, code: isPublic ? null : newCode(),
			host: player, host_kit: kit, seed: newSeed(),
			// A search's game keeps its ground to chance, as a quick match does.
			...(isPublic ? {} : parseGround(b)),
		}).select('*').single();
		if (!r.error) return r.data as Record<string, unknown>;
		if (!r.error.message.includes('duplicate')) throw new Error('create: ' + r.error.message);
	}
	throw new Error('create: no free code');
}

/** Takes an open game for `player`: the guest's side, the game under way, the turn of the toss's winner (the first jack). */
async function take(g: Record<string, unknown>, player: string, kit: Record<string, string | number>) {
	const r = await db.from('async_games').update({
		guest: player, guest_kit: kit, status: 'playing', turn: firstTurn(Number(g.seed), g.proto), deadline: deadline(g.mode as 'daily1', Date.now()), updated_at: new Date().toISOString(),
	}).eq('id', g.id as string).eq('status', 'open').is('guest', null).select('*').maybeSingle();
	if (r.error) throw new Error('join: ' + r.error.message);
	return r.data as Record<string, unknown> | null;
}

async function join(player: string, b: Record<string, unknown>) {
	const code = typeof b.code === 'string' ? b.code.toUpperCase() : '';
	if (!CODE_RE.test(code) || !isProto(b.proto)) throw new Refused('bad code');
	const kit = parseKit(b.kit);
	if (!kit) throw new Refused('bad kit');
	const g = must(await db.from('async_games').select('*').eq('code', code).maybeSingle(), 'find') as Record<string, unknown> | null;
	if (!g || g.status !== 'open') throw new Refused('no such game', 404);
	if (g.host === player) throw new Refused('your own game', 409);
	if (g.proto !== b.proto) throw new Refused('other version', 426);
	if (await active(player) >= MAX_ACTIVE) throw new Refused('too many games', 409);
	const taken = await take(g, player, kit);
	if (!taken) throw new Refused('no such game', 404);
	return taken;
}

async function seek(player: string, b: Record<string, unknown>) {
	if (!isMode(b.mode) || !isPoints(b.points) || !isProto(b.proto)) throw new Refused('bad game');
	const kit = parseKit(b.kit);
	if (!kit) throw new Refused('bad kit');
	// This player's waiting game of another version goes first: it held a place under the cap and stayed open to the old
	// version's players (Codex's reviews, 11/12: an update kept the player waiting there).
	must(await db.from('async_games').delete().eq('status', 'open').eq('public', true).eq('host', player)
		.eq('mode', b.mode).eq('points', b.points).neq('proto', b.proto), 'stale search');
	if (await active(player) >= MAX_ACTIVE) throw new Refused('too many games', 409);
	const waiting = must(await db.from('async_games').select('*').eq('status', 'open').eq('public', true)
		.eq('mode', b.mode).eq('points', b.points).eq('proto', b.proto).neq('host', player)
		.order('created_at', { ascending: true }).limit(5), 'seek') as Record<string, unknown>[];
	for (const g of waiting) {
		const taken = await take(g, player, kit);
		if (taken) return taken;
	}
	// One public game waiting per player and mode: a second search finds the first.
	const mine = must(await db.from('async_games').select('*').eq('status', 'open').eq('public', true).eq('host', player)
		.eq('mode', b.mode).eq('points', b.points).eq('proto', b.proto).limit(1), 'mine') as Record<string, unknown>[];
	return mine[0] ?? await open(player, b, true);
}

// Older than the longest run, a move's row the game has not counted is no move.
const UNCOUNTED_ROW_MS = 3 * 60_000;

async function move(player: string, b: Record<string, unknown>) {
	const call = parseMove(b);
	if (!call) throw new Refused('bad move');
	const { g, side } = await game(String(b.id ?? ''), player);
	if (call.n < Number(g.moves)) {
		const kept = must(await db.from('async_moves').select('side, move').eq('game', g.id as string).eq('n', call.n).maybeSingle(), 'replay') as
			{ side: number; move: unknown } | null;
		if (isReplay(kept, side, b.move)) return g;
	}
	const why = mayMove(g as { status: string; turn: number; moves: number; deadline: string | null }, side, call.n) ??
		mayScore(Number(g.points), [Number(g.score0), Number(g.score1)], side, call);
	if (why) throw new Refused(why, 409);
	// The row this call replaced, put back if a twin request counts it meanwhile.
	let replaced: { move: unknown; ruling: unknown } | null = null;
	const ins = await db.from('async_moves').insert({ game: g.id, n: call.n, side, move: b.move, ruling: b.ruling ?? null });
	if (ins.error) {
		// A row left by a run cut between it and the game's counter, else the game waited on a number it refused for ever
		// (Codex's review, 11/12): the same move sent again takes it as it is; another of the same side replaces it once it is
		// old enough that no run of its own can still count it, the newest word of its author winning (website-42's review).
		const kept = must(await db.from('async_moves').select('side, move, ruling, at').eq('game', g.id as string).eq('n', call.n).maybeSingle(), 'kept') as
			{ side: number; move: unknown; ruling: unknown; at: string } | null;
		if (!isReplay(kept, side, b.move)) {
			if (!kept || kept.side !== side || !(Date.parse(kept.at) < Date.now() - UNCOUNTED_ROW_MS)) throw new Refused('out of order', 409);
			const fresh = must(await db.from('async_games').select('moves').eq('id', g.id as string).maybeSingle(), 'recheck') as { moves: number } | null;
			if (!fresh || Number(fresh.moves) !== call.n) throw new Refused('out of order', 409);
			must(await db.from('async_moves').delete().eq('game', g.id as string).eq('n', call.n).eq('at', kept.at), 'uncounted');
			const again = await db.from('async_moves').insert({ game: g.id, n: call.n, side, move: b.move, ruling: b.ruling ?? null });
			if (again.error) throw new Refused('out of order', 409);
			replaced = kept;
		}
	}
	const now = Date.now();
	const r = await db.from('async_games').update({
		moves: call.n + 1, turn: call.next, score0: call.score[0], score1: call.score[1],
		deadline: call.over ? null : nextDeadline(g.mode as 'daily1', g.deadline as string | null, side, call.next, now),
		status: call.over ? 'over' : 'playing', winner: call.winner, reason: call.over ? 'score' : null,
		[side === 0 ? 'seen0' : 'seen1']: call.n + 1, updated_at: new Date(now).toISOString(),
	}).eq('id', g.id as string).eq('moves', call.n).eq('status', 'playing').gt('deadline', new Date(now).toISOString())
		.select('*').maybeSingle();
	if (r.error || !r.data) {
		// Counted meanwhile by the same move sent twice at once: that one stands, its row with it.
		const now2 = must(await db.from('async_games').select('*').eq('id', g.id as string).maybeSingle(), 'recheck') as Record<string, unknown> | null;
		if (now2 && Number(now2.moves) > call.n) {
			if (replaced) {
				// A twin request counted the row this call had replaced: that row comes back (Codex's review, 11/12).
				await db.from('async_moves').delete().eq('game', g.id as string).eq('n', call.n);
				await db.from('async_moves').insert({ game: g.id, n: call.n, side, move: replaced.move, ruling: replaced.ruling });
				throw new Refused('out of order', 409);
			}
			const kept = must(await db.from('async_moves').select('side, move').eq('game', g.id as string).eq('n', call.n).maybeSingle(), 'kept') as
				{ side: number; move: unknown } | null;
			if (isReplay(kept, side, b.move)) return now2;
			throw new Refused('out of order', 409);
		}
		// Not counted: the row goes, so the number is free. A twin request counting it between the read and the delete gets
		// it back (Codex's review, 11/12: the counted move was lost). A transaction would close this for good.
		await db.from('async_moves').delete().eq('game', g.id as string).eq('n', call.n);
		const after = must(await db.from('async_games').select('moves').eq('id', g.id as string).maybeSingle(), 'after') as { moves: number } | null;
		if (after && Number(after.moves) > call.n)
			await db.from('async_moves').insert({ game: g.id, n: call.n, side, move: b.move, ruling: b.ruling ?? null });
		throw new Refused('out of order', 409);
	}
	return r.data as Record<string, unknown>;
}

async function handle(player: string, b: Record<string, unknown>): Promise<Response> {
	const action = String(b.action ?? '');
	await expire();
	switch (action) {
		case 'create': {
			const g = await open(player, b, false);
			return json({ game: view(g, 0) });
		}
		case 'join': {
			const g = await join(player, b);
			return json({ game: view(g, 1) });
		}
		case 'seek': {
			const g = await seek(player, b);
			return json({ game: view(g, sideOf(g as { host: string; guest: string | null }, player) ?? 0) });
		}
		case 'list': {
			// Every game waiting or under way (MAX_ACTIVE at most), then the 40 latest finished: forty games finished since pushed an
			// older one under way out of the list and its reminders (Codex's review, 11/12).
			const live = must(await db.from('async_games').select('*').or(`host.eq.${player},guest.eq.${player}`)
				.in('status', ['open', 'playing']), 'list') as Record<string, unknown>[];
			const done = must(await db.from('async_games').select('*').or(`host.eq.${player},guest.eq.${player}`).eq('status', 'over')
				.order('updated_at', { ascending: false }).limit(40), 'list') as Record<string, unknown>[];
			// A game that ended between the two reads is in both: its finished line wins.
			const byId = new Map<unknown, Record<string, unknown>>();
			for (const g of [...live, ...done]) byId.set(g.id, g);
			const rows = [...byId.values()].sort((a, c) => String(c.updated_at).localeCompare(String(a.updated_at)));
			return json({ games: rows.map((g) => view(g, sideOf(g as { host: string; guest: string | null }, player) ?? 0)) });
		}
		case 'get': {
			const { g, side } = await game(String(b.id ?? ''), player);
			const from = typeof b.from === 'number' && Number.isInteger(b.from) && b.from >= 0 ? b.from : 0;
			const states = must(await db.from('async_states').select('k, state').eq('game', g.id as string).lte('k', from)
				.order('k', { ascending: false }).limit(1), 'state') as { k: number; state: unknown }[];
			const k = states[0]?.k ?? 0;
			// Only the moves the game has counted: a row written but not yet counted (or refused and taken back) is no move
			// (Codex's review, 11/12).
			const moves = must(await db.from('async_moves').select('n, side, move, ruling').eq('game', g.id as string).gte('n', k)
				.lt('n', Number(g.moves)).order('n', { ascending: true }), 'moves');
			return json({ game: view(g, side), state: states[0] ?? null, moves });
		}
		case 'move': {
			const g = await move(player, b);
			return json({ game: view(g, sideOf(g as { host: string; guest: string | null }, player) ?? 0) });
		}
		case 'state': {
			const { g, side } = await game(String(b.id ?? ''), player);
			const k = b.k;
			if (typeof k !== 'number' || !Number.isInteger(k) || k < 1 || k > (g.moves as number) || !jsonOk(b.state)) throw new Refused('bad state');
			// The pitch after a move is its thrower's to give, never the other side's.
			const last = must(await db.from('async_moves').select('side').eq('game', g.id as string).eq('n', k - 1).maybeSingle(), 'state') as
				{ side: number } | null;
			if (last?.side !== side) throw new Refused('not your move', 403);
			// Once given, a pitch stands: a board laid from it must find it again (Codex's review, 11/12).
			must(await db.from('async_states').upsert({ game: g.id, k, state: b.state }, { onConflict: 'game,k', ignoreDuplicates: true }), 'state');
			return json({ ok: true });
		}
		case 'seen': {
			const { g, side } = await game(String(b.id ?? ''), player);
			const n = typeof b.n === 'number' && Number.isInteger(b.n) ? Math.max(0, Math.min(b.n, g.moves as number)) : 0;
			// Only up: a late word from another phone of the player must not take it back (Codex's review, 11/12).
			const col = side === 0 ? 'seen0' : 'seen1';
			must(await db.from('async_games').update({ [col]: n }).eq('id', g.id as string).lt(col, n), 'seen');
			return json({ ok: true });
		}
		case 'resign': {
			const { g, side } = await game(String(b.id ?? ''), player);
			if (g.status !== 'playing') throw new Refused('not under way', 409);
			const r = must(await db.from('async_games').update({ status: 'over', winner: 1 - side, reason: 'resign', deadline: null, updated_at: new Date().toISOString() })
				.eq('id', g.id as string).eq('status', 'playing').select('*').maybeSingle(), 'resign') as Record<string, unknown> | null;
			return json({ game: view(r ?? g, side) });
		}
		case 'cancel': {
			const { g, side } = await game(String(b.id ?? ''), player);
			if (side !== 0 || g.status !== 'open') throw new Refused('not an open game of yours', 409);
			must(await db.from('async_games').delete().eq('id', g.id as string).eq('status', 'open'), 'cancel');
			return json({ ok: true });
		}
		case 'forget': {
			// The games under way are lost, the open ones go, the player's name leaves every game.
			for (const side of [0, 1] as const) {
				const col = side === 0 ? 'host' : 'guest';
				must(await db.from('async_games').update({ status: 'over', winner: 1 - side, reason: 'resign', deadline: null })
					.eq(col, player).eq('status', 'playing'), 'forget');
				must(await db.from('async_games').update({ [col]: 'gone', [col + '_kit']: { Nick: '', Rating: 0 } }).eq(col, player), 'forget');
			}
			must(await db.from('async_games').delete().eq('host', 'gone').eq('status', 'open'), 'forget');
			return json({ ok: true });
		}
		default:
			throw new Refused('unknown action');
	}
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
	const body = await readBody(req);
	if (body === 'too big') return json({ error: 'too big' }, 413);
	if (!body) return json({ error: 'invalid JSON body' }, 400);
	const player = await playerOf(req.headers.get('x-unity-token') ?? '');
	if (!player) return json({ error: 'sign in first' }, 401);
	try {
		return await handle(player, body);
	} catch (e) {
		if (e instanceof Refused) return json({ error: e.message }, e.status);
		console.error('async-game', e instanceof Error ? e.message : e);
		return json({ error: 'failed' }, 500);
	}
});
