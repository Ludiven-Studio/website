// Screenshots of the admin pages on mock data: a fake stats-admin on its own port, the dev server pointed at it
// (PUBLIC_STATS_ADMIN_URL, no sign-in), then desk and phone shots in both themes.
// node scripts/snap-admin.mjs --out shots/admin [--path /admin/stats/] [--port 4398]
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';
import { FAKE_SESSION, answersOf, nowOf, setBumped } from './admin-mock.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 ? args[i + 1] : def;
};
const out = opt('out', 'shots/admin');
const port = Number(opt('port', 4398));
const paths = args.flatMap((a, i) => (a === '--path' ? [args[i + 1]] : []));
if (!paths.length) paths.push('/admin/stats/');
const views = opt('views', 'desk,desk-dark,phone,phone-dark').split(',');


// SNAP_WAIT=<action,action> or all: those questions stay without an answer, for the shots of a page that waits.
let answerOf = answersOf('');
const WAITS = new Set((process.env.SNAP_WAIT ?? '').split(',').filter(Boolean));
const mock = createServer((req, res) => {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Headers', 'authorization, apikey, content-type');
	if (req.method === 'OPTIONS') return res.writeHead(204).end();
	let body = '';
	req.on('data', (c) => (body += c));
	req.on('end', () => {
		const { action, site, days } = JSON.parse(body || '{}');
		if (WAITS.has('all') || WAITS.has(action)) return; // never answered: the page as it waits
		const answer = answerOf(action, site, days);
		res.writeHead(answer ? 200 : 400, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify(answer ?? { error: 'unknown action' }));
	});
});
await new Promise((r) => mock.listen(port + 1, '127.0.0.1', r));
process.env.PUBLIC_STATS_ADMIN_URL = `http://localhost:${port + 1}/`;
process.env.PUBLIC_PROMO_ADMIN_URL = `http://localhost:${port + 1}/`;

mkdirSync(out, { recursive: true });
const VIEWPORTS = { desk: { width: 1366, height: 900 }, phone: { width: 390, height: 844 } };
const errors = [];
// --preview serves a build made with PUBLIC_STATS_ADMIN_URL and PUBLIC_PROMO_ADMIN_URL set to http://localhost:<port+1>/.
// --live <url> loads that site's real bundle signed in with a fake session, its function calls answered by the mocks.
const live = opt('live', '');
const server = live ? { base: live.replace(/\/$/, ''), stop() {} } : await startServer(port, { mode: args.includes('--preview') ? 'preview' : 'dev' });
async function answerFunctions(page) {
	await page.addInitScript((s) => localStorage.setItem('ludiven-meetup-auth', s), JSON.stringify(FAKE_SESSION));
	await page.route(/\/functions\/v1\/(stats-admin|promo-admin)/, (route) => {
		if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
		const { action, site, days } = JSON.parse(route.request().postData() || '{}');
		const answer = answerOf(action, site, days);
		return route.fulfill({ status: answer ? 200 : 400, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(answer ?? { error: 'unknown action' }) });
	});
}
try {
	const browser = await chromium.launch();
	for (const path of paths) {
		answerOf = answersOf(path);
		for (const view of views) {
			const [kind, theme] = view.split('-');
			// The page's CSP has no room for a localhost function.
			const ctx = await browser.newContext({ viewport: VIEWPORTS[kind], deviceScaleFactor: kind === 'phone' ? 2 : 1, colorScheme: theme === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce', bypassCSP: true });
			const page = await ctx.newPage();
			if (live) await answerFunctions(page);
			page.on('pageerror', (e) => errors.push(`${path} ${view}: ${e.message}`));
			page.on('console', (m) => m.type() === 'error' && !m.text().includes('fetching the script') && errors.push(`${path} ${view}: ${m.text()}`));
			const reload = !!process.env.SNAP_RELOAD && path === '/admin/';
			setBumped(false);
			if (reload) await page.clock.install();
			// The mocks are read at NOW: the page's clock a few minutes later gives the « Relevé à » lines a real age.
			else await page.clock.setFixedTime(new Date(nowOf(path) + 4 * 60_000));
			await page.goto(server.base + path, { waitUntil: WAITS.size ? 'load' : 'networkidle' });
			if (reload) {
				await page.waitForSelector('.ah-tile strong');
				setBumped(true);
				await page.clock.runFor('10:01');
				await page.waitForSelector('.ah-delta');
				await page.waitForLoadState('networkidle');
			}
			// A full-page shot would paint the fixed tab bar in the middle of the page.
			if (WAITS.size) await page.waitForSelector('.as-spin');
			await page.addStyleTag({ content: 'astro-dev-toolbar, nav.tb { display: none !important; }' });
			await page.waitForTimeout(800);
			// SNAP_OPEN=1: the folded failure tables open, and the home tiles' « Détails ».
			// SNAP_CLICK=<text>: the button with that text is clicked first (a period switch, a toggle).
			if (process.env.SNAP_CLICK) {
				await page.getByRole('button', { name: process.env.SNAP_CLICK, exact: true }).first().click();
				await page.waitForLoadState('networkidle');
				await page.waitForTimeout(300);
			}
			// SNAP_TAP=<selector>: that element tapped first (the next-to-last match), e.g. a day of a bar chart. A click event
			// with no mouse: a real mouse would leave the chart when the element shot scrolls, and a hover there clears the pick.
			if (process.env.SNAP_TAP) {
				await page.locator(process.env.SNAP_TAP).nth(-2).dispatchEvent('click');
				await page.waitForTimeout(300);
			}
			if (process.env.SNAP_OPEN) await page.$$eval('details.ak-fails, details.ah-more', (ds) => ds.forEach((d) => { d.open = true; }));
			// SNAP_EDIT=1: two weights changed, then the screen as it is, the save bar at its bottom over the weights table.
			const edit = !!process.env.SNAP_EDIT && (await page.locator('.pw-root:not(.pm-root) .pw-table input[type="number"]').count()) > 0;
			if (edit) {
				const inputs = page.locator('.pw-root:not(.pm-root) .pw-table input[type="number"]');
				await inputs.first().fill('3');
				await inputs.last().fill('4');
				await page.locator('.pw-root:not(.pm-root) .pw-changed').last().evaluate((el) => el.scrollIntoView({ block: 'center' }));
				await page.waitForTimeout(300);
			}
			const name = `${path.replace(/^\/|\/$/g, '').replace(/[/?=&]/g, '_')}-${view}${edit ? '-edit' : ''}.png`;
			// SNAP_ELEMENT=<selector>: only that element, not the page.
			if (process.env.SNAP_ELEMENT) await page.locator(process.env.SNAP_ELEMENT).first().screenshot({ path: `${out}/${name}` });
			else await page.screenshot({ path: `${out}/${name}`, fullPage: !edit });
			console.log(`${out}/${name}`);
			await ctx.close();
		}
	}
	await browser.close();
} finally {
	server.stop();
	mock.close();
}
console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'no console errors');
