import type { Rule } from './engine';
import type { Level } from './levels';
import PARS from './big-pars.json';
import CODEX from './images-codex.json';

// Pixel pictures of 32×32 cubes for the test mode (?grand). Raphaël, 17-12-2026, after trying 24, 32 and 48: « 32x32
// est déjà pas mal ». Each picture is drawn from shapes. A full picture (every cell a cube) is for classique; one with
// an empty sky is for roulé and rassemblé, which a full board collapses in one move.

type Shape = (u: number, v: number) => boolean;
/** A layer's colour: one palette letter, or one per cell (x, y in cubes; u, v in 0..1). */
type Paint = string | ((x: number, y: number, u: number, v: number) => string);

const rect = (x0: number, y0: number, x1: number, y1: number): Shape => (u, v) => u >= x0 && u < x1 && v >= y0 && v < y1;
const disc = (cx: number, cy: number, rx: number, ry = rx): Shape => (u, v) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1;
function tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): Shape {
	const side = (px: number, py: number, qx: number, qy: number, u: number, v: number) => (qx - px) * (v - py) - (qy - py) * (u - px);
	return (u, v) => {
		const a = side(ax, ay, bx, by, u, v), b = side(bx, by, cx, cy, u, v), c = side(cx, cy, ax, ay, u, v);
		return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
	};
}
function poly(...pts: number[]): Shape {
	return (u, v) => {
		let inside = false;
		for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
			const [xi, yi, xj, yj] = [pts[i], pts[i + 1], pts[j], pts[j + 1]];
			if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside;
		}
		return inside;
	};
}
const ring = (cx: number, cy: number, r0: number, r1: number): Shape => (u, v) => Math.hypot(u - cx, v - cy) >= r0 && Math.hypot(u - cx, v - cy) <= r1;
const any = (...ss: Shape[]): Shape => (u, v) => ss.some((f) => f(u, v));
const both = (a: Shape, b: Shape): Shape => (u, v) => a(u, v) && b(u, v);
/** A wavy line of half-width w around u = x0 + amp·sin(k·v), between v0 and v1. */
const wave = (x0: number, amp: number, k: number, w: number, v0: number, v1: number): Shape => (u, v) => v >= v0 && v < v1 && Math.abs(u - x0 - amp * Math.sin(k * v)) < w;
/** Petals: the radius swings by amp, k times around. */
const flower = (cx: number, cy: number, r: number, amp: number, k: number): Shape => (u, v) => Math.hypot(u - cx, v - cy) < r + amp * Math.cos(k * Math.atan2(v - cy, u - cx));

const dither = (a: string, b: string): Paint => (x, y) => ((x + y) % 2 ? b : a);
const bandsV = (cs: string[], w: number): Paint => (x) => cs[Math.floor(x / w) % cs.length];
const hash = (x: number, y: number) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 97;
/** About one cell in `every` takes b. */
const spots = (a: string, b: string, every: number): Paint => (x, y) => (hash(x, y) % every === 0 ? b : a);

const paintAt = (p: Paint, x: number, y: number, u: number, v: number) => (typeof p === 'string' ? p : p(x, y, u, v));

export interface Picture {
	key: string;
	title: string;
	/** The rules it is built for: full pictures for classique, pictures with an empty sky for roulé and rassemblé. */
	rules: Rule[];
	/** The background ('.' = empty), then each layer over it in order. */
	base: Paint;
	layers: [Paint, Shape][];
	/** With an empty sky: what fills an empty cell under a cube, so the picture stands. */
	under?: Paint;
}

const FULL: Rule[] = ['classique'];

