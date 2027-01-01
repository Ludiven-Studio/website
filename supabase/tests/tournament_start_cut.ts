// The service really stopped and started again around a tournament's start, in real time: phones calling over HTTP as the
// game does, the process killed, nothing simulated but the players. Then the tournament is played to its end. Every case
// runs on its own two scratch databases and port. Loopback only.
//   deno run --no-lock --node-modules-dir=none -A supabase/tests/tournament_start_cut.ts <pg port> <user> [only,these] [first port]
import postgres from 'npm:postgres@3.4.11';

const [pgPort, user, only, first = '8820'] = Deno.args;
const HERE = new URL('.', import.meta.url);
const text = (p: string) => Deno.readTextFileSync(new URL(p, HERE));
// ENGINE=<file>: another version of the rules, to see a case fail on it.
const ENGINE = Deno.env.get('ENGINE') ? Deno.readTextFileSync(Deno.env.get('ENGINE')!) : text('../mm-db/20261228020000_tournaments.sql');
const PLAYERS = 10, LEAD_S = 200;
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
const open = (db: string) => postgres({ host: '127.0.0.1', port: Number(pgPort), username: user, database: db, password: '', max: 2, onnotice: () => {} });

/** Seconds from the start: when the service is killed and started again, in turn; `lock` holds the draw, and the kill comes while it waits. */
interface Case { name: string; cuts: [number, number][]; lock?: boolean; twin?: boolean }
const CASES: Case[] = [
	{ name: 'none', cuts: [] },
	{ name: 'short_before', cuts: [[-5, 15]] },
	{ name: 'long_over', cuts: [[-70, 75]] },
	// Everyone last seen over 2 min before the hour: only the hold of 30 s lets them be seen again.
	{ name: 'long_to_hour', cuts: [[-135, 3]] },
	{ name: 'long_both', cuts: [[-135, 120]] },
	{ name: 'in_draw_short', cuts: [[0, 20]], lock: true },
	{ name: 'in_draw_long', cuts: [[0, 200]], lock: true },
	{ name: 'just_drawn', cuts: [[12, 230]] },
	{ name: 'twice', cuts: [[-135, 5], [18, 100]] },
	{ name: 'flapping', cuts: [[-70, -5], [7, 12], [24, 29], [41, 46]] },
	{ name: 'two_at_once', cuts: [], twin: true },
];

