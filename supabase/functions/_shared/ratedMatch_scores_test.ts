// A word said alone, the scores each phone reports after each end (1.0.34), and a match nobody ended (Raphaël, 18/12;
// PetanqueGame's docs/classement-failles.md). Side one is the host, side two the guest, in a 7-point tête-à-tête.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import {
	abandoner, agreedScore, AHEAD_MS, ALONE_MS, BOTH_SILENT_MS, CLEAR_MS, decide, disputed, type How, isHow, type Match, outOfReach, parseScore,
	PUSH_MS, ruling, type Score, scoresDiffer, type Tally, type Word,
} from './ratedMatch.ts';

const T = (rating: number): Tally => ({ rating, games: 20, wins: 0, losses: 0, best: rating });
const HOST = 'hosthost', GUEST = 'guestgst';

/** A score report: the end, this side's points, the other's, when it came. */
const S = (end: number, me: number, them: number, at: number): Score => ({ end, me, them, at });

/** A started match with each side's word ([word, how, at]) or none, and its last score report or none. */
function match(host: [Word, How | null, number] | null, guest: [Word, How | null, number] | null, hostScore: Score | null = null,
	guestScore: Score | null = null): Match {
	return {
		startedAt: 0,
		other: GUEST,
		target: 7,
		one: { player: HOST, tally: T(1000), theirs: 1000, word: host?.[0] ?? null, wordAt: host?.[2] ?? null, how: host?.[1] ?? null, score: hostScore },
		two: { player: GUEST, tally: T(1000), theirs: 1000, word: guest?.[0] ?? null, wordAt: guest?.[2] ?? null, how: guest?.[1] ?? null, score: guestScore },
	};
}

/** The host 3, the guest 6 after the 9th end, as both phones reported it at 1 s. */
const trailing = (m: Match): Match => {
	m.one.score = S(9, 3, 6, 1000);
	m.two!.score = S(9, 6, 3, 1000);
	return m;
};

Deno.test('M09c the host killed on the last throws, the guest unsure, the host never back (1.0.32, no score): the guest wins', () => {
	const m = match(null, ['void', null, 1000]);
	assertEquals(ruling(m, 1000 + ALONE_MS - 1), undefined, 'the host may still say');
	assertEquals(ruling(m, 1000 + ALONE_MS), GUEST, 'the one who stayed');
	assertEquals(abandoner(m, GUEST), null, 'a 1.0.32 void does not say the host left');
	assertEquals(ALONE_MS, 5 * 60_000);
});

Deno.test('M09d the same in 1.0.34, the host out of reach on the scores: the guest wins at two minutes, the host abandoned', () => {
	const m = trailing(match(null, ['void', 'unsure', 2000]));
	assertEquals(ruling(m, 2000 + CLEAR_MS - 1), undefined);
	assertEquals(ruling(m, 2000 + CLEAR_MS), GUEST);
	assertEquals(abandoner(m, GUEST), HOST, '3 points, a hand of 3: 7 was out of reach');
});

Deno.test('M09e the same, the host could still win that end: five minutes, no abandon (its win may have gone unsaid)', () => {
	const m = match(null, ['void', 'unsure', 2000], S(9, 4, 6, 1000), S(9, 6, 4, 1000));
	assertEquals(ruling(m, 2000 + CLEAR_MS), undefined);
	assertEquals(ruling(m, 2000 + ALONE_MS), GUEST);
	assertEquals(abandoner(m, GUEST), null);
});

Deno.test('M09f the host comes back past the wait saying it closed the app: the same ruling as the pass gave', () => {
	const m = trailing(match(['lost', 'closed', 2000 + CLEAR_MS], ['void', 'unsure', 2000]));
	assertEquals(ruling(m, 2000 + CLEAR_MS), GUEST);
	assertEquals(abandoner(m, GUEST), HOST);
});

Deno.test('a word alone, late or not, rules as a pass would have at its deadline', () => {
	for (const [late, word] of [['won', 'gone'], ['won', 'played'], ['void', null], ['lost', 'cut']] as [Word, How | null][]) {
		const alone = match(null, ['void', 'unsure', 1000]);
		const both = match([late, word, 1000 + ALONE_MS], ['void', 'unsure', 1000]);
		assertEquals(ruling(both, 1000 + ALONE_MS), ruling(alone, 1000 + ALONE_MS), `a late ${late}/${word}`);
	}
	const near = match(['won', 'played', 1000 + ALONE_MS - 1], ['void', 'unsure', 1000]);
	assertEquals(ruling(near, 1000 + ALONE_MS), HOST, 'in time, a result played out still stands over a void');
});

