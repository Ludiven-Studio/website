// Le Mistral: pick a colour, blow left or right. That colour's cubes slide until blocked;
// those that pass the edge leave. Then every cube with no support falls.

export type Dir = -1 | 1; // -1 left, 1 right

/** classique: what loses its support falls. roule: a falling cube keeps the wind and rolls on after landing.
 *  rassemble: after the falls, 3 or more touching cubes of one colour burst. */
export type Rule = 'classique' | 'roule' | 'rassemble';

/** What happened after the slide, tick by tick, for the animation. */
export interface Trace {
	/** Each cube's cell after each tick (ids grid copies). */
	frames: Int16Array[];
	/** Cubes that rolled off an edge: at which tick, from which cell. */
	exits: { id: number; from: number; tick: number }[];
	/** Cubes that burst: at which tick, from which cell. */
	bursts: { id: number; from: number; tick: number }[];
}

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
	/** Cubes that left after the slide: rolled off or burst. */
	chain: number;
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
	return { gone, moved, exits, chain: 0 };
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

/** One full move: slide, then the rule's falls, rolls and bursts. Returns null when the colour does not move that way. */
export function play(g: Int8Array, W: number, H: number, c: number, dir: Dir, ids?: Int16Array, rule: Rule = 'classique', trace?: Trace): Step | null {
	const s = slide(g, W, H, c, dir, ids);
	if (!s) return null;
	if (rule === 'classique' && !trace) settle(g, W, H, ids);
	else s.chain = after(g, W, H, dir, rule, ids, trace);
	s.gone += s.chain;
	return s;
}

/** The falls (one cell a tick), rolls and bursts after a slide, until nothing moves. Returns the cubes that left. */
export function after(g: Int8Array, W: number, H: number, dir: Dir, rule: Rule, ids?: Int16Array, trace?: Trace): number {
	const rolling = new Uint8Array(W * H);
	const done = new Uint8Array(W * H);
	let left = 0;
	let tick = 0;
	const move = (i: number, t: number) => {
		g[t] = g[i];
		g[i] = -1;
		rolling[t] = rolling[i];
		rolling[i] = 0;
		done[t] = 1;
		if (ids) {
			ids[t] = ids[i];
			ids[i] = -1;
		}
	};
	for (let guard = 0; guard < 10_000; guard++) {
		done.fill(0);
		let moved = false;
		for (let y = H - 1; y >= 0; y--)
			for (let k = 0; k < W; k++) {
				const x = dir === 1 ? W - 1 - k : k;
				const i = y * W + x;
				if (g[i] < 0 || done[i]) continue;
				if (y < H - 1 && g[i + W] < 0) {
					if (rule === 'roule') rolling[i] = 1;
					move(i, i + W);
					moved = true;
				} else if (rolling[i]) {
					const nx = x + dir;
					if (nx < 0 || nx >= W) {
						if (ids && trace) trace.exits.push({ id: ids[i], from: i, tick });
						g[i] = -1;
						rolling[i] = 0;
						if (ids) ids[i] = -1;
						left++;
						moved = true;
					} else if (g[i + dir] < 0) {
						move(i, i + dir);
						moved = true;
					} else rolling[i] = 0;
				}
			}
		if (!moved && rule === 'rassemble') {
			const burst = groups(g, W, H);
			for (const i of burst) {
				if (ids && trace) trace.bursts.push({ id: ids[i], from: i, tick });
				g[i] = -1;
				if (ids) ids[i] = -1;
			}
			left += burst.length;
			moved = burst.length > 0;
		}
		if (!moved) break;
		if (trace && ids) trace.frames.push(ids.slice());
		tick++;
	}
	return left;
}

