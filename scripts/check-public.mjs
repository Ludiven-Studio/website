/* Every public page of the built site, phone and computer, light and dark, then a robot that taps at random.
   Nothing leaves this computer: any other address is cut.

     node scripts/check-public.mjs                    both parts, after a build
     node scripts/check-public.mjs --only robot --seed 7 --path /jeux/2048/
     node scripts/check-public.mjs --part 1/4         a quarter of the pages
     node scripts/check-public.mjs --storage blocked  the browser refuses storage (or `full`, or `broken`: what it kept is damaged)
     node scripts/check-public.mjs --net hang         the outside addresses never answer (by default they are cut)

   sweep  the page answers, no error thrown, no sideways scroll, a title, a description and one h1
   robot  random taps, keys and typing, from a seed: no error thrown, the page still answers */
import { readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const storage = opt('storage', ''), hang = opt('net', '') === 'hang';
const only = opt('only', 'sweep,robot').split(','), SEED = Number(opt('seed', 101)), ACTS = Number(opt('acts', 40));
const [part, parts] = opt('part', '1/1').split('/').map(Number);
const all = readdirSync('dist', { recursive: true }).map((f) => `/${String(f).replaceAll('\\', '/')}`)
	.filter((f) => f.endsWith('/index.html') && !f.startsWith('/admin/')).map((f) => f.slice(0, -10)).sort();
// Git Bash turns /jeux/x/ into C:/Program Files/Git/jeux/x/.
const one = opt('path', '').replace(/^[A-Z]:.*?\/Git(?=\/)/, '');
const pages = one ? [one] : all.filter((_, i) => i % parts === part - 1);
const VIEWS = [
	{ name: 'phone light', colorScheme: 'light', viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true },
	{ name: 'computer dark', colorScheme: 'dark', viewport: { width: 1280, height: 800 } },
];
const bad = [];
const note = (path, view, what) => { const line = `${path} [${view}] ${what}`; if (!bad.includes(line)) { bad.push(line); console.log('BAD', line); } };

const server = await startServer(Number(opt('port', 4790)) + part);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--mute-audio'] });
async function open(path, view) {
	const { name, ...device } = view;
	const context = await browser.newContext({ ...device, locale: 'fr-FR', serviceWorkers: 'block' });
	await context.route((u) => u.origin !== new URL(server.base).origin && !/^(data|blob):/.test(u.protocol), (r) => (hang ? undefined : r.abort()));
	if (storage) await context.addInitScript((mode) => {
		if (mode === 'blocked') for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('Access is denied for this document.', 'SecurityError'); } });
		if (mode === 'full') Storage.prototype.setItem = () => { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); };
		if (mode === 'broken') {
			const get = Storage.prototype.getItem, remove = Storage.prototype.removeItem, gone = new Set(), junk = ['null', '{', '[]', '{"a":1}', '3', '"x"', '[null]', '{"state":null,"done":false}'];
			Storage.prototype.getItem = function (k) { return get.call(this, k) ?? (gone.has(k) ? null : junk[[...k].reduce((a, c) => a + c.charCodeAt(0), 0) % junk.length]); };
			Storage.prototype.removeItem = function (k) { gone.add(k); remove.call(this, k); };
		}
	}, storage);
	const page = await context.newPage();
	page.on('pageerror', (e) => note(path, name, `throws: ${e.message.slice(0, 160)}`));
	page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_|WebSocket|CORS/.test(m.text())) note(path, name, `console: ${m.text().slice(0, 160)}`); });
	page.on('response', (r) => { if (r.status() >= 400) note(path, name, `${r.status()} ${new URL(r.url()).pathname}`); });
	page.on('dialog', (d) => d.dismiss().catch(() => undefined));
	page.on('popup', (p) => p.close().catch(() => undefined));
	const answer = await page.goto(server.base + path, { waitUntil: hang ? 'domcontentloaded' : 'load', timeout: hang ? 8_000 : 45_000 }).catch((e) => e);
	if (!answer?.ok?.()) note(path, name, `does not answer: ${answer?.message?.slice(0, 80) ?? answer?.status?.()}`);
	return { context, page, name };
}
async function sweep(path) {
	for (const view of VIEWS) {
		const { context, page, name } = await open(path, view);
		await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } scrollTo(0, 0); }).catch(() => undefined);
		await page.waitForTimeout(500);
		if (hang) await page.waitForFunction(() => [...document.querySelectorAll('astro-island[client=only], astro-island[client=load]')].every((i) => !i.hasAttribute('ssr')), null, { timeout: 15_000 }).catch(() => note(path, name, 'a part of the page never starts'));
		const seen = await page.evaluate(() => ({
			wide: document.documentElement.scrollWidth - innerWidth, title: document.title, h1: [...document.querySelectorAll('h1')].filter((e) => e.checkVisibility()).length, hidden: /noindex/.test(document.querySelector('meta[name=robots]')?.content ?? ''),
			desc: document.querySelector('meta[name=description]')?.content ?? '', moved: !!document.querySelector('meta[http-equiv=refresh]'),
			broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src.startsWith(location.origin) && i.getBoundingClientRect().width).map((i) => i.src),
		})).catch(() => null);
		if (seen && !seen.moved) {
			if (seen.wide > 1) note(path, name, `scrolls sideways by ${seen.wide} px`);
			if (!seen.hidden && (!seen.title || !seen.desc)) note(path, name, 'no title or no description');
			if (!seen.hidden && seen.h1 !== 1) note(path, name, `${seen.h1} h1`);
			for (const b of seen.broken) note(path, name, `broken picture ${new URL(b).pathname}`);
		}
		await context.close();
	}
}
async function robot(path) {
	let s = (SEED + [...path].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0), 7)) >>> 0;
	const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
	const view = VIEWS[rnd() < 0.5 ? 0 : 1];
	const { context, page, name } = await open(path, view);
	// Links would only leave the page; what stays on it is tested.
	// A link dragged starts the browser's own drag and drop, which a browser without a screen never ends.
	await page.evaluate(() => addEventListener('dragstart', (e) => e.preventDefault(), true)).catch(() => undefined);
	await page.evaluate(() => addEventListener('click', (e) => { if (e.target.closest?.('a[href]:not([href^="#"])')) e.preventDefault(); }, true)).catch(() => undefined);
	await page.waitForTimeout(600);
	for (let i = 0; i < ACTS; i++) {
		const roll = rnd();
		if (roll < 0.6) {
			const box = await page.evaluate((r) => {
				const on = [...document.querySelectorAll('button, [role=button], input, select, summary, label, canvas')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.height && !e.disabled; });
				const e = on[Math.floor(r * on.length)];
				if (!e) return null;
				e.scrollIntoView({ block: 'center' });
				const b = e.getBoundingClientRect();
				return { x: b.x, y: b.y, w: b.width, h: b.height };
			}, rnd()).catch(() => null);
			if (box) await page.mouse.click(box.x + box.w * (0.2 + 0.6 * rnd()), box.y + box.h * (0.2 + 0.6 * rnd())).catch(() => undefined);
		} else if (roll < 0.75) {
			const { width, height } = view.viewport, at = () => [rnd() * width, rnd() * height];
			await page.mouse.move(...at()); await page.mouse.down(); await page.mouse.move(...at(), { steps: 4 }); await page.mouse.up();
		} else if (roll < 0.95) await page.keyboard.press(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'Escape', 'Tab', 'KeyP'][Math.floor(rnd() * 9)]).catch(() => undefined);
		else await page.keyboard.type(['é', '-1', '<b>', '99999999', ' '][Math.floor(rnd() * 5)]).catch(() => undefined);
		await page.waitForTimeout(60);
	}
	const alive = await Promise.race([page.evaluate(() => document.body.innerText.length + document.querySelectorAll('canvas').length).catch(() => 0), new Promise((r) => setTimeout(() => r(-1), 15_000))]);
	if (alive === -1) note(path, name, `the robot froze the page (seed ${SEED})`);
	else if (alive < 1) note(path, name, `the robot emptied the page (seed ${SEED})`);
	await context.close();
}
try {
	const t0 = Date.now();
	for (const path of pages) for (const job of [sweep, robot]) if (only.includes(job.name)) {
		const done = await Promise.race([job(path).then(() => true, (e) => { note(path, job.name, `the test itself failed: ${e.message.slice(0, 100)}`); return true; }), new Promise((r) => setTimeout(() => r(false), 90_000))]);
		if (!done) note(path, job.name, 'no end after 90 s');
	}
	console.log(`${pages.length} pages, ${Math.round((Date.now() - t0) / 1000)} s, ${bad.length ? `${bad.length} problem(s)` : 'all good'}`);
} finally {
	// The server first: a software-rendered browser can hang while closing.
	server.stop();
	await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
}
process.exit(bad.length ? 1 : 0);
