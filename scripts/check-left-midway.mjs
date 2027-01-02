/* A game left in the middle of a move (a chain reaction, a fall) must not touch the board laid next.
   Fake backend, nothing leaves this machine.   node scripts/check-left-midway.mjs [--dev]
*/
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const server = await startServer(4806, process.argv.includes('--dev') ? { mode: 'dev' } : {});
const browser = await chromium.launch();
const fail = [];
let drawWait = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fail.push(what); };
try {
	const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 1000 }, serviceWorkers: 'block' });
	await ctx.route((u) => u.origin !== new URL(server.base).origin && /^https?:$/.test(u.protocol), async (r) => {
		if (drawWait && /get_daily/.test(r.request().url())) await new Promise((res) => setTimeout(res, drawWait));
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
	// Angry: the free board is still there while the day's draw loads; a shot on it is not the day's try.
	await page.goto(`${server.base}/jeux/angry/`);
	await page.locator('.dt-seg').first().waitFor();
	await page.locator('.tuto-close').click({ timeout: 1500 }).catch(() => undefined);
	await seg('Libre');
	await page.waitForTimeout(500);
	const box = await page.locator('canvas').first().boundingBox();
	const shoot = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 60, y + 20, { steps: 3 }); await page.mouse.up(); };
	const shot = () => page.evaluate(() => /\b1 lancée/.test(document.querySelector('.dt-toggle').closest('astro-island').innerText));
	let at = null;
	for (let fy = 0.5; fy < 1 && !at; fy += 0.06) for (let fx = 0.04; fx < 0.4 && !at; fx += 0.04) {
		const x = box.x + box.width * fx, y = box.y + box.height * fy;
		await shoot(x, y);
		if (await shot()) at = [x, y];
	}
	check(!!at, 'angry: a shot goes in the free game');
	if (at) {
		await seg('Niveaux'); await seg('Libre');
		await page.waitForTimeout(400);
		drawWait = 3000;
		await seg('Défi');
		await page.waitForTimeout(400);
		await shoot(...at);
		await page.waitForTimeout(300);
		check(!(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('ludiven-dailyrun-angry')))), 'angry: nothing thrown while the draw loads');
		await page.waitForTimeout(3200);
		await shoot(...at);
		await page.waitForTimeout(300);
		const run = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('ludiven-dailyrun-angry')); return k ? JSON.parse(localStorage.getItem(k)) : null; });
		check(run?.seed === 20270102, `angry: the day's board then plays (${JSON.stringify(run)})`);
	}
} finally {
	await browser.close();
	server.stop();
}
process.exit(fail.length ? 1 : 0);
