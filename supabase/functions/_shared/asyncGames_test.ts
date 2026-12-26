import { assert, assertEquals } from 'jsr:@std/assert@1';
import { CODE_RE, deadline, isReplay, MAX_BODY, mayMove, mayScore, newCode, readBody, nextDeadline, oneForNone, parseKit, parseMove, sideOf, tossOf, firstTurn, view, parseGround, rules2027At, says2027, aimAt, aimSaid, resignScore } from './asyncGames.ts';

Deno.test('a game over days keeps the host\'s aim level when both phones name one, else none (Club\'s)', () => {
	assertEquals(aimSaid({ aim: 'regional' }), 'regional');
	assertEquals(aimSaid({}), null, 'a 1.0.35 says nothing');
	assertEquals(aimSaid({ aim: 'Régional' }), null, 'no level');
	assertEquals(aimSaid({ aim: 4 }), null);
	assertEquals(aimAt('national', 'regional'), 'national', 'the host\'s word');
	assertEquals(aimAt('national', null), null, 'a 1.0.35 joins a 1.0.36');
	assertEquals(aimAt(null, 'regional'), null, 'a 1.0.36 joins a 1.0.35');
	assertEquals(aimAt(undefined, 'club'), null, 'a game opened before the column');
	assertEquals(view({ aim: 'national' }, 1).aim, 'national');
	assertEquals(view({ aim: null }, 0).aim, '', 'none: Club\'s on the phone');
});

Deno.test('a match to 13 won past it is taken: 12 and three boules make 15', () => {
	const call = (score: number[], over = true) => parseMove({ n: 40, next: 0, move: {}, ruling: {}, score, over, winner: over ? 0 : undefined });
	const won = call([15, 3]);
	assert(won, 'no longer « bad move »');
	assertEquals(mayScore(13, [12, 3], 0, won), null);
	assertEquals(mayScore(13, [12, 3], 1, won), null, 'its last boule thrown by the other side');
	assertEquals(call([16, 0]), null, 'more than any end can give');
	assertEquals(mayScore(13, [12, 3], 0, call([14, 3], false)!), 'bad score', 'past 13 and not over');
});

Deno.test('a score no end can give is refused, with the higher ceiling as before it', () => {
	const call = (score: number[], over = false, winner?: number) => parseMove({ n: 40, next: 0, move: {}, ruling: {}, score, over, winner })!;
	assertEquals(mayScore(13, [0, 0], 0, call([13, 0], true, 0)), 'bad score', 'a whole match in one end');
	assertEquals(mayScore(13, [0, 0], 0, call([4, 0])), 'bad score', 'four points with three boules');
	assertEquals(mayScore(7, [6, 3], 0, call([10, 3], true, 0)), 'bad score');
	assertEquals(mayScore(7, [6, 3], 0, call([9, 3], true, 0)), null, '6 and three boules');
	assertEquals(mayScore(13, [5, 5], 0, call([6, 6])), 'bad score', 'both sides score');
	assertEquals(mayScore(13, [12, 3], 0, call([14, 3], true, 1)), 'bad score', 'won by the side without the points');
	assertEquals(mayScore(13, [12, 12], 0, call([12, 14], true, 1)), null);
});

Deno.test('an empty ruling, and one without a state, are given back as they came', () => {
	for (const ruling of [null, {}, { Bodies: [] }, { Bodies: [], Match: null }, { Bodies: [], Match: [] }]) {
		assertEquals(oneForNone({ n: 0, ruling }), { n: 0, ruling });
	}
	const kept = { n: 0, ruling: { Bodies: [], Match: [1] } };
	assertEquals(oneForNone(kept).ruling, { Bodies: [0], Match: [1] });
	assertEquals(kept.ruling.Bodies, [], 'the row read from the table is not touched');
});

Deno.test('a jack missed and thrown again keeps its ruling readable by the versions up to 1.0.39', () => {
	const match = Array(25).fill(0);
	const missed = { n: 0, side: 0, move: { Jack: true }, ruling: { N: 0, Bodies: [], Rng: 12, Match: match } };
	assertEquals(oneForNone(missed), { ...missed, ruling: { N: 0, Bodies: [0], Rng: 12, Match: match } });
	const thrown = { n: 1, side: 1, move: {}, ruling: { N: 1, Bodies: [2, 8, 0, 1], Rng: 15, Match: match } };
	assertEquals(oneForNone(thrown), thrown, 'a pitch with its bodies stays as it is');
	const placed = { n: 2, side: 0, move: { Kind: 1 }, ruling: { N: 0, Bodies: [], Rng: 0, Match: [] } };
	assertEquals(oneForNone(placed), placed, 'a jack placed by hand has no ruling');
	assertEquals(oneForNone({ n: 3, ruling: null }), { n: 3, ruling: null });
});

