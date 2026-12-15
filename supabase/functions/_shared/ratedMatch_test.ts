import { assertEquals } from 'jsr:@std/assert@1';
import { ALONE_MS, applied, delta, type Match, parseTally, results, ruling, STALE_MS, type Tally } from './ratedMatch.ts';

const T = (rating: number, games = 20): Tally => ({ rating, games, wins: 0, losses: 0, best: rating });

function match(over: Partial<Match> = {}): Match {
	return {
		startedAt: 0,
		other: 'bbbbbbbb',
		one: { player: 'aaaaaaaa', tally: T(1000), theirs: 1000, word: null, wordAt: null },
		two: { player: 'bbbbbbbb', tally: T(1000), theirs: 1000, word: null, wordAt: null },
		...over,
	};
}

Deno.test('the points move as the game counts them (Rating.Delta)', () => {
	assertEquals(delta(1000, 1000, true, 0), 20, 'K 40 for the first ten');
	assertEquals(delta(1000, 1000, false, 0), -20);
	assertEquals(delta(1200, 1000, true, 15), 5, 'K 20 then: 4.81 rounds to 5');
	assertEquals(delta(1000, 1200, true, 15), 15);
	assertEquals(delta(1000, 1200, false, 15), -5, 'half away from zero, a loss mirrors a win');
	assertEquals(applied({ rating: 105, games: 30, wins: 1, losses: 29, best: 1000 }, 100, false).rating, 100, 'never under the floor');
	assertEquals(applied(T(1000, 3), 1000, true), { rating: 1020, games: 4, wins: 1, losses: 0, best: 1020 });
});

Deno.test('both phones agreeing settle it, a disagreement counts for nobody', () => {
	const m = match();
	m.one.word = 'won';
	m.one.wordAt = 5;
	m.two!.word = 'lost';
	m.two!.wordAt = 6;
	assertEquals(ruling(m, 7), 'aaaaaaaa');
	m.two!.word = 'won';
	assertEquals(ruling(m, 7), null, 'both say they won');
	m.one.word = 'void';
	m.two!.word = 'void';
	assertEquals(ruling(m, 7), null, 'a relay down: nobody');
});

Deno.test('the stayer alone wins once the leaver has been silent ten minutes', () => {
	const m = match();
	m.two!.word = 'won';
	m.two!.wordAt = 1000;
	assertEquals(ruling(m, 1000 + ALONE_MS - 1), undefined, 'the other phone may still say');
	assertEquals(ruling(m, 1000 + ALONE_MS), 'bbbbbbbb', 'the app killed while losing: lost');
	m.two!.word = 'lost';
	assertEquals(ruling(m, 1000 + ALONE_MS), 'aaaaaaaa', '« Quitter » said by the leaver, the stayer silent');
});

Deno.test('a match an older phone never told the server of goes by the one word', () => {
	const m = match({ two: null });
	assertEquals(ruling(m, 1), undefined);
	m.one.word = 'won';
	m.one.wordAt = 1;
	assertEquals(ruling(m, 1), 'aaaaaaaa');
	const r = results(m, 'aaaaaaaa', new Map());
	assertEquals(r.length, 1, 'only the side the server knows moves');
	assertEquals(r[0].tally.rating, 1010);
});

Deno.test('nothing said in a day: nobody', () => {
	assertEquals(ruling(match(), STALE_MS - 1), undefined);
	assertEquals(ruling(match(), STALE_MS), null);
	assertEquals(ruling(match({ two: null }), STALE_MS), null);
});

Deno.test('both move from the tallies the server keeps, else from what the phones said', () => {
	const m = match();
	const held = new Map([['aaaaaaaa', T(1200, 15)]]);
	const r = results(m, 'aaaaaaaa', held);
	assertEquals(r.find((x) => x.player === 'aaaaaaaa')!.tally.rating, 1205);
	assertEquals(r.find((x) => x.player === 'bbbbbbbb')!.tally.rating, 995, 'against the 1200 the server holds');
	assertEquals(results(m, null, held), [], 'nobody won: nothing moves');
});

Deno.test('a tally out of range is refused', () => {
	assertEquals(parseTally({ rating: 1000, games: 3, wins: 2, losses: 1, best: 1040 })?.rating, 1000);
	assertEquals(parseTally({ rating: -1, games: 3, wins: 2, losses: 1, best: 1040 }), null);
	assertEquals(parseTally({ rating: 1000, games: 1.5, wins: 2, losses: 1, best: 1040 }), null);
	assertEquals(parseTally(null), null);
});
