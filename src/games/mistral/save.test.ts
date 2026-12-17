import { describe, expect, it } from 'vitest';
import { levelParam, mergeSaved, readSaved } from './save';

describe('Mistral saved progress', () => {
	it('keeps a good save as it is', () => {
		const raw = JSON.stringify({ done: { 0: { best: 2, stars: 3 }, 4: { best: 9, stars: 1 } }, rated: true, mute: true });
		expect(readSaved(raw, 20)).toEqual({ done: { 0: { best: 2, stars: 3 }, 4: { best: 9, stars: 1 } }, rated: true, mute: true });
	});

	it('starts empty on nothing, junk, or a save of another shape', () => {
		for (const raw of [null, '', '{', 'null', '42', '"x"', '[]', '{"done":null}', '{"done":5}'])
			expect(readSaved(raw, 20), String(raw)).toEqual({ done: {} });
	});

	it('drops each entry that cannot be real: stars out of 1-3, no best, a 0-move best, a level not in the set', () => {
		const raw = JSON.stringify({
			done: {
				0: { best: 2, stars: 4 },
				1: { stars: 2 },
				2: { best: 0, stars: 3 },
				3: { best: '<b>x</b>', stars: 2 },
				4: { best: 2.5, stars: 2 },
				5: { best: 3, stars: 0 },
				999: { best: 1, stars: 3 },
				'-1': { best: 1, stars: 3 },
				x: { best: 1, stars: 3 },
				6: null,
				7: { best: 4, stars: 2 },
			},
			rated: 'yes',
			mute: 1,
		});
		expect(readSaved(raw, 20)).toEqual({ done: { 7: { best: 4, stars: 2 } } });
	});

	it('takes only plain level keys: "", " 0", "0x0" or "00" never overwrite level 1', () => {
		const raw = '{"done":{"0":{"best":2,"stars":3},"":{"best":9,"stars":1}," 0":{"best":8,"stars":1},"0x0":{"best":7,"stars":1},"00":{"best":6,"stars":1},"1.5":{"best":5,"stars":1}}}';
		expect(readSaved(raw, 20)).toEqual({ done: { 0: { best: 2, stars: 3 } } });
	});
});

describe('Mistral ?niveau=', () => {
	it('opens a whole level number of the set, counted from 0', () => {
		expect(levelParam('?niveau=1', 20)).toBe(0);
		expect(levelParam('?regle=roule&niveau=8', 8)).toBe(7);
		expect(levelParam('?niveau=%2003%20', 20)).toBe(2);
	});

	it('opens nothing for a missing, decimal, signed, out-of-range or garbage value', () => {
		for (const q of ['', '?niveau', '?niveau=', '?niveau=0', '?niveau=21', '?niveau=1.5', '?niveau=-1', '?niveau=%2B2', '?niveau=1e1', '?niveau=abc', '?niveau=0x2', '?niveau=99999999999999999999'])
			expect(levelParam(q, 20), q).toBe(-1);
	});
});

describe('mergeSaved', () => {
	it('keeps the levels another tab won, with the best of both for a level won in each', () => {
		const mine = { done: { 0: { best: 4, stars: 2 }, 2: { best: 3, stars: 3 } }, mute: true };
		const other = { done: { 0: { best: 2, stars: 3 }, 1: { best: 5, stars: 1 } }, rated: true };
		expect(mergeSaved(mine, other)).toEqual({ done: { 0: { best: 2, stars: 3 }, 1: { best: 5, stars: 1 }, 2: { best: 3, stars: 3 } }, mute: true, rated: true });
	});
});
