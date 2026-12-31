import { describe, it, expect } from 'vitest';
import {
	APP_KEY, CACHE_KEY, cacheSlot, adminJwtLook, authStatus, isAdminUser, COIN_EVENTS, amounts, readCoins, DB_FIGURES, DB_KEY, LIVE_KEY, dbFigures, dbWhere, NO_CANCEL, adFormat, readActive, OUTCOME_BATCH, OUTCOME_PAGE, OUTCOME_PAGES, PRESENCE_MODE_URLS, PURCHASES_KEY, REVENUE_KEY, baseVersion, buildOf, num, versionAtMost, onlineMatches, osPlatform, outcomeOf, onePerTransaction, purchasesWithHistory, revenueWithHistory, HISTORY_FROM, readOutcomes, readOutcomesByDay, OUTCOME_DAYS, partSpread, PART_SPREAD_MINUTES, wallLeft, WALL_MS, WALL_MARGIN_MS, purchaseKind, readPurchase, readBoard, readRevenueRow, revenueRange, revenueSummary, readCounts, readHosts, readStats, statsHandler, tapRates, tableCache, withTotals,
	type AppStats, type Board, type BoardRow, type DbFigures, type DbFilter, type Live, type Overview, type Purchases, type Revenue,
} from '../../supabase/functions/_shared/statsAdmin.mjs';
import { DB_GAME_DAYS, GAME_DAYS, dbGameDays, lastParisDays, umamiGameDays } from '../../supabase/functions/_shared/gameDays.mjs';

const NOW = new Date('2026-11-20T12:00:00Z');
const BASE = 'https://stats.example';
const ENV = { UMAMI_URL: BASE, UMAMI_USER: 'dashboard', UMAMI_PASSWORD: 'pw', PROMO_ADMIN_USER_ID: 'raph' };

/** A fake Umami: two websites, v2 or v3 answer shapes, and the calls it got. */
function fakeUmami(version: 2 | 3, opts: { fail?: RegExp; loginFails?: boolean; inTeam?: boolean; eventsOnly?: boolean; iapEvents?: Record<string, unknown[]>; osIgnored?: boolean; screenIgnored?: boolean; pgName?: string; extraFirst?: { id: string; name: string; domain: string } } = {}) {
	const calls: string[] = [];
	const fetchFn = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
		const u = new URL(String(url));
		const path = u.pathname.replace(/^\/api/, '');
		const q = u.searchParams;
		calls.push(`${init.method ?? 'GET'} ${path}${q.size ? '?' + q.toString() : ''}`);
		const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
		if (path === '/auth/login') {
			const b = JSON.parse(String(init.body));
			return opts.loginFails || b.password !== 'pw' ? new Response('{}', { status: 401 }) : ok({ token: 'tok', user: { id: 'u' } });
		}
		if ((init.headers as Record<string, string>)?.Authorization !== 'Bearer tok') return new Response('{}', { status: 401 });
		if (opts.fail?.test(`${path}?${q}`)) return new Response('{}', { status: 500 });
		const SITES = [...(opts.extraFirst ? [opts.extraFirst] : []), { id: 'w-meet', name: 'Pétanque Meet', domain: 'com.ludivenstudio.petanquemeet' }, { id: 'w-pg', name: opts.pgName ?? 'Pétanque Game', domain: 'com.ludivenstudio.petanquegame' }];
		// inTeam: the sites belong to a team the user views; /websites lists only its own (one, also in the team).
		if (path === '/websites') return ok(opts.inTeam ? { data: [SITES[1]], count: 1 } : { data: SITES, count: 2 });
		if (path === (version === 3 ? '/me/teams' : '/teams')) return ok({ data: opts.inTeam ? [{ id: 't-ludiven', name: 'Ludiven' }] : [], count: opts.inTeam ? 1 : 0 });
		if (path === '/teams/t-ludiven/websites') return opts.inTeam ? ok({ data: SITES, count: 2 }) : new Response('{}', { status: 404 });
		const site = path.split('/')[2];
		const big = site === 'w-pg';
		// The event lists keep only the events of the range asked, like Umami.
		const inRange = (e: object) => {
			const at = Date.parse((e as { eventProperties?: { createdAt?: string }[] }).eventProperties?.[0]?.createdAt ?? '');
			return !q.get('startAt') || !Number.isFinite(at) || (at >= Number(q.get('startAt')) && at <= Number(q.get('endAt')));
		};
		if (path.endsWith('/active')) return ok(version === 2 ? { x: big ? 4 : 1 } : { visitors: big ? 4 : 1 });
		if (path.endsWith('/sessions/stats')) {
			if (!opts.eventsOnly) return new Response('{}', { status: 404 });
			const days = Math.round((Number(q.get('endAt')) - Number(q.get('startAt'))) / 86_400_000);
			return ok({ visitors: { value: days * 50 }, visits: { value: days * 60 }, pageviews: { value: 0 } });
		}
		if (path.endsWith('/stats')) {
			const days = Math.round((Number(q.get('endAt')) - Number(q.get('startAt'))) / 86_400_000);
			const v = (n: number) => (version === 2 ? { value: n, prev: 0 } : n);
			return ok({ visitors: v(days * (big ? 10 : 2)), visits: v(days * (big ? 15 : 3)), pageviews: v(days * 40), bounces: v(0), totaltime: v(0) });
		}
		if (path.endsWith('/metrics')) {
			const type = q.get('type');
			if (type === 'event') return ok([{ x: 'house_ad_show', y: 40 }, { x: 'iap_result', y: 3 }, ...(big ? [{ x: 'match_start', y: 69 }] : [])]);
			if (version === 2 && type === 'hostname') return new Response('{}', { status: 400 });
			if (type === (version === 2 ? 'host' : 'hostname')) return ok([{ x: 'com.ludivenstudio.petanquegame.dev', y: 2 }, { x: 'com.ludivenstudio.petanquegame', y: 70 }]);
			if (type === 'os') return ok([{ x: 'Android OS', y: 40 }, { x: 'iOS', y: 20 }, { x: 'Windows 10', y: 1 }]);
			return ok([]);
		}
		if (path.endsWith('/event-data/values')) {
			const event = version === 2 ? q.get('eventName') : q.get('event');
			const prop = q.get('propertyName');
			const rows: Record<string, [string, number][]> = {
				'house_ad_show.ad': [['dragon-gems', 30], ['nino-rush', 10]],
				'house_ad_tap.ad': [['dragon-gems', 3], ['ghost', 1]],
				'iap_result.item': [['no_ads', 2], ['coins_500', 1]],
				'iap_result.result': [['ok', 2], ['cancel', 1]],
				'sign_in.provider': [['google', 4], ['apple', 1]],
				'sign_in.result': [['ok', 4], ['fail', 1]],
				'ad_start.format': [['rewarded', 12], ['interstitial', 6], ['banner', 5]],
				'ad_start.source': [['network', 20], ['house', 3]],
			};
			// Pétanque Game answers its consent window and says its state at each launch; Meet sends neither.
			const consent: Record<string, Record<string, [string, number][]>> = {
				'': { 'ad_consent.result': [['yes', 30], ['no', 10]], 'app_open.ads': [['yes', 100], ['no', 20], ['unasked', 30]] },
				'Android OS': { 'ad_consent.result': [['yes', 20], ['no', 8]], 'app_open.ads': [['yes', 70], ['no', 15], ['unasked', 20]] },
				iOS: { 'ad_consent.result': [['yes', 10], ['no', 2]], 'app_open.ads': [['yes', 30], ['no', 5], ['unasked', 10]] },
			};
			// Pétanque Game's starts: 14 online of 69 by mode; by version, on the online screen or across every screen.
			if (big && event === 'match_start') {
				const screen = opts.screenIgnored ? null : q.get(version === 2 ? 'url' : 'path');
				const pairs: [string, number][] = prop === 'mode' ? [['free', 50], ['online', 14], ['cup', 5]]
					: screen === '/match/online' ? [['1.0.24', 8], ['1.0.9', 2], ['1.0.23', 4]] : [['1.0.24', 40], ['1.0.23', 29]];
				return ok(pairs.map(([value, total]) => ({ value, total })));
			}
			const os = opts.osIgnored ? '' : q.get('os') ?? '';
			if (big && consent[os]?.[`${event}.${prop}`]) return ok(consent[os][`${event}.${prop}`].map(([value, total]) => ({ value, total })));
			return ok((rows[`${event}.${prop}`] ?? []).map(([value, total]) => ({ value, total })));
		}
		if (path.endsWith('/event-data')) {
			// Umami 3 only: each event with its properties, newest first, one page of events at a time.
			if (version === 2) return new Response('{}', { status: 404 });
			const all = (((q.get('event') === 'sign_in' ? SIGN_EVENTS : opts.iapEvents ?? IAP_EVENTS)[site] ?? []) as { session?: string; host?: string; os?: string }[]).filter(inRange);
			const size = Number(q.get('pageSize') ?? 20), page = Number(q.get('page') ?? 1);
			// This list carries no session: drop the fake's own field.
			return ok({ data: all.slice((page - 1) * size, page * size).map(({ session: _session, host: _host, os: _os, ...e }) => e), count: all.length, page, pageSize: size });
		}
		if (path.endsWith('/events')) {
			if (version === 2) return new Response('{}', { status: 404 });
			const all = (((q.get('event') === 'sign_in' ? SIGN_EVENTS : opts.iapEvents ?? IAP_EVENTS)[site] ?? []) as { eventId: string; eventName: string; session?: string; host?: string; os?: string }[]).filter(inRange);
			const size = Number(q.get('pageSize') ?? 20), page = Number(q.get('page') ?? 1);
			const data = all.slice((page - 1) * size, page * size)
				.map((e) => ({ id: e.eventId, websiteId: site, sessionId: e.session, visitId: `v-${e.session}`, hostname: e.host ?? 'com.ludivenstudio.app', eventName: e.eventName, country: 'FR', device: 'mobile', os: e.os }));
			return ok({ data, count: all.length, page, pageSize: size });
		}
		return new Response('{}', { status: 404 });
	};
	return { fetchFn: fetchFn as typeof fetch, calls };
}

/** An iap_result event as Umami 3's event-data list gives it. */
const iap = (at: string, props: Record<string, string>, eventName = 'iap_result', session = 's-x', host?: string) => ({
	websiteId: 'w', eventId: `e-${at}`, eventName, session, host,
	eventProperties: Object.entries(props).map(([dataKey, stringValue]) => ({ dataKey, stringValue, numberValue: null, dateValue: null, dataType: 1, createdAt: at })),
});
/** A sign_in event, with the OS and hostname the event list gives. */
const sign = (at: string, props: Record<string, string>, os: string, host = 'com.ludivenstudio.petanquegame') => ({ ...iap(at, props, 'sign_in', 's-x', host), os });
const SIGN_EVENTS: Record<string, unknown[]> = {
	'w-pg': [
		sign('2026-11-19T10:00:00Z', { provider: 'google', result: 'ok', app_version: '1.0.16' }, 'Android OS'),
		sign('2026-11-19T09:00:00Z', { provider: 'google', result: 'fail', reason: 'native:12500', app_version: '1.0.16', again: 'yes' }, 'Android OS'),
		sign('2026-11-19T08:00:00Z', { provider: 'google', result: 'fail', reason: 'native:12500', app_version: '1.0.16' }, 'Android OS'),
		sign('2026-11-18T08:00:00Z', { provider: 'google', result: 'fail', reason: 'native:12500' }, 'Android OS', 'com.ludivenstudio.petanquegame.dev'),
		sign('2026-11-17T08:00:00Z', { provider: 'apple', result: 'cancel', app_version: '1.0.16' }, 'iOS'),
		sign('2026-11-16T08:00:00Z', { provider: 'apple', result: 'fail', reason: 'no_session', app_version: '1.0.15-beta3' }, 'iOS', 'com.ludivenstudio.petanquegame.beta'),
		sign('2026-11-15T08:00:00Z', { provider: 'google', result: 'later', app_version: '1.0.16' }, 'Android OS'),
		// Store builds without a cancel value: a closed sheet was sent as a failure.
		sign('2026-11-14T08:00:00Z', { provider: 'google', result: 'fail', app_version: '1.0.14' }, 'Android OS'),
		sign('2026-11-13T08:00:00Z', { provider: 'google', result: 'fail', app_version: '1.0.14' }, 'Android OS'),
		sign('2026-11-12T08:00:00Z', { provider: 'apple', result: 'failed', app_version: '1.0.8' }, 'iOS'),
	],
};
const IAP_EVENTS: Record<string, unknown[]> = {
	'w-pg': [
		iap('2026-11-19T10:00:00Z', { item: 'coins_s', result: 'ok', store: 'play', asked: 'yes', test: 'no' }, 'iap_result', 's-a'),
		iap('2026-11-18T09:00:00Z', { item: 'no_ads', result: 'cancel', store: 'play', asked: 'yes' }),
		iap('2026-11-17T09:00:00Z', { item: 'coins_l', result: 'ok', store: 'play', asked: 'yes', test: 'yes' }),
		iap('2026-11-16T09:00:00Z', { item: 'no_ads', result: 'ok', store: 'appstore', asked: 'no' }, 'iap_result', 's-a'),
		iap('2026-11-15T09:00:00Z', { item: 'coins_m', result: 'ok', store: 'play' }, 'iap_tap'),
		// A beta build known by its hostname only.
		iap('2026-11-14T09:00:00Z', { item: 'coins_m', result: 'ok', store: 'play', test: 'no' }, 'iap_result', 's-d', 'com.ludivenstudio.petanquegame.beta'),
	],
	'w-meet': [
		// A cancel with its reason (template, next versions), and a store's « UserCancelled » sent as a failure.
		iap('2026-11-20T11:00:00Z', { item: 'hearts', result: 'cancel', reason: 'store_sheet', app_version: '1.1.6' }),
		iap('2026-11-20T10:00:00Z', { item: 'hearts', result: 'cancel', reason: 'our_wait', app_version: '1.1.6' }),
		iap('2026-11-20T09:00:00Z', { item: 'full', result: 'failed', reason: 'UserCancelled', app_version: '1.1.4' }),
		iap('2026-11-20T08:30:00Z', { item: 'full', result: 'fail', reason: 'product_unavailable', app_version: '1.1.4' }),
		iap('2026-11-20T08:00:00Z', { item: 'hearts', result: 'ok', store: 'dev', asked: 'yes' }),
		iap('2026-11-18T12:00:00Z', { item: 'full', result: 'ok', store: 'play', asked: 'yes' }, 'iap_result', 's-a'),
		iap('2026-11-19T12:00:00Z', { item: 'wardrobe', result: 'ok', store: 'play', test: 'no', app_version: '1.0.15-Beta3' }, 'iap_result', 's-b'),
	],
};

/** A fake admin_stats_cache: one row per key, with its time. */
function fakeCache(broken = false) {
	const rows = new Map<string, { body: unknown; fetchedAt: string }>();
	return {
		rows,
		get: async (key: string) => {
			if (broken) throw new Error('db down');
			return rows.get(key) ?? null;
		},
		put: async (key: string, body: unknown) => {
			if (broken) throw new Error('db down');
			// admin_stats_cache's own check on its key.
			if (!/^[a-z0-9_-]{1,40}$/.test(key)) throw new Error(`key refused: ${key}`);
			rows.set(key, { body, fetchedAt: NOW.toISOString() });
		},
	};
}

