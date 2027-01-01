// A month read once and kept (/admin/mois/), over a made-up Umami: figures, cuts, failures, one reading at a time.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cacheSlot, type statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { SITE_WEBSITE_ID } from '../../supabase/functions/_shared/campaigns.mjs';
import { endingMonth, monthRange, newVersions, readGiven, readUntil, type MonthFigures } from '../../supabase/functions/_shared/months.mjs';

const PG = '11111111-1111-4111-8111-111111111111', SCAN = '22222222-2222-4222-8222-222222222222', HOUR = 3_600_000;
const ENV = { UMAMI_URL: 'https://stats.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'secret-word', PROMO_ADMIN_USER_ID: 'raph' };
beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-01-04T10:00:00Z') }));
afterEach(() => void vi.useRealTimers());
const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const day = (d: string, n: number, event: string) => ({ x: event, t: `${d} 00:00:00`, y: n });

/** What the made-up Umami answers to one question. */
function umami(url: string): unknown {
	const u = new URL(url), q = u.searchParams, path = u.pathname, pg = path.includes(PG);
	const event = q.get('event') ?? '', epf = q.get('epf0') ?? '';
	if (path.endsWith('/sessions/stats')) return pg ? { visitors: q.get('startAt') === String(monthRange('2026-12')!.start) ? 900 : 800, visits: 2000 } : { visitors: 50, visits: 60 };
	if (path.endsWith('/stats')) return { pageviews: 4321, visitors: 9, visits: 9 };
	if (path.endsWith('/metrics') && q.get('type') === 'event') return path.includes(SITE_WEBSITE_ID) ? [] : pg ? ['app_open', 'match_end', 'match_start'].map((x) => ({ x, y: 5 })) : ['app_open', 'scan_completed'].map((x) => ({ x, y: 5 }));
	if (path.endsWith('/metrics')) return pg ? [{ x: 'com.ludivenstudio.petanquegame', y: 9 }, { x: 'com.ludivenstudio.petanquegame.beta', y: 2 }] : [{ x: 'com.ludivenstudio.petanquescan', y: 3 }];
	if (path.endsWith('/events/series')) {
		if (event === 'app_open') return pg ? [day('2026-11-02', 10, event), day('2026-11-30', 20, event), day('2026-12-01', 40, event), day('2026-12-31', 2, event)] : [];
		if (event === 'match_end') return epf.endsWith('.free') ? [day('2026-12-24', 30, event)] : [];
		if (event === 'match_start') return epf.endsWith('.online') ? [day('2026-12-24', 8, event), day('2026-12-25', 2, event)] : [];
		if (event === 'scan_completed') return [day('2026-12-05', 7, event)];
	}
	if (path.endsWith('/event-data/values')) return Number(q.get('endAt')) - Number(q.get('startAt')) < 86_400_000 ? [{ value: '1.0.38', total: 100 }] : [{ value: '1.0.38', total: 500 }, { value: '1.0.39', total: 400 }, { value: '1.0.40', total: 300 }, { value: '1.0.41', total: 1 }, { value: '1.0.12', total: 9 }];
	throw new Error(`not expected: ${url}`);
}

function made({ answer = (p: string): Promise<Response> | Response | null => reply(umami(p)), totals = undefined as undefined | (() => Promise<{ rows: { day: string; what: string; n: number }[]; since: Record<string, string> }>) } = {}) {
	const rows = new Map<string, { body: unknown; fetchedAt: string }>(), asked: string[] = [], lines: string[] = [];
	const state = { answer, now: 0, most: 0, unreadable: '', teams: () => reply({ data: [] }) };
	const deps: Parameters<typeof statsHandler>[0] = {
		env: ENV, isAdmin: async () => true, now: () => new Date(), log: (l) => void lines.push(l), totals,
		tables: { count: async (_t, where) => (String(where.find((w) => w[0] === 'gte')?.[2]).startsWith('2026-11-30') ? 12 : 5), sum: async () => 0 },
		cache: {
			get: async (k: string) => {
				if (state.unreadable && k === cacheSlot(state.unreadable)) throw new Error('down');
				return rows.get(k) ?? null;
			},
			put: async (k: string, body: unknown) => void rows.set(k, { body: structuredClone(body), fetchedAt: new Date().toISOString() }),
			claim: async (k: string, ms: number) => {
				const held = rows.get(k);
				if (held && Date.now() - Date.parse(held.fetchedAt) <= ms) return null;
				rows.set(k, { body: { mine: 'x' }, fetchedAt: new Date().toISOString() });
				return 'x';
			},
			free: async (k: string) => void rows.set(k, { body: {}, fetchedAt: new Date(0).toISOString() }),
		},
		fetch: (async (url: string) => {
			const p = String(url);
			if (p.includes('/auth/login')) return reply({ token: 't' });
			if (/\/api\/websites\?/.test(p)) return reply({ data: [{ id: PG, name: 'Pétanque Game', domain: 'com.ludivenstudio.petanquegame' }, { id: SCAN, name: 'Pétanque Scan', domain: 'com.ludivenstudio.petanquescan' }] });
			if (/teams/.test(p)) return state.teams();
			if (p.endsWith(`/websites/${SITE_WEBSITE_ID}`)) return reply({ id: SITE_WEBSITE_ID, name: 'Ludiven Studio', domain: 'www.ludiven-studio.fr' });
			asked.push(p);
			state.most = Math.max(state.most, ++state.now);
			try {
				return (await state.answer(p)) ?? await new Promise<Response>(() => undefined);
			} finally {
				state.now--;
			}
		}) as unknown as typeof fetch,
	};
	/** Each question on a worker of its own: the function counts its time from the worker's start. */
	const ask = async (payload: object = {}, seconds = 130) => {
		vi.resetModules();
		const handle = (await import('../../supabase/functions/_shared/statsAdmin.mjs')).statsHandler(deps);
		let res: Response | null = null;
		void handle(new Request('https://x', { method: 'POST', body: JSON.stringify({ action: 'month', month: '2026-12', ...payload }) })).then((r) => { res = r; });
		for (let i = 0; i <= seconds && !res; i++) await vi.advanceTimersByTimeAsync(1_000);
		const r = res as Response | null;
		return r ? { status: r.status, ...(await r.json()) } as MonthFigures & { status: number } : null;
	};
	return { rows, asked, lines, state, ask };
}
const pgOf = (m: MonthFigures | null) => m!.apps.find((a) => a.id === PG)!;

describe('a month of the past', () => {
	it('reads each figure once, one question at a time, then never asks again', async () => {
		const f = made();
		const m = await f.ask();
		expect(m).toMatchObject({ status: 200, complete: true, pending: false, error: null, from: '2026-12-01', to: '2026-12-31', days: 31, readUntil: '2027-01-05' });
		expect(pgOf(m)).toMatchObject({
			visitors: 900, visits: 2000, visitors28: 800,
			fresh: { total: 42, before: { total: 30, from: '2026-11-02' } },
			// 30 against the computer, and 10 starts online: 5 games, each phone sends its own.
			games: { total: 35, unit: 'game', parts: [{ label: "contre l'ordinateur", count: 30 }, { label: 'en ligne', count: 5 }], byDay: { '2026-12-24': 34, '2026-12-25': 1 } },
			versions: [{ version: '1.0.40', launches: 300 }, { version: '1.0.39', launches: 400 }],
		});
		expect(m!.apps.find((a) => a.id === SCAN)).toMatchObject({ games: { total: 7, unit: 'scan' }, fresh: null });
		expect(m!.apps.find((a) => a.website)).toMatchObject({ visitors: 50, views: 4321, games: null });
		expect(m!.db).toEqual([{ app: 'petanque-meet', count: 12, before: 5 }]);
		expect(f.state.most).toBe(1);
		const n = f.asked.length;
		expect(new Set(f.asked).size).toBe(n);
		vi.setSystemTime(new Date('2027-06-01T10:00:00Z'));
		expect(pgOf(await f.ask())).toMatchObject({ visitors: 900, games: { total: 35 } });
		expect(f.asked.length).toBe(n);
	});

	it('goes on where it stopped when its time is up', async () => {
		const f = made({ answer: async (p) => { await new Promise((r) => setTimeout(r, 12_000)); return reply(umami(p)); } });
		const first = await f.ask();
		expect(first).toMatchObject({ complete: false, pending: true, error: null });
		for (let i = 0; i < 12; i++) if ((await f.ask())!.complete) break;
		expect(await f.ask()).toMatchObject({ complete: true });
		expect(new Set(f.asked).size).toBe(f.asked.length);
	});

	it('says a refused question, keeps the others and asks it again last', async () => {
		const f = made();
		f.state.answer = (p) => (p.includes(PG) && p.includes('/sessions/stats') ? reply({}, 504) : reply(umami(p)));
		const m = await f.ask();
		expect(m).toMatchObject({ status: 200, complete: false, pending: true, error: expect.stringMatching(/Pétanque Game, visits/) });
		// Nothing is known of it yet: no line, rather than a 0.
		expect(pgOf(m)).toBeUndefined();
		expect(f.lines.filter((l) => l.startsWith('stats-admin failure month source-504'))).toHaveLength(1);
		await f.ask();
		expect(f.asked.filter((p) => p.includes(SCAN)).length).toBeGreaterThan(3);
		f.state.answer = (p) => reply(umami(p));
		expect(pgOf(await f.ask())).toMatchObject({ visitors: 900, visitors28: 800 });
	});

	it('ends before its worker when Umami never answers, and never counts it as 0', async () => {
		const f = made({ answer: () => null });
		const m = await f.ask();
		expect(m).toMatchObject({ status: 200, pending: true, error: expect.stringMatching(/no answer in 60 s|aborted|timeout/i) });
		expect(m!.apps).toEqual([]);
	});

	it('stops from the page after the question being answered, for everybody, until it is told to go on', async () => {
		const f = made({ answer: async (p) => { await new Promise((r) => setTimeout(r, 5_000)); return reply(umami(p)); } });
		const reading = f.ask();
		await vi.advanceTimersByTimeAsync(12_000);
		expect(await f.ask({ stop: true })).toMatchObject({ pending: true, stopped: true });
		const asked = f.asked.length;
		expect(await reading).toMatchObject({ pending: true, stopped: true, complete: false });
		expect(f.asked.length).toBeLessThanOrEqual(asked + 1);
		const n = f.asked.length;
		expect(await f.ask()).toMatchObject({ stopped: true });
		expect(f.asked.length).toBe(n);
		expect(await f.ask({ go: true })).toMatchObject({ stopped: false });
		expect(f.asked.length).toBeGreaterThan(n);
	});

	it('gives a question that took too long more time at the next call', async () => {
		const f = made({ answer: async (p) => { await new Promise((r) => setTimeout(r, p.includes('event-data/values') ? 80_000 : 50)); return reply(umami(p)); } });
		for (let i = 0; i < 14; i++) if ((await f.ask({}, 150))!.complete) break;
		expect(pgOf(await f.ask()).versions).toHaveLength(2);
	});

	it('lets one reading run at a time, and a look reads nothing', async () => {
		const f = made();
		expect(await f.ask({ peek: true })).toMatchObject({ status: 200, pending: true, apps: [] });
		f.rows.set('month-reading', { body: { mine: 'other' }, fetchedAt: new Date().toISOString() });
		expect(await f.ask()).toMatchObject({ pending: true, reading: true });
		expect(f.asked).toEqual([]);
		// A reading cut with its worker does not hold the next one for ever.
		vi.setSystemTime(Date.now() + 151_000);
		expect(await f.ask()).toMatchObject({ complete: true });
	});

	it('past 35 days reads the launches only, and says the rest is gone', async () => {
		vi.setSystemTime(new Date('2027-01-05T22:30:00Z'));
		expect(await made().ask({ peek: true })).toMatchObject({ late: false });
		vi.setSystemTime(new Date('2027-01-05T23:30:00Z'));
		const f = made();
		const m = await f.ask();
		expect(m).toMatchObject({ complete: true, late: true });
		expect(pgOf(m)).toMatchObject({ visitors: null, games: null, fresh: { total: 42 } });
		expect(f.asked.every((p) => p.includes('event=app_open'))).toBe(true);
	});

	it('refuses a month that runs, an older one and a word', async () => {
		const f = made();
		for (const [month, error] of [['2027-01', 'month not over'], ['2026-11', 'bad month'], ['x', 'bad month'], [undefined, 'bad month']]) expect(await f.ask({ month })).toMatchObject({ status: 400, error });
	});

	it('never writes over a month it could not read', async () => {
		const f = made();
		await f.ask();
		const kept = structuredClone(f.rows.get('month-2026-12'));
		f.state.unreadable = 'month-2026-12';
		expect(await f.ask()).toMatchObject({ status: 502 });
		expect(f.rows.get('month-2026-12')).toEqual(kept);
	});
});

describe('what must not be kept for good', () => {
	it('a list of websites refused or cut short: the month stays open', async () => {
		const f = made();
		for (const teams of [() => reply({}, 500), () => reply({ data: [], count: 3 }), () => reply({ error: 'x' })]) {
			f.state.teams = teams;
			expect(await f.ask()).toMatchObject({ complete: false, pending: true, error: expect.any(String) });
		}
		f.state.teams = () => reply({ data: [] });
		expect(await f.ask()).toMatchObject({ complete: true });
	});
	it.each([['sessions/stats', {}], ['sessions/stats', { visitors: null, visits: 2 }], ['type=event', { error: 'x' }], ['events/series', { error: 'x' }], ['event-data/values', [{ value: '1.0.40' }]], ['type=host', {}]])('an answer of another shape to %s: %j', async (part, body) => {
		const f = made({ answer: (p) => reply(p.includes(PG) && p.includes(part) ? body : umami(p)) });
		for (let i = 0; i < 3; i++) expect(await f.ask()).toMatchObject({ complete: false, error: expect.any(String) });
		f.state.answer = (p) => reply(umami(p));
		for (let i = 0; i < 3; i++) await f.ask();
		expect(pgOf(await f.ask())).toMatchObject({ visitors: 900, games: { total: 35 } });
	});
	it('a month another call has ended since is not read again', async () => {
		const f = made();
		const [a, b] = await Promise.all([f.ask(), f.ask()]);
		expect([a!.complete, b!.complete].filter(Boolean)).toHaveLength(1);
		expect(f.rows.get('month-2026-12')!.body).toMatchObject({ complete: true });
		expect(new Set(f.asked).size).toBe(f.asked.length);
	});
	it('a part of the games does not pass for all of them, this month nor the next', async () => {
		const f = made({ answer: (p) => (p.includes('match_start') ? reply({}, 504) : reply(umami(p))) });
		expect(pgOf(await f.ask())).toMatchObject({ visitors: 900, games: null });
		vi.setSystemTime(new Date('2027-01-07T10:00:00Z'));
		const late = await f.ask();
		expect(late).toMatchObject({ complete: true, late: true });
		expect(pgOf(late).games).toBeNull();
	});
	it('new players counted from late in the month before are not compared', async () => {
		const f = made({ answer: (p) => reply(p.includes('event=app_open') && p.includes('series') && p.includes(PG) ? [day('2026-11-12', 200, 'app_open'), day('2026-12-01', 40, 'app_open')] : umami(p)) });
		expect(pgOf(await f.ask()).fresh).toMatchObject({ total: 40, before: null });
	});
	it('counts 28 days of the calendar across a clock change', () => {
		expect(new Date(monthRange('2027-03')!.start28).toISOString()).toBe('2027-03-03T23:00:00.000Z');
		expect(new Date(monthRange('2027-10')!.start28).toISOString()).toBe('2027-10-03T22:00:00.000Z');
	});
});

describe('what no source keeps', () => {
	const reviews = { apps: [{ app: 'petanque-game', name: 'Pétanque Game', last30: {}, stores: [{ app: 'petanque-game', store: 'play', live: true, average: 4.5, count: 10, url: 'u' }] }], reviews: [{ text: 'a player wrote this' }] };
	it('keeps the ratings of the last two days, without any review, rather than those of the day it is read', async () => {
		vi.setSystemTime(new Date('2026-12-31T20:00:00Z'));
		const f = made();
		f.rows.set('reviews', { body: reviews, fetchedAt: '2026-12-31T19:00:00Z' });
		await f.ask({ month: '2026-12', peek: true });
		vi.setSystemTime(new Date('2027-01-04T10:00:00Z'));
		f.rows.set('reviews', { body: { apps: [] }, fetchedAt: '2027-01-04T09:00:00Z' });
		const m = await f.ask();
		expect(m!.near!.ratings).toEqual({ at: '2026-12-31T19:00:00Z', apps: [{ app: 'petanque-game', name: 'Pétanque Game', stores: [{ app: 'petanque-game', store: 'play', live: true, average: 4.5, count: 10 }] }] });
		expect(JSON.stringify([...f.rows].filter(([k]) => k.startsWith('month')))).not.toContain('a player wrote');
	});
	it('keeps a copy of the day before when the last one cannot be read again', async () => {
		vi.setSystemTime(new Date('2026-12-30T20:00:00Z'));
		const f = made();
		f.rows.set('reviews', { body: reviews, fetchedAt: '2026-12-30T19:00:00Z' });
		await f.ask({ peek: true });
		vi.setSystemTime(new Date('2026-12-31T20:00:00Z'));
		f.state.unreadable = 'reviews';
		await f.ask({ peek: true });
		expect(f.rows.get('month-end-2026-12')!.body).toMatchObject({ ratings: { at: '2026-12-30T19:00:00Z' } });
	});
	it('takes the day’s ratings up to ten days after the month, none later', async () => {
		const f = made();
		f.rows.set('reviews', { body: reviews, fetchedAt: '2027-01-04T09:00:00Z' });
		expect((await f.ask())!.near!.ratings!.at).toBe('2027-01-04T09:00:00Z');
		vi.setSystemTime(new Date('2027-01-20T10:00:00Z'));
		expect((await made().ask())!.near).toBeNull();
	});
	it('knows a month’s last two days', () => {
		expect(endingMonth(new Date('2026-12-29T22:00:00Z'))).toBeNull();
		expect(endingMonth(new Date('2026-12-30T12:00:00Z'))).toBe('2026-12');
		expect(endingMonth(new Date('2026-12-31T23:30:00Z'))).toBeNull();
	});
});

describe('totals from elsewhere', () => {
	const row = { app: 'petanque-game', key: 'visitors', label: 'visiteurs', value: 7, from: '2026-12-01', to: '2026-12-31', source: 'Umami', readAt: '2027-01-04' };
	it('takes whole lines only, a source and dates with them', async () => {
		expect(readGiven({ rows: [row, { ...row, source: '' }, { ...row, readAt: 'soon' }, { ...row, value: '7' }, { ...row, value: -1 }, null] })).toEqual([row]);
		expect(readGiven(null)).toEqual([]);
		const f = made();
		f.rows.set('month-given-2026-12', { body: { rows: [row] }, fetchedAt: '2027-01-04T09:00:00Z' });
		expect((await f.ask({ peek: true }))!.given).toEqual([row]);
	});
	it('gives the database’s daily totals, and goes without them when the table is not there', async () => {
		const all = { rows: [{ day: '2026-12-16', what: 'rated_won', n: 4 }], since: { rated_won: '2026-12-16' } };
		expect((await made({ totals: async () => all }).ask())!.totals).toEqual(all);
		expect(await made({ totals: async () => { throw new Error('no table'); } }).ask()).toMatchObject({ status: 200, complete: true, totals: null });
	});
});

it('counts a month across the clock change, and the last day it can be read', () => {
	expect(monthRange('2027-03')).toMatchObject({ days: 31, first: '2027-03-01', last: '2027-03-31' });
	expect((monthRange('2027-03')!.end - monthRange('2027-03')!.start) / HOUR).toBe(31 * 24 - 1);
	expect([readUntil('2026-12'), readUntil('2027-02')]).toEqual(['2027-01-05', '2027-03-08']);
	expect(monthRange('2026-13')).toBeNull();
});
it('names no new version without the first day’s launches', () => expect(newVersions([{ key: '1.0.2', count: 50 }], [])).toBeNull());
