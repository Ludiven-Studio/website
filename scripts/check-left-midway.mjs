/* A game left in the middle of a move (a chain reaction, a fall) must not touch the board laid next.
   Fake backend, nothing leaves this machine.   node scripts/check-left-midway.mjs [--dev]
*/
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const server = await startServer(4806, process.argv.includes('--dev') ? { mode: 'dev' } : {});
const browser = await chromium.launch();
const fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fail.push(what); };
try {
	const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 1000 }, serviceWorkers: 'block' });
	await ctx.route((u) => u.origin !== new URL(server.base).origin && /^https?:$/.test(u.protocol), (r) => {
		const body = /get_daily/.test(r.request().url()) ? [{ seed: 20270102, diff_index: 0 }] : /get_progress/.test(r.request().url()) ? [] : null;
		return body ? r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }) : r.abort();
	});
	const page = await ctx.newPage();
	const seg = (t) => page.locator('.dt-seg', { hasText: t }).first().evaluate((b) => b.click());
	const board = () => page.locator('.mn-board').evaluate((b) => [...b.querySelectorAll('.mn-gem,.mn-cage')].map((g) => `${g.style.cssText} ${g.className.replace(/ (sel|hint|clr)/g, '')} ${g.querySelector('svg').innerHTML.replace(/[\w-]*\d+[\w-]*(?=")/g, (x) => (/^#|^[\d.-]+$/.test(x) ? x : ''))}`).sort().join('|'));
	// The untouched board of the day, to compare with.
	await page.goto(`${server.base}/jeux/mine/`);
	await page.locator('.dt-seg').first().waitFor();
	await page.locator('.tuto-close').click({ timeout: 1500 }).catch(() => undefined);
	await page.waitForTimeout(1000);
	await seg('Défi');
	await page.waitForTimeout(1200);
	const day = await board();
	for (const before of [150, 500]) {
		await seg('Libre');
		await page.waitForTimeout(500);
		const free = await board();
		check(free !== day, 'the free board is another one');
		await page.getByRole('button', { name: /Indice/ }).first().click();
		await page.waitForTimeout(200);
		const moved = await page.locator('.mn-board').evaluate((b) => {
			const at = [...b.querySelectorAll('.mn-gem.hint')].map((g) => g.style.cssText);
			const hits = [...b.querySelectorAll('.mn-hit')].filter((h) => at.includes(h.style.cssText));
			for (const h of hits) setTimeout(() => h.click(), 60 * hits.indexOf(h));
			return hits.length;
		});
		check(moved === 2, `the hint shows a move (${moved})`);
		await page.waitForTimeout(before);
		await seg('Défi');
		await page.waitForTimeout(3500);
		check(await board() === day, `left ${before} ms into the chain: the day's board is untouched`);
		check(!(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('ludiven-dailyrun-mine')))), 'and not spent');
	}
	// Accords: a fall in a level, then « Libre » before the next chord comes.
	await page.goto(`${server.base}/jeux/accords/`);
	await page.locator('.dt-seg').first().waitFor();
	await page.locator('.tuto-close').click({ timeout: 1500 }).catch(() => undefined);
	await page.locator('.ac-btn.big').first().click();
	await page.locator('.ac-btn.go').click();
	await page.getByText('Plaf !').first().waitFor();
	await seg('Libre');
	await page.waitForTimeout(1500);
	const pill = (await page.locator('.ac-pill').first().innerText()).trim();
	check(/^Niveau 1\/9$/.test(pill), `accords: the free game stays on its first chord (${pill})`);
} finally {
	await browser.close();
	server.stop();
}
process.exit(fail.length ? 1 : 0);
