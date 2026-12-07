import { describe, expect, it } from 'vitest';
import { lastParisDays } from '../../supabase/functions/_shared/gameDays.mjs';
import { projectStats, rewardedFunnel, seriesByDay, seriesDay, soloSpec, type ProjectApi } from '../../supabase/functions/_shared/projectStats.mjs';
import { statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';

const NOW = new Date('2026-12-07T09:30:00Z');
const PARIS = lastParisDays(NOW);
const DAYS = PARIS.map((d) => d.day);
const c = (key: string, count: number) => ({ key, count });

/** A fake Umami: series rows per event and mode filter, one visit count per day. */
function fakeApi(o: { series?: Record<string, { t: string; y: number }[]>; pageviews?: number; screens?: { key: string; count: number }[]; values?: Record<string, { key: string; count: number }[]>; failDay?: string } = {}) {
	const calls: string[] = [];
	const api: ProjectApi = {
		async series(event, filters) {
			const key = filters.epf0 ? `${event}|${filters.epf0}` : event;
			calls.push(`series ${key}`);
			return (o.series?.[key] ?? []).map((r) => ({ x: event, ...r }));
		},
		async sessions(startAt) {
			const day = PARIS.find((d) => d.start === startAt)!.day;
			calls.push(`sessions ${day}`);
			if (day === o.failDay) throw new Error('Umami GET /sessions/stats: 500');
			return { visits: 10, visitors: 8 };
		},
		async stats() {
			return { visits: 40, pageviews: o.pageviews ?? 0, totaltime: 4800 };
		},
		async paths() {
			return o.screens ?? [];
		},
		async values(event, property) {
			return o.values?.[`${event}.${property}`] ?? [];
		},
	};
	return { api, calls };
}

describe('project stats', () => {
	it("knows each app's solo events by its name or domain", () => {
		expect(soloSpec('Pétanque Game', 'com.ludivenstudio.petanquegame')?.map((e) => `${e.event}${e.mode ? `:${e.mode}` : ''}`)).toEqual(['match_end:free', 'match_end:cup', 'shots_end']);
		expect(soloSpec("Dragon's Gems", '')?.map((e) => e.event)).toEqual(['level_end', 'run_end']);
		expect(soloSpec('Nino Rush', '')?.map((e) => e.event)).toEqual(['level_end']);
		expect(soloSpec('Pétanque Meet', 'com.ludivenstudio.petanquemeet')).toBeNull();
		expect(soloSpec('Pétanque Scan', '')).toBeNull();
	});

	it('reads the Paris day of a series row and drops other events', () => {
		expect(seriesDay('2026-12-01 00:00:00')).toBe('2026-12-01');
		expect(seriesDay('2026-11-30T23:00:00Z')).toBe('2026-12-01');
		const m = seriesByDay([{ x: 'level_end', t: '2026-12-01 00:00:00', y: 3 }, { x: 'app_open', t: '2026-12-01 00:00:00', y: 9 }], 'level_end');
		expect([...m]).toEqual([['2026-12-01', 3]]);
	});

	it("adds up Pétanque Game's solo games per day and leaves online out", async () => {
		const { api, calls } = fakeApi({ series: {
			'match_end|1.eq.mode.free': [{ t: `${DAYS[27]} 00:00:00`, y: 5 }],
			'match_end|1.eq.mode.cup': [{ t: `${DAYS[27]} 00:00:00`, y: 2 }, { t: `${DAYS[0]} 00:00:00`, y: 1 }],
			shots_end: [{ t: `${DAYS[27]} 00:00:00`, y: 4 }],
		} });
		const s = await projectStats(api, { id: 'a', name: 'Pétanque Game', domain: 'com.ludivenstudio.petanquegame' }, NOW);
		expect(s.soloGames?.days).toHaveLength(28);
		expect(s.soloGames?.days.at(-1)).toEqual({ day: DAYS[27], games: 11 });
		expect(s.soloGames?.days[0].games).toBe(1);
		expect(s.soloGames?.events.map((e) => e.total)).toEqual([5, 3, 4]);
		expect(calls.filter((x) => x.startsWith('series match_end')).length).toBe(2);
		expect(calls.some((x) => /mode\.online/.test(x))).toBe(false);
	});

	it('hides every part an app does not send', async () => {
		const { api } = fakeApi();
		const s = await projectStats(api, { id: 'm', name: 'Pétanque Meet', domain: 'com.ludivenstudio.petanquemeet' }, NOW);
		expect(s.soloGames).toBeNull();
		expect(s.newPlayers).toBeNull();
		expect(s.visitTime).toBeNull();
		expect(s.screens).toBeNull();
		expect(s.rewarded).toBeNull();
		// Visits come from every event, so they are always there.
		expect(s.visits?.every((d) => d.visits === 10)).toBe(true);
		expect(s.errors).toEqual([]);
	});

	it('reads new players, the time of a visit, the screens and the rewarded videos', async () => {
		const { api } = fakeApi({
			series: { 'app_open|1.eq.first.yes': [{ t: `${DAYS[26]} 00:00:00`, y: 6 }] },
			pageviews: 120,
			screens: [c('/home', 30), c('/game', 25)],
			values: { 'ad_offer.placement': [c('chest', 50), c('lives', 10)], 'ad_start.format': [c('rewarded', 30), c('banner', 90)], 'ad_rewarded.result': [c('watched', 24), c('skipped', 4), c('unavailable', 2)] },
		});
		const s = await projectStats(api, { id: 'd', name: "Dragon's Gems", domain: '' }, NOW);
		expect(s.newPlayers?.[26]).toEqual({ day: DAYS[26], count: 6 });
		expect(s.newPlayers?.[27].count).toBe(0);
		expect(s.visitTime).toEqual({ seconds: 120, visits: 40 });
		expect(s.screens?.map((x) => x.key)).toEqual(['/home', '/game']);
		expect(s.rewarded).toEqual({ offered: 60, started: 30, rewarded: 24, taps: 30 });
	});

	it('keeps the other days when Umami refuses one', async () => {
		const { api } = fakeApi({ failDay: DAYS[3] });
		const s = await projectStats(api, { id: 'x', name: 'Nino Rush', domain: '' }, NOW);
		expect(s.visits?.[3]).toEqual({ day: DAYS[3], visits: null, visitors: null });
		expect(s.visits?.[4].visits).toBe(10);
		expect(s.errors.join()).toMatch(/visites/);
	});

	it('counts a rewarded funnel only when one event came', () => {
		expect(rewardedFunnel([], [c('banner', 5)], [])).toBeNull();
		expect(rewardedFunnel(null, null, [c('unavailable', 2)])).toEqual({ offered: 0, started: 0, rewarded: 0, taps: 2 });
	});

	it('answers the project action only for a website id', async () => {
		const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });
		const env = { UMAMI_URL: 'https://u.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'p', PROMO_ADMIN_USER_ID: 'raph' };
		const handle = statsHandler({ env, isAdmin: async () => true, cache: { get: async () => null, put: async () => undefined }, fetch: async () => new Response('{}', { status: 500 }), now: () => NOW });
		expect((await handle(post({ action: 'project', site: '../websites' }))).status).toBe(400);
		expect((await handle(post({ action: 'project', site: '371c514d-01e2-4a14-bd13-b87702bf8f8b' }))).status).toBe(502);
	});
});