Deno.test('a resigned game gives the winner the game\'s points, the side that resigned keeps its own', () => {
	assertEquals(resignScore({ points: 13, score0: 6, score1: 9 }, 0), { score0: 6, score1: 13 });
	assertEquals(resignScore({ points: 7, score0: 4, score1: 2 }, 1), { score0: 7, score1: 2 });
	assertEquals(resignScore({ points: 13, score0: null, score1: null }, 1), { score0: 13, score1: 0 }, 'no end played yet');
});

Deno.test('the 2027 rules only when both phones play them, frozen as the game starts (Raphaël, 15/12)', () => {
	assert(says2027({ rules: '2027' }));
	assert(!says2027({}), 'a 1.0.28 says nothing');
	assert(!says2027({ rules: 2027 }));
	assert(rules2027At(true, true), 'two 1.0.29');
	assert(!rules2027At(true, false), 'a 1.0.28 joins a 1.0.29');
	assert(!rules2027At(false, true), 'a 1.0.29 joins a 1.0.28');
	assert(!rules2027At(undefined, true), 'a game opened before the column');
	assertEquals(view({ rules2027: true }, 1).rules2027, true);
	assertEquals(view({}, 0).rules2027, false, 'absent: the rules before 2027');
});

Deno.test("a friend's game keeps the ground chosen, anything else left to chance", () => {
	assertEquals(parseGround({ surface: 3, pitch: 70 }), { surface: 3, pitch: 70 });
	assertEquals(parseGround({ surface: -1, pitch: -1 }), { surface: null, pitch: null });
	assertEquals(parseGround({ surface: 4, pitch: 0 }), { surface: null, pitch: null });
	assertEquals(parseGround({}), { surface: null, pitch: null });
	assertEquals(view({ surface: null, pitch: 30 }, 0).surface, -1);
	assertEquals(view({ surface: 2, pitch: 30 }, 0).pitch, 30);
});

Deno.test('the toss reads the seed as the phones do: its ninth bit', () => {
	assertEquals(tossOf(0), 0);
	assertEquals(tossOf(0x100), 1);
	assertEquals(tossOf(0x7fffffff), 1);
	assertEquals(tossOf(0x7ffffeff), 0);
});

Deno.test('the first jack: the toss from protocol 16, the host before it', () => {
	assertEquals(firstTurn(0x100, '16'), 1);
	assertEquals(firstTurn(0x100, '15'), 0);
	assertEquals(firstTurn(0x000, '16'), 0);
	assertEquals(firstTurn(0x100, undefined), 0);
});

Deno.test('a friend code is six characters nobody misreads', () => {
	for (let i = 0; i < 200; i++) assert(CODE_RE.test(newCode()));
	assertEquals(newCode(() => 0), 'AAAAAA');
	assert(!CODE_RE.test('ABCDE0') && !CODE_RE.test('ABCDEI'), 'no 0, no I');
});

Deno.test('a turn lasts its mode: 1 or 3 days', () => {
	const now = Date.parse('2026-12-02T10:00:00Z');
	assertEquals(deadline('daily1', now), '2026-12-03T10:00:00.000Z');
	assertEquals(deadline('daily3', now), '2026-12-05T10:00:00.000Z');
});

Deno.test('the turn keeps its end while the same side plays on, a new one when it passes', () => {
	const now = Date.parse('2026-12-02T10:00:00Z');
	assertEquals(nextDeadline('daily1', '2026-12-02T20:00:00.000Z', 0, 0, now), '2026-12-02T20:00:00.000Z');
	assertEquals(nextDeadline('daily1', '2026-12-02T20:00:00.000Z', 0, 1, now), '2026-12-03T10:00:00.000Z');
});

Deno.test('only the side to play moves, in order, in a game under way', () => {
	const g = { status: 'playing', turn: 1, moves: 7 };
	assertEquals(mayMove(g, 1, 7), null);
	assertEquals(mayMove(g, 0, 7), 'not your turn');
	assertEquals(mayMove(g, 1, 6), 'out of order');
	assertEquals(mayMove({ ...g, status: 'over' }, 1, 7), 'not under way');
});

Deno.test('the host is side 0, the guest side 1, a stranger none', () => {
	const g = { host: 'a', guest: 'b' };
	assertEquals(sideOf(g, 'a'), 0);
	assertEquals(sideOf(g, 'b'), 1);
	assertEquals(sideOf(g, 'c'), null);
});

Deno.test('a move call is checked before anything is written', () => {
	const ok = { n: 3, next: 1, score: [2, 5], move: { Vx: 1 }, ruling: { N: 3 } };
	assertEquals(parseMove(ok)?.n, 3);
	assertEquals(parseMove({ ...ok, next: 2 }), null);
	assertEquals(parseMove({ ...ok, score: [16, 0] }), null);
	assertEquals(parseMove({ ...ok, over: true }), null, 'an end names its winner');
	assertEquals(parseMove({ ...ok, over: true, winner: 0 })?.winner, 0);
	assertEquals(parseMove({ ...ok, move: 'x'.repeat(10) }), null);
});