Deno.test('a void its sayer left the match on gives nobody the match', () => {
	assertEquals(ruling(match(['void', 'left', 1000], null), 1000 + ALONE_MS), null);
	assertEquals(ruling(match(null, ['void', 'closed', 1000]), 1000 + ALONE_MS), null);
});

Deno.test('a word said while the other phone still reports ends waits from its last report (a forged early win)', () => {
	const m = match(['won', 'gone', 1000], null, S(3, 2, 1, 900), S(4, 2, 4, 1000 + 240_000));
	assertEquals(ruling(m, 1000 + ALONE_MS), undefined, 'the guest was still playing at 4 min');
	assertEquals(ruling(m, 1000 + 240_000 + ALONE_MS), HOST);
});

Deno.test('the scores count only when both phones reported the same end and agree', () => {
	assertEquals(agreedScore(trailing(match(null, null))), { end: 9, one: 3, two: 6, at: 1000 });
	const ends = match(null, null, S(9, 3, 6, 1000), S(10, 6, 4, 2000));
	assertEquals(agreedScore(ends), null, 'one phone an end ahead');
	assert(!scoresDiffer(ends));
	const differ = match(null, null, S(9, 3, 6, 1000), S(9, 6, 2, 1000));
	assertEquals(agreedScore(differ), null);
	assert(scoresDiffer(differ), 'listed for a look, never used');
	differ.one.word = 'won';
	differ.one.wordAt = 2000;
	assertEquals(ruling(differ, 2000 + CLEAR_MS), undefined, 'no shorter wait on scores that differ');
});

Deno.test('out of reach: more than a hand short of the target', () => {
	const m = trailing(match(null, null));
	assert(outOfReach(m, m.one), '3 + 3 < 7');
	assert(!outOfReach(m, m.two!));
	const close = match(null, null, S(9, 4, 6, 1), S(9, 6, 4, 1));
	assert(!outOfReach(close, close.one), '4 + 3 reaches 7');
	const classic = match(null, null, S(9, 9, 12, 1), S(9, 12, 9, 1));
	classic.target = 13;
	assert(outOfReach(classic, classic.one), '9 + 3 < 13');
});

Deno.test('neither phone says: the leader on the last agreed score, half an hour after it; a tie, nobody', () => {
	const m = trailing(match(null, null));
	assertEquals(ruling(m, 1000 + BOTH_SILENT_MS - 1), undefined);
	assertEquals(ruling(m, 1000 + BOTH_SILENT_MS), GUEST);
	assertEquals(abandoner(m, GUEST), null, 'nobody said who left');
	const tie = match(null, null, S(5, 4, 4, 1000), S(5, 4, 4, 1000));
	assertEquals(ruling(tie, 1000 + BOTH_SILENT_MS), null);
	const late = trailing(match(['won', 'played', 1000 + BOTH_SILENT_MS + 5], null));
	assertEquals(ruling(late, 1000 + BOTH_SILENT_MS + 10), GUEST, 'a word after the deadline changes nothing');
	assert(!disputed(trailing(match(['won', 'played', 1000 + BOTH_SILENT_MS], ['won', 'played', 1000 + BOTH_SILENT_MS]))));
	assertEquals(ruling(match(null, null), 10 * 3600_000), undefined, 'no score: the day without a word, as before');
});

Deno.test('both say they won: the side the agreed score puts at the target, else nobody', () => {
	const at = match(['won', 'played', 5000], ['won', 'played', 5000], S(12, 4, 7, 4000), S(12, 7, 4, 4000));
	assertEquals(ruling(at, 5000), GUEST);
	assert(!disputed(at));
	const short = match(['won', 'played', 5000], ['won', 'played', 5000], S(12, 5, 6, 4000), S(12, 6, 5, 4000));
	assertEquals(ruling(short, 5000), null);
	assert(disputed(short));
});

Deno.test('a win « played » the score makes impossible does not stand over a void', () => {
	const m = trailing(match(['won', 'played', 5000], ['void', 'unsure', 5000]));
	assertEquals(ruling(m, 5000), null);
	const fair = match(['won', 'played', 5000], ['void', 'unsure', 5000], S(9, 4, 6, 1000), S(9, 6, 4, 1000));
	assertEquals(ruling(fair, 5000), HOST, '4 + 3 reaches 7');
});