describe('project extras', async () => {
	const { duration, rewardedSteps, visitSeries } = await import('./projectExtras');

	it('says a duration in words', () => {
		expect(duration(45)).toBe('45 s');
		expect(duration(125)).toBe('2 min 05 s');
		expect(duration(3780)).toBe('1 h 03 min');
	});

	it('adds up visits and new players, counting the unread days', async () => {
		const { api } = fakeApi({ failDay: DAYS[0], series: { 'app_open|1.eq.first.yes': [{ t: `${DAYS[5]} 00:00:00`, y: 4 }] } });
		const v = visitSeries(await projectStats(api, { id: 'x', name: 'Nino Rush', domain: '' }, NOW));
		expect(v.days).toHaveLength(28);
		expect(v.totalVisits).toBe(270);
		expect(v.totalPlayers).toBe(4);
		expect(v.unread).toBe(1);
	});

	it('gives each rewarded step its share of the offers', () => {
		expect(rewardedSteps({ offered: 60, started: 30, rewarded: 24, taps: 30 }).map((s) => s.rate)).toEqual([1, 0.5, 0.4]);
		expect(rewardedSteps({ offered: 0, started: 10, rewarded: 8, taps: 10 }).map((s) => s.rate)).toEqual([null, 1, 0.8]);
	});
});
