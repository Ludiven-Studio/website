// Pétanque Game's three servers under the phones of a busy evening, times a factor: how fast they answer, what they cost in
// processor and memory, and what comes back from the database. The mix is one day's (2026-12-25, read from the gateway's
// logs): 49,000 polls, 18,000 looks, 6,500 searches, 10,600 « mine », 1,580 rated matches with their scores, 4,000 calls of
// games over days; a peak hour is 8 % of the day. On a scratch database filled ten times over (game_db_load.sh), never
// production.
//   deno run -A … game_servers_load.ts <host:port> <times> <seconds> [rest URL]
import { exportJWK, generateKeyPair, SignJWT } from 'jsr:@panva/jose@6.1.0';

const [PG, TIMES = '10', SECONDS = '60', REST = ''] = Deno.args;
const [pgHost, pgPort] = PG.split(':');
const times = Number(TIMES), seconds = Number(SECONDS), DB = Deno.env.get('LOAD_DB') ?? 'load_direct';
const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
const TEST_JWK = JSON.stringify({ ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' });
const tokenOf = (player: string) =>
	new SignJWT({ project_id: 'project', sub: player }).setProtectedHeader({ alg: 'RS256', kid: 'test' })
		.setIssuer('https://player-auth.services.api.unity.com').setIssuedAt().setExpirationTime('90d').sign(privateKey);
const md5 = async (s: string) => {
	const { createHash } = await import('node:crypto');
	return createHash('md5').update(s).digest('hex');
};

/** A wire that counts what comes back and, `far`, takes LATENCY ms each way: the database is in Ireland, the servers in
 *  Germany (some 25 to 30 ms there and back). */
const LATENCY = Number(Deno.env.get('LATENCY') ?? 0) / 2;
function wire(to: { hostname: string; port: number }, far: boolean) {
	const seen = { down: 0 };
	const l = Deno.listen({ hostname: '127.0.0.1', port: 0 });
	(async () => {
		for await (const a of l) {
			const b = await Deno.connect(to);
			a.setNoDelay(); b.setNoDelay();
			const pipe = async (from: Deno.Conn, dest: Deno.Conn, down: boolean) => {
				let before: Promise<unknown> = Promise.resolve();
				try {
					for (;;) {
						const buf = new Uint8Array(65536), n = await from.read(buf);
						if (n === null) break;
						if (down) seen.down += n;
						const there = far && LATENCY ? new Promise((f) => setTimeout(f, LATENCY)) : Promise.resolve();
						// In the order they left, each its own time on the way.
						before = Promise.all([before, there]).then(async () => { for (let w = 0; w < n;) w += await dest.write(buf.subarray(w, n)); });
						before.catch(() => {});
					}
					await before;
				} catch { /* closed */ }
				for (const c of [from, dest]) try { c.close(); } catch { /* closed already */ }
			};
			pipe(a, b, false);
			pipe(b, a, true);
		}
	})();
	return { port: (l.addr as Deno.NetAddr).port, seen };
}

const SERVERS = ['matchmaker', 'rated-match', 'async-game'] as const, BASE = 8150;
type Server = typeof SERVERS[number];
const journal = await Deno.makeTempFile({ suffix: '.sqlite' });
const hosts: Record<string, { child: Deno.ChildProcess; wire: ReturnType<typeof wire> }> = {};
for (const [i, name] of SERVERS.entries()) {
	const w = wire(REST ? { hostname: '127.0.0.1', port: Number(new URL(REST).port) } : { hostname: pgHost, port: Number(pgPort) }, name !== 'matchmaker' || !!REST);
	const child = new Deno.Command(Deno.execPath(), {
		args: ['run', '-A', '--no-lock', '--node-modules-dir=none', new URL('./game_server_host.ts', import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, ''), name, String(BASE + i)],
		env: {
			TEST_JWK, UNITY_PROJECT_ID: 'project', UNITY_ENVIRONMENT_ID: 'env', UNITY_SERVICE_KEY_ID: 'k', UNITY_SERVICE_SECRET: 's', RATED_CRON_KEY: 'c', RATED_JOURNAL: journal,
			SUPABASE_URL: `http://127.0.0.1:${w.port}`, SUPABASE_SERVICE_ROLE_KEY: 'test',
			...(REST ? (Deno.env.get('BASE_FUNCTIONS') ? { FUNCTIONS: Deno.env.get('BASE_FUNCTIONS')! } : {}) : {
				GAME_DB_HOST: '127.0.0.1', GAME_DB_PORT: String(w.port), GAME_DB_LOCAL: '1', GAME_DB_NAME: DB, GAME_DB_USER: name === 'matchmaker' ? Deno.env.get('PGUSER')! : 'game_server',
				GAME_DB_MAX: name === 'async-game' ? '3' : '4',
			}),
		},
		stdout: 'piped', stderr: 'null',
	}).spawn();
	hosts[name] = { child, wire: w };
	const out = child.stdout.pipeThrough(new TextDecoderStream()).getReader();
	for (let said = ''; !said.includes('listening');) {
		const { value, done } = await out.read();
		if (done) throw new Error(name + ' did not start');
		said += value;
	}
	(async () => { while (!(await out.read()).done); })();
}
const usage = async (s: Server) => (await (await fetch(`http://127.0.0.1:${BASE + SERVERS.indexOf(s)}/__test?usage=1`)).json()).usage as { cpuMs: number; rssMb: number; heapMb: number };

const took: Record<string, number[]> = {}, bad: Record<string, number> = {};
const say = async (s: Server, token: string, body: Record<string, unknown>) => {
	const t = performance.now(), key = `${s} ${body.action}`;
	const r = await fetch(`http://127.0.0.1:${BASE + SERVERS.indexOf(s)}`, { method: 'POST', body: JSON.stringify(body), headers: { 'x-unity-token': token } })
		.then(async (r) => ({ status: r.status, body: await r.json() })).catch((e) => ({ status: 0, body: { error: String(e) } }));
	(took[key] ??= []).push(performance.now() - t);
	if (r.status !== 200) bad[`${key} ${r.status} ${r.body.error ?? ''}`] = (bad[`${key} ${r.status} ${r.body.error ?? ''}`] ?? 0) + 1;
	return r.body;
};
const sleep = (ms: number) => new Promise((f) => setTimeout(f, ms));
const until = performance.now() + seconds * 1000;
const going = () => performance.now() < until;

// What a second of the peak hour starts, times the factor.
const a = (day: number) => (day * 0.08 / 3600) * times;
const every = async (perSecond: number, start: (n: number) => Promise<unknown>) => {
	const all: Promise<unknown>[] = [];
	for (let n = 0, next = performance.now(); going(); n++) {
		next += -Math.log(1 - Math.random()) / perSecond * 1000;
		await sleep(Math.max(0, next - performance.now()));
		all.push(start(n));
	}
	await Promise.all(all);
};
let ids = 0;
const fresh = () => `L${Date.now().toString(36)}${ids++}`;
const known = async () => (await md5('p' + Math.floor(Math.random() * 60000))).slice(0, 28);
const tally = { rating: 1000, games: 20, wins: 10, losses: 10, best: 1040 };

/** One search: its public game open at the third call, met or left after fifteen seconds. */
const search = async () => {
	const p = fresh(), t = await tokenOf(p);
	let r = await say('matchmaker', t, { action: 'seek', proto: '30', format: 1, points: Math.random() < 0.7 ? 7 : 13, rated: Math.random() < 0.5, account: true, tier: 2, blocked: [], nick: p });
	for (let k = 0; k < 8 && r.ticket && r.result !== 'met' && r.result !== 'given'; k++) {
		await sleep(2000);
		r = await say('matchmaker', t, { action: 'poll', ticket: r.ticket, session: k > 0 ? 'open-' + p : null });
	}
	if (r.ticket) await say('matchmaker', t, { action: 'leave', ticket: r.ticket });
};
const rated = async () => {
	const old = Math.random() < 0.8, [x, y] = old ? [await known(), await known()] : [fresh(), fresh()], [tx, ty] = [await tokenOf(x), await tokenOf(y)], session = fresh();
	if (x === y) return;
	const start = (t: string, other: string) => say('rated-match', t, { action: 'start', session, mode: 'short', other, tally, theirs: 1000, nick: 'Joueur' });
	await Promise.all([start(tx, y), start(ty, x)]);
	for (let e = 1; e <= 6; e++) {
		await sleep(1500);
		await Promise.all([say('rated-match', tx, { action: 'score', session, end: e, me: e + 1, them: 0 }), say('rated-match', ty, { action: 'score', session, end: e, me: 0, them: e + 1 })]);
	}
	await say('rated-match', tx, { action: 'end', session, word: 'won', how: 'played', ends: 6, me: 7, them: 0 });
	await say('rated-match', ty, { action: 'end', session, word: 'lost', how: 'played', ends: 6, me: 0, them: 7 });
};
// Every two minutes, what each holds: a number that only climbs is a leak.
const held: string[] = [];
const watch = setInterval(async () => {
	held.push((await Promise.all(SERVERS.map(usage))).map((u) => `${u.heapMb}/${u.rssMb}`).join('  '));
}, 120_000);
const before = Object.fromEntries(await Promise.all(SERVERS.map(async (s) => [s, { ...(await usage(s)), down: hosts[s].wire.seen.down }])));
await Promise.all([
	every(a(6_500), search),
	every(a(18_400), async () => { const p = fresh(); await say('matchmaker', await tokenOf(p), { action: 'look', proto: '30', account: true, blocked: [] }); }),
	every(a(10_600), async () => { await say('rated-match', await tokenOf(await known()), { action: 'mine' }); }),
	every(a(1_580), rated),
	every(a(3_900), async () => { await say('async-game', await tokenOf((await md5('p' + Math.floor(Math.random() * 20000))).slice(0, 28)), { action: 'list' }); }),
]);
clearInterval(watch);
const span = (seconds + (performance.now() - until) / 1000);
console.log(`${REST ? 'REST' : 'direct'}, ${times} times the peak hour, ${seconds} s${LATENCY ? `, the database ${LATENCY * 2} ms away` : ''}`);
let total = 0;
for (const [k, v] of Object.entries(took).sort()) {
	v.sort((p, q) => p - q);
	total += v.length;
	console.log(`  ${k.padEnd(20)} ${String(v.length).padStart(6)} calls  median ${v[v.length >> 1].toFixed(1).padStart(6)} ms   95 % ${v[Math.floor(v.length * 0.95)].toFixed(1).padStart(6)}   worst ${v.at(-1)!.toFixed(0).padStart(5)}`);
}
console.log(`  ${(total / span).toFixed(0)} calls a second; refused: ${JSON.stringify(bad)}`);
for (const s of SERVERS) {
	const u = await usage(s), b = before[s];
	console.log(`  ${s.padEnd(12)} processor ${((u.cpuMs - b.cpuMs) / span / 10).toFixed(1)} % of one core, memory ${u.rssMb} MB, from the database ${((hosts[s].wire.seen.down - b.down) / span / 1024).toFixed(1)} KB/s`);
}
if (held.length) console.log(`  heap/memory every two minutes, ${SERVERS.join(', ')}:\n    ${held.join('\n    ')}`);
for (const h of Object.values(hosts)) { h.child.kill(); await h.child.status; }
await Deno.remove(journal).catch(() => {});
Deno.exit(0);
