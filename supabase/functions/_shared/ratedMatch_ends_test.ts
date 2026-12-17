// Every way a rated tête-à-tête can end, as Pétanque Game's phones say it, and what the server must rule (the matrix of
// PetanqueGame's docs/classement-fins.md, lines M01 to M25). Side one is the host, side two the guest. A line whose
// phones are wrong today is tested with the words the phone will send once fixed: the server must rule right with them.
import { assertEquals } from 'jsr:@std/assert@1';
import { abandoner, AHEAD_MS, againLines, ALONE_MS, type How, type Match, ruling, type Tally, type Word } from './ratedMatch.ts';

const T = (rating: number): Tally => ({ rating, games: 20, wins: 0, losses: 0, best: rating });
const HOST = 'hosthost', GUEST = 'guestgst';

/** A match both phones started, each word said at `at` (ms) or never (null). */
function ended(host: [Word, How | null] | null, guest: [Word, How | null] | null, hostAt = 1000, guestAt = 1000): Match {
	return {
		startedAt: 0,
		other: GUEST,
		one: { player: HOST, tally: T(1000), theirs: 1000, word: host?.[0] ?? null, wordAt: host ? hostAt : null, how: host?.[1] ?? null },
		two: { player: GUEST, tally: T(1000), theirs: 1000, word: guest?.[0] ?? null, wordAt: guest ? guestAt : null, how: guest?.[1] ?? null },
	};
}

/** The ruling once every word is in and the lone-word wait is over, and who abandoned. */
function settle(m: Match): [string | null | undefined, string | null] {
	const last = Math.max(m.one.wordAt ?? 0, m.two?.wordAt ?? 0);
	const winner = ruling(m, last + ALONE_MS);
	return [winner, winner === undefined ? null : abandoner(m, winner ?? null)];
}

Deno.test('M01 played to the end: the result both boards played', () => {
	assertEquals(settle(ended(['won', 'played'], ['lost', 'played'])), [HOST, null]);
});

Deno.test('M02 the guest taps « Quitter »: the host wins, the guest abandoned', () => {
	assertEquals(settle(ended(['won', 'gone'], ['lost', 'left'])), [HOST, GUEST]);
});

Deno.test('M04 the host taps « Quitter » mid-match: the guest wins, the host abandoned', () => {
	assertEquals(settle(ended(['lost', 'left'], ['won', 'gone'])), [GUEST, HOST]);
});

Deno.test('M05 the host taps « Quitter » near the end, the guest unsure the match was over: the guest wins', () => {
	// The guest's board could not tell whether the host's had ended the match (LinkRules.GuestStop): it says void. The
	// host's own word says it left, so it lost.
	assertEquals(settle(ended(['lost', 'left'], ['void', null])), [GUEST, HOST]);
});

Deno.test('M06 both tap « Quitter »: nobody', () => {
	assertEquals(settle(ended(['lost', 'left'], ['lost', 'left'])), [null, null]);
});

Deno.test('M07 the guest closes the app and never comes back: the host wins, the guest abandoned', () => {
	assertEquals(settle(ended(['won', 'gone'], null)), [HOST, GUEST]);
});

Deno.test('M08 the guest closes the app and comes back: the host wins, the guest abandoned', () => {
	assertEquals(settle(ended(['won', 'gone'], ['lost', 'closed'], 1000, 4000)), [HOST, GUEST]);
});

Deno.test('M09 the host closes the app: the guest wins, the host abandoned', () => {
	assertEquals(settle(ended(['lost', 'closed'], ['won', 'gone'], 4000, 1000)), [GUEST, HOST]);
});

Deno.test('M09b the host closes the app near the end, the guest unsure, the host comes back: the guest wins', () => {
	assertEquals(settle(ended(['lost', 'closed'], ['void', null], 4000, 1000)), [GUEST, HOST]);
});

Deno.test('M10 the guest closes the app during the wait, the host known gone: the guest wins, nobody abandoned', () => {
	assertEquals(settle(ended(['lost', 'cut'], ['won', 'gone'])), [GUEST, null]);
});

Deno.test('M11 the guest away (phone asleep) past the wait: the host wins, the guest abandoned', () => {
	// Words of a fixed phone: the one away past the wait says it closed the match (today it says void or won).
	assertEquals(settle(ended(['won', 'gone'], ['lost', 'closed'])), [HOST, GUEST]);
});

Deno.test('M12 the host away (phone asleep) past the wait: the guest wins, the host abandoned', () => {
	assertEquals(settle(ended(['lost', 'closed'], ['won', 'gone'])), [GUEST, HOST]);
});

Deno.test('M14 the guest cut and still offline at the verdict: the host wins, no abandon', () => {
	assertEquals(settle(ended(['won', 'gone'], ['lost', 'cut'], 1000, 9000)), [HOST, null]);
});

Deno.test('M15 the host cut and still offline at the verdict: the guest wins, no abandon', () => {
	assertEquals(settle(ended(['lost', 'cut'], ['won', 'gone'], 9000, 1000)), [GUEST, null]);
});

