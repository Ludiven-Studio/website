// Pétanque Game's servers when two calls meet: another connection holds the row, the call under test reads it as it was and
// waits on its write, the other commits, the write goes on. So each race happens every time, not once in a thousand (Codex's
// review, 27/12). Also: a database that takes no write, and an account deleted while a friend joins its game.
// Run by game_db.sh, on a scratch database (never production).
import postgres from 'npm:postgres@3.4.11';
import { exportJWK, generateKeyPair, SignJWT } from 'jsr:@panva/jose@6.1.0';

const [PG, DB = 'races_direct'] = Deno.args;
const [pgHost, pgPort] = PG.split(':');
const sql = postgres({ host: pgHost, port: Number(pgPort), user: Deno.env.get('PGUSER')!, database: DB, max: 3, onnotice: () => {} });
const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
const TEST_JWK = JSON.stringify({ ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' });
const tokenOf = (player: string) =>
	new SignJWT({ project_id: 'project', sub: player }).setProtectedHeader({ alg: 'RS256', kid: 'test' })
		.setIssuer('https://player-auth.services.api.unity.com').setIssuedAt().setExpirationTime('90d').sign(privateKey);

const BASE = 8160, SERVERS = ['rated-match', 'async-game'] as const;
const hosts: Deno.ChildProcess[] = [];
const journal = await Deno.makeTempFile({ suffix: '.sqlite' });
for (const [i, name] of SERVERS.entries()) {
	const child = new Deno.Command(Deno.execPath(), {
		args: ['run', '-A', '--no-lock', '--node-modules-dir=none', new URL('./game_server_host.ts', import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, ''), name, String(BASE + i)],
		env: {
			TEST_JWK, UNITY_PROJECT_ID: 'project', UNITY_ENVIRONMENT_ID: 'env', UNITY_SERVICE_KEY_ID: 'k', UNITY_SERVICE_SECRET: 's', RATED_CRON_KEY: 'cron-test', RATED_JOURNAL: journal,
			...(Deno.env.get('BASE_FUNCTIONS') ? { FUNCTIONS: Deno.env.get('BASE_FUNCTIONS')! } : {}),
			GAME_DB_HOST: pgHost, GAME_DB_PORT: pgPort, GAME_DB_LOCAL: '1', GAME_DB_NAME: DB, GAME_DB_USER: 'game_server',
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

type Answer = { status: number; body: Record<string, unknown> & { game?: Record<string, unknown> } };
const say = async (s: typeof SERVERS[number], player: string | null, body: Record<string, unknown>, headers: Record<string, string> = {}): Promise<Answer> => {
	const r = await fetch(`http://127.0.0.1:${BASE + SERVERS.indexOf(s)}`, {
		method: 'POST', body: JSON.stringify(body), headers: { ...(player ? { 'x-unity-token': await tokenOf(player) } : {}), ...headers },
	});
	return { status: r.status, body: await r.json() };
};
const A = (player: string, body: Record<string, unknown>) => say('async-game', player, body);
let failed = 0;
const is = (what: string, got: unknown, want: unknown) => {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(ok ? `ok   ${what}` : `FAIL ${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
};

/** `call` runs while `other`'s writes are done and not committed; they are, once it waits for them (or after 1.5 s). */
async function meet(other: (tx: postgres.TransactionSql) => Promise<unknown>, call: () => Promise<Answer>): Promise<Answer> {
	let answer!: Promise<Answer>;
	await sql.begin(async (tx) => {
		await other(tx);
		answer = call();
		for (let i = 0; i < 30; i++) {
			await new Promise((r) => setTimeout(r, 50));
			const [{ n }] = await sql`select count(*)::int as n from pg_stat_activity where datname = ${DB} and wait_event_type = 'Lock'`;
			if (n > 0) break;
		}
	});
	return await answer;
}

const kit = (n: string) => ({ Nick: n, Rating: 1000 });
const GAME = { mode: 'daily1', points: 13, proto: '19' };
const create = async (host: string) => (await A(host, { action: 'create', ...GAME, kit: kit(host) })).body.game!;
const row = async (id: unknown) => (await sql`select * from public.async_games where id = ${id as string}`)[0];
/** The guest comes in, as `take` writes it. */
const joins = (tx: postgres.TransactionSql, id: unknown, guest: string) =>
	tx`update public.async_games set guest = ${guest}, guest_kit = ${tx.json(kit(guest))}, status = 'playing', turn = 0, deadline = now() + interval '1 day' where id = ${id as string}`;

// --- async-game ---
{
	const g = await create('hostA001');
	const r = await meet((tx) => joins(tx, g.id, 'guestA01'), () => A('hostA001', { action: 'cancel', id: g.id }));
	is('cancelled as a friend joins: refused', r.status, 409);
	is('and the game goes on', (await row(g.id))?.status, 'playing');
	const h = await create('hostA001');
	is('cancelled in time: done', (await A('hostA001', { action: 'cancel', id: h.id })).status, 200);
	is('and gone', (await row(h.id)) ?? null, null);
}
{
	const g = await create('hostB001');
	await sql.begin((tx) => joins(tx, g.id, 'guestB01'));
	const r = await meet((tx) => tx`update public.async_games set score0 = 4, score1 = 2, moves = 6 where id = ${g.id as string}`,
		() => A('hostB001', { action: 'resign', id: g.id }));
	is('given up as the other scores: the points stay', r.body.game?.score, [4, 13]);
	const kept = await row(g.id);
	is('in the table too', [kept.score0, kept.score1, kept.moves, kept.winner], [4, 13, 6, 1]);
}
{
	const g = await create('hostC001');
	await sql.begin((tx) => joins(tx, g.id, 'guestC01'));
	const r = await meet((tx) => tx`update public.async_games set score0 = 13, score1 = 2, moves = 9, status = 'over', winner = 0, reason = 'score', deadline = null where id = ${g.id as string}`,
		() => A('guestC01', { action: 'resign', id: g.id }));
	is('given up as the game ends: its real end', [r.status, r.body.game?.status, r.body.game?.reason, r.body.game?.winner], [200, 'over', 'score', 0]);
}
{
	const g = await create('hostD001');
	const r = await meet((tx) => joins(tx, g.id, 'guestD01'), () => A('hostD001', { action: 'forget' }));
	const kept = await row(g.id);
	is('an account deleted as a friend joins: the friend wins', [r.status, kept.status, kept.winner, kept.host], [200, 'over', 1, 'gone']);
	const h = await create('hostD002'), i = await create('hostD002');
	await sql.begin((tx) => joins(tx, h.id, 'guestD02'));
	await sql`update public.async_games set score0 = 5, score1 = 3 where id = ${h.id as string}`;
	await A('hostD002', { action: 'forget' });
	const lost = await row(h.id);
	is('its game under way is lost, at the points of a game given up', [lost.status, lost.winner, lost.score0, lost.score1], ['over', 1, 5, 13]);
	is('its open one is gone', (await row(i.id)) ?? null, null);
	// The same, finished by the server.
	const j = await create('hostD003');
	await meet((tx) => joins(tx, j.id, 'guestD03'), async () => {
		await sql`select public.account_erase_tables('hostD003')`;
		return { status: 200, body: {} };
	});
	const end = await row(j.id);
	is('the server deleting an account as a friend joins: the friend wins', [end.status, end.winner, end.host], ['over', 1, 'gone']);
}
{
	const seek = (p: string) => A(p, { action: 'seek', ...GAME, kit: kit(p) });
	// Two searches at once: each opened its own game. The first asks again and takes the other's.
	const mine = (await seek('hostE001')).body.game!;
	await sql`insert into public.async_games (mode, points, proto, public, host, host_kit, seed) values ('daily1', 13, '19', true, 'hostE002', ${sql.json(kit('hostE002'))}, 1)`;
	const met = (await seek('hostE001')).body.game!;
	is('a search asked again takes the other one waiting', [met.status, met.side], ['playing', 1]);
	is('and leaves none of its own behind', (await row(mine.id)) ?? null, null);
	// The game is taken, then the database refuses the clean-up: the player has a game, and must be told so.
	const left = (await seek('hostG001')).body.game!;
	await sql`insert into public.async_games (mode, points, proto, public, host, host_kit, seed) values ('daily1', 13, '19', true, 'hostG002', ${sql.json(kit('hostG002'))}, 1)`;
	await sql.unsafe(`create function public.test_no_delete() returns trigger language plpgsql as $$ begin raise exception 'canceling statement due to statement timeout' using errcode = '57014'; end; $$;
		create trigger test_no_delete before delete on public.async_games for each row when (old.host = 'hostG001') execute function public.test_no_delete();`);
	const kept = await seek('hostG001');
	is('met, its own search not cleaned up: the game is given all the same', [kept.status, kept.body.game?.status], [200, 'playing']);
	await sql.unsafe('drop trigger test_no_delete on public.async_games; drop function public.test_no_delete();');
	await sql`delete from public.async_games where id = ${left.id as string}`;
	for (let n = 0; n < 9; n++) await create('hostF001');
	const waiting = (await A('hostF001', { action: 'seek', ...GAME, points: 7, kit: kit('hostF001') })).body.game!;
	const again = await A('hostF001', { action: 'seek', ...GAME, points: 7, kit: kit('hostF001') });
	is('at ten games, the same search finds itself again', [again.status, again.body.game?.id], [200, waiting.id]);
	is('and an eleventh is refused', (await A('hostF001', { action: 'seek', ...GAME, kit: kit('hostF001') })).status, 409);
}

// --- rated-match ---
const R = (player: string, body: Record<string, unknown>) => say('rated-match', player, body);
const tally = { rating: 1000, games: 12, wins: 6, losses: 6, best: 1040 };
const start = (session: string, me: string, other: string) =>
	R(me, { action: 'start', session, mode: 'short', other, tally, theirs: 1000, nick: 'N ' + me, version: '1.0.40' });
{
	// Supabase turns a project read only when its disk is full: the reads go on, no write does.
	await sql.unsafe(`create function public.test_no_write() returns trigger language plpgsql as $$ begin raise exception 'cannot execute INSERT in a read-only transaction' using errcode = '25006'; end; $$;
		create trigger test_no_write before insert on public.rated_matches for each row execute function public.test_no_write();`);
	is('a start the database cannot write: 500, so the phone sends it again', (await start('race-m01', 'pRace001', 'pRace002')).status, 500);
	await sql.unsafe('drop trigger test_no_write on public.rated_matches; drop function public.test_no_write();');
	is('sent again: taken', (await start('race-m01', 'pRace001', 'pRace002')).status, 200);
}
{
	// A ranking line due is being written again while the same player's next match asks for another.
	await sql`insert into public.ratings (player, mode, rating, games, wins, losses, best, nick) values ('pRace003', 'short', 1010, 3, 2, 1, 1010, 'N')`;
	await sql`insert into public.rated_board_again (player, mode, rating, nick, due_at) values ('pRace003', 'short', null, 'N', now() - interval '1 minute')`;
	await meet((tx) => tx`update public.rated_board_again set due_at = now() + interval '15 minutes', tries = 0 where player = 'pRace003'`,
		() => say('rated-match', null, { action: 'sweep' }, { 'x-cron-key': 'cron-test' }));
	is('a ranking line asked again meanwhile stays asked', (await sql`select count(*)::int as n from public.rated_board_again where player = 'pRace003'`)[0].n, 1);
	await sql`update public.rated_board_again set due_at = now() - interval '1 minute' where player = 'pRace003'`;
	await say('rated-match', null, { action: 'sweep' }, { 'x-cron-key': 'cron-test' });
	is('and goes once written', (await sql`select count(*)::int as n from public.rated_board_again where player = 'pRace003'`)[0].n, 0);
}

for (const h of hosts) try { h.kill(); } catch { /* gone */ }
await Promise.all(hosts.map((h) => h.status));
await sql.end();
console.log(failed ? `game_servers_races: ${failed} FAILED` : 'game_servers_races: ok');
Deno.exit(failed ? 1 : 0);
