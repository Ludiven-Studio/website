import { describe, expect, it } from 'vitest';
import { BONNE, COUPS, MAX_SCORE, ballNeeded, scoreCoup, type Distance } from './rules';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9];

describe('quilles de huit, seniors', () => {
	it('plays nine coups: 1 m once, 5 m twice, 10 m three times, 15 m twice, 20 m once', () => {
		expect(COUPS).toEqual([1, 5, 5, 10, 10, 10, 15, 15, 20]);
	});

	it('gives 80 at most over a game', () => {
		const best = COUPS.map((d) => scoreCoup({ d, byQuille: d === 1 ? [] : ALL, byBoule: d === 1 ? ALL : [] }).points);
		expect(best).toEqual([8, 9, 9, 9, 9, 9, 9, 9, 9]);
		expect(best.reduce((a, b) => a + b)).toBe(MAX_SCORE);
	});

	it('counts every skittle at 1 m, without the bonne', () => {
		expect(scoreCoup({ d: 1, byQuille: [], byBoule: [3, 4, 5] })).toMatchObject({ points: 3, valid: true });
	});

	it('wants the bonne at 5 m, whichever throw fells it, and adds the played skittle', () => {
		expect(scoreCoup({ d: 5, byQuille: [3, 4, 5, 9], byBoule: [6] }).points).toBe(0);
		expect(scoreCoup({ d: 5, byQuille: [3, 4], byBoule: [BONNE] }).points).toBe(4);
		expect(scoreCoup({ d: 5, byQuille: [BONNE], byBoule: [] }).points).toBe(2);
	});

	it.each([[10, 2], [15, 1], [20, 1]] as [Distance, number][])('at %i m, %i felled by the played skittle do instead of the bonne', (d, need) => {
		const some = [3, 4].slice(0, need);
		expect(scoreCoup({ d, byQuille: some, byBoule: [5] })).toEqual({ points: need + 2, valid: true, dispensed: true });
		expect(scoreCoup({ d, byQuille: some.slice(1), byBoule: [5, 6, 7] }).points).toBe(0);
	});

	it('does not count a played skittle that left the field', () => {
		expect(scoreCoup({ d: 5, byQuille: [], byBoule: [BONNE, 9], quilleCancelled: true }).points).toBe(2);
	});

	it('does not throw the ball once all eight are down', () => {
		expect(ballNeeded(10, ALL)).toBe(false);
		expect(ballNeeded(10, ALL.slice(1))).toBe(true);
		expect(ballNeeded(1, [])).toBe(true);
	});
});
