import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LATE_WAIT_MINUTES, PURCHASES_KEY, WALL_MS, cacheSlot, statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';

const ENV = { UMAMI_URL: 'https://stats.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'p', PROMO_ADMIN_USER_ID: 'raph' };
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** The function with an old copy of the purchases and an Umami that never answers; `cutHard`: the worker dies silently. */
function late(cutHard: boolean) {
	const rows = new Map<string, { body: unknown; fetchedAt: string }>();
	const stamp = () => new Date().toISOString();
	rows.set(cacheSlot(PURCHASES_KEY), { body: { generatedAt: 'old', purchases: [], errors: [] }, fetchedAt: new Date(Date.now() - 3_600_000).toISOString() });
	let readings = 0;
	const handle = statsHandler({
		env: ENV, isAdmin: async () => true, now: () => new Date(),
		cache: { get: async (k: string) => rows.get(k) ?? null, put: async (k: string, body: unknown) => void rows.set(k, { body: structuredClone(body), fetchedAt: stamp() }) },
		fetch: (() => new Promise(() => undefined)) as unknown as typeof fetch,
		defer: (work: Promise<unknown>) => { readings++; if (!cutHard) void work; },
	});
	const ask = async () => (await handle(new Request('https://x', { method: 'POST', body: JSON.stringify({ action: 'purchases' }) }))).json() as Promise<{ reading?: boolean; staleWhy?: string; generatedAt?: string }>;
	return { ask, readings: () => readings };
}

it('starts a reading cut at the end of its worker over once, then leaves Umami alone for a while (30-12-2026)', async () => {
	const f = late(false);
	let last = await f.ask();
	expect(last).toMatchObject({ generatedAt: 'old', reading: true });
	// A page that asks every 15 s for nine minutes.
	for (let i = 0; i < 36; i++) {
		await vi.advanceTimersByTimeAsync(15_000);
		last = await f.ask();
	}
	expect(f.readings()).toBe(2);
	expect(last).toMatchObject({ generatedAt: 'old', staleWhy: expect.stringContaining('busy') });
	expect(last.reading).toBeUndefined();
	await vi.advanceTimersByTimeAsync(LATE_WAIT_MINUTES * 60_000);
	expect(await f.ask()).toMatchObject({ reading: true });
	expect(f.readings()).toBe(3);
});

it('counts a worker the platform killed without a word as well', async () => {
	const rows = late(true);
	await rows.ask();
	await vi.advanceTimersByTimeAsync(WALL_MS + 1_000);
	expect(await rows.ask()).toMatchObject({ reading: true });
	await vi.advanceTimersByTimeAsync(WALL_MS + 1_000);
	expect((await rows.ask()).reading).toBeUndefined();
	expect(rows.readings()).toBe(2);
});
