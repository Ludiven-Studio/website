// Renversant's card scene, drawn in a browser with the game's own cubes: a picture, one colour blown off it, two
// more pictures. Bundled and run by scripts/renversant-art.mjs.
import { drawCube } from '../src/games/mistral/draw';
import { parseRows } from '../src/games/mistral/engine';
import { PALETTE } from '../src/games/mistral/levels';
import { PICTURES } from '../src/games/mistral/renversant';
import type { Picture } from '../src/games/mistral/picture';

const W = 1200;
const H = 750;
const K = 2;
const cv = document.createElement('canvas');
cv.width = W * K;
cv.height = H * K;
document.body.append(cv);
const ctx = cv.getContext('2d')!;
ctx.scale(K, K);

let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const pick = (title: string, k: number): Picture => PICTURES.find((p) => p.title === title) ?? PICTURES[k];

const sky = ctx.createLinearGradient(0, 0, 0, H);
sky.addColorStop(0, '#cfe4f6');
sky.addColorStop(1, '#f7efe1');
ctx.fillStyle = sky;
ctx.fillRect(0, 0, W, H);

// Gusts: soft curls across the scene.
ctx.lineCap = 'round';
for (let k = 0; k < 9; k++) {
	const y = 60 + k * 80 + rand() * 30;
	const x = 40 + rand() * 300;
	const len = 380 + rand() * 520;
	ctx.strokeStyle = `rgba(255,255,255,${0.35 + rand() * 0.3})`;
	ctx.lineWidth = 3 + rand() * 4;
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.bezierCurveTo(x + len * 0.35, y - 18, x + len * 0.65, y + 18, x + len, y);
	ctx.arc(x + len, y - 16, 16, Math.PI / 2, -Math.PI / 2, true);
	ctx.stroke();
}

function panel(x: number, y: number, w: number, h: number, rot: number, draw: () => void) {
	ctx.save();
	ctx.translate(x + w / 2, y + h / 2);
	ctx.rotate(rot);
	ctx.translate(-(x + w / 2), -(y + h / 2));
	ctx.shadowColor = 'rgba(40,30,20,0.28)';
	ctx.shadowBlur = 28;
	ctx.shadowOffsetY = 10;
	ctx.fillStyle = '#fffdf8';
	ctx.beginPath();
	ctx.roundRect(x - 12, y - 12, w + 24, h + 24, 18);
	ctx.fill();
	ctx.restore();
	ctx.save();
	ctx.translate(x + w / 2, y + h / 2);
	ctx.rotate(rot);
	ctx.translate(-(x + w / 2), -(y + h / 2));
	draw();
	ctx.restore();
}

/** Draws a picture's cubes; the cubes of `gone` are left out (they are drawn flying instead). */
function cubes(p: Picture, x: number, y: number, s: number, gone?: Set<number>) {
	const b = parseRows(p.rows);
	// The board under the cubes, as in the game: a cube gone leaves this, not the white frame.
	ctx.fillStyle = '#e4e8ee';
	ctx.fillRect(x, y, b.W * s, b.H * s);
	for (let i = 0; i < b.cells.length; i++) {
		const c = b.cells[i];
		if (c < 0 || gone?.has(i)) continue;
		drawCube(ctx, x + ((i % b.W) + 0.5) * s, y + (((i / b.W) | 0) + 0.5) * s, s, PALETTE[b.chars[c]][0], false, i, 0, false);
	}
}

// Two small pictures on the right.
const small = [pick('Le voilier', 3), pick('Le tournesol', 7)];
panel(905, 52, 224, 224, -0.07, () => cubes(small[0], 905, 52, 7));
panel(955, 470, 192, 192, 0.06, () => cubes(small[1], 955, 470, 6));

// The main picture: its most common colour in the right half, past the sky, is blown off to the right.
const main = pick('La montgolfière', 0);
const b = parseRows(main.rows);
const S = 16;
const X = 96;
const Y = (H - b.H * S) / 2;
const bg = b.cells[0];
const tally = new Map<number, number>();
for (let i = 0; i < b.cells.length; i++) {
	const c = b.cells[i];
	if (c >= 0 && c !== bg && i % b.W >= b.W / 2) tally.set(c, (tally.get(c) ?? 0) + 1);
}
const blown = [...tally.entries()].sort((a, z) => z[1] - a[1])[0]?.[0] ?? -1;
const gone = new Set<number>();
for (let i = 0; i < b.cells.length; i++) if (b.cells[i] === blown && i % b.W >= 19) gone.add(i);
panel(X, Y, b.W * S, b.H * S, 0, () => cubes(main, X, Y, S, gone));
const hex = blown >= 0 ? PALETTE[b.chars[blown]][0] : '#c0392b';
for (const i of gone) {
	const col = i % b.W;
	const row = (i / b.W) | 0;
	const t = rand();
	const x0 = X + (col + 0.5) * S;
	const y0 = Y + (row + 0.5) * S;
	const dx = (b.W - col) * S + 20 + t * 300;
	const x = x0 + dx;
	// The stream bends down a little and stays between the two small pictures.
	const y = Math.min(470, Math.max(300, y0 + (dx / 420) ** 2 * 70 + (rand() - 0.5) * 30));
	const rot = (rand() - 0.3) * 2.2 * t;
	ctx.save();
	ctx.globalAlpha = 0.18;
	ctx.strokeStyle = hex;
	ctx.lineWidth = S * 0.7;
	ctx.beginPath();
	ctx.moveTo(x - 22 - t * 40, y - 2);
	ctx.lineTo(x - S * 0.6, y);
	ctx.stroke();
	ctx.restore();
	drawCube(ctx, x, y, S, hex, false, i, rot, false);
}

(window as unknown as { __art: string }).__art = cv.toDataURL('image/png');
