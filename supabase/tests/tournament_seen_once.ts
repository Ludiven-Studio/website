// A player who comes once to a public game then is gone, through the real service: the one still there wins after the 3
// minutes, unless rated-match knows a match of the two; not just after an outage. And Supabase silent: the clock goes on, the
// matches played wait for their ruling.
//   deno run --no-lock --node-modules-dir=none -A supabase/tests/tournament_seen_once.ts <pg port> <user>      (loopback only)
import postgres from 'npm:postgres@3.4.11';
const [pgPort, user] = Deno.args, PORT = 8815;
const text = (p: string) => Deno.readTextFileSync(new URL(p, import.meta.url));
const open = (db: string) => postgres({ host: '127.0.0.1', port: Number(pgPort), username: user, database: db, password: '', max: 2, onnotice: () => {} });
const root = open('postgres');
for (const k of ['mm', 'sb']) { await root.unsafe(`drop database if exists once_${k} with (force)`); await root.unsafe(`create database once_${k}`); }
for (const r of ['anon', 'authenticated', 'service_role']) if (!(await root`select 1 from pg_roles where rolname = ${r}`).length) await root.unsafe(`create role ${r}`);
const mm = open('once_mm'), sb = open('once_sb');
await mm.unsafe(text('../mm-db/20261228020000_tournaments.sql')).simple();
await mm.unsafe(text('tournament_local.sql')).simple();
await sb.unsafe(text('../migrations/20261216090000_rated_matches.sql')).simple();
await sb.unsafe(`alter table public.rated_matches add column one_score smallint, add column two_score smallint;
	create table public.account_erasures (player text primary key); create table public.account_erased (id_hash text primary key)`).simple();
