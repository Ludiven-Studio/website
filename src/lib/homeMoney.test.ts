import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readHomeMoney, type MoneySources } from './homeMoney';
import type { HomeMoney } from './homeRevenue';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function home(buys: () => Promise<unknown>) {
	const asked: Record<string, number> = {};
	const source = (key: string, answer: () => Promise<unknown>) => () => {
		asked[key] = (asked[key] ?? 0) + 1;
		return answer();
	};
	const ask = {
		revenue: source('revenue', async () => ({ generatedAt: '2026-12-30T10:00:00Z' })), orders: source('orders', async () => ({ o: 1 })),
		apple: source('apple', async () => { throw new Error('down'); }), rates: source('rates', async () => ({ r: 1 })), purchases: source('purchases', buys),
	} as unknown as MoneySources;
	let money: HomeMoney | null = null;
	const shows: [HomeMoney, unknown][] = [];
	const read = (alive = () => true) => readHomeMoney(ask, () => money, (next, why) => {
		money = next;
		shows.push([next, why]);
	}, alive);
	return { asked, shows, read };
}

it('asks only the purchases again while they are being read, the other sources once (30-12-2026)', async () => {
	let n = 0;
	const h = home(async () => (++n < 4 ? { n, reading: true } : { n }));
	await h.read();
	expect(h.shows).toHaveLength(1);
	await vi.advanceTimersByTimeAsync(30 * 60_000);
	expect(h.asked).toEqual({ revenue: 1, orders: 1, apple: 1, rates: 1, purchases: 4 });
	expect(h.shows.at(-1)?.[0]).toMatchObject({ seen: { n: 4 }, orders: { o: 1 }, apple: null });
});

it('says why the purchases failed, without asking again, and keeps the last ones shown', async () => {
	let down = false;
	const h = home(async () => { if (down) throw new Error('no answer'); return { n: 1 }; });
	await h.read();
	expect(h.shows[0][1]).toBeNull();
	down = true;
	await h.read();
	await vi.advanceTimersByTimeAsync(30 * 60_000);
	expect(h.asked.purchases).toBe(2);
	expect(h.shows.at(-1)).toMatchObject([{ seen: { n: 1 } }, { message: 'no answer' }]);
});

it('shows nothing more once the page has gone on', async () => {
	const h = home(async () => ({ reading: true }));
	await h.read(() => false);
	await vi.advanceTimersByTimeAsync(30 * 60_000);
	expect(h.shows).toEqual([]);
	expect(h.asked.purchases).toBe(1);
});
