import { describe, expect, it } from 'vitest';
import { count, greedy, isSettled, parseRows, play } from './engine';
import { dailyNumber, FIRST_DAY, orderOf, pickDaily, type DailyBoard } from './daily';
import DEFIS from './defis.json';
import NIVEAUX from './niveaux.json';

const replays = (b: DailyBoard): boolean => {
	const p = parseRows(b.rows);
	const g = p.cells.slice();
	const moves = b.sol.match(/[a-z][<>]/g) ?? [];
	for (const m of moves) if (!play(g, p.W, p.H, p.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1)) return false;
	return count(g) === 0 && moves.length === b.par;
};

describe('the 100 levels', () => {
	it('are 100 settled boards, par never going down, each solution clearing its board in par moves', () => {
		expect(NIVEAUX).toHaveLength(100);
		for (let i = 0; i < NIVEAUX.length; i++) {
			const lv = NIVEAUX[i];
			const b = parseRows(lv.rows);
			expect(isSettled(b.cells, b.W, b.H)).toBe(true);
			expect(replays(lv)).toBe(true);
			expect(lv.par).toBeLessThanOrEqual(lv.greedy);
			if (i) expect(lv.par).toBeGreaterThanOrEqual(NIVEAUX[i - 1].par);
		}
		expect(new Set(NIVEAUX.map((l) => l.title)).size).toBe(100);
	});
});

describe('the daily', () => {
	it('has a year of boards per tier, each solution clearing its board in par moves', () => {
		expect(DEFIS.map((t) => t.length)).toEqual([106, 158, 106]);
		for (const tier of DEFIS) for (const b of tier.slice(0, 20)) expect(replays(b)).toBe(true);
		const b = DEFIS[2][0];
		expect(greedy(parseRows(b.rows)) - b.par).toBeGreaterThanOrEqual(4);
	});

	it('walks each pool without repeat, the same order for everyone', () => {
		for (let t = 0; t < 3; t++) {
			const o = orderOf(DEFIS[t].length, t);
			expect(new Set(o).size).toBe(DEFIS[t].length);
			expect(orderOf(DEFIS[t].length, t)).toEqual(o);
			const seen = new Set(Array.from({ length: DEFIS[t].length }, (_, n) => pickDaily(DEFIS, t, n)));
			expect(seen.size).toBe(DEFIS[t].length);
		}
	});

	it('numbers the first day 1', () => {
		expect(dailyNumber(new Date(`${FIRST_DAY}T12:00:00Z`))).toBe(1);
		expect(dailyNumber(new Date(Date.parse(`${FIRST_DAY}T12:00:00Z`) + 86_400_000))).toBe(2);
	});
});
