import { describe, expect, it } from 'vitest';
import { count, greedyTour, parseRows, roll, solveTour, squareBoard } from './engine';
import TOUR_GRAND from './tour-grand.json';
import TOUR from './tour.json';
import { SETS } from './levels';

describe('tour complet', () => {
	it('rolls left: the colour falls out of the left side, the rest packs left, the left side becomes the floor', () => {
		// a b
		// b a   choose a, roll left: the top a leaves, the bottom a is blocked by b and stays.
		const b = parseRows(['ab', 'ba']);
		const r = roll(b.cells, 2, 2, 0, -1);
		expect(r.step.gone).toBe(1);
		expect([r.W, r.H]).toEqual([2, 2]);
		// Before the turn: row 0 = [b, .], row 1 = [b, a]. The left column (b, b) becomes the bottom row.
		expect(Array.from(r.g)).toEqual([-1, 0, 1, 1]);
	});

	it('swaps width and height', () => {
		const b = parseRows(['abc', 'abc']);
		const r = roll(b.cells, 3, 2, 2, 1);
		expect([r.W, r.H]).toEqual([2, 3]);
	});

	it('rolls even when the colour is stuck: nothing falls, the board still turns', () => {
		// a b   choose a, roll right: each a is stuck behind its b. The rows pack right, the right side is the floor.
		// a b
		const b = parseRows(['ab', 'ab']);
		const r = roll(b.cells, 2, 2, 0, 1);
		expect(r.step.gone).toBe(0);
		expect(Array.from(r.g)).toEqual([0, 0, 1, 1]);
	});

	it('pads a board to a square frame without moving its picture off the floor', () => {
		const b = squareBoard(parseRows(['ab.', 'abc']));
		expect([b.W, b.H]).toEqual([3, 3]);
		expect(Array.from(b.cells)).toEqual([-1, -1, -1, 0, 1, -1, 0, 1, 2]);
		const tall = squareBoard(parseRows(['a', 'b', 'a']));
		expect(Array.from(tall.cells)).toEqual([-1, 0, -1, -1, 1, -1, -1, 0, -1]);
	});

	it('ids follow their cubes through the slide, the pack and the turn', () => {
		const b = parseRows(['.ab', 'bab']);
		const ids = new Int16Array(b.cells.length).map((_, i) => (b.cells[i] >= 0 ? i : -1));
		const r = roll(b.cells, 3, 2, 1, 1, ids);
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
			for (const [c, d] of s.path) ({ g, W, H } = roll(g, W, H, c, d));
			expect(count(g)).toBe(0);
		}
	});

	it('ships pars that the square frame keeps, each solution clearing its padded board in par rolls', () => {
		expect(TOUR).toHaveLength(20);
		for (const lv of TOUR) {
			const bare = parseRows(lv.rows);
			const b = squareBoard(bare);
			let g = b.cells;
			const moves = lv.sol.match(/[a-z][<>]/g) ?? [];
			for (const m of moves) g = roll(g, b.W, b.H, b.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1).g;
			expect(count(g)).toBe(0);
			expect(moves).toHaveLength(lv.par);
			expect(lv.par).toBeLessThanOrEqual(lv.greedy);
		}
		for (const lv of TOUR.slice(0, 8)) expect(solveTour(squareBoard(parseRows(lv.rows)))!.par).toBe(lv.par);
	});

	it('ships the 32×32 pictures with a solution found for each, never below one roll per colour', () => {
		expect(TOUR_GRAND).toHaveLength(24);
		for (const p of TOUR_GRAND) {
			const b = squareBoard(parseRows(p.rows));
			expect([b.W, b.H]).toEqual([32, 32]);
			let g = b.cells;
			const moves = p.sol.match(/[a-z][<>]/g) ?? [];
			for (const m of moves) g = roll(g, 32, 32, b.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1).g;
			expect(count(g)).toBe(0);
			expect(moves).toHaveLength(p.par);
			expect(p.par).toBeGreaterThanOrEqual(p.bound);
			expect(p.par).toBeLessThanOrEqual(p.greedy);
		}
	});
});
