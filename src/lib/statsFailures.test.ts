// What stats-admin answers when a source refuses or drags (5xx seen on 31-12-2026): the last copy, dated, and one line a failure.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PROJECT_DAYS_KEY, PROJECT_KEY } from '../../supabase/functions/_shared/projectStats.mjs';
import { LIVE_KEY, REVENUE_KEY, VERSIONS_KEY, WALL_MS, cacheSlot, dueIn, failureCause, statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { RETENTION_KEY } from '../../supabase/functions/_shared/retention.mjs';
import { LEAGUES_KEY } from '../../supabase/functions/_shared/leagues.mjs';
import { REVIEWS_KEY } from '../../supabase/functions/_shared/storeReviews.mjs';
import { oldCopyLine } from './statsAdmin';

const SITE = '11111111-1111-4111-8111-111111111111';
const ENV = { UMAMI_URL: 'https://stats.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'secret-word', PROMO_ADMIN_USER_ID: 'raph', LEVELPLAY_SECRET_KEY: 'a', LEVELPLAY_REFRESH_TOKEN: 'b' };
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

/** The function over an Umami whose questions go to `answer` (null: never answered). */
function made(answer: (path: string) => Promise<Response> | Response | null, opts: { isAdmin?: () => Promise<boolean>; defer?: boolean } = {}) {
	const rows = new Map<string, { body: unknown; fetchedAt: string }>(), lines: string[] = [], asked: string[] = [];
	const handle = statsHandler({
		env: ENV, isAdmin: opts.isAdmin ?? (async () => true), now: () => new Date(), log: (l) => void lines.push(l),
		cache: { get: async (k: string) => rows.get(k) ?? null, put: async (k: string, body: unknown) => void rows.set(k, { body: structuredClone(body), fetchedAt: new Date().toISOString() }) },
		fetch: (async (url: string) => {
			const p = String(url);
			if (p.includes('/auth/login')) return reply({ token: 't' });
			if (/\/api\/websites\?/.test(p)) return reply({ data: [{ id: SITE, name: 'Pétanque Game', domain: 'com.ludivenstudio.petanquegame' }] });
			if (/teams/.test(p)) return reply({ data: [] });
			if (/\/api\/websites\/[0-9a-f-]+$/.test(p)) return reply({});
			asked.push(p);
			return (await answer(p)) ?? new Promise(() => undefined);
		}) as unknown as typeof fetch,
		...(opts.defer ? { defer: (work: Promise<unknown>) => void work } : {}),
	});
	const copy = (key: string, hours: number, body: object = {}) => void rows.set(cacheSlot(key), { body: { generatedAt: 'old', errors: [], ...body }, fetchedAt: new Date(Date.now() - hours * 3_600_000).toISOString() });
	const ask = async (payload: object, seconds = 0) => {
		let res: Response | null = null;
		void handle(new Request('https://x', { method: 'POST', body: JSON.stringify(payload) })).then((r) => { res = r; });
		for (let i = 0; i <= seconds && !res; i++) await vi.advanceTimersByTimeAsync(1_000);
		const r = res as Response | null;
		return r ? { status: r.status, ...(await r.json()) } as Record<string, unknown> : null;
	};
	return { handle, rows, lines, asked, copy, ask, failures: () => lines.filter((l) => l.startsWith('stats-admin failure')) };
}

const ASKS: [object, string][] = [
	[{ action: 'project', site: SITE }, `${PROJECT_KEY}${SITE}`],
	[{ action: 'versions', site: SITE, days: 30 }, `${VERSIONS_KEY}${SITE}:30`],
	[{ action: 'retention', site: SITE }, `${RETENTION_KEY}${SITE}`],
	[{ action: 'leagues', site: SITE, days: 28 }, `${LEAGUES_KEY}${SITE}:28`],
	[{ action: 'live' }, LIVE_KEY], [{ action: 'revenue' }, REVENUE_KEY], [{ action: 'reviews' }, REVIEWS_KEY],
];

it.each(ASKS)('answers %j before its worker ends when nothing answers: the old copy, dated, else « busy »', async (payload, key) => {
	const f = made(() => null);
	expect(await f.ask(payload, WALL_MS / 1000 - 10)).toMatchObject({ status: 503, error: expect.stringMatching(/^busy/) });
	f.copy(key, 72);
	expect(await f.ask(payload, WALL_MS / 1000 - 10)).toMatchObject({ status: 200, generatedAt: 'old', stale: expect.any(String), staleWhy: expect.stringMatching(/^busy/) });
	const action = (payload as { action: string }).action;
	expect(f.failures()).toEqual([expect.stringMatching(`^stats-admin failure ${action} late \\d+ ms 503$`), expect.stringMatching(`^stats-admin failure ${action} late \\d+ ms copy$`)]);
	expect(f.handle.running()).toEqual([]);
});

it('gives no copy to a request whose account was not checked in time', async () => {
	const f = made(() => null, { isAdmin: () => new Promise(() => undefined) });
	f.copy(LIVE_KEY, 1);
	expect(await f.ask({ action: 'live' }, 140)).toEqual({ status: 503, error: 'busy, try again' });
	expect(f.failures()[0]).toMatch(/failure unknown late/);
});

it('shows a recent copy of a project and of its versions at once, and reads behind it', async () => {
	for (const [payload, key] of ASKS.slice(0, 2)) {
		const f = made(() => reply([]), { defer: true });
		f.copy(key, 3);
		expect(await f.ask(payload)).toMatchObject({ status: 200, generatedAt: 'old', reading: true });
		await vi.advanceTimersByTimeAsync(5_000);
		const next = await f.ask(payload);
		expect(next).toMatchObject({ status: 200, cached: true });
		expect(next!.generatedAt).not.toBe('old');
	}
});

it('never puts a reading full of holes over a better copy', async () => {
	for (const [payload, key] of ASKS.slice(0, 2)) {
		const f = made(() => reply({}, 504));
		f.copy(key, 3);
		expect(await f.ask(payload, 5)).toMatchObject({ status: 200, generatedAt: 'old', staleWhy: 'partial reading' });
		expect((f.rows.get(cacheSlot(key))!.body as { generatedAt: string }).generatedAt).toBe('old');
		expect(f.failures()[0]).toMatch(/ partial \d+ ms copy$/);
		// Older than two days, what could be read is better.
		f.copy(key, 49);
		const now = await f.ask(payload, 5);
		expect(now!.stale).toBeUndefined();
		expect(now!.errors).not.toEqual([]);
	}
});

it('asks a project the visits of a finished day once, and moves on after a cut', async () => {
	const visits = (p: string) => (p.includes('/sessions/stats') ? reply({ visits: { value: 4 }, visitors: { value: 3 } }) : reply([]));
	const payload = { action: 'project', site: SITE };
	const f = made(visits);
	const first = await f.ask(payload, 5);
	const days = () => f.asked.filter((p) => p.includes('/sessions/stats')).length;
	expect(days()).toBe(28);
	f.asked.length = 0;
	f.rows.delete(cacheSlot(`${PROJECT_KEY}${SITE}`));
	const second = await f.ask(payload, 5);
	expect(second!.visits).toEqual(first!.visits);
	expect(days()).toBeLessThanOrEqual(2);

	// Twelve seconds a question, two at a time: cut the first time, whole the second.
	const slow = made(async (p) => { await new Promise((r) => setTimeout(r, 12_000)); return visits(p); });
	expect((await slow.ask(payload, 140))!.status).toBe(503);
	expect(Object.keys((slow.rows.get(cacheSlot(`${PROJECT_DAYS_KEY}${SITE}`))!.body as { days: object }).days).length).toBeGreaterThanOrEqual(6);
});

it('keeps no day without a visit nor one answered before its end', async () => {
	for (const body of [{}, { visits: 4, visitors: 3, until: '2026-01-01T00:00:00Z' }]) {
		const f = made((p) => (p.includes('/sessions/stats') ? reply(body) : reply([])));
		await f.ask({ action: 'project', site: SITE }, 5);
		expect(f.rows.has(cacheSlot(`${PROJECT_DAYS_KEY}${SITE}`))).toBe(false);
	}
});

it('leaves a worker near its end the time to send the copy', () => {
	const boot = 1_000_000;
	expect(dueIn(boot, boot)).toBe(130_000);
	expect(dueIn(boot + 135_000, boot)).toBe(5_000);
	expect(dueIn(boot + 146_000, boot)).toBe(2_000);
	expect(dueIn(boot + 149_000, boot)).toBe(0);
	// A local server lives longer than the platform's workers.
	expect(dueIn(boot + 600_000, boot)).toBe(5_000);
});

it('logs a failure in one word, with no address, id or name', async () => {
	expect(failureCause('Umami did not answer', 'Umami GET /websites/x/stats: 504 upstream')).toBe('source-504');
	expect(failureCause('Umami did not answer', 'fetch failed')).toBe('source');
	expect(failureCause('auth not reachable')).toBe('sign-in');
	expect(failureCause('appstore not configured')).toBe('config');
	expect(failureCause('board not readable')).toBe('database');
	const f = made(() => reply({ error: `${SITE} secret-word` }, 500), { defer: true });
	f.copy(`${PROJECT_KEY}${SITE}`, 3);
	await f.ask({ action: 'project', site: SITE }, 3);
	await f.ask({ action: `${SITE}\nforged` });
	await f.ask({ action: 'leagues', site: SITE, days: 28 }, 3);
	await vi.advanceTimersByTimeAsync(5_000);
	const said = f.failures().join('\n');
	expect(said).toMatch(/project-behind partial \d+ ms copy/);
	expect(said).toMatch(/leagues source-500 \d+ ms 502/);
	expect(said).not.toMatch(/11111111|secret-word|forged|example/);
});

it('names the actions a stopped worker takes with it', async () => {
	const f = made(() => null);
	void f.handle(new Request('https://x', { method: 'POST', body: JSON.stringify({ action: 'project', site: SITE }) }));
	await vi.advanceTimersByTimeAsync(1_000);
	expect(f.handle.running()).toEqual(['project']);
});

it('dates an old copy on the page', () => {
	expect(oldCopyLine({ generatedAt: '2026-12-31T13:02:00Z', stale: 'x' })).toMatch(/^Relevé du 31 décembre à 14:02 : /);
	expect(oldCopyLine({ generatedAt: '2026-12-31T13:02:00Z' })).toBeNull();
});
