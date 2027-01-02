// QUILLES DE HUIT — the wood, after photos of real games: straight beech skittles with painted heads, and a walnut ball.
import * as THREE from 'three';
import { BALL_R, PIN_H, PIN_R } from './physics';

/** A painted band: from and to, in metres above the ground, and its colour. */
export type Band = [number, number, number];
const GREEN = 0x3d8a5c, YELLOW = 0xf2c11e, RED = 0xc42a2f, BLUE = 0x2f55a4, WHITE = 0xf6f4ee, WORN = 0xb5aa9c;
const HEAD = PIN_H - 0.055;
/** Each field has its own colours. Ours first. */
export const SETS: Band[][] = [
	[[HEAD, PIN_H, GREEN], [HEAD - 0.045, HEAD, YELLOW]],
	[[HEAD, PIN_H, RED]],
	[[HEAD - 0.045, HEAD - 0.03, BLUE], [HEAD - 0.03, HEAD - 0.015, WHITE], [HEAD - 0.015, HEAD, RED]],
];
/** The bonne wears a red ring at mid-height, as on some real fields: a beginner knows it at once. */
export const BONNE: Band[] = [...SETS[0], [0.3, 0.37, RED]];

/** Straight from the foot to the rounded head the rules ask for; the paint is in the vertex colours. */
export function skittleGeometry(bands: Band[] = []): THREE.LatheGeometry {
	const r = PIN_R, h = PIN_H, round = 0.032;
	const pts: [number, number][] = [[0, 0], [r * 0.94, 0], [r, 0.006], [r, 0.05]];
	for (const y of [...new Set(bands.flatMap(([a, b]) => [a, b]))].filter((y) => y < h - round).sort((a, b) => a - b)) pts.push([r, y - 0.0004], [r, y + 0.0004]);
	for (let i = 0; i <= 7; i++) { const a = (i / 7) * (Math.PI / 2); pts.push([r * Math.cos(a) ** 0.8, h - round + round * Math.sin(a)]); }
	pts[pts.length - 1][0] = 0;
	const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y - h / 2)), 20);
	const at = g.getAttribute('position'), uv = g.getAttribute('uv'), colors: number[] = [], c = new THREE.Color();
	for (let i = 0; i < at.count; i++) {
		const y = at.getY(i) + h / 2;
		uv.setY(i, y / 0.6);
		uv.setX(i, uv.getX(i) * 0.5);
		c.set(0xffffff);
		if (y < 0.03) c.set(WORN);
		for (const [a, b, color] of bands) if (y > a && y <= b + 1e-6) c.set(color);
		colors.push(c.r, c.g, c.b);
	}
	g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
	return g;
}

/** How deep the ball is cut at a point of its top, and how close to an edge: a long slot for the fingers, a hole for the thumb. */
function cut(x: number, z: number): { deep: number; edge: number } {
	const slot = Math.hypot(Math.max(0, Math.abs(x + 0.022) - 0.034), z) - 0.02, thumb = Math.hypot(x - 0.062, z) - 0.014;
	const d = Math.min(slot, thumb), k = THREE.MathUtils.clamp(-d / 0.008, 0, 1);
	return { deep: k * k * (3 - 2 * k) * (slot < thumb ? 0.05 : 0.032), edge: Math.exp(-((d / 0.006) ** 2)) };
}

export function ballGeometry(AROUND = 96, RINGS = 56): THREE.BufferGeometry {
	const pos: number[] = [], color: number[] = [], index: number[] = [];
	for (let i = 0; i <= RINGS; i++) {
		// Tighter near the top, where the slot is.
		const t = Math.PI * (i / RINGS) ** 1.5;
		for (let j = 0; j <= AROUND; j++) {
			const a = (j / AROUND) * Math.PI * 2, n = [Math.sin(t) * Math.cos(a), Math.cos(t), -Math.sin(t) * Math.sin(a)];
			const { deep, edge } = n[1] > 0.4 ? cut(n[0] * BALL_R, n[2] * BALL_R) : { deep: 0, edge: 0 };
			for (const v of n) pos.push(v * (BALL_R - deep));
			const shade = deep > 0.004 ? 1 - Math.min(0.9, deep * 32) : 1 + edge * 0.25;
			color.push(shade, shade, shade);
			if (i < RINGS && j < AROUND) { const p = i * (AROUND + 1) + j, q = p + AROUND + 1; index.push(p, q, p + 1, p + 1, q, q + 1); }
		}
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
	g.setIndex(index);
	g.computeVertexNormals();
	// The grain runs round the x axis; each triangle is unwrapped alone, so none spans the seam.
	const flat = g.toNonIndexed(), at = flat.getAttribute('position'), uv: number[] = [];
	for (let i = 0; i < at.count; i += 3) {
		const turn = [0, 1, 2].map((k) => Math.atan2(at.getY(i + k), at.getZ(i + k)) / (Math.PI * 2));
		for (let k = 0; k < 3; k++) uv.push((turn[k] - turn[0] > 0.5 ? turn[k] - 1 : turn[k] - turn[0] < -0.5 ? turn[k] + 1 : turn[k]) * 2, (at.getX(i + k) / BALL_R) * 0.5);
	}
	flat.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	return flat;
}
