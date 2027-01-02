// Quilles de huit: a finger, then the keyboard, each throws for real (run after a build).
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const server = await startServer(4618);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle'] });
let bad = 0;
const ok = (name, pass) => { if (!pass) bad++; console.log(pass ? 'ok ' : 'BAD', name); };
try {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
	const page = await context.newPage();
	page.on('pageerror', (e) => ok(e.message, false));
	await page.goto(`${server.base}/prototypes/quilles-de-huit/?x=3`);
	await page.waitForSelector('#q8-go:not([disabled])', { timeout: 30_000 });
	await page.tap('#q8-mode button[value=solo]');
	await page.tap('#q8-go');
	const ready = () => page.waitForSelector('#q8-controls:not([hidden])', { timeout: 30_000 });
	const gone = () => page.waitForSelector('#q8-controls', { state: 'hidden', timeout: 5000 }).then(() => true, () => false);
	const cdp = await context.newCDPSession(page);
	const touch = (type, y, x = 195) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x, y }] : [] });
	const aiming = () => page.isVisible('#q8-controls');
	const lesson = async (name, words) => {
		await page.waitForSelector('#q8-coach:not([hidden])', { timeout: 30_000 });
		ok(name, (await page.textContent('#q8-coach')).includes(words));
		await page.waitForTimeout(900);
		ok('nothing of the game shows over the lesson', await page.evaluate(() => [...document.querySelectorAll('.q8-low *')].every((e) => { const b = e.getBoundingClientRect(); return !b.width || !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); })));
		if (process.argv[2]) await page.screenshot({ path: `${process.argv[2]}/guide-${words.length}.png` });
		await page.tap('#q8-coach-ok');
	};
	// Hidden by another tab before it is read, a lesson comes back.
	await page.waitForSelector('#q8-coach:not([hidden])', { timeout: 30_000 });
	await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
	await page.tap('#q8-resume');
	await lesson('the guide starts with the first throw', 'vaut 1 point');
	await ready();
	// Anywhere but on the ball, the finger turns the camera and nothing leaves.
	await touch('touchStart', 340, 300);
	for (let x = 280; x >= 100; x -= 20) await touch('touchMove', 340, x);
	await touch('touchEnd');
	await page.waitForTimeout(300);
	ok('a finger on the field turns the camera', (await page.isVisible('#q8-recenter')) && (await aiming()));
	await page.tap('#q8-recenter');
	await page.waitForTimeout(1200);
	ok('the camera comes back', !(await page.isVisible('#q8-recenter')));
	// One touch on the gabarit's slider places it, the finger then drags it.
	const rail = await (await page.$('#q8-rail')).boundingBox(), along = () => page.getAttribute('#q8-gab', 'aria-valuenow').then(Number);
	await touch('touchStart', rail.y + 20, rail.x + rail.width * 0.9);
	ok('the gabarit goes where the finger lands', Math.abs((await along()) - 90) <= 2);
	await touch('touchMove', rail.y + 20, rail.x + rail.width * 0.3);
	await touch('touchEnd');
	ok('and follows it', Math.abs((await along()) - 30) <= 2 && (await aiming()));
	const b = await (await page.$('#q8-pad')).boundingBox(), px = b.x + b.width / 2;
	await touch('touchStart', b.y + b.height * 0.8, px);
	await touch('touchMove', b.y - 80, px);
	await touch('touchMove', b.y + 20, px);
	await touch('touchEnd');
	await page.waitForTimeout(300);
	ok('back on the ball, nothing leaves', await aiming());
	await touch('touchStart', b.y + b.height * 0.3, px);
	for (let y = b.y; y >= b.y - 100; y -= 20) await touch('touchMove', y, px);
	await touch('touchEnd');
	ok('up from the ball, a finger throws', await gone());
	await lesson('the guide tells the bonne at 5 m', 'sous la flèche');
	await ready();
	ok('the first score is written', (await page.textContent('#q8-cards .q8-cell')) !== '');
	await page.keyboard.press('KeyP');
	ok('P pauses', await page.isVisible('#q8-pausemenu'));
	await page.keyboard.press('KeyP');
	await page.keyboard.down('Space');
	await page.waitForTimeout(400);
	await page.keyboard.up('Space');
	ok('the space bar throws', await gone());
	await lesson('the guide tells what the ball must do', 'boule');
	await ready();
	await page.tap('#q8-pause');
	await page.tap('#q8-restart');
	ok('a game begun again hides the ball at once', !(await aiming()));
	// A mouse let go outside the window: the next move comes without its button.
	await lesson('the guide starts again', 'vaut 1 point');
	await ready();
	const m = await (await page.$('#q8-pad')).boundingBox(), mx = m.x + m.width / 2;
	await page.mouse.move(mx, m.y + m.height * 0.3);
	await page.mouse.down();
	for (let y = m.y; y >= m.y - 100; y -= 20) await page.mouse.move(mx, y);
	await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', buttons: 0 })));
	await page.mouse.up();
	await page.waitForTimeout(500);
	ok('let go outside the window, a mouse throws nothing', await aiming());
	// Without the realistic bodies, the simple ones play.
	const plain = await context.newPage();
	await page.close();
	plain.on('pageerror', (e) => ok(e.message, false));
	await plain.route('**/*.glb', (r) => r.abort());
	await plain.goto(`${server.base}/prototypes/quilles-de-huit/?x=3`);
	await plain.waitForSelector('#q8-go:not([disabled])', { timeout: 30_000 });
	await plain.tap('#q8-go');
	ok('a game starts without the models', await plain.waitForSelector('#q8-coach:not([hidden])', { timeout: 20_000 }).then(() => true, () => false));
} finally {
	// The server first: a software-rendered browser can hang while closing.
	server.stop();
	await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exit(bad ? 1 : 0);
