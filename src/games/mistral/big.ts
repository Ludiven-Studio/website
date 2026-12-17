import type { Rule } from './engine';
import type { Level } from './levels';
import PARS from './big-pars.json';

// Bigger pixel pictures for the test mode (?grand), asked by Raphaël on 17-12-2026: « de plus grands modèles de pixel
// art qui tiennent dans un 512x512 ». Each picture is drawn once from shapes and rasterised at 24, 32 and 48 cubes a
// side, so the three sizes show the same picture. Background included: every cell holds a cube, so it stands as drawn.

type Shape = (u: number, v: number) => boolean;

const rect = (x0: number, y0: number, x1: number, y1: number): Shape => (u, v) => u >= x0 && u < x1 && v >= y0 && v < y1;
const disc = (cx: number, cy: number, rx: number, ry = rx): Shape => (u, v) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1;
function tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): Shape {
	const side = (px: number, py: number, qx: number, qy: number, u: number, v: number) => (qx - px) * (v - py) - (qy - py) * (u - px);
	return (u, v) => {
		const a = side(ax, ay, bx, by, u, v), b = side(bx, by, cx, cy, u, v), c = side(cx, cy, ax, ay, u, v);
		return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
	};
}

export interface Picture {
	key: string;
	title: string;
	/** The background's palette letter, then each layer over it in order. */
	base: string;
	layers: [string, Shape][];
}

export const PICTURES: Picture[] = [
	{
		key: 'maison', title: 'La maison', base: 'c',
		layers: [
			['y', disc(0.8, 0.17, 0.1)],
			['k', rect(0.56, 0.22, 0.63, 0.42)],
			['t', tri(0.44, 0.18, 0.12, 0.48, 0.76, 0.48)],
			['w', rect(0.18, 0.48, 0.7, 0.84)],
			['b', rect(0.24, 0.55, 0.34, 0.66)],
			['b', rect(0.54, 0.55, 0.64, 0.66)],
			['m', rect(0.39, 0.62, 0.5, 0.84)],
			['g', rect(0, 0.84, 1, 1)],
		],
	},
	{
		key: 'pomme', title: 'La pomme', base: 'y',
		layers: [
			['a', rect(0, 0.8, 1, 1)],
			['e', disc(0.5, 0.81, 0.3, 0.035)],
			['r', (u, v) => disc(0.4, 0.55, 0.22)(u, v) || disc(0.6, 0.55, 0.22)(u, v)],
			['p', disc(0.36, 0.46, 0.06, 0.08)],
			['m', rect(0.48, 0.17, 0.53, 0.35)],
			['g', disc(0.63, 0.25, 0.1, 0.05)],
		],
	},
	{
		key: 'chat', title: 'Le chat', base: 'l',
		layers: [
			['m', rect(0, 0.87, 1, 1)],
			['o', disc(0.78, 0.83, 0.13, 0.04)],
			['o', disc(0.5, 0.68, 0.22, 0.2)],
			['o', tri(0.36, 0.1, 0.33, 0.32, 0.47, 0.24)],
			['o', tri(0.64, 0.1, 0.67, 0.32, 0.53, 0.24)],
			['o', disc(0.5, 0.37, 0.17)],
			['w', disc(0.5, 0.73, 0.1, 0.13)],
			['w', disc(0.41, 0.88, 0.07, 0.035)],
			['w', disc(0.59, 0.88, 0.07, 0.035)],
			['y', disc(0.43, 0.34, 0.04)],
			['y', disc(0.57, 0.34, 0.04)],
			['k', rect(0.415, 0.31, 0.445, 0.37)],
			['k', rect(0.555, 0.31, 0.585, 0.37)],
			['p', disc(0.5, 0.43, 0.025)],
		],
	},
];

export const SIZES = [24, 32, 48] as const;

/** The picture as level rows, n cubes a side: each cube takes the colour under its centre. */
export function raster(p: Picture, n: number): string[] {
	const rows: string[] = [];
	for (let y = 0; y < n; y++) {
		let row = '';
		for (let x = 0; x < n; x++) {
			const u = (x + 0.5) / n, v = (y + 0.5) / n;
			let ch = p.base;
			for (const [c, inside] of p.layers) if (inside(u, v)) ch = c;
			row += ch;
		}
		rows.push(row);
	}
	return rows;
}

/** What scripts/mistral-grand-pars.ts found for each picture, size and rule. `bound`: a proven floor (classique: the
 *  colours, a move clears at most one); par equals it only when the search proved the minimum. */
export interface Found { par: number; greedy: number; chain: number; sol: string; bound: number }

export const parKey = (p: Picture, n: number, rule: Rule) => `${p.key}-${n}-${rule}`;

/** The test mode's levels under a rule: the three pictures at 24, then 32, then 48 cubes. */
export function bigLevels(rule: Rule): (Level & { bound: number })[] {
	return SIZES.flatMap((n) =>
		PICTURES.map((p) => {
			const f = (PARS as Record<string, Found>)[parKey(p, n, rule)];
			return { title: `${p.title} · ${n}×${n}`, rows: raster(p, n), par: f?.par ?? 0, greedy: f?.greedy ?? 0, chain: f?.chain ?? 0, sol: f?.sol ?? '', bound: f?.bound ?? 0 };
		}),
	);
}
