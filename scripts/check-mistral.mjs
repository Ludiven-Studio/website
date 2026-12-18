// Le Mistral (/jeux/mistral/) in a real browser, on the cases a player can hit by accident: a level number that
// is not one, a save cut or edited, storage blocked, a restart / a back / a reload in the second between the
// last cube leaving and the win card, a double tap and a held arrow, Annuler or a tap while cubes still move,
// reduced motion, a phone turned mid-move, the solution left by another colour or by Annuler, and ?niveau=
// following the level shown; the public page's tabs, gallery and daily. The move-time cases run on Playwright's
// clock, paused mid-animation.
// Usage: node scripts/check-mistral.mjs [--url http://localhost:4471]
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const PORT = 4474;
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const BASE = arg('--url') ?? `http://localhost:${PORT}`;
const server = arg('--url') ? { stop() {} } : await startServer(PORT, { mode: 'dev' });
const KEY = 'mistral:v2:classique';
const YELLOW = 'Couleur jaune de Naples';
const GREEN = 'Couleur vert olive';
let fails = 0;
const check = (name, ok, detail = '') => {
	if (!ok) fails++;
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function page(browser, path, { init, clock, ...opts } = {}) {
	const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, ...opts });
	const p = await ctx.newPage();
	p.errors = [];
	// Only the game's own errors: with storage blocked, the site's other scripts are not under test here.
	p.on('pageerror', (e) => /mistral/i.test(`${e.stack ?? ''}`) && p.errors.push(e.message));
	await p.addInitScript(() => { window.umami = { track() {} }; });
	if (init) await p.addInitScript(init);
	if (clock) await p.clock.install();
	// The 20 classique levels these cases were written on: the bare page now opens the game's 100 levels.
	const q = path.includes('regle=') ? path : path ? `?regle=classique&${path.slice(1)}` : '?regle=classique';
	await p.goto(`${BASE}/jeux/mistral/${q}`, { waitUntil: 'networkidle' });
	return p;
}
const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const moves = (p) => p.textContent('.ms-moves');
const playing = (p) => p.locator('.ms-play').isVisible();
async function blow(p, chip, dir = '.ms-left') {
	await p.locator(`.ms-chip[aria-label="${chip}"]`).click();
	await p.locator(dir).click();
}
/** Non-transparent pixels of a canvas, with their colour and CSS position, every `step` CSS px. */
const pixels = (p, sel, step = 2) => p.evaluate(([sel, step]) => {
	const c = document.querySelector(sel);
	const k = c.width / c.clientWidth;
	const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
	const out = [];
	for (let y = 0; y < c.clientHeight; y += step)
		for (let x = 0; x < c.clientWidth; x += step) {
			const i = (Math.round(y * k) * c.width + Math.round(x * k)) * 4;
			if (d[i + 3] > 200) out.push([x, y, d[i], d[i + 1], d[i + 2]]);
		}
	return out;
}, [sel, step]);
const near = (px, [r, g, b], tol = 30) => Math.abs(px[2] - r) < tol && Math.abs(px[3] - g) < tol && Math.abs(px[4] - b) < tol;

