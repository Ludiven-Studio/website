// N players at one start against tournament_serve.sh (local only): all enter and pay, poll every 15 s as the phone does
// (or sooner when `next` says so), name their game when hosting and report it won through test_rule; the clock is moved
// on between rounds. Prints calls, failures, latency and the end of every pool.
//   deno run -A supabase/tests/tournament_load.ts [players=300] [port=8790]
const N = Number(Deno.args[0] ?? 300), PORT = Number(Deno.args[1] ?? 8790);
const URL_ = `http://127.0.0.1:${PORT}/`;
const lat: number[] = [];
let calls = 0, failed = 0;
const errors = new Map<string, number>();

async function call(player: string, body: Record<string, unknown>): Promise<Record<string, any>> {
	const t0 = performance.now();
	calls++;
	try {
		const r = await fetch(URL_, { method: 'POST', headers: { 'x-test-player': player, 'content-type': 'application/json' }, body: JSON.stringify(body) });
		const j = await r.json();
		if (!body.action?.toString().startsWith('test_')) lat.push(performance.now() - t0);
		if (r.status >= 500 || (r.status >= 400 && !['early', 'late'].includes(j.error))) {
			failed++;
			errors.set(`${body.action} ${r.status} ${j.error}`, (errors.get(`${body.action} ${r.status} ${j.error}`) ?? 0) + 1);
		}
		return j;
	} catch (e) {
		failed++;
		errors.set(`${body.action} ${e instanceof Error ? e.name : e}`, (errors.get(`${body.action} throw`) ?? 0) + 1);
		return {};
	}
}

const pct = (p: number) => {
	const s = [...lat].sort((a, b) => a - b);
	return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]) : 0;
};

const { slot } = await call('admin', { action: 'test_slot', inMinutes: 20, players: 0 });
const players = Array.from({ length: N }, (_, i) => `load-${i}`);
await Promise.all(players.map((p, i) => call(p, { action: 'enter', slot, nick: `Joueur ${i}`, elo: 800 + (i * 7919) % 900 })));
await call('admin', { action: 'test_clock', seconds: 19 * 60 });
await Promise.all(players.map((p) => call(p, { action: 'pay', slot })));
await call('admin', { action: 'test_clock', seconds: 70 });

const done = new Set<number>();
const t0 = performance.now();
for (let step = 0; step < 300; step++) {
	await call('admin', { action: 'test_tick' });
	// Every player polls once in this 15 s window, spread over it like real phones (compressed to 1.5 s here).
	const states = await Promise.all(players.map(async (p, i) => {
		await new Promise((r) => setTimeout(r, (i * 1500) / N));
		return { p, s: (await call(p, { action: 'poll', slot })).state };
	}));
	let over = 0;
	for (const { p, s } of states) {
		if (!s) continue;
		if (s.phase === 'over') over++;
		const g = s.game;
		if (s.phase === 'running' && g && g.result === null && !done.has(g.id)) {
			if (g.host) {
				await call(p, { action: 'session', slot, game: g.id, session: `u-${g.id}-xxxx` });
				done.add(g.id);
				await call('admin', { action: 'test_rule', game: g.id, winner: p });
			}
		}
	}
	if (over === N) break;
	await call('admin', { action: 'test_tick' });
	await call('admin', { action: 'test_clock', seconds: 15 });
}
const secs = (performance.now() - t0) / 1000;
const end = await Promise.all(players.map((p) => call(p, { action: 'mine' })));
const paid = end.reduce((a, r) => a + (r.prizes ?? []).reduce((b: number, x: { coins: number }) => b + x.coins, 0), 0);
console.log(JSON.stringify({
	players: N, calls, failed, errors: Object.fromEntries(errors), seconds: Math.round(secs),
	latencyMs: { p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), max: pct(1) },
	prizesPaid: paid, potExpected: N * 100,
}));
await call('admin', { action: 'test_clock', seconds: 0 });