const isAdmin = async (req: Request) => req.headers.get('Authorization') === 'Bearer raph-jwt';
const post = (body: unknown, token = 'raph-jwt') =>
	new Request('https://fn.example/stats-admin', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('reading Umami', () => {
	it('reads counts as numbers or { value }, and nothing else', () => {
		expect([num(3), num({ value: 4 }), num(-1), num(NaN), num(Infinity), num('5'), num(null), num({ value: '2' })]).toEqual([3, 4, 0, 0, 0, 0, 0, 0]);
		expect(readStats({ visitors: { value: 5, prev: 1 }, visits: 7, pageviews: null })).toEqual({ visitors: 5, visits: 7, pageviews: 0 });
		expect(readStats('nope')).toEqual({ visitors: 0, visits: 0, pageviews: 0 });
	});

	it('reads [{ x, y }] and [{ value, total }], sums repeats, keeps keys as data', () => {
		expect(readCounts([{ x: 'a', y: 2 }, { value: 'b', total: 5 }, { x: 'a', y: 1 }])).toEqual([{ key: 'b', count: 5 }, { key: 'a', count: 3 }]);
		const hostile = readCounts(JSON.parse('[{"x":"__proto__","y":3},{"x":"","y":9},{"x":null,"y":1},{"x":{"a":1},"y":1},null,{"x":"constructor","y":-4}]'));
		expect(hostile).toEqual([{ key: '__proto__', count: 3 }, { key: 'constructor', count: 0 }]);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
		expect(readCounts({ data: [{ x: 'z', y: 1 }] })).toEqual([{ key: 'z', count: 1 }]);
		expect(readCounts('x'.repeat(10))).toEqual([]);
		expect(readCounts([{ x: 'k'.repeat(500), y: 1 }])[0].key).toHaveLength(80);
	});

	it('gives each ad its tap rate, and none without a show', () => {
		expect(tapRates([{ key: 'a', count: 20 }], [{ key: 'a', count: 2 }, { key: 'b', count: 1 }])).toEqual([
			{ ad: 'a', show: 20, tap: 2, rate: 0.1 },
			{ ad: 'b', show: 0, tap: 1, rate: null },
		]);
	});

	it('puts the store build first, test builds after', () => {
		expect(readHosts([{ key: 'x.y.dev', count: 9 }, { key: 'x.y', count: 2 }, { key: 'x.y.beta', count: 1 }]).map((h) => h.host)).toEqual(['x.y', 'x.y.dev', 'x.y.beta']);
	});
});

describe('the stats-admin function', () => {
	it.each([2, 3] as const)('reads every app of Umami v%i', async (version) => {
		const { fetchFn } = fakeUmami(version);
		const cache = fakeCache();
		const res = await statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }));
		expect(res.status).toBe(200);
		const body = await res.json() as Overview;
		expect(body.cached).toBe(false);
		expect(body.apps.map((a) => a.name)).toEqual(['Pétanque Game', 'Pétanque Meet']);
		const pg = body.apps[0];
		// Umami 2 has no event list: the outcomes are named as unread, the rest stays.
		expect(pg.errors).toEqual(version === 2 ? [
			'iap_result outcomes: Umami GET /websites/w-pg/event-data: 404',
			'sign_in outcomes: Umami GET /websites/w-pg/event-data: 404',
		] : []);
		expect(pg.periods).toEqual({
			d1: { visitors: 10, visits: 15, pageviews: 40 }, d7: { visitors: 70, visits: 105, pageviews: 280 }, d28: { visitors: 280, visits: 420, pageviews: 1120 },
			prev7: { visitors: 70, visits: 105, pageviews: 280 },
		});
		expect(pg.hosts?.[0]).toEqual({ host: 'com.ludivenstudio.petanquegame', visitors: 70, test: false });
		expect(pg.ads).toEqual([
			{ ad: 'dragon-gems', show: 30, tap: 3, rate: 0.1 },
			{ ad: 'nino-rush', show: 10, tap: 0, rate: 0 },
			{ ad: 'ghost', show: 0, tap: 1, rate: null },
		]);
		expect(pg.purchases.results).toEqual([{ key: 'ok', count: 2 }, { key: 'cancel', count: 1 }]);
		expect(pg.signIn.providers?.[0]).toEqual({ key: 'google', count: 4 });
		expect(cache.rows.has(CACHE_KEY)).toBe(true);
	});

	it('answers from the cache for 10 minutes, then asks Umami again; refresh skips it', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const cache = fakeCache();
		let now = NOW;
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => now });
		await handle(post({ action: 'overview' }));
		const first = calls.length;
		const today = Math.floor(NOW.getTime() / 86_400_000) * 86_400_000;
		const pastOutcomes = calls.filter((c) => /\/(event-data|events)\?/.test(c) && Number(new URLSearchParams(c.split('?')[1]).get('startAt')) < today).length;
		now = new Date(NOW.getTime() + 9 * 60_000);
		expect((await (await handle(post({ action: 'overview' }))).json()).cached).toBe(true);
		expect(calls.length).toBe(first);
		expect((await (await handle(post({ action: 'overview', refresh: true }))).json()).cached).toBe(false);
		// Everything again but the past days, which no longer change: Pétanque Game's duels, every app's outcomes.
		expect(pastOutcomes).toBeGreaterThan(0);
		expect(calls.length).toBe(first * 2 - (GAME_DAYS - 1) - pastOutcomes);
		now = new Date(NOW.getTime() + 11 * 60_000);
		expect((await (await handle(post({ action: 'overview' }))).json()).cached).toBe(false);
	});

	it('answers within its budget with the apps read, and the late app finishes for the next call (546, 14-12-2026)', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		let release = () => {};
		const held = new Promise<void>((r) => { release = r; });
		// Pétanque Game's Umami reads hang until released, as a slow Umami did past the 150 s wall clock.
		const slow = (async (url: string | URL | Request, init?: RequestInit) => {
			if (/\/websites\/w-pg\//.test(String(url))) await held;
			return fetchFn(url, init);
		}) as typeof fetch;
		const cache = fakeCache();
		const deferred: Promise<unknown>[] = [];
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: slow, now: () => NOW, defer: (p) => deferred.push(p), overviewBudgetMs: 50 });
		const first = await (await handle(post({ action: 'overview' }))).json() as Overview;
		expect(first.apps.map((a) => a.name)).toEqual(['Pétanque Meet']);
		expect(first.pending).toEqual([{ id: 'w-pg', name: 'Pétanque Game' }]);
		expect(deferred).toHaveLength(1);
		// Not the whole picture: not kept as the overview, only Meet on its own.
		expect(cache.rows.has(CACHE_KEY)).toBe(false);
		expect(cache.rows.has(cacheSlot(`${APP_KEY}w-meet`))).toBe(true);
		release();
		await deferred[0];
		expect(cache.rows.has(cacheSlot(`${APP_KEY}w-pg`))).toBe(true);
		const before = calls.length;
		const second = await (await handle(post({ action: 'overview' }))).json() as Overview;
		expect(second.apps.map((a) => a.name)).toEqual(['Pétanque Game', 'Pétanque Meet']);
		expect(second.pending).toBeUndefined();
		// Both apps came from their own copies: only the sign-in and the site list reached Umami.
		expect(calls.slice(before).every((c) => !/\/websites\/w-/.test(c))).toBe(true);
		expect(cache.rows.has(CACHE_KEY)).toBe(true);
	});

	it('gives the last copy at once while Umami is read again behind it, one reading at a time (27-12-2026)', async () => {
		let t = NOW.getTime();
		const rows = new Map<string, { body: unknown; fetchedAt: string }>();
		const cache = { get: async (k: string) => rows.get(k) ?? null, put: async (k: string, body: unknown) => void rows.set(k, { body: structuredClone(body), fetchedAt: new Date(t).toISOString() }) };
		const { fetchFn, calls } = fakeUmami(3);
		let held: Promise<void> | null = null, down = false;
		const umami = (async (url: string | URL | Request, init?: RequestInit) => {
			await held;
			if (down) throw new Error('Umami is down');
			return fetchFn(url, init);
		}) as typeof fetch;
		const deferred: Promise<unknown>[] = [];
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: umami, now: () => new Date(t), defer: (p) => deferred.push(p) });
		const ask = async (more = {}) => await (await handle(post({ action: 'overview', ...more }))).json() as Overview & { stale?: string; staleWhy?: string };
		const first = await ask();
		expect(first).toMatchObject({ cached: false });
		// Three hours later Umami takes its time: the answer does not wait for it.
		t += 3 * 3_600_000;
		let release = () => {};
		held = new Promise<void>((r) => { release = r; });
		const before = calls.length;
		expect(await ask()).toMatchObject({ generatedAt: first.generatedAt, cached: true, reading: true });
		t += 15_000;
		expect(await ask({ refresh: true })).toMatchObject({ generatedAt: first.generatedAt, reading: true });
		expect(deferred).toHaveLength(1);
		expect(calls.length).toBe(before);
		release();
		await Promise.all(deferred);
		const fresh = await ask();
		expect(fresh.reading).toBeUndefined();
		expect(Date.parse(fresh.generatedAt)).toBeGreaterThan(Date.parse(first.generatedAt));
		// Umami down: the copy stays, says why, and nobody asks Umami again for two minutes.
		down = true;
		t += 3 * 3_600_000;
		await ask();
		await Promise.all(deferred);
		expect(deferred).toHaveLength(2);
		t += 15_000;
		expect(await ask()).toMatchObject({ generatedAt: fresh.generatedAt, cached: true, staleWhy: expect.stringContaining('Umami') });
		expect(deferred).toHaveLength(2);
		t += 3 * 60_000;
		down = false;
		expect(await ask()).toMatchObject({ reading: true });
		await Promise.all(deferred);
		// Older than two days, a copy says too little: the page waits for the reading.
		t += 49 * 3_600_000;
		expect(await ask()).toMatchObject({ cached: false });
	});

	it('reads a day that is over once for the month, and again when it could not be read (27-12-2026)', async () => {
		let t = NOW.getTime();
		const rows = new Map<string, { body: unknown; fetchedAt: string }>();
		const cache = { get: async (k: string) => rows.get(k) ?? null, put: async (k: string, body: unknown) => void rows.set(k, { body: structuredClone(body), fetchedAt: new Date(t).toISOString() }) };
		const { fetchFn } = fakeUmami(3);
		let broken = true;
		const days: string[] = [];
		const umami = (async (url: string | URL | Request, init?: RequestInit) => {
			const u = new URL(String(url));
			if (/\/event-data$/.test(u.pathname) && u.searchParams.get('event') === 'iap_result') {
				const past = Number(u.searchParams.get('endAt')) < t - 1;
				if (past) days.push(`${u.pathname} ${u.searchParams.get('startAt')}`);
				if (past && broken) return new Response('{}', { status: 500 });
			}
			return fetchFn(url, init);
		}) as typeof fetch;
		const ask = () => statsHandler({ env: ENV, isAdmin, cache, fetch: umami, now: () => new Date(t) })(post({ action: 'overview' }));
		await ask();
		expect(days.length).toBeGreaterThan(20);
		// The days that failed are asked again at the next reading, then kept.
		broken = false;
		t += 80 * 60_000;
		days.length = 0;
		await ask();
		expect(days.length).toBeGreaterThan(20);
		t += 80 * 60_000;
		days.length = 0;
		await ask();
		expect(days).toEqual([]);
		// The next day: the one that just ended only, per app.
		t += 24 * 3_600_000;
		await ask();
		expect(new Set(days.map((d) => d.split(' ')[1])).size).toBe(1);
	});

	it('an app too slow for any one call gets further at each call, then shows (Pétanque Game, 15-12-2026)', async () => {
		const { fetchFn } = fakeUmami(3);
		// The worker stops at 150 s: here after 30 of Pétanque Game's Umami answers, and every read still running dies
		// with it. Its whole read needs more than that.
		let call = 0, answered = 0;
		const ALLOWED = 30;
		const cut = (async (url: string | URL | Request, init?: RequestInit) => {
			if (!/\/websites\/w-pg\//.test(String(url))) return fetchFn(url, init);
			const mine = call;
			if (answered >= ALLOWED || mine !== call) return new Promise<Response>(() => {});
			answered++;
			return fetchFn(url, init);
		}) as typeof fetch;
		const cache = fakeCache();
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: cut, now: () => NOW, defer: () => {}, overviewBudgetMs: 30 });
		let body: Overview | null = null;
		let calls = 0;
		for (; calls < 8; calls++) {
			call++;
			answered = 0;
			body = await (await handle(post({ action: 'overview' }))).json() as Overview;
			if (!body.pending) break;
		}
		expect(calls).toBeGreaterThan(0);
		expect(body?.pending).toBeUndefined();
		expect(body?.apps.map((a) => a.name)).toEqual(['Pétanque Game', 'Pétanque Meet']);
		const pg = body?.apps.find((a) => a.id === 'w-pg');
		expect(pg?.gameDays?.days).toHaveLength(GAME_DAYS);
		expect(pg?.purchases.results).toEqual([{ key: 'ok', count: 2 }, { key: 'cancel', count: 1 }]);
		expect(pg?.periods.d7?.visitors).toBe(70);
	});

	it('writes every cache key in a form admin_stats_cache takes, and logs a write it refused (15-12-2026)', async () => {
		for (const key of [CACHE_KEY, 'db', `${APP_KEY}0b2f3c3e-1d4a-4c7e-9a52-6a1d5b7f2e10`, 'overview-part:0b2f3c3e-1d4a-4c7e-9a52-6a1d5b7f2e10:sign_in outcomes', 'versions:x:7']) {
			expect(cacheSlot(key)).toMatch(/^[a-z0-9_-]{1,40}$/);
		}
		expect(cacheSlot('versions:x:7')).not.toBe(cacheSlot('versions:x:3'));
		const { fetchFn } = fakeUmami(3);
		const lines: string[] = [];
		const refusing = { get: async () => null, put: async () => { throw new Error('violates check constraint'); } };
		await statsHandler({ env: ENV, isAdmin, cache: refusing, fetch: fetchFn, now: () => NOW, log: (l) => lines.push(l) })(post({ action: 'overview' }));
		expect(lines).toContainEqual(expect.stringMatching(/^stats-admin cache write failed \(k-[0-9a-f]{16}\): violates check constraint$/));
	});

	it('keeps the parts an hour and each past day of duels a day: a new read asks Umami for today only', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const cache = fakeCache();
		let now = NOW;
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => now });
		const dayReads = (from: number) => calls.slice(from).filter((c) => /w-pg\/event-data\/values/.test(c) && /event=match_start/.test(c) && /propertyName=mode/.test(c)).length;
		await handle(post({ action: 'overview' }));
		// The 28 days, and the 28-day total of the base figures.
		expect(dayReads(0)).toBe(GAME_DAYS + 1);
		// The app is read again after 10 minutes, but its parts are kept an hour.
		let before = calls.length;
		now = new Date(NOW.getTime() + 11 * 60_000);
		await handle(post({ action: 'overview' }));
		expect(dayReads(before)).toBe(0);
		// Past the hour and this app's spread: today, and the base figures' 28-day total.
		before = calls.length;
		now = new Date(NOW.getTime() + (61 + partSpread('w-pg')) * 60_000);
		const body = await (await handle(post({ action: 'overview' }))).json() as Overview;
		expect(dayReads(before)).toBe(2);
		expect(body.apps.find((a) => a.id === 'w-pg')?.gameDays?.days).toHaveLength(GAME_DAYS);
	});

	it('spreads each app\'s part expiry and dues every answer before the worker\'s 150 s (546, 16-12-2026)', () => {
		const spreads = ['w-pg', 'w-meet', 'w-scan', 'w-dg', 'w-nino', 'w-site'].map(partSpread);
		expect(spreads.every((m) => m >= 0 && m < PART_SPREAD_MINUTES)).toBe(true);
		expect(new Set(spreads).size).toBeGreaterThan(1);
		expect(partSpread('w-pg')).toBe(partSpread('w-pg'));
		// A request arriving 40 s after the worker booted has 90 s left, not the overview's own 100.
		expect(wallLeft(1_040_000, 1_000_000)).toBe(WALL_MS - WALL_MARGIN_MS - 40_000);
		expect(wallLeft(1_140_000, 1_000_000)).toBeLessThan(0);
	});

	it('logs the time of each part of each app, and no figure', async () => {
		const { fetchFn } = fakeUmami(3);
		const lines: string[] = [];
		await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW, log: (l) => lines.push(l) })(post({ action: 'overview' }));
		expect(lines.length).toBeGreaterThan(0);
		expect(lines.every((l) => /^stats-admin part (Pétanque Game|Pétanque Meet) [a-z_ ]+: \d+ ms$/.test(l))).toBe(true);
		expect(lines).toContainEqual(expect.stringMatching(/^stats-admin part Pétanque Game duels: \d+ ms$/));
		expect(lines).toContainEqual(expect.stringMatching(/^stats-admin part Pétanque Meet figures: \d+ ms$/));
	});

	it('shows an app without its sign-in results while they are still read, and with them at the next call (15-12-2026)', async () => {
		const { fetchFn } = fakeUmami(3);
		let release = () => {};
		const held = new Promise<void>((r) => { release = r; });
		// Pétanque Game's sign-in list hangs, as it did past a whole call.
		const slow = (async (url: string | URL | Request, init?: RequestInit) => {
			const u = new URL(String(url));
			if (/\/websites\/w-pg\/(event-data|events)$/.test(u.pathname.replace(/^\/api/, '')) && u.searchParams.get('event') === 'sign_in') await held;
			return fetchFn(url, init);
		}) as typeof fetch;
		const cache = fakeCache();
		const deferred: Promise<unknown>[] = [];
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: slow, now: () => NOW, defer: (p) => deferred.push(p), overviewBudgetMs: 200 });
		const first = await (await handle(post({ action: 'overview' }))).json() as Overview;
		expect(first.pending).toBeUndefined();
		const pg = first.apps.find((a) => a.id === 'w-pg');
		expect(pg?.reading).toEqual(['signIn']);
		expect(pg?.signIn.outcomes).toBeNull();
		expect(pg?.signIn.providers?.[0]).toEqual({ key: 'google', count: 4 });
		expect(pg?.purchases.outcomes).toBeTruthy();
		expect(deferred).toHaveLength(1);
		expect(cache.rows.has(CACHE_KEY)).toBe(false);
		expect(cache.rows.has(cacheSlot(`${APP_KEY}w-pg`))).toBe(false);
		release();
		await deferred[0];
		const second = await (await handle(post({ action: 'overview' }))).json() as Overview;
		const done = second.apps.find((a) => a.id === 'w-pg');
		expect(done?.reading).toBeUndefined();
		expect(done?.signIn.outcomes).toBeTruthy();
		expect(cache.rows.has(CACHE_KEY)).toBe(true);
	});

	it('refresh reads each app again, but not one read within the last minute', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const cache = fakeCache();
		let now = NOW;
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => now });
		await handle(post({ action: 'overview' }));
		const reads = (from: number) => calls.slice(from).filter((c) => /\/websites\/w-/.test(c)).length;
		let before = calls.length;
		now = new Date(NOW.getTime() + 30_000);
		await handle(post({ action: 'overview', refresh: true }));
		expect(reads(before)).toBe(0);
		before = calls.length;
		now = new Date(NOW.getTime() + 2 * 60_000);
		await handle(post({ action: 'overview', refresh: true }));
		expect(reads(before)).toBeGreaterThan(0);
	});

	it.each([2, 3] as const)('reads the websites of the teams the user is in, once each (Umami v%i)', async (version) => {
		const { fetchFn, calls } = fakeUmami(version, { inTeam: true });
		const res = await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }));
		const body = await res.json() as Overview;
		expect(body.apps.map((a) => a.name)).toEqual(['Pétanque Game', 'Pétanque Meet']);
		expect(calls.filter((c) => c.startsWith('GET /teams/t-ludiven/websites'))).toHaveLength(1);
	});

	it('reads the 7 days before the last 7, for the week’s trend', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }));
		const DAY = 86_400_000, t = NOW.getTime();
		expect(calls).toContain(`GET /websites/w-pg/stats?startAt=${t - 14 * DAY}&endAt=${t - 7 * DAY}`);
	});

	it('counts the visitors of an app that sends events only from the session stats', async () => {
		const { fetchFn } = fakeUmami(3, { eventsOnly: true });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		expect(body.apps[0].periods.d7).toEqual({ visitors: 350, visits: 420, pageviews: 280 });
	});

	it('names what Umami refused, with its reason', async () => {
		const { fetchFn } = fakeUmami(3, { fail: /metrics\?.*type=event/ });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		expect(body.apps[0].errors.find((e) => e.startsWith('events:'))).toMatch(/^events: Umami GET \/websites\/w-(pg|meet)\/metrics: 500$/);
	});

	it('still answers when the cache table fails', async () => {
		const { fetchFn } = fakeUmami(3);
		const res = await statsHandler({ env: ENV, isAdmin, cache: fakeCache(true), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }));
		expect(res.status).toBe(200);
	});

	it('names a failed call and keeps the rest', async () => {
		const { fetchFn } = fakeUmami(3, { fail: /w-pg\/event-data\/values.*house_ad_tap/ });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		const pg = body.apps.find((a) => a.id === 'w-pg')!;
		expect(pg.ads).toBeNull();
		expect(pg.errors).toEqual(['house_ad_tap.ad: Umami GET /websites/w-pg/event-data/values: 500']);
		expect(pg.periods.d28?.visitors).toBe(280);
	});

	it('splits each product and provider by outcome, and breaks the failures down by reason, platform and build', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		const pg = body.apps.find((a) => a.id === 'w-pg')!;
		// Up to 1.0.14, Pétanque Game's fail also covers a closed sheet; from 1.0.15 (beta included) it is a failure;
		// an event without a version stays a failure.
		expect(pg.signIn.outcomes?.split).toEqual([
			{ key: 'google', ok: 1, fail: 3, mixed: 2, cancel: 0, later: 1, other: 0, again: 1 },
			{ key: 'apple', ok: 0, fail: 1, mixed: 1, cancel: 1, later: 0, other: 0, again: 0 },
		]);
		expect(pg.signIn.outcomes?.failures).toEqual([
			{ key: 'google', outcome: 'fail', reason: 'native:12500', platform: 'android', build: 'store', version: '1.0.16', count: 2 },
			{ key: 'google', outcome: 'mixed', reason: '', platform: 'android', build: 'store', version: '1.0.14', count: 2 },
			{ key: 'apple', outcome: 'fail', reason: 'no_session', platform: 'ios', build: 'beta', version: '1.0.15', count: 1 },
			{ key: 'apple', outcome: 'mixed', reason: '', platform: 'ios', build: 'store', version: '1.0.8', count: 1 },
			{ key: 'google', outcome: 'fail', reason: 'native:12500', platform: 'android', build: 'dev', version: '?', count: 1 },
		]);
		expect(pg.signIn.outcomes).toMatchObject({ read: 10, total: 10, partial: false });
		// iap_tap is not a purchase outcome.
		expect(pg.purchases.outcomes?.split.find((s) => s.key === 'no_ads')).toEqual({ key: 'no_ads', ok: 1, fail: 0, mixed: 0, cancel: 1, later: 0, other: 0, again: 0 });
		expect(pg.purchases.outcomes?.read).toBe(5);
		// No hostname leaves the function, only the build's kind.
		expect(JSON.stringify(pg.signIn.outcomes)).not.toMatch(/ludivenstudio|s-x|e-2026/);
		// Meet's list is empty: nothing to split, and no failure to look up in the event list.
		expect(body.apps.find((a) => a.id === 'w-meet')!.signIn.outcomes).toEqual({ split: [], failures: [], cancels: [], read: 0, total: 0, partial: false });
		expect(calls.some((c) => c.includes('w-meet/events?') && c.includes('event=sign_in'))).toBe(false);
	});

	it('counts a store\'s « UserCancelled » as a cancel, and lists the cancels by reason', async () => {
		const { fetchFn } = fakeUmami(3);
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		const o = body.apps.find((a) => a.id === 'w-meet')!.purchases.outcomes!;
		expect(o.split.find((s) => s.key === 'full')).toMatchObject({ ok: 1, fail: 1, cancel: 1 });
		expect(o.split.find((s) => s.key === 'hearts')).toMatchObject({ ok: 1, cancel: 2 });
		expect(o.failures).toEqual([{ key: 'full', outcome: 'fail', reason: 'product_unavailable', platform: '?', build: 'store', version: '1.1.4', count: 1 }]);
		expect(o.cancels?.map((c) => [c.key, c.reason, c.version])).toEqual([['full', 'usercancelled', '1.1.4'], ['hearts', 'store_sheet', '1.1.6'], ['hearts', 'our_wait', '1.1.6']]);
	});

	it('reads a version from its first three numbers, and compares them as numbers', () => {
		expect(['1.0.14', '1.0.15-beta3', '1.0.14 (114)', ' 2.10.0', 'v1.0', '', undefined].map(baseVersion)).toEqual(['1.0.14', '1.0.15', '1.0.14', '2.10.0', null, null, null]);
		expect(versionAtMost('1.0.8', '1.0.14')).toBe(true);
		expect(versionAtMost('1.0.14', '1.0.14')).toBe(true);
		expect(versionAtMost('1.0.15', '1.0.14')).toBe(false);
		expect(versionAtMost('1.1.0', '1.0.17')).toBe(false);
		expect(NO_CANCEL['com.ludivenstudio.petanquegame']).toEqual({ sign_in: '1.0.14', iap_result: '1.0.17' });
	});

	it('names the outcomes of the apps in plain kinds, and the build from its hostname', () => {
		expect(['ok', 'success', 'FAIL', 'failed', 'error', 'cancel', 'canceled', 'cancelled', 'later', 'pending', undefined].map(outcomeOf))
			.toEqual(['ok', 'ok', 'fail', 'fail', 'fail', 'cancel', 'cancel', 'cancel', 'later', 'other', 'other']);
		expect(buildOf('com.ludivenstudio.petanquegame')).toBe('store');
		expect(buildOf('com.ludivenstudio.petanquegame.dev')).toBe('dev');
		expect(buildOf('com.ludivenstudio.petanquegame.beta')).toBe('beta');
		expect(buildOf('com.ludivenstudio.petanquegame', '1.0.15-beta3')).toBe('beta');
		expect(buildOf(undefined)).toBe('?');
	});

	it('asks the pages after the first five at a time, and keeps every event and its platform (Pétanque Game sign-ins, 15-12-2026)', async () => {
		const total = OUTCOME_PAGE * 11 + 30;
		const at = (i: number) => new Date(NOW.getTime() - i * 60_000).toISOString();
		const all = Array.from({ length: total }, (_, i) => iap(at(i), { provider: 'google', result: i % 2 ? 'ok' : 'fail' }, 'sign_in'));
		const listed = all.map((e) => ({ id: e.eventId, hostname: 'com.ludivenstudio.petanquegame', os: 'iOS' }));
		let open = 0, most = 0;
		const asked: string[] = [];
		const u = {
			get: async (path: string) => {
				asked.push(path);
				open++;
				most = Math.max(most, open);
				await new Promise((r) => setTimeout(r, 5));
				open--;
				const q = new URLSearchParams(path.split('?')[1]);
				const size = Number(q.get('pageSize')), page = Number(q.get('page'));
				const list = path.includes('/event-data?') ? all : listed;
				return { data: list.slice((page - 1) * size, page * size), count: total };
			},
		};
		const out = await readOutcomes(u, 'w', { startAt: 0, endAt: 1 }, 'sign_in', 'provider');
		expect(most).toBe(OUTCOME_BATCH);
		expect(out).toMatchObject({ read: total, total, partial: false });
		expect(out.split).toEqual([{ key: 'google', ok: total / 2, fail: total / 2, mixed: 0, cancel: 0, later: 0, other: 0, again: 0 }]);
		expect(out.failures).toEqual([{ key: 'google', outcome: 'fail', reason: '', platform: 'ios', build: 'store', version: '?', count: total / 2 }]);
		expect(asked.filter((a) => a.includes('/event-data?'))).toHaveLength(12);
		expect(asked.filter((a) => a.includes('/events?'))).toHaveLength(12);
	});

	it('reads 28 days one day at a time, keeps each past day, and reads only today again (Pétanque Game sign-ins, 15-12-2026)', async () => {
		const DAY = 86_400_000;
		// Three sign-ins a day over 40 days, one of them failed; the oldest 12 days fall outside.
		const all = Array.from({ length: 120 }, (_, i) => iap(new Date(NOW.getTime() - Math.floor(i / 3) * DAY - (i % 3) * 3_600_000).toISOString(), { provider: 'google', result: i % 3 ? 'ok' : 'fail' }, 'sign_in'));
		const asked: { startAt: number; endAt: number }[] = [];
		const u = {
			get: async (path: string) => {
				const q = new URLSearchParams(path.split('?')[1]);
				const startAt = Number(q.get('startAt')), endAt = Number(q.get('endAt'));
				if (path.includes('/event-data?')) asked.push({ startAt, endAt });
				const inside = all.filter((e) => { const at = Date.parse(e.eventProperties[0].createdAt); return at >= startAt && at <= endAt; });
				return path.includes('/event-data?') ? { data: inside, count: inside.length } : { data: [], count: 0 };
			},
		};
		const kept = new Map<string, { value: unknown; errors: string[] }>();
		const dayPart = async (name: string, run: (errors: string[]) => Promise<unknown>) => {
			if (!kept.has(name)) kept.set(name, { value: await run([]), errors: [] });
			return kept.get(name)!;
		};
		const errors: string[] = [];
		const end = NOW.getTime();
		const out = await readOutcomesByDay(u, 'w', end, 'sign_in', 'provider', {}, dayPart, errors);
		const today = Math.floor(end / DAY) * DAY;
		const counted = all.filter((e) => Date.parse(e.eventProperties[0].createdAt) >= today - (OUTCOME_DAYS - 1) * DAY).length;
		expect(errors).toEqual([]);
		expect(asked).toHaveLength(OUTCOME_DAYS);
		expect(asked.every((r) => r.endAt - r.startAt <= DAY)).toBe(true);
		expect(out).toMatchObject({ read: counted, total: counted, partial: false });
		expect(out!.split[0]).toMatchObject({ key: 'google', ok: counted - counted / 3, fail: counted / 3 });
		expect(kept.size).toBe(OUTCOME_DAYS - 1);
		asked.length = 0;
		await readOutcomesByDay(u, 'w', end + 60_000, 'sign_in', 'provider', {}, dayPart, errors);
		expect(asked).toEqual([{ startAt: today, endAt: end + 60_000 }]);
	});

	it('stops at its page limit and says the count is partial; a failure without its event row is of unknown platform', async () => {
		const total = OUTCOME_PAGE * OUTCOME_PAGES + 50;
		const at = (i: number) => new Date(NOW.getTime() - i * 60_000).toISOString();
		const all = Array.from({ length: total }, (_, i) => iap(at(i), { provider: 'google', result: i % 2 ? 'ok' : 'fail' }, 'sign_in'));
		const asked: string[] = [];
		const u = {
			get: async (path: string) => {
				asked.push(path);
				const q = new URLSearchParams(path.split('?')[1]);
				const size = Number(q.get('pageSize')), page = Number(q.get('page'));
				const slice = all.slice((page - 1) * size, page * size);
				return path.includes('/event-data?') ? { data: slice, count: total } : { data: [], count: total };
			},
		};
		const out = await readOutcomes(u, 'w', { startAt: 0, endAt: 1 }, 'sign_in', 'provider');
		expect(out).toMatchObject({ read: OUTCOME_PAGE * OUTCOME_PAGES, total, partial: true });
		expect(out.split).toEqual([{ key: 'google', ok: 1000, fail: 1000, mixed: 0, cancel: 0, later: 0, other: 0, again: 0 }]);
		expect(out.failures).toEqual([{ key: 'google', outcome: 'fail', reason: '', platform: '?', build: '?', version: '?', count: 1000 }]);
		expect(asked.filter((a) => a.includes('/event-data?'))).toHaveLength(OUTCOME_PAGES);
		// An empty event list ends the lookup at its first page.
		expect(asked.filter((a) => a.includes('/events?'))).toHaveLength(1);
	});

	it('reads the ad consent answers and launch states, per platform through the OS filter', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		const pg = body.apps.find((a) => a.id === 'w-pg')!;
		expect(pg.errors).toEqual([]);
		expect(pg.consent?.answers).toEqual([{ key: 'yes', count: 30 }, { key: 'no', count: 10 }]);
		expect(pg.consent?.opens?.find((c) => c.key === 'unasked')?.count).toBe(30);
		expect(pg.consent?.platforms).toEqual([
			{ platform: 'android', visitors: 40, answers: [{ key: 'yes', count: 20 }, { key: 'no', count: 8 }], opens: [{ key: 'yes', count: 70 }, { key: 'unasked', count: 20 }, { key: 'no', count: 15 }] },
			{ platform: 'ios', visitors: 20, answers: [{ key: 'yes', count: 10 }, { key: 'no', count: 2 }], opens: [{ key: 'yes', count: 30 }, { key: 'unasked', count: 10 }, { key: 'no', count: 5 }] },
		]);
		expect(calls.some((c) => c.includes('/w-pg/event-data/values') && c.includes('os=Android+OS') && c.includes('event=ad_consent'))).toBe(true);
		// An app without either event: nothing per platform, and no call per OS.
		const meet = body.apps.find((a) => a.id === 'w-meet')!;
		expect(meet.consent).toEqual({ answers: [], opens: [], platforms: null });
		expect(calls.some((c) => c.includes('/w-meet/event-data/values') && c.includes('os='))).toBe(false);
	});

	it('drops the platform split when Umami ignores the OS filter, and says so', async () => {
		const { fetchFn } = fakeUmami(3, { osIgnored: true });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		const pg = body.apps.find((a) => a.id === 'w-pg')!;
		expect(pg.consent?.answers).toEqual([{ key: 'yes', count: 30 }, { key: 'no', count: 10 }]);
		expect(pg.consent?.platforms).toBeNull();
		expect(pg.errors).toEqual(['consent per platform: Umami did not filter by OS']);
	});

	it('keeps the totals when a per-platform read fails', async () => {
		const { fetchFn } = fakeUmami(3, { fail: /w-pg\/event-data\/values.*os=iOS/ });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }))).json() as Overview;
		const pg = body.apps.find((a) => a.id === 'w-pg')!;
		expect(pg.consent?.answers?.length).toBe(2);
		expect(pg.consent?.platforms).toBeNull();
		expect(pg.errors.every((e) => e.includes('(iOS)'))).toBe(true);
	});

	it('names the platform of the OS the apps send', () => {
		expect(['Android OS', 'Android', 'iOS', 'iPadOS', 'Windows 10', 'Mac OS', ''].map(osPlatform)).toEqual(['android', 'android', 'ios', 'ios', null, null, null]);
	});

	it('sends no secret to the page and says 502 when Umami refuses the login', async () => {
		const { fetchFn } = fakeUmami(3, { loginFails: true });
		const res = await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'overview' }));
		expect(res.status).toBe(502);
		expect(await res.text()).not.toContain('pw');
	});

	it('lets Raphaël only, and checks its setup first', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const handle = statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW });
		expect((await handle(post({ action: 'overview' }, 'someone-else'))).status).toBe(403);
		expect((await handle(new Request('https://fn.example/', { method: 'GET' }))).status).toBe(405);
		const leave = await handle(new Request('https://fn.example/', { method: 'OPTIONS' }));
		expect(leave.status).toBe(204);
		expect(Number(leave.headers.get('Access-Control-Max-Age'))).toBeGreaterThanOrEqual(3600);
		expect((await handle(post({ action: 'drop' }))).status).toBe(400);
		expect((await handle(new Request('https://fn.example/', { method: 'POST', headers: { Authorization: 'Bearer raph-jwt' }, body: '{not json' }))).status).toBe(400);
		const throwing = statsHandler({ env: ENV, isAdmin: async () => { throw new Error('auth down'); }, cache: fakeCache(), fetch: fetchFn });
		expect((await throwing(post({ action: 'overview' }))).status).toBe(403);
		const bare = statsHandler({ env: { ...ENV, UMAMI_PASSWORD: '' }, isAdmin, cache: fakeCache(), fetch: fetchFn });
		expect((await bare(post({ action: 'overview' }))).status).toBe(503);
		expect(calls).toEqual([]);
	});
});

