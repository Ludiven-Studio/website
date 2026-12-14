// matchmaker — Pétanque Game's online search (docs/serveur-rencontres.md in the game's repo; Raphaël's answers of
// 13/12). A player who waits opens their public Unity game as before, so older versions still find it in Unity's list;
// this queue hands each waiting game to one player of this version, in the order they came, and shows who is searching.
// The game is then played through Unity as before. Players are known by their Unity player id, proved by their Unity
// access token. Phones in version.json's "matchmaking": "lobby" never call it.
//
// POST header x-unity-token, body { action, ... }; every answer but leave's is a state (below):
//   seek  { proto, format, points, rated, account, tier, nick, blocked }   a new search, met at once if a game fits
//   poll  { session?, widen?, pick? }   every 2 s while searching: its public game just opened, the preferences
//                                       dropped (after 30 s), a player of the list asked for by its ticket
//   taken {}                            the game given was full or gone (« Partie déjà prise »): next one, first in line
//   leave {}                            -> { ok }: cancelled, in a game, the page closed, the app in the background
// State: { result: 'wait' | 'met' | 'given' | 'busy' | 'gone', ticket, host?, list, searching }
//   met: host = { session, nick, format, points, rated, tier }, the game to join by its id
//   given: someone is joining this player's own game; busy: the player picked is no longer free; gone: no search
//   list: « Qui cherche en ce moment », the longest waiting first; searching: how many others search
//
// Deploy:  supabase functions deploy matchmaker --no-verify-jwt, on the stats server as async-game (Raphaël's sentence)
// Table:   migrations/20261214200000_mm_tickets.sql, applied first
// Secrets: UNITY_PROJECT_ID, UNITY_ENVIRONMENT_ID (as async-game)

import { createClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { createRemoteJWKSet, jwtVerify } from 'jsr:@panva/jose@6.1.0';
import { readBody } from '../_shared/asyncGames.ts';
import { hostView, isSession, isTicket, listFor, parseSeek, SILENT_S, type Ticket } from '../_shared/matchmaking.ts';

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

/** The answer to a search still on: what the queue said, and who else searches in this player's version. */
async function state(player: string, o: Outcome) {
	if (o.result === 'gone') return { result: 'gone', list: [], searching: 0 };
	const me = must(await db.from('mm_tickets').select('*').eq('player', player).maybeSingle(), 'me') as Ticket | null;
	if (!me) return { result: 'gone', list: [], searching: 0 };
	const since = new Date(Date.now() - SILENT_S * 1000).toISOString();
	const rows = must(await db.from('mm_tickets').select('*').eq('proto', me.proto).gte('seen_at', since)
		.order('entered_at', { ascending: true }).limit(200), 'list') as Ticket[];
	const list = listFor(me, rows, Date.now());
	return { result: o.result, ticket: me.id, host: o.result === 'met' ? hostView(o.host) : undefined, list, searching: list.length };
}

async function handle(player: string, b: Record<string, unknown>): Promise<Response> {
	const action = String(b.action ?? '');
	must(await db.rpc('mm_expire'), 'expire');
	switch (action) {
		case 'seek': {
			const s = parseSeek(b);
			if (!s) throw new Refused('bad search');
			const o = must(await db.rpc('mm_seek', {
				p_player: player, p_nick: s.nick, p_proto: s.proto, p_format: s.format, p_points: s.points, p_rated: s.rated,
				p_account: s.account, p_tier: s.tier, p_blocked: s.blocked,
			}), 'seek') as Outcome;
			return json(await state(player, o));
		}
		case 'poll': {
			if (b.session !== undefined && b.session !== null && !isSession(b.session)) throw new Refused('bad session');
			if (b.pick !== undefined && b.pick !== null && !isTicket(b.pick)) throw new Refused('bad pick');
			const o = must(await db.rpc('mm_poll', {
				p_player: player, p_session: b.session ?? null, p_widen: b.widen === true, p_pick: b.pick ?? null,
			}), 'poll') as Outcome;
			return json(await state(player, o));
		}
		case 'taken': {
			const me = must(await db.from('mm_tickets').select('id').eq('player', player).maybeSingle(), 'me') as { id: string } | null;
			const o = me ? must(await db.rpc('mm_taken', { p_ticket: me.id }), 'taken') as Outcome : { result: 'gone' };
			return json(await state(player, o));
		}
		case 'leave': {
			must(await db.from('mm_tickets').delete().eq('player', player), 'leave');
			return json({ ok: true });
		}
		default:
			throw new Refused('unknown action');
	}
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
	const body = await readBody(req, 16_000);
	if (body === 'too big') return json({ error: 'too big' }, 413);
	if (!body) return json({ error: 'invalid JSON body' }, 400);
	const player = await playerOf(req.headers.get('x-unity-token') ?? '');
	if (!player) return json({ error: 'sign in first' }, 401);
	try {
		return await handle(player, body);
	} catch (e) {
		if (e instanceof Refused) return json({ error: e.message }, e.status);
		console.error('matchmaker', e instanceof Error ? e.message : e);
		return json({ error: 'failed' }, 500);
	}
});
