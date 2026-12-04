// The store links on the built site: an ad's utm_* reach Google Play's referrer and Apple's pt/ct, stay for the
// visit on the next page, the visit sends campaign_visit and a tap sends store_click with the ad.
// node scripts/check-store-campaign.mjs [--port 4512]   (needs a build: npm run build)
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const port = Number(process.argv[process.argv.indexOf('--port') + 1]) || 4512;
const AD = '?utm_source=meta&utm_medium=paid_social&utm_campaign=1024&utm_content=ios&fbclid=IwAR0x';
const failures = [];
const expect = (ok, what) => (ok ? console.log(`ok   ${what}`) : (failures.push(what), console.log(`FAIL ${what}`)));

const server = await startServer(port);
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	// A stand-in for Umami's script, which records what the site sends.
	await page.route('**/script.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__ev = []; window.umami = { track: (n, d) => window.__ev.push([n, d]) };' }));
	await page.goto(`${server.base}/petanque-game/telecharger/${AD}`, { waitUntil: 'load' });
	await page.waitForFunction(() => (window.__ev ?? []).some(([n]) => n === 'campaign_visit'), null, { timeout: 10_000 }).catch(() => undefined);

	const hrefs = await page.$$eval('a', (as) => as.map((a) => a.href));
	const play = hrefs.find((h) => h.includes('id=com.ludivenstudio.petanquegame'));
	const apple = hrefs.find((h) => h.includes('apps.apple.com') && h.includes('id6827514133'));
	const ref = play && new URL(play).searchParams.get('referrer');
	expect(ref === 'utm_source=meta&utm_medium=paid_social&utm_campaign=1024&utm_content=ios', `Play referrer: ${ref}`);
	const q = apple && new URL(apple).searchParams;
	expect(q && q.get('pt') === '127296298' && q.get('ct') === 'meta-1024-ios' && q.get('mt') === '8', `App Store link: ${apple}`);
	expect(!hrefs.some((h) => h.includes('fbclid')), 'fbclid goes nowhere');

	const visit = (await page.evaluate(() => window.__ev)).find(([n]) => n === 'campaign_visit');
	expect(visit?.[1]?.ad === 'meta|1024|ios' && visit[1].page === '/petanque-game/telecharger/', `campaign_visit: ${JSON.stringify(visit?.[1])}`);

	await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault()));
	await page.locator('a[href*="apps.apple.com"]').first().click();
	const tap = (await page.evaluate(() => window.__ev)).find(([n]) => n === 'store_click');
	expect(tap?.[1]?.tap === 'appstore|meta|1024|ios' && tap[1].store === 'appstore', `store_click: ${JSON.stringify(tap?.[1])}`);

	// The next page of the visit, without utm_* in its address: same campaign, no new visit counted.
	await page.goto(`${server.base}/petanque-game/`, { waitUntil: 'load' });
	await page.waitForTimeout(1500);
	const next = (await page.$$eval('a', (as) => as.map((a) => a.href))).find((h) => h.includes('id=com.ludivenstudio.petanquegame'));
	expect(next && new URL(next).searchParams.get('referrer')?.includes('utm_content=ios'), `next page keeps the campaign: ${next}`);
	expect(!(await page.evaluate(() => window.__ev)).some(([n]) => n === 'campaign_visit'), 'no campaign_visit without utm_* in the address');

	// A visit with no campaign: no visit event, Play's referrer says « site », Apple's link stays plain.
	const plain = await browser.newPage();
	await plain.route('**/script.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__ev = []; window.umami = { track: (n, d) => window.__ev.push([n, d]) };' }));
	await plain.goto(`${server.base}/petanque-game/telecharger/`, { waitUntil: 'load' });
	await plain.waitForTimeout(1500);
	const plainHrefs = await plain.$$eval('a', (as) => as.map((a) => a.href));
	expect(plainHrefs.find((h) => h.includes('apps.apple.com'))?.includes('pt=') === false, 'no campaign: plain App Store link');
	expect(!(await plain.evaluate(() => window.__ev)).some(([n]) => n === 'campaign_visit'), 'no campaign: no campaign_visit');
} finally {
	await browser.close();
	server.stop();
}
if (failures.length) {
	console.log(`\n${failures.length} failed`);
	process.exit(1);
}
console.log('\nall passed');
