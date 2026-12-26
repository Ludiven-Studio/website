// Pétanque Game's three servers through the same games twice, once on the REST way and once asking Postgres directly
// (functions/_shared/gameDb.ts): every answer to a phone, every write to Unity's rankings and every table at the end must
// be the same. BASE_FUNCTIONS, on the REST side only: the functions before the change. Then what each way costs, in requests and bytes. Run by game_db.sh, on scratch databases (never production).
import { connect } from '../functions/_shared/gameDb.ts';
import { exportJWK, generateKeyPair, SignJWT } from 'jsr:@panva/jose@6.1.0';

const [REST, PG] = Deno.args;
const [pgHost, pgPort] = PG.split(':');
const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
const TEST_JWK = JSON.stringify({ ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' });
const tokens = new Map<string, string>();
const tokenOf = async (player: string): Promise<string> => {
	if (!tokens.has(player)) {
		tokens.set(player, await new SignJWT({ project_id: 'project', sub: player }).setProtectedHeader({ alg: 'RS256', kid: 'test' })
			.setIssuer('https://player-auth.services.api.unity.com').setIssuedAt().setExpirationTime('90d').sign(privateKey));
	}
	return tokens.get(player)!;
};

/** A wire that counts what comes back over it: the plan's egress is what the database sends. */
function wire(to: { hostname: string; port: number }) {
	const seen = { down: 0, up: 0, turns: 0 };
	const l = Deno.listen({ hostname: '127.0.0.1', port: 0 });
	(async () => {
		for await (const a of l) {
			const b = await Deno.connect(to);
			const pipe = async (from: Deno.Conn, dest: Deno.Conn, key: 'down' | 'up') => {
				const buf = new Uint8Array(65536);
				try {
					for (let n; (n = await from.read(buf)) !== null;) {
						seen[key] += n;
						if (key === 'up') seen.turns++;
						for (let w = 0; w < n;) w += await dest.write(buf.subarray(w, n));
					}
				} catch { /* closed */ }
				for (const c of [from, dest]) try { c.close(); } catch { /* closed already */ }
			};
			pipe(a, b, 'up');
			pipe(b, a, 'down');
		}
	})();
	return { port: (l.addr as Deno.NetAddr).port, seen, close: () => l.close() };
}

type Line = { what: string; status: number; body: unknown };
const SERVERS = ['matchmaker', 'rated-match', 'async-game'] as const;
type Server = typeof SERVERS[number];

async function run(way: 'rest' | 'direct', basePort: number) {
	const lines: Line[] = [], cost: Record<string, { down: number; turns: number }> = {};
	const hosts: Deno.ChildProcess[] = [];
	const wires: Record<string, ReturnType<typeof wire>> = {};
	const journal = await Deno.makeTempFile({ suffix: '.sqlite' });
	for (const [i, name] of SERVERS.entries()) {
		const w = wires[name] = wire(way === 'rest' ? { hostname: '127.0.0.1', port: Number(new URL(REST).port) } : { hostname: pgHost, port: Number(pgPort) });
		const child = new Deno.Command(Deno.execPath(), {
			args: ['run', '-A', '--no-lock', '--node-modules-dir=none', new URL('./game_server_host.ts', import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, ''), name, String(basePort + i)],
			env: {
				TEST_JWK, UNITY_PROJECT_ID: 'project', UNITY_ENVIRONMENT_ID: 'env', UNITY_SERVICE_KEY_ID: 'k', UNITY_SERVICE_SECRET: 's', RATED_CRON_KEY: 'cron-test',
				RATED_JOURNAL: journal, ...(way === 'rest' && Deno.env.get('BASE_FUNCTIONS') ? { FUNCTIONS: Deno.env.get('BASE_FUNCTIONS')! } : {}), SUPABASE_URL: `http://127.0.0.1:${way === 'rest' ? w.port : 9}`, SUPABASE_SERVICE_ROLE_KEY: 'test',
				...(way === 'rest' ? {} : {
					GAME_DB_HOST: '127.0.0.1', GAME_DB_PORT: String(w.port), GAME_DB_LOCAL: '1', GAME_DB_NAME: 'twin_direct',
					GAME_DB_USER: name === 'matchmaker' ? Deno.env.get('PGUSER')! : 'game_server',
				}),
			},
			stdout: 'piped', stderr: 'inherit',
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
	const at = (s: Server) => `http://127.0.0.1:${basePort + SERVERS.indexOf(s)}`;
	const say = async (s: Server, player: string | null, body: Record<string, unknown>, headers: Record<string, string> = {}): Promise<Record<string, unknown>> => {
		const r = await fetch(at(s), { method: 'POST', body: JSON.stringify(body), headers: { ...(player ? { 'x-unity-token': await tokenOf(player) } : {}), ...headers } });
		const answer = await r.json();
		lines.push({ what: `${s} ${player ?? '-'} ${JSON.stringify(body).slice(0, 160)}`, status: r.status, body: answer });
		return answer;
	};
	const later = async (s: Server, ms: number, fail = 0) => {
		const { calls } = await (await fetch(`${at(s)}/__test?shift=${ms}&fail=${fail}`)).json();
		return calls as string[];
	};
	const settle = () => new Promise((r) => setTimeout(r, 250));
	const measured = async (label: string, s: Server, n: number, fn: () => Promise<void>) => {
		const w = wires[s].seen, before = { ...w };
		await fn();
		await settle();
		cost[label] = { down: Math.round((w.down - before.down) / n), turns: Math.round((w.turns - before.turns) / n * 10) / 10 };
	};

	// --- rated-match ---
	const R = 'rated-match' as const, tally = { rating: 1000, games: 12, wins: 6, losses: 6, best: 1040 };
	const start = (s: string, me: string, other: string, mode = 'short', t = tally) =>
		say(R, me, { action: 'start', session: s, mode, other, tally: t, theirs: 1000, nick: 'N ' + me, version: '1.0.40' });
	const score = (s: string, p: string, end: number, me: number, them: number) => say(R, p, { action: 'score', session: s, end, me, them });
	const end = (s: string, p: string, word: string, more: Record<string, unknown> = {}) => say(R, p, { action: 'end', session: s, word, ...more });
	const mine = (p: string, sessions?: string[]) => say(R, p, { action: 'mine', ...(sessions ? { sessions } : {}) });
	const lineWrites: string[] = [];
	const wait = async (ms: number, fail = 0) => { await settle(); lineWrites.push(...(await later(R, ms, fail)).sort()); };

	await say(R, null, { action: 'mine' });
	await say(R, 'pA0001', { action: 'nothing' });
	await say(R, 'pA0001', { action: 'start', session: 'x' });
	await mine('pA0001');
	const whole = async (s: string, a: string, b: string) => {
		await start(s, a, b);
		await start(s, b, a);
		for (const [i, [x, y]] of [[2, 0], [2, 1], [4, 1], [4, 3], [6, 3], [7, 3]].entries()) {
			await score(s, a, i + 1, x, y);
			await score(s, b, i + 1, y, x);
		}
		await end(s, a, 'won', { how: 'played', ends: 6, me: 7, them: 3 });
		await end(s, b, 'lost', { how: 'played', ends: 6, me: 3, them: 7 });
	};
	await whole('match-01', 'pA0001', 'pB0001');
	await wait(61_000);
	await measured('rated-match: one match, start to ruling', R, 20, async () => {
		for (let i = 0; i < 20; i++) await whole(`match-1${String(i).padStart(2, '0')}`, `pC${String(i).padStart(4, '0')}`, `pD${String(i).padStart(4, '0')}`);
	});
	await wait(200_000);
	await measured('rated-match: « mine », once', R, 20, async () => {
		for (let i = 0; i < 20; i++) await mine(`pC${String(i).padStart(4, '0')}`, ['match-01']);
	});
	await wait(61_000);
	await mine('pA0001', ['match-01', 'nope-0001']);
	await mine('pB0001', ['match-01']);
	// Said again, and late: nothing moves.
	await start('match-01', 'pA0001', 'pB0001');
	await end('match-01', 'pB0001', 'won');
	await score('match-01', 'pB0001', 7, 9, 7);
	await wait(61_000);

	// One leaves while losing: the other's word alone, ruled by the sweep; the coins owed, claimed once.
	await start('match-02', 'pA0002', 'pB0002');
	await start('match-02', 'pB0002', 'pA0002');
	for (const [i, [x, y]] of [[3, 0], [5, 0], [6, 0]].entries()) { await score('match-02', 'pA0002', i + 1, x, y); await score('match-02', 'pB0002', i + 1, y, x); }
	await end('match-02', 'pA0002', 'won', { how: 'gone', ends: 3, me: 6, them: 0 });
	await mine('pA0002', ['match-02']);
	await wait(130_000);
	await mine('pE0000');
	await wait(200_000);
	await mine('pE0000');
	await mine('pA0002', ['match-02']);
	await say(R, 'pA0002', { action: 'claim', session: 'match-02' });
	await say(R, 'pA0002', { action: 'claim', session: 'match-02' });
	await mine('pA0002');
	await mine('pB0002');
	// The one who left comes back: their connection had failed, the abandon is lifted.
	await end('match-02', 'pB0002', 'void', { how: 'cut', cutS: 20 });
	await mine('pB0002');
	await wait(61_000);

	// Both say « won »; both leave; one start alone; two starts that do not match.
	await start('match-03', 'pA0003', 'pB0003');
	await start('match-03', 'pB0003', 'pA0003');
	await end('match-03', 'pA0003', 'won');
	await end('match-03', 'pB0003', 'won');
	await start('match-04', 'pA0004', 'pB0004', 'classic');
	await start('match-04', 'pB0004', 'pA0004', 'classic');
	await score('match-04', 'pA0004', 1, 3, 0);
	await score('match-04', 'pB0004', 1, 0, 3);
	await start('match-05', 'pA0005', 'pB0005');
	await start('match-05', 'pC0005', 'pA0005');
	await start('match-05', 'pB0005', 'pC0005');
	await wait(31 * 60_000);
	await say(R, null, { action: 'sweep' }, { 'x-cron-key': 'wrong' });
	await say(R, null, { action: 'sweep' }, { 'x-cron-key': 'cron-test' });
	for (const p of ['pA0003', 'pB0003', 'pA0004', 'pB0004', 'pA0005', 'pB0005']) await mine(p, ['match-03', 'match-04', 'match-05']);

	// An account deleted in the middle of a match, its row just read: no trace of it comes back.
	await start('match-06', 'pA0006', 'pB0006');
	await start('match-06', 'pB0006', 'pA0006');
	await score('match-06', 'pA0006', 1, 2, 0);
	await score('match-06', 'pB0006', 1, 0, 2);
	await say(R, 'pA0006', { action: 'forget' });
	await score('match-06', 'pA0006', 2, 4, 0);
	await end('match-06', 'pA0006', 'won');
	await end('match-06', 'pB0006', 'lost');
	await start('match-07', 'pA0006', 'pB0006');
	await say(R, 'pA0006', { action: 'forget' });
	await wait(16 * 60_000);
	await say(R, null, { action: 'sweep' }, { 'x-cron-key': 'cron-test' });
	await mine('pB0006', ['match-06']);

	// Unity refuses the rankings' writes for a while: written again by the next passes.
	await wait(61_000, 4);
	await whole('match-08', 'pA0008', 'pB0008');
	for (let i = 0; i < 4; i++) { await wait(6 * 60_000); await mine('pE0000'); }
	// A phone gone wild.
	for (let i = 0; i < 12; i++) await mine('pF0000');
	// Many matches at once, both phones of each together.
	await wait(61_000);
	const crowd = Array.from({ length: 12 }, (_, i) => i);
	const quiet = lines.length;
	await Promise.all(crowd.map(async (i) => {
		const s = `match-9${String(i).padStart(2, '0')}`, a = `pG${String(i).padStart(4, '0')}`, b = `pH${String(i).padStart(4, '0')}`;
		await start(s, a, b);
		await start(s, b, a);
		await Promise.all([score(s, a, 1, 2, 0), score(s, b, 1, 0, 2)]);
		await Promise.all([end(s, a, 'won'), end(s, b, 'lost')]);
	}));
	// In whatever order they came: whether the match was ruled as this phone's word came depends on it, its result does not.
	const crowded = lines.splice(quiet).map((l) => `${l.what} ${l.status} ${JSON.stringify((l.body as { ok?: boolean }).ok)}`).sort();
	lines.push({ what: 'twelve matches at once', status: 0, body: crowded });
	for (const i of crowd) await mine(`pG${String(i).padStart(4, '0')}`, [`match-9${String(i).padStart(2, '0')}`]);
	await wait(200_000);
	// Their lines to write again, ten a pass.
	for (let i = 0; i < 6; i++) { await mine('pE0000'); await wait(31_000); }
	// A day on (the last case: the database's own clock does not move): a match nobody ended counts for nobody.
	await start('match-20', 'pA0020', 'pB0020');
	await start('match-20', 'pB0020', 'pA0020');
	await wait(25 * 3600_000);
	await say(R, null, { action: 'sweep' }, { 'x-cron-key': 'cron-test' });
	for (const p of ['pA0020', 'pA0005']) await mine(p, ['match-20', 'match-05']);
	await mine('pE0000');
	for (let i = 0; i < 3; i++) { await wait(6 * 60_000); await mine('pE0000'); }
	await wait(0);

	// --- async-game ---
	const G = 'async-game' as const, kit = (n: string) => ({ Boule: 'b1', Avatar: 'a "1"', Nick: n, Outfit: 'o', Rating: 1010 });
	const opt = { mode: 'daily1', points: 13, proto: '19' };
	const idOf = (a: Record<string, unknown>) => (a.game as { id: string }).id;
	const made = await say(G, 'pA0001', { action: 'create', ...opt, kit: kit('Zoé'), surface: 2, pitch: 1, rules: '2027', aim: 'regional' });
	await say(G, 'pA0001', { action: 'join', code: (made.game as { code: string }).code, proto: '19', kit: kit('Zoé') });
	await say(G, 'pB0001', { action: 'join', code: 'ZZZZZZ', proto: '19', kit: kit('Bob') });
	await say(G, 'pB0001', { action: 'join', code: (made.game as { code: string }).code, proto: '18', kit: kit('Bob') });
	const joined = await say(G, 'pB0001', { action: 'join', code: (made.game as { code: string }).code, proto: '19', kit: kit('Bob'), rules: '2027', aim: 'regional' });
	const g1 = idOf(joined);
	let turn = (joined.game as { turn: number }).turn;
	const P = ['pA0001', 'pB0001'];
	await measured('async-game: one move', G, 12, async () => {
		for (let n = 0; n < 12; n++) {
			const body = { action: 'move', id: g1, n, move: { v: [n, 0.125, -1e-9], t: 'é"\\' }, ruling: { r: n }, next: n % 3 === 2 ? turn : 1 - turn, score: [0, 0], over: false };
			await say(G, P[turn], body);
			turn = body.next;
		}
	});
	await say(G, P[turn], { action: 'move', id: g1, n: 11, move: { other: 1 }, next: 0, score: [0, 0] });
	await say(G, P[1 - turn], { action: 'move', id: g1, n: 12, move: { v: 1 }, next: 0, score: [0, 0] });
	await say(G, P[turn], { action: 'move', id: g1, n: 14, move: { v: 1 }, next: 0, score: [0, 0] });
	for (const p of P) for (const k of [3, 12]) await say(G, p, { action: 'state', id: g1, k, state: { balls: [[1.5, 2.25]], k } });
	for (const p of P) for (const from of [0, 5, 12]) await say(G, p, { action: 'get', id: g1, from });
	for (const n of [5, 3, 99]) await say(G, 'pA0001', { action: 'seen', id: g1, n });
	await say(G, 'pC0001', { action: 'get', id: g1, from: 0 });
	await say(G, 'pC0001', { action: 'get', id: '00000000-0000-4000-8000-000000000000', from: 0 });
	const waiting = await say(G, 'pA0001', { action: 'seek', ...opt, kit: kit('Zoé') });
	await say(G, 'pA0001', { action: 'seek', ...opt, kit: kit('Zoé') });
	await say(G, 'pC0001', { action: 'seek', ...opt, kit: kit('Chloé') });
	await say(G, 'pC0001', { action: 'resign', id: idOf(waiting) });
	await say(G, 'pC0001', { action: 'resign', id: idOf(waiting) });
	const open = await say(G, 'pC0001', { action: 'create', ...opt, points: 7, kit: kit('Chloé') });
	await say(G, 'pA0001', { action: 'cancel', id: idOf(open) });
	await say(G, 'pC0001', { action: 'cancel', id: idOf(open) });
	for (let i = 0; i < 6; i++) await say(G, 'pA0001', { action: 'create', ...opt, kit: kit('Zoé') });
	await measured('async-game: « list », nine games', G, 10, async () => {
		for (let i = 0; i < 10; i++) await say(G, 'pA0001', { action: 'list' });
	});
	await say(G, 'pA0001', { action: 'forget' });
	for (const p of ['pA0001', 'pB0001', 'pC0001']) await say(G, p, { action: 'list' });

	// --- matchmaker ---
	const M = 'matchmaker' as const, want = { proto: '19', format: 1, points: 7, rated: false, account: true, tier: 2, blocked: [] as string[] };
	const seek = async (p: string, more: Record<string, unknown> = {}) => (await say(M, p, { action: 'seek', ...want, nick: 'N ' + p, ...more })).ticket as string;
	const poll = (p: string, ticket: string, more: Record<string, unknown> = {}) => say(M, p, { action: 'poll', ticket, ...more });
	await say(M, 'pA0001', { action: 'look', proto: '19', account: true, blocked: [] });
	const a = await seek('pA0001');
	await poll('pA0001', a);
	await poll('pA0001', a, { session: 'session-a1' });
	await say(M, 'pB0001', { action: 'look', proto: '19', account: true, blocked: [] });
	const b = await seek('pB0001');
	await poll('pA0001', a);
	const met = await poll('pB0001', b);
	await say(M, 'pB0001', { action: 'taken', ticket: b, host: (met.host as { id: string }).id });
	await poll('pA0001', a);
	await poll('pB0001', b, { session: 'session-b1' });
	const c = await seek('pC0001', { points: 13, rated: true, blocked: ['pA0001'] });
	await poll('pC0001', c, { pick: a });
	await poll('pC0001', c, { widen: true, pick: b });
	await say(M, 'pC0001', { action: 'leave', ticket: c });
	await poll('pC0001', c);
	await poll('pB0001', a);
	await say(M, 'pB0001', { action: 'leave', ticket: a });
	await say(M, 'pA0001', { action: 'poll', ticket: 'nope' });
	await say(M, 'pA0001', { action: 'seek', ...want, points: 9 });
	await measured('matchmaker: one poll', M, 10, async () => { for (let i = 0; i < 10; i++) await poll('pA0001', a); });
	for (const [p, t] of [['pA0001', a], ['pB0001', b]]) await say(M, p, { action: 'leave', ticket: t });

	for (const h of hosts) { h.kill(); await h.status; }
	for (const w of Object.values(wires)) w.close();
	await Deno.remove(journal).catch(() => {});
	return { lines, lineWrites, cost };
}

/** What was said, comparable: ids the database draws by order of appearance, a wait in seconds left out, and the instants
 *  apart, counted from the run's start. */
interface Said {
	text: string;
	at: number[];
}
function plain(v: unknown, t0: number): Said {
	const ids = new Map<string, string>(), at: number[] = [];
	const text = JSON.stringify(v, (k, x) => {
		if (k === 'waited') return '<s>';
		if (typeof x !== 'string') return x;
		if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(x)) return at.push(Date.parse(x) - t0), '<t>';
		return x.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => ids.get(id) ?? (ids.set(id, `#${ids.size + 1}`), `#${ids.size}`));
	});
	return { text, at };
}
/** The same words, and each instant within what one run may be slower than the other. */
const alike = (a?: Said, b?: Said): boolean => !!a && !!b && a.text === b.text && a.at.every((x, i) => Math.abs(x - b.at[i]) < 40_000);
const show = (s?: Said) => (s ? `${s.text} ${s.at.map((x) => Math.round(x / 1000)).join(' ')}` : 'nothing');

async function told(way: 'rest' | 'direct', port: number) {
	const t0 = Date.now();
	const r = await run(way, port);
	return { ...r, t0, said: r.lines.map((l) => plain([l.what, l.status, l.body], t0)) };
}

const rest = await told('rest', 8120), direct = await told('direct', 8130);
let failed = 0;
for (let i = 0; i < Math.max(rest.said.length, direct.said.length); i++) {
	if (alike(rest.said[i], direct.said[i])) continue;
	if (++failed <= 12) console.log(`DIFFERENT\n  rest   ${show(rest.said[i])}\n  direct ${show(direct.said[i])}`);
}
// The same lines written as many times; one left for a later pass may fall on either side of a step.
const writes = (r: typeof rest) => r.lineWrites.toSorted().join('\n');
if (writes(rest) !== writes(direct)) {
	failed++;
	const [x, y] = [rest.lineWrites, direct.lineWrites];
	console.log(`DIFFERENT rankings: rest ${x.length}, direct ${y.length}`, x.filter((l) => !y.includes(l)).slice(0, 5), y.filter((l) => !x.includes(l)).slice(0, 5));
}

// The tables at the end, whole: read as their owner, instants to within a few minutes.
const owner = (database: string) => connect({ host: pgHost, port: Number(pgPort), user: Deno.env.get('PGUSER')!, database });
const [x, y] = [owner('twin_rest'), owner('twin_direct')];
const TABLES = {
	rated_matches: ['session'], ratings: ['player', 'mode'], rated_board_again: ['player', 'mode'], rated_seen: ['session'], account_erased: ['id_hash'],
	account_erasures: ['player'], async_games: ['created_at'], async_moves: ['n'], async_states: ['k'], mm_tickets: ['entered_at'], mm_days: ['day'],
};
const rowsOf: string[] = [];
for (const [table, order] of Object.entries(TABLES)) {
	const read = async (db: typeof x, t0: number) => {
		const r = await order.reduce((q, c) => q.order(c), db.from(table).select('*'));
		if (r.error) throw new Error(table + ': ' + r.error.message);
		return (r.data as unknown[]).map((v) => plain(v, t0));
	};
	const [a, b] = [await read(x, rest.t0), await read(y, direct.t0)];
	rowsOf.push(`${table} ${a.length}`);
	const off = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).filter((i) => !alike(a[i], b[i]));
	if (off.length === 0) continue;
	failed++;
	console.log(`DIFFERENT table ${table}: rest ${a.length} rows, direct ${b.length}, ${off.length} off\n  ${show(a[off[0]])}\n  ${show(b[off[0]])}`);
}
await Promise.all([x.end(), y.end()]);
const statuses = Object.entries(Object.groupBy(direct.lines, (l) => String(l.status))).map(([s, l]) => `${s}: ${l!.length}`).join(', ');
console.log(failed ? `${failed} different` : `game_servers_twin: ${direct.said.length} answers alike (${statuses}), ${direct.lineWrites.length} ranking writes alike, tables alike (rows: ${rowsOf.join(', ')})`);
console.log('what each way takes back from the database, bytes (and trips):');
for (const k of Object.keys(rest.cost)) console.log(`  ${k.padEnd(44)} rest ${String(rest.cost[k].down).padStart(7)} (${rest.cost[k].turns})   direct ${String(direct.cost[k].down).padStart(6)} (${direct.cost[k].turns})`);
Deno.exit(failed ? 1 : 0);
