// The server's side of the tournament's bad cases, one by one, on a scratch mm-db (never production): what bd9b9778
// decides, said plainly. Virtual clock, the service's own functions.
//   deno run --no-lock --node-modules-dir=none -A supabase/tests/tournament_server_cases.ts <port> <user> <db>_chaos
import postgres from 'npm:postgres@3.4.11';
const [port, user, db] = Deno.args;
if (!/^[a-z_0-9]+_chaos$/.test(db ?? '')) throw new Error('refused: a scratch database named *_chaos only');
const sql = postgres({ host: '127.0.0.1', port: Number(port), username: user, database: db, password: '', max: 4, onnotice: () => {}, connection: { statement_timeout: 2000 } });
type J = Record<string, any>;
let bad = 0;
const say = (id: string, what: string, ok = true) => { if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'WRONG'} ${id} ${what}`); };
const rpc = async (name: string, a: J = {}): Promise<any> => (await sql.unsafe(`select to_json(public.${name}(${Object.keys(a).map((k, i) => `${k} => $${i + 1}`).join(', ')})) as r`, Object.values(a) as any[]))[0].r;
const on = (s: number) => sql`update public.t_clock set offset_s = offset_s + ${s}`;
/** The service down for `s` seconds: no clock, no call. */
const down = async (s: number) => { await sql`update public.t_clock set offset_s = offset_s + ${s}, beat_at = beat_at - make_interval(secs => ${s})`; };
const tick = () => rpc('t_tick');
const poll = async (p: string, t: number) => { await rpc('t_seen', { p_player: p }); return (await rpc('t_state', { p_player: p, p_t: t })).state as J; };
const word = (p: string, g: number, w: string, me: number | null = null, them: number | null = null) => rpc('t_word', { p_player: p, p_game: g, p_word: w, p_me: me, p_them: them });
const reset = async () => {
	await sql`truncate public.tournaments, public.t_rewards, public.t_days restart identity cascade`;
	// The column only from the engine that holds a start back after an outage.
	await sql`update public.t_clock set offset_s = 0, beat_at = now()`;
	await sql`update public.t_clock set back_at = null`.catch(() => {});
};
const names = (n: number, k = '') => Array.from({ length: n }, (_, i) => `p${k}${i}`);
const slot = async (inS: number, trial = true) => Number((await sql`insert into public.tournaments (starts_at, trial) values (public.t_now() + make_interval(secs => ${inS}), ${trial}) returning id`)[0].id);
const join = async (t: number, ps: string[]) => { for (const [i, p] of ps.entries()) { await rpc('t_enter', { p_player: p, p_t: t, p_nick: p, p_elo: 2000 - i }); await rpc('t_pay', { p_player: p, p_t: t, p_by: 'coins' }); } };
/** A tournament of `ps` just started, everyone there. */
const started = async (ps: string[], trial = true) => { await reset(); const t = await slot(60, trial); await join(t, ps); await on(61); await tick(); for (const p of ps) await poll(p, t); return t; };
const games = async (t: number) => await sql`select * from public.t_games where tournament = ${t} and ruled_at is null order by id`;
const winAll = async (t: number) => { for (const g of await games(t)) { await word(g.a, Number(g.id), 'won', 7, 3); await word(g.b, Number(g.id), 'lost', 3, 7); } await tick(); };
const game = async (id: unknown) => (await sql`select * from public.t_games where id = ${Number(id)}`)[0];
const status = async (t: number) => (await sql`select status, present from public.tournaments where id = ${t}`)[0];

await sql`update public.t_settings set slots = '[]', trial_until = null, open_from = null`;

// E3: down over the start. The phones ask again between 0 and 15 s after the return, the first clock runs 10 s after it.
for (const d of [30, 60, 100, 130, 300]) for (const at of ['before', 'middle']) {
	await reset();
	const ps = names(10), t = await slot(600);
	await join(t, ps);
	// Everyone polled every 15 s until the service went: `before` ends just at the start, `middle` holds it.
	const back = at === 'before' ? 0 : d / 2;
	// Paid, then gone 3 minutes before the outage: absent whatever the wait.
	await rpc('t_enter', { p_player: 'gone', p_t: t, p_nick: 'gone', p_elo: 0 }); await rpc('t_pay', { p_player: 'gone', p_t: t, p_by: 'coins' });
	await on(600 - (d - back)); await tick(); for (const p of ps) await poll(p, t);
	await down(d);
	for (const [i, p] of ps.entries()) { if (1.5 * i >= 10) break; await poll(p, t); }
	await down(10); await tick();
	for (const [i, p] of ps.entries()) if (1.5 * i >= 10) await poll(p, t);
	for (let i = 0; i < 4; i++) { await on(10); await tick(); }
	const s = await status(t);
	say('E3', `down ${d} s, back ${back} s after the start: ${s.status}, ${s.present} of 10 drawn`, s.present === 10);
}
// E1, E2: down in a round, between two, before the final.
for (const d of [40, 130, 900, 3600]) {
	const ps = names(8), t = await started(ps);
	await on(200); await down(d); await tick();
	say('E1', `down ${d} s in round 1, nobody forfeits, the game still open: ${(await games(t)).length} games`, (await games(t)).length === 4);
	for (const p of ps) await poll(p, t);
	await winAll(t); await down(d); await tick();
	const g2 = await games(t);
	for (const p of ps) await poll(p, t);
	say('E2', `down ${d} s as round 2 opened: ${g2.length} games open`, g2.length === 4);
	await winAll(t); for (const p of ps) await poll(p, t); await winAll(t); for (const p of ps) await poll(p, t); await winAll(t); await down(d); await tick();
	for (const p of ps) await poll(p, t);
	await winAll(t);
	say('E1', `down ${d} s before the final: ${(await status(t)).status}`, (await status(t)).status === 'done');
}
// A round just opened, the phones not there yet, a cut under the minute: the 3 minutes are not moved on.
{ await reset(); const t = await slot(60); const ps = names(2); await join(t, ps); await on(61); await tick(); await on(125); await down(50); await on(10); await tick();
	const g = (await sql`select how from public.t_games where tournament = ${t} order by id limit 1`)[0]; say('E1b', `a cut of 50 s ends the 3 minutes of a round nobody had polled in: ${g.how ?? 'still open'}`); }
// A lone word before the outage: does the other still have its 90 s after it?
{ const t = await started(names(2)); const [g] = await games(t); await word(g.a, Number(g.id), 'won', 7, 2); await down(300); await tick(); const r = await game(g.id);
	say('E1c', `a lone word, then 5 min down: ${r.how ?? 'open'}, winner the one who spoke ${r.winner === g.a}`); }
// A2, A3, A6: the second of the start.
{ await reset(); const t = await slot(60), ps = names(3); await join(t, ps.slice(0, 2)); await rpc('t_enter', { p_player: 'p2', p_t: t, p_nick: 'p2', p_elo: 0 });
	await on(59.5 as number | 0 ? 59 : 59); const pay = await rpc('t_pay', { p_player: 'p2', p_t: t, p_by: 'coins' }); const twice = await rpc('t_pay', { p_player: 'p2', p_t: t, p_by: 'video' });
	const by = (await sql`select paid_by from public.t_entries where player = 'p2'`)[0].paid_by;
	say('A2', `paid 1 s before the start: ${pay}; A3 again: ${twice}, paid by ${by}`, pay === 'ok' && twice === 'ok' && by === 'coins');
	await on(1);
	say('A6', `after the hour, the clock not run yet: enter ${await rpc('t_enter', { p_player: 'late', p_t: t, p_nick: 'l', p_elo: 0 })}, pay ${await rpc('t_pay', { p_player: 'p2', p_t: t, p_by: 'coins' })}, leave ${await rpc('t_leave', { p_player: 'p1', p_t: t })}`);
	await tick(); say('A6', `drawn: ${(await status(t)).present}; leave after the draw: ${await rpc('t_leave', { p_player: 'p0', p_t: t })}`); }
// A11: the same account on two phones is one player. A5: gone for 90 s and for 3 min before the start.
for (const away of [90, 121, 180]) { await reset(); const t = await slot(600), ps = names(3); await join(t, ps); await on(600 - away); await poll('p2', t); await on(away); await poll('p0', t); await poll('p1', t); await tick();
	const e = (await sql`select out from public.t_entries where player = 'p2'`)[0]; say('A5', `last seen ${away} s before the start: ${e.out ? 'out' : 'drawn'}`, e.out === away > 120); }
// A8, A9.
for (const [n, trial] of [[1, true], [2, true], [3, true], [5, true], [5, false], [6, false], [7, false], [9, false], [16, false], [17, false], [33, false]] as [number, boolean][]) {
	const t = await started(names(n), trial); const ps = await sql`select size from public.t_pools where tournament = ${t} order by pool`;
	const f = n >= 4 ? 4 : 2;
	say(n < 6 ? 'A9' : 'A8', `${n} ${trial ? 'in a trial' : 'in public'}: ${(await status(t)).status}, pools ${ps.map((p) => p.size)}, finals ${f}`); }
// B12, B16, B20, B21, C6.
{ const t = await started(names(4)); const [g, h] = await games(t); const [A, B] = [Number(g.id), Number(h.id)];
	await word(g.a, A, 'lost', 3, 5); await word(g.b, A, 'lost', 5, 3); let r = await game(A);
	say('B12', `both say lost: ${r.how}, winner ${r.winner}`);
	await word(h.a, B, 'won', 7, 5); await word(h.b, B, 'lost', 4, 7); r = await game(B);
	say('B20', `won 7-5 against lost 4-7: ${r.how}, ${r.a_score}-${r.b_score}`, r.winner === h.a && r.a_score === 7 && r.b_score === 4);
	await tick(); say('C6', `a word for round 1 after round 2 was drawn: ${await word(g.a, A, 'won', 7, 0)}; the game's own: ${(await game(A)).how}`); }
{ const t = await started(names(4)); const [g] = await games(t); await word(g.a, Number(g.id), 'won', 6, 6); await word(g.b, Number(g.id), 'lost', 6, 6); const r = await game(g.id);
	say('B17', `won and lost, both 6-6: ${r.winner === g.a ? 'the winner said' : r.winner}, ${r.a_score}-${r.b_score}`); }
{ const t = await started(names(4)); const [g] = await games(t); await word(g.a, Number(g.id), 'won', 7, 2); await on(80); await tick(); const early = (await game(g.id)).how; await on(11); await tick(); const r = await game(g.id);
	say('B21', `one word alone: after 80 s ${early ?? 'open'}, after 91 s ${r.how} ${r.a_score}-${r.b_score}`, !early && r.winner === g.a); }
