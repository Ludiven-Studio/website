// The pages on an iPhone that stopped at iOS 15 (iPhone 6s, 7, SE): the browser functions Safari only got later are taken away,
// then every game and the map must open without an error. esbuild lowers the syntax (astro.config.mjs, safari15); nothing
// lowers a missing function, and a pattern like /(?<=-)/ only throws the day it runs (27/12: one contest with no poster
// took the whole Pétanque Meet map down).
// Usage: node scripts/check-old-safari.mjs [page …]   (needs `npm run build` first)
import { existsSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

// Git Bash turns « /jeux/snake/ » into a Windows path.
const named = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((a) => a.replace(/^.*?\/Git\//, '/'));
const GAMES = readdirSync('dist/jeux', { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`dist/jeux/${d.name}/index.html`));
const PAGES = named.length ? named : ['/', '/jeux/', '/petanque-meet/', '/courses/', '/jeux/defi/', '/petanque-game/', '/dragons-gems/', ...GAMES.map((g) => `/jeux/${g.name}/`)];
const soon = new Date(Date.now() + 5 * 86_400_000).toISOString();
const CONTEST = {
	id: '22222222-2222-4222-8222-222222222222', spot_id: 's1', club_name: 'La Boule de Saint-Romain-de-Surieu', title: 'Concours de Saint-Romain-de-Surieu', starts_at: soon, last_starts_at: soon,
	format: 'doublette', category: 'open', entry_fee_cents: 1000, contests: null, details: null, contact_phone: null, poster_status: 'none', poster_url: null, poster_thumb_url: null, organizer_tag: null,
	status: 'open', hidden: false, created_at: soon, approval_declared: null, approval_source: null, lat: 46.6, lng: 2.4, label: 'Boulodrome', commune: 'Saint-Romain',
};

const server = await startServer(4398);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const bad = [];
let next = 0, control = 0;
const visit = async (path) => {
	const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
	await ctx.addInitScript(() => {
		// What Safari 15.8, the last one there, does not have.
		for (const [o, names] of [[Array.prototype, ['toSorted', 'toReversed', 'toSpliced', 'with']], [Object, ['groupBy']], [Promise, ['withResolvers']],
			[CanvasRenderingContext2D.prototype, ['roundRect']], [AbortSignal, ['timeout', 'any']], [window, ['requestIdleCallback', 'OffscreenCanvas']]]) for (const n of names) delete o[n];
		const Real = RegExp;
		const old = (p) => { if (/\(\?<[=!]/.test(typeof p === 'string' ? p : p?.source ?? '')) throw new SyntaxError('Invalid regular expression: invalid group specifier name'); };
		window.RegExp = new Proxy(Real, { construct: (R, a) => (old(a[0]), new R(...a)), apply: (R, _t, a) => (old(a[0]), R(...a)) });
	});
	await ctx.route('**/*', async (r) => {
		const url = new URL(r.request().url());
		if (url.hostname === 'localhost') return r.continue();
		if (url.pathname.endsWith('/functions/v1/meetups')) return r.fulfill({ json: { events: [], spots: [], tournaments: [CONTEST] }, headers: { 'Access-Control-Allow-Origin': '*' } });
		return r.abort();
	});
	const page = await ctx.newPage(), errors = new Set();
	page.on('pageerror', (e) => errors.add(e.message.slice(0, 160)));
	await page.goto(server.base + path, { waitUntil: 'load', timeout: 45_000 });
	await page.waitForTimeout(2500);
	if (path === '/petanque-meet/') control = await page.locator('.re-cp-title').count();
	await ctx.close();
	return [...errors];
};
try {
	await Promise.all(Array.from({ length: 4 }, async () => {
		while (next < PAGES.length) {
			const path = PAGES[next++];
			const errors = await visit(path).catch((e) => ['did not open: ' + e.message.slice(0, 120)]);
			if (errors.length) bad.push(`${path}: ${errors.join(' | ')}`);
		}
	}));
} finally {
	await browser.close();
	server.stop();
}
// The contest must really be on the map, or this proves nothing.
if (PAGES.includes('/petanque-meet/') && control === 0) bad.push('/petanque-meet/: the contest with no poster is not on the map');
console.log(bad.length ? `check-old-safari: ${bad.length} page(s) fail\n  ${bad.join('\n  ')}` : `check-old-safari: ${PAGES.length} pages open on iOS 15's functions`);
process.exit(bad.length ? 1 : 0);
