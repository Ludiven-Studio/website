import { describe, expect, it } from 'vitest';
import { count, greedyTour, parseRows, roll, solveTour } from './engine';
import { SETS } from './levels';

describe('tour complet', () => {
	it('rolls left: the colour falls out of the left side, the rest packs left, the left side becomes the floor', () => {
		// a b
		// b a   choose a, roll left: the top a leaves, the bottom a is blocked by b and stays.
		const b = parseRows(['ab', 'ba']);
		const r = roll(b.cells, 2, 2, 0, -1)!;
		expect(r.step.gone).toBe(1);
		expect([r.W, r.H]).toEqual([2, 2]);
		// Before the turn: row 0 = [b, .], row 1 = [b, a]. The left column (b, b) becomes the bottom row.
		expect(Array.from(r.g)).toEqual([-1, 0, 1, 1]);
	});

	it('swaps width and height', () => {
		const b = parseRows(['abc', 'abc']);
		const r = roll(b.cells, 3, 2, 2, 1)!;
		expect([r.W, r.H]).toEqual([2, 3]);
		expect(roll(b.cells, 3, 2, 1, 1)).toBeNull();
	});

	it('ids follow their cubes through the slide, the pack and the turn', () => {
		const b = parseRows(['.ab', 'bab']);
		const ids = new Int16Array(b.cells.length).map((_, i) => (b.cells[i] >= 0 ? i : -1));
		const r = roll(b.cells, 3, 2, 1, 1, ids)!;
		expect(r.step.gone).toBe(2);
		for (let i = 0; i < r.g.length; i++) expect(r.g[i] < 0).toBe(r.ids![i] < 0);
		for (let i = 0; i < r.g.length; i++) if (r.ids![i] >= 0) expect(r.g[i]).toBe(b.cells[r.ids![i]]);
	});

	it('solves the first classique levels, never below one roll per colour, never above the greedy player', () => {
		for (const lv of SETS.classique.slice(0, 10)) {
			const b = parseRows(lv.rows);
			const s = solveTour(b)!;
			expect(s.par).toBeGreaterThanOrEqual(b.chars.length);
			expect(s.par).toBeLessThanOrEqual(greedyTour(b));
			let g = b.cells;
			let W = b.W;
			let H = b.H;
			for (const [c, d] of s.path) ({ g, W, H } = roll(g, W, H, c, d)!);
			expect(count(g)).toBe(0);
		}
	});
});