// B4/B5: seen, then gone for good, both or one, nobody speaks.
{ const t = await started(names(4)); await on(960 + 350); await tick(); const a = (await games(t)).length; await on(15); await tick(); say('B8', `seen by both, no word at all: open for 21 min 50 (${a} games), then ${(await sql`select distinct how from public.t_games where tournament = ${t} and round = 1`).map((x) => x.how)}`); }
// B15, B16.
{ await reset(); const t = await slot(60), ps = names(4); await join(t, ps); await on(61); await tick(); const [g, h] = await games(t); await poll(g.a, t); await on(175); await tick(); const early = (await game(g.id)).how; await on(6); await tick(); const r = await game(g.id), q = await game(h.id);
	say('B15', `the other never came: ${early ?? 'open'} at 175 s, ${r.how} ${r.a_score}-${r.b_score} at 181 s; B16 neither: ${q.how}, points ${(await sql`select sum(pts) as p from public.t_entries where player in (${h.a}, ${h.b})`)[0].p}`, !early && r.winner === g.a && !q.winner); }
// C7, C8, C9: the finals.
{ const ps = names(8), t = await started(ps); for (let i = 0; i < 3; i++) { await winAll(t); for (const p of ps) await poll(p, t); }
	const semis = (await games(t)).filter((g) => g.kind === 'semi');
	await Promise.all(semis.flatMap((g) => [word(g.a, Number(g.id), 'won', 7, 1), word(g.b, Number(g.id), 'lost', 1, 7)])); await tick();
	say('C7', `both semis at once: round 5 waits for the places games: ${(await sql`select round from public.t_pools where tournament = ${t}`)[0].round === 4}`);
	await winAll(t); const f = (await games(t)).find((g) => g.kind === 'final')!; await poll(f.b, t); await on(181); await tick(); const r = await game(f.id);
	const places = await sql`select player, place from public.t_entries where player in (${f.a}, ${f.b}) order by place`;
	say('C8', `a finalist gone: ${r.how}, the one there is place ${places.find((x) => x.player === f.b)!.place}`, r.winner === f.b); }
{ const ps = names(8), t = await started(ps); for (let i = 0; i < 3; i++) { await winAll(t); for (const p of ps) await poll(p, t); }
	const semis = (await games(t)).filter((g) => g.kind === 'semi'); for (const g of await games(t)) if (g.kind === 'place') { await word(g.a, Number(g.id), 'won'); await word(g.b, Number(g.id), 'lost'); }
	await word(semis[0].b, Number(semis[0].id), 'won', 4, 2); await on(91); await tick(); await word(semis[1].a, Number(semis[1].id), 'won'); await word(semis[1].b, Number(semis[1].id), 'lost'); await tick();
	const f = (await games(t)).find((g) => g.kind === 'final')!; say('C9', `a semi-finalist gone: the other is in the final: ${[f.a, f.b].includes(semis[0].b)}`, [f.a, f.b].includes(semis[0].b)); }