describe('the daily totals before Umami', () => {
	const SITE = '11111111-1111-4111-8111-111111111111';
	const env = { TOTALS_URL: 'https://t.example/fn/umami-totals/', TOTALS_KEY: 'k' };
	const asked: string[] = [];
	const umamiOnly = { get: async (path: string) => { asked.push(`umami ${path.split('?')[0].slice(47)}`); return 'umami'; } };
	const totals = (answer: () => Response | Promise<Response>) => (async (url: string | URL | Request, init?: RequestInit) => {
		asked.push(`totals ${new Headers(init?.headers).get('x-totals-key')} ${String(url).split('?')[0].replace(`https://t.example/fn/umami-totals/websites/${SITE}`, '')}`);
		return answer();
	}) as typeof fetch;
	const values = `/websites/${SITE}/event-data/values?startAt=1&endAt=2`;

	it('asks them for what they hold, and Umami for the rest', async () => {
		asked.length = 0;
		const u = withTotals(umamiOnly, env, totals(() => Response.json('totals')));
		expect(await u.get(values)).toBe('totals');
		expect(await u.get(`/websites/${SITE}/metrics?type=event&startAt=1`)).toBe('totals');
		expect(await u.get(`/websites/${SITE}/metrics?type=os&startAt=1`)).toBe('umami');
		expect(await u.get(`/websites/${SITE}/event-data?startAt=1`)).toBe('umami');
		expect(await u.get('/websites?includeTeams=true')).toBe('umami');
		expect(asked[0]).toBe('totals k /event-data/values');
		expect(asked).toHaveLength(5);
	});

	it('falls back on Umami, and leaves them alone once down', async () => {
		const no = withTotals(umamiOnly, env, totals(() => Response.json({}, { status: 422 })));
		for (let i = 0; i < 5; i++) expect(await no.get(values)).toBe('umami');
		asked.length = 0;
		const lines: string[] = [];
		const dead = withTotals(umamiOnly, env, totals(() => { throw new TypeError('no route'); }), (l) => lines.push(l));
		for (let i = 0; i < 6; i++) expect(await dead.get(values)).toBe('umami');
		expect(asked.filter((a) => a.startsWith('totals'))).toHaveLength(3);
		expect(lines).toEqual(['stats-admin totals left alone: TypeError']);
	});

	it('changes nothing without their address and key', () => {
		expect(withTotals(umamiOnly, { TOTALS_URL: 'https://t.example' }, fetch)).toBe(umamiOnly);
	});
});

describe('the token look before auth', () => {
	const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	const jwt = (claims: unknown) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.c2ln`;
	const now = Date.UTC(2026, 11, 8);
	const later = now / 1000 + 3600;

	it("sends only the admin's live token on to Supabase", () => {
		expect(adminJwtLook(jwt({ sub: 'raph', exp: later }), { id: 'raph' }, now)).toBe('check');
		expect(adminJwtLook(jwt({ sub: 'raph', exp: now / 1000 - 1 }), { id: 'raph' }, now)).toBe('expired');
		expect(adminJwtLook(jwt({ sub: 'raph' }), { id: 'raph' }, now)).toBe('expired');
	});

	it('refuses strangers and garbage without a network call', () => {
		for (const bad of ['', 'abc', 'a.b', 'a.b.c.d', 'a.$$$.c', `x.${b64('not json')}x.y`, jwt({ sub: 'eve', exp: later }), jwt(null), jwt([1])])
			expect(adminJwtLook(bad, { id: 'raph' }, now)).toBe('other');
		expect(adminJwtLook(jwt({ sub: 'raph', exp: later }), { id: '' }, now)).toBe('other');
		expect(adminJwtLook(jwt({ sub: 'raph', exp: later }), {}, now)).toBe('other');
		expect(adminJwtLook(null, { id: 'raph' }, now)).toBe('other');
	});

	it('sends on a token with the admin address too, whatever its id: an account remade keeps its owner', () => {
		const admin = { id: 'raph', email: 'Boss@Example.com ' };
		expect(adminJwtLook(jwt({ sub: 'new', email: 'boss@example.com', exp: later }), admin, now)).toBe('check');
		expect(adminJwtLook(jwt({ sub: 'raph', email: 'other@example.com', exp: later }), admin, now)).toBe('check');
		for (const claims of [{ sub: 'new', email: 'other@example.com' }, { sub: 'new' }, { sub: 'new', email: '' }, { sub: 'new', email: ['boss@example.com'] }])
			expect(adminJwtLook(jwt({ ...claims, exp: later }), admin, now)).toBe('other');
		expect(adminJwtLook(jwt({ sub: 'new', email: '', exp: later }), { id: 'raph', email: '' }, now)).toBe('other');
	});

	it('knows the admin by the id, or by an address Google itself verified', () => {
		const admin = { id: 'raph', email: 'boss@example.com' };
		const google = (data: unknown, provider = 'google') => ({ id: 'new', identities: [{ provider, identity_data: data }] });
		expect(isAdminUser({ id: 'raph' }, admin)).toBe(true);
		expect(isAdminUser(google({ email: 'Boss@example.com', email_verified: true }), admin)).toBe(true);
		for (const no of [
			google({ email: 'boss@example.com', email_verified: false }), google({ email: 'boss@example.com' }), google({ email: 'boss@example.com', email_verified: 'true' }),
			google({ email: 'boss@example.com', email_verified: true }, 'email'), google({ email: 'boss@example.com', email_verified: true }, 'apple'),
			google({ email: 'eve@example.com', email_verified: true }), google(null),
			{ id: 'new', email: 'boss@example.com', user_metadata: { email: 'boss@example.com', email_verified: true } }, { id: 'new', identities: 'x' }, null, undefined,
		]) expect(isAdminUser(no, admin)).toBe(false);
		for (const unset of [{}, { id: '', email: '' }, { id: ' ', email: ' ' }]) {
			expect(isAdminUser({ id: '' }, unset)).toBe(false);
			expect(isAdminUser(google({ email: '', email_verified: true }), unset)).toBe(false);
		}
	});
});

describe('the board action', () => {
	const ROWS = [
		{ app: 'scan', data: { name: 'Pétanque Scan', order: 2, play_prod: '1.2.15 (102015)', ios: '1.2.15', waits: ['Build iOS 1.2.16'] }, updated_at: '2026-11-22T10:00:00Z' },
		{ app: 'meet', data: { name: 'Pétanque Meet', order: 1, main: 'abc1234', waits: 'Déployer la 1.1.2 | Build iOS' }, updated_at: '2026-11-22T09:00:00Z' },
		{ app: 'odd', data: { order: 'x', name: 7, play_prod: { html: '<b>' }, waits: [3, '', ' ok '], token: 'secret' }, updated_at: 5 },
		{ app: 'bad', data: ['not', 'an', 'object'], updated_at: '' },
		null,
	] as unknown as BoardRow[];

	it('lists the apps in the board order, text fields only', () => {
		const b = readBoard(ROWS, NOW);
		expect(b.generatedAt).toBe(NOW.toISOString());
		expect(b.apps.map((a) => a.app)).toEqual(['meet', 'scan', 'odd']);
		expect(b.apps[0]).toEqual({ app: 'meet', name: 'Pétanque Meet', order: 1, play_prod: '', play_test: '', ios: '', beta: '', main: 'abc1234', waits: ['Déployer la 1.1.2', 'Build iOS'], updatedAt: '2026-11-22T09:00:00Z' });
		const odd = b.apps[2];
		expect([odd.name, odd.order, odd.play_prod, odd.waits, odd.updatedAt]).toEqual(['odd', 999, '', ['ok'], null]);
		expect(Object.keys(odd)).not.toContain('token');
		expect(readBoard('nope', NOW).apps).toEqual([]);
	});

	it('serves the board to Raphaël only, without Umami', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const board = { list: async () => ROWS };
		const handle = statsHandler({ env: { PROMO_ADMIN_USER_ID: 'raph' }, isAdmin, cache: fakeCache(), board, fetch: fetchFn, now: () => NOW });
		const res = await handle(post({ action: 'board' }));
		expect(res.status).toBe(200);
		expect(((await res.json()) as Board).apps).toHaveLength(3);
		expect((await handle(post({ action: 'board' }, 'someone-else'))).status).toBe(403);
		// Overview still needs Umami's secrets.
		expect((await handle(post({ action: 'overview' }))).status).toBe(503);
		expect(calls).toEqual([]);
	});

	it('says when the board is missing or unreadable', async () => {
		const noBoard = statsHandler({ env: ENV, isAdmin, cache: fakeCache() });
		expect((await noBoard(post({ action: 'board' }))).status).toBe(503);
		const broken = statsHandler({ env: ENV, isAdmin, cache: fakeCache(), board: { list: async () => { throw new Error('relation "studio_board" does not exist'); } } });
		const res = await broken(post({ action: 'board' }));
		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({ error: 'board not readable' });
		const noAdmin = statsHandler({ env: { ...ENV, PROMO_ADMIN_USER_ID: '' }, isAdmin, cache: fakeCache(), board: { list: async () => ROWS } });
		expect((await noAdmin(post({ action: 'board' }))).status).toBe(503);
	});
});

/** A fake LevelPlay: the auth endpoint and the report, paged by resultsPerPage. */
function fakeLevelPlay(rows: Record<string, unknown>[], opts: { authFails?: boolean; quoted?: boolean; pageSize?: number; refuse?: RegExp; status?: number; body?: unknown; noTotal?: boolean } = {}) {
	const calls: string[] = [];
	const fetchFn = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
		const u = new URL(String(url));
		calls.push(`${u.pathname}${u.search}`);
		const h = (init.headers ?? {}) as Record<string, string>;
		if (u.pathname === '/partners/publisher/auth') {
			if (opts.authFails || h.secretkey !== 'sk' || h.refreshToken !== 'rt') return new Response('unauthorized', { status: 401 });
			return new Response(opts.quoted === false ? 'jwt-1' : '"jwt-1"', { status: 200 });
		}
		if (h.Authorization !== 'Bearer jwt-1') return new Response('{}', { status: 401 });
		if (opts.refuse?.test(u.searchParams.get('breakdowns') ?? '')) return new Response('{"error":"invalid breakdown"}', { status: 400 });
		if (opts.status) return new Response('{"error":"no"}', { status: opts.status });
		if (opts.body !== undefined) return new Response(JSON.stringify(opts.body), { status: 200 });
		const size = opts.pageSize ?? 5000;
		const page = Number(u.searchParams.get('page'));
		const slice = rows.slice((page - 1) * size, page * size);
		return new Response(JSON.stringify(opts.noTotal ? slice : { data: slice, page, pageSize: size, totalResults: rows.length }), { status: 200 });
	};
	return { fetchFn: fetchFn as typeof fetch, calls };
}

const LP_ENV = { PROMO_ADMIN_USER_ID: 'raph', LEVELPLAY_SECRET_KEY: 'sk', LEVELPLAY_REFRESH_TOKEN: 'rt' };
const REV_ROWS = [
	{ date: '2026-11-20', appKey: 'k-pg-a', appName: 'Pétanque Game', platform: 'Android', revenue: 1.5, impressions: 100 },
	{ date: '2026-11-20', appKey: 'k-pg-i', appName: 'Pétanque Game', platform: 'iOS', revenue: '0.25', impressions: 10 },
	{ date: '2026-11-02', appKey: 'k-pg-a', appName: 'Pétanque Game', platform: 'Android', revenue: 2, impressions: 150 },
	// 31 October: in the last 30 days, not in November.
	{ date: '2026-10-31', appKey: 'k-dg', appName: 'Dragon Gems Swipe', platform: 'Android', revenue: 4, impressions: 300 },
	// 20 October: before both.
	{ date: '2026-10-20', appKey: 'k-dg', appName: 'Dragon Gems Swipe', platform: 'Android', revenue: 9, impressions: 900 },
	{ revenue: 5 },
];

describe('the quotas action', () => {
	const ask = async (get: (k: string) => unknown) => {
		const res = await statsHandler({ env: { PROMO_ADMIN_USER_ID: 'raph' }, isAdmin: async () => true, cache: { get: get as never, put: () => undefined }, fetch: (() => { throw new Error('no source asked'); }) as unknown as typeof fetch })(
			new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify({ action: 'quotas' }) }));
		return [res.status, await res.json()];
	};

	it('gives the night’s reading as it is written, without asking anyone', async () => {
		const row = { taken_at: '2026-12-27T02:40:00Z', counters: [{ key: 'supabase.db_mb', group: 'supabase', source: 'auto', label: 'Database', value: 61, limit: 500, unit: 'MB', date: '2026-12-27', used_pct: 12.2, full_by: null, how: 'root@host' }] };
		const [status, body] = await ask((k) => (k === 'quotas' ? { body: row, fetchedAt: '2026-12-27T02:41:00Z' } : null));
		expect(status).toBe(200);
		expect(body).toMatchObject({ takenAt: '2026-12-27T02:40:00.000Z', counters: [{ key: 'supabase.db_mb', usedPct: 12.2 }] });
		expect(JSON.stringify(body)).not.toContain('root@');
	});

	it('says no reading yet, or not readable, rather than an empty page', async () => {
		expect(await ask(() => null)).toEqual([404, { error: 'no reading yet' }]);
		expect(await ask(() => ({ body: { nope: 1 }, fetchedAt: 'x' }))).toEqual([404, { error: 'no reading yet' }]);
		expect(await ask(() => { throw new Error('db down'); })).toEqual([502, { error: 'quotas not readable' }]);
	});
});

describe('the revenue action', () => {
	it('asks LevelPlay from the earlier of the month start and 29 days ago, to today (UTC)', () => {
		expect(revenueRange(NOW)).toEqual({ today: '2026-11-20', monthStart: '2026-11-01', from30: '2026-10-22', startDate: '2026-10-22' });
		expect(revenueRange(new Date('2026-12-31T23:00:00Z')).startDate).toBe('2026-12-01');
	});

	it('reads a row whatever the app field is called, and drops rows without a date', () => {
		expect(readRevenueRow({ date: '2026-11-20', app: 'Nino Rush', os: 'ios', revenue: 'x' })).toEqual({ date: '2026-11-20', key: '', name: 'Nino Rush', platform: 'ios', network: '', format: '', revenue: 0, impressions: 0 });
		expect(readRevenueRow({ date: '2026-11-20', appName: 'Nino Rush', networkName: 'unityAds', revenue: 1 })?.network).toBe('unityAds');
		expect(readRevenueRow({ revenue: 3 })).toBeNull();
		expect(readRevenueRow('nope')).toBeNull();
	});

	it('takes the first network field that is not blank (17-12-2026)', () => {
		expect(readRevenueRow({ date: '2026-12-17', appName: 'Nino Rush', networkName: '', adNetwork: 'unityAds', revenue: 2 })?.network).toBe('unityAds');
		expect(readRevenueRow({ date: '2026-12-17', appName: 'Nino Rush', networkName: '  ', network: 'AdMob', revenue: 2 })?.network).toBe('AdMob');
		expect(readRevenueRow({ date: '2026-12-17', appName: 'Nino Rush', networkName: '', revenue: 2 })?.network).toBe('');
	});

	it('makes no app card from rows read only for the kept history (17-12-2026)', () => {
		const now = new Date('2026-12-17T10:00:00Z');
		const rows = [
			{ date: '2026-11-02', appName: 'Old App', networkName: 'unityAds', revenue: 4 },
			{ date: '2026-12-16', appName: 'Nino Rush', networkName: 'unityAds', revenue: 1 },
		];
		const r = revenueSummary(rows, now);
		expect(r.apps.map((a) => a.name)).toEqual(['Nino Rush']);
		expect(r.total.networks).toEqual([{ network: 'unityAds', name: 'Unity Ads', month: 1, last30: 1 }]);
	});

	it('sums each app over its platforms, this month and the last 30 days, day by day', () => {
		const r = revenueSummary(REV_ROWS, NOW);
		expect([r.from, r.to, r.monthStart, r.currency]).toEqual(['2026-10-22', '2026-11-20', '2026-11-01', 'USD']);
		expect(r.total).toMatchObject({ month: 3.75, last30: 7.75 });
		expect(r.total.days).toHaveLength(30);
		const [dg, pg] = r.apps;
		expect([dg.name, dg.month, dg.last30, dg.impressions30]).toEqual(['Dragon Gems Swipe', 0, 4, 300]);
		expect([pg.name, pg.month, pg.last30, pg.keys]).toEqual(['Pétanque Game', 3.75, 3.75, ['k-pg-a', 'k-pg-i']]);
		// The platforms stop at yesterday (the 20th is LevelPlay's today, still partial).
		expect(pg.platforms).toEqual([{ platform: 'android', month: 2 }]);
		expect(pg.days.find((d) => d.date === '2026-11-20')?.revenue).toBe(1.75);
		expect(dg.days[0]).toEqual({ date: '2026-10-22', revenue: 0 });
		// Rows without a network fall under « ? ».
		expect(r.total.networks).toEqual([{ network: '?', name: '?', month: 3.75, last30: 7.75 }]);
	});

	it('splits each app and the total by ad network, Unity Ads apart, this month and the last 30 days', () => {
		const rows = [
			{ date: '2026-11-20', appName: 'Pétanque Game', platform: 'Android', networkName: 'unityAds', revenue: 0.4 },
			{ date: '2026-11-19', appName: 'Pétanque Game', platform: 'Android', networkName: 'ironSource', revenue: 0.6 },
			{ date: '2026-11-18', appName: 'Pétanque Game', platform: 'iOS', networkName: 'ironSourceExchange', revenue: 0.1 },
			// 31 October: in the 30 days only.
			{ date: '2026-10-31', appName: "Dragon's Gems", platform: 'Android', networkName: 'unityAds', revenue: 0.3 },
			{ date: '2026-11-05', appName: "Dragon's Gems", platform: 'Android', networkName: 'meta', revenue: 0.2 },
		];
		const r = revenueSummary(rows, NOW);
		expect(r.total.networks).toEqual([
			{ network: 'unityAds', name: 'Unity Ads', month: 0.4, last30: 0.7 },
			{ network: 'ironSource', name: 'ironSource Ads', month: 0.6, last30: 0.6 },
			{ network: 'meta', name: 'meta', month: 0.2, last30: 0.2 },
			{ network: 'ironSourceExchange', name: 'ironSource Ads', month: 0.1, last30: 0.1 },
		]);
		const dg = r.apps.find((a) => a.name === "Dragon's Gems")!;
		expect(dg.networks?.find((n) => n.network === 'unityAds')).toEqual({ network: 'unityAds', name: 'Unity Ads', month: 0, last30: 0.3 });
		expect([dg.month, dg.last30]).toEqual([0.2, 0.5]);
	});

	it('keeps one app whatever the accents, apostrophes or case of its name on each platform', () => {
		const rows = [
			{ date: '2026-11-20', appName: 'Pétanque Game (Android)', platform: 'Android', revenue: 1 },
			{ date: '2026-11-20', appName: 'Petanque game', platform: 'iOS', revenue: 2 },
			{ date: '2026-11-20', appName: "Dragon's Gems", platform: 'Android', revenue: 1 },
			{ date: '2026-11-20', appName: 'Dragons Gems', platform: 'iOS', revenue: 1 },
			{ date: '2026-11-20', appName: 'Dragon Gems Swipe', platform: 'Android', revenue: 0.5 },
			{ date: '2026-11-20', appName: 'Dragon Gems Swipe: Bijou', platform: 'iOS', revenue: 0.25 },
		];
		const r = revenueSummary(rows, NOW);
		expect(r.apps.map((a) => [a.name, a.month])).toEqual([['Pétanque Game', 3], ["Dragon's Gems", 2], ['Dragon Gems Swipe', 0.75]]);
		expect(revenueSummary(rows, new Date('2026-11-21T12:00:00Z')).apps[2].platforms.map((p) => p.platform).sort()).toEqual(['android', 'ios']);
	});

	it('keeps apart two apps that only share the part before a colon', () => {
		const rows = [
			{ date: '2026-11-20', appName: 'Studio: Jeu A', platform: 'Android', revenue: 1 },
			{ date: '2026-11-20', appName: 'Studio: Jeu B', platform: 'Android', revenue: 2 },
		];
		expect(revenueSummary(rows, NOW).apps.map((a) => [a.name, a.month])).toEqual([['Studio: Jeu B', 2], ['Studio: Jeu A', 1]]);
	});

	it('gets a token, reads every page, then serves the cache for 4 minutes', async () => {
		const { fetchFn, calls } = fakeLevelPlay(REV_ROWS, { pageSize: 2 });
		const cache = fakeCache();
		let now = NOW;
		const handle = statsHandler({ env: LP_ENV, isAdmin, cache, fetch: fetchFn, now: () => now });
		const res = await handle(post({ action: 'revenue' }));
		expect(res.status).toBe(200);
		const body = (await res.json()) as Revenue;
		expect([body.cached, body.total.last30]).toEqual([false, 7.75]);
		expect(calls[0]).toBe('/partners/publisher/auth');
		expect(calls.slice(1).map((c) => new URL(`https://x${c}`).searchParams.get('page'))).toEqual(['1', '2', '3']);
		const q = new URL(`https://x${calls[1]}`).searchParams;
		expect([q.get('startDate'), q.get('endDate'), q.get('breakdowns'), q.get('metrics')]).toEqual(['2026-10-22', '2026-11-20', 'date,app,platform,adNetwork,adFormat', 'revenue,impressions']);
		expect(cache.rows.has(REVENUE_KEY)).toBe(true);
		const again = (await (await handle(post({ action: 'revenue' }))).json()) as Revenue;
		expect(again.cached).toBe(true);
		expect(calls).toHaveLength(4);
		// « Actualiser » within a minute of the reading keeps the copy: a burst of clicks never reaches LevelPlay.
		expect(((await (await handle(post({ action: 'revenue', refresh: true }))).json()) as Revenue).cached).toBe(true);
		expect(calls).toHaveLength(4);
		now = new Date(NOW.getTime() + 60_000);
		await handle(post({ action: 'revenue', refresh: true }));
		expect(calls).toHaveLength(8);
		// The fake cache stamps every copy NOW.
		now = new Date(NOW.getTime() + 3 * 60_000);
		expect(((await (await handle(post({ action: 'revenue' }))).json()) as Revenue).cached).toBe(true);
		now = new Date(NOW.getTime() + 4 * 60_000);
		expect(((await (await handle(post({ action: 'revenue' }))).json()) as Revenue).cached).toBe(false);
	});

	it('takes an unquoted token too', async () => {
		const { fetchFn } = fakeLevelPlay(REV_ROWS, { quoted: false });
		const res = await statsHandler({ env: LP_ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }));
		expect(res.status).toBe(200);
	});

	it('says when the keys are missing or refused, and keeps others out', async () => {
		const { fetchFn, calls } = fakeLevelPlay(REV_ROWS, { authFails: true });
		const noKeys = statsHandler({ env: { PROMO_ADMIN_USER_ID: 'raph' }, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW });
		const missing = await noKeys(post({ action: 'revenue' }));
		expect([missing.status, await missing.json()]).toEqual([503, { error: 'revenue not configured' }]);
		expect(calls).toEqual([]);
		const handle = statsHandler({ env: LP_ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW });
		expect((await handle(post({ action: 'revenue' }, 'someone-else'))).status).toBe(403);
		const refused = await handle(post({ action: 'revenue' }));
		expect(refused.status).toBe(502);
		expect(await refused.json()).toEqual({ error: 'LevelPlay did not answer', detail: 'LevelPlay auth: 401' });
	});
});

