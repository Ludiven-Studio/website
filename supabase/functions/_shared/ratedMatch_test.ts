import { assertEquals } from 'jsr:@std/assert@1';
import {
	abandoner, abandonLifted, againLines, ALONE_MS, applied, askedSessions, closesFor, delta, disputed, fairPlay, isGone, isPlayer, type Match, MAX_ASKED, parseTally,
	resultFor, results, ruling, seeded, seeds, STALE_MS, type Tally,
} from './ratedMatch.ts';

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
	assertEquals(disputed(m), true, 'counted against both');
	m.one.word = 'void';
	m.two!.word = 'void';
	assertEquals(ruling(m, 7), null, 'a relay down: nobody');
	assertEquals(disputed(m), false, 'both agree nobody won');
	m.two!.word = 'won';
	assertEquals(disputed(m), true, 'one says nobody, the other that it won');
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

Deno.test('a match only one phone said it started counts for nobody (B1)', () => {
	const m = match({ two: null });
	assertEquals(ruling(m, 1), undefined);
	m.one.word = 'won';
	m.one.wordAt = 1;
	assertEquals(ruling(m, 1 + ALONE_MS - 1), undefined, "the other phone's start may still come");
	assertEquals(ruling(m, 1 + ALONE_MS), null, 'an older version on the other side: nobody');
	assertEquals(results(m, 'aaaaaaaa', new Map()), [], 'nothing moves');
	assertEquals(disputed(m), false);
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

Deno.test('a first match counted for nobody keeps the player where they started it (M34)', () => {
	const first = match();
	first.one.tally = T(1000, 0);
	first.two!.tally = T(1100, 4);
	const held = new Map([['bbbbbbbb', T(1150, 9)]]);
	assertEquals(seeds(first, held), [{ player: 'aaaaaaaa', tally: T(1000, 0) }], 'a player the server holds is left alone');
	// The phone counted the void itself, +20: its next start says 1020 after one game.
	const kept = new Map([...held, ...seeds(first, held).map((s) => [s.player, s.tally] as [string, Tally])]);
	const next = match();
	next.one.tally = T(1020, 1);
	const r = results(next, 'aaaaaaaa', kept);
	assertEquals(r.find((x) => x.player === 'aaaaaaaa')!.tally, applied(T(1000, 0), 1150, true),
		'from the 1000 it started the void at, not the 1020 its phone counted');
	const gone = match();
	gone.one.player = 'gone:00000000';
	assertEquals(seeds(gone, new Map()).map((s) => s.player), ['bbbbbbbb'], 'a deleted account is kept nowhere');
	assertEquals(seeds(match({ two: null }), new Map()).map((s) => s.player), ['aaaaaaaa'], 'only one phone said it started');
});

Deno.test('a first rating starts from the first start in the mode, whatever order the matches are ruled in', () => {
	// A's first match, started at 1000, waits for the other's word; the second, started at 1020 since the phone counted the
	// first, is ruled before it (Codex's review, 17/12).
	const second = match();
	second.one.tally = T(1020, 1);
	second.two!.tally = T(1100, 4);
	const firsts = new Map([['aaaaaaaa', T(1000, 0)]]);
	const r = results(second, 'aaaaaaaa', new Map([['bbbbbbbb', T(1150, 9)]]), firsts);
	assertEquals(r.find((x) => x.player === 'aaaaaaaa')!.tally, applied(T(1000, 0), 1150, true), 'from its first start');
	assertEquals(seeds(second, new Map(), firsts).find((x) => x.player === 'aaaaaaaa')!.tally, T(1000, 0), 'counted for nobody too');
	assertEquals(results(second, 'aaaaaaaa', new Map([['bbbbbbbb', T(1150, 9)]])).find((x) => x.player === 'aaaaaaaa')!.tally,
		applied(T(1020, 1), 1150, true), "no first start known: the match's own");
});

Deno.test("a first rating is the phone's, at least 700, no ceiling, its counts kept (B2; 17/12)", () => {
	assertEquals(seeded({ rating: 1650, games: 40, wins: 30, losses: 10, best: 1700 }), { rating: 1650, games: 40, wins: 30, losses: 10, best: 1700 });
	assertEquals(seeded({ rating: 520, games: 12, wins: 2, losses: 10, best: 1000 }), { rating: 700, games: 12, wins: 2, losses: 10, best: 1000 });
	assertEquals(seeded(T(1100, 3)), T(1100, 3), 'within the span: as the phone said');
	const m = match();
	m.one.tally = T(1800, 40);
	const r = results(m, 'aaaaaaaa', new Map());
	assertEquals(r.find((x) => x.player === 'aaaaaaaa')!.tally.rating, 1800, 'from the 1800 said: against 1000 it moves nothing');
	assertEquals(r.find((x) => x.player === 'bbbbbbbb')!.tally.rating, 1000, 'against the 1800 said');
	const kept = results(m, 'aaaaaaaa', new Map([['aaaaaaaa', T(1800, 40)]]));
	assertEquals(kept.find((x) => x.player === 'aaaaaaaa')!.tally.rating, 1800, "then the server's only");
	const held = results(m, 'aaaaaaaa', new Map([['aaaaaaaa', T(1300, 40)]]));
	assertEquals(held.find((x) => x.player === 'aaaaaaaa')!.tally.rating, 1303, 'a rating the server holds wins over what the phone says');
});

Deno.test('a tally out of range is refused', () => {
	assertEquals(parseTally({ rating: 1000, games: 3, wins: 2, losses: 1, best: 1040 })?.rating, 1000);
	assertEquals(parseTally({ rating: -1, games: 3, wins: 2, losses: 1, best: 1040 }), null);
	assertEquals(parseTally({ rating: 1000, games: 1.5, wins: 2, losses: 1, best: 1040 }), null);
	assertEquals(parseTally(null), null);
});

Deno.test('an abandon is leaving, closing the app or never coming back; a cut of its own is none', () => {
	const m = match();
	m.one.word = 'won';
	m.one.how = 'gone';
	assertEquals(abandoner(m, 'aaaaaaaa'), 'bbbbbbbb', 'never came back while the other saw them go');
	m.two!.word = 'lost';
	m.two!.how = 'cut';
	assertEquals(abandoner(m, 'aaaaaaaa'), null, 'their own connection failed: lost, no abandon');
	m.two!.how = 'left';
	assertEquals(abandoner(m, 'aaaaaaaa'), 'bbbbbbbb', '« Quitter quand même »');
	m.two!.how = 'closed';
	assertEquals(abandoner(m, 'aaaaaaaa'), 'bbbbbbbb', 'the app closed, said at the next launch');
	assertEquals(abandoner(m, null), null, 'counted for nobody: no abandon');
	m.one.how = 'played';
	m.two!.how = 'played';
	assertEquals(abandoner(m, 'aaaaaaaa'), null, 'played out');
	assertEquals(abandoner(match({ two: null }), 'aaaaaaaa'), null);
});

Deno.test('rated play closes 30 min at the 3rd abandon of a week, 2 h at the 4th, 24 h from the 5th', () => {
	const H = 3600_000, D = 24 * H;
	assertEquals([1, 2, 3, 4, 5, 9].map(closesFor), [0, 0, 30 * 60_000, 2 * H, D, D]);
	assertEquals(fairPlay([], 0), { abandons: 0, closedUntil: 0 });
	assertEquals(fairPlay([0, H], 2 * H), { abandons: 2, closedUntil: 0 }, 'two: a warning only');
	assertEquals(fairPlay([0, H, 2 * H], 2 * H + 1), { abandons: 3, closedUntil: 2 * H + 30 * 60_000 });
	assertEquals(fairPlay([0, H, 2 * H], 3 * H), { abandons: 3, closedUntil: 0 }, 'open again after 30 min');
	assertEquals(fairPlay([0, H, 3 * H, 4 * H], 4 * H + 1).closedUntil, 6 * H, 'the 4th: 2 h');
	assertEquals(fairPlay([0, 8 * D, 8 * D + H], 8 * D + H + 1), { abandons: 2, closedUntil: 0 }, 'a week rolls the first away');
});

Deno.test('a deleted account gets no rating and no line; the other side moves as before', () => {
	const gone = 'gone:0b6c4a1e-2f5d-4c11-9a3e-7d2b8c9e0f12';
	assertEquals(isGone(gone), true);
	assertEquals(isPlayer(gone), false, 'a tombstone is never a player a phone could name');
	const m = match({ one: { player: gone, tally: T(1000), theirs: 1000, word: 'lost', wordAt: 0 } });
	const held = new Map([['bbbbbbbb', T(1000)]]);
	const both = results(match(), 'bbbbbbbb', held);
	assertEquals(results(m, 'bbbbbbbb', held), both.filter((r) => r.player === 'bbbbbbbb'), 'the winner moves as against the rating it had');
	assertEquals(results(m, gone, held).map((r) => r.player), ['bbbbbbbb'], 'and the loser too');
	assertEquals(againLines(m, new Set(['bbbbbbbb'])), [{ player: 'bbbbbbbb', rating: null }], 'no line to write again for it');
	assertEquals(againLines(match({ two: null, one: { player: gone, tally: T(1000), theirs: 1000, word: null, wordAt: null } }), new Set()), []);
});

Deno.test('a phone hears how each match it showed « à confirmer » was ruled for it (M27)', () => {
	assertEquals(resultFor('aaaaaaaa', 'aaaaaaaa'), 'won');
	assertEquals(resultFor('bbbbbbbb', 'aaaaaaaa'), 'lost');
	assertEquals(resultFor(null, 'aaaaaaaa'), 'void', 'counted for nobody');
	assertEquals(askedSessions(undefined), [], 'an older phone asks nothing');
	assertEquals(askedSessions('sess-0001'), [], 'not a list');
	assertEquals(askedSessions(['sess-0001', 'sess-0001', 'x', 7, 'bad session!']), ['sess-0001'], 'each session once, only sessions');
	const many = Array.from({ length: 30 }, (_, i) => 'session-' + i);
	assertEquals(askedSessions(many), many.slice(0, MAX_ASKED), 'ten at most');
});

Deno.test('in doubt, a word said alone ten minutes before the other rules, as a pass then would have (M37)', () => {
	const m = match();
	m.one.word = 'won';
	m.one.how = 'gone';
	m.one.wordAt = 0;
	m.two!.word = 'won';
	m.two!.how = 'played';
	m.two!.wordAt = ALONE_MS + 5_000;
	assertEquals(ruling(m, ALONE_MS + 6_000), 'aaaaaaaa', 'the stayer said it alone 10 min 5 s before the other');
	assertEquals(disputed(m), false, 'no dispute');
	m.two!.wordAt = ALONE_MS - 1;
	assertEquals(ruling(m, ALONE_MS + 6_000), null, 'said within the ten minutes: still in doubt, nobody');
	assertEquals(disputed(m), true);
});

Deno.test('a late word saying its own connection failed lifts the abandon; the match stays lost (M32)', () => {
	const m = match();
	m.one.word = 'won';
	m.one.how = 'gone';
	m.one.wordAt = 0;
	assertEquals(abandoner(m, 'aaaaaaaa'), 'bbbbbbbb', 'silent ten minutes while the other saw them go: an abandon');
	assertEquals(abandonLifted(m, 'bbbbbbbb'), false, 'no word of theirs yet');
	m.two!.word = 'lost';
	m.two!.how = 'cut';
	m.two!.wordAt = 15 * 60_000;
	assertEquals(abandonLifted(m, 'bbbbbbbb'), true, 'their own connection failed: no abandon');
	assertEquals(ruling(m, 15 * 60_000), 'aaaaaaaa', 'the match stays lost');
	m.two!.how = 'left';
	assertEquals(abandonLifted(m, 'bbbbbbbb'), false, 'left: the abandon stays');
	assertEquals(abandonLifted(m, null), false, 'no abandon kept');
});

Deno.test('both leaving: nobody wins and nobody is counted as abandoning (M06; Raphaël, 17/12)', () => {
	const m = match();
	m.one.word = 'lost';
	m.one.how = 'left';
	m.one.wordAt = 0;
	m.two!.word = 'lost';
	m.two!.how = 'left';
	m.two!.wordAt = 9_000;
	assertEquals(ruling(m, 10_000), null, 'nobody');
	assertEquals(abandoner(m, null), null, 'no abandon');
	m.two!.wordAt = ALONE_MS + 1;
	assertEquals(ruling(m, ALONE_MS + 2), 'bbbbbbbb', 'the second ten minutes late: the first, alone that long, rules (M37)');
});
