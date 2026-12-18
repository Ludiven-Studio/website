/*
 * Renversant's card art, drawn with the game's own cubes (scripts/renversant-art.ts) rather than a key-art scene.
 *   node scripts/renversant-art.mjs
 * Writes public/assets/jeux/renversant.jpg (card 1200×750), tile/, art/ (blurred backdrop) and og/ (1200×630).
 */
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { tile } from './game-tiles.mjs';

const OUT = resolve('public/assets/jeux');
const ID = 'renversant';
const bundle = resolve(tmpdir(), `renversant-art-${process.pid}.js`);
await build({ entryPoints: ['scripts/renversant-art.ts'], bundle: true, format: 'iife', platform: 'browser', outfile: bundle, logLevel: 'error' });
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	await page.setContent('<html><body style="margin:0"></body></html>');
	await page.addScriptTag({ path: bundle });
	const url = await page.waitForFunction(() => window.__art).then((h) => h.jsonValue());
	const png = Buffer.from(url.split(',')[1], 'base64');
	for (const d of ['tile', 'art', 'og']) await mkdir(resolve(OUT, d), { recursive: true });
	const card = resolve(OUT, `${ID}.jpg`);
	await sharp(png).resize(1200, 750).jpeg({ quality: 86, mozjpeg: true }).toFile(card);
	await tile(card, resolve(OUT, 'tile', `${ID}.jpg`));
	await sharp(card).resize(640).blur(5).jpeg({ quality: 58 }).toFile(resolve(OUT, 'art', `${ID}.jpg`));
	await sharp(png).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 86, mozjpeg: true }).toFile(resolve(OUT, 'og', `${ID}.jpg`));
	console.log(`✓ ${ID}: card, tile, art, og`);
} finally {
	await browser.close();
	await rm(bundle, { force: true });
}
