import { afterEach, describe, expect, it, vi } from 'vitest';
import { readParts } from './readParts';

const gate = () => {
	let end!: () => void, fail!: () => void;
	const p = new Promise<void>((yes, no) => { end = yes; fail = () => no(new Error('no')); });
	return { ask: () => p, end, fail };
};

describe('readParts', () => {
	afterEach(() => { vi.useRealTimers(); });

	it('names what is still awaited after each answer, a failure included', async () => {
		const a = gate(), b = gate(), c = gate(), seen: string[] = [];
		const all = readParts({ a: a.ask, b: b.ask, c: c.ask }, (left, late) => seen.push(`${left.join()}${late ? ' late' : ''}`), 60_000);
		expect(seen).toEqual(['a,b,c']);
		b.end();
		await vi.waitFor(() => expect(seen).toEqual(['a,b,c', 'a,c']));
		a.fail();
		await vi.waitFor(() => expect(seen.at(-1)).toBe('c'));
		c.end();
		await all;
		expect(seen).toEqual(['a,b,c', 'a,c', 'c', '']);
	});

	it('stops waiting at the limit for a source that never answers, and still takes a late answer', async () => {
		vi.useFakeTimers();
		const a = gate(), b = gate(), seen: string[] = [];
		const all = readParts({ a: a.ask, b: b.ask }, (left, late) => seen.push(`${left.join()}${late ? ' late' : ''}`), 60_000);
		a.end();
		await vi.advanceTimersByTimeAsync(59_999);
		expect(seen).toEqual(['a,b', 'b']);
		await vi.advanceTimersByTimeAsync(1);
		expect(seen.at(-1)).toBe('b late');
		b.end();
		await all;
		expect(seen.at(-1)).toBe(' late');
	});

	it('says nothing late once every answer is in', async () => {
		vi.useFakeTimers();
		const show = vi.fn();
		await readParts({ a: () => Promise.resolve() }, show, 60_000);
		await vi.advanceTimersByTimeAsync(120_000);
		expect(show).toHaveBeenCalledTimes(2);
	});
});
