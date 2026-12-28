import { assertEquals } from 'jsr:@std/assert@1';
import { DbFailed, isCode, isMatchId, isSlot, logText, ratedRuling, type RatedRow, scoreOf } from './tournament.ts';

const row = (one: string, two: string | null, w1: string | null, w2: string | null, winner: string | null, at = '2026-12-28T18:00:00Z'): RatedRow => ({
	session: one + two, one_player: one, two_player: two, one_word: w1, two_word: w2, winner, ruled_at: winner || w1 ? at : null, started_at: at,
});

Deno.test('slots and codes', () => {
	assertEquals([isSlot(3), isSlot(0), isSlot(1.5), isSlot('3')], [true, false, false, false]);
	assertEquals([isCode('ABC2345'), isCode('abc2345'), isCode('ABCO345'), isCode('ABC234'), isCode('ABC23'), isCode(7)], [true, true, false, true, false, false]);
});

Deno.test('a ruling needs two players', () => {
	assertEquals(ratedRuling(row('a', null, 'won', null, 'a')), null);
	assertEquals(ratedRuling(row('a', 'b', 'won', 'lost', 'a')), { one: 'a', two: 'b', winner: 'a', oneScore: null, twoScore: null });
});

Deno.test('the agreed score: both sides or none', () => {
	assertEquals(ratedRuling({ ...row('a', 'b', 'won', 'lost', 'a'), one_score: 7, two_score: 4 }), { one: 'a', two: 'b', winner: 'a', oneScore: 7, twoScore: 4 });
	assertEquals(ratedRuling({ ...row('a', 'b', 'won', 'lost', 'a'), one_score: 7, two_score: null })?.oneScore, null);
	assertEquals(ratedRuling({ ...row('a', 'b', 'won', 'lost', 'a'), one_score: 7.5, two_score: 4 })?.oneScore, null);
	assertEquals([scoreOf(7), scoreOf(0), scoreOf(-1), scoreOf(100), scoreOf('7'), scoreOf(null)], [7, 0, null, null, null, null]);
});

Deno.test('a match id', () => {
	assertEquals([isMatchId('m-12345678'), isMatchId('short'), isMatchId('a b c d e f'), isMatchId(12345678)], [true, false, false, false]);
});

Deno.test('a log never carries a value Postgres quoted', () => {
	const id = 'Xq7RkP2mZ9vLwT4hYc1N';
	const pg = Object.assign(new Error(`duplicate key value violates unique constraint "t_entries_pkey"`), {
		code: '23505', severity: 'ERROR', detail: `Key (player, t)=(${id}, 7) already exists.`,
	});
	const texts = [
		logText(pg),
		logText(new DbFailed('t_pay', '23505')),
		logText(new DbFailed('t_pay', `invalid input syntax for type uuid: "${id}"`)),
		logText(new Error(`invalid input syntax for type uuid: "${id}"`)),
		logText(new Error(`gameDb: no column ${id} in t_entries`)),
		logText(new Error(`Key (player)=(${id}) is not present`)),
		logText(new Error(`value '${id}' is out of range`)),
		logText(`raw ${id}`),
	];
	for (const t of texts) assertEquals(t.includes(id) || t.includes(id.slice(0, 8)), false, t);
	assertEquals(texts.slice(0, 3), ['db 23505', 't_pay failed 23505', 't_pay failed']);
});
