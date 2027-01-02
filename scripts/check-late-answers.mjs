/* Every mini-game on a slow network: the day's draw and the level list come back after the player picked another tab.
   The last tab picked must stay, with its own board, and the board left behind is not played as the daily. Fake backend, nothing leaves this machine.
     node scripts/check-late-answers.mjs [--only sudoku,foot] [--part 1/2] [--port 4797] */
import { readdirSync, existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only').split(',').filter(Boolean);
const [part, parts] = arg('part', '1/1').split('/').map(Number);
const games = readdirSync('dist/jeux').filter((g) => existsSync(`dist/jeux/${g}/index.html`) && (!only.length || only.includes(g))).filter((_, i) => i % parts === part - 1);
const LATE = 1500;
const EARLY = 2900; // under the 4 s after which the page draws the day's board itself
const server = await startServer(Number(arg('port', '4797')) + part - 1);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle'] });
const fail = [];
let tried = 0;

const json = (r, body) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
async function open(game, late, ms = LATE) {
	const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 900 }, serviceWorkers: 'block' });
	await ctx.route((u) => u.origin !== new URL(server.base).origin && /^https?:$/.test(u.protocol), async (r) => {
		const url = r.request().url(), wait = /get_daily/.test(url) ? 'daily' : /get_progress/.test(url) ? 'levels' : '';
		if (!wait) return r.abort();
		if (wait === late) await new Promise((res) => setTimeout(res, ms));
		return json(r, wait === 'daily' ? [{ seed: 123456789, diff_index: 1 }] : []).catch(() => undefined);
	});
	await ctx.routeWebSocket(/.*/, (ws) => ws.close());
	await ctx.addInitScript(() => localStorage.setItem('ludiven-player', 'Testeur'));
	const page = await ctx.newPage();
	await page.goto(`${server.base}/jeux/${game}/`);
	return { page, close: () => ctx.close() };
}
const seg = (page, re) => page.locator('.dt-seg', { hasText: re }).first();
const state = (page) => page.evaluate(() => {
	const root = document.querySelector('.dt-toggle')?.closest('astro-island') ?? document.body;
	return {
		tab: document.querySelector('.dt-seg.active')?.textContent.trim() ?? '',
		text: root.innerText.replace(/\d+\s?[:,.]\s?\d+([:,.]\d+)?\s?s?/g, '#').replace(/\d+ ?s\b/g, '#').replace(/[🍂🍁🍃]\s*/gu, ''),
		runs: Object.keys(localStorage).filter((k) => k.startsWith('ludiven-dailyrun-')),
		loading: /Préparation/.test(root.innerText),
	};
});
const DAILY = /Défi|Daily/, FREE = /ibre/, LEVELS = /Niveaux/;
const change = (a, b) => { const A = a.split('\n'), B = b.split('\n'), i = A.findIndex((l, k) => l !== B[k]); return `« ${(A[i] ?? '').slice(0, 50)} » -> « ${(B[i] ?? '').slice(0, 50)} »`; };
const bad = (g, what) => { fail.push(g); console.log(`FAIL  ${g}: ${what}`); };

