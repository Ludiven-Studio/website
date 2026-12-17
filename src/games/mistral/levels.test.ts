import { describe, expect, it } from 'vitest';
import { count, greedy, groups, isSettled, parseRows, play, settle, slide, solve, type Rule, type Trace } from './engine';
import { PALETTE, SETS, starsFor } from './levels';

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

	it('classique with a trace ends like a plain settle', () => {
		const b = parseRows(['.c..', 'ac.b', 'abbb']);
		const plain = b.cells.slice();
		play(plain, b.W, b.H, 2, 1);
		const traced = b.cells.slice();
		const ids = new Int16Array(traced.length).map((_, i) => (traced[i] >= 0 ? i : -1));
		const trace: Trace = { frames: [], exits: [], bursts: [] };
		play(traced, b.W, b.H, 2, 1, ids, 'classique', trace);
		expect(Array.from(traced)).toEqual(Array.from(plain));
		expect(trace.frames.length).toBeGreaterThan(0);
	});

	it('roule: a falling cube keeps the wind and rolls off the edge', () => {
		// b leaves to the right; the c above it falls, rolls right and leaves too.
		const b = parseRows(['.c', 'ab']);
		const g = b.cells.slice();
		const s = play(g, b.W, b.H, 2, 1, undefined, 'roule')!;
		expect(s.chain).toBe(1);
		expect(count(g)).toBe(1);
		// The same move in classique: c only falls.
		const h = b.cells.slice();
		expect(play(h, b.W, b.H, 2, 1)!.chain).toBe(0);
		expect(count(h)).toBe(2);
	});

	it('rassemble: 3 touching cubes of one colour burst, then the rest falls', () => {
		const b = parseRows(['a..', 'ba.', 'cab']);
		const g = b.cells.slice();
		// c leaves left, the a above falls next to the other a: a, a, a touch and burst.
		const s = play(g, b.W, b.H, 2, -1, undefined, 'rassemble')!;
		expect(s.chain).toBe(3);
		expect(groups(g, b.W, b.H)).toEqual([]);
	});
});

const RULES: Rule[] = ['classique', 'roule', 'rassemble'];

describe('Mistral levels', () => {
	it('has 20 classique levels teaching first, 8 for each other rule, known colours', () => {
		expect(SETS.classique.length).toBe(20);
		expect(SETS.roule.length).toBe(8);
		expect(SETS.rassemble.length).toBe(8);
		for (const r of RULES) for (const lv of SETS[r]) for (const ch of lv.rows.join('').replace(/\./g, '')) expect(PALETTE[ch], `${lv.title}: ${ch}`).toBeDefined();
		for (const lv of SETS.classique.slice(0, 3)) expect(lv.par).toBeLessThanOrEqual(4);
	});

	it('leaves a real gap to the greedy player after the teaching levels', () => {
		const gaps = SETS.classique.slice(3).map((l) => l.greedy - l.par);
		expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1);
		expect(gaps.slice(-4).every((g) => g >= 3)).toBe(true);
	});

	for (const r of RULES)
		for (const [i, lv] of SETS[r].entries()) {
			it(`${r} ${i + 1} (${lv.title}): settled, proven par, greedy and chain as stored`, () => {
				const b = parseRows(lv.rows);
				expect(isSettled(b.cells, b.W, b.H)).toBe(true);
				if (r === 'rassemble') expect(groups(b.cells, b.W, b.H)).toEqual([]);
				const s = solve(b, 2_000_000, r);
				expect(s, 'solved within the search limit').not.toBeNull();
				expect(s!.par).toBe(lv.par);
				expect(greedy(b, r)).toBe(lv.greedy);
				const g = b.cells.slice();
				let chain = 0;
				for (const [c, d] of s!.path) chain += play(g, b.W, b.H, c, d, undefined, r)!.chain;
				expect(count(g)).toBe(0);
				if (r !== 'classique') expect(chain).toBe(lv.chain);
				// The stored solution, shown step by step on the page, clears the picture in par moves.
				const steps = lv.sol.match(/[a-z][<>]/g) ?? [];
				expect(steps.join('')).toBe(lv.sol);
				expect(steps.length).toBe(lv.par);
				const h = b.cells.slice();
				for (const m of steps) expect(play(h, b.W, b.H, b.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1, undefined, r), `${lv.title}: ${m}`).not.toBeNull();
				expect(count(h)).toBe(0);
			}, 120_000);
		}

	it('gives 3 stars only at par', () => {
		expect(starsFor(5, 5)).toBe(3);
		expect(starsFor(6, 5)).toBe(2);
		expect(starsFor(7, 5)).toBe(2);
		expect(starsFor(8, 5)).toBe(1);
	});
});
