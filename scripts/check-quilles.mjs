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
	const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 195, y }] : [] });
	const lesson = async (name, words) => {
		await page.waitForSelector('#q8-coach:not([hidden])', { timeout: 30_000 });
		ok(name, (await page.textContent('#q8-coach')).includes(words));
		await page.waitForTimeout(900);
		if (process.argv[2]) await page.screenshot({ path: `${process.argv[2]}/guide-${words.length}.png` });
		await page.tap('#q8-coach-ok');
	};
	await lesson('the guide starts with the first throw', 'vaut 1 point');
	await ready();
	await touch('touchStart', 340);
	for (let y = 360; y <= 440; y += 20) await touch('touchMove', y);
	await touch('touchEnd');
	ok('a finger throws', await gone());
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
