// gameDb.ts against the client it stands in for: the same calls on two databases alike, one through supabase-js and a real
// PostgREST, one straight from Postgres. Every answer must be the same, and so must the tables at
// the end. Run by game_db.sh, on scratch databases only (never production).
import { createClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { type Answer, connect, type GameDb, parseOr } from '../functions/_shared/gameDb.ts';

const [REST, PG] = Deno.args;
const [host, port] = PG.split(':');
const rest = createClient(REST, 'none', {
	auth: { persistSession: false },
	global: { fetch: (u, i) => fetch(String(u).replace('/rest/v1', ''), { ...i, headers: Object.fromEntries([...new Headers(i?.headers)].filter(([k]) => k !== 'authorization')) }) },
}) as unknown as GameDb;
// As its owner, to write any row a case needs; as the servers' own role for what must be refused.
const direct = connect({ host, port: Number(port), user: Deno.env.get('PGUSER')!, database: 'parity_direct' });
const role = connect({ host, port: Number(port), user: 'game_server', database: 'parity_direct' });

const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
const T = '2026-12-25T10:20:30.123Z', LATER = '2026-12-25T10:21:00+00:00';
const tally = { rating: 1000, games: 2, wins: 1, losses: 1, best: 1010 };
const game = (n: number, more: Record<string, unknown> = {}) => ({
	id: id(n), mode: 'daily1', points: 13, proto: '19', public: false, code: null, host: 'pA0000', host_kit: { Nick: 'Zoé « 1 » \\ "x"', Rating: 1000 },
	seed: 5, host_rules: true, host_aim: null, created_at: T, updated_at: T, ...more,
});
const match = (s: string, more: Record<string, unknown> = {}) => ({
	session: s, mode: 'short', one_player: 'pA0000', other: 'pB0000', one_tally: tally, one_theirs: 990, one_nick: 'Émile', started_at: T, ...more,
});
const mine = (p: string) => `one_player.eq.${p},two_player.eq.${p}`;

// Each of the calls the servers make, in an order where the later ones read what the first wrote.
const CASES: Record<string, (db: GameDb) => PromiseLike<Answer>> = {
	'insert one': (db) => db.from('rated_matches').insert(match('s1xxxx')),
	'insert twice': (db) => db.from('rated_matches').insert(match('s1xxxx')),
	'insert refused by a check': (db) => db.from('rated_matches').insert(match('s2xxxx', { mode: 'long' })),
	'insert, undefined left out': (db) => db.from('rated_matches').insert(match('s3xxxx', { one_word: undefined, other: 'pC0000' })),
	'select *': (db) => db.from('rated_matches').select('*').eq('session', 's1xxxx'),
	'select none': (db) => db.from('rated_matches').select('*').eq('session', 'nope'),
	'update, second side': (db) =>
		db.from('rated_matches').update({ two_player: 'pB0000', two_tally: tally, two_theirs: 1000, two_nick: 'Bob, "b"' })
			.eq('session', 's1xxxx').is('two_player', null).is('ruled_at', null).select('session'),
	'update again, nobody': (db) =>
		db.from('rated_matches').update({ two_player: 'pB0000' }).eq('session', 's1xxxx').is('two_player', null).is('ruled_at', null).select('session'),
	'update with a null': (db) => db.from('rated_matches').update({ one_word: 'won', one_word_at: T, one_how: null }).eq('session', 's1xxxx').is('one_word', null),
	'count': (db) => db.from('rated_matches').select('session', { count: 'exact', head: true }).is('ruled_at', null).or(mine('pA0000')),
	'count none': (db) => db.from('rated_matches').select('session', { count: 'exact', head: true }).or(mine('pZ0000')),
	'sweep': (db) =>
		db.from('rated_matches').select('session').is('ruled_at', null)
			.or(`one_word_at.lt."${LATER}",two_word_at.lt."${LATER}",and(started_at.lt."${LATER}",one_word_at.is.null,two_word_at.is.null)`)
			.order('session').limit(20),
	'or of an and alone': (db) => db.from('rated_matches').select('session').or(`and(started_at.lt."${LATER}",one_word_at.is.null)`).order('session'),
	'apply': (db) =>
		db.rpc('rated_apply', {
			p_session: 's1xxxx', p_winner: 'pA0000', p_at: LATER, p_words: { one: 'won', two: null, one_player: 'pA0000', two_player: 'pB0000' },
			p_rows: [{ player: 'pA0000', ...tally, rating: 1012, nick: 'Émile', from_games: null }, { player: 'pB0000', ...tally, rating: 988, nick: 'Bob', from_games: null }],
			p_abandon: 'pB0000',
		}),
	'apply again': (db) =>
		db.rpc('rated_apply', { p_session: 's1xxxx', p_winner: 'pA0000', p_at: LATER, p_words: {}, p_rows: [], p_abandon: null }),
	'in': (db) => db.from('ratings').select('player, rating, games, wins, losses, best').eq('mode', 'short').in('player', ['pA0000', 'pB0000']).order('player'),
	'in, none': (db) => db.from('ratings').select('player').in('player', []),
	'ratings of one': (db) => db.from('ratings').select('mode, rating, games, wins, losses, best').eq('player', 'pA0000'),
	'boolean': (db) => db.from('ratings').select('player, mode').eq('board_synced', false).order('player').limit(1),
	'boolean set': (db) => db.from('ratings').update({ board_synced: true }).eq('player', 'pA0000').eq('mode', 'short').eq('games', 2),
	'abandons': (db) => db.from('rated_matches').select('ruled_at').eq('abandoned_by', 'pB0000').gt('ruled_at', T),
	'owed': (db) => db.from('rated_matches').select('session, one_player, one_nick, two_nick').eq('comp_to', 'pA0000').is('comp_claimed_at', null).order('ruled_at').limit(10),
	'ruled of one': (db) =>
		db.from('rated_matches').select('session, winner').in('session', ['s1xxxx', 's3xxxx']).not('ruled_at', 'is', null).or(mine('pB0000')),
	'claim': (db) => db.from('rated_matches').update({ comp_claimed_at: T }).eq('session', 's1xxxx').eq('comp_to', 'pA0000').is('comp_claimed_at', null).select('session'),
	'upsert two': (db) =>
		db.from('rated_board_again').upsert([
			{ player: 'pA0000', rating: null, nick: 'Émile', mode: 'short', due_at: T, tries: 0 },
			{ player: 'pB0000', rating: 988, nick: 'Bob', mode: 'short', due_at: T, tries: 0 },
		], { onConflict: 'player,mode' }),
	'upsert one over': (db) => db.from('rated_board_again').upsert({ player: 'pB0000', rating: 1, nick: 'B', mode: 'short', due_at: LATER, tries: 2 }, { onConflict: 'player,mode' }),
	'due': (db) => db.from('rated_board_again').select('player, mode, rating, nick, tries').lte('due_at', LATER).order('due_at').limit(10),
	'delete': (db) => db.from('rated_board_again').delete().eq('player', 'pA0000').eq('mode', 'short'),
	'delete none': (db) => db.from('rated_board_again').delete().eq('player', 'pA0000').eq('mode', 'short'),
	'seen': (db) => db.from('rated_seen').select('session').eq('session', 's1xxxx'),
	'erase ask, void': (db) => db.rpc('account_erase_ask', { p_player: 'pC0000', p_delay_s: 0 }),
	'erased, a boolean': (db) => db.rpc('account_erased_has', { p_player: 'pC0000' }),
	'not erased': (db) => db.rpc('account_erased_has', { p_player: 'pA0000' }),
	'erase due, a table': (db) => db.rpc('account_erase_due', { p_limit: 3 }),
	'erase due, empty': (db) => db.rpc('account_erase_due', { p_limit: 3 }),
	'erase step': (db) => db.rpc('account_erase_step', { p_player: 'pC0000', p_step: 'tables' }),
	'erased player refused by a trigger': (db) => db.from('rated_matches').insert(match('s4xxxx', { one_player: 'pC0000' })),
	'erased line left out': (db) => db.from('rated_board_again').upsert({ player: 'pC0000', rating: 1, nick: 'C', mode: 'short', due_at: T, tries: 0 }, { onConflict: 'player,mode' }),
	'a function that raises': (db) => db.rpc('account_erase_ask', { p_player: '', p_delay_s: 0 }),
	'erase tables': (db) => db.rpc('account_erase_tables', { p_player: 'pD0000' }),
	'forget': (db) => db.rpc('rated_forget', { p_player: 'pB0000' }),
	'no such function': (db) => db.rpc('nothing_here', {}),
	'no such column': (db) => db.from('ratings').select('nope'),
	'game insert, single': (db) => db.from('async_games').insert(game(1, { code: 'ABCDEF', surface: 2, pitch: 1 })).select('*').single(),
	'game insert, same code': (db) => db.from('async_games').insert(game(2, { code: 'ABCDEF' })).select('*').single(),
	'game insert, public': (db) => db.from('async_games').insert(game(3, { public: true, host_aim: 'regional' })).select('*').single(),
	'maybeSingle': (db) => db.from('async_games').select('*').eq('code', 'ABCDEF').maybeSingle(),
	'maybeSingle, none': (db) => db.from('async_games').select('*').eq('id', id(9)).maybeSingle(),
	'maybeSingle, two': (db) => db.from('async_games').select('id').eq('host', 'pA0000').maybeSingle(),
	'neq and a boolean': (db) => db.from('async_games').select('id').eq('status', 'open').eq('public', true).neq('host', 'pB0000').order('created_at', { ascending: true }).limit(5),
	'take': (db) =>
		db.from('async_games').update({ guest: 'pB0000', guest_kit: { Nick: 'Bob', Rating: 1 }, rules2027: true, aim: null, status: 'playing', turn: 0, deadline: '2099-01-01T00:00:00Z', updated_at: LATER })
			.eq('id', id(1)).eq('status', 'open').is('guest', null).select('*').maybeSingle(),
	'take, too late': (db) => db.from('async_games').update({ guest: 'pC0000' }).eq('id', id(1)).eq('status', 'open').is('guest', null).select('*').maybeSingle(),
	'live': (db) => db.from('async_games').select('*').or('host.eq.pA0000,guest.eq.pA0000').in('status', ['open', 'playing']).order('id'),
	'expire, void': (db) => db.rpc('async_expire'),
	'lt with a column set': (db) => db.from('async_games').update({ seen0: 1 }).eq('id', id(1)).lt('seen0', 1),
	'state': (db) => db.from('async_states').upsert({ game: id(1), k: 1, state: { p: [1.5, -0.25e-7, 1e21], é: null } }, { onConflict: 'game,k', ignoreDuplicates: true }),
	'state, given': (db) => db.from('async_states').upsert({ game: id(1), k: 1, state: { other: 1 } }, { onConflict: 'game,k', ignoreDuplicates: true }),
	'state read': (db) => db.from('async_states').select('k, state').eq('game', id(1)).lte('k', 5).order('k', { ascending: false }).limit(1),
	'moves': (db) => db.from('async_moves').select('n, side, move, ruling').eq('game', id(1)).gte('n', 0).lt('n', 4).order('n', { ascending: true }),
	'game delete': (db) => db.from('async_games').delete().eq('id', id(3)).eq('status', 'open'),
};

/** What a caller sees: the data, whether it failed and the count; of an error only the code and what the servers test. */
const seen = (a: Answer) => ({
	data: a.data ?? null, count: a.count ?? null,
	error: a.error ? { duplicate: a.error.message.includes('duplicate'), code: /^[0-9A-Z]{5}$/.test(a.error.code ?? '') ? a.error.code : 'other' } : null,
});
/** An instant the database made itself (now()) differs between the two: marked, never dropped. */
const same = (v: unknown): string =>
	JSON.stringify(v, (_, x) => (typeof x === 'string' && /^\d{4}-\d\d-\d\dT/.test(x) && Math.abs(Date.parse(x) - Date.now()) < 600_000 ? '<now>' : x));

let failed = 0;
for (const [name, ask] of Object.entries(CASES)) {
	const [a, b] = [same(seen(await ask(rest))), same(seen(await ask(direct)))];
	if (a === b) continue;
	failed++;
	console.log(`DIFFERENT ${name}\n  rest   ${a}\n  direct ${b}`);
}
// The tables at the end, whole.
for (const [table, key] of [['rated_matches', 'session'], ['ratings', 'player'], ['rated_board_again', 'player'], ['async_games', 'id'], ['async_states', 'game']]) {
	const [a, b] = [rest, direct].map((db) => db.from(table).select('*').order(key));
	const mask = (s: string) => s.replace(/gone:[0-9a-f-]+/g, 'gone:x');
	const [x, y] = [mask(same(seen(await a))), mask(same(seen(await b)))];
	if (x !== y) {
		failed++;
		console.log(`DIFFERENT table ${table}\n  rest   ${x}\n  direct ${y}`);
	}
}

// What must throw or fail rather than run: never a whole table, a name or a filter it does not know.
const refused: Record<string, (db: GameDb) => PromiseLike<Answer>> = {
	'update everything': (db) => db.from('ratings').update({ rating: 0 }),
	'delete everything': (db) => db.from('ratings').delete(),
	'a table out of reach': (db) => db.from('account_erasures').select('*'),
	'a write out of its rights': (db) => db.from('ratings').delete().eq('player', 'pA0000'),
	'a name with a quote': (db) => db.from('ratings').select('player" from x'),
	'an unknown column': (db) => db.from('ratings').update({ 'rating = 0, wins': 1 }).eq('player', 'pA0000'),
	'an unknown operator': (db) => db.from('ratings').select('player').or('player.like.p%'),
	'a value with a parenthesis': (db) => db.from('ratings').select('player').or('player.eq.a),(b'),
	'a function out of its rights': (db) => db.rpc('rated_expire'),
	'a rating by hand': (db) => db.from('ratings').update({ rating: 3000 }).eq('player', 'pA0000'),
	'a winner by hand': (db) => db.from('rated_matches').update({ winner: 'pA0000' }).eq('session', 's3xxxx'),
	'coins by hand': (db) => db.from('rated_matches').update({ comp_to: 'pA0000' }).eq('session', 's3xxxx'),
};
for (const [name, ask] of Object.entries(refused)) {
	const a = await Promise.resolve().then(() => ask(role)).catch((e) => ({ error: e, data: null }));
	if (!a.error) {
		failed++;
		console.log('NOT REFUSED ' + name);
	}
}
const kept = await direct.from('ratings').select('player', { count: 'exact', head: true });
if (kept.count !== (await rest.from('ratings').select('player', { count: 'exact', head: true })).count) {
	failed++;
	console.log('the ratings changed');
}
const or = JSON.stringify(parseOr('a.eq."x\\"y,)",and(b.is.null,c.lt.3)'));
if (or !== '[{"column":"a","op":"eq","value":"x\\"y,)"},{"and":[{"column":"b","op":"is","value":"null"},{"column":"c","op":"lt","value":"3"}]}]') {
	failed++;
	console.log('parseOr ' + or);
}
await Promise.all([direct.end(), role.end()]);
console.log(failed ? `${failed} different` : `game_db_parity: ${Object.keys(CASES).length} calls alike, 5 tables alike, ${Object.keys(refused).length} refused`);
Deno.exit(failed ? 1 : 0);