describe('the purchases action', () => {
	it('reads a purchase that went through, of any kind, and nothing else', () => {
		const ok = { item: 'coins_s', result: 'ok', store: 'play', asked: 'yes' };
		expect(readPurchase(iap('2026-11-19T10:00:00Z', ok), 'Pétanque Game')).toMatchObject({ at: '2026-11-19T10:00:00.000Z', app: 'Pétanque Game', item: 'coins_s', store: 'play', later: false, kind: 'real' });
		expect(readPurchase(iap('2026-11-19T10:00:00Z', { ...ok, result: 'fail' }), 'x')).toBeNull();
		expect(readPurchase(iap('2026-11-19T10:00:00Z', ok, 'iap_tap'), 'x')).toBeNull();
		expect(readPurchase(iap('not a date', ok), 'x')).toBeNull();
		expect(readPurchase(null, 'x')).toBeNull();
		expect(readPurchase({ eventProperties: 'nope' }, 'x')).toBeNull();
		const odd = readPurchase(iap('2026-11-19T10:00:00Z', { result: 'OK', item: 'k'.repeat(99), asked: 'no' }), 'x');
		expect(odd).toMatchObject({ item: 'k'.repeat(40), store: '', later: true, kind: 'unchecked' });
	});

	it('tells real purchases from testers, promos, dev and beta builds', () => {
		const kind = (props: Record<string, string>, host?: string) => purchaseKind(new Map(Object.entries(props)), host);
		expect(kind({ store: 'play', test: 'no' })).toBe('real');
		expect(kind({ store: 'play' })).toBe('real');
		expect(kind({ store: 'appstore' })).toBe('unchecked');
		expect(kind({ store: 'appstore', test: 'unknown' })).toBe('unchecked');
		expect(kind({ store: 'play', test: 'yes' })).toBe('tester');
		expect(kind({ store: 'play', test: 'promo' })).toBe('promo');
		expect(kind({ store: 'play', test: 'dev' })).toBe('dev');
		expect(kind({ store: 'dev' })).toBe('dev');
		expect(kind({ store: 'play', test: 'no', build: 'dev' })).toBe('dev');
		expect(kind({ store: 'play', test: 'no' }, 'com.ludivenstudio.petanquegame.dev')).toBe('dev');
		// Raphaël's rule: « beta » in the version, whatever the case, is never a real purchase.
		expect(kind({ store: 'play', test: 'no', app_version: '1.0.15-BETA' })).toBe('beta');
		expect(kind({ store: 'appstore', app_version: '1.2.0 beta 4' })).toBe('beta');
		expect(kind({ store: 'play', test: 'no' }, 'com.ludivenstudio.petanquegame.beta')).toBe('beta');
		expect(kind({ store: 'play', test: 'yes', app_version: '1.1.8-beta2' })).toBe('beta');
	});

	it("lists every app's purchases of 30 days, newest first, and caches them 10 minutes", async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const cache = fakeCache();
		let now = NOW;
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => now });
		const body = await (await handle(post({ action: 'purchases' }))).json() as Purchases;
		// The counted purchases' buyers are numbered first: 1 and 2, then the others' 3 to 6.
		expect(body.purchases).toEqual([
			{ at: '2026-11-20T08:00:00.000Z', app: 'Pétanque Meet', item: 'hearts', store: 'dev', later: false, kind: 'dev', buyer: 3 },
			{ at: '2026-11-19T12:00:00.000Z', app: 'Pétanque Meet', item: 'wardrobe', store: 'play', later: false, kind: 'beta', buyer: 4 },
			{ at: '2026-11-19T10:00:00.000Z', app: 'Pétanque Game', item: 'coins_s', store: 'play', later: false, kind: 'real', buyer: 1 },
			{ at: '2026-11-18T12:00:00.000Z', app: 'Pétanque Meet', item: 'full', store: 'play', later: false, kind: 'real', buyer: 2 },
			{ at: '2026-11-17T09:00:00.000Z', app: 'Pétanque Game', item: 'coins_l', store: 'play', later: false, kind: 'tester', buyer: 5 },
			{ at: '2026-11-16T09:00:00.000Z', app: 'Pétanque Game', item: 'no_ads', store: 'appstore', later: true, kind: 'unchecked', buyer: 1 },
			{ at: '2026-11-14T09:00:00.000Z', app: 'Pétanque Game', item: 'coins_m', store: 'play', later: false, kind: 'beta', buyer: 6 },
		]);
		expect(body).toMatchObject({ from: '2026-10-21T12:00:00.000Z', counted: 3, buyers: 2, errors: [], cached: false });
		expect(JSON.stringify(body)).not.toMatch(/eventId|session|s-a|v-s|e-2026|country|mobile|props|app_version|hostname|ludivenstudio/);
		expect(JSON.stringify(cache.rows.get(PURCHASES_KEY))).not.toMatch(/session|s-a/);
		const asked = calls.filter((c) => c.includes('/event-data?'));
		expect(asked).toHaveLength(2);
		expect(asked[0]).toContain('event=iap_result');
		expect(calls.filter((c) => c.includes('/events?'))).toHaveLength(2);
		expect(cache.rows.has(PURCHASES_KEY)).toBe(true);
		now = new Date(NOW.getTime() + 9 * 60_000);
		expect((await (await handle(post({ action: 'purchases' }))).json()).cached).toBe(true);
		expect((await (await handle(post({ action: 'purchases', refresh: true }))).json()).cached).toBe(false);
	});

	it('reads the pages it needs, and says when it stopped before the oldest', async () => {
		const many = (n: number) => Array.from({ length: n }, (_, i) => iap(new Date(NOW.getTime() - (i + 1) * 60_000).toISOString(), { item: 'coins_s', result: 'ok', store: 'play' }));
		const cache = fakeCache();
		const { fetchFn, calls } = fakeUmami(3, { iapEvents: { 'w-pg': many(250), 'w-meet': many(700) } });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => NOW })(post({ action: 'purchases' }))).json() as Purchases;
		expect(calls.filter((c) => c.includes('w-pg/event-data?'))).toHaveLength(3);
		expect(calls.filter((c) => c.includes('w-meet/event-data?'))).toHaveLength(7);
		expect(body.purchases).toHaveLength(950);
		expect(body.buyers).toBe(2);
		expect(calls.filter((c) => c.includes('w-pg/events?'))).toHaveLength(3);
		expect(body.errors).toEqual([]);
		// Whole, so its days are kept: past 500 answers in 30 days, none was any more (31-12-2026).
		expect(cache.rows.has('buys-span')).toBe(true);
		const tooMany = fakeUmami(3, { iapEvents: { 'w-meet': many(3100) } });
		const cut = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: tooMany.fetchFn, now: () => NOW })(post({ action: 'purchases' }))).json() as Purchases;
		expect(cut.purchases).toHaveLength(3000);
		expect(cut.errors).toEqual(["Pétanque Meet : plus de 3000 issues d'achat, seules les plus récentes sont lues"]);
	});

	it('names an app it could not read and keeps the others; an Umami without the list says so', async () => {
		const { fetchFn } = fakeUmami(3, { fail: /w-meet\/event-data\?/ });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'purchases' }))).json() as Purchases;
		expect(body.purchases.map((p) => p.app)).toEqual(['Pétanque Game', 'Pétanque Game', 'Pétanque Game', 'Pétanque Game']);
		expect(body.errors).toEqual(['Pétanque Meet : Umami GET /websites/w-meet/event-data: 500']);
		// Every app failed: not « no purchase » but a failed read, served from the last good copy when there is one.
		const cache = fakeCache();
		const v2handle = (fetchFn: typeof fetch, at: Date) => statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => at });
		const failed = await v2handle(fakeUmami(2).fetchFn, NOW)(post({ action: 'purchases' }));
		expect(failed.status).toBe(502);
		const good = await (await v2handle(fakeUmami(3).fetchFn, NOW)(post({ action: 'purchases' }))).json() as Purchases;
		expect(good.purchases.length).toBeGreaterThan(0);
		const later = new Date(NOW.getTime() + 3 * 3_600_000);
		const stale = await (await v2handle(fakeUmami(2).fetchFn, later)(post({ action: 'purchases' }))).json() as Purchases;
		expect(stale.stale).toBeTruthy();
		expect(stale.staleWhy).toBe('Umami did not answer');
		expect(stale.purchases).toEqual(good.purchases);
	});

	it('a purchase marked test=yes is a tester\'s, one per store transaction counts, one without stays (16-12-2026)', () => {
		const ok = { result: 'ok', item: 'coins_s', store: 'appstore' };
		// (a) TestFlight and sandbox purchases carry test=yes: never counted.
		expect(readPurchase(iap('2026-12-10T10:00:00Z', { ...ok, test: 'yes' }), 'Pétanque Game')?.kind).toBe('tester');
		// The app sends the first 12 hex of SHA-256 of the transaction id; anything else is not a tx.
		expect(readPurchase(iap('2026-12-10T10:00:00Z', { ...ok, test: 'no', tx: 'e1ea3bbf8e91' }), 'Pétanque Game')?.tx).toBe('e1ea3bbf8e91');
		expect(readPurchase(iap('2026-12-10T10:00:00Z', { ...ok, test: 'no', tx: 'GPA.3312' }), 'Pétanque Game')?.tx).toBeUndefined();
		const buy = (at: string, app: string, tx?: string) => ({ at, app, item: 'coins_s', store: 'appstore', later: false, kind: 'real' as const, buyer: null, ...(tx ? { tx } : {}) });
		// (b) a restore repeats the transaction: the earliest stays, per app; (c) rows without tx are kept as today.
		const list = [buy('2026-12-12T10:00:00Z', 'PG', 'e1ea3bbf8e91'), buy('2026-12-10T10:00:00Z', 'PG', 'e1ea3bbf8e91'), buy('2026-12-11T10:00:00Z', 'DG', 'e1ea3bbf8e91'), buy('2026-12-11T10:00:00Z', 'PG'), buy('2026-12-11T10:00:00Z', 'PG')];
		expect(onePerTransaction(list).map((p) => `${p.app} ${p.at.slice(8, 10)} ${p.tx ?? '-'}`)).toEqual(['PG 10 e1ea3bbf8e91', 'DG 11 e1ea3bbf8e91', 'PG 11 -', 'PG 11 -']);
		// A transaction already counted in the kept older days is not counted again.
		expect(onePerTransaction(list, new Set(['PG|e1ea3bbf8e91'])).map((p) => p.app)).toEqual(['DG', 'PG', 'PG']);
	});

	it('keeps each past day of ad revenue, reads the gap from 1 November once, then only the report days (16-12-2026)', async () => {
		const DAY = 86_400_000;
		const now = new Date('2026-12-16T10:00:00Z');
		// One dollar a day for each app, 1 Nov - 16 Dec.
		const every = Array.from({ length: 46 }, (_, i) => new Date(Date.parse('2026-11-01T00:00:00Z') + i * DAY).toISOString().slice(0, 10))
			.flatMap((date) => [{ date, appName: 'Pétanque Game (Android)', platform: 'android', revenue: 1, impressions: 10 }, { date, appName: 'Pétanque Game (iOS)', platform: 'ios', revenue: 1, impressions: 10 }]);
		const asked: (string | undefined)[] = [];
		const read = async (_e: unknown, _f: unknown, at: Date, { since }: { since?: string }) => {
			asked.push(since);
			const from = since ?? new Date(at.getTime() - 29 * DAY).toISOString().slice(0, 10);
			return every.filter((r) => r.date >= from && r.date <= at.toISOString().slice(0, 10));
		};
		const cache = fakeCache();
		const first = await revenueWithHistory(ENV, fetch, now, cache, read);
		expect(asked).toEqual([HISTORY_FROM]);
		// The report starts 17 Nov (29 days back): 1-16 Nov are the kept days, both platforms under one name.
		expect(first.older).toHaveLength(16);
		expect(first.older?.every((d) => d.name === 'Pétanque Game' && d.revenue === 2)).toBe(true);
		// The rows name no network: the kept days still carry the split, under '?'.
		expect(first.older?.[0].networks).toEqual({ '?': 2 });
		expect(first.apps[0].last30).toBe(60);
		const next = await revenueWithHistory(ENV, fetch, new Date(now.getTime() + DAY), cache, read);
		expect(asked[1]).toBeUndefined();
		expect(next.older).toHaveLength(17);
		expect(next.older?.[0].date).toBe('2026-11-17');
	});

	it('keeps a kept day when LevelPlay answers with no row for it (17-12-2026)', async () => {
		const DAY = 86_400_000;
		const day = (t: number) => new Date(t).toISOString().slice(0, 10);
		const every = Array.from({ length: 61 }, (_, i) => day(Date.parse('2026-11-01T00:00:00Z') + i * DAY))
			.map((date) => ({ date, appName: 'Nino Rush', networkName: 'unityAds', revenue: 1, impressions: 10 }));
		let empty = false;
		const read = async (_e: unknown, _f: unknown, at: Date, { since }: { since?: string }) => {
			if (empty) return [];
			const from = since ?? day(at.getTime() - 29 * DAY);
			return every.filter((r) => r.date >= from && r.date <= day(at.getTime()));
		};
		const cache = fakeCache();
		await revenueWithHistory(ENV, fetch, new Date('2026-12-16T10:00:00Z'), cache, read);
		// One answer with no row at all: the days it covered keep what was read before.
		empty = true;
		await revenueWithHistory(ENV, fetch, new Date('2026-12-17T10:00:00Z'), cache, read);
		empty = false;
		const third = await revenueWithHistory(ENV, fetch, new Date('2026-12-18T10:00:00Z'), cache, read);
		// 18 Nov left the 30 days on the 18th: it comes from the kept days, as read on the 16th.
		expect(third.older?.find((d) => d.date === '2026-11-18')?.revenue).toBe(1);
		expect(third.older).toHaveLength(18);
	});

	it('takes a kept day back to nothing when a report with other rows has none for it (17-12-2026)', async () => {
		const DAY = 86_400_000;
		const day = (t: number) => new Date(t).toISOString().slice(0, 10);
		const every = Array.from({ length: 61 }, (_, i) => day(Date.parse('2026-11-01T00:00:00Z') + i * DAY))
			.map((date) => ({ date, appName: 'Nino Rush', networkName: 'unityAds', revenue: 1, impressions: 10 }));
		let drop = '';
		const read = async (_e: unknown, _f: unknown, at: Date, { since }: { since?: string }) => {
			const from = since ?? day(at.getTime() - 29 * DAY);
			return every.filter((r) => r.date >= from && r.date <= day(at.getTime()) && r.date !== drop);
		};
		const cache = fakeCache();
		await revenueWithHistory(ENV, fetch, new Date('2026-12-16T10:00:00Z'), cache, read);
		// LevelPlay takes back 18 Nov's payment: its rows go, the others stay.
		drop = '2026-11-18';
		await revenueWithHistory(ENV, fetch, new Date('2026-12-17T10:00:00Z'), cache, read);
		const third = await revenueWithHistory(ENV, fetch, new Date('2026-12-18T10:00:00Z'), cache, read);
		expect(third.older?.find((d) => d.date === '2026-11-18')).toBeUndefined();
		expect(third.older).toHaveLength(17);
	});

	it('never writes back a month the cache could not read, nor claims its days (17-12-2026)', async () => {
		const DAY = 86_400_000;
		const day = (t: number) => new Date(t).toISOString().slice(0, 10);
		const every = Array.from({ length: 61 }, (_, i) => day(Date.parse('2026-11-01T00:00:00Z') + i * DAY))
			.map((date) => ({ date, appName: 'Nino Rush', networkName: 'unityAds', revenue: 1, impressions: 10 }));
		const read = async (_e: unknown, _f: unknown, at: Date, { since }: { since?: string }) =>
			every.filter((r) => r.date >= (since ?? day(at.getTime() - 29 * DAY)) && r.date <= day(at.getTime()));
		const cache = fakeCache();
		await revenueWithHistory(ENV, fetch, new Date('2026-12-16T10:00:00Z'), cache, read);
		// November's row cannot be read once: it stays as it was, and the answer does not vouch for the kept days.
		let down = true;
		const flaky = { ...cache, get: async (key: string) => (down && key === 'ads-2026-11' ? Promise.reject(new Error('db down')) : cache.get(key)) };
		const hurt = await revenueWithHistory(ENV, fetch, new Date('2026-12-17T10:00:00Z'), flaky, read);
		expect(hurt.historyFrom).toBeUndefined();
		down = false;
		const next = await revenueWithHistory(ENV, fetch, new Date('2026-12-17T10:00:00Z'), cache, read);
		expect(next.historyFrom).toBe('2026-11-01');
		expect(next.older?.filter((d) => d.date.startsWith('2026-11'))).toHaveLength(17);
	});

	it('reads admin_stats_cache so that a failed read is never a missing row (18-12-2026)', async () => {
		const answer = (data: unknown, error: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }) }) });
		await expect(tableCache(answer(null, { message: 'db down' })).get('ads-2026-11')).rejects.toThrow('db down');
		expect(await tableCache(answer(null, null)).get('ads-2026-11')).toBeNull();
		expect(await tableCache(answer({ body: { days: {} }, fetched_at: 't' }, null)).get('ads-2026-11')).toEqual({ body: { days: {} }, fetchedAt: 't' });
	});

	it('counts each platform up to yesterday, like the month the page shows (17-12-2026)', () => {
		const rows = [
			{ date: '2026-12-16', appName: 'Nino Rush (Android)', platform: 'android', revenue: 3 },
			{ date: '2026-12-17', appName: 'Nino Rush (iOS)', platform: 'ios', revenue: 2 },
		];
		const app = revenueSummary(rows, new Date('2026-12-17T10:00:00Z')).apps[0];
		expect(app.platforms).toEqual([{ platform: 'android', month: 3 }]);
		expect(app.month).toBe(5);
	});

	it('keeps the 1st as a kept day on the 31st, when the report starts on the 1st and the 30 days on the 2nd (17-12-2026)', async () => {
		const DAY = 86_400_000;
		const day = (t: number) => new Date(t).toISOString().slice(0, 10);
		const every = Array.from({ length: 61 }, (_, i) => day(Date.parse('2026-11-01T00:00:00Z') + i * DAY))
			.map((date) => ({ date, appName: 'Nino Rush', networkName: 'unityAds', revenue: 1, impressions: 10 }));
		const read = async (_e: unknown, _f: unknown, at: Date, { since }: { since?: string }) =>
			every.filter((r) => r.date >= (since ?? '2026-12-01') && r.date <= day(at.getTime()));
		const last = await revenueWithHistory(ENV, fetch, new Date('2026-12-31T10:00:00Z'), fakeCache(), read);
		expect(last.total.days[0].date).toBe('2026-12-02');
		expect(last.older?.[0]).toMatchObject({ date: '2026-12-01', revenue: 1 });
	});

	it('keeps each past day of purchases, reads the gap from 1 November once, then only the 30 days (16-12-2026)', async () => {
		const DAY = 86_400_000;
		const now = new Date('2026-12-16T10:00:00Z');
		// One purchase a day at noon, 1 Nov - 16 Dec.
		const every = Array.from({ length: 46 }, (_, i) => ({ at: new Date(Date.parse('2026-11-01T12:00:00Z') + i * DAY).toISOString(), app: 'Pétanque Game', item: 'coins1', store: 'appstore', later: false, kind: 'real', buyer: 1 }))
			.reverse() as Purchases['purchases'];
		const asked: (number | undefined)[] = [];
		const read = async (_e: unknown, _f: unknown, at: Date, { since }: { since?: number }) => {
			asked.push(since);
			const from = since ?? at.getTime() - 30 * DAY;
			const purchases = every.filter((p) => Date.parse(p.at) >= from && Date.parse(p.at) <= at.getTime());
			return { generatedAt: at.toISOString(), from: new Date(from).toISOString(), purchases, counted: purchases.length, buyers: 1, errors: [] };
		};
		const cache = fakeCache();
		const first = await purchasesWithHistory(ENV, fetch, now, cache, read);
		expect(asked).toEqual([Date.parse(`${HISTORY_FROM}T00:00:00Z`)]);
		expect(first.purchases).toHaveLength(30);
		expect(first.purchases.length + (first.older?.length ?? 0)).toBe(45);
		expect(first.historyFrom).toBe(HISTORY_FROM);
		// The next day: the 30 days only, the older ones from the kept days.
		const next = await purchasesWithHistory(ENV, fetch, new Date(now.getTime() + DAY), cache, read);
		expect(asked[1]).toBeUndefined();
		expect(next.purchases.length + (next.older?.length ?? 0)).toBe(46);
		expect(next.older?.every((p) => p.buyer === null)).toBe(true);
	});

	/** One purchase a day at noon from 1 November, read as Umami would. */
	const dailyBuys = (days: number, more: Purchases['purchases'] = []) => {
		const every = [...Array.from({ length: days }, (_, i) => ({ at: new Date(Date.parse('2026-11-01T12:00:00Z') + i * 86_400_000).toISOString(), app: 'Pétanque Game', item: 'coins1', store: 'appstore', later: false, kind: 'real', buyer: 1, tx: `t${i}` })), ...more]
			.sort((a, b) => b.at.localeCompare(a.at)) as Purchases['purchases'];
		return async (_e: unknown, _f: unknown, at: Date, { since }: { since?: number }) => {
			const from = since ?? at.getTime() - 30 * 86_400_000;
			const purchases = every.filter((p) => Date.parse(p.at) >= from && Date.parse(p.at) <= at.getTime());
			return { generatedAt: at.toISOString(), from: new Date(from).toISOString(), purchases, counted: purchases.length, buyers: 1, errors: [] };
		};
	};
	const total = (p: Awaited<ReturnType<typeof purchasesWithHistory>>) => p.purchases.length + (p.older?.length ?? 0);

	it('never writes back a month of purchases the cache could not read, nor claims its days (27-12-2026)', async () => {
		const read = dailyBuys(61), cache = fakeCache();
		await purchasesWithHistory(ENV, fetch, new Date('2026-12-26T10:00:00Z'), cache, read);
		const flaky = { ...cache, get: async (key: string) => (key === 'buys-2026-11' ? Promise.reject(new Error('db down')) : cache.get(key)) };
		const hurt = await purchasesWithHistory(ENV, fetch, new Date('2026-12-27T10:00:00Z'), flaky, read);
		expect(hurt.historyFrom).toBeUndefined();
		const next = await purchasesWithHistory(ENV, fetch, new Date('2026-12-27T10:00:00Z'), cache, read);
		expect(next.historyFrom).toBe('2026-11-01');
		expect(total(next)).toBe(56);
	});

	it.each(['purchases', 'revenue'] as const)('reads the past of the %s again when a month could not be written (27-12-2026)', async (what) => {
		const DAY = 86_400_000, day = (t: number) => new Date(t).toISOString().slice(0, 10);
		const ads = Array.from({ length: 80 }, (_, i) => ({ date: day(Date.parse('2026-11-01T00:00:00Z') + i * DAY), appName: 'Nino Rush', networkName: 'unityAds', revenue: 1, impressions: 10 }));
		const readAds = async (_e: unknown, _f: unknown, at: Date, { since }: { since?: string }) => ads.filter((r) => r.date >= (since ?? day(at.getTime() - 29 * DAY)) && r.date <= day(at.getTime()));
		const cache = fakeCache();
		const full = { ...cache, put: async (key: string, body: unknown) => (key.endsWith('-2026-11') ? Promise.reject(new Error('db down')) : cache.put(key, body)) };
		const ask = async (at: string, c: typeof cache) => {
			if (what === 'purchases') return (await purchasesWithHistory(ENV, fetch, new Date(at), c, dailyBuys(80))).older ?? [];
			return ((await revenueWithHistory(ENV, fetch, new Date(at), c, readAds)).older ?? []).map((d) => ({ at: d.date }));
		};
		await ask('2027-01-02T10:00:00Z', full);
		const older = await ask('2027-01-03T10:00:00Z', cache);
		expect(older.filter((p) => p.at.startsWith('2026-11'))).toHaveLength(30);
	});

	it('counts a purchase sent again once, both of its days kept since long (27-12-2026)', async () => {
		const again = { at: '2026-12-10T12:30:00.000Z', app: 'Pétanque Game', item: 'coins1', store: 'appstore', later: false, kind: 'real', buyer: 1, tx: 't4' } as Purchases['purchases'][number];
		const read = dailyBuys(80, [again]), cache = fakeCache();
		await purchasesWithHistory(ENV, fetch, new Date('2026-12-15T10:00:00Z'), cache, read);
		await purchasesWithHistory(ENV, fetch, new Date('2027-01-10T10:00:00Z'), cache, read);
		const later = await purchasesWithHistory(ENV, fetch, new Date('2027-01-15T10:00:00Z'), cache, read);
		expect(later.older?.filter((p) => p.tx === 't4').map((p) => p.at)).toEqual(['2026-11-05T12:00:00.000Z']);
	});

	it('keeps the purchases without a buyer when the events list fails, and asks it nothing without a purchase', async () => {
		const { fetchFn } = fakeUmami(3, { fail: /w-pg\/events\?/ });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'purchases' }))).json() as Purchases;
		// Without the events list, PG's beta known by its hostname only reads as real: a declared limit.
		expect(body.purchases.map((p) => [p.app, p.kind, p.buyer])).toEqual([
			['Pétanque Meet', 'dev', 2], ['Pétanque Meet', 'beta', 3], ['Pétanque Game', 'real', null], ['Pétanque Meet', 'real', 1],
			['Pétanque Game', 'tester', null], ['Pétanque Game', 'unchecked', null], ['Pétanque Game', 'real', null],
		]);
		expect(body).toMatchObject({ counted: 4, buyers: 1 });
		expect(body.errors).toEqual(['Pétanque Game : acheteurs non lus (Umami GET /websites/w-pg/events: 500)']);
		const none = fakeUmami(3, { iapEvents: { 'w-pg': [iap('2026-11-19T10:00:00Z', { item: 'coins_s', result: 'cancel' })] } });
		await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: none.fetchFn, now: () => NOW })(post({ action: 'purchases' }));
		expect(none.calls.filter((c) => c.includes('/events?'))).toHaveLength(0);
	});

	it('lets Raphaël only, and says 502 when Umami refuses the login', async () => {
		const { fetchFn } = fakeUmami(3, { loginFails: true });
		const handle = statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW });
		expect((await handle(post({ action: 'purchases' }, 'someone'))).status).toBe(403);
		const res = await handle(post({ action: 'purchases' }));
		expect(res.status).toBe(502);
		expect(JSON.stringify(await res.json())).not.toContain('pw');
	});
});

