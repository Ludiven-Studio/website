import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { type Answer, gameDb, inDoubt, parseOr, type Run } from './gameDb.ts';

/** A database that knows one table and one function, and keeps what it is asked. */
function fake(rows: Record<string, string | null>[] = []) {
	const asked: { sql: string; params: (string | null)[] }[] = [];
	const run: Run = (sql, params) => {
		if (sql.includes('pg_attribute')) return Promise.resolve({ rows: ['id uuid', 'n integer', 'at timestamp with time zone'].map((c) => ({ name: JSON.stringify(c.split(' ')[0]), type: JSON.stringify(c.slice(c.indexOf(' ') + 1)) })), count: 3 });
		if (sql.includes('pg_proc')) return Promise.resolve({ rows: [{ args: '[["p_a","text"],["p_b","text[]"]]', set: 'false', nothing: 'false' }], count: 1 });
		asked.push({ sql: sql.replace(/\s+/g, ' '), params });
		return Promise.resolve({ rows, count: rows.length });
	};
	return { db: gameDb(run), asked };
}
const failed = async (a: PromiseLike<Answer>) => (await a).error?.message ?? 'taken';

Deno.test('every value is a parameter, cast to its column', async () => {
	const { db, asked } = fake([{ c0: '"x"', c1: null }]);
	const r = await db.from('t').select('id, n').eq('id', "x'; drop table t; --").in('n', [1, 2]).order('at', { ascending: false }).limit(3);
	assertEquals(r.data, [{ id: 'x', n: null }]);
	assertEquals(asked[0].sql, 'select to_json(x."id")::text as c0, to_json(x."n")::text as c1 from public."t" x where x."id" = $1::text::uuid and x."n" in ($2::text::integer, $3::text::integer) order by x."at" desc limit 3');
	assertEquals(asked[0].params, ["x'; drop table t; --", '1', '2']);
});

Deno.test('a name it does not know, a whole table, a null compared: refused before anything is sent', async () => {
	const { db, asked } = fake();
	assertEquals(await failed(db.from('t').select('id" from x --')), 'gameDb: no column id" from x -- in t');
	assertEquals(await failed(db.from('t').update({ n: 1 })), 'gameDb: every row asked for');
	assertEquals(await failed(db.from('t').delete()), 'gameDb: every row asked for');
	assertEquals(await failed(db.from('t').delete().in('n', [])), 'taken');
	assertEquals(asked.map((a) => a.sql), ['delete from public."t" x where false']);
	await assertRejects(async () => await db.from('t').select().eq('n', null), Error, 'a null compared');
	assertEquals(await failed(db.rpc('f', { p_a: 'x', nope: 1 })), 'gameDb: no function f(p_a, nope)');
	assertEquals(await failed(db.rpc('f"', {})), 'gameDb: bad name f"');
});

Deno.test('a value left undefined is not sent, a null is', async () => {
	const { db, asked } = fake();
	await db.from('t').insert({ id: 'a', n: undefined, at: null });
	assertEquals(asked[0].sql, 'insert into public."t" ("id", "at") select "id", "at" from json_populate_recordset(null::public."t", $1::text::json)');
	assertEquals(asked[0].params, ['[{"id":"a","at":null}]']);
	await db.rpc('f', { p_a: undefined, p_b: ['x'] });
	assertEquals(asked[1].sql, 'select to_json(public."f"("p_b" := p."p_b"))::text as c0 from json_to_record($1::text::json) as p("p_b" text[])');
});

Deno.test('the filters of « or » the servers write, and nothing looser', () => {
	assertEquals(parseOr('a.eq.x_-1,b.eq.y'), [{ column: 'a', op: 'eq', value: 'x_-1' }, { column: 'b', op: 'eq', value: 'y' }]);
	assertEquals(parseOr('a.lt."2026-01-01T00:00:00.000Z",and(b.is.null,c.lt.3)'), [
		{ column: 'a', op: 'lt', value: '2026-01-01T00:00:00.000Z' }, { and: [{ column: 'b', op: 'is', value: 'null' }, { column: 'c', op: 'lt', value: '3' }] },
	]);
	for (const bad of ['', 'a', 'a.eq', 'a.eq.x)', 'a.eq.x),b.eq.y', 'and(a.eq.x', 'A.eq.x', 'a.eq."x', 'a.eq.x,']) {
		let said = 'taken';
		try {
			parseOr(bad);
		} catch {
			said = 'refused';
		}
		assertEquals([bad, said], [bad, 'refused']);
	}
});

Deno.test('a write is in doubt unless Postgres itself refused it', async () => {
	for (const code of ['23505', '57014', 'P0001', 'XX000']) assertEquals(inDoubt({ message: '', code }), false);
	for (const code of [undefined, '', 'EPIPE', 'ECONNRESET', 'CONNECTION_CLOSED']) assertEquals(inDoubt({ message: '', code }), true);
	assertEquals(inDoubt(null), false);
	const says = (e: object) => gameDb(() => Promise.reject(Object.assign(new Error('x'), e))).rpc('f');
	assertEquals((await says({ code: 'EPIPE' })).error, { message: 'x', code: undefined });
	assertEquals((await says({ code: '23505', severity: 'ERROR' })).error, { message: 'x', code: '23505' });
});
