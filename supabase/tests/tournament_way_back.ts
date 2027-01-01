// The tournament service installed over an older one, then put back, as deploy.sh does both: the tables' file first, under
// the service still running, then the service. At each of the three the clock must go on and a trial be played.
// Both services are the real ones, over HTTP. Loopback only.
//   deno run --no-lock --node-modules-dir=none -A supabase/tests/tournament_way_back.ts <pg port> <user> [old ref]
import postgres from 'npm:postgres@3.4.11';

const [pgPort, user, ref = 'bd9b9778'] = Deno.args;
const HERE = new URL('.', import.meta.url), ROOT = new URL('../../', HERE);
const MIG = 'supabase/mm-db/20261228020000_tournaments.sql', PORT = 8990;
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
const open = (db: string) => postgres({ host: '127.0.0.1', port: Number(pgPort), username: user, database: db, password: '', max: 2, onnotice: () => {} });
const text = (p: string) => Deno.readTextFileSync(new URL(p, ROOT));
const git = (...args: string[]) => {
	const o = new Deno.Command('git', { args, cwd: ROOT }).outputSync();
	if (!o.success) throw new Error(`git ${args[0]} failed`);
	return new TextDecoder().decode(o.stdout);
};

const dir = Deno.makeTempDirSync({ prefix: 'way-back-' });
for (const f of git('ls-tree', '-r', '--name-only', ref, 'supabase/functions/tournament', 'supabase/functions/_shared').trim().split('\n')) {
	Deno.mkdirSync(`${dir}/${f.replace(/\/[^/]*$/, '')}`, { recursive: true });
	Deno.writeTextFileSync(`${dir}/${f}`, git('show', `${ref}:${f}`));
}
const OLD = { sql: git('show', `${ref}:${MIG}`), main: `${dir}/supabase/functions/tournament/index.ts` };
const NEW = { sql: text(MIG), main: new URL('supabase/functions/tournament/index.ts', ROOT).href };

const root = open('postgres');
for (const r of ['anon', 'authenticated', 'service_role']) if (!(await root`select 1 from pg_roles where rolname = ${r}`).length) await root.unsafe(`create role ${r}`);
for (const k of ['mm', 'sb']) { await root.unsafe(`drop database if exists wayback_${k} with (force)`); await root.unsafe(`create database wayback_${k}`); }
const mm = open('wayback_mm'), sb = open('wayback_sb');
await sb.unsafe(text('supabase/migrations/20261216090000_rated_matches.sql')).simple();
await sb.unsafe(`create table public.account_erasures (player text primary key, asked_at timestamptz not null default now());
	create table public.account_erased (id_hash text primary key, erased_at timestamptz not null default now())`).simple();

let bad = 0, errors: string[] = [];
const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`); };
const up = (main: string) => {
	const child = new Deno.Command(Deno.execPath(), {
		args: ['run', '--no-lock', '--node-modules-dir=none', '-A', main], stdin: 'null', stdout: 'null', stderr: 'piped',
		env: { T_DB_HOST: '127.0.0.1', T_DB_PORT: pgPort, T_DB_USER: user, T_DB_NAME: 'wayback_mm', T_DB_LOCAL: '1', GAME_DB_HOST: '127.0.0.1', GAME_DB_PORT: pgPort,
			GAME_DB_USER: user, GAME_DB_NAME: 'wayback_sb', GAME_DB_LOCAL: '1', T_DB_MAX: '3', GAME_DB_MAX: '1', TOURNAMENT_TEST: '1', HOST: '127.0.0.1', PORT: String(PORT) },
	}).spawn();
	(async () => { for await (const l of child.stderr.pipeThrough(new TextDecoderStream())) if (/tournament|gameDb/.test(l)) errors.push(l.trim().slice(0, 160)); })();
	return child;
};
const call = async (player: string, body: Record<string, unknown>) => {
	try {
		const r = await fetch(`http://127.0.0.1:${PORT}/`, { method: 'POST', headers: { 'x-test-player': player, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
		return { status: r.status, body: await r.json() };
	} catch { return { status: 0, body: null }; }
};

/** A trial of two, from its entry to its end, and the clock's age watched all along: 15 s at most. */
async function stage(name: string) {
	errors = [];
	for (let k = 0; k < 40 && (await call('a', { action: 'list' })).status !== 200; k++) await sleep(0.5);
	await sleep(12);
	let oldest = 0, over = false;
	const watch = (async () => { while (!over) { const [c] = await mm`select extract(epoch from now() - beat_at)::float as s from public.t_clock`; oldest = Math.max(oldest, c.s); await sleep(1); } })();
	const slot = Number((await mm`insert into public.tournaments (starts_at, trial) values (now() + interval '45 seconds', true) returning id`)[0].id);
	const phone = async (id: string, word: string) => {
		for (const body of [{ action: 'enter', slot, nick: id, elo: 1500 }, { action: 'pay', slot }]) for (let k = 0; k < 20 && (await call(id, body)).status !== 200; k++) await sleep(1);
		while (!over) {
			const g = (await call(id, { action: 'poll', slot })).body?.state?.game;
			if (g && !g.result) await call(id, { action: 'result', slot, game: g.id, word });
			await sleep(4);
		}
	};
	const phones = [phone('a', 'won'), phone('b', 'lost')];
	let status = '';
	for (let k = 0; k < 150 && status !== 'done'; k++) { await sleep(1); status = (await mm`select status from public.tournaments where id = ${slot}`)[0].status; }
	over = true;
	await Promise.all([...phones, watch]);
	const twice = await mm`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname = 'public' group by proname having count(*) > 1`;
	say(status === 'done' && oldest < 15 && !errors.length && !twice.length,
		`${name}: trial ${status}, clock ${oldest.toFixed(0)} s old at most, ${errors.length} error lines${errors[0] ? ` (${errors[0]})` : ''}${twice.length ? `, two functions named ${twice.map((x) => x.proname)}` : ''}`);
}

const kill = async (p: Deno.ChildProcess) => { p.kill('SIGKILL'); await p.status; };
let service: Deno.ChildProcess | null = null;
try {
	for (const [name, v] of [[`${ref}`, OLD], ['the new one over it', NEW], [`back to ${ref}`, OLD]] as const) {
		await mm.unsafe(v.sql).simple();
		if (!service) { await mm.unsafe(text('supabase/tests/tournament_local.sql')).simple(); await mm`update public.t_settings set slots = '[]', trial_until = null, open_from = null`; }
		// The other version still runs a moment on these tables.
		if (service) { errors = []; await sleep(22); say(!errors.length, `${name}, its tables only: ${errors.length} error lines${errors[0] ? ` (${errors[0]})` : ''}`); await kill(service); }
		service = up(v.main);
		await stage(name);
	}
} finally {
	if (service) await kill(service);
	await mm.end(); await sb.end();
	for (const k of ['mm', 'sb']) await root.unsafe(`drop database if exists wayback_${k} with (force)`);
	await root.end();
	Deno.removeSync(dir, { recursive: true });
}
console.log(bad ? `tournament_way_back: ${bad} wrong` : 'tournament_way_back: ok');
Deno.exit(bad ? 1 : 0);
