import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { follow } from './statsAdmin';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('shows the last copy, then the new figures as soon as they are read', async () => {
	const answers = [{ n: 1, reading: true }, { n: 1, reading: true }, new Error('network'), { n: 2 }];
	const asked: (boolean | undefined)[] = [], got: unknown[] = [];
	const ask = async (refresh?: boolean) => {
		asked.push(refresh);
		const a = answers.shift();
		if (a instanceof Error) throw a;
		return a as { n: number; reading?: boolean };
	};
	await follow(ask, (v) => got.push(v), () => true, true);
	expect(got).toEqual([{ n: 1, reading: true }]);
	await vi.advanceTimersByTimeAsync(10 * 60_000);
	expect(got).toEqual([{ n: 1, reading: true }, { n: 1, reading: true }, { n: 2 }]);
	expect(asked).toEqual([true, undefined, undefined, undefined]);
});

it('stops when the page is left, and never turns for ever', async () => {
	let n = 0, alive = true;
	const got: { reading?: boolean }[] = [];
	const ask = async () => ({ n: ++n, reading: true });
	await follow(ask, (v) => got.push(v), () => alive);
	alive = false;
	await vi.advanceTimersByTimeAsync(60_000);
	expect(n).toBe(1);
	alive = true;
	await follow(ask, (v) => got.push(v), () => alive);
	await vi.advanceTimersByTimeAsync(60 * 60_000);
	expect(n).toBe(9);
	expect(got.at(-1)?.reading).toBe(false);
});

it('asks nothing from a hidden tab, and goes on when it comes back (30-12-2026)', async () => {
	const tab = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
	vi.stubGlobal('document', tab);
	try {
		let n = 0;
		await follow(async () => (++n < 2 ? { n, reading: true } : { n }), () => undefined, () => true);
		await vi.advanceTimersByTimeAsync(60 * 60_000);
		expect(n).toBe(1);
		tab.visibilityState = 'visible';
		tab.dispatchEvent(new Event('visibilitychange'));
		await vi.advanceTimersByTimeAsync(0);
		expect(n).toBe(2);
	} finally {
		vi.unstubAllGlobals();
	}
});