async function run(c: Case, port: number): Promise<string[]> {
	const bad: string[] = [], db = `cut${first}_${c.name}`;
	const root = open('postgres');
	for (const k of ['mm', 'sb']) { await root.unsafe(`drop database if exists ${db}_${k} with (force)`); await root.unsafe(`create database ${db}_${k}`); }
	const mm = open(db + '_mm'), sb = open(db + '_sb');
	await mm.unsafe(ENGINE).simple();
	await mm.unsafe(text('tournament_local.sql')).simple();
	await sb.unsafe(text('../migrations/20261216090000_rated_matches.sql')).simple();
	await sb.unsafe(`create table public.account_erasures (player text primary key, asked_at timestamptz not null default now());
		create table public.account_erased (id_hash text primary key, erased_at timestamptz not null default now())`).simple();
	await mm`update public.t_settings set slots = '[]', trial_until = null, open_from = null`;
	const starts = Date.now() + LEAD_S * 1000, at = (s: number) => sleep(Math.max(0, (starts - Date.now()) / 1000 + s));
	const slot = Number((await mm`insert into public.tournaments (starts_at, trial) values (to_timestamp(${starts / 1000}), true) returning id`)[0].id);
	let errors = 0;
	const up = (p = port) => {
		const child = new Deno.Command(Deno.execPath(), {
			args: ['run', '--no-lock', '--node-modules-dir=none', '-A', new URL('../functions/tournament/index.ts', HERE).href], stdin: 'null', stdout: 'null', stderr: 'piped',
			env: { T_DB_HOST: '127.0.0.1', T_DB_PORT: pgPort, T_DB_USER: user, T_DB_NAME: db + '_mm', T_DB_LOCAL: '1', GAME_DB_HOST: '127.0.0.1', GAME_DB_PORT: pgPort,
				GAME_DB_USER: user, GAME_DB_NAME: db + '_sb', GAME_DB_LOCAL: '1', T_DB_MAX: '3', GAME_DB_MAX: '1', TOURNAMENT_TEST: '1', HOST: '127.0.0.1', PORT: String(p) },
		}).spawn();
		(async () => { for await (const l of child.stderr.pipeThrough(new TextDecoderStream())) if (/tournament/.test(l)) errors++; })();
		return child;
	};
	let service = up();
	const twin = c.twin ? up(port + 50) : null;
	const kill = async (p: Deno.ChildProcess) => { p.kill('SIGKILL'); await p.status; };
	const call = async (player: string, body: Record<string, unknown>, p = port) => {
		try {
			const r = await fetch(`http://127.0.0.1:${p}/`, { method: 'POST', headers: { 'x-test-player': player, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
			return { status: r.status, body: await r.json() };
		} catch { return { status: 0, body: null }; }
	};
	let over = false, place = 0;
	const played = new Set<string>();
	// A phone: in and paid, then a call when the last answer said so; none, again 15 s later. It wins against a later name.
	const phone = async (i: number) => {
		const id = `p${i}`;
		await sleep(i * 0.4);
		for (const body of [{ action: 'enter', slot, nick: id, elo: 1500 - i }, { action: 'pay', slot }]) while ((await call(id, body)).status !== 200) await sleep(1);
		await sleep(i * 1.3);
		const told = new Map<number, string>();
		while (!over) {
			const r = await call(id, { action: 'poll', slot }, twin && i % 2 ? port + 50 : port), s = r.body?.state;
			if (s?.place) place++;
			if (!s || s.place) { if (s) return; await sleep(15); continue; }
			const g = s.game;
			if (g && !g.result && drawn && Date.now() > playFrom) {
				const word = told.get(g.id) ?? (Number(id.slice(1)) < Number(g.nick.slice(1)) ? 'won' : 'lost');
				if (!told.has(g.id)) { told.set(g.id, word); played.add(`${g.id}`); await sleep(2); }
				await call(id, { action: 'result', slot, game: g.id, word });
			}
			await sleep(Math.min(15, Number(s.next) > 0 ? Number(s.next) : 15));
		}
	};
	let drawn = false, playFrom = Infinity;
	const phones = Array.from({ length: PLAYERS }, (_, i) => phone(i));
	// Paid, then silent for over 2 min before the hour: absent in every case.
	const gone = (async () => { await sleep(1); await call('gone', { action: 'enter', slot, nick: 'gone', elo: 1 }); await call('gone', { action: 'pay', slot }); })();
	const lockDraw = async () => {
		await at(-4);
		await mm.begin(async (tx) => {
			await tx`select 1 from public.t_entries where player = 'p3' for update`;
			for (let k = 0; k < 400; k++) {
				const [w] = await sb`select count(*)::int as n from pg_stat_activity where datname = ${db + '_mm'} and wait_event_type = 'Lock' and query like '%t_tick%'`;
				if (w.n > 0) { await kill(service); return; }
				await sleep(0.05);
			}
			bad.push('the draw was never caught waiting');
			await kill(service);
		});
	};
	for (const [k, [down, back]] of c.cuts.entries()) {
		if (c.lock && k === 0) await lockDraw(); else { await at(down); await kill(service); }
		await at(back);
		service = up();
	}
	const lastBack = c.cuts.at(-1)?.[1] ?? 0;
	await at(Math.max(0, lastBack));
	let startedAt = 0;
	for (let k = 0; k < 240; k++) {
		const [t] = await mm`select status, present from public.tournaments where id = ${slot}`;
		if (t.status !== 'planned') {
			startedAt = (Date.now() - starts) / 1000;
			const [d] = await mm`select count(*) filter (where not out)::int as n, count(distinct (pool, seed)) filter (where not out)::int as seats, bool_or(player = 'gone' and not out) as ghost from public.t_entries where tournament = ${slot}`;
			if (t.status !== 'running' || d.n !== PLAYERS) bad.push(`${t.status}, ${d.n} of ${PLAYERS} drawn`);
			if (d.seats !== d.n || d.ghost) bad.push(`seats ${d.seats}, the absent one drawn: ${d.ghost}`);
			break;
		}
		await sleep(0.5);
	}
	if (!startedAt) bad.push('never started');
	drawn = true;
	// Time for every phone to come back to its game before any forfeit could fall, then they play.
	await at(Math.max(startedAt, lastBack) + 35);
	const early = await mm`select how, count(*)::int as n from public.t_games where tournament = ${slot} and ruled_at is not null and how <> 'bye' group by how`;
	if (early.length) bad.push('ruled before anyone played: ' + early.map((x) => `${x.how} ${x.n}`).join(', '));
	playFrom = Date.now();
	for (let k = 0; k < 300; k++) { const [t] = await mm`select status from public.tournaments where id = ${slot}`; if (t.status === 'done') break; await sleep(1); }
	const [end] = await mm`select t.status, (select array_agg(place order by place) from public.t_entries where tournament = t.id and not out) as places from public.tournaments t where id = ${slot}`;
	if (end.status !== 'done') bad.push(`ended ${end.status}`);
	if (String(end.places) !== Array.from({ length: PLAYERS }, (_, i) => i + 1).join()) bad.push(`places ${end.places}`);
	const hows = await mm`select how, count(*)::int as n from public.t_games where tournament = ${slot} group by how order by how`;
	if (hows.some((h) => !['words', 'bye'].includes(h.how))) bad.push('a game not ruled by its two words');
	over = true;
	await kill(service); if (twin) await kill(twin);
	await Promise.all([...phones, gone]);
	console.log(`${bad.length ? 'WRONG' : 'ok   '} ${c.name}: started ${startedAt.toFixed(0)} s after its hour, ${hows.map((h) => `${h.how} ${h.n}`).join(', ')}, service error lines ${errors}${bad.length ? ' | ' + bad.join(' | ') : ''}`);
	await mm.end(); await sb.end();
	for (const k of ['mm', 'sb']) await root.unsafe(`drop database if exists ${db}_${k} with (force)`);
	await root.end();
	return bad;
}

const root = open('postgres');
for (const r of ['anon', 'authenticated', 'service_role']) if (!(await root`select 1 from pg_roles where rolname = ${r}`).length) await root.unsafe(`create role ${r}`);
await root.end();
const chosen = CASES.filter((c) => !only || only.split(',').includes(c.name));
const out = await Promise.all(chosen.map((c, i) => sleep(i * 1.5).then(() => run(c, Number(first) + i))));
const wrong = out.filter((b) => b.length).length;
console.log(wrong ? `${wrong} of ${out.length} wrong` : `all ${out.length} as wanted`);
Deno.exit(wrong ? 1 : 0);
