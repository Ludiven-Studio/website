// A picture as a 32×32 image, one pixel per cube, for the level grid.
import { parseRows } from './engine';
import { PALETTE } from './levels';
import type { Picture } from './picture';

const cache = new Map<string, string>();

export function thumbUrl(p: Picture): string {
	const key = p.rows.join('');
	const hit = cache.get(key);
	if (hit) return hit;
	const b = parseRows(p.rows);
	const c = document.createElement('canvas');
	c.width = b.W;
	c.height = b.H;
	const g = c.getContext('2d')!;
	const img = g.createImageData(b.W, b.H);
	for (let i = 0; i < b.cells.length; i++) {
		const k = b.cells[i];
		if (k < 0) continue;
		const n = parseInt(PALETTE[b.chars[k]][0].slice(1), 16);
		img.data.set([n >> 16, (n >> 8) & 255, n & 255, 255], i * 4);
	}
	g.putImageData(img, 0, 0);
	const url = c.toDataURL();
	cache.set(key, url);
	return url;
}
