import { describe, expect, it } from 'vitest';
import { CUPS, GATES, LEAGUES_FROM, hasLeagues, leagueFigures, mostPast, phoneOf, type LeagueApi, type LeagueFigures } from '../../supabase/functions/_shared/leagues.mjs';
import { statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { LEVELS, leagueRows, rangeText, shareText, stepText } from './leagues';

const HOST = 'com.ludivenstudio.petanquegame';
const NOW = new Date('2026-12-25T12:00:00Z');
const SITE = { id: '11111111-2222-3333-4444-555555555555', name: 'Pétanque Game', domain: HOST };

/** One event as Umami holds it: its properties, strings all. */
interface Hit { t: number; name: string; host: string; data: Record<string, string> }
const hit = (t: string | number, name: string, data: Record<string, string>, host = HOST): Hit =>
	({ t: typeof t === 'number' ? t : Date.parse(t), name, host, data: { build: 'release', app_version: '1.0.36', device_model: 'Pixel 8', os_version: '14', ...data } });
const win = (cup: number, phone = 'Pixel 8', more: Record<string, string> = {}, t: string | number = '2026-12-20T10:00:00Z', players = 1): Hit =>
	hit(t, 'cup_end', { cup: String(cup), players: String(players), won: 'yes', device_model: phone, ...more });

/** The next level taken at once after a clear win (1.0.41): the cups up to its first one are passed over, unwon. */
const skip = (cup: number, phone = 'Pixel 8', more: Record<string, string> = {}, t: string | number = '2026-12-20T10:00:00Z', players = 1): Hit =>
	hit(t, 'cup_skip', { cup: String(cup), to: String(Math.floor(cup / 4) + 1), players: String(players), take: 'yes', app_version: '1.0.41', device_model: phone, ...more });

/** Umami's filter on the event's own properties: <type>.<operator>.<property>.<value>, a list for eq, all of them met. */
const meets = (h: Hit, filters: Record<string, string>) => h.host === filters.hostname && Object.entries(filters).filter(([k]) => k.startsWith('epf')).every(([, f]) => {
	const [, op, prop, value] = /^1\.([a-z]+)\.([^.]+)\.(.*)$/.exec(f)!;
	const v = h.data[prop];
	return v !== undefined && (op === 'eq' ? value.split(',').includes(v) : !v.includes(value));
});
function umamiOf(hits: Hit[], opts: { noProperty?: boolean; fail?: string } = {}) {
	const calls: string[] = [];
	const pick = (name: string, a: number, b: number, f: Record<string, string>) => hits.filter((h) => h.name === name && h.t >= a && h.t <= b && (opts.noProperty || meets(h, f)));
	const api: LeagueApi = {
		async values(event, property, a, b, f = {}) {
			calls.push(`values ${event}.${property}`);
			if (opts.fail === event) throw new Error('500');
			const list = pick(event, a, b, f).flatMap((h) => h.data[property] ?? []);
			return [...new Set(list)].map((key) => ({ key, count: list.filter((x) => x === key).length }));
		},
		async events(event, a, b, f, page, size) {
			calls.push(`events ${page}`);
			if (opts.fail === 'events') throw new Error('500');
			const list = pick(event, a, b, f);
			return { count: list.length, data: list.slice((page - 1) * size, page * size).map((h) => ({ eventName: event, eventProperties: Object.entries(h.data).map(([dataKey, stringValue]) => ({ dataKey, stringValue })) })) };
		},
	};
	return { api, calls };
}
const read = (hits: Hit[], days = 0, opts = {}, o = {}) => leagueFigures(umamiOf(hits, opts).api, SITE, NOW, days, o);
const climb = (to: number, phone: string, players = 1) => Array.from({ length: to + 1 }, (_, c) => win(c, phone, {}, undefined, players));

describe('leagueFigures (stats-admin)', () => {
	it('keeps the true number of players between its bounds, whatever they replay and whichever phones they share', async () => {
		let s = 7;
		const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
		for (let round = 0; round < 25; round++) {
			const players = Array.from({ length: 60 }, () => ({ best: Math.floor(rnd() * 34) - 6, phone: `Phone ${Math.floor(rnd() * 30)}` }));
			const hits = players.flatMap((p, id) => p.best < 0 ? [] : Array.from({ length: p.best + 1 }, (_, c) => c).flatMap((c) => Array.from({ length: rnd() < 0.3 ? 3 : 1 }, () => win(Math.min(c, CUPS - 1), p.phone, { by: String(id) }))));
			// Each win on its own day, so that a period sees the end of some climbs only.
			const spread = hits.map((h) => ({ ...h, t: NOW.getTime() - Math.floor(rnd() * 40) * 86_400_000, by: h.data.by }));
			for (const days of [0, 28, 7]) {
				const [solo] = (await read(spread, days)).formats;
				GATES.forEach((gate, g) => {
					const truth = new Set(spread.filter((h) => Number(h.data.cup) >= gate && (!days || h.t >= NOW.getTime() - days * 86_400_000)).map((h) => h.by)).size;
					expect(solo.least[g]).toBeLessThanOrEqual(truth);
					expect(solo.most[g]).toBeGreaterThanOrEqual(truth);
				});
			}
		}
	});

	it('keeps it too when players pass cups over, and go back for some of them', async () => {
		let s = 11;
		const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
		for (let round = 0; round < 25; round++) {
			const hits: Hit[] = [];
			for (let id = 0; id < 60; id++) {
				const phone = `Phone ${Math.floor(rnd() * 30)}`, best = Math.floor(rnd() * 34) - 6;
				const day = () => NOW.getTime() - Math.floor(rnd() * 40) * 86_400_000;
				for (let c = 0; c <= Math.min(best, CUPS - 1);) {
					hits.push(win(c, phone, { by: String(id) }, day()));
					if (c < 24 && c % 4 < 3 && rnd() < 0.4) {
						hits.push(skip(c, phone, { by: String(id) }, day()));
						if (rnd() < 0.3) hits.push(win(c + 1, phone, { by: String(id) }, day()));
						c = 4 * (Math.floor(c / 4) + 1);
					} else c++;
				}
			}
			for (const days of [0, 28, 7]) {
				const [solo] = (await read(hits, days)).formats;
				GATES.forEach((gate, g) => {
					const past = (h: Hit) => (h.name === 'cup_skip' ? 4 * Number(h.data.to) > gate : Number(h.data.cup) >= gate);
					const truth = new Set(hits.filter((h) => past(h) && (!days || h.t >= NOW.getTime() - days * 86_400_000)).map((h) => h.data.by)).size;
					expect(solo.least[g]).toBeLessThanOrEqual(truth);
					expect(solo.most[g]).toBeGreaterThanOrEqual(truth);
				});
			}
		}
	});

	it('counts who took the next level at once as past the cups passed over', async () => {
		// B wins the Bronze and the Argent, skips to Amateur and wins its Bronze; C only skips; D says no.
		const hits = [...climb(4, 'A'), win(0, 'B'), win(1, 'B'), skip(1, 'B'), win(4, 'B'), win(0, 'C'), skip(0, 'C'), win(0, 'D'), skip(0, 'D', { take: 'no' }), skip(0, 'E', { app_version: '1.0.41-beta26' })];
		const d = await read(hits), [solo, duo] = d.formats;
		expect(solo.wins.slice(0, 5)).toEqual([4, 2, 1, 1, 2]);
		expect(solo.passed!.slice(0, 5)).toEqual([4, 3, 3, 3, 2]);
		expect([solo.least[0], solo.most[0], solo.least[1]]).toEqual([3, 3, 0]);
		expect(duo.passed!.every((n) => n === 0)).toBe(true);
		expect(d.errors).toEqual([]);
	});

	it('asks for the levels skipped by format only once somebody skipped one', async () => {
		const none = umamiOf(climb(3, 'A')), some = umamiOf([...climb(3, 'A'), skip(0, 'B')]);
		await leagueFigures(none.api, SITE, NOW, 0);
		await leagueFigures(some.api, SITE, NOW, 0);
		expect([none, some].map((x) => x.calls.filter((c) => c.includes('cup_skip')))).toEqual([['values cup_skip.take'], ['values cup_skip.take', ...Array(3).fill('values cup_skip.cup')]]);
	});

	it('gives no figure at all when the skips cannot be read, filtered or waited for: the last good card stays', async () => {
		const hits = [...climb(3, 'A'), skip(0, 'B')];
		await expect(read(hits, 0, { fail: 'cup_skip' })).rejects.toThrow('500');
		await expect(read([skip(0, 'B'), skip(1, 'C')], 7, { noProperty: true })).rejects.toThrow('did not filter');
		await expect(read(hits, 0, {}, { until: 5, clock: () => 6 })).rejects.toThrow('time');
		expect((await read(climb(3, 'A'), 0, {}, { until: 5, clock: () => 6 })).formats[0].most[0]).toBe(1);
	});

	it('takes the least won cup on the way as the most', async () => {
		const hits = [...climb(3, 'A'), ...climb(3, 'B'), ...climb(3, 'C'), win(3, 'A'), win(3, 'A'), win(1, 'B')];
		const [solo] = (await read(hits)).formats;
		expect(solo.wins.slice(0, 5)).toEqual([3, 4, 3, 5, 0]);
		expect([solo.least[0], solo.most[0], solo.most[1]]).toEqual([3, 3, 0]);
	});

	it('keeps the three formats apart', async () => {
		const d = await read([...climb(7, 'A'), ...climb(3, 'B', 2), ...climb(3, 'C', 2)]);
		expect(d.formats.map((f) => [f.players, f.most[0], f.most[1]])).toEqual([[1, 1, 1], [2, 2, 0], [3, 0, 0]]);
	});

	it('counts the store builds only, lost cups never', async () => {
		const d = await read([
			win(3, 'A', { build: 'dev' }), win(3, 'B', { app_version: '1.0.36-beta2' }), { ...win(3, 'C'), host: `${HOST}.dev` }, win(3, 'D', { won: 'no' }),
			hit('2026-12-20T10:00:00Z', 'onboarding', { step: 'launch' }), hit('2026-12-20T10:00:00Z', 'onboarding', { step: 'player' }), hit('2026-12-20T10:00:00Z', 'onboarding', { step: 'launch', app_version: '1.0.36-beta2' }),
		]);
		expect(d.formats[0].wins.every((n) => n === 0)).toBe(true);
		expect(d.phones).toBe(1);
	});

	it('reads one phone once across small system updates', () => {
		const phone = (os: string) => phoneOf({ eventProperties: [{ dataKey: 'device_model', stringValue: 'iPhone17,3' }, { dataKey: 'os_version', stringValue: os }] });
		expect(phone('26.1')).toBe(phone('26.2.1'));
		expect(phone('18.6')).not.toBe(phone('26.1'));
		expect(phoneOf({ eventProperties: [] })).toBeNull();
		expect(phoneOf(null)).toBeNull();
	});

	it('on a period, counts who won at that level or higher in it, without the cups won before', async () => {
		const old = Date.parse('2026-11-20T10:00:00Z');
		const hits = [...Array.from({ length: 8 }, (_, c) => win(c, 'A', {}, old)), win(8, 'A'), win(9, 'A'), win(8, 'B')];
		const week = await read(hits, 7), all = await read(hits);
		// Three wins there, by at most one phone if every win had come: B's earlier ones are missing, and the phones seen
		// lift the upper bound, never under the lower one.
		expect([week.all, week.formats[0].least[1], week.formats[0].most[1]]).toEqual([false, 2, 2]);
		expect([all.all, all.formats[0].least[1], all.formats[0].most[1]]).toEqual([true, 2, 2]);
		expect(mostPast([5, 4, 3, 9, 0], 3)).toBe(3);
		expect(mostPast([0, 0, 0, 9, 2], 3, [50, 40, 30, 90, 8])).toBe(11);
		expect(mostPast([0, 0, 0, 9, 2], 3, [50, 40, 8, 90, 8])).toBe(8);
	});

	it('returns counts only: no phone model, no system version leaves', async () => {
		const text = JSON.stringify(await read([...climb(27, 'SM-A546B', 1), ...climb(27, 'iPhone17,3', 3)]));
		expect(text).not.toMatch(/SM-|iPhone|device|os_version|session/i);
	});

	it('stops at its time or its pages with a lower bound that still holds', async () => {
		const hits = Array.from({ length: 1500 }, (_, i) => [0, 1, 2, 3].map((c) => win(c, `P${i}`))).flat();
		const [solo] = (await read(hits)).formats;
		expect([solo.least[0], solo.most[0], solo.partial]).toEqual([1000, 1500, true]);
		const [late] = (await read(hits, 0, {}, { until: 5, clock: () => 6 })).formats;
		expect([late.least[0], late.most[0], late.partial]).toEqual([0, 1500, true]);
	});

	it('says what it could not read, and refuses an Umami that ignores the filters', async () => {
		const hits = [...climb(3, 'A'), win(0, 'B', { won: 'no' }), win(0, 'B', {}, undefined, 2)];
		const part = await read(hits, 0, { fail: 'events' });
		expect([part.formats[0].most[0], part.formats[0].least[0], part.errors.length]).toEqual([1, 0, 1]);
		expect((await read(hits, 0, { fail: 'onboarding' })).phones).toBeNull();
		await expect(read(hits, 0, { fail: 'cup_end' })).rejects.toThrow('500');
		await expect(read(hits, 0, { noProperty: true })).rejects.toThrow('did not filter');
	});

	it('asks nothing for the levels nobody won', async () => {
		const { api, calls } = umamiOf(climb(3, 'A'));
		await leagueFigures(api, SITE, NOW, 0);
		expect(calls.filter((c) => c.startsWith('events'))).toHaveLength(1);
		expect((await leagueFigures(api, SITE, NOW, 0)).from.slice(0, 10)).toBe('2026-11-10');
		expect(LEAGUES_FROM).toBe('2026-11-11');
	});

	it('knows Pétanque Game only', () => {
		expect([hasLeagues(SITE), hasLeagues({ name: 'x', domain: `${HOST}.dev` }), hasLeagues({ name: 'Pétanque Meet', domain: 'com.ludivenstudio.petanquemeet' }), hasLeagues(null)]).toEqual([true, true, false, false]);
	});
});

describe('the leagues action', () => {
	const env = { UMAMI_URL: 'https://u.test', UMAMI_USER: 'd', UMAMI_PASSWORD: 'pw', PROMO_ADMIN_USER_ID: 'a' };
	const OTHER = { id: '99999999-2222-3333-4444-555555555555', name: 'Pétanque Meet', domain: 'com.ludivenstudio.petanquemeet' };
	function handler(admin = true) {
		const { api } = umamiOf(climb(7, 'A'));
		const kept = new Map<string, unknown>(), asked: string[] = [];
		const fetchFn = (async (url: string | URL | Request) => {
			const u = new URL(String(url)), q = Object.fromEntries(u.searchParams), path = u.pathname.replace('/api', '');
			asked.push(path);
			const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
			if (path === '/auth/login') return ok({ token: 't' });
			if (path === '/websites') return ok({ data: [SITE, OTHER], count: 2 });
			if (path.endsWith('/event-data/values')) return ok((await api.values(q.event, q.propertyName, Number(q.startAt), Number(q.endAt), q)).map((c) => ({ value: c.key, total: c.count })));
			if (path.endsWith('/event-data')) return ok(await api.events(q.event, Number(q.startAt), Number(q.endAt), q, Number(q.page), Number(q.pageSize)));
			return new Response('{}', { status: 404 });
		}) as typeof fetch;
		const cache = { get: async (k: string) => (kept.has(k) ? { body: kept.get(k), fetchedAt: NOW.toISOString() } : null), put: async (k: string, b: unknown) => void kept.set(k, b) };
		const handle = statsHandler({ env, isAdmin: async () => admin, cache, fetch: fetchFn, now: () => NOW });
		const post = async (body: unknown) => {
			const r = await handle(new Request('https://f.test', { method: 'POST', body: JSON.stringify(body) }));
			return { status: r.status, body: await r.json() as LeagueFigures & { error?: string } };
		};
		return { post, asked, kept };
	}

	it('answers the admin with counts, then from its cache', async () => {
		const { post, asked, kept } = handler();
		const r = await post({ action: 'leagues', site: SITE.id, days: 0 });
		expect([r.status, r.body.formats[0].least.slice(0, 3), r.body.formats[0].most.slice(0, 3), r.body.cached]).toEqual([200, [1, 1, 0], [1, 1, 0], false]);
		const n = asked.length;
		expect((await post({ action: 'leagues', site: SITE.id, days: 0 })).body.cached).toBe(true);
		expect([asked.length, kept.size]).toEqual([n, 1]);
	});

	it('refuses a stranger, another app, an odd site or period', async () => {
		expect((await handler(false).post({ action: 'leagues', site: SITE.id, days: 0 })).status).toBe(403);
		const { post } = handler();
		expect((await post({ action: 'leagues', site: OTHER.id, days: 0 })).status).toBe(404);
		expect((await post({ action: 'leagues', site: SITE.id, days: 90 })).status).toBe(400);
		expect((await post({ action: 'leagues', site: SITE.id })).status).toBe(400);
		expect((await post({ action: 'leagues', site: '../x', days: 0 })).status).toBe(400);
	});
});

describe('the leagues card', () => {
	const ladder = { players: 1 as const, wins: Array.from({ length: CUPS }, (_, c) => 280 - c * 10), passed: Array.from({ length: CUPS }, (_, c) => 280 - c * 10), least: [40, 20, 10, 5, 2, 1, 0], most: [250, 210, 170, 130, 90, 50, 10], partial: false };
	const d: LeagueFigures = { generatedAt: '', id: 'x', days: 0, from: '', all: true, phones: 1000, formats: [ladder], errors: [] };

	it('gives a row per level reached, then the last cup', () => {
		const rows = leagueRows(d, ladder);
		expect(rows.map((r) => r.label)).toEqual([...LEVELS, 'Dernière coupe gagnée']);
		expect(rows.map((r) => Number(r.key))).toEqual(GATES);
		expect(rows[5].share).toEqual([0.001, 0.05]);
		expect([rows[0].step, rows[1].step, rows[6].step]).toEqual([null, 210 / 250, null].map((x, i) => (i === 2 ? 10 / 50 : x)));
	});

	it('has no share on a period or without the new phones, nor a step on too few wins', () => {
		expect(leagueRows({ ...d, all: false }, ladder)[0].share).toBeNull();
		expect(leagueRows({ ...d, phones: null }, ladder)[0].share).toBeNull();
		expect(leagueRows({ ...d, phones: 0 }, ladder)[0].share).toBeNull();
		expect(leagueRows({ ...d, phones: 100 }, ladder)[0].share).toEqual([0.4, 1]);
		expect(leagueRows(d, { ...ladder, passed: ladder.passed.map(() => 19) })[1].step).toBeNull();
	});

	it('counts the levels skipped in the passage, and reads a copy from before them', () => {
		const passed = ladder.wins.map((n, c) => (c === 7 ? n + 30 : n));
		expect(leagueRows(d, { ...ladder, passed })[1].step).toBe(240 / 250);
		expect(leagueRows(d, { ...ladder, passed: undefined } as never)[1].step).toBe(210 / 250);
	});

	it('writes a range, never one exact number', () => {
		const flat = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
		expect([rangeText(12, 41), rangeText(5, 5), rangeText(0, 3), rangeText(0, 0), flat(rangeText(1200, 3400))]).toEqual(['entre 12 et 41', '5 au plus', '3 au plus', 'aucun', 'entre 1 200 et 3 400']);
		expect(([[0.003, 0.0112], [0.12, 0.34], [0, 0.02], [0, 0], [0.0004, 0.02], [0.101, 0.104]] as [number, number][]).map((x) => flat(shareText(x)))).toEqual(['0,3 à 1,1 %', '12 à 34 %', "jusqu'à 2 %", '0 %', 'moins de 0,1 à 2 %', '10 %']);
		expect([stepText(null), flat(stepText(0.456)), flat(stepText(1.2))]).toEqual(['–', '46 %', 'plus de 100 %']);
	});
});
