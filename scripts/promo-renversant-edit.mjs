/* Renversant announcement, step 2: captions and end card in the site's own font, then the ffmpeg edit over the
   music. Needs <dir>/{raw.mp4, shots.json} (promo-renversant.mjs) and <dir>/renversant-musique.wav
   (scripts/promo-renversant-music.py). Writes <dir>/renversant-annonce-9x16.mp4 (1080x1920) and renversant-annonce-1x1.mp4
   (1080x1080), 30 fps, H.264 + AAC. The cuts land the end card on the music's last bar, the home chord under it.
   Usage: node scripts/promo-renversant-edit.mjs [dir] */
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { startServer } from './preview-server.mjs';

const DIR = resolve(process.argv[2] ?? 'shots/renversant-promo');
const PORT = 4386;
const W = 1080, H = 1920;
const BEAT = 60 / 84;
const BAR = 4 * BEAT;
/** The end card comes on the music's 8th bar; the home chord follows a bar later. */
const END_AT = 7 * BAR;
const TOTAL = 25;
const XFADE = 0.35;
const shots = Object.fromEntries(JSON.parse(await readFile(join(DIR, 'shots.json'), 'utf8')).map((s) => [s.name, s]));
const S = shots.solve.marks;

/** Cuts in order: a span of raw.mp4 (seconds) and how long it lasts in the edit; it is sped up to fit. */
const CUTS = [
	{ from: S.m0 - 0.75, to: S.m0 - 0.04, dur: BEAT },
	{ from: S.m0, to: S.won + 0.3, dur: 7.99 },
	{ from: S.card - 0.05, to: S.card + 1.6, dur: 1.65 },
	{ from: shots.daily.start + 0.6, to: shots.daily.end, dur: 3.29 },
	{ from: shots.grid.marks.scroll - 0.3, to: shots.grid.marks.expert + 0.8, dur: 3.43 },
	{ from: shots.expert.start + 0.7, to: shots.expert.end },
];
CUTS.at(-1).dur = END_AT + XFADE - CUTS.slice(0, -1).reduce((a, c) => a + c.dur, 0);
// From the game's own copy (its pitch on the site, the daily's title).
const CAPTIONS = [
	{ text: 'Nouveau mini-jeu gratuit', at: 0, to: 2.4 },
	{ text: 'Choisis une couleur\net souffle-la\nà gauche ou à droite', at: 2.4, to: 5.9 },
	{ text: 'Défais l’image en\nle moins de coups possible', at: 5.9, to: 10.3 },
	{ text: 'Un défi du jour', at: 10.4, to: 13.6 },
	{ text: '100 images, 100 de plus\navec le pack Expert', at: 13.7, to: END_AT },
];

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
const b64 = async (p, type) => `data:${type};base64,${(await readFile(p)).toString('base64')}`;
await mkdir(join(DIR, 'cards'), { recursive: true });
const server = await startServer(PORT, { mode: 'dev' });
try {
	const browser = await chromium.launch();
	const page = await browser.newPage({ viewport: { width: W, height: H } });
	// The game page, for its loaded web font (Rubik).
	await page.goto(`http://localhost:${PORT}/jeux/renversant/`, { waitUntil: 'networkidle' });
	const show = async (html) => {
		await page.evaluate((h) => {
			document.querySelector('#promo')?.remove();
			const d = document.createElement('div');
			d.id = 'promo';
			d.innerHTML = h;
			document.body.append(d);
			// Only the fonts are wanted from the page: hide it, or transparent shots pick it up.
			for (const c of document.body.children) if (c !== d) c.style.visibility = 'hidden';
			document.documentElement.style.background = document.body.style.background = 'transparent';
		}, html);
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(150);
	};
	const base = `<style>#promo { all: initial; position: fixed; inset: 0; z-index: 99999; font-family: Rubik, sans-serif; }
		#promo * { box-sizing: border-box; }
		.cap { position: absolute; left: 0; top: 0; width: ${W}px; display: flex; justify-content: center; padding: 26px 50px; }
		.cap span { display: inline-block; text-align: center; font-weight: 800; font-size: 62px; line-height: 1.14; letter-spacing: -0.5px;
			color: #fff; padding: 22px 40px 26px; border-radius: 32px; background: rgba(28, 62, 104, 0.94);
			border: 4px solid #f4c84a; box-shadow: 0 8px 0 #c99a1c, 0 18px 40px rgba(10, 20, 40, 0.5); }
	</style>`;
	for (const [i, c] of CAPTIONS.entries()) {
		await show(`${base}<div class="cap"><span>${esc(c.text)}</span></div>`);
		await page.locator('#promo .cap').screenshot({ path: join(DIR, 'cards', `cap${i}.png`), omitBackground: true });
	}

	const art = await b64('public/assets/jeux/renversant.jpg', 'image/jpeg');
	const logo = await b64('src/assets/LudivenStudioLogo.png', 'image/png');
	/** The end card; `y` gives each block's top in px, so the square keeps the same card, tighter. */
	const card = (w, h, artW, y) => `${base}<style>
		.end { position: absolute; inset: 0; width: ${w}px; height: ${h}px; overflow: hidden;
			background: linear-gradient(180deg, #cfe3f2 0%, #e6eef2 55%, #f3e9d6 100%); color: #1c3e68; }
		.end > * { position: absolute; left: 0; right: 0; margin: 0; text-align: center; }
		.end h1 { top: ${y.title}px; font-weight: 800; font-size: ${y.titleSize}px; line-height: 1; letter-spacing: -3px; }
		.end .art { left: 50%; right: auto; top: ${y.art}px; width: ${artW}px; transform: translateX(-50%); border-radius: 28px;
			box-shadow: 0 24px 60px rgba(28, 62, 104, 0.35); display: block; }
		.end .tag { top: ${y.tag}px; left: 60px; right: 60px; font-size: ${y.tagSize}px; font-weight: 600; line-height: 1.25; }
		.end .cta { top: ${y.cta}px; left: 50%; right: auto; transform: translateX(-50%); white-space: nowrap; font-size: ${y.ctaSize}px;
			font-weight: 800; background: linear-gradient(180deg, #ffd96a, #f4c84a); padding: 0.4em 1.1em;
			border-radius: 999px; box-shadow: 0 10px 0 #c99a1c, 0 18px 40px rgba(201, 154, 28, 0.4); }
		.end .url { top: ${y.url}px; font-size: ${y.urlSize}px; font-weight: 700; }
		.end .logo { top: auto; bottom: ${y.logoBottom}px; display: flex; justify-content: center; align-items: center; gap: 18px;
			font-size: 34px; font-weight: 700; white-space: nowrap; }
		.end .logo img { height: 68px; }
	</style>
	<div class="end">
		<h1>Renversant</h1>
		<img class="art" src="${art}">
		<div class="tag">Choisis une couleur, souffle-la,<br>défais l’image</div>
		<div class="cta">Joue gratuitement</div>
		<div class="url">ludiven-studio.fr/jeux/renversant</div>
		<div class="logo"><img src="${logo}">Ludiven Studio</div>
	</div>`;
	// The art is 1200x750: 0.625 of its width high.
	await show(card(W, H, 960, { title: 250, titleSize: 136, art: 440, tag: 1100, tagSize: 50, cta: 1290, ctaSize: 60, url: 1470, urlSize: 46, logoBottom: 70 }));
	await page.locator('#promo .end').screenshot({ path: join(DIR, 'cards', 'end.png') });
	await page.setViewportSize({ width: 1080, height: 1080 });
	await show(card(1080, 1080, 500, { title: 44, titleSize: 100, art: 170, tag: 510, tagSize: 40, cta: 625, ctaSize: 50, url: 765, urlSize: 40, logoBottom: 44 }));
	await page.locator('#promo .end').screenshot({ path: join(DIR, 'cards', 'end-1x1.png') });
	await browser.close();
} finally {
	server.stop();
}

