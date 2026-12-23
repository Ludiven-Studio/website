// The clips of Pétanque Game's download page (GameReel.astro), on the built site: the store button whole in the first
// view in five languages, one clip fetched at a time, the pause, the dots, no video with reduced motion or a data
// saver, no layout shift, and a tap on each store button counted once with the ad's utm.
//   node scripts/check-game-reel.mjs [--port 4486]
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const i = process.argv.indexOf('--port');
const PORT = i > 0 ? Number(process.argv[i + 1]) : 4486;
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PAGES = ['/petanque-game/telecharger/', '/en/petanque-game/download/', '/es/petanque-game/descargar/', '/de/petanque-game/herunterladen/', '/it/petanque-game/scarica/'];
const VIEWS = [['Android 360', 360, 640, ANDROID], ['iPhone 390', 390, 664, IPHONE], ['Android 412', 412, 760, ANDROID], ['iPhone SE', 375, 553, IPHONE], ['computer', 1366, 768, undefined]];
const AD = '?utm_source=meta&utm_medium=paid&utm_campaign=1024&utm_content=ios';
const UMAMI = 'window.umami = { track: (n, d) => (window.__events = window.__events || []).push([n, d]) };';

const server = await startServer(PORT);
const browser = await chromium.launch();
let failed = 0;
const check = (ok, m) => {
	if (!ok) failed++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${m}`);
};
const open = async ({ width = 360, height = 640, userAgent = ANDROID, path = PAGES[0], init, ...more } = {}) => {
	const ctx = await browser.newContext({ viewport: { width, height }, userAgent, isMobile: !!userAgent, hasTouch: !!userAgent, serviceWorkers: 'block', ...more });
	const clips = [];
	await ctx.route('**/*', (r) => {
		const u = new URL(r.request().url());
		if (/play\.google\.com|apps\.apple\.com/.test(u.hostname)) return r.fulfill({ contentType: 'text/html', body: 'store' });
		if (u.hostname !== 'localhost') return u.pathname.endsWith('/script.js') ? r.fulfill({ contentType: 'text/javascript', body: UMAMI }) : r.abort();
		return r.continue();
	});
	const page = await ctx.newPage();
	page.on('request', (r) => {
		const m = /([\w-]+)\.(webm|mp4)$/.exec(new URL(r.url()).pathname);
		if (m && !clips.includes(m[1])) clips.push(m[1]);
	});
	await page.addInitScript(() => {
		window.__shift = 0;
		new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__shift += e.value))).observe({ type: 'layout-shift', buffered: true });
	});
	if (init) await page.addInitScript(init);
	await page.goto(`http://localhost:${PORT}${path}`, { waitUntil: 'load' });
	return { ctx, page, clips };
};
const active = (page) => page.evaluate(() => [...document.querySelectorAll('.reel .dot')].findIndex((d) => d.getAttribute('aria-pressed') === 'true'));
const playing = (page) => page.evaluate(() => [...document.querySelectorAll('.reel video')].findIndex((v) => !v.paused && !v.ended));

