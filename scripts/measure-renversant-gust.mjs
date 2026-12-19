// Measures Renversant's first big gust: level 1, the colour that blows the most cubes, on a phone viewport.
// For each run: the click's own time (the move computed at once), the frame times for 1.6 s after it, and in Chrome the
// functions that took the CPU. Runs on the build unless MODE=dev.
//   node scripts/measure-renversant-gust.mjs [--cpu 4] [--runs 3] [--desktop] [--profile] [--soft]
//   Chromium draws on the real GPU, like a phone; --soft draws in software (headless default, far slower canvases).
//   BROWSER=webkit node scripts/measure-renversant-gust.mjs     (no CPU throttling there: frame times only)
import { chromium, webkit } from 'playwright';
import { startServer } from './preview-server.mjs';

const arg = (k, d) => {
	const i = process.argv.indexOf(k);
	return i > 0 ? process.argv[i + 1] : d;
};
const CPU = Number(arg('--cpu', 4));
const RUNS = Number(arg('--runs', 3));
const DESKTOP = process.argv.includes('--desktop');
const PROFILE = process.argv.includes('--profile');
const WK = process.env.BROWSER === 'webkit';
const PORT = Number(process.env.PORT || 4387);
const server = await startServer(PORT, { mode: process.env.MODE === 'dev' ? 'dev' : 'preview' });
const SOFT = process.argv.includes('--soft');
const browser = await (WK ? webkit : chromium).launch(WK || SOFT ? {} : { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const runs = [];
const selfTime = new Map();
try {
	for (let k = 0; k < RUNS; k++) {
		const ctx = await browser.newContext(DESKTOP ? { viewport: { width: 1280, height: 900 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: !WK, hasTouch: true });
		await ctx.route((u) => /supabase\.co|stats\.ludiven-studio\.fr/.test(u.href), (r) => r.fulfill({ status: 503, body: '' }));
		await ctx.addInitScript(() => {
			localStorage.setItem('ludiven-tuto-seen', '["renversant"]');
			// Each frame's script time: the rAF callbacks' run, the canvas calls included.
			const raf = window.requestAnimationFrame.bind(window);
			window.__cb = [];
			let at = -1;
			window.requestAnimationFrame = (f) =>
				raf((t) => {
					const t0 = performance.now();
					f(t);
					const d = performance.now() - t0;
					if (t !== at) window.__cb.push(d);
					else window.__cb[window.__cb.length - 1] += d;
					at = t;
				});
		});
		const page = await ctx.newPage();
		await page.goto(`http://localhost:${PORT}/jeux/renversant/`, { waitUntil: 'networkidle' });
		await page.waitForSelector('.rv-chip');
		await page.locator('.rv-board').scrollIntoViewIfNeeded();
		// The colour and side that blow the most cubes, found before the throttling.
		const best = await page.evaluate(async () => {
			let b = { i: 0, dir: 0, n: -1 };
			const chips = [...document.querySelectorAll('.rv-chip')];
			for (const [i, c] of chips.entries()) {
				c.click();
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				const n = [...document.querySelectorAll('.rv-wind .rv-count')].map((e) => (e.textContent === '–' ? -1 : Number(e.textContent)));
				n.forEach((v, dir) => v > b.n && (b = { i, dir, n: v }));
			}
			chips[b.i].click();
			return b;
		});
		await page.waitForTimeout(600);
		const cdp = WK ? null : await ctx.newCDPSession(page);
		if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
		if (cdp && PROFILE) {
			await cdp.send('Profiler.enable');
			await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
			await cdp.send('Profiler.start');
		}
		const r = await page.evaluate(async (dir) => {
			const ft = [];
			let last = performance.now();
			let on = true;
			const loop = (t) => {
				ft.push(t - last);
				last = t;
				if (on) requestAnimationFrame(loop);
			};
			requestAnimationFrame(loop);
			await new Promise((res) => setTimeout(res, 400));
			const idle = ft.slice(2);
			ft.length = 0;
			window.__cb.length = 0;
			const t0 = performance.now();
			document.querySelectorAll('.rv-wind')[dir].click();
			const click = performance.now() - t0;
			await new Promise((res) => setTimeout(res, 1600));
			on = false;
			return { click, ft, cb: window.__cb.slice(), s: document.querySelector('.rv-board')?.style.width, idle: idle.sort((a, b) => a - b)[idle.length >> 1] };
		}, best.dir);
		if (cdp && PROFILE) {
			const { profile } = await cdp.send('Profiler.stop');
			const byId = new Map(profile.nodes.map((n) => [n.id, n]));
			const dt = profile.timeDeltas;
			// The busiest 60 ms windows, run 1 only: what the stutter is made of.
			if (k === 0) {
				const win = new Map();
				let t = 0;
				profile.samples.forEach((id, i) => {
					t += profile.timeDeltas[i] / 1000;
					const fr = byId.get(id).callFrame;
					if (fr.functionName === '(idle)') return;
					const w = Math.floor(t / 60);
					if (!win.has(w)) win.set(w, new Map());
					const m = win.get(w);
					const nm = `${fr.functionName || '(anon)'}:${fr.lineNumber + 1}`;
					m.set(nm, (m.get(nm) ?? 0) + (profile.timeDeltas[i + 1] ?? 0) / 1000);
				});
				const busy = [...win].map(([w, m]) => [w, [...m.values()].reduce((a, b) => a + b, 0), m]).sort((a, b) => b[1] - a[1]).slice(0, 4);
				for (const [w, tot, m] of busy.sort((a, b) => a[0] - b[0]))
					console.log(`  window ${w * 60}-${w * 60 + 60} ms: busy ${tot.toFixed(0)} ms: ${[...m].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([n, v]) => `${n} ${v.toFixed(0)}`).join(', ')}`);
			}
			profile.samples.forEach((id, i) => {
				const f = byId.get(id).callFrame;
				const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
				selfTime.set(key, (selfTime.get(key) ?? 0) + (dt[i] ?? 0) / 1000 / RUNS);
			});
		}
		const ft = r.ft.slice(1);
		runs.push({ cbMed: pct(r.cb, 0.5), cbMax: Math.max(...r.cb), board: r.s, idle: r.idle, cubes: best.n, click: r.click, frames: ft.length, max: Math.max(...ft), p95: pct(ft, 0.95), med: pct(ft, 0.5), over33: ft.filter((x) => x > 33.4).length, first3: ft.slice(0, 3) });
		await ctx.close();
	}
} finally {
	await browser.close();
	server.stop();
}
const f = (x) => x.toFixed(1).padStart(6);
console.log(`${WK ? 'webkit' : `chromium${SOFT ? ' software' : ' gpu'} cpu x${CPU}`} ${DESKTOP ? 'desktop 1280' : 'phone 390x844@3'}, level 1, best first gust`);
console.log('run  idle  cubes  click ms  frames  median  p95    max   >33ms  script med  max   board  first 3 frames');
runs.forEach((r, i) => console.log(`${i + 1}  ${f(r.idle)} ${String(r.cubes).padStart(4)}  ${f(r.click)}   ${String(r.frames).padStart(5)}  ${f(r.med)} ${f(r.p95)} ${f(r.max)}  ${String(r.over33).padStart(4)}  ${f(r.cbMed)} ${f(r.cbMax)}  ${r.board}  ${r.first3.map((x) => x.toFixed(0)).join(' ')}`));
if (PROFILE) {
	console.log('\nself time a run (ms), top 18:');
	for (const [k, v] of [...selfTime].sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log(`${f(v)}  ${k}`);
}