Deno.test('M16 the guest cut, its internet back, the wire not, the host saw it gone: the host wins', () => {
	// Words of a fixed phone: the guest cut during this drop says so even with its internet back (today: won or void).
	assertEquals(settle(ended(['won', 'gone'], ['lost', 'cut'])), [HOST, null]);
});

Deno.test('M16b the same, the host seeing the guest still in the game: the host wins', () => {
	assertEquals(settle(ended(['void', null], ['lost', 'cut'])), [HOST, null]);
});

Deno.test('M17 the host cut, its internet back, the wire not: the guest wins', () => {
	assertEquals(settle(ended(['lost', 'cut'], ['won', 'gone'])), [GUEST, null]);
	assertEquals(settle(ended(['lost', 'cut'], ['void', null])), [GUEST, null], 'the guest seeing the host still in the game');
});

Deno.test('M18 the guest put out of the game by a relay fault, both online: nobody', () => {
	// Words of a fixed phone: a guest put out of the game cannot tell the host left, so it says void (today: won).
	assertEquals(settle(ended(['won', 'gone'], ['void', null])), [null, null]);
});

Deno.test('M19 the relay down for both, both still beating: nobody', () => {
	assertEquals(settle(ended(['void', null], ['void', null])), [null, null]);
});

Deno.test('M20 both cut past the wait: nobody', () => {
	assertEquals(settle(ended(['lost', 'cut'], ['lost', 'cut'])), [null, null]);
});

Deno.test('M21 the guest cut on the last throw, the host wrote the end: the end played', () => {
	assertEquals(settle(ended(['won', 'played'], ['lost', 'played'])), [HOST, null]);
});

Deno.test('M22 the guest cut on the last throw, the end not written: the host played it to its end, the host wins', () => {
	assertEquals(settle(ended(['won', 'played'], ['void', null])), [HOST, null]);
	assertEquals(settle(ended(['lost', 'played'], ['void', null])), [GUEST, null], 'the host lost it');
});

Deno.test('M23 the host cut on its own last throw, its board over, the guest unsure: the host board\'s result', () => {
	assertEquals(settle(ended(['won', 'played'], ['void', null], 9000, 1000)), [HOST, null]);
});

Deno.test('M24 a word sent late (the phone offline at the end): the same ruling', () => {
	const m = ended(['won', 'played'], ['lost', 'played'], 1000, 1000 + ALONE_MS - 1);
	assertEquals(ruling(m, 1000 + ALONE_MS - 1), HOST, 'ruled as soon as both are in');
	assertEquals(ruling(ended(['won', 'played'], null), 1000 + ALONE_MS), HOST, 'the late word not in after ten minutes');
});

Deno.test('M25 a start word never sent (the studio server down at the start): nobody, as an older version (B1)', () => {
	const m = ended(['won', 'played'], null);
	m.two = null;
	assertEquals(settle(m), [null, null]);
});

// Words of the phones of 1.0.32, before their fixes: the side that dropped often says won (or void) once back. Only the
// time between the two words can tell the side that stayed (AHEAD_MS).

Deno.test('M11 today: the guest away two minutes says won once back: the host, who said it first, wins', () => {
	assertEquals(settle(ended(['won', 'gone'], ['won', 'gone'], 1000, 1000 + 120_000)), [HOST, null]);
});

Deno.test('M12 today: the host away two minutes says void once back: the guest wins', () => {
	assertEquals(settle(ended(['void', null], ['won', 'gone'], 1000 + 120_000, 1000)), [GUEST, null]);
});

Deno.test('M16 today: the guest cut a few seconds says won too: nobody, as near words cannot tell who stayed', () => {
	assertEquals(settle(ended(['won', 'gone'], ['won', 'gone'], 1000, 4000)), [null, null]);
	assertEquals(settle(ended(['won', 'gone'], ['won', 'gone'], 1000 + 20_000, 1000)), [null, null], 'the dropped one first');
	assertEquals(settle(ended(['won', 'gone'], ['won', 'gone'], 1000, 1000 + AHEAD_MS - 1)), [null, null], 'just short');
});

Deno.test('M19 today: a relay down, one phone void, the slower one taking its leave as a win: nobody', () => {
	assertEquals(settle(ended(['void', null], ['won', 'gone'], 1000, 3000)), [null, null]);
});

Deno.test('a win late after a void never stands by time: the late phone is the one that dropped', () => {
	assertEquals(settle(ended(['void', null], ['won', 'gone'], 1000, 1000 + 120_000)), [null, null]);
});

Deno.test('a result played out is never overruled by time', () => {
	assertEquals(settle(ended(['won', 'gone'], ['won', 'played'], 1000, 1000 + 120_000)), [null, null]);
	assertEquals(settle(ended(['won', 'gone'], ['lost', 'played'], 1000, 1000 + 120_000)), [HOST, null]);
});

Deno.test('M28 each line written again after the ruling: the rating kept, else the phone\'s at the start, seeded', () => {
	const m = ended(['won', 'gone'], ['won', 'gone']);
	m.two!.tally = T(600);
	assertEquals(againLines(m, new Set([HOST])), [{ player: HOST, rating: null }, { player: GUEST, rating: 700 }]);
	m.two = null;
	assertEquals(againLines(m, new Set()), [{ player: HOST, rating: 1000 }], 'a match only one phone started');
});
