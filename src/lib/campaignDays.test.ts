import { expect, it } from 'vitest';
import { CAMPAIGN_DAYS_KEY, campaignStats } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { SITE_WEBSITE_ID } from '../../supabase/functions/_shared/campaigns.mjs';

const ENV = { UMAMI_URL: 'https://stats.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'p' };
const DAY = 86_400_000;

/** An Umami that counts one visit an hour, and the questions it got; `down` refuses the figures. */
function fake() {
	const asked: string[] = [], state = { down: false, extra: 0 };
	const fetchFn = (async (url: string) => {
		const u = new URL(url), path = u.pathname.replace('/api', ''), q = u.searchParams;
		if (path === '/auth/login') return Response.json({ token: 't' });
		if (path === '/websites') return Response.json({ data: [{ id: 'pg', name: 'PG', domain: 'com.ludivenstudio.petanquegame' }, { id: SITE_WEBSITE_ID, name: 'Site', domain: 'x' }] });
		if (!path.startsWith('/websites/')) return Response.json({ data: [] });
		if (state.down) return new Response('', { status: 500 });
		asked.push(`${path}?${q}`);
		if (q.get('type') === 'os') return Response.json([{ x: 'Android', y: 9 }, { x: 'iOS', y: 9 }]);
		if (q.get('type') === 'path') return Response.json([{ x: '/petanque-game/telecharger/', y: 24 }, { x: '/secret-page/', y: 5 }]);
		const hours = Math.round((Number(q.get('endAt')) + 1 - Number(q.get('startAt'))) / 3_600_000) + state.extra;
		const value = { ad: 'meta|1024|android', tap: 'play|meta|1024|android', dl: 'petanque-game#ad#android', page: 'petanque-game', first: 'yes' }[q.get('propertyName') ?? ''] ?? '?';
		return Response.json([{ value, total: q.get('os') === 'iOS' ? 1 : hours }]);
	}) as unknown as typeof fetch;
	return { fetchFn, asked, state };
}
const store = () => {
	const rows = new Map<string, { body: unknown; fetchedAt: string }>();
	return { rows, get: async (k: string) => rows.get(k) ?? null, put: async (k: string, body: unknown) => void rows.set(k, { body: structuredClone(body), fetchedAt: '' }) };
};

it('reads a finished day once: the next reading asks for the current day only, with the same figures (31-12-2026)', async () => {
	const f = fake(), cache = store(), now = new Date('2026-12-30T12:00:00Z');
	const first = await campaignStats(ENV, f.fetchFn, now, cache);
	const whole = f.asked.length;
	// The two pages' same question about a day is asked once.
	expect(new Set(f.asked).size).toBe(whole);
	const { generatedAt: _a, ...before } = first;
	f.asked.length = 0;
	const { generatedAt: _b, ...again } = await campaignStats(ENV, f.fetchFn, now, cache);
	expect(again).toEqual(before);
	expect(whole).toBeGreaterThan(100);
	expect(f.asked.length).toBeLessThan(18); // the posts' six included
	// The day after: the 30th, half read before, is read whole, then kept.
	f.asked.length = 0;
	const next = await campaignStats(ENV, f.fetchFn, new Date(now.getTime() + DAY), cache);
	const pg = next.landings!.find((p) => p.app === 'petanque-game')!;
	expect(pg.days.find((d) => d.day === '2026-12-30')!.sources.ad.visits).toBe(24);
	expect(f.asked.length).toBeLessThan(22);
	expect(JSON.stringify([...cache.rows])).not.toContain('secret-page');
});

it('keeps no refusal and no empty answer, and works with a store that fails', async () => {
	const f = fake(), cache = store(), now = new Date('2026-12-30T12:00:00Z');
	f.state.down = true;
	expect((await campaignStats(ENV, f.fetchFn, now, cache)).errors.length).toBeGreaterThan(0);
	f.state.down = false;
	expect((await campaignStats(ENV, f.fetchFn, now, cache)).errors).toEqual([]);
	const broken = { get: async () => { throw new Error('db'); }, put: async () => { throw new Error('db'); } };
	expect((await campaignStats(ENV, f.fetchFn, now, broken)).errors).toEqual([]);
	expect((await campaignStats(ENV, f.fetchFn, now)).errors).toEqual([]);
});

it('goes on from the days already read when the worker was cut in the middle', async () => {
	const f = fake(), cache = store(), now = new Date('2026-12-30T12:00:00Z');
	let n = 0;
	const cut = ((url: string) => (String(url).includes('/event-data/') && ++n > 120 ? new Promise(() => undefined) : f.fetchFn(url))) as unknown as typeof fetch;
	void campaignStats(ENV, cut, now, cache);
	await new Promise((r) => setTimeout(r, 200));
	const kept = cache.rows.get(CAMPAIGN_DAYS_KEY);
	expect(Object.keys((kept?.body as { days: object }).days).length).toBeGreaterThanOrEqual(80);
	const whole = f.asked.length;
	f.asked.length = 0;
	await campaignStats(ENV, f.fetchFn, now, cache);
	expect(f.asked.length).toBeLessThan(whole);
});