Deno.test('the agreed score from the history stands when one phone then reports ends alone (Codex, 18/12)', () => {
	const m = match(null, ['void', 'unsure', 2000], S(99, 7, 3, 1500), S(9, 6, 3, 1000));
	m.agreed = { end: 9, one: 3, two: 6, at: 1000 };
	assert(outOfReach(m, m.one), 'still 3-6 for the rules');
	assertEquals(ruling(m, 2000 + CLEAR_MS), GUEST);
	assertEquals(abandoner(m, GUEST, decide(m, 2000 + CLEAR_MS)!.by), HOST);
	const none = match(null, null, S(99, 7, 3, 1500), S(9, 6, 3, 1000));
	none.agreed = { end: 9, one: 3, two: 6, at: 1000 };
	assertEquals(ruling(none, 1500 + BOTH_SILENT_MS - 1), undefined, 'still reported: still played');
	assertEquals(ruling(none, 1500 + BOTH_SILENT_MS), GUEST, 'the agreed 6-3, not a void a day on');
});

Deno.test('a win the agreed score makes impossible never wins, however long before the other word (Codex, 18/12)', () => {
	for (const after of [AHEAD_MS - 1, AHEAD_MS, AHEAD_MS + 1]) {
		const m = trailing(match(['won', 'played', 5000], ['void', 'unsure', 5000 + after]));
		assertEquals(ruling(m, 5000 + after), null, `the void ${after} ms after`);
	}
	assertEquals(ruling(trailing(match(['won', 'played', 5000], null)), 5000 + ALONE_MS), null, 'alone: nobody');
	const done = match(['won', 'played', 5000], ['void', 'unsure', 5000 + AHEAD_MS + 1], S(10, 3, 7, 4000), S(10, 7, 3, 4000));
	assertEquals(decide(done, 5000), { winner: GUEST, by: 'at target' }, 'the last end both reported, played out at 3-7');
	assertEquals(decide(match(['won', 'played', 5000], null, S(10, 3, 7, 4000), S(10, 7, 3, 4000)), 5000), { winner: GUEST, by: 'at target' });
});

Deno.test('the one left behind wins out of reach too, as its void would (Raphaël, 19/12: « celui qui reste connecté gagne »)', () => {
	for (const how of ['gone', 'unsure'] as How[]) {
		const word: Word = how === 'gone' ? 'won' : 'void';
		const m = trailing(match([word, how, 5000], null));
		assertEquals(ruling(m, 5000 + ALONE_MS - 1), undefined, `${word}/${how}: the guest may still say`);
		assertEquals(ruling(m, 5000 + ALONE_MS), HOST, `${word}/${how} alone, 3-6: the host stayed`);
		// « Gone » says the other left; « unsure » only that the end could have been over, which the leader could reach.
		assertEquals(abandoner(m, HOST), how === 'gone' ? GUEST : null, `${word}/${how}: the leader's abandon`);
	}
	const ahead = trailing(match(['won', 'gone', 5000], ['void', 'unsure', 5000 + AHEAD_MS]));
	assertEquals(ruling(ahead, 5000 + AHEAD_MS), HOST, 'a « won, the other left » well before the other phone could tell');
	const soon = trailing(match(['won', 'gone', 5000], ['void', 'unsure', 5000 + AHEAD_MS - 1]));
	assertEquals(ruling(soon, 5000 + AHEAD_MS - 1), null, 'said together: nobody, as at any score');
	assertEquals(ruling(trailing(match(['won', 'played', 5000], null)), 5000 + ALONE_MS), null, 'played out at 3-6: still impossible');
});

Deno.test('M47 a match given up: its winner wins out of reach alone, and nobody abandoned (Raphaël, 21/12)', () => {
	assert(isHow('conceded'), 'the server takes the word');
	const alone = trailing(match(['won', 'conceded', 5000], null));
	assertEquals(ruling(alone, 5000 + ALONE_MS - 1), undefined, 'the guest may still say');
	assertEquals(ruling(alone, 5000 + ALONE_MS), HOST, 'the guest gave up at 3-6: the host wins all the same');
	assertEquals(abandoner(alone, HOST), null, 'giving up is no abandon');
	const both = trailing(match(['won', 'conceded', 5000], ['lost', 'conceded', 5000]));
	assertEquals(decide(both, 5000), { winner: HOST, by: 'same' });
	assertEquals(abandoner(both, HOST, 'same'), null);
});