// Nobody at the final: who is first?
{ const ps = names(8), t = await started(ps); for (let i = 0; i < 3; i++) { await winAll(t); for (const p of ps) await poll(p, t); } await winAll(t); const f = (await games(t)).find((g) => g.kind === 'final')!; await on(181); await tick();
	say('C8b', `neither finalist came: ${(await game(f.id)).how}, first the better ranked: ${(await sql`select place from public.t_entries where player = ${f.a}`)[0].place === 1}, ${(await status(t)).status}`); }
// E5, E6: names of the Unity game twice, and an old one late.
{ const t = await started(names(2)); const [g] = await games(t); const id = Number(g.id), n = (s: string) => rpc('t_session', { p_player: g.host, p_game: id, p_session: s });
	const r = await Promise.all([n('first-game'), n('first-game')]); await n('second-game'); const late = await n('first-game'); say('E6', `the name twice at once: ${r}; an old name after a newer one: ${late}, the game now ${(await game(id)).session}`, (await game(id)).session === 'second-game'); }
{ const t = await started(names(2)); const [g] = await games(t); const id = Number(g.id); const r = await Promise.all([word(g.a, id, 'won', 7, 2), word(g.a, id, 'won', 7, 2), word(g.b, id, 'lost', 2, 7), word(g.b, id, 'lost', 2, 7)]); const e = await sql`select pts from public.t_entries order by pts`; say('E5', `each word twice at once: ${r}, points ${e.map((x) => x.pts)}`, e.map((x) => x.pts).join() === '1,3'); }
// E7, E8: a player gone for good stays busy until the pool ends; one still inside is refused the next.
{ const ps = names(4), t = await started(ps); const u = await slot(1200); for (const p of ps) await rpc('t_enter', { p_player: p, p_t: u, p_nick: p, p_elo: 0 });
	say('E7', `paying the next while inside: ${await rpc('t_pay', { p_player: 'p0', p_t: u, p_by: 'coins' })}`);
	// p3 left for good after round 1; the others play on, 12 minutes a round.
	await winAll(t); let mins = 0; for (; mins < 200 && (await status(t)).status === 'running'; mins++) { await on(60); for (const p of ps.slice(0, 3)) await poll(p, t); if (mins % 12 === 11) for (const g of await games(t)) { if (g.a !== 'p3') await word(g.a, Number(g.id), g.b === 'p3' || g.a < g.b ? 'won' : 'lost'); if (g.b !== 'p3') await word(g.b, Number(g.id), g.a === 'p3' || g.b < g.a ? 'won' : 'lost'); } await tick(); }
	say('E8', `one who left for good after round 1 is free again after ${mins} min, as the others: ${(await status(t)).status}`); }