Deno.test('a kit keeps only what the game shows', () => {
	assertEquals(parseKit({ Nick: 'Bébert'.repeat(10), Rating: 1234.6, Extra: 'x' })?.Nick, 'BébertBébertBébertBébertBébert');
	assertEquals(parseKit({ Rating: 1e9 })?.Rating, 5000);
	assertEquals(parseKit(null), null);
});

Deno.test('the list shows a game from the asking side, the code to its host only while open', () => {
	const g = { id: 'x', status: 'open', code: 'ABCDEF', host_kit: { Nick: 'A' }, guest_kit: null, seen0: 2, seen1: 1 };
	assertEquals(view(g, 0).code, 'ABCDEF');
	assertEquals(view({ ...g, status: 'playing' }, 0).code, null);
	assertEquals(view({ ...g, guest_kit: { Nick: 'B' } }, 1).them, { Nick: 'A' });
	assertEquals(view(g, 1).seen, 1);
});

Deno.test('a move after its turn ended is refused, even before the expiry ran', () => {
	const now = Date.parse('2026-12-08T10:00:00Z');
	const g = { status: 'playing', turn: 1, moves: 7 };
	assertEquals(mayMove({ ...g, deadline: '2026-12-08T10:00:01.000Z' }, 1, 7, now), null);
	assertEquals(mayMove({ ...g, deadline: '2026-12-08T10:00:00.000Z' }, 1, 7, now), 'too late');
	assertEquals(mayMove({ ...g, deadline: null }, 1, 7, now), null);
});

Deno.test('a replayed move, an old one, one ahead: out of order', () => {
	const g = { status: 'playing', turn: 0, moves: 4 };
	assertEquals(mayMove(g, 0, 3), 'out of order');
	assertEquals(mayMove(g, 0, 5), 'out of order');
	assertEquals(mayMove(g, 1, 4), 'not your turn');
});

Deno.test('a move cannot lower a score, nor declare its thrower the winner without the points', () => {
	const call = (score: [number, number], over = false, winner: 0 | 1 | null = null) => ({ n: 9, next: 1 as const, score, over, winner });
	assertEquals(mayScore(13, [4, 6], 0, call([7, 6])), null);
	assertEquals(mayScore(13, [4, 6], 0, call([4, 5])), 'bad score', "the other's score went down");
	assertEquals(mayScore(13, [4, 6], 0, call([4, 6], true, 0)), 'bad score', 'a win at 4');
	assertEquals(mayScore(13, [10, 6], 0, call([13, 6], true, 0)), null);
	assertEquals(mayScore(7, [5, 6], 0, call([5, 9], true, 1)), null, 'a point counted for the other side ends it');
	assertEquals(mayScore(13, [4, 6], 0, call([4, 6], true, 1)), null, "the thrower's timeouts lose it");
	assertEquals(mayScore(7, [5, 6], 0, call([8, 6])), 'bad score', 'the points reached, the game goes on');
});

Deno.test('a body past its size is refused before it is parsed', async () => {
	const post = (body: string, headers: Record<string, string> = {}) => new Request('http://x/', { method: 'POST', body, headers });
	assertEquals(await readBody(post('{"action":"list"}')), { action: 'list' });
	assertEquals(await readBody(post('x'.repeat(MAX_BODY + 1))), 'too big');
	assertEquals(await readBody(post('{}', { 'content-length': String(MAX_BODY + 1) })), 'too big', 'the declared size');
	const stream = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(64_000)); } });
	assertEquals(await readBody(new Request('http://x/', { method: 'POST', body: stream, duplex: 'half' } as RequestInit)), 'too big', 'an endless body');
	assertEquals(await readBody(post('[1]')), null);
	assertEquals(await readBody(post('not json')), null);
});

Deno.test("a stranger has no side in another's game", () => {
	assertEquals(sideOf({ host: 'a', guest: null }, 'b'), null);
	assertEquals(sideOf({ host: 'a', guest: 'b' }, ''), null);
});

Deno.test('a move resent after a lost reply is the one kept: OK; any other move at that number is not', () => {
	const move = { N: 4, Kind: 1, Vx: 0.1, Aim: [1.5, -2] };
	const kept = { side: 0, move: { Aim: [1.5, -2], Kind: 1, N: 4, Vx: 0.1 } };
	assert(isReplay(kept, 0, move), 'the same throw, keys in jsonb order');
	assert(!isReplay(kept, 1, move), "the other side's");
	assert(!isReplay(kept, 0, { ...move, Vx: 0.2 }), 'another throw');
	assert(!isReplay(kept, 0, { ...move, Aim: [-2, 1.5] }), 'an array keeps its order');
	assert(!isReplay(null, 0, move), 'nothing kept');
});
