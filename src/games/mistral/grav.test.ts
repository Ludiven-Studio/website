import { describe, expect, it } from 'vitest';
import BILLES_GRAND from './billes-grand.json';
import BILLES from './billes.json';
import { count, drain, drop, filterMove, gravMove, parseRows, settleRoll, solveFilt, solveGrav, squareBoard, startOf, turnGrid, type Grav } from './engine';
import FILT_GRAND from './filt-grand.json';
import FILT from './filt.json';
import GRAV_GRAND from './grav-grand.json';
import GRAV from './grav.json';

type Move = (s: Grav, c: number | null, d: -1 | 1 | 0) => Grav | null;
const replay = (rows: string[], sol: string, move: Move = (s, c, d) => gravMove(s, c, d)): Grav => {
	const b = squareBoard(parseRows(rows));
	let s: Grav = { g: b.cells, W: b.W, H: b.H, loose: 0, gone: 0 };
	for (const m of sol) s = move(s, m === '<' || m === '>' ? null : b.chars.indexOf(m), m === '<' ? -1 : m === '>' ? 1 : 0)!;
	return s;
};

describe('gravité', () => {
	it('drops the loose colour: out of the open bottom when nothing glued is under it, else onto what holds it', () => {
		// a .      the top a rests on the glued b; the bottom a falls out.
		// b .
		// a .
		const b = parseRows(['a.', 'b.', 'a.']);
		const g = b.cells.slice();
		const st = drop(g, 2, 3, 1 << 0)!;
		expect(st.gone).toBe(1);
		expect(Array.from(g)).toEqual([0, -1, 1, -1, -1, -1]);
		// The loose b rests on the glued a: nothing moves, no step.
		expect(drop(parseRows(['b', 'a']).cells.slice(), 1, 2, 1 << 0)).toBeNull();
	});

	it('turns the board a quarter turn without moving anything in it', () => {
		const g = parseRows(['ab', 'cd']).cells;
		expect(Array.from(turnGrid(g, 2, 2, -1))).toEqual([1, 3, 0, 2]);
		expect(Array.from(turnGrid(g, 2, 2, 1))).toEqual([2, 0, 3, 1]);
	});

	it('glues the colour loose before when another is tapped, and a turn drains only the loose one', () => {
		const b = parseRows(['ab', 'ab']);
		let s: Grav = { g: b.cells, W: 2, H: 2, loose: 0, gone: 0 };
		s = gravMove(s, 1, 0)!;
		expect(s.gone).toBe(2);
		expect(gravMove(s, 1, 0)).toBeNull();
		s = gravMove(s, null, 1)!;
		expect(count(s.g)).toBe(2);
	});

	it('ships pars of the 20 levels, proven for the first ones, each solution clearing its square board', () => {
		expect(GRAV).toHaveLength(20);
		for (const lv of GRAV) {
			expect(count(replay(lv.rows, lv.sol).g)).toBe(0);
			expect(lv.sol).toHaveLength(lv.par);
			expect(lv.par).toBeLessThanOrEqual(lv.greedy);
		}
		for (const lv of GRAV.slice(0, 8)) expect(solveGrav(parseRows(lv.rows))!.par).toBe(lv.par);
	});

	it('ships the 32×32 pictures with a solution each, never below one tap per colour', () => {
		expect(GRAV_GRAND).toHaveLength(24);
		for (const p of GRAV_GRAND) {
			expect(count(replay(p.rows, p.sol).g)).toBe(0);
			expect(p.sol).toHaveLength(p.par);
			expect(p.par).toBeGreaterThanOrEqual(p.bound);
		}
	});
});

describe('filtre', () => {
	it('lets through the chosen colour where it lies on the grille, and the rest falls onto it', () => {
		// a b      choose a: the bottom a of column 0 passes, then the a above it lands on the grille and passes too;
		// a a      column 1's a is held up by b.
		// a b
		const b = parseRows(['ab', 'aa', 'ab']);
		const g = b.cells.slice();
		expect(drain(g, 2, 3, 0).gone).toBe(3);
		expect(Array.from(g)).toEqual([-1, 1, -1, 0, -1, 1]);
	});

	it('makes the whole heap fall to the new bottom on a turn', () => {
		const b = parseRows(['a.', 'ab']);
		const s = filterMove({ g: b.cells, W: 2, H: 2, loose: 0, gone: 0 }, null, 1)!;
		// Turned right: rows [a a] over [b .]; the right a falls into the hole.
		expect(Array.from(s.g)).toEqual([0, -1, 1, 0]);
	});

	it('ships pars of the 20 levels, proven for the first ones, and a solution for each picture', () => {
		expect(FILT).toHaveLength(20);
		for (const lv of FILT) {
			expect(count(replay(lv.rows, lv.sol, filterMove).g)).toBe(0);
			expect(lv.sol).toHaveLength(lv.par);
			expect(lv.par).toBeLessThanOrEqual(lv.greedy);
		}
		for (const lv of FILT.slice(0, 8)) expect(solveFilt(parseRows(lv.rows))!.par).toBe(lv.par);
		expect(FILT_GRAND).toHaveLength(24);
		for (const p of FILT_GRAND) expect(count(replay(p.rows, p.sol, filterMove).g)).toBe(0);
	});
});

describe('billes', () => {
	it('rolls a marble off a cube edge, left first, and keeps it on the grille', () => {
		// . b .     the marble b sits on the cube a: it rolls down to the left; the c marble on the floor stays.
		// . a c
		const b = parseRows(['.b.', '.ac']);
		const g = b.cells.slice();
		expect(settleRoll(g, 3, 2, 1 << 0)).toBe(true);
		expect(Array.from(g)).toEqual([-1, -1, -1, 0, 1, 2]);
	});

	it('rolls right when the left is closed, and a cube does not roll', () => {
		const b = parseRows(['.b.', 'ca.']);
		const g = b.cells.slice();
		settleRoll(g, 3, 2, 1 << 0);
		expect(Array.from(g)).toEqual([-1, -1, -1, 1, 2, 0]);
		const h = b.cells.slice();
		expect(settleRoll(h, 3, 2, 0)).toBe(false);
	});

	it('ships pars with one marble colour, proven for the first ones, and a solution for each picture', () => {
		const play = (lv: { rows: string[]; sol: string; marb: string }) => {
			const b = squareBoard(parseRows(lv.rows));
			let s = startOf(b, 1 << b.chars.indexOf(lv.marb));
			for (const m of lv.sol) s = filterMove(s, m === '<' || m === '>' ? null : b.chars.indexOf(m), m === '<' ? -1 : m === '>' ? 1 : 0)!;
			return { b, s };
		};
		expect(BILLES).toHaveLength(20);
		for (const lv of BILLES) {
			expect(count(play(lv).s.g)).toBe(0);
			expect(lv.sol).toHaveLength(lv.par);
			expect(lv.par).toBeLessThanOrEqual(lv.greedy);
		}
		for (const lv of BILLES.slice(0, 8)) {
			const b = squareBoard(parseRows(lv.rows));
			expect(solveFilt(b, 3_000_000, 1 << b.chars.indexOf(lv.marb))!.par).toBe(lv.par);
		}
		expect(BILLES_GRAND).toHaveLength(24);
		for (const p of BILLES_GRAND) expect(count(play(p).s.g)).toBe(0);
	});
});