// A poll of the next slot counts as presence at the game of the first: a forfeit held back.
{ const ps = names(2), t = await started(ps); await winAll(t); const u = await slot(1200); await rpc('t_enter', { p_player: 'p1', p_t: u, p_nick: 'p1', p_elo: 0 }); await poll('p0', t); await poll('p1', u); await on(181); await tick();
	const g = (await sql`select how from public.t_games where tournament = ${t} and round = 2`)[0]; say('E7b', `p1 looks at another slot only, absent from its round 2: ${g.how ?? 'no forfeit'}`); }
// Two big tournaments due after a long outage, every wave late: one clock run draws them under the service's 2 s.
for (const n of [100, 300]) { await reset(); const a = await slot(60, false), b = await slot(120, false);
	for (const [t, k] of [[a, 'x'], [b, 'y']] as [number, string][]) await sql`insert into public.t_entries (tournament, player, nick, elo, paid_at, seen_at) select ${t}, ${k} || i, 'n', (i * 37 % 2000)::smallint, public.t_now(), public.t_now() + interval '1 hour' from generate_series(1, ${n}) i`;
	await down(3600); const at: number[] = []; for (let i = 0; i < 5; i++) { const s = performance.now(); await tick(); at.push(Math.round(performance.now() - s)); await on(10); }
	const g = (await sql`select count(*) as n from public.t_games`)[0].n; say('E10', `two of ${n} players after an hour down: clock runs of ${at} ms, ${g} games`, Math.max(...at) < 1000 && Number(g) >= n); }
console.log(bad ? `${bad} wrong` : 'all as wanted');
await sql.end();