Deno.test('M47 only its winner says a match was given up: « conceded » never rules stronger than « gone » (Producer, 21/12)', () => {
	// A modified phone may say « won conceded » at any score, the other never having given up: it must win nothing a forged
	// « won gone », which the server already takes alone (Raphaël, 19/12), would not win, and it pays no abandon.
	const others: ([Word, How | null] | null)[] = [null, ['void', null], ['void', 'unsure'], ['won', 'gone'], ['won', 'played'],
		['won', 'cut'], ['lost', 'played'], ['lost', 'left'], ['lost', 'cut'], ['lost', 'conceded']];
	const scores: [number, number][] = [[3, 6], [0, 6], [6, 3], [6, 6]];
	for (const other of others) for (const [me, them] of scores) for (const gap of [0, AHEAD_MS, ALONE_MS + 1000]) {
		for (const at of [5000 + ALONE_MS + 2000, 5000 + CLEAR_MS + ALONE_MS + 60_000]) {
			const make = (how: How) => {
				const m = match(['won', how, 5000], other ? [other[0], other[1], 5000 + gap] : null);
				m.one.score = S(9, me, them, 1000);
				m.two!.score = S(9, them, me, 1000);
				return m;
			};
			const what = `${other?.join(' ') ?? 'silent'} at ${me}-${them}, ${gap} ms later, at ${at}`;
			const given = make('conceded'), gone = make('gone');
			const g = decide(given, at), w = decide(gone, at);
			if (g?.winner === HOST) assertEquals(w?.winner, HOST, `${what}: « conceded » won where « gone » did not`);
			assertEquals(disputed(given), disputed(gone), `${what}: the dispute flag`);
			if (g && w && g.winner === w.winner) {
				const left = abandoner(given, g.winner, g.by);
				if (left !== null) assertEquals(left, abandoner(gone, w.winner, w.by), `${what}: an abandon « gone » would not count`);
			}
		}
	}
	const together = trailing(match(['won', 'conceded', 5000], ['void', 'unsure', 5000]));
	const asGone = trailing(match(['won', 'gone', 5000], ['void', 'unsure', 5000]));
	assertEquals(decide(together, 5000 + ALONE_MS), decide(asGone, 5000 + ALONE_MS), 'said with a void: as « gone »');
	assertEquals(ruling(together, 5000 + ALONE_MS), null, 'nobody');
});

Deno.test("ends one phone reports alone hold a word's clock back an hour at most (Codex, 18/12)", () => {
	const m = match(['won', 'gone', 1000], null, S(3, 2, 1, 900), S(20, 9, 4, 1000 + 2 * 3600_000));
	assertEquals(ruling(m, 1000 + PUSH_MS + ALONE_MS - 1), undefined);
	assertEquals(ruling(m, 1000 + PUSH_MS + ALONE_MS), HOST);
});

Deno.test("the abandon is the same whether a pass ruled at the deadline or after the loser's late word (Codex, 18/12)", () => {
	const at = 2000 + CLEAR_MS + 1000;
	const alone = trailing(match(null, ['void', 'unsure', 2000]));
	const want = abandoner(alone, GUEST, decide(alone, at)!.by);
	assertEquals(want, HOST);
	for (const [word, how, left] of [['won', 'played', HOST], ['void', null, HOST], ['lost', 'closed', HOST], ['lost', 'cut', null]] as
		[Word, How | null, string | null][]) {
		const late = trailing(match([word, how, at], ['void', 'unsure', 2000]));
		const d = decide(late, at)!;
		assertEquals(d, { winner: GUEST, by: 'alone first' }, `${word}/${how}`);
		assertEquals(abandoner(late, d.winner, d.by), left, `${word}/${how}: as a pass at the deadline, a cut lifted`);
	}
	const silent = trailing(match(['lost', 'left', 1000 + BOTH_SILENT_MS + 5], null));
	const d = decide(silent, 1000 + BOTH_SILENT_MS + 10)!;
	assertEquals(d, { winner: GUEST, by: 'silence' });
	assertEquals(abandoner(silent, GUEST, d.by), null, 'a word after half an hour of silence tells nothing of who left');
});

Deno.test('a score a phone sends', () => {
	assertEquals(parseScore({ end: 9, me: 7, them: 4 }), { end: 9, me: 7, them: 4 });
	assertEquals(parseScore({ ends: 9, me: 7, them: 4 }, 'ends'), { end: 9, me: 7, them: 4 }, 'with an end word');
	for (const bad of [{ end: 0, me: 1, them: 1 }, { end: 9, me: 17, them: 1 }, { end: 9, me: 1.5, them: 1 }, { end: 9, me: 1 }, { end: '9', me: 1, them: 1 }]) {
		assertEquals(parseScore(bad), null, JSON.stringify(bad));
	}
});
