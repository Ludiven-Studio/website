/* Renversant announcement, step 1: play scripted shots of the real game on a phone viewport and record them
   (1080x1920, dark theme), the way scripts/promo-atelier.mjs does: a CDP screencast at device pixels, then ffmpeg
   makes a constant-rate video. Writes <out>/raw.mp4 (30 fps) and shots.json (name, start, end, marks in seconds of
   raw.mp4) for scripts/promo-renversant-edit.mjs. Nothing reaches production: the scores backend is stubbed.
   Usage: node scripts/promo-renversant.mjs [out dir] */
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { startServer } from './preview-server.mjs';

const OUT = resolve(process.argv[2] ?? 'shots/renversant-promo');
const PORT = 4386;
const W = 432, H = 768, DPR = 2.5;
// Room at the top of the frame for the captions burnt in by the edit step.
const TOP = 170;
const URL = `http://localhost:${PORT}/jeux/renversant/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FRAMES = join(OUT, 'frames');
await rm(FRAMES, { recursive: true, force: true });
await mkdir(FRAMES, { recursive: true });

const OFFLINE = /supabase\.co|stats\.ludiven-studio\.fr/;
/** Stars for levels 1..n, the Expert pack bought: what a player who got that far has. */
const progress = (n) => {
	localStorage.setItem('ludiven-cocottes', JSON.stringify({ balance: 0, owned: ['cocotte', 'expert:renversant'], equipped: null, lastReward: '' }));
	localStorage.setItem('ludiven-progress-renversant', JSON.stringify({ stars: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 3])), best: {} }));
};

const server = await startServer(PORT, { mode: 'dev' });
const errors = [];
const shots = [];
const frames = [];
const writes = [];
try {
	// Without the flag the screencast stays at CSS pixels, whatever the context's deviceScaleFactor.
	const browser = await chromium.launch({ args: [`--force-device-scale-factor=${DPR}`] });
	const context = async (top) => {
		const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, colorScheme: 'dark', reducedMotion: 'no-preference' });
		await ctx.route((u) => OFFLINE.test(u.href), (r) => r.fulfill({ status: 503, body: '' }));
		await ctx.addInitScript((t) => {
			localStorage.setItem('ludiven-tuto-seen', '["renversant"]');
			const css = `astro-dev-toolbar { display: none !important; }
				.backgrounds > :not(.game-page):not(.game-art), .game-page > :not(astro-island):not(.gm-back) { display: none !important; }
				.game-page { padding-top: ${t}px !important; padding-bottom: 40vh !important; }
				.dt-toggle, .rv-msg, .rv-row, .rv-help { display: none !important; }
				.gm-back { padding-top: ${t + 12}px !important; }
				html { scroll-behavior: auto !important; }`;
			document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); });
		}, top);
		return ctx;
	};
	const ctx = await context(TOP);
	const page = await ctx.newPage();
	const cdp = await ctx.newCDPSession(page);
	cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
		const file = join(FRAMES, `${String(frames.length).padStart(5, '0')}.jpg`);
		frames.push({ file, ts: metadata.timestamp });
		writes.push(writeFile(file, Buffer.from(data, 'base64')));
		cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
	});
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => { if (m.type() === 'error' && !/fetching the script|503|Failed to load resource/.test(m.text())) errors.push(m.text()); });
	// Shot marks share the screencast's clock (epoch seconds); made relative to the first frame at the end.
	const now = () => Date.now() / 1000;

	const open = async (p, n, query = '') => {
		if (!p.url().startsWith('http')) await p.goto(URL, { waitUntil: 'domcontentloaded' });
		await p.evaluate(progress, n);
		await p.goto(URL + query, { waitUntil: 'networkidle' });
		await p.waitForSelector('.rv-chip');
		await sleep(700);
	};
	const title = (p = page) => p.locator('.rv-title').innerText();
	const move = async (s, p = page, pace = 1) => {
		await p.locator(`.rv-chip[aria-label^="Couleur ${s.name} ("]`).click();
		await sleep(230 * pace);
		await p.locator('.rv-wind').nth(s.dir).click();
		await sleep(560 * pace);
	};
	/** The solution's moves, read from its walk, then the picture put back (the attempt then counts). */
	const learnSolution = async () => {
		await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Solution').click());
		const steps = [];
		for (;;) {
			// The solution bar sits in the hidden rows: read and clicked through the DOM.
		const m = (await page.locator('.rv-solbar p').textContent()).match(/Coup (\d+)\/(\d+) : (.+) (←|→)/);
			steps.push({ name: m[3], dir: m[4] === '←' ? 0 : 1 });
			if (m[1] === m[2]) break;
			await page.evaluate(() => [...document.querySelectorAll('.rv-solbar button')].find((b) => /Suivant/.test(b.textContent)).click());
		}
		await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Recommencer').click());
		await sleep(500);
		return steps;
	};
	/** `n` greedy moves (the colour and side that blow the most cubes), found on a hidden page of the same board. */
	const plan = async (levels, query, n) => {
		const c = await context(0);
		const p = await c.newPage();
		await open(p, levels, query);
		const moves = [];
		for (let k = 0; k < n; k++) {
			let best = null;
			const names = await p.locator('.rv-chip').evaluateAll((cs) => cs.map((c) => c.getAttribute('aria-label').match(/^Couleur (.+) \(/)[1]));
			for (const name of names) {
				await p.locator(`.rv-chip[aria-label^="Couleur ${name} ("]`).click();
				const [l, r] = (await p.locator('.rv-wind .rv-count').allInnerTexts()).map((t) => (t === '–' ? -1 : Number(t)));
				for (const [dir, v] of [[0, l], [1, r]]) if (v > (best?.v ?? 0)) best = { name, dir, v };
			}
			moves.push(best);
			await move(best, p, 0.2);
		}
		await c.close();
		return moves;
	};
	const shot = async (name, fn) => {
		const start = now();
		const marks = {};
		await fn((k) => (marks[k] = now()));
		shots.push({ name, start, end: now(), marks });
	};

	await page.goto(URL, { waitUntil: 'networkidle' });
	await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * DPR, maxHeight: H * DPR });

	// 1. A picture cleared at the par, then the level card: the rainbow, level 13.
	await open(page, 12);
	console.log('solve:', await title());
	const steps = await learnSolution();
	await shot('solve', async (mark) => {
		await sleep(900);
		for (const [i, s] of steps.entries()) {
			mark(`m${i}`);
			await move(s);
		}
		mark('won');
		await page.waitForSelector('.lo-card', { timeout: 8000 });
		mark('card');
		await sleep(2200);
	});

	// 2. The daily: its title, then a few big gusts.
	const dailyMoves = await plan(12, '?defi', 4);
	await open(page, 12, '?defi');
	console.log('daily:', await title());
	await shot('daily', async () => {
		await sleep(1100);
		for (const s of dailyMoves) await move(s);
		await sleep(500);
	});

	// 3. The level grid, scrolled from the first pictures down to the Expert pack's.
	await open(page, 149);
	await page.evaluate(() => [...document.querySelectorAll('[role="tab"]')].find((t) => /Niveaux/.test(t.textContent)).click());
	await page.waitForSelector('.ls-tile');
	await sleep(900);
	await shot('grid', async (mark) => {
		await sleep(700);
		mark('scroll');
		await page.evaluate(async () => {
			const box = document.querySelector('.gm-body');
			const tile = [...document.querySelectorAll('.ls-tile')][96];
			const target = tile.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 40;
			const t0 = performance.now(), d = 3200;
			await new Promise((done) => {
				const step = (t) => {
					const k = Math.min(1, (t - t0) / d);
					box.scrollTop = target * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
					if (k < 1) requestAnimationFrame(step);
					else done();
				};
				requestAnimationFrame(step);
			});
		});
		mark('expert');
		await sleep(1400);
	});

	// 4. An Expert picture: level 150, a few big gusts.
	const expertMoves = await plan(149, '', 5);
	await open(page, 149);
	console.log('expert:', await title());
	await shot('expert', async () => {
		await sleep(1000);
		for (const s of expertMoves) await move(s);
		await sleep(400);
	});

	await sleep(300);
	await cdp.send('Page.stopScreencast');
	await browser.close();
} finally {
	server.stop();
}
await Promise.all(writes);
// A frame comes only when the page changes: each one lasts until the next.
const t0 = frames[0].ts;
const list = frames.map((f, i) => `file '${f.file.replace(/\\/g, '/')}'\nduration ${((frames[i + 1]?.ts ?? f.ts + 0.1) - f.ts).toFixed(4)}`);
list.push(`file '${frames.at(-1).file.replace(/\\/g, '/')}'`);
await writeFile(join(OUT, 'frames.txt'), list.join('\n'));
const ff = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(OUT, 'frames.txt'),
	'-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', join(OUT, 'raw.mp4')], { stdio: 'inherit' });
if (ff.status !== 0) { console.log('ffmpeg failed'); process.exitCode = 1; }
const rel = (x) => +(x - t0).toFixed(3);
const out = shots.map((s) => ({ name: s.name, start: rel(s.start), end: rel(s.end), marks: Object.fromEntries(Object.entries(s.marks).map(([k, v]) => [k, rel(v)])) }));
await writeFile(join(OUT, 'shots.json'), JSON.stringify(out, null, 1));
for (const s of out) console.log(`${s.name}: ${s.start} → ${s.end}`);
console.log(`${frames.length} frames → raw.mp4 + shots.json in ${OUT}`);
// The frame sequence is only a step: the disk keeps the video.
if (ff.status === 0) await rm(FRAMES, { recursive: true, force: true });
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