describe('live counts', () => {
	const isAdmin = async () => true;
	const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });
	const memCache = () => {
		const m = new Map<string, { body: unknown; fetchedAt: string }>();
		return { m, get: async (k: string) => m.get(k) ?? null, put: async (k: string, body: unknown) => void m.set(k, { body, fetchedAt: NOW.toISOString() }) };
	};

	it('reads both Umami shapes of the active count', () => {
		expect(readActive({ x: 3 })).toBe(3);
		expect(readActive({ visitors: 5 })).toBe(5);
		expect(readActive(null)).toBe(0);
	});

	it.each([2, 3] as const)('gives the beating app its presence count and the others Umami (v%i)', async (v) => {
		const { fetchFn } = fakeUmami(v);
		const presence = { counts: async () => [{ app: 'petanquegame', online: 7 }] };
		const res = await statsHandler({ env: ENV, isAdmin, cache: memCache(), presence, fetch: fetchFn, now: () => NOW })(post({ action: 'live' }));
		const body = await res.json() as Live;
		expect(res.status).toBe(200);
		expect(body.apps).toEqual([
			{ name: 'Pétanque Game', live: 7, source: 'presence', minutes: 6, umami: 4 },
			{ name: 'Pétanque Meet', live: 1, source: 'umami', minutes: 5 },
		]);
		expect(body.errors).toEqual([]);
	});

	it.each([['lobby', 'umami'], ['supabase', 'presence']] as const)('version.json saying presence %s gives Pétanque Game the %s count (15-12-2026)', async (mode, source) => {
		const { fetchFn } = fakeUmami(3);
		const withMode = (async (url: string | URL | Request, init?: RequestInit) => String(url) === PRESENCE_MODE_URLS.petanquegame
			? new Response(JSON.stringify({ latest_android: '1.0.28', presence: mode }), { status: 200 })
			: fetchFn(url, init)) as typeof fetch;
		const presence = { counts: async () => [{ app: 'petanquegame', online: 1 }] };
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: memCache(), presence, fetch: withMode, now: () => NOW })(post({ action: 'live' }))).json() as Live;
		expect(body.apps.find((a) => a.name === 'Pétanque Game')).toEqual(source === 'umami'
			? { name: 'Pétanque Game', live: 4, source: 'umami', minutes: 5 }
			: { name: 'Pétanque Game', live: 1, source: 'presence', minutes: 6, umami: 4 });
	});

	it('falls back to Umami and names the failure when presence is not readable', async () => {
		const { fetchFn } = fakeUmami(3);
		const presence = { counts: async () => { throw new Error('relation does not exist'); } };
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: memCache(), presence, fetch: fetchFn, now: () => NOW })(post({ action: 'live' }))).json() as Live;
		expect(body.apps.find((a) => a.name === 'Pétanque Game')).toEqual({ name: 'Pétanque Game', live: 4, source: 'umami', minutes: 5 });
		expect(body.errors[0]).toMatch(/^presence: relation/);
	});

	it('counts a beating app nobody plays as 0 phones, not as Umami visitors', async () => {
		const { fetchFn } = fakeUmami(3);
		const presence = { counts: async () => [] };
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: memCache(), presence, fetch: fetchFn, now: () => NOW })(post({ action: 'live' }))).json() as Live;
		expect(body.apps.find((a) => a.name === 'Pétanque Game')).toEqual({ name: 'Pétanque Game', live: 0, source: 'presence', minutes: 6, umami: 4 });
	});

	it('gives a beating app one line even when its Umami website is spelt without accents', async () => {
		const { fetchFn } = fakeUmami(3, { pgName: 'Petanque Game' });
		const presence = { counts: async () => [{ app: 'petanquegame', online: 7 }] };
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: memCache(), presence, fetch: fetchFn, now: () => NOW })(post({ action: 'live' }))).json() as Live;
		expect(body.apps.filter((a) => a.source === 'presence')).toEqual([{ name: 'Petanque Game', live: 7, source: 'presence', minutes: 6, umami: 4 }]);
	});

	it('gives the presence count without Umami secrets', async () => {
		const presence = { counts: async () => [{ app: 'petanquegame', online: 2 }] };
		const res = await statsHandler({ env: { PROMO_ADMIN_USER_ID: 'raph' }, isAdmin, cache: memCache(), presence, fetch: (async () => new Response('{}', { status: 404 })) as typeof fetch })(post({ action: 'live' }));
		expect(res.status).toBe(200);
		expect((await res.json() as Live).apps).toEqual([{ name: 'Pétanque Game', live: 2, source: 'presence', minutes: 6, umami: null }]);
		expect((await statsHandler({ env: { PROMO_ADMIN_USER_ID: 'raph' }, isAdmin, cache: memCache() })(post({ action: 'overview' }))).status).toBe(503);
	});

	it('gives the phones to the store app website, not to an earlier one that also names the game', async () => {
		const { fetchFn } = fakeUmami(3, { extraFirst: { id: 'w-stage', name: 'Pétanque Game staging', domain: 'com.autre.petanquegame' } });
		const presence = { counts: async () => [{ app: 'petanquegame', online: 7 }] };
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: memCache(), presence, fetch: fetchFn, now: () => NOW })(post({ action: 'live' }))).json() as Live;
		expect(body.apps.filter((a) => a.source === 'presence').map((a) => a.name)).toEqual(['Pétanque Game']);
	});

	it('still gives the presence count when Umami does not answer', async () => {
		const { fetchFn } = fakeUmami(3, { loginFails: true });
		const presence = { counts: async () => [{ app: 'petanquegame', online: 7 }] };
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: memCache(), presence, fetch: fetchFn, now: () => NOW })(post({ action: 'live' }))).json() as Live;
		expect(body.apps).toEqual([{ name: 'Pétanque Game', live: 7, source: 'presence', minutes: 6, umami: null }]);
		expect(body.errors[0]).toMatch(/^umami: /);
	});

	it('keeps a failed Umami count empty instead of 0', async () => {
		const { fetchFn } = fakeUmami(3, { fail: /w-meet\/active/ });
		const body = await (await statsHandler({ env: ENV, isAdmin, cache: memCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'live' }))).json() as Live;
		expect(body.apps.find((a) => a.name === 'Pétanque Meet')?.live).toBeNull();
		expect(body.errors).toHaveLength(1);
	});

	it('caches one minute, not ten', async () => {
		const { fetchFn, calls } = fakeUmami(3);
		const cache = memCache();
		let now = NOW;
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => now });
		await handle(post({ action: 'live' }));
		expect(cache.m.has(LIVE_KEY)).toBe(true);
		const first = calls.length;
		now = new Date(NOW.getTime() + 30_000);
		expect((await (await handle(post({ action: 'live' }))).json() as Live).cached).toBe(true);
		now = new Date(NOW.getTime() + 61_000);
		expect((await (await handle(post({ action: 'live' }))).json() as Live).cached).toBe(false);
		expect(calls.length).toBeGreaterThan(first);
	});
});