try {
	for (const [name, width, height, userAgent] of VIEWS) {
		for (const path of PAGES) {
			const { ctx, page } = await open({ width, height, userAgent, path });
			const r = await page.evaluate(() => {
				const box = (el) => el.getBoundingClientRect();
				const bar = document.querySelector('.tb');
				const floor = bar && getComputedStyle(bar).display !== 'none' ? box(bar).top : innerHeight;
				const big = [...document.querySelectorAll('.hero .cta .big')].filter((e) => box(e).height);
				const stage = box(document.querySelector('.reel .stage'));
				const lines = [...document.querySelectorAll('.reel .title')].map((t) => Math.round(box(t).height / parseFloat(getComputedStyle(t).lineHeight)));
				return { spare: Math.round(floor - Math.max(...big.map((e) => box(e).bottom))), stage: [Math.round(stage.top), Math.round(stage.bottom), Math.round(stage.height)], floor, lines: Math.max(...lines), wide: document.documentElement.scrollWidth - innerWidth };
			});
			check(r.spare >= 0 && r.stage[1] <= r.floor && r.wide <= 0 && r.lines <= 2, `${name} ${path}: button ${r.spare} px clear of the edge, clips ${r.stage[2]} px high, titles on ${r.lines} line(s)`);
			await ctx.close();
		}
	}

	{
		const { ctx, page, clips } = await open();
		await page.waitForFunction(() => document.querySelector('.reel video').currentTime > 0.5);
		check(clips.join() === 'throw', `half a second in, one clip fetched: ${clips}`);
		// 0.011 comes from the site's header and its font, on every page.
		const early = await page.evaluate(() => window.__shift);
		check(early < 0.02, `next to no layout shift while the page loads: ${early.toFixed(3)}`);
		const order = [0];
		const t0 = Date.now();
		while (order.length < 6 && Date.now() - t0 < 40000) {
			const a = await active(page);
			if (a !== order.at(-1)) order.push(a);
			await page.waitForTimeout(100);
		}
		check(order.join() === '0,1,2,3,4,0', `the clips follow one another: ${order}`);
		check(clips.join() === 'throw,carreau,point,pitches,online', `fetched in turn, once each: ${clips}`);
		const round = (await page.evaluate(() => window.__shift)) - early;
		check(round < 0.001, `no layout shift over a full round: ${round.toFixed(3)}`);
		await page.locator('.reel .dot').nth(3).tap();
		await page.waitForFunction(() => !document.querySelectorAll('.reel video')[3].paused);
		check((await active(page)) === 3, 'a dot shows its clip');
		await page.locator('.reel .pause').tap();
		check((await playing(page)) === -1, 'the pause button stops it');
		await page.locator('.reel .pause').tap();
		await page.waitForTimeout(300);
		check((await playing(page)) === 3, 'and starts it again');
		await page.evaluate(() => scrollTo(0, 1400));
		await page.waitForTimeout(700);
		check((await playing(page)) === -1, 'out of view, nothing plays');
		check(await page.locator('.stay').evaluate((e) => getComputedStyle(e).visibility === 'visible'), 'the bottom store button is there instead');
		await page.evaluate(() => scrollTo(0, 0));
		await page.waitForTimeout(700);
		check((await playing(page)) === 3, 'back in view, it goes on');
		check(await page.locator('.stay').evaluate((e) => getComputedStyle(e).visibility === 'hidden'), 'and the bottom button leaves');
		await ctx.close();
	}

	for (const [name, opts] of [['reduced motion', { reducedMotion: 'reduce' }], ['data saver', { init: () => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }) }]]) {
		const { ctx, page, clips } = await open(opts);
		await page.waitForTimeout(2500);
		await page.locator('.reel .dot').nth(2).tap();
		await page.waitForTimeout(600);
		const front = await page.evaluate(() => [...document.querySelectorAll('.reel .clip')].findIndex((c) => c.classList.contains('is-active')));
		check(!clips.length && front === 2 && (await page.locator('.reel .pause').isHidden()), `${name}: no video, the pictures by hand`);
		await ctx.close();
	}

	for (const [name, scroll, button, userAgent] of [['Android, the first view', 0, '.hero .cta-play .big', ANDROID], ['iPhone, the first view', 0, '.hero .cta-apple .big', IPHONE], ['Android, the bottom button', 1400, '.stay-play', ANDROID], ['iPhone, the bottom button', 1400, '.stay-apple', IPHONE]]) {
		const { ctx, page } = await open({ userAgent, path: PAGES[0] + AD });
		await page.waitForTimeout(500);
		await page.evaluate((y) => scrollTo(0, y), scroll);
		await page.waitForTimeout(700);
		await page.locator(button).tap();
		await page.waitForTimeout(500);
		await page.locator(button).tap();
		await page.waitForTimeout(500);
		const events = await page.evaluate(() => (window.__events || []).filter(([n]) => n === 'store_click').map(([, d]) => d));
		const store = userAgent === ANDROID ? 'play' : 'appstore';
		const d = events[0] ?? {};
		check(events.length === 1 && d.tap?.endsWith('|meta|1024|ios') && d.ad === 'meta|1024|ios' && d.dl?.startsWith('petanque-game#utm:meta|1024#'), `${name}: one store_click with the ad (${store}) ${JSON.stringify(d)}`);
		await ctx.close();
	}
} finally {
	await browser.close();
	server.stop();
}
console.log(failed ? `${failed} failed` : 'all good');
process.exit(failed ? 1 : 0);
