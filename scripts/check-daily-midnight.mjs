// A daily opened at 23:59 in Paris and finished after midnight: its score is sent for the day it was dealt, not for the new one, whose
// attempt stays; past 01:00 it is not sent at all, and the board says why. Snake's daily, which ends by itself on a wall; the clock is
// the browser's, nothing leaves this machine.
// Usage: node scripts/check-daily-midnight.mjs   (needs `npm run build` first)
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const server = await startServer(4399);
const browser = await chromium.launch();
const fails = [];
const play = async (openAt, endAt) => {
	const ctx = await browser.newContext({ viewport: { width: 900, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
	const sent = [];
	await ctx.route('**/*', async (r) => {
		const url = new URL(r.request().url());
		if (url.hostname === 'localhost') return r.continue();
		const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Expose-Headers': '*' };
		if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
		if (url.pathname.endsWith('/submit-score')) {
			sent.push(JSON.parse(r.request().postData()));
			return r.fulfill({ json: { retained: true, best_score: 1, attempts_left: 0, rank: 1 }, headers: cors });
		}
		if (url.pathname.endsWith('/rpc/get_daily')) return r.fulfill({ json: [{ seed: 7, diff_index: 0 }], headers: cors });
		if (url.pathname.endsWith('/game_scores')) return r.fulfill({ json: [], headers: { ...cors, 'Content-Range': '*/0' } });
		return r.abort();
	});
	// The rules seen already: open, they keep the keys from the game (check-tutorial-keys.mjs).
	await ctx.addInitScript(() => { localStorage.setItem('ludiven-player', 'Testeur'); localStorage.setItem('ludiven-tuto-seen', '["snake"]'); });
	const page = await ctx.newPage();
	await page.clock.install({ time: new Date(openAt) });
	await page.goto(server.base + '/jeux/snake/?mode=daily', { waitUntil: 'load' });
	await page.waitForTimeout(1500);
	const daily = page.getByRole('tab', { name: /défi/i }).or(page.getByRole('button', { name: /défi du jour/i })).first();
	if (await daily.count()) await daily.click().catch(() => {});
	await page.waitForTimeout(500);
	const go = page.getByRole('button', { name: /commencer|jouer|démarrer|c.est parti/i }).first();
	if (await go.count()) await go.click().catch(() => {});
	await page.waitForTimeout(300);
	await page.keyboard.press('ArrowRight');
	// The clock jumps while the snake runs.
	await page.clock.setSystemTime(new Date(endAt));
	for (let i = 0; i < 60 && !sent.length && !(await page.locator('.lb-warn').count()); i++) {
		await page.keyboard.press('ArrowRight');
		await page.waitForTimeout(500);
	}
	const text = (await page.locator('.lb-warn').allTextContents()).join(' ');
	const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => /dailyrun|dayrec/.test(k)).sort());
	if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
	await ctx.close();
	return { sent, text, keys };
};
const is = (what, got, want) => {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	console.log(ok ? `ok    ${what}` : `FAIL  ${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
	if (!ok) fails.push(what);
};
try {
	const a = await play('2026-12-26T12:00:00Z', '2026-12-26T12:01:00Z');
	is('in the day: sent for the day', a.sent.map((s) => s.challenge_date), ['2026-12-26']);
	const b = await play('2026-12-26T22:59:00Z', '2026-12-26T23:03:00Z');
	is('opened at 23:59, ended at 00:03: sent for the day it was dealt', b.sent.map((s) => s.challenge_date), ['2026-12-26']);
	is('and kept on that day only', b.keys.every((k) => k.endsWith('2026-12-26')) && b.keys.length > 0, true);
	const c = await play('2026-12-26T22:59:00Z', '2026-12-27T00:30:00Z');
	is('ended at 01:30: not sent', c.sent.length, 0);
	is('and said', /classement est fermé/.test(c.text), true);
} finally {
	await browser.close();
	server.stop();
}
process.exit(fails.length ? 1 : 0);
