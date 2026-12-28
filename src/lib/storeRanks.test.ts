import { describe, it, expect } from 'vitest';
import { CHART_COUNTRIES, PLAY_UA, RANK_APPS, RANK_WORDS, historyRows, readChart, readPlaySearch, storeRanks } from '../../supabase/functions/_shared/storeRanks.mjs';
import { statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';
import type { RankRow, Ranks } from '../../supabase/functions/_shared/storeRanks.d.mts';

const NOW = new Date('2026-12-09T08:00:00Z');
const PG = RANK_APPS[0];
const DG = RANK_APPS[3];
const entry = (id: number) => ({ id: { attributes: { 'im:id': String(id) } } });
const chart = (ids: number[]) => ({ feed: { entry: ids.map(entry) } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const playPage = (pkgs: string[]) => pkgs.map((p) => `<a href="/store/apps/details?id=${p}">x</a><a href="/store/apps/details?id=${p}">again</a>`).join('');

/** A fake of Apple's and Google's public pages: PG 34th in sports games, free, France; DG nowhere. */
function stores(opts: { failPlay?: boolean; failGenre?: number } = {}) {
	const calls: { url: string; init?: RequestInit }[] = [];
	const fetchFn = (async (url: string, init?: RequestInit) => {
		calls.push({ url, init });
		const u = new URL(url);
		if (u.pathname === '/lookup')
			return json({ results: [
				{ trackId: PG.apple, genreIds: ['6014', '7016'], genres: ['Games', 'Sports'] },
				{ trackId: DG.apple, genreIds: ['6014', '7012'], genres: ['Games', 'Puzzle'] },
			] });
		const m = u.pathname.match(/^\/(\w\w)\/rss\/(\w+)\/limit=200\/genre=(\d+)\/json$/);
		if (m) {
			const [, cc, list, genre] = m;
			if (Number(genre) === opts.failGenre) return new Response('busy', { status: 503 });
			const ids = Array.from({ length: 100 }, (_, i) => 1000 + i);
			if (cc === 'fr' && list === 'topfreeapplications' && genre === '7016') ids[33] = PG.apple;
			return json(chart(ids));
		}
		if (u.pathname === '/search') {
			const term = u.searchParams.get('term');
			return json({ results: term === 'pétanque' ? [{ trackId: 1 }, { trackId: 2 }, { trackId: 3 }, { trackId: PG.apple }] : [{ trackId: 9 }] });
		}
		if (u.host === 'play.google.com') {
			if (opts.failPlay) return new Response('<html>captcha</html>', { status: 200 });
			const q = u.searchParams.get('q');
			return new Response(playPage(q === 'boules' ? ['a.b', PG.package] : ['a.b', 'c.d']), { status: 200 });
		}
		return new Response('not found', { status: 404 });
	}) as typeof fetch;
	return { fetchFn, calls };
}

describe('storeRanks', () => {
	it('reads chart ids, a single entry and Play packages in order, once each', () => {
		expect(readChart(chart([5, 6]))).toEqual([5, 6]);
		expect(readChart({ feed: { entry: entry(7) } })).toEqual([7]);
		expect(readChart({ feed: {} })).toEqual([]);
		expect(readPlaySearch(playPage(['x.y', 'z.w', 'x.y']))).toEqual(['x.y', 'z.w']);
	});

	it("ranks each app in its own genres only, and says « out of the top 100 » with a null", async () => {
		const { fetchFn } = stores();
		const r = await storeRanks(fetchFn, NOW, { gapMs: 0, playGapMs: 0 });
		const pgFree = r.charts.find((c) => c.app === PG.app && c.country === 'fr' && c.list === 'free' && c.genre === 7016);
		expect(pgFree).toMatchObject({ rank: 34, depth: 100, genreName: 'Jeux de sport' });
		expect(r.charts.filter((c) => c.app === PG.app && c.rank != null)).toHaveLength(1);
		// PG's genres (games, sports games) × the countries × free and grossing; never the puzzle chart.
		expect(r.charts.filter((c) => c.app === PG.app)).toHaveLength(2 * CHART_COUNTRIES.length * 2);
		expect(r.charts.some((c) => c.app === PG.app && c.genre === 7012)).toBe(false);
		expect(r.charts.filter((c) => c.app === DG.app).every((c) => c.rank === null)).toBe(true);
		expect(r.errors).toEqual([]);
	});

	it('ranks every app found by a search, and keeps a null line for the words of its own', async () => {
		const { fetchFn } = stores();
		const r = await storeRanks(fetchFn, NOW, { gapMs: 0, playGapMs: 0 });
		expect(r.searches.find((s) => s.app === PG.app && s.store === 'appstore' && s.word === 'pétanque' && s.country === 'fr')).toMatchObject({ rank: 4, depth: 4 });
		expect(r.searches.find((s) => s.app === PG.app && s.store === 'play' && s.word === 'boules')).toMatchObject({ rank: 2, depth: 2 });
		expect(r.searches.find((s) => s.app === DG.app && s.store === 'appstore' && s.word === 'match 3' && s.country === 'fr')).toMatchObject({ rank: null });
		// Dragon's Gems has no line for a pétanque word it was not found by.
		expect(r.searches.some((s) => s.app === DG.app && s.word === 'pétanque')).toBe(false);
	});

	it("reads Play in French for France with a browser's User-Agent, one page per French word, and never twice", async () => {
		const { fetchFn, calls } = stores();
		await storeRanks(fetchFn, NOW, { gapMs: 0, playGapMs: 0 });
		const play = calls.filter((c) => c.url.startsWith('https://play.google.com/'));
		const fr = RANK_WORDS.filter((w) => w.country === 'fr');
		expect(play).toHaveLength(fr.length);
		expect(new Set(play.map((c) => c.url)).size).toBe(fr.length);
		for (const c of play) {
			expect(c.url).toContain('hl=fr&gl=FR');
			expect((c.init?.headers as Record<string, string>)['User-Agent']).toBe(PLAY_UA);
		}
		expect(calls.filter((c) => c.url.startsWith('https://itunes.apple.com/search'))).toHaveLength(RANK_WORDS.length);
	});

	it('names what it could not read and goes on: a chart that fails, a Play page with no app', async () => {
		const { fetchFn } = stores({ failGenre: 7016, failPlay: true });
		const r = await storeRanks(fetchFn, NOW, { gapMs: 0, playGapMs: 0 });
		expect(r.errors.some((e) => e.startsWith('App Store fr, free Jeux de sport : 503'))).toBe(true);
		expect(r.errors.some((e) => e.startsWith('Google Play, recherche « pétanque » : page illisible'))).toBe(true);
		expect(r.charts.some((c) => c.genre === 7016)).toBe(false);
		expect(r.searches.some((s) => s.store === 'play')).toBe(false);
		expect(r.searches.some((s) => s.store === 'appstore' && s.rank === 4)).toBe(true);
	});

	it('turns a reading into the rows of its Paris day', async () => {
		const { fetchFn } = stores();
		// 23:30 UTC on the 9th is already the 10th in Paris.
		const r = await storeRanks(fetchFn, new Date('2026-12-09T23:30:00Z'), { gapMs: 0, playGapMs: 0 });
		const rows = historyRows(r);
		expect(rows).toHaveLength(r.charts.length + r.searches.length);
		expect(rows.every((x) => x.day === '2026-12-10')).toBe(true);
		expect(rows).toContainEqual({ day: '2026-12-10', app: PG.app, store: 'appstore', list: 'free', country: 'fr', scope: '7016', rank: 34 });
		expect(rows).toContainEqual({ day: '2026-12-10', app: PG.app, store: 'play', list: 'search', country: 'fr', scope: 'boules', rank: 2 });
	});
});

describe('stats-admin ranks action', () => {
	const post = (b: unknown) => new Request('https://f.example/stats-admin', { method: 'POST', body: JSON.stringify(b) });
	const memCache = () => {
		const m = new Map<string, { body: unknown; fetchedAt: string }>();
		return { m, get: async (k: string) => m.get(k) ?? null, put: async (k: string, body: unknown) => void m.set(k, { body, fetchedAt: clock.at.toISOString() }) };
	};
	const clock = { at: NOW };
	const make = (cache: ReturnType<typeof memCache>, ranks?: { save(rows: RankRow[]): Promise<void>; since(day: string): Promise<RankRow[]> }) => {
		const { fetchFn, calls } = stores();
		const handle = statsHandler({
			env: { PROMO_ADMIN_USER_ID: 'raph' } as never, isAdmin: async () => true, cache, ranks, fetch: fetchFn,
			now: () => clock.at, ranksOptions: { gapMs: 0, playGapMs: 0 },
		});
		return { handle, calls };
	};

	it('saves the day, sends the history back, and reads the stores again only after 2 hours, or 30 minutes on « Actualiser »', async () => {
		clock.at = NOW;
		const saved: RankRow[] = [];
		const old: RankRow = { day: '2026-12-01', app: PG.app, store: 'appstore', list: 'free', country: 'fr', scope: '7016', rank: 40 };
		const cache = memCache();
		const { handle, calls } = make(cache, { save: async (rows) => void saved.push(...rows), since: async (day) => [old, ...saved.filter((r) => r.rank != null && r.day >= day)] });
		const first = (await (await handle(post({ action: 'ranks' }))).json()) as Ranks;
		expect(first.cached).toBe(false);
		expect(saved.length).toBe(first.charts.length + first.searches.length);
		expect(first.history?.[0]).toEqual(old);
		expect(first.history?.some((r) => r.day === '2026-12-09' && r.rank === 34)).toBe(true);
		const read = calls.length;
		clock.at = new Date(NOW.getTime() + 29 * 60_000);
		expect(((await (await handle(post({ action: 'ranks', refresh: true }))).json()) as Ranks).cached).toBe(true);
		expect(calls.length).toBe(read);
		clock.at = new Date(NOW.getTime() + 30 * 60_000);
		expect(((await (await handle(post({ action: 'ranks', refresh: true }))).json()) as Ranks).cached).toBe(false);
		expect(calls.length).toBe(read * 2);
		const second = clock.at.getTime();
		clock.at = new Date(second + 119 * 60_000);
		expect(((await (await handle(post({ action: 'ranks' }))).json()) as Ranks).cached).toBe(true);
		clock.at = new Date(second + 120 * 60_000);
		expect(((await (await handle(post({ action: 'ranks' }))).json()) as Ranks).cached).toBe(false);
		expect(calls.length).toBe(read * 3);
	});

	it('peeks at the last reading whatever its age, and never reads the stores for it', async () => {
		clock.at = NOW;
		const cache = memCache();
		const { handle, calls } = make(cache);
		expect((await handle(post({ action: 'ranks', peek: true }))).status).toBe(404);
		expect(calls).toHaveLength(0);
		await handle(post({ action: 'ranks' }));
		const read = calls.length;
		clock.at = new Date(NOW.getTime() + 3 * 86_400_000);
		const peek = await handle(post({ action: 'ranks', peek: true }));
		expect(peek.status).toBe(200);
		expect(((await peek.json()) as Ranks).cached).toBe(true);
		expect(calls.length).toBe(read);
	});

	it('still answers with the day when the history table is missing, and says so', async () => {
		clock.at = NOW;
		const { handle } = make(memCache(), { save: async () => { throw new Error('relation "public.store_ranks" does not exist'); }, since: async () => [] });
		const r = (await (await handle(post({ action: 'ranks' }))).json()) as Ranks;
		expect(r.charts.length).toBeGreaterThan(0);
		expect(r.history).toBeUndefined();
		expect(r.errors).toContain('Historique : relation "public.store_ranks" does not exist');
	});
});
