// rated-match — Pétanque Game's rated online matches ruled by the server (docs/classement-serveur.md in the game's repo;
// Raphaël, 15/12): each phone says a rated match started and how it ended; the server applies the rating to both and
// writes both ranking lines, so a player who leaves while losing takes the loss even if they never open the game again.
// Players are known by their Unity player id, proved by their Unity access token.
//
// POST header x-unity-token, body { action, ... }:
//   start { session, mode, other, tally, theirs, nick }   -> { ok }   mode 'short' | 'classic'; tally { rating, games,
//                                       wins, losses, best } of this player in that mode; theirs: the other's rating as
//                                       read from their kit; sent as the other's kit comes (Rating.Begin)
//   end   { session, word }             -> { ok, ruled }   word 'won' | 'lost' | 'void', as this phone ended it
//   mine  {}                            -> { ratings: { short?, classic? }, pending }   the tallies the server keeps,
//                                       and this player's matches not ruled yet
// Each call first rules the matches due (one word alone ten minutes old, or nothing said in a day: ratedMatch.ts).
//
// Deploy:  supabase functions deploy rated-match --no-verify-jwt, on the stats server as matchmaker (Raphaël's sentence)
// Table:   migrations/20261216090000_rated_matches.sql, applied first
// Secrets: UNITY_PROJECT_ID, UNITY_ENVIRONMENT_ID, UNITY_SERVICE_KEY_ID, UNITY_SERVICE_SECRET (async-game's env file)

import { createClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { createRemoteJWKSet, jwtVerify } from 'jsr:@panva/jose@6.1.0';
import { readBody } from '../_shared/asyncGames.ts';
import {
	ALONE_MS, BOARDS, isMode, isPlayer, isSession, isWord, LAST_BOARD, type Match, MAX_RATING, type Mode, parseTally, results,
	ruling, type Side, STALE_MS, type Tally, type Word,
} from '../_shared/ratedMatch.ts';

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

/** The player's line on one ranking, with their nick as the phone writes it. False when Unity did not take it. */
async function writeLine(board: string, player: string, rating: number, nick: string): Promise<boolean> {
	try {
		const url = `https://leaderboards.services.api.unity.com/v1/projects/${env('UNITY_PROJECT_ID')}/leaderboards/${board}/scores/players/${player}`;
		const res = await fetch(url, {
			method: 'POST',
			headers: { Authorization: `Bearer ${await serviceToken()}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ score: rating, metadata: { nick } }),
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
	two_player: string | null;
	two_tally: Tally | null;
	two_theirs: number | null;
	two_nick: string;
	two_word: Word | null;
	two_word_at: string | null;
}

const ms = (t: string | null): number | null => (t ? Date.parse(t) : null);

function matchOf(r: Row): Match {
	const one: Side = { player: r.one_player, tally: r.one_tally, theirs: r.one_theirs, word: r.one_word, wordAt: ms(r.one_word_at) };
	const two: Side | null = r.two_player && r.two_tally
		? { player: r.two_player, tally: r.two_tally, theirs: r.two_theirs ?? 0, word: r.two_word, wordAt: ms(r.two_word_at) }
		: null;
	return { startedAt: Date.parse(r.started_at), one, two, other: r.other };
}

/** Rules a match when it is due: claims it, moves the ratings the server keeps and writes the ranking lines. */
async function rule(r: Row, now: number): Promise<boolean> {
	const m = matchOf(r);
	const winner = ruling(m, now);
	if (winner === undefined) return false;
	const claimed = must(await db.from('rated_matches').update({ winner, ruled_at: new Date(now).toISOString() })
		.eq('session', r.session).is('ruled_at', null).select('session'), 'claim') as { session: string }[];
	if (claimed.length === 0) return false;
	const players = m.two ? [m.one.player, m.two.player] : [m.one.player];
	const kept = must(await db.from('ratings').select('player, rating, games, wins, losses, best').eq('mode', r.mode)
		.in('player', players), 'ratings') as (Tally & { player: string })[];
	const held = new Map(kept.map((k) => [k.player, { rating: k.rating, games: k.games, wins: k.wins, losses: k.losses, best: k.best }]));
	for (const { player, tally } of results(m, winner, held)) {
		const nick = player === r.one_player ? r.one_nick : r.two_nick;
		must(await db.from('ratings').upsert({ player, mode: r.mode, ...tally, nick, updated_at: new Date(now).toISOString() }), 'rating');
		await writeLine(BOARDS[r.mode], player, tally.rating, nick);
		await writeLine(LAST_BOARD, player, tally.rating, nick);
	}
	return true;
}

/** The matches due, oldest first: a word alone ten minutes old, or a day without a word. Only those, so matches still
 *  played never hold the sweep's places. */
async function sweep(now: number): Promise<void> {
	const alone = new Date(now - ALONE_MS).toISOString(), stale = new Date(now - STALE_MS).toISOString();
	const due = must(await db.from('rated_matches').select('*').is('ruled_at', null)
		.or(`one_word_at.lt."${alone}",two_word_at.lt."${alone}",started_at.lt."${stale}"`).order('started_at').limit(20), 'sweep') as Row[];
	for (const r of due) {
		try {
			await rule(r, now);
		} catch (e) {
			console.error('rated-match sweep', e instanceof Error ? e.message : e);
		}
	}
}

const nickOf = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 40) : '');

async function start(player: string, b: Record<string, unknown>): Promise<Response> {
	const tally = parseTally(b.tally);
	const theirs = b.theirs;
	if (!isSession(b.session) || !isMode(b.mode) || !isPlayer(b.other) || b.other === player || !tally ||
		!Number.isInteger(theirs) || (theirs as number) < 0 || (theirs as number) > MAX_RATING) throw new Refused('bad start');
	const nick = nickOf(b.nick);
	for (let attempt = 0; attempt < 2; attempt++) {
		const rows = must(await db.from('rated_matches').select('*').eq('session', b.session), 'read') as Row[];
		const r = rows[0];
		if (!r) {
			const ins = await db.from('rated_matches').insert({
				session: b.session, mode: b.mode, one_player: player, other: b.other, one_tally: tally, one_theirs: theirs, one_nick: nick,
			});
			if (!ins.error) return json({ ok: true });
			continue; // the other phone's start came in between
		}
		if (r.one_player === player || r.two_player === player) return json({ ok: true });
		if (r.two_player || r.other !== player || b.other !== r.one_player || r.mode !== b.mode) throw new Refused('not this match', 409);
		must(await db.from('rated_matches').update({ two_player: player, two_tally: tally, two_theirs: theirs, two_nick: nick })
			.eq('session', b.session).is('two_player', null), 'second start');
		return json({ ok: true });
	}
	throw new Refused('busy', 409);
}

async function end(player: string, b: Record<string, unknown>, now: number): Promise<Response> {
	if (!isSession(b.session) || !isWord(b.word)) throw new Refused('bad end');
	const rows = must(await db.from('rated_matches').select('*').eq('session', b.session), 'read') as Row[];
	const r = rows[0];
	// 410, not 404: the phone keeps a report while the address itself answers 404 (the function not installed yet).
	if (!r) throw new Refused('no such match', 410);
	const one = r.one_player === player;
	if (!one && r.two_player !== player) throw new Refused('not this match', 409);
	const at = new Date(now).toISOString();
	// The first word stands: a phone sending its end again changes nothing.
	if ((one ? r.one_word : r.two_word) === null) {
		const column = one ? 'one_word' : 'two_word';
		must(await db.from('rated_matches').update({ [column]: b.word, [column + '_at']: at }).eq('session', b.session)
			.is(column, null), 'word');
		if (one) [r.one_word, r.one_word_at] = [b.word, at];
		else [r.two_word, r.two_word_at] = [b.word, at];
	}
	return json({ ok: true, ruled: await rule(r, now) });
}

async function mine(player: string): Promise<Response> {
	const kept = must(await db.from('ratings').select('mode, rating, games, wins, losses, best').eq('player', player), 'mine') as
		(Tally & { mode: Mode })[];
	const ratings: Partial<Record<Mode, Tally>> = {};
	for (const k of kept) ratings[k.mode] = { rating: k.rating, games: k.games, wins: k.wins, losses: k.losses, best: k.best };
	const open = must(await db.from('rated_matches').select('session').is('ruled_at', null)
		.or(`one_player.eq.${player},two_player.eq.${player}`), 'pending') as { session: string }[];
	return json({ ratings, pending: open.length });
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
	const body = await readBody(req, 4_000);
	if (body === 'too big') return json({ error: 'too big' }, 413);
	if (!body) return json({ error: 'invalid JSON body' }, 400);
	const player = await playerOf(req.headers.get('x-unity-token') ?? '');
	if (!player || !isPlayer(player)) return json({ error: 'sign in first' }, 401);
	const now = Date.now();
	if (tooMany(player, now)) return json({ error: 'too many calls' }, 429);
	try {
		await sweep(now);
		switch (String(body.action ?? '')) {
			case 'start':
				return await start(player, body);
			case 'end':
				return await end(player, body, now);
			case 'mine':
				return await mine(player);
			default:
				throw new Refused('unknown action');
		}
	} catch (e) {
		if (e instanceof Refused) return json({ error: e.message }, e.status);
		console.error('rated-match', e instanceof Error ? e.message : e);
		return json({ error: 'failed' }, 500);
	}
});
