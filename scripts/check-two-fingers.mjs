/* A second finger on the glass: two thumbs steer the sledge, and a palm neither moves nor drops the piece held.
   Fake backend, nothing leaves this machine.   node scripts/check-two-fingers.mjs [--dev] */
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const server = await startServer(4807, process.argv.includes('--dev') ? { mode: 'dev' } : {});
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle'] });
const fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fail.push(what); };
try {
	const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 420, height: 900 }, hasTouch: true, serviceWorkers: 'block' });
	await ctx.route((u) => u.origin !== new URL(server.base).origin && /^https?:$/.test(u.protocol), (r) => r.abort());
	const page = await ctx.newPage();
	const open = async (game) => {
		await page.goto(`${server.base}/jeux/${game}/`);
		await page.locator('.dt-seg').first().waitFor();
		await page.locator('.tuto-close').click({ timeout: 2500 }).catch(() => undefined);
		await page.waitForTimeout(500);
		await page.locator('.dt-seg', { hasText: 'Libre' }).first().evaluate((b) => b.click());
		await page.waitForTimeout(600);
	};
	// fingers: every finger on the glass [id, x, y]; changed: the ids of this event.
	const touch = (type, selector, fingers, changed, lifted = []) => page.evaluate(([type, selector, fingers, changed, lifted]) => {
		const el = document.querySelector(selector);
		const make = ([identifier, clientX, clientY]) => new Touch({ identifier, target: el, clientX, clientY });
		const on = fingers.map(make), all = [...on, ...lifted.map(make)];
		el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: all.filter((t) => changed.includes(t.identifier)) }));
	}, [type, selector, fingers, changed, lifted]);

	await open('luge');
	await page.getByRole('button', { name: /Jouer/ }).first().click();
	await page.waitForTimeout(400);
	const wrap = await page.evaluate(() => { const c = document.querySelector('.dt-toggle').closest('astro-island').querySelector('canvas'); c.parentElement.id = 'wrap'; const r = c.getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
	const L = [1, wrap.x + wrap.w * 0.2, wrap.y], R = [2, wrap.x + wrap.w * 0.8, wrap.y];
	const side = () => page.evaluate(() => [...document.querySelectorAll('.lg-steer, [class*=steer]')].map((e) => e.className).join(' '));
	const steer = async () => { await page.waitForTimeout(80); return side(); };
	await touch('touchstart', '#wrap', [L], [1]); const left = await steer();
	await touch('touchstart', '#wrap', [L, R], [2]); const both = await steer();
	await touch('touchend', '#wrap', [R], [1], [L]); const right = await steer();
	await touch('touchend', '#wrap', [], [2], [R]); const none = await steer();
	check(left !== none && both !== left, 'luge: the second thumb turns the sledge the other way');
	check(right === both, 'luge: lifting the first thumb keeps the second one steering');

	await open('pavage');
	const piece = await page.locator('.pv-tray [class*=cell], .pv-piece').first().boundingBox();
	const px = piece.x + piece.width / 2, py = piece.y + piece.height / 2;
	await page.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, button: 0 })), [px, py]);
	await page.evaluate(([x, y]) => { document.elementFromPoint(x, y).id = 'held'; }, [px, py]);
	await touch('touchstart', '#held', [[1, px, py]], [1]);
	await touch('touchmove', '#held', [[1, px + 10, py - 60]], [1]);
	const ghost = () => page.evaluate(() => { const g = document.querySelector('[class*=ghost], [class*=drag]'); return g ? g.getAttribute('style') : null; });
	await page.waitForTimeout(80);
	const held = await ghost();
	await touch('touchstart', '#held', [[1, px + 10, py - 60], [2, 30, 30]], [2]);
	await touch('touchend', '#held', [[1, px + 10, py - 60]], [2], [[2, 30, 30]]);
	await page.waitForTimeout(80);
	check(!!held, 'pavage: a piece is held');
	check(await ghost() === held, 'pavage: a palm laid and lifted leaves it in the hand');
	await touch('touchend', '#held', [], [1], [[1, px + 10, py - 60]]);
	await page.waitForTimeout(80);
	check(await ghost() === null, 'pavage: the finger itself lets it go');
} finally {
	await browser.close();
	server.stop();
}
process.exit(fail.length ? 1 : 0);
