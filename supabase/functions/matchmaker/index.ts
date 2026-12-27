// matchmaker — Pétanque Game's online search (docs/serveur-rencontres.md in the game's repo; Raphaël's answers of
// 13/12). A player who waits opens their public Unity game as before, so older versions still find it in Unity's list;
// this queue hands each waiting game to one player of this version, in the order they came, and shows who is searching.
// The game is then played through Unity as before. Players are known by their Unity player id, proved by their Unity
// access token. Phones in version.json's "matchmaking": "lobby" never call it.
//
// POST header x-unity-token, body { action, ... }; every answer but leave's is a state (below):
//   look  { proto, account, blocked }   -> { result: 'look', list, searching }: « Qui cherche » before any search
//   seek  { proto, format, points, rated, account, tier, nick, blocked, pick? }   a new search, met at once if a game
//                                       fits; `pick`: a line tapped before searching, joined at its terms
//   poll  { ticket, session?, widen?, pick? }   every 2 s while searching: its public game for as long as it holds
//                                       it (left out, its game is offered no more), the preferences dropped (sent with each poll once chosen, at 30 s), a player of
//                                       the list asked for by its ticket
//   taken { ticket, host }              the game of that host was full or gone (« Partie déjà prise »): next one, first
//                                       in line, never that game again
//   leave { ticket }                    -> { ok }: cancelled, in a game, the page closed, the app in the background
// Every call names its search's ticket, so a request sent twice or late never touches a newer search.
// State: { result: 'wait' | 'met' | 'given' | 'busy' | 'gone', ticket, host?, list, searching }
//   met: host = { id, session, nick, format, points, rated, tier }, the game to join by its Unity session id
//   given: someone is joining this player's own game; busy: the player picked is no longer free; gone: no search
//   list: « Qui cherche en ce moment », the longest waiting first, 40 at most; searching: how many others search
// Each waiting game goes to the search waiting longest for it, whoever calls first (mm_match).
//
// Deploy:  supabase functions deploy matchmaker --no-verify-jwt, on the stats server as async-game (Raphaël's sentence)
// Table:   migrations/20261214200000_mm_tickets.sql, then 20261227010000_mm_full_games.sql, applied first: on the stats server, to the queue's own small database
//          (GAME_DB_HOST, GAME_DB_LOCAL: _shared/openDb.ts), a search's calls then never leaving the server
// Secrets: UNITY_PROJECT_ID, UNITY_ENVIRONMENT_ID (as async-game)

import { createRemoteJWKSet, jwtVerify } from 'jsr:@panva/jose@6.1.0';
import { readBody } from '../_shared/asyncGames.ts';
import { openDb } from '../_shared/openDb.ts';
import { hostView, isProto, isSession, isTicket, listFor, lookFor, MAX_BLOCKED, parseSeek, type Ticket } from '../_shared/matchmaking.ts';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-unity-token',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const env = (name: string): string => Deno.env.get(name) ?? '';

const db = openDb(env);
// The queue in a database of its own has no pg_cron: a silent ticket is gone within a minute here too.
if (env('GAME_DB_HOST') && env('GAME_DB_LOCAL') === '1') {
	setInterval(async () => {
		const r = await db.rpc('mm_expire');
		if (r.error) console.error('matchmaker expire', r.error.message);
	}, 60_000);
}

const ISSUER = 'https://player-auth.services.api.unity.com';
const JWKS = createRemoteJWKSet(new URL(ISSUER + '/.well-known/jwks.json'));

/** The Unity player id of a valid, unexpired token of this project (and environment), else null. As async-game. */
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

type Outcome = { result: string; ticket?: string; host?: Partial<Ticket> };

/** At most CALLS calls a player per WINDOW_MS, per worker: a poll every 2 s and the odd seek, taken or leave fit well
 *  under it; a phone gone wild no longer holds the queue's lock for everyone. */
const CALLS = 12, WINDOW_MS = 10_000;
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

