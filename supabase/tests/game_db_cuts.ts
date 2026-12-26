// Pétanque Game's servers when the connection to their database drops, as often as it can: the wire is cut at random, half
// of the time once Postgres has done the work and before its answer comes back. The phones do as the game does: a report
// stays in their queue until the server takes it, a search keeps polling. At the end no rated match may be lost or counted
// twice, no move of a game over days may be missing or doubled, and every search must still be answered.
// Run by game_db.sh, on a scratch database (never production).
import { connect } from '../functions/_shared/gameDb.ts';
import { exportJWK, generateKeyPair, SignJWT } from 'jsr:@panva/jose@6.1.0';

const [PG, SEED = '1', MATCHES = '120', RATE = '0.01'] = Deno.args;
const [pgHost, pgPort] = PG.split(':');
let seed = Number(SEED) * 7919;
const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
const TEST_JWK = JSON.stringify({ ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' });
const tokenOf = (player: string) =>
	new SignJWT({ project_id: 'project', sub: player }).setProtectedHeader({ alg: 'RS256', kid: 'test' })
		.setIssuer('https://player-auth.services.api.unity.com').setIssuedAt().setExpirationTime('90d').sign(privateKey);

// The wire: each packet may cut it, on the way in (the query never came) or on the way back (it did its work).
let cutting = 0, cutIn = 0, cutBack = 0, silence = 0;
const l = Deno.listen({ hostname: '127.0.0.1', port: 0 });
(async () => {
	for await (const a of l) {
		const b = await Deno.connect({ hostname: pgHost, port: Number(pgPort) });
		const close = () => { for (const c of [a, b]) try { c.close(); } catch { /* closed already */ } };
		const pipe = async (from: Deno.Conn, to: Deno.Conn, back: boolean) => {
			const buf = new Uint8Array(65536);
			try {
				const born = silence;
				for (let n; (n = await from.read(buf)) !== null;) {
					// The network gone silent under the connections of before: nothing passes, nothing closes.
					if (born !== silence) return;
					if (rnd() < cutting) {
						if (back) cutBack++;
						else cutIn++;
						return close();
					}
					for (let w = 0; w < n;) w += await to.write(buf.subarray(w, n));
				}
			} catch { /* closed */ }
			close();
		};
		pipe(a, b, false);
		pipe(b, a, true);
	}
})();

const journal = await Deno.makeTempFile({ suffix: '.sqlite' });
const BASE = 8140, SERVERS = ['matchmaker', 'rated-match', 'async-game'] as const;
const hosts: Deno.ChildProcess[] = [];
for (const [i, name] of SERVERS.entries()) {
	const child = new Deno.Command(Deno.execPath(), {
		args: ['run', '-A', '--no-lock', '--node-modules-dir=none', new URL('./game_server_host.ts', import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, ''), name, String(BASE + i)],
		env: {
			TEST_JWK, UNITY_PROJECT_ID: 'project', UNITY_ENVIRONMENT_ID: 'env', UNITY_SERVICE_KEY_ID: 'k', UNITY_SERVICE_SECRET: 's', RATED_CRON_KEY: 'cron-test', RATED_JOURNAL: journal,
			GAME_DB_HOST: '127.0.0.1', GAME_DB_PORT: String((l.addr as Deno.NetAddr).port), GAME_DB_LOCAL: '1', GAME_DB_NAME: 'cuts_direct',
			GAME_DB_USER: name === 'matchmaker' ? Deno.env.get('PGUSER')! : 'game_server', GAME_DB_MAX: name === 'async-game' ? '3' : '4',
		},
		stdout: 'piped', stderr: 'null',
	}).spawn();
	hosts.push(child);
	const out = child.stdout.pipeThrough(new TextDecoderStream()).getReader();
	for (let said = ''; !said.includes('listening');) {
		const { value, done } = await out.read();
		if (done) throw new Error(name + ' did not start');
		said += value;
	}
	(async () => { while (!(await out.read()).done); })();
}
const at = (s: typeof SERVERS[number]) => `http://127.0.0.1:${BASE + SERVERS.indexOf(s)}`;
const statuses: Record<string, number> = {};
const once = async (s: typeof SERVERS[number], token: string, body: Record<string, unknown>) => {
	const r = await fetch(at(s), { method: 'POST', body: JSON.stringify(body), headers: { 'x-unity-token': token } }).catch(() => null);
	// The phone's own line cut: it sends again, as after a 500.
	if (!r) return { status: 500, body: null };
	statuses[`${s} ${r.status}`] = (statuses[`${s} ${r.status}`] ?? 0) + 1;
	return { status: r.status, body: await r.json() };
};
/** As the phone's queue: again until the server says yes or no for good. */
const until = async (s: typeof SERVERS[number], token: string, body: Record<string, unknown>) => {
	for (let i = 0; i < 200; i++) {
		const r = await once(s, token, body);
		if (r.status !== 500 && r.status !== 429) return r;
		await new Promise((f) => setTimeout(f, 20 + rnd() * 60));
	}
	throw new Error('never answered: ' + JSON.stringify(body));
};
const shift = (s: typeof SERVERS[number], ms: number) => fetch(`${at(s)}/__test?shift=${ms}`).then((r) => r.json());
const problems: string[] = [];
const check = (ok: boolean, what: string) => { if (!ok) problems.push(what); };

// --- Rated matches: every player plays two, one after the other, twenty pairs at once ---
const n = Number(MATCHES), pairs = Math.ceil(n / 2), tally = { rating: 1000, games: 20, wins: 10, losses: 10, best: 1000 };
cutting = Number(RATE);
// The queue sends again: past the ten calls a minute of one player, the clock moves on.
const t0 = Date.now(), clock = setInterval(() => shift('rated-match', 61_000), 2_000), waiting = Array.from({ length: pairs }, (_, i) => i);
const pair = async (i: number) => {
	const a = `cA${String(i).padStart(4, '0')}`, b = `cB${String(i).padStart(4, '0')}`, [ta, tb] = [await tokenOf(a), await tokenOf(b)];
	for (let g = 0; g < 2; g++) {
		const session = `cut-${i}-${g}-xx`;
		const start = (me: string, other: string, t: string) => until('rated-match', t, { action: 'start', session, mode: 'short', other, tally, theirs: 1000, nick: me });
		const [x, y] = [await start(a, b, ta), await start(b, a, tb)];
		check(x.status === 200 && y.status === 200, `${session}: a start refused, ${x.status} ${y.status}`);
		for (let e = 1; e <= 3; e++) {
			await once('rated-match', ta, { action: 'score', session, end: e, me: 2 * e, them: 0 });
			await once('rated-match', tb, { action: 'score', session, end: e, me: 0, them: 2 * e });
		}
		const word = (t: string, w: string) => until('rated-match', t, { action: 'end', session, word: w, how: 'played', ends: 4, me: w === 'won' ? 7 : 0, them: w === 'won' ? 0 : 7 });
		const ends = await Promise.all([word(ta, 'won'), word(tb, 'lost')]);
		check(ends.every((e) => e.status === 200), `${session}: an end refused, ${ends.map((e) => e.status)}`);
	}
};
await Promise.all(Array.from({ length: 20 }, async () => {
	for (let i; (i = waiting.shift()) !== undefined;) await pair(i);
}));
clearInterval(clock);
const ratedS = Math.round((Date.now() - t0) / 1000);

// --- Games over days: moves sent again until taken ---
const kit = { Boule: 'b', Avatar: 'a', Nick: 'n', Outfit: 'o', Rating: 1000 }, opt = { mode: 'daily1', points: 13, proto: '19' };
const games = await Promise.all(Array.from({ length: 12 }, async (_, i) => {
	const [th, tg] = [await tokenOf(`cH${i}xxxx`), await tokenOf(`cG${i}xxxx`)];
	const made = await until('async-game', th, { action: 'create', ...opt, kit });
	// A join whose answer was lost: the game is under way, its guest finds it in their list, as the phone does.
	const code = made.body.game.code;
	let joined = await until('async-game', tg, { action: 'join', code, proto: '19', kit });
	if (joined.status !== 200) {
		const list = await until('async-game', tg, { action: 'list' });
		const mine = (list.body.games as { id: string; code: string }[])[0];
		check(!!mine, `game ${i}: a join lost`);
		joined = { status: 200, body: { game: mine } };
	}
	let turn = joined.body.game.turn as number;
	for (let k = 0; k < 20; k++) {
		const r = await until('async-game', turn === 0 ? th : tg, { action: 'move', id: joined.body.game.id, n: k, move: { k }, next: 1 - turn, score: [0, 0], over: false });
		check(r.status === 200 && r.body.game.moves === k + 1, `game ${i}, move ${k}: ${r.status} ${JSON.stringify(r.body).slice(0, 100)}`);
		turn = 1 - turn;
	}
	return joined.body.game.id as string;
}));

// --- Searches: pairs met through the cuts, a poll that fails asked again two seconds later by the phone ---
let met = 0;
await Promise.all(Array.from({ length: 20 }, async (_, i) => {
	const [ta, tb] = [await tokenOf(`cS${i}xxxx`), await tokenOf(`cT${i}xxxx`)];
	const want = { action: 'seek', format: 1, points: 7, rated: false, account: true, tier: 1, blocked: [], proto: String(100 + i), nick: 'n' };
	const a = await until('matchmaker', ta, want);
	await until('matchmaker', ta, { action: 'poll', ticket: a.body.ticket, session: `cut-session-${i}` });
	const b = await until('matchmaker', tb, want);
	let r = b;
	for (let k = 0; k < 30 && r.body.result !== 'met'; k++) r = await until('matchmaker', tb, { action: 'poll', ticket: r.body.ticket ?? b.body.ticket });
	if (r.body.result === 'met' && r.body.host.session === `cut-session-${i}`) met++;
	else problems.push(`search ${i}: ${JSON.stringify(r.body).slice(0, 120)}`);
}));

// --- The network goes silent under every connection open: the servers must open others by themselves, nothing lost ---
cutting = 0;
const t1 = Date.now();
silence++;
const late = Array.from({ length: 4 }, (_, i) => i);
await Promise.all(late.map(async (i) => {
	const [a, b] = [`cL${i}xxxx`, `cM${i}xxxx`], [ta, tb] = [await tokenOf(a), await tokenOf(b)], session = `silent-${i}`;
	const start = (me: string, other: string, t: string) => until('rated-match', t, { action: 'start', session, mode: 'short', other, tally, theirs: 1000, nick: me });
	await Promise.all([start(a, b, ta), start(b, a, tb)]);
	await until('rated-match', ta, { action: 'end', session, word: 'won' });
	await until('rated-match', tb, { action: 'end', session, word: 'lost' });
}));
await until('async-game', await tokenOf('cH0xxxx'), { action: 'list' });
await until('matchmaker', await tokenOf('cS0xxxx'), { action: 'look', proto: '100', account: true, blocked: [] });
const silentS = Math.round((Date.now() - t1) / 1000);
check(silentS < 40, `${silentS} s to come back from a silent network`);

// --- The wire holds again: the passes finish what is left, then everything is counted ---
const cron = await tokenOf('cZ0000');
for (let i = 0; i < 6 + pairs / 2; i++) {
	await shift('rated-match', 121_000);
	await until('rated-match', cron, { action: 'mine' });
}
const db = connect({ host: pgHost, port: Number(pgPort), user: Deno.env.get('PGUSER')!, database: 'cuts_direct' });
const rows = async (table: string, columns: string) => (await db.from(table).select(columns)).data as Record<string, unknown>[];
const every = await rows('rated_matches', 'session, winner, ruled_at, one_word, two_word');
const matches = every.filter((m) => String(m.session).startsWith('cut-'));
check(every.filter((m) => String(m.session).startsWith('silent-') && String(m.winner).startsWith('cL')).length === 4, 'a match of the silence lost');
check(matches.length === pairs * 2, `${matches.length} matches kept of ${pairs * 2}`);
const unruled = matches.filter((m) => !m.ruled_at || !String(m.winner).startsWith('cA'));
check(unruled.length === 0, `${unruled.length} matches not ruled for their winner: ${JSON.stringify(unruled[0])}`);
const ratings = (await rows('ratings', 'player, games, wins, losses, rating, board_synced')).filter((r) => /^c[AB]/.test(String(r.player)));
const wrong = ratings.filter((r) => r.games !== 22 || r.wins !== (String(r.player).startsWith('cA') ? 12 : 10) || r.losses !== (String(r.player).startsWith('cA') ? 10 : 12));
check(ratings.length === pairs * 2 && wrong.length === 0, `${wrong.length} of ${ratings.length} ratings counted wrong: ${JSON.stringify(wrong[0])}`);
check(new Set(ratings.filter((r) => String(r.player).startsWith('cA')).map((r) => r.rating)).size === 1, 'the winners do not share one rating');
check(ratings.every((r) => r.board_synced === true), 'a ranking line never written');
check((await rows('rated_board_again', 'player')).length === 0, 'lines to write again left');
const moves = await rows('async_moves', 'game, n');
for (const id of games) check(moves.filter((m) => m.game === id).length === 20, `a game with ${moves.filter((m) => m.game === id).length} moves of 20`);
await db.end();

// --- A slow database: twenty-four queries of three seconds on four connections. Those that wait too long fail without being
// sent, and never take the others' connections with them ---
const slow = connect({ host: pgHost, port: Number(pgPort), user: Deno.env.get('PGUSER')!, database: 'cuts_direct', max: 4 });
const t2 = Date.now();
const crowd = await Promise.all(Array.from({ length: 24 }, async () => ({ r: await slow.rpc('test_sleep', { s: 3 }), s: Math.round((Date.now() - t2) / 1000) })));
const refused = crowd.filter((c) => c.r.error);
check(refused.length === 12 && refused.every((c) => c.r.error!.message.includes('busy') && c.s === 8), `a slow database: ${JSON.stringify(crowd.map((c) => [c.s, c.r.error?.message]))}`);
check(!(await slow.rpc('test_sleep', { s: 0 })).error, 'the line does not move on after a crowd');
await slow.end();
for (const h of hosts) { h.kill(); await h.status; }
l.close();
await Deno.remove(journal).catch(() => {});
const said = Object.entries(statuses).sort().map(([k, v]) => `${k}: ${v}`).join(', ');
if (problems.length) console.log(problems.slice(0, 15).join('\n'));
console.log(`${problems.length ? problems.length + ' wrong' : 'game_db_cuts: nothing lost, nothing twice'} | seed ${SEED}, ${cutIn} cuts before the query, ${cutBack} after it | ${pairs * 2} rated matches (${ratedS} s), ${games.length} games of 20 moves, ${met} searches met, ${silentS} s to come back from a silent network | ${said}`);
Deno.exit(problems.length ? 1 : 0);
