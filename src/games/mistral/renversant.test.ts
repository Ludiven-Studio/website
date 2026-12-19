import { describe, expect, it } from 'vitest';
import { count, parseRows, play, type Dir } from './engine';
import { mirror, type Picture } from './picture';
import { dailyPicture, dailyPools, EXPERT_PICTURES, freePicture, PICTURES, renversantLevels } from './renversant';

/** Plays a picture's solution; the moves played, or -1 when a step does not move. */
function replay(p: Picture): { moves: number; left: number } {
	const b = parseRows(p.rows);
	const g = b.cells.slice();
	let moves = 0;
	for (const m of p.sol.match(/[a-z][<>]/g) ?? []) {
		const c = b.chars.indexOf(m[0]);
		const d: Dir = m[1] === '<' ? -1 : 1;
		if (c < 0 || !play(g, b.W, b.H, c, d, undefined, 'classique')) return { moves: -1, left: count(g) };
		moves++;
	}
	return { moves, left: count(g) };
}

describe('Renversant pictures', () => {
	it('has 100 pictures and 100 more for the Expert pack, 32 by 32, each title once', () => {
		expect(PICTURES.length).toBe(100);
		expect(renversantLevels.count).toBe(100);
		expect(EXPERT_PICTURES.length).toBe(100);
		const all = [...PICTURES, ...EXPERT_PICTURES];
		for (const p of all) {
			expect(p.rows.length).toBe(32);
			for (const r of p.rows) expect(r.length).toBe(32);
		}
		expect(new Set(all.map((p) => p.title)).size).toBe(all.length);
	});

	it('plays the Expert pictures as levels 101-200, graded by their own par', () => {
		expect(renversantLevels.config(101)).toBe(EXPERT_PICTURES[0]);
		expect(renversantLevels.config(200)).toBe(EXPERT_PICTURES[99]);
		const par = EXPERT_PICTURES[0].par;
		expect(renversantLevels.stars(101, { won: true, score: par })).toBe(3);
		expect(renversantLevels.stars(101, { won: true, score: par + 3 })).toBe(1);
		expect(renversantLevels.starHint(200).three).toBe(`≤ ${EXPERT_PICTURES[99].par} coups`);
	});

	it('clears each picture with its solution in exactly par moves, and its mirror too', () => {
		for (const p of [...PICTURES, ...EXPERT_PICTURES]) {
			expect(replay(p), p.title).toEqual({ moves: p.par, left: 0 });
			expect(replay(mirror(p)), `${p.title} (miroir)`).toEqual({ moves: p.par, left: 0 });
		}
	});

	it('gives stars by the par', () => {
		const par = renversantLevels.config(1).par;
		expect(renversantLevels.stars(1, { won: true, score: par })).toBe(3);
		expect(renversantLevels.stars(1, { won: true, score: par + 2 })).toBe(2);
		expect(renversantLevels.stars(1, { won: true, score: par + 3 })).toBe(1);
		expect(renversantLevels.stars(1, { won: false, score: par })).toBe(0);
	});
});

describe('Renversant daily', () => {
	it('splits the pictures into three pools that hold each once', () => {
		const pools = dailyPools();
		expect(pools.length).toBe(3);
		expect(pools.flat().map((p) => p.title)).toEqual(PICTURES.map((p) => p.title));
	});

	it('walks a whole pool before a picture comes back', () => {
		for (let tier = 0; tier < 3; tier++) {
			const n = dailyPools()[tier].length;
			const seen = new Set(Array.from({ length: n }, (_, k) => dailyPicture(tier, k).title));
			expect(seen.size).toBe(n);
			expect(dailyPicture(tier, n).title).toBe(dailyPicture(tier, 0).title);
		}
	});

	it('shows the day picture in a mirror', () => {
		const d = dailyPicture(0, 0);
		const own = PICTURES.find((p) => p.title === d.title)!;
		expect(d.rows).toEqual(mirror(own).rows);
	});

	it('picks a free picture from the list, mirrored or not', () => {
		const seq = [0.5, 0.2, 0.5, 0.8];
		let k = 0;
		const rand = () => seq[k++ % seq.length];
		const a = freePicture(rand);
		const b = freePicture(rand);
		const own = PICTURES[Math.floor(0.5 * PICTURES.length)];
		expect(a.rows).toEqual(mirror(own).rows);
		expect(b.rows).toEqual(own.rows);
	});
});