await mm`update public.t_settings set slots = '[]', trial_until = null, open_from = null`;
const service = new Deno.Command(Deno.execPath(), {
	args: ['run', '--no-lock', '--node-modules-dir=none', '-A', new URL('../functions/tournament/index.ts', import.meta.url).href], stdin: 'null', stdout: 'null', stderr: 'null',
	env: { T_DB_HOST: '127.0.0.1', T_DB_PORT: pgPort, T_DB_USER: user, T_DB_NAME: 'once_mm', T_DB_LOCAL: '1', GAME_DB_HOST: '127.0.0.1', GAME_DB_PORT: pgPort, GAME_DB_USER: user,
		GAME_DB_NAME: 'once_sb', GAME_DB_LOCAL: '1', TOURNAMENT_TEST: '1', HOST: '127.0.0.1', PORT: String(PORT) },
}).spawn();
const call = async (p: string, body: Record<string, unknown>) => {
	for (let k = 0; ; k++) try { const r = await fetch(`http://127.0.0.1:${PORT}/`, { method: 'POST', headers: { 'x-test-player': p, 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; }
	catch (e) { if (k > 60) throw e; await new Promise((r) => setTimeout(r, 500)); }
};
let bad = 0;
const is = (what: string, got: unknown, want: unknown) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}${ok ? '' : `: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); };
const tick = async () => { const r = await call('admin', { action: 'test_tick' }); if (r.status !== 200 && !(r.status === 500 && (silent || (await sb`select to_regclass('public.away') is not null as off`)[0].off))) { bad++; console.log('WRONG tick', r.status, JSON.stringify(r.body)); } };
let silent = false;
const on = async (s: number) => { await call('admin', { action: 'test_clock', seconds: s }); };
// Straight to the database: the service takes 10 calls a player in 10 s of real time.
const seen = (p: string) => mm`select public.t_seen(p_player => ${p})`;
type G = { id: number; a: string; b: string };

/** Six players drawn, all at their first game once; then only `here` keep calling, for `s` seconds. */
async function round1(): Promise<{ slot: number; gs: G[] }> {
	await mm`truncate public.tournaments, public.t_rewards, public.t_days restart identity cascade`;
	await sb`delete from public.rated_matches`;
	const slot = Number((await mm`insert into public.tournaments (starts_at) values (public.t_now() + interval '60 seconds') returning id`)[0].id);
	for (let i = 0; i < 6; i++) { await mm`select public.t_enter(p_player => ${`q${i}`}, p_t => ${slot}, p_nick => ${`q${i}`}, p_elo => ${1000 - i})`; await mm`select public.t_pay(p_player => ${`q${i}`}, p_t => ${slot}, p_by => 'coins')`; }
	await on(61); await tick();
	const gs = await mm<G[]>`select id::int, a, b from public.t_games where tournament = ${slot} order by id`;
	for (let i = 0; i < 6; i++) await seen(`q${i}`);
	return { slot, gs };
}
const wait = async (s: number, here: string[]) => { for (let t = 0; t < s; t += 10) { await on(10); for (const p of here) await seen(p); await tick(); } };
const how = async (g: G) => (await mm`select how, winner from public.t_games where id = ${g.id}`).map((r) => [r.how, r.winner])[0];
const match = (session: string, one: string, two: string | null, ago = '0 s') => sb`insert into public.rated_matches (session, mode, one_player, other, two_player, one_tally, one_theirs, started_at)
	values (${session}, 'short', ${one}, ${two ?? 'x'}, ${two}, '{}', 0, now() - ${ago}::interval)`;

try {
	{
		const { slot, gs: [g, h, k] } = await round1();
		await match('m-begun', h.b, h.a);
		await wait(170, [g.a, h.a, k.a, k.b]);
		is('before the 3 minutes: open', await how(g), [null, null]);
		await wait(20, [g.a, h.a, k.a, k.b]);
		is('came once then gone, no match: the other wins', await how(g), ['forfeit', g.a]);
		is('the same, but rated-match knows their match: left to it', await how(h), [null, null]);
		is('both still calling: left alone', await how(k), [null, null]);
		is('the one gone scores as an absent one', (await mm`select pts, scored, conceded from public.t_entries where tournament = ${slot} and player = ${g.b}`).map((r) => [r.pts, r.scored, r.conceded])[0], [0, 0, 7]);
	}
	{
		const { gs: [g, h, k] } = await round1();
		await match('m-old', g.a, g.b, '20 minutes'); await match('m-half', h.a, null); await match('m-other', k.a, 'someone');
		await wait(200, [g.a, h.a, k.a]);
		is('an older match of the same two does not count', await how(g), ['forfeit', g.a]);
		is('a match of another name only one phone told of does not count', await how(h), ['forfeit', h.a]);
		is("a match with someone else does not count", await how(k), ['forfeit', k.a]);
	}
	{
		const { gs: [g, h, k] } = await round1();
		// Both in the match: silent alike, then one comes back late.
		await wait(200, []);
		is('both silent, as in a match: open', [await how(g), await how(h)], [[null, null], [null, null]]);
		await sb`alter table public.rated_matches rename to away`;
		await wait(30, [g.a]);
		is('Supabase fails: nothing ruled', await how(g), [null, null]);
		await wait(90, [g.a]);
		await sb`alter table public.away rename to rated_matches`;
		await wait(10, [g.a]);
		is('and ruled once it answers', await how(g), ['forfeit', g.a]);
		await mm`update public.t_clock set offset_s = offset_s + 130, beat_at = beat_at - interval '130 seconds'`;
		await wait(110, [h.a]);
		is('just back from an outage: time to come back', await how(h), [null, null]);
		await wait(20, [h.a]);
		is('then ruled', [await how(h), await how(k)], [['forfeit', h.a], [null, null]]);
	}
	{
		const { gs: [g, h, k] } = await round1();
		await mm`update public.t_games set session = 'half-' || id where id = ${h.id}`; await match('half-' + h.id, h.a, null);
		await wait(200, [h.a]);
		is('this game told by one phone only: left to rated-match', await how(h), [null, null]);
		await wait(60, [g.a, k.a]); await wait(20, [g.a]);
		is('both asleep, one back first: time for the other', await how(g), [null, null]);
		await wait(10, [g.a, g.b]); await wait(30, [g.a, g.b]); await wait(60, [g.a, g.b, k.a]);
		is('back in time: open; a gap in the calls starts the 90 s again', [await how(g), await how(k)], [[null, null], [null, null]]);
		// Supabase takes the query and never answers: the clock goes on.
		await mm`update public.t_games set session = 'hang-' || id where id = ${g.id}`;
		const held = await sb.reserve(); await held`begin`; await held`lock table public.rated_matches in access exclusive mode`;
		silent = true; const from = Date.now(); await wait(20, [g.a, g.b]); silent = false;
		const took = (Date.now() - from) / 1000;
		is('Supabase silent: two runs of the clock in under 20 s', took < 20, true);
		is('and the clock ran', (await mm`select now() - beat_at < interval '15 seconds' as ran from public.t_clock`)[0].ran, true);
		await held`rollback`; held.release();
	}
	{
		// The server's clock set back 90 s once both are gone: a call « to come » is no presence.
		const { gs: [g] } = await round1();
		await wait(150, [g.a]); await wait(100, []); await on(-90); await tick();
		is('the clock set back: nobody is there', await how(g), [null, null]);
	}
	{
		// Two matches named and played, one never named; Supabase fails from before the round's end.
		const { slot, gs: [g, h, k] } = await round1();
		await mm`update public.t_games set session = 'named-' || id where id in (${g.id}, ${h.id})`;
		const late = Number((await mm`insert into public.tournaments (starts_at) values (public.t_now() + interval '1000 seconds') returning id`)[0].id);
		for (let i = 0; i < 6; i++) { await mm`select public.t_enter(p_player => ${`r${i}`}, p_t => ${late}, p_nick => 'r', p_elo => ${1})`; await mm`select public.t_pay(p_player => ${`r${i}`}, p_t => ${late}, p_by => 'coins')`; }
		await sb`alter table public.rated_matches rename to away`;
		await wait(990, ['r0', 'r1', 'r2', 'r3', 'r4', 'r5']); await wait(20, []);
		is('Supabase fails: the next tournament starts at its hour', (await mm`select status from public.tournaments where id = ${late}`)[0].status, 'running');
		await wait(330, []);
		is('past the cutoff: the match never named counts for nobody, the others wait', [await how(k), await how(g)], [['none', null], [null, null]]);
		await sb`alter table public.away rename to rated_matches`;
		await match('named-' + g.id, g.a, g.b); await sb`update public.rated_matches set winner = ${g.a}, ruled_at = now()`;
		await wait(10, []);
		is('back: the match ruled meanwhile counts', await how(g), ['rated', g.a]);
		await wait(280, []);
		is('the other waits while rated-match catches up', await how(h), [null, null]);
		await wait(20, []);
		is('and the one never ruled counts for nobody', await how(h), ['none', null]);
		is('round 2 opens', (await mm`select round from public.t_pools where tournament = ${slot}`)[0].round, 2);
	}
	{
		// A match begun in the round, then the service down 10 min: its deadlines move on, the match is still of this round.
		const { gs: [g, h] } = await round1();
		await mm`update public.t_games set session = 'cut-' || id`;
		await match('cut-' + g.id, g.a, g.b, '9 minutes'); await match('cut-' + h.id, h.a, h.b, '30 minutes');
		await mm`update public.t_clock set beat_at = beat_at - interval '10 minutes'`;
		await mm`update public.t_pools set round_at = round_at - interval '10 minutes', opened_at = opened_at - interval '10 minutes'`.catch(() => mm`update public.t_pools set round_at = round_at - interval '10 minutes'`);
		await tick();
		await sb`update public.rated_matches set winner = one_player, ruled_at = now()`;
		await tick();
		is('a match begun before a 10 min outage counts', await how(g), ['rated', g.a]);
		is('one begun well before the round does not', await how(h), [null, null]);
	}
	{
		const { gs: [g] } = await round1();
		await mm`update public.t_games set session = 'lost-' || id`;
		await sb`alter table public.rated_matches rename to away`;
		await wait(2200, []); is('15 minutes more at most: still waiting', await how(g), [null, null]);
		await wait(60, []); is('then nobody', await how(g), ['none', null]);
		await sb`alter table public.away rename to rated_matches`;
	}
} finally {
	service.kill('SIGKILL'); await service.status; await mm.end(); await sb.end();
	for (const k of ['mm', 'sb']) await root.unsafe(`drop database if exists once_${k} with (force)`);
	await root.end();
}
console.log(bad ? `${bad} wrong` : 'tournament_seen_once: ok');
Deno.exit(bad ? 1 : 0);