async function one(game) {
	const first = await open(game, '');
	const has = await first.page.waitForSelector('.dt-seg', { timeout: 15_000 }).catch(() => null);
	const daily = has && await seg(first.page, DAILY).count(), levels = has && await seg(first.page, LEVELS).count();
	await first.close();
	if (!daily) return;
	tried++;
	for (const [name, to] of [['Libre', FREE], ...(levels ? [['Niveaux', LEVELS]] : [])]) {
		const { page, close } = await open(game, 'daily');
		await seg(page, DAILY).waitFor();
		await page.waitForTimeout(900);
		await page.locator('.tuto-close').click({ timeout: 300 }).catch(() => undefined);
		const click = (re) => seg(page, re).evaluate((b) => b.click());
		await click(DAILY);
		await page.waitForTimeout(250);
		await click(to);
		await page.waitForTimeout(600);
		const before = await state(page);
		await page.waitForTimeout(LATE + 300);
		const after = await state(page);
		if (!to.test(after.tab)) bad(game, `Défi then ${name}: ends on « ${after.tab} »`);
		else if (after.runs.length) bad(game, `Défi then ${name}: the day's challenge started by itself`);
		else if (after.loading) bad(game, `Défi then ${name}: stays on « Préparation »`);
		else if (before.text !== after.text && !before.loading) bad(game, `Défi then ${name}: the board changed by itself (${change(before.text, after.text)})`);
		await close();
	}
	for (const [name, to] of [['Défi', DAILY], ['Libre', FREE]]) {
		if (!levels) break;
		const { page, close } = await open(game, 'levels');
		await seg(page, to).waitFor();
		await page.waitForTimeout(250);
		await seg(page, to).evaluate((b) => b.click());
		await page.waitForTimeout(LATE + 900);
		const s = await state(page);
		if (!to.test(s.tab)) bad(game, `${name} while the levels load: ends on « ${s.tab} »`);
		await close();
	}
}

/* While the day's draw loads, the board left behind must not be played as the daily. */
async function early(game) {
	const { page, close } = await open(game, 'daily', EARLY + 900);
	const has = await page.waitForSelector('.dt-seg', { timeout: 15_000 }).catch(() => null);
	if (!has || !(await seg(page, DAILY).count())) { await close(); return; }
	await page.waitForTimeout(900);
	await page.locator('.tuto-close').click({ timeout: 300 }).catch(() => undefined);
	await seg(page, DAILY).evaluate((b) => b.click());
	const keys = ['Space', 'Enter', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', '1', 'a', 'e'];
	const end = Date.now() + EARLY;
	let n = 0;
	while (Date.now() < end) {
		await page.keyboard.press(keys[n++ % keys.length]);
		await page.evaluate((k) => {
			const root = document.querySelector('.dt-toggle')?.closest('astro-island');
			const all = [...root.querySelectorAll('button:not([disabled]):not(.dt-seg),canvas,[role=button],[role=gridcell],svg')].filter((e) => !e.closest('.dt-toggle') && e.getClientRects().length);
			if (!all.length) return;
			const e = all[(k * 7919) % all.length], r = e.getBoundingClientRect();
			const x = r.left + r.width * ((k * 37) % 90 + 5) / 100, y = r.top + r.height * ((k * 53) % 90 + 5) / 100;
			// What a finger would really reach: a veil over the board stops it.
			const t = document.elementFromPoint(x, Math.min(innerHeight - 1, Math.max(0, y)));
			if (!t || !root.contains(t) || t.closest('.dt-toggle,a,.dt-seg')) return;
			const o = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, button: 0, isPrimary: true };
			t.dispatchEvent(new PointerEvent('pointerdown', o)); t.dispatchEvent(new MouseEvent('mousedown', o));
			t.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: x + 40, clientY: y + 25 }));
			t.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: x + 40, clientY: y + 25 })); t.dispatchEvent(new MouseEvent('mouseup', o)); t.dispatchEvent(new MouseEvent('click', o));
		}, n);
		await page.waitForTimeout(25);
	}
	const s = await state(page);
	const runs = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('ludiven-dailyrun-')));
	// Renversant picks its picture without the network: playing at once is right.
	if (runs.length && game !== 'renversant' && /Défi|Daily/.test(s.tab)) bad(game, `played before the day's board came: ${JSON.stringify(runs).slice(0, 220)}`);
	await close();
}

try {
	const todo = [...games];
	await Promise.all([1, 2].map(async () => { while (todo.length) { const g = todo.shift(); await one(g).then(() => early(g)).catch((e) => bad(g, e.message.split('\n')[0])); } }));
} finally {
	await browser.close();
	server.stop();
}
console.log(`\n${tried} games, ${new Set(fail).size} failing`);
process.exit(fail.length ? 1 : 0);
