import { describe, expect, it } from 'vitest';
import { count, greedy, isSettled, parseRows, play, type Rule } from './engine';
import { PICTURES, SIZES, bigLevels, parKey, raster, type Found } from './big';
import PARS from './big-pars.json';
import { PALETTE } from './levels';

const RULES: Rule[] = ['classique', 'roule', 'rassemble'];

describe('Le Mistral test mode: big pictures (17-12-2026)', () => {
	it('draws each picture at 24, 32 and 48 cubes, every cell a palette colour, standing as drawn', () => {
		for (const p of PICTURES)
			for (const n of SIZES) {
				const rows = raster(p, n);
				expect(rows).toHaveLength(n);
				expect(rows.every((r) => r.length === n && [...r].every((c) => PALETTE[c]))).toBe(true);
				const b = parseRows(rows);
				expect(count(b.cells)).toBe(n * n);
				expect(isSettled(b.cells, b.W, b.H)).toBe(true);
			}
	});

	it('replays each stored solution: it clears the board in par moves, never under the floor', () => {
		for (const p of PICTURES)
			for (const n of SIZES)
				for (const rule of RULES) {
					const f = (PARS as Record<string, Found>)[parKey(p, n, rule)];
					expect(f, parKey(p, n, rule)).toBeDefined();
					const b = parseRows(raster(p, n));
					const g = b.cells.slice();
					const moves = f.sol.match(/[a-z][<>]/g) ?? [];
					for (const m of moves) expect(play(g, b.W, b.H, b.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1, undefined, rule), `${parKey(p, n, rule)} ${m}`).not.toBeNull();
					expect(count(g)).toBe(0);
					expect(moves).toHaveLength(f.par);
					expect(f.par).toBeGreaterThanOrEqual(f.bound);
					expect(greedy(b, rule)).toBe(f.greedy);
				}
	});

	it('lists the nine levels of a rule, smallest pictures first', () => {
		const lv = bigLevels('classique');
		expect(lv.map((l) => l.title)).toEqual(SIZES.flatMap((n) => PICTURES.map((p) => `${p.title} · ${n}×${n}`)));
		expect(lv.every((l) => l.par > 0 && l.sol)).toBe(true);
	});
});