export const PICTURES: Picture[] = [
	{
		key: 'maison', title: 'La maison', rules: FULL, base: 'c',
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
		key: 'pomme', title: 'La pomme', rules: FULL, base: 'y',
		layers: [
			['a', rect(0, 0.8, 1, 1)],
			['e', disc(0.5, 0.81, 0.3, 0.035)],
			['r', any(disc(0.4, 0.55, 0.22), disc(0.6, 0.55, 0.22))],
			['p', disc(0.36, 0.46, 0.06, 0.08)],
			['m', rect(0.48, 0.17, 0.53, 0.35)],
			['g', disc(0.63, 0.25, 0.1, 0.05)],
		],
	},
	{
		key: 'chat', title: 'Le chat', rules: FULL, base: 'l',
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
	{
		key: 'tasse', title: 'Le café', rules: FULL, base: 'p',
		layers: [
			['w', wave(0.42, 0.03, 18, 0.018, 0.12, 0.34)],
			['w', wave(0.56, 0.03, 18, 0.018, 0.16, 0.34)],
			['r', rect(0, 0.72, 1, 1)],
			[(x, y) => (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? 'w' : 'r', rect(0, 0.72, 1, 1)],
			['e', disc(0.48, 0.74, 0.32, 0.05)],
			['w', ring(0.72, 0.53, 0.05, 0.09)],
			['w', poly(0.26, 0.38, 0.7, 0.38, 0.63, 0.72, 0.33, 0.72)],
			['m', disc(0.48, 0.4, 0.2, 0.04)],
		],
	},
	{
		key: 'voilier', title: 'Le voilier', rules: FULL, base: 'c',
		layers: [
			['y', disc(0.17, 0.15, 0.08)],
			['w', any(disc(0.7, 0.15, 0.11, 0.05), disc(0.8, 0.12, 0.07, 0.05))],
			[(x, y) => (y % 3 === 0 && (x + y) % 8 < 3 ? 'w' : 'b'), rect(0, 0.74, 1, 1)],
			['m', rect(0.49, 0.18, 0.53, 0.66)],
			['w', tri(0.47, 0.22, 0.47, 0.62, 0.18, 0.62)],
			['r', tri(0.55, 0.28, 0.55, 0.62, 0.76, 0.62)],
			['r', tri(0.53, 0.18, 0.53, 0.25, 0.62, 0.215)],
			['t', poly(0.18, 0.64, 0.84, 0.64, 0.72, 0.78, 0.3, 0.78)],
			['k', rect(0.24, 0.66, 0.78, 0.69)],
		],
	},
	{
		key: 'poisson', title: 'Le poisson', rules: FULL, base: 'b',
		layers: [
			[spots('a', 'm', 7), rect(0, 0.87, 1, 1)],
			['g', any(wave(0.12, 0.025, 22, 0.028, 0.42, 0.87), wave(0.88, 0.025, 22, 0.028, 0.5, 0.87))],
			['c', any(disc(0.8, 0.24, 0.025), disc(0.84, 0.14, 0.02), disc(0.77, 0.06, 0.017))],
			['o', any(disc(0.52, 0.5, 0.27, 0.17), tri(0.28, 0.5, 0.1, 0.32, 0.1, 0.68))],
			['w', both(disc(0.52, 0.5, 0.27, 0.17), (u) => Math.abs(u - 0.42) < 0.03 || Math.abs(u - 0.62) < 0.03)],
			['k', both(disc(0.52, 0.5, 0.27, 0.17), (u) => Math.abs(u - 0.47) < 0.012 || Math.abs(u - 0.67) < 0.012)],
			['w', disc(0.71, 0.45, 0.045)],
			['k', disc(0.72, 0.45, 0.022)],
		],
	},
	{
		key: 'boule', title: 'La boule et le cochonnet', rules: FULL, base: 'c',
		layers: [
			['d', any(rect(0, 0.36, 1, 0.48), disc(0.15, 0.3, 0.05, 0.12), disc(0.38, 0.27, 0.05, 0.14), disc(0.66, 0.3, 0.05, 0.12), disc(0.9, 0.26, 0.05, 0.14))],
			[spots('a', 'e', 6), rect(0, 0.48, 1, 1)],
			[spots('a', 'm', 9), rect(0, 0.48, 1, 1)],
			['m', disc(0.46, 0.88, 0.2, 0.04)],
			['e', disc(0.43, 0.7, 0.18)],
			['k', both(disc(0.43, 0.7, 0.18), (u, v) => Math.abs(v - 0.66 - 0.25 * (u - 0.43) ** 2) < 0.014)],
			['w', disc(0.37, 0.62, 0.035)],
			['o', disc(0.79, 0.85, 0.045)],
		],
	},
	{
		key: 'tournesol', title: 'Le tournesol', rules: FULL, base: 'c',
		layers: [
			['s', rect(0, 0.88, 1, 1)],
			['g', any(rect(0.48, 0.48, 0.53, 0.88), disc(0.39, 0.68, 0.09, 0.035), disc(0.62, 0.77, 0.09, 0.035))],
			['o', flower(0.5, 0.3, 0.2, 0.05, 12)],
			['y', flower(0.5, 0.3, 0.17, 0.05, 12)],
			[dither('m', 'k'), disc(0.5, 0.3, 0.09)],
		],
	},
	{
		key: 'lavande', title: 'Le champ de lavande', rules: FULL, base: 'c',
		layers: [
			['y', disc(0.83, 0.13, 0.07)],
			['s', (u, v) => v > 0.4 + 0.04 * Math.sin(u * 7)],
			['w', rect(0.14, 0.33, 0.32, 0.45)],
			['t', tri(0.12, 0.33, 0.34, 0.33, 0.23, 0.25)],
			['d', any(disc(0.74, 0.34, 0.025, 0.1), disc(0.8, 0.36, 0.022, 0.08))],
			[(_x, _y, u, v) => (Math.floor(Math.atan2(v - 0.38, u - 0.5) * 11) % 2 ? 'g' : 'l'), (_u, v) => v >= 0.5],
		],
	},
	{
		key: 'montgolfiere', title: 'La montgolfière', rules: FULL, base: 'c',
		layers: [
			['w', any(disc(0.15, 0.2, 0.1, 0.045), disc(0.85, 0.62, 0.11, 0.045), disc(0.2, 0.75, 0.08, 0.035))],
			['g', rect(0, 0.93, 1, 1)],
			['k', any(wave(0.41, 0, 0, 0.012, 0.66, 0.78), wave(0.59, 0, 0, 0.012, 0.66, 0.78))],
			[(_x, _y, u, v) => ['r', 'y', 'b', 'y'][(Math.floor(Math.atan2(u - 0.5, 1.4 - v) * 16) + 100) % 4], any(disc(0.5, 0.36, 0.25, 0.27), tri(0.28, 0.5, 0.72, 0.5, 0.5, 0.7))],
			['m', rect(0.42, 0.78, 0.58, 0.87)],
		],
	},
	{
		key: 'escargot', title: "L'escargot", rules: FULL, base: 's',
		layers: [
			['g', disc(0.5, 0.97, 0.6, 0.1)],
			['e', any(rect(0.14, 0.76, 0.84, 0.86), disc(0.8, 0.73, 0.07, 0.1))],
			['k', any(wave(0.76, 0, 0, 0.012, 0.5, 0.66), wave(0.86, 0, 0, 0.012, 0.52, 0.66), disc(0.76, 0.5, 0.025), disc(0.86, 0.52, 0.025))],
			[(_x, _y, u, v) => {
				const r = Math.hypot(u - 0.44, v - 0.55) / 0.25;
				const t = (Math.atan2(v - 0.55, u - 0.44) + Math.PI) / (2 * Math.PI);
				return Math.floor(r * 3.5 + t) % 2 ? 'm' : 'a';
			}, disc(0.44, 0.55, 0.25)],
		],
	},
	{
		key: 'pasteque', title: 'La pastèque', rules: FULL, base: 'y',
		layers: [
			['m', rect(0, 0.86, 1, 1)],
			['g', both(disc(0.5, 0.36, 0.44), (_u, v) => v > 0.36)],
			['w', both(disc(0.5, 0.36, 0.4), (_u, v) => v > 0.36)],
			[spots('r', 'k', 11), both(disc(0.5, 0.36, 0.36), (_u, v) => v > 0.36)],
		],
	},
];

/** Two tones of one part: a checkerboard for rassemblé (no clump of 3 to burst at once), stripes three cubes wide for
 *  roulé. Measured: plain parts clear in 1 to 3 moves under either rule; under roulé the par is the number of stripes
 *  (32 / 3 → 11), and the picture decides how far the greedy player strays. */
type Tone = (a: string, b: string) => Paint;

function openPicture(key: string, title: string, rules: Rule[], under: [string, string], layers: (t: Tone) => [Paint, Shape][]): Picture[] {
	const stripes: Tone = (a, b) => bandsV([a, b], 3);
	return rules.map((rule) => {
		const t = rule === 'rassemble' ? dither : stripes;
		return { key, title, rules: [rule], base: '.', under: t(...under), layers: layers(t) };
	});
}

PICTURES.push(
	...openPicture('phare', 'Le phare', ['roule', 'rassemble'], ['e', 'k'], (t) => [
		[t('b', 'c'), rect(0, 0.9, 1, 1)],
		[t('e', 'k'), tri(0.08, 1.02, 0.92, 1.02, 0.5, 0.64)],
		[t('r', 'w'), poly(0.42, 0.2, 0.58, 0.2, 0.63, 0.76, 0.37, 0.76)],
		[t('y', 'o'), rect(0.43, 0.12, 0.57, 0.2)],
		[t('k', 'e'), tri(0.44, 0.12, 0.56, 0.12, 0.5, 0.06)],
	]),
	...openPicture('gateau', 'Le gâteau', ['roule', 'rassemble'], ['p', 'w'], (t) => [
		[t('e', 'w'), rect(0.03, 0.92, 0.97, 1.01)],
		[t('p', 'w'), rect(0.12, 0.68, 0.88, 0.92)],
		[t('m', 'a'), rect(0.22, 0.48, 0.78, 0.68)],
		[t('w', 'y'), rect(0.32, 0.32, 0.68, 0.48)],
		[t('b', 'w'), rect(0.48, 0.18, 0.53, 0.32)],
		[t('o', 'y'), rect(0.48, 0.13, 0.53, 0.18)],
	]),
	...openPicture('chateau', 'Le château', ['roule', 'rassemble'], ['e', 'w'], (t) => [
		[t('g', 's'), rect(0, 0.88, 1, 1.01)],
		[t('e', 'w'), rect(0.16, 0.48, 0.84, 0.88)],
		[(x, y, u, v) => (x % 4 < 2 ? paintAt(t('e', 'w'), x, y, u, v) : '.'), rect(0.16, 0.44, 0.84, 0.48)],
		[t('e', 'k'), any(rect(0.08, 0.28, 0.3, 0.88), rect(0.7, 0.28, 0.92, 0.88))],
		[(x, y, u, v) => (x % 3 < 2 ? paintAt(t('e', 'k'), x, y, u, v) : '.'), any(rect(0.08, 0.22, 0.3, 0.28), rect(0.7, 0.22, 0.92, 0.28))],
		[t('m', 'k'), rect(0.42, 0.66, 0.58, 0.88)],
		[t('b', 'c'), any(rect(0.16, 0.4, 0.22, 0.5), rect(0.78, 0.4, 0.84, 0.5))],
	]),
	...openPicture('montagne', 'La montagne', ['rassemble'], ['g', 'd'], (t) => [
		[t('e', 'k'), tri(-0.15, 1.02, 0.5, 0.22, 1.15, 1.02)],
		[t('w', 'c'), both(tri(-0.15, 1.02, 0.5, 0.22, 1.15, 1.02), (_u, v) => v < 0.42)],
		[t('s', 'g'), tri(0.35, 1.02, 0.85, 0.5, 1.35, 1.02)],
		[t('g', 'd'), rect(0, 0.9, 1, 1.01)],
	]),
);

export const SIZE = 32;

/** The picture as level rows, n cubes a side: each cube takes the colour under its centre. */
export function raster(p: Picture, n = SIZE): string[] {
	const rows: string[][] = [];
	for (let y = 0; y < n; y++) {
		const row: string[] = [];
		for (let x = 0; x < n; x++) {
			const u = (x + 0.5) / n, v = (y + 0.5) / n;
			let ch = paintAt(p.base, x, y, u, v);
			for (const [c, inside] of p.layers) if (inside(u, v)) ch = paintAt(c, x, y, u, v);
			row.push(ch);
		}
		rows.push(row);
	}
	if (p.under)
		for (let x = 0; x < n; x++) {
			let top = false;
			for (let y = 0; y < n; y++) {
				if (rows[y][x] !== '.') top = true;
				else if (top) rows[y][x] = paintAt(p.under, x, y, (x + 0.5) / n, (y + 0.5) / n);
			}
		}
	return rows.map((r) => r.join(''));
}

/** What scripts/mistral-grand-pars.ts found for each picture, size and rule. `bound`: a proven floor (classique: the
 *  colours, a move clears at most one); par equals it only when the search proved the minimum. */
export interface Found { par: number; greedy: number; chain: number; sol: string; bound: number }

export const parKey = (p: Picture, rule: Rule) => `${p.key}-${rule}`;

/** The test mode's levels under a rule: the pictures built for it, easiest first. Difficulty is the gap between the
 *  greedy player and the best solution found, then the par. */
/** Pixel art drawn by Codex and converted by scripts/mistral-pictures.py (ticket 0064): classique only. */
export const CODEX_PICTURES: (Level & { key: string; bound: number })[] = CODEX.map((c) => ({ ...c, chain: 0 }));

export function bigLevels(rule: Rule, skip: ReadonlySet<string> = new Set()): (Level & { bound: number })[] {
	const drawn = PICTURES.filter((p) => p.rules.includes(rule) && !skip.has(p.key)).map((p) => {
		const f = (PARS as Record<string, Found>)[parKey(p, rule)];
		return { title: p.title, rows: raster(p), par: f?.par ?? 0, greedy: f?.greedy ?? 0, chain: f?.chain ?? 0, sol: f?.sol ?? '', bound: f?.bound ?? 0 };
	});
	return [...drawn, ...(rule === 'classique' ? CODEX_PICTURES : [])].sort((a, b) => a.greedy - a.par - (b.greedy - b.par) || a.par - b.par);
}
