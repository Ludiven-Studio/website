import { describe, expect, it } from 'vitest';
import { count, greedy, groups, isSettled, parseRows, play, type Rule } from './engine';
import { CODEX_PICTURES, PICTURES, SIZE, bigLevels, parKey, raster, type Found } from './big';
import PARS from './big-pars.json';
import { PALETTE } from './levels';

const RULES: Rule[] = ['classique', 'roule', 'rassemble'];

describe('Le Mistral test mode: 32×32 pictures (17-12-2026)', () => {
	it('draws each picture 32 cubes a side in at most 9 palette colours, standing as drawn', () => {
		for (const p of PICTURES) {
			const rows = raster(p);
			expect(rows).toHaveLength(SIZE);
			expect(rows.every((r) => r.length === SIZE && [...r].every((c) => c === '.' || PALETTE[c])), p.key).toBe(true);
			const b = parseRows(rows);
			expect(b.chars.length, p.key).toBeLessThanOrEqual(9);
			expect(isSettled(b.cells, b.W, b.H), p.key).toBe(true);
			// Classique needs the whole board, rassemblé no clump that the first move would burst at once.
			if (p.rules.includes('classique')) expect(count(b.cells), p.key).toBe(SIZE * SIZE);
			if (p.rules.includes('rassemble')) expect(groups(b.cells, b.W, b.H), p.key).toEqual([]);
		}
	});

	it('replays each stored solution: it clears the board in par moves, never under the floor nor over the greedy player', () => {
		for (const p of PICTURES)
			for (const rule of p.rules) {
				const f = (PARS as Record<string, Found>)[parKey(p, rule)];
				expect(f, parKey(p, rule)).toBeDefined();
				const b = parseRows(raster(p));
				const g = b.cells.slice();
				const moves = f.sol.match(/[a-z][<>]/g) ?? [];
				for (const m of moves) expect(play(g, b.W, b.H, b.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1, undefined, rule), `${parKey(p, rule)} ${m}`).not.toBeNull();
				expect(count(g)).toBe(0);
				expect(moves).toHaveLength(f.par);
				expect(f.par).toBeGreaterThanOrEqual(f.bound);
				expect(greedy(b, rule)).toBe(f.greedy);
				expect(f.par).toBeLessThanOrEqual(f.greedy);
				// An open picture earns its place: not a 1-move collapse, and thinking beats the greedy player.
				if (rule !== 'classique') expect(f.par > 4 && f.greedy > f.par, parKey(p, rule)).toBe(true);
			}
	});

	it('lists each rule\'s pictures, easiest first (gap to the greedy player, then par)', () => {
		for (const rule of RULES) {
			const lv = bigLevels(rule);
			expect(lv.length).toBe(PICTURES.filter((p) => p.rules.includes(rule)).length + (rule === 'classique' ? CODEX_PICTURES.length : 0));
			expect(lv.every((l) => l.par > 0 && l.sol)).toBe(true);
			const keys = lv.map((l) => [l.greedy - l.par, l.par]);
			expect(keys).toEqual([...keys].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
		}
		expect(bigLevels('classique').length).toBeGreaterThanOrEqual(10);
	});

	it('replays each Codex picture\'s solution: a full 32×32 picture in palette colours, cleared in par moves', () => {
		for (const lv of CODEX_PICTURES) {
			expect(lv.rows.length).toBe(SIZE);
			expect(lv.rows.every((r) => r.length === SIZE && [...r].every((ch) => ch in PALETTE))).toBe(true);
			const b = parseRows(lv.rows);
			expect(isSettled(b.cells, b.W, b.H)).toBe(true);
			const g = b.cells.slice();
			const moves = lv.sol.match(/[a-z][<>]/g) ?? [];
			for (const m of moves) expect(play(g, b.W, b.H, b.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1)).not.toBeNull();
			expect(count(g)).toBe(0);
			expect(moves.length).toBe(lv.par);
			expect(greedy(b)).toBe(lv.greedy);
			// Thinking beats the greedy player by 3 moves at least; a very short first picture may be gentler.
			expect(lv.greedy - lv.par, lv.title).toBeGreaterThanOrEqual(lv.par <= 10 ? 2 : 3);
		}
	});
});
