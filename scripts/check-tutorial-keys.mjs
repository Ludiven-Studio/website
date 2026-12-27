// The rules open by themselves on a first visit. The keys pressed then must not play the game behind them: on a daily, that was the
// day's one attempt lost before it was seen (27/12, snake). Every game with a daily, nothing leaving this machine.
// Usage: node scripts/check-tutorial-keys.mjs [game …]   (needs `npm run build` first)
import { existsSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const named = process.argv.slice(2);
const GAMES = named.length ? named : readdirSync('dist/jeux', { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`dist/jeux/${d.name}/index.html`)).map((d) => d.name);
const server = await startServer(4400);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
let next = 0, seen = 0;
const look = async (game) => {
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
	await ctx.route('**/*', (r) => (new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort()));
	const page = await ctx.newPage();
	await page.goto(`${server.base}/jeux/${game}/?mode=daily`, { waitUntil: 'load', timeout: 45_000 });
	await page.waitForTimeout(2500);
	const rules = page.locator('.tuto-overlay:not([hidden])');
	if (await rules.count()) {
		seen++;
		const kept = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /dailyrun|dayrec|streak|wallet/.test(k)).sort()));
		const before = await kept();
		for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', ' ', 'Enter', 'a', '5', 'z']) { await page.keyboard.press(k); await page.waitForTimeout(120); }
		await page.waitForTimeout(3000);
		if (await rules.count() === 0) fails.push(`${game}: a key closed the rules`);
		const after = await kept();
		if (after !== before) fails.push(`${game}: played behind the rules, ${after.slice(0, 200)}`);
	}
	await ctx.close();
};
try {
	await Promise.all(Array.from({ length: 4 }, async () => { while (next < GAMES.length) { const g = GAMES[next++]; await look(g).catch((e) => fails.push(`${g}: ${e.message.slice(0, 120)}`)); } }));
} finally {
	await browser.close();
	server.stop();
}
if (!seen) fails.push('no rules opened: this proves nothing');
console.log(fails.length ? `check-tutorial-keys: ${fails.length} fail\n  ${fails.join('\n  ')}` : `check-tutorial-keys: ${seen} games wait behind their rules`);
process.exit(fails.length ? 1 : 0);