describe('ads per format and network', () => {
	const isAdmin = async () => true;
	const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });
	const cache = () => ({ get: async () => null, put: async () => undefined });
	const ROWS = [
		{ date: '2026-11-20', appName: 'Pétanque Game', platform: 'Android', adNetwork: 'unityAds', adFormat: 'Rewarded Video', revenue: 1, impressions: 50 },
		{ date: '2026-11-19', appName: 'Pétanque Game', platform: 'iOS', adNetwork: 'unityAds', adFormat: 'Rewarded Video', revenue: 0.5, impressions: 20 },
		{ date: '2026-11-20', appName: 'Pétanque Game', platform: 'Android', adNetwork: 'ironSource', adFormat: 'Banner', revenue: 0.1, impressions: 400 },
		{ date: '2026-11-20', appName: 'Pétanque Game', platform: 'Android', adNetwork: 'ironSource', adFormat: 'Interstitial', revenue: 0.3, impressions: 30 },
	];

	it('names the formats', () => {
		expect(['Rewarded Video', 'Interstitial', 'Banner', 'Native Ad', null].map(adFormat)).toEqual(['rewarded', 'interstitial', 'banner', 'Native Ad', '']);
	});

	it('gives impressions and revenue per format and network, rewarded first', async () => {
		const { fetchFn } = fakeLevelPlay(ROWS);
		const body = await (await statsHandler({ env: LP_ENV, isAdmin, cache: cache(), fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }))).json() as Revenue;
		expect(body.apps[0].formats).toEqual([
			{ format: 'rewarded', network: 'unityAds', name: 'Unity Ads', impressions: 70, revenue: 1.5 },
			{ format: 'interstitial', network: 'ironSource', name: 'ironSource Ads', impressions: 30, revenue: 0.3 },
			{ format: 'banner', network: 'ironSource', name: 'ironSource Ads', impressions: 400, revenue: 0.1 },
		]);
	});

	it('tries the other breakdown name, then goes without the format', async () => {
		const other = fakeLevelPlay(ROWS.map(({ adFormat: f, ...r }) => ({ ...r, adUnits: f })), { refuse: /adFormat/ });
		const a = await (await statsHandler({ env: LP_ENV, isAdmin, cache: cache(), fetch: other.fetchFn, now: () => NOW })(post({ action: 'revenue' }))).json() as Revenue;
		expect(a.apps[0].formats?.[0]).toMatchObject({ format: 'rewarded', impressions: 70 });
		const none = fakeLevelPlay(ROWS.map(({ adFormat: _f, ...r }) => r), { refuse: /adFormat|adUnits/ });
		const res = await statsHandler({ env: LP_ENV, isAdmin, cache: cache(), fetch: none.fetchFn, now: () => NOW })(post({ action: 'revenue' }));
		const b = await res.json() as Revenue;
		expect([res.status, b.total.last30, b.apps[0].formats]).toEqual([200, 1.9, undefined]);
		expect(none.calls.filter((c) => c.includes('reporting')).map((c) => new URL(`https://x${c}`).searchParams.get('breakdowns')))
			.toEqual(['date,app,platform,adNetwork,adFormat', 'date,app,platform,adNetwork,adUnits', 'date,app,platform,adNetwork']);
	});
});

