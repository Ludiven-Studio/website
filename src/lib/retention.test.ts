import { describe, expect, it } from 'vitest';
import { RETENTION_FROM, daysFrom, retentionDays, type RetentionApi, type RetentionDays, type RetentionMonth, type RetentionPlatform } from '../../supabase/functions/_shared/retention.mjs';
import { cacheSlot, statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { parisDay } from '../../supabase/functions/_shared/campaigns.mjs';
import {
	actives, addDays, beforeAfter, byPlatform, cellOf, cohorts, coverage, curve, enough, measuredFrom, plainVersion, rateOf, received, startDay, versionChanges, weeks, wilson,
} from './retention';

const HOST = 'com.ludivenstudio.petanquegame';
const at = (day: string, time = '12:00:00') => Date.parse(`${day}T${time}+01:00`);

/** What the phones sent, as Umami holds it. */
interface Hit { t: number; name: string; os: string; host: string; data: Record<string, string> }
const hit = (day: string, os: string, name: string, data: Record<string, string>, host = HOST, time?: string): Hit => ({ t: at(day, time), name, os, host, data: { app_version: '1.0.36', ...data } });

interface Calls { values: number; series: number }
function umamiOf(hits: Hit[], opts: { failDay?: string; noOs?: boolean; noProperty?: boolean } = {}): { api: RetentionApi; calls: Calls } {
	const calls = { values: 0, series: 0 };
	const count = (list: string[]) => [...new Set(list)].map((key) => ({ key, count: list.filter((x) => x === key).length }));
	const inRange = (a: number, b: number) => hits.filter((h) => h.t >= a && h.t <= b);
	return {
		calls,
		api: {
			async series(event, _filters, a, b) {
				calls.series++;
				return count(inRange(a, b).filter((h) => h.name === event).map((h) => parisDay(h.t))).map((c) => ({ x: event, t: `${c.key} 00:00:00`, y: c.count }));
			},
			async values(event, property, a, b, f = {}) {
				calls.values++;
				if (parisDay(a) === opts.failDay) throw new Error('500');
				const zero = f.epf0 === '1.eq.day.0' && !opts.noProperty;
				return count(inRange(a, b).filter((h) => h.name === event && (opts.noOs || h.os === f.os) && h.host === f.hostname && (!zero || h.data.day === '0')).flatMap((h) => h.data[property] ?? []));
			},
			async platforms() { return { android: ['Android OS'], ios: ['iOS'] }; },
			async hosts() { return [HOST, `${HOST}.dev`]; },
		},
	};
}
function storeOf(months = new Map<string, RetentionMonth>()) {
	return { months, get: async (m: string) => structuredClone(months.get(m) ?? null), put: async (m: string, body: RetentionMonth) => void months.set(m, structuredClone(body)) };
}
const read = (hits: Hit[], now: string, store = storeOf(), opts = {}, o = {}) => retentionDays(umamiOf(hits, opts).api, { id: 'pg' }, new Date(at(now)), store, o);

/** n phones that first open on a day, and come back on the given days for that many of them. */
const arrive = (day: string, os: string, n: number, back: Record<number, number> = {}, version = '1.0.36'): Hit[] => [
	...Array.from({ length: n }, () => [hit(day, os, 'active', { day: '0', app_version: version }), hit(day, os, 'app_open', { first: 'yes', app_version: version })]).flat(),
	...Object.entries(back).flatMap(([d, k]) => Array.from({ length: k }, () => hit(addDays(day, Number(d)), os, 'active', { day: d, app_version: version }))),
];

describe('retentionDays (stats-admin)', () => {
	it('counts each Paris day per platform, the store build only', async () => {
		const d = await read([
			...arrive('2026-12-23', 'Android OS', 10, { 1: 3 }),
			...arrive('2026-12-23', 'iOS', 4, { 1: 2 }),
			hit('2026-12-23', 'Android OS', 'active', { day: '0' }, `${HOST}.dev`),
			hit('2026-12-23', 'Android OS', 'active', { day: '31+' }), hit('2026-12-23', 'Android OS', 'active', { day: 'old' }), hit('2026-12-23', 'Android OS', 'active', { day: 'x' }),
			// 23:30 UTC is already the next day in Paris.
			{ ...hit('2026-12-23', 'iOS', 'active', { day: '7' }), t: Date.parse('2026-12-23T23:30:00Z') },
		], '2026-12-25');
		expect(d.days['2026-12-23'].android).toEqual({ active: { '0': 10, '31+': 1, old: 1 }, versions: { '1.0.36': 10 }, first: 10, opens: { '1.0.36': 10 } });
		expect(d.days['2026-12-24'].ios?.active).toEqual({ '1': 2, '7': 1 });
		expect(d.days['2026-12-25']).toEqual({});
		expect(Object.keys(d.days)[0]).toBe('2026-12-23');
		expect([d.today, d.pending, d.errors]).toEqual(['2026-12-25', 0, []]);
	});

	it('keeps the days that are over and reads only the others again', async () => {
		const hits = arrive('2026-12-23', 'Android OS', 5, { 1: 2 });
		const store = storeOf();
		await read(hits, '2026-12-24', store);
		expect(Object.keys(store.months.get('2026-12')!.days)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23']);
		const { api, calls } = umamiOf(hits);
		const again = await retentionDays(api, { id: 'pg' }, new Date(at('2026-12-24')), store);
		// Today alone: 4 reads on each platform.
		expect(calls).toEqual({ values: 8, series: 1 });
		expect(again.days['2026-12-23'].android?.active['0']).toBe(5);
	});

	it('does not keep a day in its first hour after midnight', async () => {
		const store = storeOf();
		const d = await retentionDays(umamiOf(arrive('2026-12-23', 'iOS', 5)).api, { id: 'pg' }, new Date(at('2026-12-24', '00:30:00')), store);
		expect(d.days['2026-12-23'].ios?.first).toBe(5);
		expect(store.months.get('2026-12')?.days['2026-12-23']).toBeUndefined();
	});

	it('leaves a day it could not read out, with an error, and reads it at the next call', async () => {
		const hits = [...arrive('2026-12-23', 'iOS', 5), ...arrive('2026-12-24', 'iOS', 5)];
		const store = storeOf();
		const d = await read(hits, '2026-12-26', store, { failDay: '2026-12-23' });
		expect(d.days['2026-12-23']).toBeUndefined();
		expect(d.errors).toEqual(['2026-12-23: 500']);
		expect((await read(hits, '2026-12-26', store)).days['2026-12-23'].ios?.active['0']).toBe(5);
	});

	it('never writes over a month it could not read', async () => {
		const store = { ...storeOf(), get: async () => { throw new Error('down'); } };
		await expect(read(arrive('2026-12-23', 'iOS', 5), '2026-12-26', store)).rejects.toThrow('down');
		expect(store.months.size).toBe(0);
	});

	it('refuses the days of an Umami that ignores the platform filter, and the versions of one that ignores the property', async () => {
		const hits = arrive('2026-12-23', 'Android OS', 5, { 1: 1 });
		expect((await read(hits, '2026-12-26', storeOf(), { noOs: true })).errors[0]).toMatch(/did not filter/);
		const d = await read([...hits, hit('2026-12-23', 'Android OS', 'active', { day: '9' })], '2026-12-26', storeOf(), { noProperty: true });
		expect(d.days['2026-12-23'].android).toMatchObject({ active: { '0': 5, '9': 1 }, versions: {} });
	});

	it('reads both platforms whatever the list of systems says, and keeps nothing without a store build name', async () => {
		const { api } = umamiOf([...arrive('2026-12-23', 'Android OS', 3), ...arrive('2026-12-23', 'iOS', 2)]), store = storeOf();
		const ask = (more: Partial<RetentionApi>) => retentionDays({ ...api, ...more }, { id: 'pg' }, new Date(at('2026-12-25')), store);
		await expect(ask({ hosts: async () => [] })).rejects.toThrow('hostname');
		expect(store.months.size).toBe(0);
		expect((await ask({ platforms: async () => ({}) })).days['2026-12-23']).toMatchObject({ android: { first: 3 }, ios: { first: 2 } });
	});

	it('stops at its deadline and says how many days are left', async () => {
		let t = 0;
		const d = await read(arrive('2026-12-23', 'iOS', 5), '2026-12-31', storeOf(), {}, { until: 1, clock: () => t++ });
		expect(d.pending).toBe(daysFrom(RETENTION_FROM, '2026-12-31').length - 6);
	});

	it('asks one thing only of an app without the event', async () => {
		const { api, calls } = umamiOf([hit('2026-12-23', 'iOS', 'app_open', { first: 'yes' })]);
		const store = storeOf();
		expect((await retentionDays(api, { id: 'x' }, new Date(at('2027-03-01')), store)).days).toEqual({});
		expect([calls, store.months.size]).toEqual([{ values: 0, series: 1 }, 0]);
	});

	it('answers through stats-admin, for a website id only', async () => {
		const ID = '371c514d-01e2-4a14-bd13-b87702bf8f8b', hits = arrive('2026-12-23', 'Android OS', 6, { 1: 2 });
		const { api } = umamiOf(hits), rows = new Map<string, { body: unknown; fetchedAt: string }>();
		const now = new Date(at('2026-12-25'));
		const fetchFn = (async (url: string) => {
			const u = new URL(url), q = u.searchParams, path = u.pathname.replace('/api', '');
			const ok = (b: unknown) => new Response(JSON.stringify(b));
			const a = Number(q.get('startAt')), b = Number(q.get('endAt'));
			if (path === '/auth/login') return ok({ token: 't' });
			if (path === '/websites') return ok({ data: [{ id: ID, name: 'Pétanque Game', domain: HOST }] });
			if (path.endsWith('/events/series')) return ok(await api.series(q.get('event')!, {}, a, b));
			if (path.endsWith('/event-data/values')) return ok((await api.values(q.get('event')!, q.get('propertyName')!, a, b, Object.fromEntries(q))).map((c) => ({ value: c.key, total: c.count })));
			if (path.endsWith('/metrics')) return ok(q.get('type') === 'os' ? [{ x: 'Android OS', y: 9 }, { x: 'iOS', y: 2 }, { x: 'Windows 10', y: 1 }] : [{ x: HOST, y: 9 }, { x: `${HOST}.beta`, y: 1 }]);
			return new Response('{}', { status: 404 });
		}) as unknown as typeof fetch;
		const env = { UMAMI_URL: 'https://u.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'p', PROMO_ADMIN_USER_ID: 'raph' };
		const cache = { get: async (k: string) => rows.get(k) ?? null, put: async (k: string, body: unknown) => void rows.set(k, { body, fetchedAt: now.toISOString() }) };
		const handle = statsHandler({ env, isAdmin: async () => true, cache, fetch: fetchFn, now: () => now });
		const ask = (site: string) => handle(new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify({ action: 'retention', site }) }));
		expect((await ask('../websites')).status).toBe(400);
		expect((await ask('00000000-0000-4000-8000-000000000000')).status).toBe(404);
		const body = await (await ask(ID)).json() as RetentionDays;
		expect(body.days['2026-12-24'].android?.active).toEqual({ '1': 2 });
		expect(body.cached).toBe(false);
		expect([...rows.keys()].sort()).toEqual([cacheSlot(`retention:${ID}`), cacheSlot(`retention-month:${ID}:2026-12`)].sort());
		expect((await (await ask(ID)).json() as RetentionDays).cached).toBe(true);
	});
});

/** Days made by hand: each arrival day's phones per platform and how many came back, by day. */
function made(today: string, list: { day: string; os: RetentionPlatform; n: number; back?: Record<number, number>; v?: string; first?: number }[]): RetentionDays {
	const days: RetentionDays['days'] = {};
	for (let d = list.map((x) => x.day).sort()[0]; d <= today; d = addDays(d, 1)) days[d] = {};
	const row = (day: string, os: RetentionPlatform) => (days[day][os] ??= { active: {}, versions: {}, first: 0, opens: {} });
	for (const x of list) {
		const v = x.v ?? '1.0.36', r = row(x.day, x.os);
		r.active['0'] = (r.active['0'] ?? 0) + x.n;
		r.versions[v] = (r.versions[v] ?? 0) + x.n;
		r.first += x.first ?? x.n;
		r.opens[v] = (r.opens[v] ?? 0) + (x.first ?? x.n);
		for (const [n, k] of Object.entries(x.back ?? {})) {
			const on = addDays(x.day, Number(n));
			if (on <= today) row(on, x.os).active[n] = (row(on, x.os).active[n] ?? 0) + k;
		}
	}
	return { generatedAt: `${today}T10:00:00Z`, id: 'x', today, days, pending: 0, errors: [] };
}
const run = (from: string, days: number, os: RetentionPlatform, n: number, back: Record<number, number>, v?: string) =>
	Array.from({ length: days }, (_, i) => ({ day: addDays(from, i), os, n, back, v }));

describe('retention figures', () => {
	it('gives day N over the same arrival days on both sides, days still running left out', () => {
		const d = made('2026-12-26', run('2026-12-23', 4, 'android', 50, { 1: 10, 2: 5 }));
		// Arrivals of the 23rd and 24th: the 25th is over, the 26th is running.
		expect(rateOf(d, cohorts(d), 1)).toMatchObject({ n: 100, back: 20, p: 0.2, from: '2026-12-23', to: '2026-12-24' });
		expect(rateOf(d, cohorts(d), 2)).toMatchObject({ n: 50, back: 5 });
		expect(rateOf(d, cohorts(d), 3)).toBeNull();
		expect(cellOf(d, cohorts(d), 7)).toEqual({ state: 'wait', ready: '2026-12-31' });
		expect(cellOf(d, cohorts(d), 2)).toMatchObject({ state: 'few' });
	});

	it('drops the arrivals whose day N was not read, never counting it as nobody back', () => {
		const d = made('2026-12-28', run('2026-12-23', 4, 'android', 100, { 1: 20 }));
		delete d.days['2026-12-25'];
		expect(rateOf(d, cohorts(d), 1)).toMatchObject({ n: 200, back: 40, p: 0.2 });
	});

	it('starts on the first full day: the release day, still mixed, is left out', () => {
		const d = made('2026-12-30', [{ day: '2026-12-22', os: 'android', n: 40, first: 100 }, ...run('2026-12-23', 6, 'android', 100, { 1: 20 }), ...run('2026-12-25', 4, 'ios', 100, { 1: 30 })]);
		expect([startDay(d, 'android'), startDay(d, 'ios'), measuredFrom(d, null)]).toEqual(['2026-12-23', '2026-12-25', '2026-12-23']);
		expect(received(d, null)).toBe(1);
		const low = made('2026-12-30', run('2026-12-23', 5, 'ios', 10, {}).map((x) => ({ ...x, first: 40 })));
		expect([startDay(low, 'ios'), received(low, null), cohorts(low)]).toEqual([null, 0.25, []]);
	});

	it('says nothing under 100 new players, and gives its margin', () => {
		const m = wilson(20, 100);
		expect(m.lo).toBeCloseTo(0.133, 3);
		expect(m.hi).toBeCloseTo(0.289, 3);
		const d = made('2027-01-10', run('2026-12-23', 10, 'ios', 9, { 1: 2 }));
		expect(curve(d, null, 28)).toEqual([]);
		expect(enough(rateOf(d, cohorts(d), 1))).toBe(false);
		expect(curve(made('2027-02-09', run('2026-12-23', 40, 'ios', 50, { 1: 10, 30: 1 })), null, 28)).toHaveLength(30);
	});

	it('takes the latest arrival days old enough for each figure', () => {
		const d = made('2027-02-09', run('2026-12-23', 49, 'android', 100, { 1: 20, 30: 4 }));
		expect(rateOf(d, cohorts(d), 1, 28)).toMatchObject({ n: 2800, from: '2027-01-11', to: '2027-02-07' });
		expect(rateOf(d, cohorts(d), 30, 28)).toMatchObject({ n: 1800, from: '2026-12-23', to: '2027-01-09' });
	});

	it('makes a row a week, a figure once the whole week is old enough', () => {
		const w = weeks(made('2027-01-12', run('2026-12-23', 21, 'android', 100, { 1: 20, 3: 10, 7: 5 })), null);
		expect(w.map((x) => [x.from, x.to, x.days, x.n, x.running])).toEqual([
			['2027-01-11', '2027-01-17', 7, 200, true], ['2027-01-04', '2027-01-10', 7, 700, false], ['2026-12-28', '2027-01-03', 7, 700, false], ['2026-12-23', '2026-12-27', 5, 500, false],
		]);
		expect(w[1].cells.map((c) => (c.cell.state === 'wait' ? c.cell.ready : c.cell.state))).toEqual(['ok', '2027-01-14', '2027-01-18', '2027-01-25', '2027-02-10']);
		expect(w[2].cells[2].cell).toMatchObject({ state: 'ok', rate: { n: 700, back: 35 } });
	});

	it('finds when a version took over, and compares the arrivals on each side', () => {
		const mixed = [{ day: '2027-01-19', os: 'android' as const, n: 60, back: { 1: 12 } }, { day: '2027-01-19', os: 'android' as const, n: 40, back: { 1: 12 }, v: '1.0.37' }];
		const d = made('2027-02-09', [...run('2026-12-23', 27, 'android', 100, { 1: 20, 7: 8 }), ...mixed, ...run('2027-01-20', 20, 'android', 100, { 1: 30, 7: 8 }, '1.0.37')]);
		const [c, ...rest] = versionChanges(d);
		expect([c, rest]).toEqual([{ version: '1.0.37', from: '2027-01-19', on: { android: { from: '2027-01-19', taken: '2027-01-20' } } }, []]);
		expect(weeks(d, null).find((w) => w.versions.length)?.from).toBe('2027-01-18');
		const [j1, , j7, , j30] = beforeAfter(d, c, null);
		expect(j1).toMatchObject({ sure: true, a: { rate: { p: 0.2, to: '2027-01-17' } }, b: { rate: { p: 0.3, from: '2027-01-20' } } });
		expect(j1.diff).toBeCloseTo(10);
		// Before: their day 7 fell before the version came.
		expect(j7).toMatchObject({ sure: false, a: { rate: { to: '2027-01-11' } } });
		expect(j30).toMatchObject({ a: { state: 'none' }, b: { state: 'wait', ready: '2027-02-20' }, diff: null });
	});

	it('never names a version almost nobody arrives on (the page of 27-12-2026 said « 1.0.20 · 24 déc. »)', () => {
		const v = (day: string, n: number, version: string) => ({ day, os: 'android' as const, n, back: {}, v: version });
		const d = made('2026-12-28', [
			v('2026-12-23', 1700, '1.0.38'),
			// Two phones take an old version from elsewhere: everybody else is on « 1.0.20 or later » already.
			v('2026-12-24', 2, '1.0.20'), v('2026-12-24', 300, '1.0.38'), v('2026-12-24', 500, '1.0.39'),
			v('2026-12-25', 700, '1.0.39'), v('2026-12-25', 60, '1.0.40'), v('2026-12-26', 700, '1.0.39'), v('2026-12-26', 150, '1.0.40'),
			v('2026-12-27', 20, '1.0.39'), v('2026-12-27', 780, '1.0.40'),
		]);
		expect(versionChanges(d).map((c) => [c.version, c.from, c.on.android?.taken])).toEqual([['1.0.40', '2026-12-26', '2026-12-27'], ['1.0.39', '2026-12-24', '2026-12-25']]);
		expect(weeks(d, null).find((w) => w.from === '2026-12-23')?.versions).toEqual(['1.0.40', '1.0.39']);
	});

	it('calls a gap sure only past what chance gives', () => {
		const d = made('2027-01-10', [...run('2026-12-23', 10, 'android', 100, { 1: 20 }), ...run('2026-12-23', 10, 'ios', 30, { 1: 7 })]);
		expect(byPlatform(d, 28)[0]).toMatchObject({ sure: false });
		expect(byPlatform(d, 28)[0].diff).toBeCloseTo(3.33, 1);
	});

	it('splits the phones of a day into first day and back, « old » and « 31+ » included', () => {
		const d = made('2026-12-26', run('2026-12-23', 4, 'android', 10, { 1: 3 }));
		d.days['2026-12-25'].android!.active = { ...d.days['2026-12-25'].android!.active, old: 7, '31+': 5 };
		delete d.days['2026-12-24'];
		const a = actives(d, null);
		expect([a.days, a.fresh.get('2026-12-25'), a.back.get('2026-12-25'), a.back.has('2026-12-24')]).toEqual([['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'], 10, 15, false]);
	});

	it('says which share of the launches comes from a version that measures', () => {
		const d = made('2026-12-27', run('2026-12-23', 4, 'android', 30, {}));
		for (const r of Object.values(d.days)) if (r.android) r.android.opens['1.0.35'] = 90;
		expect(coverage(d, null)).toBe(0.25);
		// Before the measure is complete too: most new players still arrive on the version before.
		for (const r of Object.values(d.days)) if (r.android) r.android.first = 120;
		expect([startDay(d, 'android'), coverage(d, null)]).toEqual([null, 0.25]);
		expect([plainVersion('1.0.36 (100036)'), plainVersion('1.0.36-beta2'), plainVersion('dev')]).toEqual(['1.0.36', null, null]);
	});
});
