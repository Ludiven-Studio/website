import { describe, expect, it } from 'vitest';
import { isIndex, restore, sameShape } from './savedState';

const grid = (n: number): (number | null)[][] => Array.from({ length: n }, () => new Array<number | null>(n).fill(null));

describe('restore', () => {
	it('hands a sound board back as it was saved', () => {
		const saved = [[1, null], [null, 4]];
		expect(restore(saved, grid(2))).toBe(saved);
		const tries = { best: 12, tries: 2, extra: 'kept' };
		expect(restore(tries, { best: 0, tries: 0 })).toBe(tries);
	});

	it('starts over on anything that would break the game', () => {
		const fresh = grid(3);
		for (const bad of [undefined, null, {}, [], 'x', 5, NaN, [[1, 2, 3]], [null, null, null], [[1, 2, 3], [1, 2, 3], [1, 2]], [[{}, 1, 1], [1, 1, 1], [1, 1, 1]]]) {
			expect(restore(bad, fresh)).toBe(fresh);
		}
		const tries = { best: 0, tries: 0 };
		for (const bad of [{ best: 3 }, { best: 'x', tries: 1 }, { best: {}, tries: 1 }, { best: 1, tries: null }, { best: Infinity, tries: 1 }, [1, 2]]) {
			expect(restore(bad, tries)).toBe(tries);
		}
	});

	it("applies the game's own test, and a test that throws is a no", () => {
		const fresh = { found: [] as number[] };
		const fits = (s: { found: number[] }): boolean => s.found.every((i) => isIndex(i, 4));
		expect(restore({ found: [0, 3] }, fresh, fits)).toEqual({ found: [0, 3] });
		expect(restore({ found: [0, 4] }, fresh, fits)).toBe(fresh);
		expect(restore({ found: [null] }, fresh, fits)).toBe(fresh);
		expect(restore({ found: [] }, fresh, () => { throw new Error('boom'); })).toBe(fresh);
	});
});

it('sameShape takes any list for an empty one', () => {
	expect(sameShape([1, 'a', null], [])).toBe(true);
	expect(sameShape({ length: 0 }, [])).toBe(false);
});