/** Cells of every group of 3 or more orthogonally touching cubes of one colour. */
export function groups(g: Int8Array, W: number, H: number): number[] {
	const seen = new Uint8Array(W * H);
	const out: number[] = [];
	for (let i = 0; i < g.length; i++) {
		if (g[i] < 0 || seen[i]) continue;
		const c = g[i];
		const group = [i];
		seen[i] = 1;
		for (let q = 0; q < group.length; q++) {
			const j = group[q];
			const x = j % W;
			for (const n of [j - W, j + W, x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1])
				if (n >= 0 && n < g.length && !seen[n] && g[n] === c) {
					seen[n] = 1;
					group.push(n);
				}
		}
		if (group.length >= 3) out.push(...group);
	}
	return out;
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
export function solve(b: Board, limit = 2_000_000, rule: Rule = 'classique'): Solution | null {
	const { W, H, cells } = b;
	const nc = b.chars.length;
	let explored = 0;
	// One classique move clears at most one colour, so "colours left" never overestimates; with chains it can.
	const lower = (g: Int8Array) => (rule === 'classique' ? colorsLeft(g, nc) : count(g) ? 1 : 0);
	for (let bound = rule === 'classique' ? colorsLeft(cells, nc) : 59; bound < 60; bound++) {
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
						if (!play(g, W, H, c, d, undefined, rule)) continue;
						const left = lower(g);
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
export function greedy(b: Board, rule: Rule = 'classique'): number {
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
				const s = play(h, W, H, c, d, undefined, rule);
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

/** « Tour complet » (test): the board rolls a quarter turn onto its side dir. The chosen colour slides that way (a clear
 *  path: it falls out), the board lands on that side, everything packs toward it, then the grid turns so that side is
 *  the floor: width and height swap. ids (optional) follow their cubes. Null when the colour does not move that way. */
export interface Rolled {
	g: Int8Array;
	W: number;
	H: number;
	ids?: Int16Array;
	step: Step;
	/** Cells after the slide and after the pack, in the frame before the turn, for the animation. */
	slid?: Int16Array;
	packed?: Int16Array;
}

/** A roll always happens: when the colour is stuck, nothing falls, but the board still turns (one move). */
export function roll(g0: Int8Array, W: number, H: number, c: number, dir: Dir, ids0?: Int16Array): Rolled {
	const g = g0.slice();
	const ids = ids0?.slice();
	const step = slide(g, W, H, c, dir, ids) ?? { gone: 0, moved: false, exits: [], chain: 0 };
	const slid = ids?.slice();
	for (let y = 0; y < H; y++) {
		let w = dir < 0 ? 0 : W - 1;
		for (let k = 0; k < W; k++) {
			const x = dir < 0 ? k : W - 1 - k;
			const i = y * W + x;
			if (g[i] < 0) continue;
			const t = y * W + w;
			if (t !== i) {
				g[t] = g[i];
				g[i] = -1;
				if (ids) {
					ids[t] = ids[i];
					ids[i] = -1;
				}
			}
			w -= dir;
		}
	}
	const packed = ids?.slice();
	// Left: a quarter turn counter-clockwise, (x, y) -> (y, W-1-x). Right: clockwise, (x, y) -> (H-1-y, x).
	const n = new Int8Array(W * H);
	const nid = ids ? new Int16Array(W * H) : undefined;
	for (let y = 0; y < H; y++)
		for (let x = 0; x < W; x++) {
			const j = (dir < 0 ? W - 1 - x : x) * H + (dir < 0 ? y : H - 1 - y);
			n[j] = g[y * W + x];
			if (nid && ids) nid[j] = ids[y * W + x];
		}
	return { g: n, W: H, H: W, ids: nid, step, slid, packed };
}

/** The board in a square frame of its longer side, so a roll never changes its shape: rows go on top, columns
 *  on both sides. Empty cells never block a roll, so pars are the same as on the bare board. */
export function squareBoard(b: Board): Board {
	const N = Math.max(b.W, b.H);
	if (b.W === N && b.H === N) return b;
	const ox = (N - b.W) >> 1;
	const oy = N - b.H;
	const cells = new Int8Array(N * N).fill(-1);
	for (let y = 0; y < b.H; y++) for (let x = 0; x < b.W; x++) cells[(y + oy) * N + x + ox] = b.cells[y * b.W + x];
	return { W: N, H: N, cells, chars: b.chars };
}

/** Fewest rolls to clear the board, by BFS (same bound as solve: one roll clears at most one colour). */
export function solveTour(b: Board, limit = 2_000_000): Solution | null {
	const nc = b.chars.length;
	const k = (g: Int8Array, w: number) => `${w}:${keyOf(g)}`;
	let explored = 0;
	for (let bound = colorsLeft(b.cells, nc); bound < 60; bound++) {
		const parent = new Map<string, [string, number, Dir] | null>();
		const k0 = k(b.cells, b.W);
		parent.set(k0, null);
		let layer: [string, Int8Array, number, number][] = [[k0, b.cells, b.W, b.H]];
		for (let depth = 0; depth < bound && layer.length; depth++) {
			const next: typeof layer = [];
			for (const [key0, g0, W, H] of layer) {
				const pr = colorsPresent(g0, nc);
				for (let c = 0; c < nc; c++) {
					if (!pr[c]) continue;
					for (const d of [-1, 1] as Dir[]) {
						const r = roll(g0, W, H, c, d);
						const left = colorsLeft(r.g, nc);
						if (depth + 1 + left > bound) continue;
						const key = k(r.g, r.W);
						if (parent.has(key)) continue;
						parent.set(key, [key0, c, d]);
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
						next.push([key, r.g, r.W, r.H]);
					}
				}
			}
			if (explored > limit) return null;
			layer = next;
		}
	}
	return null;
}

/** Rolls a player who always takes the roll that removes the most cubes needs; it never goes back to a board
 *  it has seen, or rolls that remove nothing would turn it round in circles. */
export function greedyTour(b: Board): number {
	const nc = b.chars.length;
	let g: Int8Array = b.cells.slice();
	let W = b.W;
	let H = b.H;
	let n = 0;
	const seen = new Set([`${W}:${keyOf(g)}`]);
	while (count(g) > 0 && n < 300) {
		let best: Rolled | null = null;
		for (let c = 0; c < nc; c++)
			for (const d of [-1, 1] as Dir[]) {
				const r = roll(g, W, H, c, d);
				if (seen.has(`${r.W}:${keyOf(r.g)}`)) continue;
				if (!best || r.step.gone > best.step.gone) best = r;
			}
		if (best) seen.add(`${best.W}:${keyOf(best.g)}`);
		if (!best) break;
		({ g, W, H } = best);
		n++;
	}
	return n;
}

// ---------- Gravité (test): everything is glued; a tapped colour comes loose and falls ----------

/** The loose colours (a bit per colour) fall straight down: what has only loose cubes or nothing under it leaves
 *  through the open bottom, the rest lands on the glued cube that holds it. */
export function drop(g: Int8Array, W: number, H: number, mask: number, ids?: Int16Array): Step | null {
	let gone = 0;
	let moved = false;
	const exits: Exit[] = [];
	for (let x = 0; x < W; x++) {
		let open = true;
		let free = 0;
		for (let k = 0; k < H; k++) {
			const idx = (H - 1 - k) * W + x;
			const v = g[idx];
			if (v < 0) continue;
			if (!((mask >> v) & 1)) {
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
					const t = (H - 1 - free) * W + x;
					g[t] = v;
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
	return { gone, moved, exits, chain: 0 };
}

/** The board turns a quarter turn, nothing moves in it. Left: counter-clockwise, (x, y) -> (y, W-1-x). */
export function turnGrid<T extends Int8Array | Int16Array>(g: T, W: number, H: number, dir: Dir): T {
	const n = (g instanceof Int8Array ? new Int8Array(W * H) : new Int16Array(W * H)) as T;
	for (let y = 0; y < H; y++)
		for (let x = 0; x < W; x++) n[(dir < 0 ? W - 1 - x : x) * H + (dir < 0 ? y : H - 1 - y)] = g[y * W + x];
	return n;
}

export interface Grav {
	g: Int8Array;
	W: number;
	H: number;
	/** The loose colours, a bit each. */
	loose: number;
	gone: number;
	/** Filtre: the colours made of marbles, a bit each (they roll off a cube's edge). */
	marb?: number;
}

/** A move: tap colour c (it comes loose and falls; with keep, the colours loosened before stay loose), or a quarter
 *  turn (the loose colours fall the new way down). Null when it changes nothing. */
export function gravMove(s: Grav, c: number | null, dir: Dir | 0, keep = false): Grav | null {
	let { W, H } = s;
	let g: Int8Array;
	let loose = s.loose;
	if (c !== null) {
		if ((loose >> c) & 1) return null;
		loose = keep ? loose | (1 << c) : 1 << c;
		g = s.g.slice();
	} else {
		g = turnGrid(s.g, W, H, dir as Dir);
		[W, H] = [H, W];
	}
	const st = loose ? drop(g, W, H, loose) : null;
	return { g, W, H, loose, gone: st?.gone ?? 0 };
}

const gravKey = (s: Grav) => `${s.W}:${s.loose}:${keyOf(s.g)}`;

type GMove = (s: Grav, c: number | null, dir: Dir | 0) => Grav | null;

function* gravNext(s: Grav, nc: number, move: GMove): Generator<[Grav, string]> {
	const pr = colorsPresent(s.g, nc);
	for (let c = 0; c < nc; c++) {
		if (!pr[c]) continue;
		const t = move(s, c, 0);
		if (t) yield [t, String.fromCharCode(97 + c)];
	}
	for (const d of [-1, 1] as Dir[]) yield [move(s, null, d)!, d < 0 ? '<' : '>'];
}

/** Fewest moves (taps and turns) to clear the board, by BFS. The solution reads a letter per tap (a = colour 0) and
 *  < or > per turn. Each move clears at most one colour, hence the bound. */
export function solveGrav(b: Board, limit = 3_000_000, keep = false): { par: number; sol: string } | null {
	return solveMoves(b, limit, (s, c, d) => gravMove(s, c, d, keep));
}

/** The same for Filtre (filterMove); `marb` = the colours made of marbles, a bit each. */
export function solveFilt(b: Board, limit = 3_000_000, marb = 0): { par: number; sol: string } | null {
	return solveMoves(b, limit, filterMove, marb);
}

/** The level's first position: with marbles, those on an edge have already rolled. */
export function startOf(b: Board, marb = 0): Grav {
	const g = b.cells.slice();
	if (marb) settleRoll(g, b.W, b.H, marb);
	return { g, W: b.W, H: b.H, loose: 0, gone: 0, marb };
}

function solveMoves(b: Board, limit: number, move: GMove, marb = 0): { par: number; sol: string } | null {
	const nc = b.chars.length;
	const s0 = startOf(b, marb);
	let explored = 0;
	for (let bound = colorsLeft(b.cells, nc); bound < 60; bound++) {
		const parent = new Map<string, [string, string] | null>([[gravKey(s0), null]]);
		let layer = [s0];
		for (let depth = 0; depth < bound && layer.length; depth++) {
			const next: Grav[] = [];
			for (const s of layer) {
				const k0 = gravKey(s);
				for (const [t, m] of gravNext(s, nc, move)) {
					if (depth + 1 + colorsLeft(t.g, nc) > bound) continue;
					const k = gravKey(t);
					if (parent.has(k)) continue;
					parent.set(k, [k0, m]);
					if (++explored > limit) return null;
					if (!count(t.g)) {
						let sol = '';
						for (let p = parent.get(k), cur = k; p; cur = p[0], p = parent.get(cur)) sol = p[1] + sol;
						return { par: sol.length, sol };
					}
					next.push(t);
				}
			}
			layer = next;
		}
	}
	return null;
}

/** Moves for a player who always takes the move that drops the most, never back to a board seen before. */
export function greedyGrav(b: Board, keep = false): number {
	return greedyMoves(b, (s, c, d) => gravMove(s, c, d, keep));
}

export function greedyFilt(b: Board, marb = 0): number {
	return greedyMoves(b, filterMove, marb);
}

function greedyMoves(b: Board, move: GMove, marb = 0): number {
	const nc = b.chars.length;
	let s = startOf(b, marb);
	const seen = new Set([gravKey(s)]);
	let n = 0;
	while (count(s.g) && n < 400) {
		let best: Grav | null = null;
		for (const [t] of gravNext(s, nc, move)) if (!seen.has(gravKey(t)) && (!best || t.gone > best.gone)) best = t;
		if (!best) return 400;
		seen.add(gravKey(best));
		s = best;
		n++;
	}
	return n;
}

// ---------- Filtre (test): everything is under gravity; only the chosen colour passes the grille at the bottom ----------

/** In each column (settled), the run of colour c lying on the bottom grille passes through; the rest falls onto it. */
export function drain(g: Int8Array, W: number, H: number, c: number, ids?: Int16Array, marb = 0): Step {
	let gone = 0;
	const exits: Exit[] = [];
	for (let more = true; more; ) {
		more = false;
		for (let x = 0; x < W; x++) {
			let y = H - 1;
			while (y >= 0 && g[y * W + x] === c) {
				const i = y * W + x;
				g[i] = -1;
				gone++;
				more = true;
				if (ids) {
					exits.push({ id: ids[i], from: i });
					ids[i] = -1;
				}
				y--;
			}
		}
		// What lay on the drained cubes falls; marbles may roll more of colour c onto the grille.
		if (more) settleRoll(g, W, H, marb, ids);
	}
	return { gone, moved: gone > 0, exits, chain: 0 };
}

/** Settle, then each marble resting on something rolls off it, down a free diagonal (left first, then right), until
 *  nothing moves. Deterministic, so the solver stays exact. On the bottom (the grille) a marble stays. */
export function settleRoll(g: Int8Array, W: number, H: number, marb: number, ids?: Int16Array): boolean {
	let any = settle(g, W, H, ids);
	if (!marb) return any;
	for (let moved = true; moved; ) {
		moved = false;
		for (let y = H - 2; y >= 0; y--)
			for (let x = 0; x < W; x++) {
				const i = y * W + x;
				const c = g[i];
				if (c < 0 || !((marb >> c) & 1) || g[i + W] < 0) continue;
				const side = x > 0 && g[i - 1] < 0 && g[i + W - 1] < 0 ? -1 : x < W - 1 && g[i + 1] < 0 && g[i + W + 1] < 0 ? 1 : 0;
				if (!side) continue;
				g[i + side] = c;
				g[i] = -1;
				if (ids) {
					ids[i + side] = ids[i];
					ids[i] = -1;
				}
				moved = true;
			}
		if (moved) {
			settle(g, W, H, ids);
			any = true;
		}
	}
	return any;
}

/** A Filtre move: tap colour c (it becomes the one the grille lets through, at once), or a quarter turn (everything
 *  falls to the new bottom, then the chosen colour passes). The chosen colour is kept as a bit in `loose`. */
export function filterMove(s: Grav, c: number | null, dir: Dir | 0): Grav | null {
	let { W, H } = s;
	const marb = s.marb ?? 0;
	let g: Int8Array;
	let sel = s.loose;
	if (c !== null) {
		if (sel === 1 << c) return null;
		sel = 1 << c;
		g = s.g.slice();
	} else {
		g = turnGrid(s.g, W, H, dir as Dir);
		[W, H] = [H, W];
		settleRoll(g, W, H, marb);
	}
	const st = sel ? drain(g, W, H, 31 - Math.clz32(sel), undefined, marb) : null;
	return { g, W, H, loose: sel, gone: st?.gone ?? 0, marb };
}
