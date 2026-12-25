// Plays Renversant in a real browser: a level cleared by hand with the par's moves (3 stars, next level), the level
// grid, the daily cleared and remembered, a swipe, a key, undo, no horizontal scroll on a phone, no console error.
// Also: a win counts at its move (Recommencer right after keeps it), the daily's solution spends the day, a second tab
// never undoes a finished daily, a tab picked while the progression loads stays picked, nothing under the grid reacts,
// the Expert pack opens levels 101-200, under 3 stars the level card offers Rejouer, and Recommencer under it replays.
//   node scripts/check-renversant.mjs            (on the build: astro preview)
//   MODE=dev node scripts/check-renversant.mjs   (on the dev server)
//   BROWSER=webkit …                             (Safari's engine: errors only, its canvas shots are not to be trusted)
import { chromium, webkit } from 'playwright';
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
// A dead proxy for everything but the local server and fonts: a request the fake routes miss fails instead of writing
// to production (in WebKit the site's service worker made page requests skip the routes, 19-12-2026).
const browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch({ proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1,fonts.googleapis.com,fonts.gstatic.com' } });
try {
	const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block' });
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
	// The panel follows a move a frame after the board: wait for the count to leave prev, a second at most.
	const movesFrom = async (prev) => {
		await page
			.waitForFunction((p) => !new RegExp(`Coups : ${p}\\b`).test(document.querySelector('.rv-moves')?.textContent ?? ''), prev, { timeout: 1000 })
			.catch(() => {});
		return moves();
	};

	// Reads the par's moves from the solution walk, without playing its last one (that would win with the solution
	// shown), then starts the picture again: the attempt no longer counts the solution.
	const learnSolution = async (p = page) => {
		await p.locator('.rv-row button', { hasText: 'Solution' }).click();
		const steps = [];
		for (;;) {
			const t = await p.locator('.rv-solbar p').innerText();
			const m = t.match(/Coup (\d+)\/(\d+) : (.+) (←|→) (gauche|droite)$/);
			if (!m) throw new Error(`solution text: ${t}`);
			steps.push({ name: m[3], dir: m[4] === '←' ? 0 : 1 });
			if (Number(m[1]) === Number(m[2])) break;
			await p.locator('.rv-solbar button', { hasText: 'Suivant' }).click();
		}
		await p.locator('.rv-row button', { hasText: 'Recommencer' }).click();
		return steps;
	};
	const playSteps = async (steps, p = page) => {
		for (const s of steps) {
			await p.locator(`.rv-chip[aria-label^="Couleur ${s.name} ("]`).click();
			await p.locator('.rv-wind').nth(s.dir).click();
		}
	};
	const dailyRuns = (p) =>
		p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ludiven-dailyrun-renversant-')).map((k) => JSON.parse(localStorage.getItem(k))));
	const freshContext = async (route) => {
		const c = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
		await c.route((u) => OFFLINE.test(u.href), route ?? ((r) => r.fulfill({ status: 503, body: '' })));
		await c.addInitScript(() => localStorage.setItem('ludiven-tuto-seen', JSON.stringify(['renversant'])));
		return c;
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
	ok((await page.locator('.lo-btn', { hasText: 'Rejouer' }).count()) === 0, 'no Rejouer once the 3 stars are won');
	await page.locator('.lo-btn', { hasText: 'Niveau 2' }).click();
	await page.waitForFunction(() => /^Niveau 2 · /.test(document.querySelector('.rv-title')?.textContent ?? ''));
	ok(true, 'next level opens level 2');

	// 1b. The win counts at the winning move: Recommencer at once does not take it back.
	const steps2 = await learnSolution();
	await playSteps(steps2);
	await page.locator('.rv-row button', { hasText: 'Recommencer' }).dispatchEvent('click');
	await page.waitForTimeout(800);

	// 1c. Recommencer under the level card starts the level again; under 3 stars the card offers Rejouer, which does too.
	const fresh = async () =>
		/^Niveau 2 · /.test(await title()) && (await moves()) === 0 && (await page.locator('.lo-wrap').count()) === 0;
	ok(await fresh(), 'Recommencer under the level card starts level 2 again, card gone');
	await page.locator(`.rv-chip[aria-label^="Couleur ${steps2[0].name} ("]`).click();
	await page.locator('.rv-wind').nth(steps2[0].dir).click();
	await page.locator('.rv-row button', { hasText: 'Annuler' }).click();
	await playSteps(steps2);
	await page.waitForSelector('.lo-wrap', { timeout: 5000 });
	const two = await page.locator('.lo-stars .on').count();
	const detail = await page.locator('.lo-detail').innerText();
	const btns = await page.locator('.lo-btn').allInnerTexts();
	ok(two === 2 && detail.startsWith(`${steps2.length + 1} coups · par ${steps2.length}`) && !/parfait/.test(detail), `2 stars at par + 1 (« ${detail} »)`);
	ok(btns.length === 3 && /Rejouer/.test(btns[1]) && /Niveau 3/.test(btns[2]), `the card offers Rejouer next to Niveau 3 (${btns.join(' | ')})`);
	await page.locator('.lo-btn', { hasText: 'Rejouer' }).click();
	await page.waitForFunction(() => !document.querySelector('.lo-wrap'));
	ok(await fresh(), 'Rejouer starts level 2 again at 0 moves');

	// 2. The level grid: every picture, level 1 done.
	await page.locator('[role="tab"]', { hasText: 'Niveaux' }).click();
	await page.waitForSelector('.ls-tile');
	const tiles = await page.locator('.ls-tile').count();
	ok(tiles >= 90, `level grid lists the pictures (${tiles})`);
	const first = await page.locator('.ls-tile').first().evaluate((e) => `${e.className} | ${e.getAttribute('aria-label')}`);
	ok(/\bdone\b/.test(first), `level 1 shows as done (${first})`);
	const second = await page.locator('.ls-tile').nth(1).evaluate((e) => `${e.className} | ${e.getAttribute('aria-label')}`);
	ok(/\bdone\b/.test(second), `level 2, restarted right after its winning move, still counts (${second})`);
	ok(await page.evaluate(() => document.querySelector('.rv-play')?.inert === true), 'nothing under the level grid takes focus or keys');
	await page.keyboard.press('Escape');
	await page.waitForSelector('.ls-tile', { state: 'detached', timeout: 3000 }).catch(() => {});
	ok(await page.evaluate(() => document.querySelector('.rv-play')?.inert === false), 'the board takes keys again once the grid is closed');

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
	const after = await movesFrom(before);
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
		const m1 = await movesFrom(m0);
		const said = await page.locator('.rv-msg').innerText();
		ok(m1 === m0 + 1 || /Rien ne bouge/.test(said), `a swipe blows the cube's colour (${m0} → ${m1}, « ${said} »)`);
	}

	// 5. The daily. Another player (own storage) looks at the solution: the first tap only warns, the second spends
	// the day, and a win replayed after it still earns nothing.
	const spoil = await freshContext();
	const sp = await spoil.newPage();
	await sp.goto(`http://localhost:${PORT}${PATH}?defi`, { waitUntil: 'networkidle' });
	await sp.waitForSelector('.rv-chip');
	// Two clicks at once, as a double tap: one question, no answer.
	await sp.locator('.rv-row button', { hasText: 'Solution' }).evaluate((b) => { b.click(); setTimeout(() => b.click(), 90); });
	await sp.waitForTimeout(700);
	const warn = await sp.locator('.rv-msg').innerText();
	ok(/abandonne le défi/.test(warn) && (await sp.locator('.rv-solbar').count()) === 0, `the daily's first tap on Solution only warns, a double tap too (« ${warn} »)`);
	const confirmBtn = sp.locator('.rv-row button', { hasText: 'Voir quand même' });
	if (await confirmBtn.count()) await confirmBtn.click();
	const daySteps = [];
	for (;;) {
		const t = await sp.locator('.rv-solbar p').innerText();
		const m = t.match(/Coup (\d+)\/(\d+) : (.+) (←|→) (gauche|droite)$/);
		if (!m) throw new Error(`solution text: ${t}`);
		daySteps.push({ name: m[3], dir: m[4] === '←' ? 0 : 1 });
		if (Number(m[1]) === Number(m[2])) break;
		await sp.locator('.rv-solbar button', { hasText: 'Suivant' }).click();
	}
	const spRun = await dailyRuns(sp);
	ok(spRun.length === 1 && spRun[0].done === true && spRun[0].abandoned === true, 'seeing the solution spends the day');
	await sp.locator('.rv-row button', { hasText: 'Recommencer' }).click();
	await playSteps(daySteps, sp);
	await sp.waitForTimeout(600);
	const spAfter = await dailyRuns(sp);
	const spDone = async () => ((await sp.locator('.rv-done').count()) ? sp.locator('.rv-done').innerText() : '');
	ok(/Solution affichée/.test(await spDone()) && spAfter[0]?.abandoned === true, 'a win replayed after the solution still earns nothing');
	await sp.reload({ waitUntil: 'networkidle' });
	await sp.waitForSelector('.rv-chip');
	await sp.waitForTimeout(300);
	ok(/Solution affichée/.test(await spDone()), 'a reload remembers the solution was seen');
	await spoil.close();

	// The player: two tabs on the daily; the first clears it by hand, the second's first move must not undo it.
	await page.goto(`http://localhost:${PORT}${PATH}?defi`, { waitUntil: 'networkidle' });
	await page.waitForSelector('.rv-chip');
	ok(/Défi/.test(await title()), `?defi opens the daily (${await title()})`);
	const tabB = await ctx.newPage();
	await tabB.goto(`http://localhost:${PORT}${PATH}?defi`, { waitUntil: 'networkidle' });
	await tabB.waitForSelector('.rv-chip');
	await playSteps(daySteps);
	await page.waitForSelector('.rv-done', { timeout: 5000 });
	const done = await page.locator('.rv-done').innerText();
	ok(/Défi relevé/.test(done) && /★★★/.test(done), `daily cleared at the par (« ${done.split('\n')[0]} »)`);
	const run = await dailyRuns(page);
	ok(run.length === 1 && run[0].done === true && run[0].finalTime === daySteps.length && !run[0].abandoned, 'daily run saved as done, with its moves');
	await tabB.keyboard.press('1');
	const bCounts = await tabB.locator('.rv-wind .rv-count').allInnerTexts();
	await tabB.locator('.rv-wind').nth(bCounts[0] !== '–' ? 0 : 1).click();
	await tabB.waitForTimeout(300);
	const runB = await dailyRuns(page);
	ok(runB[0].done === true && runB[0].finalTime === daySteps.length, 'a second tab opened before the win does not undo it');
	ok((await tabB.locator('.rv-done').count()) === 1, 'the second tab shows the daily as done after its first move');
	await tabB.close();
	await page.reload({ waitUntil: 'networkidle' });
	await page.waitForSelector('.rv-chip');
	await page.waitForTimeout(300);
	ok((await page.locator('.rv-done').count()) === 1 && /déjà relevé/.test(await page.locator('.rv-done').innerText()), 'a reload remembers the daily');

	// 7. A tab picked while the progression still loads stays picked.
	// A wildcard never covers Authorization: WebKit drops the score post without it.
	const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, *', 'access-control-allow-methods': '*' };
	const slow = await freshContext(async (r) => {
		if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
		if (/rpc\/get_progress/.test(r.request().url())) {
			await new Promise((f) => setTimeout(f, 2500));
			return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '[]' }).catch(() => {});
		}
		return r.fulfill({ status: 503, body: '' });
	});
	const sl = await slow.newPage();
	await sl.goto(`http://localhost:${PORT}${PATH}`, { waitUntil: 'domcontentloaded' });
	await sl.locator('[role="tab"]', { hasText: 'Défi' }).click();
	await sl.waitForTimeout(3500);
	const slTitle = await sl.locator('.rv-title').innerText();
	ok(/Défi/.test(slTitle), `a tab picked while the progression loads stays picked (${slTitle})`);
	await slow.close();

	// 8. The daily board, on a fake server: one trophy, and the win goes in under renversant-t as moves, then time.
	const posts = [];
	const fake = await freshContext(async (r) => {
		const req = r.request();
		if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
		if (/stats\.ludiven-studio\.fr/.test(req.url())) return r.fulfill({ status: 503, body: '' });
		if (/functions\/v1\/submit-score/.test(req.url())) posts.push(JSON.parse(req.postData() || '{}'));
		if (/functions\//.test(req.url())) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '{"ok":true}' });
		return r.fulfill({ status: 200, contentType: 'application/json', headers: { ...CORS, 'access-control-expose-headers': 'content-range', 'content-range': '*/0' }, body: '[]' });
	});
	const fp = await fake.newPage();
	await fp.goto(`http://localhost:${PORT}${PATH}?defi`, { waitUntil: 'networkidle' });
	await fp.waitForSelector('.rv-chip');
	ok((await fp.locator('.lbc-pill').count()) === 1, 'the daily has its board behind one trophy');
	await playSteps(daySteps, fp);
	await fp.waitForSelector('.rv-done', { timeout: 5000 });
	const nameBox = fp.locator('.lb-name input');
	await nameBox.waitFor({ timeout: 5000 });
	await nameBox.fill('Testeur');
	await nameBox.press('Enter');
	for (let i = 0; i < 30 && !posts.length; i++) await fp.waitForTimeout(100);
	const sent = posts[0];
	ok(
		sent?.game_id === 'renversant-t' && Math.floor(sent.score / 10_000_000) === daySteps.length && sent.score % 10_000_000 >= 1 && sent.is_daily_challenge === true,
		`the win is sent as moves then time (${sent ? `${sent.game_id} ${sent.score}` : 'nothing sent'})`,
	);
	await fake.close();

	// 9. The Expert pack: 200 tiles, and level 101, once 100 is cleared, opens the first Expert picture.
	const exp = await freshContext();
	await exp.addInitScript(() => {
		localStorage.setItem('ludiven-cocottes', JSON.stringify({ balance: 0, owned: ['cocotte', 'expert:renversant'], equipped: null, lastReward: '' }));
		const stars = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [i + 1, 3]));
		localStorage.setItem('ludiven-progress-renversant', JSON.stringify({ stars, best: {} }));
	});
	const ex = await exp.newPage();
	await ex.goto(`http://localhost:${PORT}${PATH}`, { waitUntil: 'networkidle' });
	await ex.waitForSelector('.rv-chip');
	await ex.locator('[role="tab"]', { hasText: 'Niveaux' }).click();
	await ex.waitForSelector('.ls-tile');
	const exTiles = await ex.locator('.ls-tile').count();
	ok(exTiles === 200, `the Expert pack shows 200 levels (${exTiles})`);
	await ex.locator('.ls-tile').nth(100).click();
	await ex.waitForTimeout(600);
	const exTitle = await ex.locator('.rv-title').innerText();
	ok(/^Niveau 101 · /.test(exTitle), `level 101 opens (${exTitle})`);
	await exp.close();

	// 6. Desktop, dark: the board is bounded.
	const deskCtx = await browser.newContext({ viewport: { width: 1366, height: 900 }, colorScheme: 'dark', reducedMotion: 'reduce', serviceWorkers: 'block' });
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