describe('ad starts from the apps', () => {
	it('reads ad_start by format and by source', async () => {
		const { fetchFn } = fakeUmami(3);
		const res = await statsHandler({ env: ENV, isAdmin: async () => true, cache: { get: async () => null, put: async () => undefined }, fetch: fetchFn, now: () => NOW })(
			new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify({ action: 'overview' }) }));
		const pg = ((await res.json()) as Overview).apps.find((a) => a.name === 'Pétanque Game');
		expect(pg?.adStarts).toEqual({
			formats: [{ key: 'rewarded', count: 12 }, { key: 'interstitial', count: 6 }, { key: 'banner', count: 5 }],
			sources: [{ key: 'network', count: 20 }, { key: 'house', count: 3 }],
		});
	});
});

describe('games per day', () => {
	it('gives 28 Paris days, oldest first, the last ending now, across a clock change', () => {
		const days = lastParisDays(NOW);
		expect(days).toHaveLength(GAME_DAYS);
		expect([days[0].day, days[27].day, days[27].end]).toEqual(['2026-10-24', '2026-11-20', NOW.getTime()]);
		// 25 October 2026: Paris goes back to UTC+1, a 25 h day.
		const d = days.find((x) => x.day === '2026-10-25')!;
		expect([new Date(d.start).toISOString(), (d.end - d.start) / 3_600_000]).toEqual(['2026-10-24T22:00:00.000Z', 25]);
		expect(new Set(days.map((x) => x.day)).size).toBe(GAME_DAYS);
	});

	it('halves online starts, counts a host-only duel once, and ignores solo modes', async () => {
		const errors: string[] = [];
		const first = lastParisDays(NOW)[0].start;
		const values = async (_e: string, _p: string, startAt: number) => (startAt === first
			? [{ key: 'free', count: 50 }, { key: 'online', count: 6 }, { key: 'duel_wifi', count: 3 }]
			: startAt > first + 26.5 * 86_400_000 ? Promise.reject(new Error('502')) : [{ key: 'online', count: 4 }]);
		const g = await umamiGameDays(values, NOW, errors);
		expect(g?.modes).toEqual([{ mode: 'duel_wifi', startsPerGame: 1 }, { mode: 'online', startsPerGame: 2 }]);
		expect(g?.days[0]).toEqual({ day: '2026-10-24', games: 6, starts: 9 });
		expect(g?.days[1]).toEqual({ day: '2026-10-25', games: 2, starts: 4 });
		expect(g?.days[27]).toEqual({ day: '2026-11-20', games: null, starts: null });
		expect(errors).toEqual(['match_start.mode 2026-11-20: 502']);
	});

	it('gives nothing for an app that plays no duel', async () => {
		expect(await umamiGameDays(async () => [{ key: 'free', count: 9 }], NOW, [])).toBeNull();
	});

	it('counts a table per day between two midnights, never reading a row', async () => {
		const calls: DbFilter[][] = [];
		const errors: string[] = [];
		const out = await dbGameDays({ count: async (_t: string, where: DbFilter[]) => (calls.push(where), calls.length === 2 ? Promise.reject(new Error('timeout')) : 3) }, NOW, errors,
			[{ app: 'petanque-meet', table: 'meetup_events', column: 'starts_at', where: [['eq', 'status', 'open']] }]);
		expect(calls[0]).toEqual([['eq', 'status', 'open'], ['gte', 'starts_at', '2026-10-23T22:00:00.000Z'], ['lt', 'starts_at', '2026-10-24T22:00:00.000Z']]);
		expect(calls[27][2]).toEqual(['lt', 'starts_at', NOW.toISOString()]);
		expect(out[0].days.slice(0, 3).map((d) => d.games)).toEqual([3, null, 3]);
		expect(errors).toEqual(['meetup_events 2026-10-25: timeout']);
		expect(DB_GAME_DAYS.map((s) => [s.app, s.table])).toEqual([['petanque-meet', 'meetup_events']]);
	});

	it('comes with the overview for the app that sends match_start only', async () => {
		const { fetchFn } = fakeUmami(3);
		const res = await statsHandler({ env: ENV, isAdmin: async () => true, cache: { get: async () => null, put: async () => undefined }, fetch: fetchFn, now: () => NOW })(
			new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify({ action: 'overview' }) }));
		const apps = ((await res.json()) as Overview).apps;
		const pg = apps.find((a) => a.name === 'Pétanque Game')?.gameDays;
		// The fake answers 14 online starts whatever the range: 7 games a day.
		expect([pg?.source, pg?.days.length, pg?.days[0].games]).toEqual(['umami', GAME_DAYS, 7]);
		expect(apps.find((a) => a.name !== 'Pétanque Game')?.gameDays).toBeNull();
	});

	it("counts Pétanque Scan's scans per day from its store builds only, in one reading (Umami 2 and 3)", async () => {
		for (const version of [2, 3] as const) {
			const site = { id: 'w-scan', name: 'Pétanque Scan', domain: 'com.raphbenpro.petanquear' };
			const { fetchFn } = fakeUmami(version, { extraFirst: site });
			const asked: URLSearchParams[] = [];
			const withScans = (async (url: string, init?: RequestInit) => {
				const { pathname, searchParams: q } = new URL(String(url));
				const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
				if (pathname.endsWith('/websites/w-scan/metrics') && q.get('type') === 'event') return ok([{ x: 'scan_completed', y: 9 }]);
				if (pathname.endsWith('/websites/w-scan/metrics') && q.get('type') === (version === 2 ? 'host' : 'hostname'))
					return ok([{ x: 'com.raphbenpro.petanquear', y: 8 }, { x: 'dev.com.raphbenpro.petanquear', y: 1 }]);
				if (pathname.endsWith('/websites/w-scan/events/series')) {
					asked.push(q);
					return ok([{ x: 'scan_completed', t: '2026-11-20 00:00:00', y: 7 }]);
				}
				return fetchFn(url, init);
			}) as typeof fetch;
			const res = await statsHandler({ env: ENV, isAdmin: async () => true, cache: { get: async () => null, put: async () => undefined }, fetch: withScans, now: () => NOW })(
				new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify({ action: 'overview' }) }));
			const g = ((await res.json()) as Overview).apps.find((a) => a.id === 'w-scan')?.gameDays;
			expect([g?.unit, g?.days.length, g?.days.reduce((s, d) => s + (d.games ?? 0), 0)]).toEqual(['scan', GAME_DAYS, 7]);
			expect(asked.map((q) => [q.get('event'), q.get('unit'), q.get('timezone'), q.get('host'), q.get('hostname')])).toEqual([['scan_completed', 'day', 'Europe/Paris', site.domain, site.domain]]);
		}
	});

	it('lays the card out: Umami apps then tables, totals, unread days and how each counts', async () => {
		const { gameRows } = await import('./gameDays');
		const days = (games: (number | null)[]) => games.map((g, i) => ({ day: `2026-11-0${i + 1}`, games: g }));
		const pg = { id: 'x', name: 'Pétanque Game', domain: 'com.ludivenstudio.petanquegame', gameDays: { source: 'umami' as const, modes: [{ mode: 'online', startsPerGame: 2 }], days: days([3, null, 4.5]) } };
		const drone = { id: 'y', name: 'DroneBattle', domain: 'com.ludivenstudio.dronebattle', gameDays: { source: 'umami' as const, modes: [{ mode: 'duel_wifi', startsPerGame: 1 }], days: days([1, 0, 2]) } };
		const rows = gameRows([pg, { id: 'z', name: 'Nino Rush', domain: 'n', gameDays: null }, drone] as unknown as AppStats[],
			{ gameDays: [{ app: 'petanque-meet', source: 'db', days: days([0, 2, 1]) }] } as unknown as DbFigures);
		expect(rows.map((r) => [r.key, r.name, r.total, r.unread])).toEqual([
			['petanque-game', 'Pétanque Game', 7.5, 1], ['drone-battle', 'DroneBattle', 3, 0], ['petanque-meet-db', 'Pétanque Meet', 3, 0],
		]);
		expect([...rows[0].byDay]).toEqual([['2026-11-01', 3], ['2026-11-03', 4.5]]);
		expect(rows[0].note).toBe('Pétanque Game : chaque téléphone envoie son début de partie (online), donc parties = débuts ÷ 2.');
		expect(rows[1].note).toBe("DroneBattle : seul l'hôte envoie le début de partie (duel_wifi), donc une partie par début.");
		expect(rows[2].note).toMatch(/^Pétanque Meet : les parties organisées/);
		expect(gameRows(null, null)).toEqual([]);
	});
});

