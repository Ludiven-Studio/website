// The cubes' drawing, shared by the test page (game.ts) and Renversant's board (picture.ts).

const lums = new Map<string, number>();
export function lum(hex: string): number {
	const hit = lums.get(hex);
	if (hit !== undefined) return hit;
	const n = parseInt(hex.slice(1), 16);
	const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
	lums.set(hex, l);
	return l;
}

/** A colour's five fills, lighter to darker, the middle one the colour itself. */
const fills = new Map<string, string[]>();
const shadeIndex = (id: number): number => ((id * 2654435761) >>> 0) % 5;

export function shade(hex: string, k: number): string {
	const n = parseInt(hex.slice(1), 16);
	const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
	return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

/** A cube's fill: a shade lighter or darker by id, so a flat area does not look printed. */
export function cubeFill(hex: string, id: number): string {
	let a = fills.get(hex);
	if (!a) fills.set(hex, (a = [0, 1, 2, 3, 4].map((k) => (k === 2 ? hex : shade(hex, (k - 2) * 0.025)))));
	return a[shadeIndex(id)];
}

/** Every colour's five fills drawn once per cube size into one atlas, then stamped: a board redraws a thousand cubes
 *  a frame, and a stamp from one shared image is one call where drawCube makes about ten. */
let atlas: HTMLCanvasElement | null = null;
/** The atlas as a bitmap once ready, a quarter cheaper to stamp from than a canvas. */
let atlasBitmap: ImageBitmap | null = null;
let atlasRows = new Map<string, number>();
let atlasKey = '';
/** An atlas cell in device pixels: the cube and a pixel of margin all round. */
let cell = 0;

function atlasRow(hex: string, s: number, dpr: number, dark: boolean): number {
	const key = `${s} ${dpr} ${dark}`;
	if (!atlas || key !== atlasKey) {
		atlasKey = key;
		atlasRows = new Map();
		cell = Math.ceil(s * dpr) + 2;
		atlas = document.createElement('canvas');
		atlas.width = cell * 5;
		atlas.height = cell * 8;
		atlasBitmap = null;
	}
	let row = atlasRows.get(hex);
	if (row !== undefined) return row;
	row = atlasRows.size;
	if ((row + 1) * cell > atlas.height) {
		const bigger = document.createElement('canvas');
		bigger.width = atlas.width;
		bigger.height = atlas.height * 2;
		bigger.getContext('2d')!.drawImage(atlas, 0, 0);
		atlas = bigger;
	}
	const g = atlas.getContext('2d')!;
	cubeFill(hex, 0);
	const f = fills.get(hex)!;
	for (let k = 0; k < 5; k++) {
		g.setTransform(dpr, 0, 0, dpr, k * cell + 1, row * cell + 1);
		paintCube(g, s / 2, s / 2, s, hex, f[k], dark, 0, false);
	}
	atlasRows.set(hex, row);
	atlasBitmap = null;
	const src = atlas;
	if (typeof createImageBitmap === 'function')
		createImageBitmap(src).then(
			(b) => {
				if (atlas === src && atlasRows.size === row + 1) atlasBitmap = b;
				else b.close();
			},
			() => {},
		);
	return row;
}

/** drawCube's cube with its cell's top-left corner at (x, y), the same pixels at a fraction of the cost. ctx must
 *  carry only the dpr scale: a turned cube sets its own transform, then puts that one back. A marble is drawn the
 *  long way. */
export function stampCube(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dpr: number, hex: string, dark: boolean, id: number, rot = 0): void {
	if (roundId[id]) {
		drawCube(ctx, x + s / 2, y + s / 2, s, hex, dark, id, rot);
		return;
	}
	const sy = atlasRow(hex, s, dpr, dark) * cell;
	const sx = shadeIndex(id) * cell;
	const img = atlasBitmap ?? atlas!;
	const w = cell / dpr;
	const m = 1 / dpr;
	if (!rot) {
		ctx.drawImage(img, sx, sy, cell, cell, x - m, y - m, w, w);
		return;
	}
	const c = Math.cos(rot) * dpr;
	const n = Math.sin(rot) * dpr;
	ctx.setTransform(c, n, -n, c, (x + s / 2) * dpr, (y + s / 2) * dpr);
	ctx.drawImage(img, sx, sy, cell, cell, -s / 2 - m, -s / 2 - m, w, w);
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Under this cube size (32-cube pictures on a phone) moving cubes are drawn in batches: one path per fill and no
 *  light strips (a pixel wide there), so a thousand of them cost a few dozen fills a frame, not three thousand. */
export const BATCH_BELOW = 14;
/** Filtre with marbles: 1 for the ids drawn round. */
let roundId: Uint8Array = new Uint8Array(0);

/** The ids drawn as marbles (Filtre with marbles); an empty array draws only cubes. */
export function setRound(ids: Uint8Array): void {
	roundId = ids;
}
/** The gap between two cubes: a pixel from 6 px cubes up, so a phone shows cubes and not a flat picture; under
 *  that a pixel is a fifth of the cube and the picture turns into a grid. */
export function gapOf(s: number): number {
	return s < 6 ? 0 : Math.max(1, s * 0.08);
}
const batch = new Map<string, number[]>();
/** The outline of a fill's cubes, as drawCube gives very light ones (and very dark ones in dark mode). */
const batchEdge = new Map<string, string>();

export function batchCube(hex: string, id: number, dark: boolean, x: number, y: number, rot: number): void {
	const fill = cubeFill(hex, id);
	const key = roundId[id] ? `o${fill}` : fill;
	let a = batch.get(key);
	if (!a) {
		batch.set(key, (a = []));
		const l = lum(hex);
		batchEdge.set(key, l > 0.8 ? 'rgba(70,58,44,0.35)' : dark && l < 0.3 ? 'rgba(255,255,255,0.16)' : '');
	}
	a.push(x, y, rot);
}

export function flushCubes(ctx: CanvasRenderingContext2D, s: number): void {
	const h = (s - gapOf(s)) / 2;
	for (const [key, a] of batch) {
		if (!a.length) continue;
		const round = key[0] === 'o';
		const fill = round ? key.slice(1) : key;
		ctx.beginPath();
		for (let i = 0; i < a.length; i += 3) {
			const x = a[i];
			const y = a[i + 1];
			if (round) {
				ctx.moveTo(x + h, y);
				ctx.arc(x, y, h, 0, Math.PI * 2);
				continue;
			}
			if (!a[i + 2]) {
				ctx.rect(x - h, y - h, 2 * h, 2 * h);
				continue;
			}
			const c = Math.cos(a[i + 2]) * h;
			const sn = Math.sin(a[i + 2]) * h;
			ctx.moveTo(x - c + sn, y - sn - c);
			ctx.lineTo(x + c + sn, y + sn - c);
			ctx.lineTo(x + c - sn, y + sn + c);
			ctx.lineTo(x - c - sn, y - sn + c);
			ctx.closePath();
		}
		ctx.fillStyle = fill;
		ctx.fill();
		const edge = batchEdge.get(key);
		if (edge) {
			ctx.strokeStyle = edge;
			ctx.lineWidth = 1;
			ctx.stroke();
		}
		a.length = 0;
	}
}

/** A marble of diameter d: a ball with a highlight up left, lit the same in every turn of the board. */
function drawMarble(ctx: CanvasRenderingContext2D, cx: number, cy: number, d: number, hex: string, dark: boolean, id: number, ring: boolean): void {
	const r = d / 2;
	ctx.beginPath();
	ctx.arc(cx, cy, r, 0, Math.PI * 2);
	ctx.fillStyle = cubeFill(hex, id);
	ctx.fill();
	if (d > 8) {
		ctx.fillStyle = 'rgba(0,0,0,0.14)';
		ctx.beginPath();
		ctx.arc(cx, cy, r, 0.15 * Math.PI, 0.85 * Math.PI);
		ctx.arc(cx, cy - r * 0.25, r * 0.8, 0.85 * Math.PI, 0.15 * Math.PI, true);
		ctx.fill();
		ctx.fillStyle = 'rgba(255,255,255,0.45)';
		ctx.beginPath();
		ctx.ellipse(cx - r * 0.32, cy - r * 0.36, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
		ctx.fill();
	}
	const l = lum(hex);
	if (l > 0.8 || (dark && l < 0.3) || ring) {
		ctx.strokeStyle = ring ? (dark ? 'rgba(255,250,240,0.85)' : 'rgba(38,34,29,0.75)') : l > 0.8 ? 'rgba(70,58,44,0.35)' : 'rgba(255,255,255,0.16)';
		ctx.lineWidth = ring ? 2 : 1;
		ctx.beginPath();
		ctx.arc(cx, cy, ring ? r + 1 : r - 0.5, 0, Math.PI * 2);
		ctx.stroke();
	}
}

/** One cube centred on (cx, cy), side s. */
export function drawCube(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, hex: string, dark: boolean, id: number, rot = 0, ring = false): void {
	if (roundId[id]) drawMarble(ctx, cx, cy, s - gapOf(s), hex, dark, id, ring);
	else paintCube(ctx, cx, cy, s, hex, cubeFill(hex, id), dark, rot, ring);
}

function paintCube(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, hex: string, fill: string, dark: boolean, rot: number, ring: boolean): void {
	const gap = gapOf(s);
	const sz = s - gap;
	const r = Math.min(4, sz * 0.14);
	ctx.save();
	ctx.translate(cx, cy);
	if (rot) ctx.rotate(rot);
	ctx.fillStyle = fill;
	// Under a pixel and a half the rounding does not show: a plain square is far cheaper for a 48-cube picture.
	if (r < 1.5) ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
	else {
		roundRect(ctx, -sz / 2, -sz / 2, sz, sz, r);
		ctx.fill();
	}
	if (sz >= 8) {
		ctx.fillStyle = 'rgba(255,255,255,0.16)';
		ctx.fillRect(-sz / 2 + 2, -sz / 2 + 1.5, sz - 4, Math.max(1.5, sz * 0.1));
		ctx.fillStyle = 'rgba(0,0,0,0.12)';
		ctx.fillRect(-sz / 2 + 1, sz / 2 - sz * 0.16, sz - 2, sz * 0.16 - 0.5);
	}
	const l = lum(hex);
	if (l > 0.8 || (dark && l < 0.3)) {
		ctx.strokeStyle = l > 0.8 ? 'rgba(70,58,44,0.35)' : 'rgba(255,255,255,0.16)';
		ctx.lineWidth = 1;
		roundRect(ctx, -sz / 2 + 0.5, -sz / 2 + 0.5, sz - 1, sz - 1, r);
		ctx.stroke();
	}
	if (ring) {
		ctx.strokeStyle = dark ? 'rgba(255,250,240,0.85)' : 'rgba(38,34,29,0.75)';
		ctx.lineWidth = 2;
		roundRect(ctx, -sz / 2 - 1, -sz / 2 - 1, sz + 2, sz + 2, r + 1);
		ctx.stroke();
	}
	ctx.restore();
}
