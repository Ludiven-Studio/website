// Plays Renversant in a real browser: a level cleared by hand with the par's moves (3 stars, next level), the level
// grid, the daily cleared and remembered, a swipe, a key, undo, no horizontal scroll on a phone, no console error.
//   node scripts/check-renversant.mjs            (on the build: astro preview)
//   MODE=dev node scripts/check-renversant.mjs   (on the dev server)
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const PORT = Number(process.env.PORT || 4472);
const MODE = process.env.MODE === 'dev' ? 'dev' : 'preview';
const PATH = '/jeux/renversant/';
let failed = 0;
const ok = (cond, what) => {
	console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
	if (!cond) failed++;
};

const server = await startServer(PORT, { mode: MODE });
const browser = await chromium.launch();
try {
	const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
	await ctx.addInitScript(() => {
		if (!localStorage.getItem('ludiven-tuto-seen')) localStorage.setItem('ludiven-tuto-seen', JSON.stringify(['renversant']));
	});
	// A test never reaches production: no level, score or progress read or written there, no statistics.
	const OFFLINE = /supabase\.co|stats\.ludiven-studio\.fr/;
	await ctx.route((u) => OFFLINE.test(u.href), (r) => r.fulfill({ status: 503, body: '' }));
	const page = await ctx.newPage();
	const errors = [];
	// The dev server has no service worker; the key art comes with the build's assets.
	const SKIP = /sw\.js|dev-toolbar|assets\/jeux\/art\/renversant|supabase\.co|stats\.ludiven-studio\.fr/;
	page.on('console', (m) => {
		if (m.type() !== 'error') return;
		if (SKIP.test(`${m.location()?.url ?? ''} ${m.text()}`)) return;
		// The dev server serves no sw.js, and the browser says so without its address.
		if (MODE === 'dev' && /when fetching the script/.test(m.text())) return;
		errors.push(`${m.text()} (${m.location()?.url ?? '?'})`);
	});
	page.on('pageerror', (e) => errors.push(String(e)));
	page.on('response', (r) => {
		if (r.status() >= 400 && !SKIP.test(r.url())) errors.push(`${r.status()} ${r.url()}`);
	});

	const title = () => page.locator('.rv-title').innerText();
	const moves = async () => Number((await page.locator('.rv-moves').innerText()).match(/Coups : (\d+)/)?.[1] ?? -1);

	// Reads the par's moves from the solution walk, without playing its last one (that would win with the solution
	// shown), then starts the picture again: the attempt no longer counts the solution.
	const learnSolution = async () => {
		await page.locator('.rv-row button', { hasText: 'Solution' }).click();
		const steps = [];
		for (;;) {
			const t = await page.locator('.rv-solbar p').innerText();
			const m = t.match(/Coup (\d+)\/(\d+) : (.+) (←|→) (gauche|droite)$/);
			if (!m) throw new Error(`solution text: ${t}`);
			steps.push({ name: m[3], dir: m[4] === '←' ? 0 : 1 });
			if (Number(m[1]) === Number(m[2])) break;
			await page.locator('.rv-solbar button', { hasText: 'Suivant' }).click();
		}
		await page.locator('.rv-row button', { hasText: 'Recommencer' }).click();
		return steps;
	};
	const playSteps = async (steps) => {
		for (const s of steps) {
			await page.locator(`.rv-chip[aria-label^="Couleur ${s.name} ("]`).click();
			await page.locator('.rv-wind').nth(s.dir).click();
		}
	};

	// 1. A new player lands on level 1 and clears it by hand at the par.
	await page.goto(`http://localhost:${PORT}${PATH}`, { waitUntil: 'networkidle' });
	await page.waitForSelector('.rv-chip');
	ok(/^Niveau 1 · /.test(await title()), `opens on level 1 (${await title()})`);
	const noScroll = await page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth);
	ok(noScroll, 'no horizontal scroll on a phone');
	const box = await page.locator('.rv-board').boundingBox();
	ok(box && box.width >= 300, `board fills the phone's width (${box?.width}px)`);
	const steps = await learnSolution();
	ok((await moves()) === 0, 'Recommencer puts the picture back at 0 moves');
	await playSteps(steps);
	await page.waitForSelector('.lo-wrap', { timeout: 5000 });
	const won = await page.locator('.lo-card h2').innerText();
	ok(/Niveau 1 réussi/.test(won), `level 1 cleared (${won})`);
	ok((await page.locator('.lo-stars .on').count()) === 3, `3 stars at the par (${steps.length} moves)`);
	await page.locator('.lo-btn', { hasText: 'Niveau 2' }).click();
	await page.waitForFunction(() => /^Niveau 2 · /.test(document.querySelector('.rv-title')?.textContent ?? ''));
	ok(true, 'next level opens level 2');

	// 2. The level grid: every picture, level 1 done.
	await page.locator('[role="tab"]', { hasText: 'Niveaux' }).click();
	await page.waitForSelector('.ls-tile');
	const tiles = await page.locator('.ls-tile').count();
	ok(tiles >= 90, `level grid lists the pictures (${tiles})`);
	const first = await page.locator('.ls-tile').first().evaluate((e) => `${e.className} | ${e.getAttribute('aria-label')}`);
	ok(/\bdone\b/.test(first), `level 1 shows as done (${first})`);
	await page.keyboard.press('Escape');
	await page.waitForSelector('.ls-tile', { state: 'detached', timeout: 3000 }).catch(() => {});

	// 3. Keys: 1 picks the first colour, an arrow blows it; undo keeps the move counted.
	await page.goto(`http://localhost:${PORT}${PATH}`, { waitUntil: 'networkidle' });
	await page.waitForSelector('.rv-chip');
	const firstChip = page.locator('.rv-chip').first();
	await page.keyboard.press('1');
	ok((await firstChip.getAttribute('aria-pressed')) === 'true', 'key 1 picks the first colour');
	const before = await moves();
	const counts = await page.locator('.rv-wind .rv-count').allInnerTexts();
	const dir = counts[0] !== '–' ? 'ArrowLeft' : 'ArrowRight';
	await page.keyboard.press(dir);
	const after = await moves();
	const msg = await page.locator('.rv-msg').innerText();
	ok(after === before + 1 || /Rien ne bouge/.test(msg), `an arrow key blows the colour (${before} → ${after}, « ${msg} »)`);
	if (after === before + 1) {
		await page.locator('.rv-row button', { hasText: 'Annuler' }).click();
		ok((await moves()) === after && /annulés : 1/.test(await page.locator('.rv-moves').innerText()), 'undo keeps the move counted');
	}

	// 4. A swipe that starts on a cube blows that cube's colour.
	const at = await page.locator('.rv-board').evaluate((c) => {
		const g = c.getContext('2d');
		const { width: w, height: h } = c;
		const r = c.getBoundingClientRect();
		for (let y = Math.floor(h * 0.3); y < h; y += 4)
			for (let x = 4; x < w; x += 4) if (g.getImageData(x, y, 1, 1).data[3] > 200) return { x: r.left + (x / w) * r.width, y: r.top + (y / h) * r.height };
		return null;
	});
	ok(!!at, 'found a cube to swipe');
	if (at) {
		const m0 = await moves();
		await page.mouse.move(at.x, at.y);
		await page.mouse.down();
		await page.mouse.move(at.x + 70, at.y, { steps: 6 });
		await page.mouse.up();
		const m1 = await moves();
		const said = await page.locator('.rv-msg').innerText();
		ok(m1 === m0 + 1 || /Rien ne bouge/.test(said), `a swipe blows the cube's colour (${m0} → ${m1}, « ${said} »)`);
	}

	// 5. The daily: cleared by hand, then remembered.
	await page.goto(`http://localhost:${PORT}${PATH}?defi`, { waitUntil: 'networkidle' });
	await page.waitForSelector('.rv-chip');
	ok(/Défi/.test(await title()), `?defi opens the daily (${await title()})`);
	const daySteps = await learnSolution();
	await playSteps(daySteps);
	await page.waitForSelector('.rv-done', { timeout: 5000 });
	const done = await page.locator('.rv-done').innerText();
	ok(/Défi relevé/.test(done) && /★★★/.test(done), `daily cleared at the par (« ${done.split('\n')[0]} »)`);
	const run = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ludiven-dailyrun-renversant-')).map((k) => JSON.parse(localStorage.getItem(k))));
	ok(run.length === 1 && run[0].done === true && run[0].finalTime === daySteps.length && !run[0].abandoned, 'daily run saved as done, with its moves');
	await page.reload({ waitUntil: 'networkidle' });
	await page.waitForSelector('.rv-done');
	ok(/déjà relevé/.test(await page.locator('.rv-done').innerText()), 'a reload remembers the daily');

	// 6. Desktop, dark: the board is bounded.
	const deskCtx = await browser.newContext({ viewport: { width: 1366, height: 900 }, colorScheme: 'dark', reducedMotion: 'reduce' });
	await deskCtx.route((u) => OFFLINE.test(u.href), (r) => r.fulfill({ status: 503, body: '' }));
	const desk = await deskCtx.newPage();
	await desk.addInitScript(() => localStorage.setItem('ludiven-tuto-seen', JSON.stringify(['renversant'])));
	await desk.goto(`http://localhost:${PORT}${PATH}`, { waitUntil: 'networkidle' });
	await desk.waitForSelector('.rv-chip');
	const dbox = await desk.locator('.rv-board').boundingBox();
	ok(dbox && dbox.width <= 520 && dbox.height <= 520, `desktop board at most 512 px (${dbox?.width}×${dbox?.height})`);
	await deskCtx.close();

	ok(errors.length === 0, `no console error${errors.length ? `: ${errors.join(' | ')}` : ''}`);
} finally {
	await browser.close();
	server.stop();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
