// Le Mistral: pick a colour, blow left or right. That colour's cubes slide until blocked;
// those that pass the edge leave. Then every cube with no support falls.

export type Dir = -1 | 1; // -1 left, 1 right

export interface Board {
	W: number;
	H: number;
	/** Colour index per cell, -1 when empty. Row-major, y = 0 at the top. */
	cells: Int8Array;
	chars: string[];
}

export interface Exit {
	id: number;
	/** Cell the cube left from. */
	from: number;
}

export interface Step {
	gone: number;
	moved: boolean;
	exits: Exit[];
}

export function parseRows(rows: string[]): Board {
	const H = rows.length;
	const W = rows[0].length;
	const chars: string[] = [];
	const cells = new Int8Array(W * H).fill(-1);
	for (let y = 0; y < H; y++) {
		if (rows[y].length !== W) throw new Error(`row ${y} has ${rows[y].length} cells, expected ${W}`);
		for (let x = 0; x < W; x++) {
			const ch = rows[y][x];
			if (ch === '.') continue;
			let k = chars.indexOf(ch);
			if (k < 0) {
				k = chars.length;
				chars.push(ch);
			}
			cells[y * W + x] = k;
		}
	}
	return { W, H, cells, chars };
}

/** Slide colour c towards dir, in place. ids (optional) follow their cubes. Returns null when nothing moves. */
export function slide(g: Int8Array, W: number, H: number, c: number, dir: Dir, ids?: Int16Array): Step | null {
	let gone = 0;
	let moved = false;
	const exits: Exit[] = [];
	for (let y = 0; y < H; y++) {
		let open = true;
		let free = 0;
		for (let k = 0; k < W; k++) {
			const idx = dir === 1 ? y * W + (W - 1 - k) : y * W + k;
			const v = g[idx];
			if (v < 0) continue;
			if (v !== c) {
				open = false;
				free = k + 1;
				continue;
			}
			if (open) {
				g[idx] = -1;
				gone++;
				if (ids) {
					exits.push({ id: ids[idx], from: idx });
					ids[idx] = -1;
				}
			} else {
				if (free !== k) {
					const t = dir === 1 ? y * W + (W - 1 - free) : y * W + free;
					g[t] = c;
					g[idx] = -1;
					moved = true;
					if (ids) {
						ids[t] = ids[idx];
						ids[idx] = -1;
					}
				}
				free++;
			}
		}
	}
	if (!gone && !moved) return null;
	return { gone, moved, exits };
}

/** Drop every cube with no support, in place. */
export function settle(g: Int8Array, W: number, H: number, ids?: Int16Array): boolean {
	let any = false;
	for (let x = 0; x < W; x++) {
		let w = H - 1;
		for (let y = H - 1; y >= 0; y--) {
			const i = y * W + x;
			if (g[i] < 0) continue;
			if (y !== w) {
				const t = w * W + x;
				g[t] = g[i];
				g[i] = -1;
				any = true;
				if (ids) {
					ids[t] = ids[i];
					ids[i] = -1;
				}
			}
			w--;
		}
	}
	return any;
}

/** One full move: slide then fall. Returns null when the colour does not move that way. */
export function play(g: Int8Array, W: number, H: number, c: number, dir: Dir, ids?: Int16Array): Step | null {
	const s = slide(g, W, H, c, dir, ids);
	if (!s) return null;
	settle(g, W, H, ids);
	return s;
}

export function count(g: Int8Array): number {
	let n = 0;
	for (let i = 0; i < g.length; i++) if (g[i] >= 0) n++;
	return n;
}

export function colorsPresent(g: Int8Array, nc: number): boolean[] {
	const s = new Array<boolean>(nc).fill(false);
	for (let i = 0; i < g.length; i++) if (g[i] >= 0) s[g[i]] = true;
	return s;
}

/** True when no cube floats: each column is packed down to the floor. */
export function isSettled(g: Int8Array, W: number, H: number): boolean {
	const h = g.slice();
	return !settle(h, W, H);
}

const keyOf = (g: Int8Array): string => String.fromCharCode(...Array.from(g, (v) => v + 2));

function colorsLeft(g: Int8Array, nc: number): number {
	return colorsPresent(g, nc).filter(Boolean).length;
}

export interface Solution {
	par: number;
	/** One shortest sequence, as [colour, dir]. */
	path: [number, Dir][];
	explored: number;
}

/** Fewest moves to clear the board: BFS by layers, pruned by "moves + colours left" (never overestimates). */
export function solve(b: Board, limit = 2_000_000): Solution | null {
	const { W, H, cells } = b;
	const nc = b.chars.length;
	let explored = 0;
	for (let bound = colorsLeft(cells, nc); bound < 60; bound++) {
		const parent = new Map<string, [string, number, Dir] | null>();
		const startKey = keyOf(cells);
		parent.set(startKey, null);
		let layer: [string, Int8Array][] = [[startKey, cells]];
		for (let depth = 0; depth < bound && layer.length; depth++) {
			const next: [string, Int8Array][] = [];
			for (const [k0, g0] of layer) {
				const pr = colorsPresent(g0, nc);
				for (let c = 0; c < nc; c++) {
					if (!pr[c]) continue;
					for (const d of [-1, 1] as Dir[]) {
						const g = g0.slice();
						if (!play(g, W, H, c, d)) continue;
						const left = colorsLeft(g, nc);
						if (depth + 1 + left > bound) continue;
						const key = keyOf(g);
						if (parent.has(key)) continue;
						parent.set(key, [k0, c, d]);
						explored++;
						if (left === 0) {
							const path: [number, Dir][] = [];
							let cur: string = key;
							for (let p = parent.get(cur); p; p = parent.get(cur)) {
								path.unshift([p[1], p[2]]);
								cur = p[0];
							}
							return { par: path.length, path, explored };
						}
						next.push([key, g]);
					}
				}
			}
			if (explored > limit) return null;
			layer = next;
		}
	}
	return null;
}

/** Moves a player who always takes the move that removes the most cubes needs. */
export function greedy(b: Board): number {
	const { W, H } = b;
	const nc = b.chars.length;
	const g = b.cells.slice();
	let n = 0;
	while (count(g) > 0 && n < 200) {
		let best: Int8Array | null = null;
		let bestGone = -1;
		for (let c = 0; c < nc; c++)
			for (const d of [-1, 1] as Dir[]) {
				const h = g.slice();
				const s = play(h, W, H, c, d);
				if (s && s.gone > bestGone) {
					bestGone = s.gone;
					best = h;
				}
			}
		if (!best) break;
		g.set(best);
		n++;
	}
	return n;
}
