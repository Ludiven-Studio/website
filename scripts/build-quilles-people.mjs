// Second half of scripts/build-quilles-people.py: WebP maps and quantised meshes (no decoder needed in the page).
// node scripts/build-quilles-people.mjs <work folder>
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, textureCompress, weld } from '@gltf-transform/functions';
import sharp from 'sharp';

const from = process.argv[2], to = 'public/prototypes/quilles-de-huit/people';
mkdirSync(to, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let all = 0;
for (const f of readdirSync(from).filter((n) => n.endsWith('.glb'))) {
	const doc = await io.read(`${from}/${f}`);
	for (const t of doc.getRoot().listTextures()) t.setURI('');
	await doc.transform(dedup(), weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 78 }), quantize({ quantizePosition: 13, quantizeWeight: 8 }));
	await io.write(`${to}/${f}`, doc);
	const size = statSync(`${to}/${f}`).size;
	all += size;
	console.log(f, Math.round(size / 1024), 'KB');
}
if (process.argv[3]) copyFileSync(process.argv[3], `${to}/LICENSE.md`);
console.log('all', Math.round(all / 1024), 'KB');
