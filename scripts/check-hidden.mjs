/* The page hidden in the middle of a game: the clock of the music games stops, then goes on.
   Nothing leaves this machine.   node scripts/check-hidden.mjs [--dev] */
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const server = await startServer(4808, process.argv.includes('--dev') ? { mode: 'dev' } : {});
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fail.push(what); };
try {
	const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 900, height: 900 }, serviceWorkers: 'block' });
	await ctx.route((u) => u.origin !== new URL(server.base).origin && /^https?:$/.test(u.protocol), (r) => r.abort());
	await ctx.addInitScript(() => {
		localStorage.setItem('ludiven-player', 'Testeur');
		let hidden = false;
		Object.defineProperty(document, 'hidden', { get: () => hidden });
		window.__hide = (v) => { hidden = v; document.dispatchEvent(new Event('visibilitychange')); };
		const Real = window.AudioContext;
		window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__audio = this; } };
	});
	const page = await ctx.newPage();
	for (const game of ['spectro', 'tempo']) {
		await page.goto(`${server.base}/jeux/${game}/`);
		await page.locator('.dt-seg').first().waitFor();
		await page.locator('.tuto-close').click({ timeout: 2500 }).catch(() => undefined);
		await page.locator('.dt-seg', { hasText: 'Libre' }).first().evaluate((b) => b.click());
		await page.waitForTimeout(400);
		await page.getByRole('button', { name: /Go !/ }).first().click();
		await page.waitForTimeout(700);
		const time = () => page.evaluate(() => window.__audio.currentTime);
		await page.evaluate(() => window.__hide(true));
		await page.waitForTimeout(250);
		const a = await time(); await page.waitForTimeout(1500); const b = await time();
		check(b - a < 0.1, `${game}: the music waits (${(b - a).toFixed(2)} s gone in 1.5 s)`);
		await page.evaluate(() => window.__hide(false));
		await page.waitForTimeout(700);
		check(await time() - b > 0.2, `${game}: and goes on`);
	}
} finally {
	await browser.close();
	server.stop();
}
process.exit(fail.length ? 1 : 0);