/** The answer to a search still on: what the queue said, and who else searches in its version. A list that cannot be
 *  read leaves the result as it is (a meeting must reach its phone), with an empty list. */
async function state(o: Outcome) {
	if (o.result === 'gone' || !o.ticket) return { result: 'gone', list: [], searching: 0 };
	const host = o.result === 'met' ? hostView(o.host) : undefined;
	const r = await db.rpc('mm_list', { p_ticket: o.ticket });
	if (r.error || !r.data) {
		if (r.error) console.error('matchmaker list', r.error.message);
		return { result: o.result, ticket: o.ticket, host, list: [], searching: 0 };
	}
	const { me, rows, searching } = r.data as { me: Ticket; rows: Ticket[]; searching: number };
	return { result: o.result, ticket: o.ticket, host, list: listFor(me, rows, Date.now()), searching };
}

async function handle(player: string, b: Record<string, unknown>): Promise<Response> {
	const action = String(b.action ?? '');
	if (action !== 'seek' && action !== 'look' && !isTicket(b.ticket)) throw new Refused('bad ticket');
	switch (action) {
		case 'look': {
			const blocked = b.blocked ?? [];
			if (!isProto(b.proto) || typeof b.account !== 'boolean' || !Array.isArray(blocked) || blocked.length > MAX_BLOCKED ||
				!blocked.every((x) => typeof x === 'string')) throw new Refused('bad look');
			const r = must(await db.rpc('mm_look', { p_player: player, p_proto: b.proto, p_blocked: blocked }), 'look') as
				{ rows: Ticket[]; searching: number };
			return json({ result: 'look', list: lookFor(b.account, r.rows, Date.now()), searching: r.searching });
		}
		case 'seek': {
			const s = parseSeek(b);
			if (!s) throw new Refused('bad search');
			if (b.pick !== undefined && b.pick !== null && !isTicket(b.pick)) throw new Refused('bad pick');
			const o = must(await db.rpc('mm_seek', {
				p_player: player, p_nick: s.nick, p_proto: s.proto, p_format: s.format, p_points: s.points, p_rated: s.rated,
				p_account: s.account, p_tier: s.tier, p_blocked: s.blocked, p_pick: b.pick ?? null,
			}), 'seek') as Outcome;
			return json(await state(o));
		}
		case 'poll': {
			if (b.session !== undefined && b.session !== null && !isSession(b.session)) throw new Refused('bad session');
			if (b.pick !== undefined && b.pick !== null && !isTicket(b.pick)) throw new Refused('bad pick');
			const o = must(await db.rpc('mm_poll', {
				p_player: player, p_ticket: b.ticket, p_session: b.session ?? null, p_widen: b.widen === true, p_pick: b.pick ?? null,
			}), 'poll') as Outcome;
			return json(await state(o));
		}
		case 'taken': {
			if (!isTicket(b.host)) throw new Refused('bad host');
			const o = must(await db.rpc('mm_taken', { p_player: player, p_ticket: b.ticket, p_host: b.host }), 'taken') as Outcome;
			return json(await state(o));
		}
		case 'leave': {
			must(await db.rpc('mm_leave', { p_player: player, p_ticket: b.ticket }), 'leave');
			return json({ ok: true });
		}
		default:
			throw new Refused('unknown action');
	}
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
	// 300 blocked Unity ids of 64 characters at most, with the rest.
	const body = await readBody(req, 32_000);
	if (body === 'too big') return json({ error: 'too big' }, 413);
	if (!body) return json({ error: 'invalid JSON body' }, 400);
	const player = await playerOf(req.headers.get('x-unity-token') ?? '');
	if (!player) return json({ error: 'sign in first' }, 401);
	if (tooMany(player, Date.now())) return json({ error: 'too many calls' }, 429);
	try {
		return await handle(player, body);
	} catch (e) {
		if (e instanceof Refused) return json({ error: e.message }, e.status);
		console.error('matchmaker', e instanceof Error ? e.message : e);
		return json({ error: 'failed' }, 500);
	}
});