try {
	const browser = await chromium.launch();

	// ?niveau= that is not a level of the set: the list, no error. A good one opens it.
	for (const q of ['1.5', 'abc', '0', '21', '-2', '1e1']) {
		const p = await page(browser, `?niveau=${q}`);
		check(`?niveau=${q} stays on the list`, !(await playing(p)) && p.errors.length === 0, p.errors.join(' | '));
		await p.context().close();
	}
	{
		const p = await page(browser, '?niveau=3');
		check('?niveau=3 opens level 3', (await p.textContent('.ms-head-level')).startsWith('Niveau 3'));
		await p.locator('.ms-back').click();
		check('back to the list drops ?niveau=', !new URL(p.url()).searchParams.has('niveau'), p.url());
		await p.locator('.ms-tile[data-level="5"]').click();
		check('opening level 5 from the list sets ?niveau=5', new URL(p.url()).searchParams.get('niveau') === '5', p.url());
		await p.reload({ waitUntil: 'networkidle' });
		check('a reload then opens level 5 again', (await p.textContent('.ms-head-level')).startsWith('Niveau 5'));
		await p.context().close();
	}

	// A save of another shape, or edited by hand: the list still shows, nothing of it is read as markup.
	for (const raw of ['{"done":null}', '{"done":{"0":{"best":2,"stars":4}}}', '{"done":{"0":{"best":"<b class=x>9</b>","stars":2}}}', '{"done":{"1":{"stars":2}}}']) {
		const p = await page(browser, '');
		await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
		await p.reload({ waitUntil: 'networkidle' });
		const tiles = await p.locator('.ms-tile').count();
		const markup = await p.locator('.ms-levels b').count();
		const undef = /undefined|NaN/.test(await p.textContent('.ms-levels'));
		check(`save ${raw} → 20 tiles, no markup, no undefined`, tiles === 20 && !markup && !undef && p.errors.length === 0, `${tiles} tiles, ${markup} <b>, ${p.errors.join(' | ')}`);
		await p.context().close();
	}

	// Storage blocked (Safari private mode of old, cookies off): the level still plays to its end.
	{
		const p = await page(browser, '?niveau=1', {
			init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }),
		});
		await blow(p, YELLOW);
		await blow(p, GREEN);
		await p.waitForSelector('.ms-win:not([hidden])', { timeout: 5000 }).catch(() => null);
		check('storage blocked: level 1 won, card shown', await p.locator('.ms-win').isVisible() && p.errors.length === 0, p.errors.join(' | '));
		await p.context().close();
	}

	// The second between the last cube leaving and the win card (slowed by ?ralenti).
	{
		const p = await page(browser, '?niveau=1&ralenti');
		await p.evaluate((k) => localStorage.removeItem(k), KEY);
		await blow(p, YELLOW);
		await blow(p, GREEN);
		await p.keyboard.press('r');
		await p.waitForTimeout(6500);
		const s = await saved(p);
		check('win then R at once: the win is kept as played (2 moves, 3 stars)', s?.done?.[0]?.best === 2 && s.done[0].stars === 3, JSON.stringify(s));
		check('…and no win card over the restarted level', !(await p.locator('.ms-win').isVisible()) && (await moves(p)).startsWith('Coups : 0'));
		await p.context().close();
	}
	{
		const p = await page(browser, '?niveau=1&ralenti');
		await p.evaluate((k) => localStorage.removeItem(k), KEY);
		await blow(p, YELLOW);
		await blow(p, GREEN);
		await p.locator('.ms-back').click();
		await p.locator('.ms-tile[data-level="20"]').click();
		await p.waitForTimeout(6500);
		const s = await saved(p);
		check('win, back, level 20 at once: level 20 not credited, level 1 is', !s?.done?.[19] && s?.done?.[0]?.best === 2, JSON.stringify(s));
		check('…and no win card over level 20', !(await p.locator('.ms-win').isVisible()));
		await p.context().close();
	}
	{
		const p = await page(browser, '?niveau=1&ralenti');
		await p.evaluate((k) => localStorage.removeItem(k), KEY);
		await blow(p, YELLOW);
		await blow(p, GREEN);
		await p.reload({ waitUntil: 'networkidle' });
		const s = await saved(p);
		check('win then reload at once: the stars are kept', s?.done?.[0]?.best === 2, JSON.stringify(s));
		await p.context().close();
	}

	// A double tap: the first gust clears yellow and the game picks green; the second tap must not blow it unseen.
	{
		const p = await page(browser, '?niveau=1');
		await p.locator(`.ms-chip[aria-label="${YELLOW}"]`).click();
		await p.locator('.ms-left').dblclick();
		await p.waitForTimeout(400);
		check('double tap on ← plays one gust', (await moves(p)).startsWith('Coups : 1'), await moves(p));
		await p.waitForTimeout(400);
		if (await p.locator('.ms-win').isVisible()) check('…and a tap after the gust ended plays the colour now shown', false, 'the double tap already won');
		else {
			await p.locator('.ms-left').click();
			await p.waitForTimeout(1500);
			check('…and a tap after the gust ended plays the colour now shown', await p.locator('.ms-win').isVisible());
		}
		await p.context().close();
	}
	// Annuler right after a gust that changed the colour: the next arrow plays at once.
	{
		const p = await page(browser, '?niveau=1');
		await p.locator(`.ms-chip[aria-label="${YELLOW}"]`).click();
		await p.keyboard.press('ArrowLeft');
		await p.keyboard.press('u');
		await p.keyboard.press('ArrowLeft');
		await p.waitForTimeout(200);
		check('gust, Annuler, ← at once: the second gust plays', (await moves(p)).startsWith('Coups : 2'), await moves(p));
		await p.context().close();
	}
	// A swipe begun on yellow while ← clears yellow: it must not pick yellow back (no chip, dead arrows).
	{
		const p = await page(browser, '?niveau=1');
		await p.locator(`.ms-chip[aria-label="${YELLOW}"]`).click();
		const box = await p.locator('.ms-board').boundingBox();
		const y = await p.locator(`.ms-chip[aria-label="${YELLOW}"]`).evaluate((b) => getComputedStyle(b).backgroundColor.match(/\d+/g).map(Number));
		const px = (await pixels(p, '.ms-board', 3)).find((q) => near(q, y, 12));
		await p.mouse.move(box.x + px[0], box.y + px[1]);
		await p.mouse.down();
		await p.keyboard.press('ArrowLeft');
		await p.mouse.move(box.x + px[0] - 80, box.y + px[1], { steps: 4 });
		await p.mouse.up();
		await p.waitForTimeout(900);
		await p.keyboard.press('ArrowLeft');
		await p.waitForTimeout(1600);
		check('a swipe begun on a colour a key just cleared leaves the next arrow working', await p.locator('.ms-win').isVisible(), await moves(p));
		await p.context().close();
	}
	// A finger kept down while another taps « Niveaux »: its swipe must not play the level now hidden.
	{
		const p = await page(browser, '?niveau=1');
		await p.evaluate((k) => localStorage.removeItem(k), KEY);
		await blow(p, YELLOW);
		await p.waitForTimeout(600);
		await p.locator('.ms-board').evaluate((c) => {
			const r = c.getBoundingClientRect();
			window.__y = r.bottom - 5;
			c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: r.left + r.width / 2, clientY: window.__y }));
		});
		await p.locator('.ms-back').click();
		await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: 0, clientY: window.__y })));
		await p.waitForTimeout(1500);
		const s = await saved(p);
		check('a swipe ended after « Niveaux » plays nothing in the hidden level', !s?.done?.[0], JSON.stringify(s));
		await p.context().close();
	}
	// Back within the page (an anchor in between) to an earlier ?niveau=: that level shows.
	{
		const p = await page(browser, '?niveau=1');
		await p.evaluate(() => history.pushState(null, '', `${location.search}#x`));
		await p.locator('.ms-back').click();
		await p.locator('.ms-tile[data-level="2"]').click();
		await p.evaluate(() => history.back());
		await p.waitForTimeout(400);
		check('browser back to ?niveau=1 shows level 1', (await p.textContent('.ms-head-level')).startsWith('Niveau 1') && new URL(p.url()).searchParams.get('niveau') === '1', `${await p.textContent('.ms-head-level')} · ${p.url()}`);
		await p.context().close();
	}
	// Two tabs on the game: a win in one, then the sound button in the other (which read the save before the win).
	{
		const a = await page(browser, '?niveau=1');
		await a.evaluate((k) => localStorage.removeItem(k), KEY);
		const b = await a.context().newPage();
		await b.addInitScript(() => { window.umami = { track() {} }; });
		await b.goto(`${BASE}/jeux/mistral/?regle=classique`, { waitUntil: 'networkidle' });
		await blow(a, YELLOW);
		await blow(a, GREEN);
		await a.waitForTimeout(1500);
		await b.locator('.ms-mute').click();
		const s = await saved(a);
		check('two tabs: the sound button in the other tab keeps this tab’s win', s?.done?.[0]?.best === 2 && s.mute === true, JSON.stringify(s));
		await a.context().close();
	}
	// A held arrow key: one gust, however long it is held.
	{
		const p = await page(browser, '?niveau=1');
		await p.locator(`.ms-chip[aria-label="${YELLOW}"]`).click();
		await p.keyboard.down('ArrowLeft');
		await p.waitForTimeout(700);
		await p.keyboard.down('ArrowLeft');
		await p.keyboard.up('ArrowLeft');
		await p.waitForTimeout(300);
		check('a held ← plays one gust', (await moves(p)).startsWith('Coups : 1'), await moves(p));
		await p.context().close();
	}

	// Mid-move, on a paused clock.
	{
		const p = await page(browser, '?niveau=1', { clock: true });
		const y = await p.locator(`.ms-chip[aria-label="${YELLOW}"]`).evaluate((b) => getComputedStyle(b).backgroundColor.match(/\d+/g).map(Number));
		const before = (await pixels(p, '.ms-board')).filter((px) => near(px, y)).length;
		await p.clock.pauseAt(Date.now() + 1000);
		await blow(p, YELLOW);
		await p.clock.runFor(40);
		const ghosts = (await pixels(p, '.ms-board')).filter((px) => near(px, y)).length;
		check('blown-off cubes are not drawn on the board while they fly', before > 0 && ghosts === 0, `${before} yellow px before, ${ghosts} on the board 40 ms in`);
		const flying = (await pixels(p, '.ms-fx', 4)).length;
		await p.locator('.ms-undo').click();
		await p.clock.runFor(50);
		const left = (await pixels(p, '.ms-fx', 4)).length;
		check('Annuler mid-move: no cube keeps flying over the restored board', flying > 0 && left === 0, `${flying} px flying, ${left} after Annuler`);
		await p.context().close();
	}
	// A tap on a cube still falling picks that cube's colour, not the one that will end in that cell.
	{
		const p = await page(browser, '?niveau=4', { clock: true });
		await p.clock.pauseAt(Date.now() + 1000);
		const chips = await p.locator('.ms-chip').evaluateAll((bs) => bs.map((b) => [b.getAttribute('aria-label'), getComputedStyle(b).backgroundColor.match(/\d+/g).map(Number)]));
		const colourOf = (px) => chips.map(([n, c]) => [n, Math.abs(px[2] - c[0]) + Math.abs(px[3] - c[1]) + Math.abs(px[4] - c[2])]).sort((a, b) => a[1] - b[1])[0];
		const box = await p.locator('.ms-board').boundingBox();
		let found = null;
		// Each colour, each way: the first gust that leaves a cube drawn mid-fall over a cell that ends another way.
		for (const [name] of chips) {
			for (const dir of ['.ms-left', '.ms-right']) {
				await blow(p, name, dir);
				await p.clock.runFor(2000);
				const end = new Map((await pixels(p, '.ms-board', 3)).map((px) => [`${px[0]},${px[1]}`, colourOf(px)[0]]));
				await p.locator('.ms-undo').click();
				await blow(p, name, dir);
				for (const t of [180, 60, 60, 60]) {
					await p.clock.runFor(t);
					const mid = await pixels(p, '.ms-board', 3);
					// Inside a cube: the same colour 4 px around, and not the colour now selected.
					const pressed = await p.getAttribute('.ms-chip[aria-pressed="true"]', 'aria-label').catch(() => null);
					const at = new Map(mid.map((px) => [`${px[0]},${px[1]}`, colourOf(px)]));
					for (const px of mid) {
						const [c, dist] = colourOf(px);
						if (dist > 40 || c === pressed || end.get(`${px[0]},${px[1]}`) === c) continue;
						const around = [[-3, 0], [3, 0], [0, -3], [0, 3]].every(([dx, dy]) => at.get(`${px[0] + dx},${px[1] + dy}`)?.[0] === c);
						if (around) { found = { c, x: px[0], y: px[1], dir, name }; break; }
					}
					if (found) break;
				}
				if (found) break;
				await p.locator('.ms-undo').click();
				await p.clock.runFor(100);
			}
			if (found) break;
		}
		if (!found) check('tap on a falling cube', false, 'no move in level 4 leaves a cube mid-fall');
		else {
			await p.mouse.click(box.x + found.x, box.y + found.y);
			const pressed = await p.getAttribute('.ms-chip[aria-pressed="true"]', 'aria-label');
			check('a tap on a cube still falling picks its colour', pressed === found.c, `after ${found.name} ${found.dir}: tapped ${found.c}, chosen ${pressed}`);
		}
		await p.context().close();
	}
	// A tap on a cube still drawn whose colour the move has cleared (roulé: it rolls off over several ticks).
	{
		const p = await page(browser, '?regle=roule&niveau=2', { clock: true });
		await p.clock.pauseAt(Date.now() + 1000);
		const chips = await p.locator('.ms-chip').evaluateAll((bs) => bs.map((b) => [b.getAttribute('aria-label'), getComputedStyle(b).backgroundColor.match(/\d+/g).map(Number)]));
		const box = await p.locator('.ms-board').boundingBox();
		let tried = null;
		for (const [name, rgb] of chips) {
			for (const dir of ['.ms-left', '.ms-right']) {
				await blow(p, name, dir);
				const gone = (await p.locator(`.ms-chip[aria-label="${name}"]`).count()) === 0;
				let px = null;
				for (let t = 0; gone && !px && t < 12; t++) {
					await p.clock.runFor(30);
					px = (await pixels(p, '.ms-board', 3)).find((q) => near(q, rgb, 12));
				}
				if (px) {
					await p.mouse.click(box.x + px[0], box.y + px[1]);
					tried = { name, dir, pressed: await p.locator('.ms-chip[aria-pressed="true"]').count() };
					break;
				}
				await p.locator('.ms-undo').click();
				await p.clock.runFor(100);
			}
			if (tried) break;
		}
		if (!tried) check('tap on a cleared colour still drawn', false, 'no gust in roulé 2 clears a colour that is still drawn');
		else check('a tap on a cube whose colour is cleared keeps a chosen chip', tried.pressed === 1, `${tried.name} ${tried.dir}: ${tried.pressed} chip chosen`);
		await p.context().close();
	}
	// Reduced motion: the board jumps, nothing flies.
	{
		const p = await page(browser, '?niveau=1', { clock: true, reducedMotion: 'reduce' });
		await p.clock.pauseAt(Date.now() + 1000);
		await blow(p, YELLOW);
		await p.clock.runFor(80);
		const fly = (await pixels(p, '.ms-fx', 4)).length;
		check('reduced motion: no cube flies off', fly === 0, `${fly} px on the effects layer`);
		await p.context().close();
	}
	// A phone turned mid-move: the cubes in flight stay level with the board.
	{
		const p = await page(browser, '?niveau=1', { clock: true });
		await p.clock.pauseAt(Date.now() + 1000);
		await blow(p, YELLOW);
		await p.clock.runFor(40);
		await p.setViewportSize({ width: 860, height: 400 });
		await p.waitForFunction(() => innerWidth === 860);
		await p.waitForTimeout(150);
		await p.clock.runFor(20);
		const b = await p.locator('.ms-board').boundingBox();
		const fly = await pixels(p, '.ms-fx', 2);
		const xs = fly.map((px) => px[0]);
		const ys = fly.map((px) => px[1]);
		// Rows: the board's; columns: the board's, give or take the 2 cells a cube flies in 60 ms.
		const inBand = ys.length > 0 && Math.min(...ys) >= b.y - 20 && Math.max(...ys) <= b.y + b.height + 20 && Math.min(...xs) >= b.x - 100 && Math.max(...xs) <= b.x + b.width + 100;
		check('turned mid-move: the flying cubes stay with the board', inBand, ys.length ? `fly x ${Math.min(...xs)}–${Math.max(...xs)} y ${Math.min(...ys)}–${Math.max(...ys)}, board x ${Math.round(b.x)}–${Math.round(b.x + b.width)} y ${Math.round(b.y)}–${Math.round(b.y + b.height)}` : 'nothing flying');
		await p.context().close();
	}

	// The solution walk-through left by the player.
	{
		const p = await page(browser, '?niveau=1');
		await p.locator('.ms-sol').click();
		const want = (await p.textContent('.ms-sol-text')).includes('jaune') ? GREEN : YELLOW;
		await p.locator(`.ms-chip[aria-label="${want}"]`).click();
		check('Solution: choosing another colour than the step’s closes it', await p.locator('.ms-solbar').isHidden());
		await p.locator('.ms-sol').click();
		await p.locator('.ms-undo').click();
		check('Solution at the start: Annuler closes it', (await p.locator('.ms-solbar').isHidden()) && (await p.textContent('.ms-msg')).includes('Solution fermée'));
		check('no page error in the solution cases', p.errors.length === 0, p.errors.join(' | '));
		await p.context().close();
	}
	// Gravité and Filtre: a move while the board turns or the last cubes fall, on a paused clock.
	{
		const p = await page(browser, '?regle=gravite&niveau=1', { clock: true });
		await p.clock.pauseAt(Date.now() + 1000);
		await p.locator(`.ms-chip[aria-label="${GREEN}"]`).click();
		await p.clock.runFor(2000);
		await p.locator(`.ms-chip[aria-label="${YELLOW}"]`).click();
		await p.clock.runFor(30);
		await p.locator('.ms-left').click();
		await p.clock.runFor(3000);
		const best = await p.evaluate(() => JSON.parse(localStorage.getItem('mistral:v2:gravite') ?? 'null')?.done?.[0]?.best);
		check('Gravité: an arrow while the last cubes fall is no move, the win is at par', (await moves(p)).startsWith('Coups : 2') && best === 2 && (await p.locator('.ms-win').isVisible()), `${await moves(p)}, best ${best}`);
		check('no page error in the Gravité last-fall case', p.errors.length === 0, p.errors.join(' | '));
		await p.context().close();
	}
	{
		const p = await page(browser, '?regle=gravite&niveau=1', { clock: true });
		await p.clock.pauseAt(Date.now() + 1000);
		await p.locator('.ms-left').click();
		await p.clock.runFor(100);
		const b = await p.locator('.ms-board').boundingBox();
		// The board's bottom row holds green cubes before the turn and after it: a tap there mid-turn picks nothing.
		await p.mouse.click(b.x + b.width / 2, b.y + b.height - 4);
		await p.clock.runFor(2000);
		check('Gravité: a tap on the board while it turns is no move', (await moves(p)).startsWith('Coups : 1'), await moves(p));
		await p.context().close();
	}
	// The public page: its tabs, the picture gallery, and the daily played to its card with nothing sent out.
	{
		const ctx = await browser.newContext({ viewport: { width: 400, height: 860 } });
		const p = await ctx.newPage();
		const errors = [];
		const sent = [];
		p.on('pageerror', (e) => /mistral/i.test(`${e.stack ?? ''}`) && errors.push(e.message));
		p.on('request', (r) => /\.supabase\.co\//.test(r.url()) && sent.push(r.url()));
		await p.addInitScript(() => { window.umami = { track() {} }; });
		await p.goto(`${BASE}/jeux/mistral/`, { waitUntil: 'networkidle' });
		check('the bare page shows the tabs and the 100 levels, no rule switch', await p.locator('.ms-tabs').isVisible() && await p.locator('.ms-tile').count() === 100 && await p.locator('.ms-rule').isHidden());
		await p.goto(`${BASE}/jeux/mistral/?images`, { waitUntil: 'networkidle' });
		const tiles = await p.locator('.ms-tile').count();
		check('?images lists every picture with its thumbnail', tiles >= 90 && await p.locator('.ms-tile .ms-thumb').count() === tiles, `${tiles} tiles`);
		await p.goto(`${BASE}/jeux/mistral/?defi`, { waitUntil: 'networkidle' });
		check('the daily is titled by its day, not a level number', /^Défi /.test(await p.textContent('.ms-head-level')), await p.textContent('.ms-head-level'));
		await p.locator('.ms-sol').click();
		for (let i = 0; i < 80 && !(await p.locator('.ms-win').isVisible()); i++) {
			if (await p.locator('.ms-sol-next').isEnabled()) await p.locator('.ms-sol-next').click();
			else if (await p.locator('.ms-wind.ms-hint').count()) await p.locator('.ms-wind.ms-hint').click();
			await p.waitForTimeout(450);
		}
		await p.waitForTimeout(1500);
		const line = await p.textContent('.ms-share-line');
		check('the daily won with the solution gives its share line', /^Renversant · Défi .* coups \(par \d+\) · avec la solution$/.test(line ?? ''), line);
		// The board is a lazy React island: the dev server compiles it on first use.
		await p.locator('.ms-lb .lb-root').first().waitFor({ timeout: 20000 }).catch(() => {});
		const boards = await p.locator('.ms-lb .lb-root').count();
		check('the day\'s board is shown once and nothing is sent', boards === 1 && !sent.length, `${boards} board(s) ${sent.join(' ')}`);
		check('the public page throws nothing', !errors.length, errors.join(' | '));
		await ctx.close();
	}
	await browser.close();
} finally {
	server.stop();
}
console.log(fails ? `${fails} FAILED` : 'ALL OK');
process.exit(fails ? 1 : 0);
