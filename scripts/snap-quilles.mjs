// Plays and shoots the quilles de huit prototype, desktop and phone: node scripts/snap-quilles.mjs <out dir> [desk|phone|land|auto|far|farphone|cover|places|placesphone|placesland|people|post|flight|flightphone]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { startServer } from './preview-server.mjs';

const OUT = process.argv[2] ?? 'shots/quilles', what = process.argv[3] ?? 'desk';
const VIEWS = { desk: [1280, 720], auto: [1280, 720], phone: [390, 844], land: [844, 390], far: [1280, 720], farphone: [390, 844], cover: [720, 720], places: [1280, 720], placesphone: [390, 844], placesland: [844, 390], people: [900, 720], post: [1080, 1080], flight: [1280, 720], flightphone: [390, 844] };
const [width, height] = VIEWS[what], touch = /phone|land/.test(what);
mkdirSync(OUT, { recursive: true });
// Always the built site: the dev server refuses to import the physics engine from public/.
const port = 4610 + Object.keys(VIEWS).indexOf(what), server = await startServer(port);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle'] });
let bad = 0;
try {
	const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, locale: 'fr-FR', serviceWorkers: 'block' })).newPage();
	page.on('pageerror', (e) => { bad++; console.log('THROW', e.message); });
	page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) console.log('console', m.text().slice(0, 200)); });
	const shot = (n) => page.screenshot({ path: `${OUT}/${what}-${n}.png` });
	const cards = () => page.evaluate(() => [...document.querySelectorAll('#q8-cards .q8-row')].map((r) => [...r.children].map((c) => c.textContent).join('|')));
	const url = `${server.base}/prototypes/quilles-de-huit/`;
	if (what === 'auto') {
		await page.goto(`${url}?auto&x=8&coup=${process.env.Q8_COUP ?? 1}`);
		await page.waitForSelector('#q8-results:not([hidden])', { timeout: 540_000 });
		await page.waitForTimeout(1500);
		await shot('end');
		console.log('whole game', JSON.stringify(await cards()), await page.textContent('#q8-result-title'));
	} else if (what.startsWith('places')) {
		await page.addInitScript(() => localStorage.setItem('ludiven-quilles-guided', '1'));
		for (const id of (process.argv[4] ?? 'espalion,saint-come,bozouls,laguiole,rodez').split(',')) {
			await page.goto(`${url}?lieu=${id}&coup=4`);
			await page.waitForSelector('#q8-go:not([disabled])', { timeout: 60_000 });
			await page.waitForTimeout(1200);
			await shot(`${id}-menu`);
			await page.click('#q8-go:not([disabled])', { timeout: 60_000 });
			await page.waitForSelector('#q8-controls:not([hidden])', { timeout: 30_000 });
			await page.waitForTimeout(700);
			await shot(id);
		}
	} else if (what.startsWith('flight')) {
		// A throw in slow motion, one shot after the other: what the camera shows of the piece.
		await page.addInitScript(() => localStorage.setItem('ludiven-quilles-guided', '1'));
		await page.goto(`${url}?coup=${process.env.Q8_COUP ?? 7}&x=0.25`);
		await page.waitForSelector('#q8-go:not([disabled])', { timeout: 60_000 });
		await page.click('#q8-mode button[value=solo]');
		await page.click('#q8-go');
		await page.waitForSelector('#q8-controls:not([hidden])', { timeout: 40_000 });
		const b = await (await page.$('#q8-pad')).boundingBox(), x = b.x + b.width / 2;
		await page.mouse.move(x, b.y + b.height * 0.36); await page.mouse.down(); await page.mouse.move(x, b.y - Math.min(190, Math.min(width, height) * 0.42) * 0.6, { steps: 4 });
		await page.waitForTimeout(500);
		await page.mouse.up();
		for (let i = 0; i < 8; i++) { await page.waitForTimeout(700); await shot(i); }
	} else if (what === 'people') {
		for (const who of (process.argv[4] ?? '0,1,2,3').split(',')) {
			await page.addInitScript((n) => { localStorage.setItem('ludiven-quilles-guided', '1'); localStorage.setItem('ludiven-quilles-player', n); }, who);
			await page.goto(`${url}?coup=2&x=0.5`);
			await page.waitForSelector('#q8-go:not([disabled])', { timeout: 60_000 });
			await page.click('#q8-go');
			await page.waitForSelector('#q8-controls:not([hidden])', { timeout: 30_000 });
			await page.waitForTimeout(900);
			await shot(`${who}-ready`);
			const b = await (await page.$('#q8-pad')).boundingBox();
			await page.mouse.move(b.x + 80, b.y + 50); await page.mouse.down(); await page.mouse.move(b.x + 80, b.y - 118, { steps: 4 });
			await page.waitForTimeout(1300);
			await shot(`${who}-back`);
			await page.mouse.up();
			await page.waitForTimeout(450);
			await shot(`${who}-strike`);
		}
	} else if (what === 'cover' || what === 'post') {
		for (const id of (process.argv[4] ?? (what === 'post' ? 'rodez,espalion,saint-come,bozouls,laguiole' : 'espalion')).split(',')) {
			await page.goto(`${url}?lieu=${id}`);
			await page.waitForSelector('#q8-go:not([disabled])', { timeout: 60_000 });
			await page.addStyleTag({ content: '#q8-menu, #cw { display: none !important }' });
			await page.waitForTimeout(2500);
			await shot(what === 'post' ? id : 'menu');
		}
	} else {
		const far = what.startsWith('far');
		await page.addInitScript(() => localStorage.setItem('ludiven-quilles-guided', '1'));
		await page.goto(far ? `${url}?coup=6` : url);
		await page.waitForSelector('#q8-go:not([disabled])', { timeout: 60_000 });
		await page.waitForTimeout(2500);
		await shot('1-menu');
		await page.click('#q8-help');
		await shot('2-rules');
		await page.click('#q8-rules-ok');
		await page.click('#q8-mode button[value=solo]');
		await page.click('#q8-go');
		const reach = Math.min(190, Math.min(width, height) * 0.42) * 0.62;
		const ready = () => page.waitForSelector('#q8-controls:not([hidden])', { timeout: 60_000 });
		// Let go on the board: no throw.
		await ready();
		const b = await (await page.$('#q8-pad')).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height * 0.4;
		await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 15); await page.mouse.up();
		if (!(await page.isVisible('#q8-controls'))) { bad++; console.log('BAD a finger still on the board threw'); }
		for (let i = 0; i < 4; i++) {
			if (far) { const c = await cards(); console.log(JSON.stringify(c)); }
			await ready();
			await page.waitForTimeout(900);
			await shot(`${3 + i}a-aim`);
			await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, b.y - reach, { steps: 6 });
			await page.waitForTimeout(700);
			await shot(`${3 + i}b-pull`);
			await page.mouse.up();
			await page.waitForTimeout(1500);
			await shot(`${3 + i}c-after`);
		}
		await ready();
		await page.waitForTimeout(600);
		await page.mouse.move(width * 0.7, height * 0.4); await page.mouse.down(); await page.mouse.move(width * 0.7 - 250, height * 0.4, { steps: 6 }); await page.mouse.up();
		await page.waitForTimeout(500);
		await shot('7-turned');
		console.log(what, JSON.stringify(await cards()));
	}
} finally {
	// The server first: a software-rendered browser can hang while closing.
	server.stop();
	await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
console.log(bad ? `${bad} problem(s)` : 'ok');
process.exit(bad ? 1 : 0);