/** The edit at a given frame size: `frame` makes a 1080x1920 game frame fit it. */
const edit = (out, w, h, frame, capY, endCard) => {
	const inputs = ['-i', join(DIR, 'raw.mp4')];
	const f = [];
	CUTS.forEach((c, k) => {
		const speed = (c.to - c.from) / c.dur;
		f.push(`[0:v]trim=start=${c.from.toFixed(3)}:end=${c.to.toFixed(3)},setpts=(PTS-STARTPTS)/${speed.toFixed(4)},fps=30[v${k}]`);
	});
	f.push(`${CUTS.map((_, k) => `[v${k}]`).join('')}concat=n=${CUTS.length}:v=1:a=0,${frame}[cut]`);
	let last = 'cut';
	CAPTIONS.forEach((c, k) => {
		const d = c.to - c.at;
		inputs.push('-loop', '1', '-t', d.toFixed(3), '-i', join(DIR, 'cards', `cap${k}.png`));
		f.push(`[${1 + k}:v]format=rgba,${w < W ? `scale=iw*${(w / W).toFixed(3)}:-1,` : ''}fade=in:st=0:d=0.2:alpha=1,fade=out:st=${(d - 0.2).toFixed(3)}:d=0.2:alpha=1,setpts=PTS-STARTPTS+${c.at.toFixed(3)}/TB[c${k}]`);
		f.push(`[${last}][c${k}]overlay=x=(W-w)/2:y=${capY}:eof_action=pass[o${k}]`);
		last = `o${k}`;
	});
	const endIdx = 1 + CAPTIONS.length;
	const endDur = TOTAL - END_AT + XFADE;
	inputs.push('-loop', '1', '-t', endDur.toFixed(3), '-i', endCard);
	// A slow push-in on the end card.
	f.push(`[${endIdx}:v]scale=${w * 2}:${h * 2},zoompan=z='1+0.03*on/(${Math.round(endDur * 30)})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${w}x${h}:fps=30,format=yuv420p,settb=1/30[end]`);
	f.push(`[${last}]fps=30,format=yuv420p,settb=1/30[main]`);
	f.push(`[main][end]xfade=transition=fade:duration=${XFADE}:offset=${END_AT.toFixed(3)}[vout]`);
	inputs.push('-i', join(DIR, 'renversant-musique.wav'));
	f.push(`[${endIdx + 1}:a]atrim=0:${TOTAL},afade=in:d=0.05,afade=out:st=${(TOTAL - 1.6).toFixed(3)}:d=1.6,volume=-1dB[aout]`);
	const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', f.join(';'), '-map', '[vout]', '-map', '[aout]',
		'-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '192k',
		'-movflags', '+faststart', '-t', String(TOTAL), join(DIR, out)], { stdio: 'inherit' });
	if (r.status !== 0) throw new Error(`ffmpeg failed for ${out}`);
	console.log(`${join(DIR, out)}: ${TOTAL} s`);
};
edit('renversant-annonce-9x16.mp4', W, H, 'null', 64, join(DIR, 'cards', 'end.png'));
// Square: the board region of the phone frame, over a blurred copy of the same frame; captions above it.
edit('renversant-annonce-1x1.mp4', 1080, 1080,
	'split=2[bgs][fgs];[bgs]crop=1080:1080:0:420,scale=270:270,boxblur=12,scale=1080:1080,eq=brightness=-0.08[bgb];[fgs]crop=1080:1200:0:370,scale=-1:900[fgb];[bgb][fgb]overlay=x=(W-w)/2:y=170',
	14, join(DIR, 'cards', 'end-1x1.png'));
CUTS.forEach((c, k) => console.log(`cut ${k}: raw ${c.from.toFixed(2)}-${c.to.toFixed(2)} → ${c.dur.toFixed(2)} s (×${((c.to - c.from) / c.dur).toFixed(2)})`));