describe('online matches per version', () => {
	it.each([2, 3] as const)('reads match_start on the online screen by version, newest first (Umami %i)', async (version) => {
		const { fetchFn } = fakeUmami(version);
		const res = await statsHandler({ env: ENV, isAdmin: async () => true, cache: { get: async () => null, put: async () => undefined }, fetch: fetchFn, now: () => NOW })(
			new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify({ action: 'overview' }) }));
		const apps = ((await res.json()) as Overview).apps;
		expect(apps.find((a) => a.name === 'Pétanque Game')?.online).toEqual({
			versions: [{ key: '1.0.24', count: 8 }, { key: '1.0.23', count: 4 }, { key: '1.0.9', count: 2 }],
			total: 14,
		});
		expect(apps.find((a) => a.name !== 'Pétanque Game')?.online).toBeNull();
	});

	it('shows nothing, and says why, when Umami ignored the screen filter', async () => {
		const { fetchFn } = fakeUmami(3, { screenIgnored: true });
		const res = await statsHandler({ env: ENV, isAdmin: async () => true, cache: { get: async () => null, put: async () => undefined }, fetch: fetchFn, now: () => NOW })(
			new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify({ action: 'overview' }) }));
		const pg = ((await res.json()) as Overview).apps.find((a) => a.name === 'Pétanque Game');
		expect(pg?.online).toBeNull();
		expect(pg?.errors.some((e) => e.includes('/match/online'))).toBe(true);
	});

	it('puts versions without a number last and keeps a mode read that failed out of the check', () => {
		const errors: string[] = [];
		expect(onlineMatches([{ key: 'unknown', count: 1 }, { key: '1.0.10', count: 2 }, { key: '1.0.9-beta', count: 3 }], null, errors))
			.toEqual({ versions: [{ key: '1.0.10', count: 2 }, { key: '1.0.9-beta', count: 3 }, { key: 'unknown', count: 1 }], total: null });
		expect([onlineMatches(null, [], errors), onlineMatches([], [{ key: 'free', count: 3 }], errors), errors]).toEqual([null, null, []]);
	});
});

describe('session', () => {
	const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });
	it('answers 401 to an expired session and 403 to another account', async () => {
		const expired = async () => { throw Object.assign(new Error('session expired'), { status: 401 }); };
		expect((await statsHandler({ env: ENV, isAdmin: expired, cache: fakeCache() })(post({ action: 'board' }))).status).toBe(401);
		expect((await statsHandler({ env: ENV, isAdmin: async () => false, cache: fakeCache() })(post({ action: 'board' }))).status).toBe(403);
		expect((await statsHandler({ env: ENV, isAdmin: async () => { throw new Error('network'); }, cache: fakeCache() })(post({ action: 'board' }))).status).toBe(403);
		expect([400, 401, 403].map((status) => authStatus({ status }))).toEqual([401, 401, 401]);
		expect([429, 500, 503, undefined].map((status) => authStatus({ status }))).toEqual([502, 502, 502, 502]);
		expect(authStatus(null)).toBe(502);
		const down = async () => { throw Object.assign(new Error('auth not reachable'), { status: 502 }); };
		expect((await statsHandler({ env: ENV, isAdmin: down, cache: fakeCache() })(post({ action: 'board' }))).status).toBe(502);
	});
});

describe('the last copy', () => {
	const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });
	const SITE = '0b2f3c3e-1d4a-4c7e-9a52-6a1d5b7f2e10';
	const noSource = (() => { throw new Error('no source asked'); }) as unknown as typeof fetch;
	const at = '2026-11-01T00:00:00Z';
	const handle = (kept: Record<string, unknown>, admin = true) => statsHandler({
		env: { PROMO_ADMIN_USER_ID: 'raph' }, isAdmin: async () => admin, fetch: noSource, now: () => NOW,
		cache: { get: async (key: string) => (kept[key] ? { body: kept[key], fetchedAt: at } : null), put: async () => { throw new Error('written'); } } as never,
	});

	it('is given whatever its age, without reading any source or needing its keys', async () => {
		const actions: [Record<string, unknown>, string][] = [
			[{ action: 'overview' }, CACHE_KEY], [{ action: 'purchases' }, PURCHASES_KEY], [{ action: 'revenue' }, REVENUE_KEY], [{ action: 'db' }, DB_KEY],
			[{ action: 'campaigns' }, 'campaigns'], [{ action: 'orders' }, 'orders'], [{ action: 'appstore' }, 'appstore'], [{ action: 'rates' }, 'rates'],
			[{ action: 'reviews' }, 'reviews'], [{ action: 'ranks' }, 'ranks'], [{ action: 'project', site: SITE.toUpperCase() }, `project:${SITE}`],
			[{ action: 'retention', site: SITE }, `retention:${SITE}`], [{ action: 'leagues', site: SITE, days: 28 }, `leagues:${SITE}:28`], [{ action: 'versions', site: SITE, days: 7 }, `versions:${SITE}:7`],
		];
		for (const [body, key] of actions) {
			const res = await handle({ [cacheSlot(key)]: { figure: key } })(post({ ...body, last: true }));
			expect([res.status, await res.json()]).toEqual([200, { figure: key, cached: true, stale: at, staleWhy: 'the reading was cut' }]);
		}
	});

	it('is missing for the live count, an unknown key or nothing kept, and refused to another account', async () => {
		const kept = { [cacheSlot('live')]: { total: 9 }, 'months': { secret: 1 } };
		for (const body of [{ action: 'live' }, { action: 'overview' }, { action: 'project', site: 'months' }, { action: 'nothing' }, {}])
			expect((await handle(kept)(post({ ...body, last: true }))).status).toBe(404);
		expect((await handle({ [cacheSlot(CACHE_KEY)]: { a: 1 } }, false)(post({ action: 'overview', last: true }))).status).toBe(403);
	});
});

describe('database figures', () => {
	/** A fake reader: a count per table, the filters it got, and a table that fails. */
	function fakeTables(counts: Record<string, number>, broken = '') {
		const calls: { table: string; where: DbFilter[]; column?: string }[] = [];
		const answer = async (table: string) => {
			if (table === broken) throw new Error('permission denied');
			return counts[table] ?? 0;
		};
		return {
			calls,
			count: (table: string, where: DbFilter[]) => (calls.push({ table, where }), answer(table)),
			sum: (table: string, column: string, where: DbFilter[]) => (calls.push({ table, where, column }), answer(table)),
		};
	}

	it('resolves the dates against now', () => {
		expect(dbWhere([['gte', 'created_at', { ago: 7 }], ['eq', 'hidden', false], ['gte', 'ends_at', { ago: 0 }]], NOW)).toEqual([
			['gte', 'created_at', '2026-11-13T12:00:00.000Z'], ['eq', 'hidden', false], ['gte', 'ends_at', NOW.toISOString()],
		]);
	});

	it('groups the figures by project, adds up a figure over two tables and flags what waits', async () => {
		const t = fakeTables({ app_saves: 4, meetup_tournaments: 2, meetup_tournament_reports: 1, meetup_partner_reports: 2, shot_prizes: 30 });
		const out = await dbFigures(t, NOW);
		expect(out.apps.map((a) => a.app)).toEqual(['dragon-gems', 'nino-rush', 'petanque-meet', 'petanque-game']);
		const meet = out.apps.find((a) => a.app === 'petanque-meet')!.figures;
		expect(meet.find((f) => f.key === 'reports28')).toMatchObject({ value: 3, warn: true });
		expect(meet.find((f) => f.key === 'posters')).toMatchObject({ value: 2, warn: true });
		expect(meet.find((f) => f.key === 'events')).toMatchObject({ value: 0, warn: false });
		expect(t.calls.find((c) => c.column === 'coins')?.table).toBe('shot_prizes');
		expect(t.calls.filter((c) => c.table === 'app_saves').every((c) => c.where[0][0] === 'eq' && c.where[0][1] === 'app')).toBe(true);
		expect(out.errors).toEqual([]);
	});

	it("reads the database's size, warns from 350 MB, and says nothing of it without the function", async () => {
		const mb = 1024 * 1024;
		const small = await dbFigures({ ...fakeTables({}), size: async () => 212 * mb }, NOW);
		expect(small.size).toEqual({ bytes: 212 * mb, limit: 500 * mb, warn: false });
		const big = await dbFigures({ ...fakeTables({}), size: async () => 350 * mb }, NOW);
		expect(big.size?.warn).toBe(true);
		const missing = await dbFigures({ ...fakeTables({}), size: async () => { throw new Error('function public.db_size_bytes() does not exist'); } }, NOW);
		expect(missing.size).toBeNull();
		expect(missing.errors).toEqual(['Taille de la base : function public.db_size_bytes() does not exist']);
		expect((await dbFigures(fakeTables({}), NOW)).size).toBeNull();
	});

	it('gives null for a table that fails, and keeps the others', async () => {
		const out = await dbFigures(fakeTables({ app_saves: 4 }, 'meetup_spots'), NOW);
		const spots = out.apps.find((a) => a.app === 'petanque-meet')!.figures.find((f) => f.key === 'spots');
		expect(spots?.value).toBeNull();
		expect(out.errors).toEqual(['Terrains : permission denied']);
		expect(out.apps.find((a) => a.app === 'nino-rush')!.figures[0].value).toBe(4);
	});

	it('answers the db action from the cache for 5 minutes, and refuses without a reader', async () => {
		const isAdmin = async () => true;
		const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });
		const cache = fakeCache();
		const t = fakeTables({ app_saves: 1 });
		const first = await (await statsHandler({ env: ENV, isAdmin, cache, tables: t, now: () => NOW })(post({ action: 'db' }))).json() as DbFigures;
		expect(first.cached).toBe(false);
		const calls = t.calls.length;
		// One count per figure (two tables for one), then one a day per games table.
		expect(calls).toBe(DB_FIGURES.length + 1 + GAME_DAYS * DB_GAME_DAYS.length);
		const again = await (await statsHandler({ env: ENV, isAdmin, cache, tables: t, now: () => new Date(NOW.getTime() + 4 * 60_000) })(post({ action: 'db' }))).json() as DbFigures;
		expect(again.cached).toBe(true);
		expect(t.calls.length).toBe(calls);
		expect(cache.rows.has(DB_KEY)).toBe(true);
		expect((await statsHandler({ env: ENV, isAdmin, cache })(post({ action: 'db' }))).status).toBe(503);
	});
});

describe('coins', () => {
	const c = (key: string, count: number) => ({ key, count });

	it('adds up amounts and skips what is not a number', () => {
		expect(amounts([c('150', 2), c('300', 1), c('x', 4)])).toEqual({ total: 600, n: 3 });
		expect(amounts(null)).toBeNull();
	});

	it('reads only the coin events the app sent', async () => {
		const asked: string[] = [];
		const values = async (event: string, property: string) => {
			asked.push(`${event}.${property}`);
			return event === 'app_open' ? [c('0-99', 5), c('5000+', 1)] : event === 'challenge_claim' ? [c('100', 3)] : [];
		};
		const out = await readCoins(values, [c('app_open', 6), c('challenge_claim', 3), c('match_start', 9)]);
		expect(asked.sort()).toEqual(['app_open.balance', 'challenge_claim.coins']);
		expect(out).toEqual({ balance: [c('0-99', 5), c('5000+', 1)], matchEnd: null, short: null, challenges: { total: 300, n: 3 }, prizes: null });
		expect(Object.keys(COIN_EVENTS)).toContain('shortOffer');
	});

	it('gives null for an app with no coin event', async () => {
		expect(await readCoins(async () => [], [c('level_end', 4)])).toBeNull();
		expect(await readCoins(async () => [], null)).toBeNull();
	});
});

describe('LevelPlay answers', () => {
	const isAdmin = async () => true;
	const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });

	it('fails on a refused token or a rate limit instead of trying other breakdowns', async () => {
		for (const status of [401, 403, 429]) {
			const { fetchFn, calls } = fakeLevelPlay(REV_ROWS, { status });
			const res = await statsHandler({ env: LP_ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }));
			expect(res.status).toBe(502);
			expect(calls.filter((c) => c.startsWith('/levelPlay/'))).toHaveLength(1);
		}
	});

	it('fails on an answer of an unknown shape, and caches nothing', async () => {
		const { fetchFn } = fakeLevelPlay(REV_ROWS, { body: { rows: [] } });
		const cache = fakeCache();
		const res = await statsHandler({ env: LP_ENV, isAdmin, cache, fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }));
		expect(res.status).toBe(502);
		expect(cache.rows.size).toBe(0);
	});

	it('reads the next page when a bare list fills one', async () => {
		const rows = Array.from({ length: 5001 }, (_, i) => ({ date: '2026-11-20', appName: 'Pétanque Game', platform: 'Android', revenue: 1, impressions: i }));
		const { fetchFn, calls } = fakeLevelPlay(rows, { noTotal: true, pageSize: 5000 });
		const res = await statsHandler({ env: LP_ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }));
		expect(res.status).toBe(200);
		const pages = calls.filter((c) => c.startsWith('/levelPlay/')).map((c) => new URL(`https://x${c}`).searchParams.get('page'));
		expect(pages).toEqual(['1', '2']);
		expect((await res.json() as Revenue).apps[0].impressions30).toBe((5000 * 5001) / 2);
	});

	it('keeps the first page total: a short second page without one is still partial', async () => {
		const pages: unknown[] = [{ data: Array.from({ length: 5000 }, () => REV_ROWS[0]), totalResults: 12000 }, Array.from({ length: 10 }, () => REV_ROWS[0])];
		let i = 0;
		const base = fakeLevelPlay(REV_ROWS).fetchFn;
		const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => (String(url).includes('/levelPlay/')
			? new Response(JSON.stringify(pages[i++] ?? []), { status: 200 }) : base(url, init))) as typeof fetch;
		const cache = fakeCache();
		expect((await statsHandler({ env: LP_ENV, isAdmin, cache, fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }))).status).toBe(502);
		expect(cache.rows.size).toBe(0);
	});

	it('stops after 20 full pages that never reach the total, without a 21st call', async () => {
		const page = { data: Array.from({ length: 5000 }, () => REV_ROWS[0]), totalResults: 999999 };
		const calls: string[] = [];
		const base = fakeLevelPlay(REV_ROWS).fetchFn;
		const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
			if (!String(url).includes('/levelPlay/')) return base(url, init);
			calls.push(new URL(String(url)).searchParams.get('page') ?? '');
			return new Response(JSON.stringify(page), { status: 200 });
		}) as typeof fetch;
		const cache = fakeCache();
		expect((await statsHandler({ env: LP_ENV, isAdmin, cache, fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }))).status).toBe(502);
		expect(calls.at(-1)).toBe('20');
		expect(cache.rows.size).toBe(0);
	});

	it('fails when a page comes back empty before the announced total', async () => {
		const { fetchFn } = fakeLevelPlay(REV_ROWS, { body: { data: [], totalResults: 40 } });
		const cache = fakeCache();
		const res = await statsHandler({ env: LP_ENV, isAdmin, cache, fetch: fetchFn, now: () => NOW })(post({ action: 'revenue' }));
		expect(res.status).toBe(502);
		expect(cache.rows.size).toBe(0);
	});
});

describe('the versions action', () => {
	const SITE = '0b9e5a39-7b2c-4c49-9d0c-3f1f2d6a8e11';
	const extraFirst = { id: SITE, name: 'Pétanque Game', domain: 'com.ludivenstudio.petanquegame' };

	it.each([30, 14, 7, 3, 1])('reads hosts, OS and app_version over the last %i days only', async (days) => {
		const { fetchFn, calls } = fakeUmami(3, { extraFirst });
		const res = await statsHandler({ env: ENV, isAdmin, cache: fakeCache(), fetch: fetchFn, now: () => NOW })(post({ action: 'versions', site: SITE, days }));
		expect(res.status).toBe(200);
		const body = await res.json() as { days: number; errors: string[]; cached: boolean };
		expect([body.days, body.errors, body.cached]).toEqual([days, [], false]);
		const reads = calls.filter((c) => c.includes(`/websites/${SITE}/`));
		expect(reads.length).toBeGreaterThan(2);
		for (const c of reads) {
			const q = new URLSearchParams(c.split('?')[1]);
			expect([Number(q.get('startAt')), Number(q.get('endAt'))]).toEqual([NOW.getTime() - days * 86_400_000, NOW.getTime()]);
		}
	});

	it('refuses a period not on the card and a site that is not an id, and caches each period apart', async () => {
		const { fetchFn, calls } = fakeUmami(3, { extraFirst });
		const cache = fakeCache();
		const handle = statsHandler({ env: ENV, isAdmin, cache, fetch: fetchFn, now: () => NOW });
		expect((await handle(post({ action: 'versions', site: SITE, days: 28 }))).status).toBe(400);
		expect((await handle(post({ action: 'versions', site: 'w-pg', days: 7 }))).status).toBe(400);
		expect((await handle(post({ action: 'versions', site: '11111111-2222-3333-4444-555555555555', days: 7 }))).status).toBe(404);
		await handle(post({ action: 'versions', site: SITE, days: 7 }));
		const after7 = calls.length;
		expect(((await (await handle(post({ action: 'versions', site: SITE, days: 7 }))).json()) as { cached: boolean }).cached).toBe(true);
		expect(calls.length).toBe(after7);
		expect(((await (await handle(post({ action: 'versions', site: SITE, days: 3 }))).json()) as { cached: boolean }).cached).toBe(false);
		expect([...cache.rows.keys()].filter((k) => k.startsWith('k-'))).toEqual([cacheSlot(`versions:${SITE}:7`), cacheSlot(`versions:${SITE}:3`)]);
	});
});
