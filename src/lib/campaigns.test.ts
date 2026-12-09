import { describe, expect, it } from 'vitest';
import { CAMPAIGNS, LANDINGS, SITE_WEBSITE_ID, campaignDay, campaignDays, landingDay, parisDay, parisMidnight, readCampaigns, sourceGroup, umamiValues } from '../../supabase/functions/_shared/campaigns.mjs';
import { readCounts, statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { UMAMI_WEBSITE_ID } from '../data/site';
import { adKey, clickData, dlKey, visitData, visitSource } from './storeCampaign';

const META = CAMPAIGNS[0];
const at = (iso: string) => Date.parse(iso);

describe('campaigns', () => {
	it("reads the website's own Umami site", () => {
		expect(SITE_WEBSITE_ID).toBe(UMAMI_WEBSITE_ID);
	});

	it('starts a Paris day at its midnight, winter and summer', () => {
		expect(new Date(parisMidnight('2026-12-04')).toISOString()).toBe('2026-12-03T23:00:00.000Z');
		expect(new Date(parisMidnight('2026-07-14')).toISOString()).toBe('2026-07-13T22:00:00.000Z');
		expect(new Date(parisMidnight('2026-03-29')).toISOString()).toBe('2026-03-28T23:00:00.000Z');
		expect(parisDay(at('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
	});

	it('lists the days from the start to today, never past the end', () => {
		expect(campaignDays(META, at('2026-12-04T09:00:00Z'))).toEqual(['2026-12-04']);
		expect(campaignDays(META, at('2026-12-06T23:30:00Z'))).toEqual(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
		const all = campaignDays(META, at('2027-01-10T12:00:00Z'));
		expect([all.length, all[0], all.at(-1)]).toEqual([15, '2026-12-04', '2026-12-18']);
		expect(campaignDays(META, at('2026-12-01T12:00:00Z'))).toEqual([]);
	});

	it("counts the keys the site's events send", () => {
		const ios = { utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: '1024', utm_content: 'ios' };
		const visit = visitData(ios, 'fr', '/petanque-game/telecharger/').ad;
		const tap = clickData({ store: 'appstore', app: 'petanque-game' }, ios, 'fr', '/').tap;
		const row = campaignDay(META, '2026-12-04',
			[{ key: visit, count: 7 }, { key: 'meta|1024|android', count: 12 }, { key: 'meta|1024|story', count: 1 }, { key: 'google|1024|android', count: 50 }],
			[{ key: tap, count: 2 }, { key: 'play|meta|1024|android', count: 5 }, { key: 'play|google|9|x', count: 9 }]);
		expect(adKey(ios)).toBe('meta|1024|ios');
		expect(row).toEqual({
			day: '2026-12-04',
			visits: { android: 12, ios: 7, other: 1 },
			taps: { play: 5, appstore: 2 },
			tapsByAd: { android: 5, ios: 2 },
			spend: 5,
		});
	});

	it('reads each day between its two Paris midnights, and names a refused call', async () => {
		const calls: [string, string, number, number][] = [];
		const values = async (event: string, property: string, startAt: number, endAt: number) => {
			calls.push([event, property, startAt, endAt]);
			if (event === 'store_click' && startAt === parisMidnight('2026-12-05')) throw new Error('Umami GET: 500');
			return event === 'campaign_visit' ? [{ key: 'meta|1024|android', count: 3 }] : [{ key: 'play|meta|1024|android', count: 1 }];
		};
		const now = at('2026-12-05T10:00:00Z');
		const r = await readCampaigns(values, now);
		const c = r.campaigns[0];
		expect([c.budget, c.days.length]).toEqual([75, 2]);
		expect(c.days[0]).toMatchObject({ day: '2026-12-04', visits: { android: 3 }, taps: { play: 1 }, read: true });
		expect(c.days[1]).toMatchObject({ day: '2026-12-05', read: false });
		expect(r.errors).toEqual(['store_click.tap 2026-12-05: Umami GET: 500']);
		const first = calls.find(([e, , s]) => e === 'campaign_visit' && s === parisMidnight('2026-12-04'))!;
		expect(first[3]).toBe(parisMidnight('2026-12-05') - 1);
		const today = calls.find(([e, , s]) => e === 'campaign_visit' && s === parisMidnight('2026-12-05'))!;
		expect(today[3]).toBe(now - 1);
	});

	it("reads the app's new players per day and platform, and the 7 days before as a daily average", async () => {
		const calls: [number, number, string | undefined][] = [];
		const app = {
			platforms: { android: ['Android OS'], ios: ['iOS', 'iPadOS'] },
			values: async (event: string, property: string, startAt: number, endAt: number, filters: Record<string, string> = {}) => {
				expect([event, property]).toEqual(['app_open', 'first']);
				calls.push([startAt, endAt, filters.os]);
				if (!filters.os) return [{ key: 'yes', count: 100 }, { key: 'no', count: 900 }];
				const n = filters.os === 'Android OS' ? 3 : 1;
				return [{ key: 'yes', count: startAt < parisMidnight('2026-12-04') ? 7 * n : n }, { key: 'no', count: 50 }];
			},
		};
		const r = await readCampaigns(async () => [], at('2026-12-05T10:00:00Z'), undefined, async () => app);
		const c = r.campaigns[0];
		expect(r.errors).toEqual([]);
		expect(c.days.map((d) => d.players)).toEqual([{ android: 3, ios: 2 }, { android: 3, ios: 2 }]);
		expect(c.playersBefore).toEqual({ android: 3, ios: 2 });
		const before = calls.find(([s, , os]) => os === 'iOS' && s < parisMidnight('2026-12-04'))!;
		expect([new Date(before[0]).toISOString(), before[1]]).toEqual(['2026-11-26T23:00:00.000Z', parisMidnight('2026-12-04') - 1]);
	});

	it('drops the players when Umami ignores the OS filter, and keeps the rest when the app is not found', async () => {
		const app = { platforms: { android: ['Android OS'], ios: ['iOS'] }, values: async () => [{ key: 'yes', count: 40 }] };
		const r = await readCampaigns(async () => [], at('2026-12-05T10:00:00Z'), undefined, async () => app);
		expect([r.campaigns[0].playersBefore, r.campaigns[0].days[0].players]).toEqual([null, null]);
		expect(r.errors).toEqual(['players per platform: Umami did not filter by OS']);
		const none = await readCampaigns(async () => [], at('2026-12-05T10:00:00Z'), undefined, async () => { throw new Error('no Umami website with that domain'); });
		expect(none.campaigns[0].days[0]).toMatchObject({ players: null, read: true });
		expect(none.errors).toEqual(['players com.ludivenstudio.petanquegame: no Umami website with that domain']);
	});

	it("asks Umami's event-data values of the website", async () => {
		const paths: string[] = [];
		const read = umamiValues({ get: async (p: string) => (paths.push(p), [{ value: 'meta|1024|ios', total: 4 }]) }, readCounts);
		expect(await read('campaign_visit', 'ad', 1, 2)).toEqual([{ key: 'meta|1024|ios', count: 4 }]);
		expect(paths[0]).toBe(`/websites/${SITE_WEBSITE_ID}/event-data/values?startAt=1&endAt=2&event=campaign_visit&eventName=campaign_visit&propertyName=ad`);
	});

	it('answers the campaigns action through stats-admin', async () => {
		const fetchFn = (async (url: string) => {
			const u = String(url);
			const body = u.endsWith('/auth/login') ? { token: 't' }
				: u.includes('/websites?') ? [{ id: 'pg', name: 'Pétanque Game', domain: 'com.ludivenstudio.petanquegame' }]
				: u.includes('/websites/pg/metrics') ? [{ x: 'Android OS', y: 9 }, { x: 'Windows', y: 1 }]
				: u.includes('/websites/pg/') && u.includes('os=Android') ? [{ value: 'yes', total: 4 }]
				: u.includes('/websites/pg/') && !u.includes('os=') ? [{ value: 'yes', total: 100 }]
				: u.includes('propertyName=ad') ? [{ value: 'meta|1024|ios', total: 2 }] : [];
			return new Response(JSON.stringify(body), { status: 200 });
		}) as typeof fetch;
		const handler = statsHandler({
			env: { UMAMI_URL: 'https://stats.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'p', PROMO_ADMIN_USER_ID: 'x' },
			isAdmin: async () => true,
			cache: { get: () => null, put: () => undefined },
			fetch: fetchFn,
			now: () => new Date('2026-12-04T15:00:00Z'),
		} as never);
		const res = await handler(new Request('http://x/', { method: 'POST', body: JSON.stringify({ action: 'campaigns' }) }));
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body.campaigns[0].days).toEqual([expect.objectContaining({ day: '2026-12-04', visits: { android: 0, ios: 2, other: 0 }, read: true })]);
		// The app's website found by its domain, read per OS name; an OS of no platform (Windows) is left out.
		expect(body.errors).toEqual([]);
		expect([body.campaigns[0].days[0].players, body.campaigns[0].playersBefore]).toEqual([{ android: 4, ios: 0 }, { android: 4 / 7, ios: 0 }]);
	});

	it('tells the paid ad from a tagged group post and from the referrers', () => {
		const ad = visitSource({ utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: '1024', utm_content: 'android' }, '', 'ludiven-studio.fr');
		const groups = visitSource({ utm_source: 'facebook', utm_medium: 'groupes', utm_campaign: 'pg-groupes-petanque' }, '', 'ludiven-studio.fr');
		expect(sourceGroup(ad)).toBe('ad');
		expect(sourceGroup(groups)).toBe('tag:facebook|pg-groupes-petanque');
		expect(sourceGroup('utm:meta|other-campaign')).toBe('tag:meta|other-campaign');
		expect(['facebook', 'search', 'direct', 'weird'].map((s) => sourceGroup(s))).toEqual(['facebook', 'search', 'direct', 'other']);
	});

	it("splits a download page's day by source and system, the other apps' keys left out", () => {
		const pg = LANDINGS[0];
		const k = (src: string, os: 'android' | 'ios' | 'other') => dlKey('petanque-game', src, os);
		const day = landingDay(pg, '2026-12-10', {
			dl: [
				{ key: k('utm:meta|1024', 'android'), count: 40 },
				{ key: k('utm:meta|1024', 'ios'), count: 6 },
				{ key: k('utm:facebook|pg-groupes-petanque', 'android'), count: 10 },
				{ key: k('facebook', 'android'), count: 5 },
				{ key: k('direct', 'other'), count: 3 },
				{ key: 'petanque-scan#direct#android', count: 99 },
			],
			dlTaps: [
				{ key: k('utm:meta|1024', 'android'), count: 20 },
				{ key: k('utm:facebook|pg-groupes-petanque', 'android'), count: 4 },
			],
			views: 64,
			pageTaps: 24,
			ad: { visits: 46, taps: 20 },
		});
		expect(day.detailed).toBe(true);
		expect(day.read).toBe(true);
		expect(day.sources.ad).toMatchObject({ visits: 46, taps: 20 });
		expect(day.sources.ad.os.android).toEqual({ visits: 40, taps: 20 });
		expect(day.sources.ad.os.ios).toEqual({ visits: 6, taps: 0 });
		expect(day.sources['tag:facebook|pg-groupes-petanque']).toMatchObject({ visits: 10, taps: 4 });
		expect(day.sources.facebook.visits).toBe(5);
		expect(day.sources.direct.os.other.visits).toBe(3);
		expect(Object.values(day.sources).reduce((n, c) => n + c.visits, 0)).toBe(64);
	});

	it('before dl_visit: the ad from its own events, the rest from the page views and taps', () => {
		const day = landingDay(LANDINGS[0], '2026-12-05', { dl: [], dlTaps: [], views: 180, pageTaps: 75, ad: { visits: 150, taps: 60 } });
		expect(day.detailed).toBe(false);
		expect(day.read).toBe(true);
		expect([day.sources.ad.visits, day.sources.ad.taps, day.sources.rest.visits, day.sources.rest.taps]).toEqual([150, 60, 30, 15]);
		expect(landingDay(LANDINGS[0], '2026-12-05', { dl: [], dlTaps: [], views: null, pageTaps: 75, ad: { visits: 150, taps: 60 } }).read).toBe(false);
	});

	it('reads the download pages with the campaigns, one set of counts per day', async () => {
		const seen: string[] = [];
		const values = async (event: string, property: string) => {
			seen.push(`${event}.${property}`);
			if (event === 'dl_visit') return [{ key: dlKey('petanque-game', 'search', 'android'), count: 2 }];
			if (event === 'store_click' && property === 'dl') return [{ key: dlKey('petanque-game', 'search', 'android'), count: 1 }];
			return [];
		};
		const views = async () => [{ key: '/petanque-game/telecharger/', count: 2 }, { key: '/', count: 50 }];
		const r = await readCampaigns(values, at('2026-12-05T12:00:00Z'), undefined, null, views);
		const pg = r.landings!.find((l) => l.app === 'petanque-game')!;
		expect(pg.days.map((d) => d.day)).toEqual(['2026-12-04', '2026-12-05']);
		expect(pg.days[1]).toMatchObject({ detailed: true, views: 2, read: true });
		expect(pg.days[1].sources.search).toMatchObject({ visits: 2, taps: 1 });
		expect(seen).toContain('store_click.page');
		expect(r.errors).toEqual([]);
	});
});
