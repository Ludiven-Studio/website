// A store tap at the first paint, before the deferred modules run, on a throttled Android phone (CPU ×4, 4G):
// the store opens with the visit's campaign (Google Play's referrer=utm_…) and store_click is counted once.
// Umami is a stub that records the events; the store's page is never fetched.
//   node scripts/check-early-store-tap.mjs [--port 4519] [--path /petanque-game/telecharger/]
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const arg = (name, fallback) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > 0 ? process.argv[i + 1] : fallback;
};
const PORT = Number(arg('port', 4519));
const PATH = arg('path', '/petanque-game/telecharger/').replace(/^[A-Z]:\/.*?\/Git(?=\/)/, '');
const QUERY = '?utm_source=check&utm_medium=test&utm_campaign=early-tap';
const UA =
	'Mozilla/5.0 (Linux; Android 13; moto g54 5G; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.40.107;]';
const UMAMI_STUB = 'window.umami = { track: (n, d) => (window.__events = window.__events || []).push({ n, d }) };';

const server = await startServer(PORT);
const browser = await chromium.launch();
let failed = false;
const fail = (m) => {
	failed = true;
	console.log(`FAIL ${m}`);
};
try {
	const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
	const page = await ctx.newPage();
	const stores = [];
	await ctx.route(/^https:\/\/(play\.google\.com|apps\.apple\.com)\//, (r) => {
		stores.push(r.request().url());
		return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>store</p>' });
	});
	// Umami's script, held back 3 s like a slow phone, then a recorder.
	await ctx.route((u) => u.pathname.endsWith('/script.js') && u.hostname !== 'localhost', async (r) => {
		await new Promise((res) => setTimeout(res, 3000));
		return r.fulfill({ status: 200, contentType: 'text/javascript', body: UMAMI_STUB });
	});
	const cdp = await ctx.newCDPSession(page);
	await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 9e6 / 8 });
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
	// The deferred module's work held back until after the tap, so the early path is the one tested on every machine.
	await ctx.route(/storeCampaignClient|BaseLayout\.astro_astro_type_script/, async (r) => {
		await new Promise((res) => setTimeout(res, 2500));
		return r.continue();
	});

	const t0 = Date.now();
	await page.goto(`http://localhost:${PORT}${PATH}${QUERY}`, { waitUntil: 'commit' });
	const button = page.locator('.cta-play .big');
	await button.waitFor({ state: 'visible', timeout: 30000 });
	const readyAtTap = await page.evaluate(() => !!window.__ludivenStore?.ready);
	const popup = ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
	await button.tap();
	const tapAt = Date.now() - t0;
	await popup;
	await page.waitForFunction(() => (window.__events || []).some((e) => e.n === 'store_click'), null, { timeout: 15000 }).catch(() => {});
	await page.waitForTimeout(1500);
	await button.tap();
	await page.waitForTimeout(1500);
	const events = await page.evaluate(() => (window.__events || []).filter((e) => e.n === 'store_click'));

	console.log(`tap at ${tapAt} ms, module ready at tap: ${readyAtTap}`);
	console.log(`store opened: ${stores[0] ?? '(none)'}`);
	console.log(`store_click events: ${JSON.stringify(events)}`);
	if (readyAtTap) fail('the module was already running at the tap: the early path was not exercised');
	if (!stores[0]?.includes('referrer=utm_source%3Dcheck') || !stores[0]?.includes('utm_campaign%3Dearly-tap')) fail('the store opened without the campaign');
	if (events.length !== 1) fail(`store_click counted ${events.length} times over two taps, want once`);
	else if (events[0].d.utm_campaign !== 'early-tap' || events[0].d.store !== 'play') fail('store_click lacks the campaign or the store');
	if (!failed) console.log('OK an early tap keeps the campaign and counts once');
} finally {
	await browser.close();
	server.stop();
}
process.exit(failed ? 1 : 0);
