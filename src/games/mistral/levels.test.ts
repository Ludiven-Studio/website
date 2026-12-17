import { describe, expect, it } from 'vitest';
import { isSettled, parseRows, play, slide, settle, solve, count } from './engine';
import { LEVELS, PALETTE, starsFor } from './levels';

describe('Mistral engine', () => {
	it('slides a colour until blocked and lets the open ones leave', () => {
		const b = parseRows(['ab.a', '.aab']);
		const g = b.cells.slice();
		const ids = new Int16Array(g.length).map((_, i) => i);
		const s = slide(g, b.W, b.H, 0, -1, ids)!;
		// The a with an open path leave; the a right of b slides against it.
		expect(s.gone).toBe(3);
		expect(Array.from(g)).toEqual([-1, 1, 0, -1, -1, -1, -1, 1]);
		expect(s.exits.map((e) => e.from).sort()).toEqual([0, 5, 6]);
		expect(ids[2]).toBe(3);
	});

	it('returns null when nothing moves', () => {
		const b = parseRows(['ab']);
		expect(slide(b.cells.slice(), b.W, b.H, 0, 1)).toBeNull();
		expect(play(b.cells.slice(), b.W, b.H, 1, -1)).toBeNull();
	});

	it('drops cubes that lost their support', () => {
		const b = parseRows(['a.', 'ba']);
		const g = b.cells.slice();
		play(g, b.W, b.H, 1, -1);
		expect(Array.from(g)).toEqual([-1, -1, 0, 0]);
		expect(settle(g, b.W, b.H)).toBe(false);
	});
});

describe('Mistral levels', () => {
	it('has 20 levels with known colours, teaching first', () => {
		expect(LEVELS.length).toBe(20);
		for (const lv of LEVELS) for (const ch of lv.rows.join('').replace(/\./g, '')) expect(PALETTE[ch], `${lv.title}: ${ch}`).toBeDefined();
		for (const lv of LEVELS.slice(0, 4)) expect(lv.par).toBeLessThanOrEqual(4);
		expect(LEVELS.filter((l) => l.par >= 10).length).toBeGreaterThanOrEqual(4);
	});

	for (const [i, lv] of LEVELS.entries()) {
		it(`level ${i + 1} (${lv.title}) is settled and its par is the proven minimum`, () => {
			const b = parseRows(lv.rows);
			expect(isSettled(b.cells, b.W, b.H)).toBe(true);
			const s = solve(b);
			expect(s, 'solved within the search limit').not.toBeNull();
			expect(s!.par).toBe(lv.par);
			const g = b.cells.slice();
			for (const [c, d] of s!.path) expect(play(g, b.W, b.H, c, d)).not.toBeNull();
			expect(count(g)).toBe(0);
		}, 60_000);
	}

	it('gives 3 stars only at par', () => {
		expect(starsFor(5, 5)).toBe(3);
		expect(starsFor(6, 5)).toBe(2);
		expect(starsFor(7, 5)).toBe(2);
		expect(starsFor(8, 5)).toBe(1);
	});
});
