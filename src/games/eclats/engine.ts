// Éclats engine — « Glisse et explose ». Pure, no DOM.
// A swipe slides every block to the wall (2048, no merging). Three or more of a colour touching by
// their sides explode; four or more fuse instead into one gem of that colour, a rank up (gem →
// charged → jewel → crown). A charged gem that explodes releases its power: a 3×3 blast, a 5×5
// one, or for the crown every gem of its colour. A 2×2 square also sends a comet to the nearest
// chest. After each wave everything slides again the same way. Once nothing explodes, the entry
// edge (opposite the swipe) refills from the arrival stream and one gem drops at the centre; if
// they make a group, the cascade goes on. Chests slide like blocks and open when an explosion
// touches them. Every gem destroyed fills Bijou's gauge; once it is full he can breathe three
// fireballs on the board, a 3×3 blast each, chests first, and a full board is not lost while he can.
// A level may limit the swipes: run out before the last chest and it is lost (unless Bijou can
// still breathe); `revive` gives a lost level more swipes and a full gauge.
// A night level (cfg.night) has Perle's breath instead of Bijou's: half the gems of each colour fuse into the
// other half, a rank up. Frozen chests (cfg.frostChests) do not slide, and an explosion only thaws them: it
// takes another to open one, and a third if it is locked.
//
// play() returns a timeline of steps, each with a snapshot of the board after it, so the screen can
// animate a move one step at a time while the engine stays a plain function.

import { mulberry32 } from '../prng';

export const N = 7;
export type Dir = 'up' | 'right' | 'down' | 'left';
export const DIRS: Dir[] = ['up', 'right', 'down', 'left'];
export type Kind = 'gem' | 'chest' | 'rock';

/** Gem ranks: 1 gem, 2 charged, 3 jewel, 4 crown. */
export const MAX_RANK = 4;
/** A group this big fuses into one gem a rank up; LEAP_AT and more, two ranks up. */
export const FUSE_AT = 4;
export const LEAP_AT = 5;
/** Gems to destroy to fill Bijou's gauge: the bot fills it near the end of a level, in 83 % of them (a player taking more swipes, sooner). */
export const FIRE_FULL = 80;
/** At night Perle's gauge fills sooner: the night run is harder, so its breath comes more often. */
export const NIGHT_FIRE_FULL = 50;
/** Fireballs in one breath, each a 3×3 blast. */
export const FIREBALLS = 3;

export interface Block {
	id: number;
	kind: Kind;
	color: number; // gems only
	rank: number; // gems only, 1..MAX_RANK
	ice: boolean; // a frozen gem stays put until an explosion beside it thaws it
	lock: boolean; // a locked chest takes two explosions
}

export interface EclatsCfg {
	seed: number;
	fifth: number; // share of gems in the fifth colour (0 = four colours)
	goal: number; // chests to open (0 = endless, scored in points)
	chests: number; // chests on the board at the start
	locked: number; // how many of them are locked
	chestEvery: number; // every this many edge arrivals, a chest (0 = none): announced in the preview
	rocks: number; // fixed rocks at the start
	ice: number; // frozen gems at the start
	fill: number; // share of the board filled at the start
	limit?: number; // swipes allowed to open the chests (none when absent or 0)
	layout?: string; // a hand-made starting board instead of the random one (LAYOUT_CODES, 49 cells by rows)
	fire?: number; // Bijou's gauge at the start
	night?: boolean; // a night level: Perle's breath instead of Bijou's fireballs
	frostChests?: boolean; // every chest comes frozen: one explosion thaws it, the next opens it
	shapes?: 'strict'; // test only (Dragon's Gems PuzzleStudy): a group bursts only through its lines of 3+ and 2×2 squares
}

export type Status = 'playing' | 'won' | 'lost';

export interface State {
	cfg: EclatsCfg;
	cells: (Block | null)[];
	nextId: number;
	moves: number;
	arrivals: number; // blocks dealt from the edge stream so far
	centred: number; // gems dropped at the centre so far
	opened: number;
	score: number;
	fire: number; // the dragon's gauge: gems destroyed since the last breath, up to fireFull(cfg)
	limit: number; // swipes allowed, 0 = no limit; a revive raises it
	status: Status;
}

export interface Popped {
	id: number;
	cell: number;
	kind: Kind;
	color: number;
	rank: number;
	into: number; // the cell it fused into, or -1 when it exploded
	late: boolean; // caught by a comet: the screen pops it once the comet lands
}

export interface Burst {
	t: 'burst';
	wave: number;
	groups: number[][]; // each in flood order from its leading cell
	popped: Popped[]; // everything gone in this wave
	fused: { id: number; cell: number; rank: number; color: number }[];
	releases: { cell: number; rank: number; color: number; late: boolean }[]; // charged gems that went off
	comets: { from: number; to: number }[];
	crosses: { cell: number; color: number }[]; // the shape rule's + and T: each clears its centre's row and column
	opened: number[]; // chest cells opened
	thawed: number[];
	unlocked: number[];
	points: number;
	cells: (Block | null)[];
}

export type Step =
	| { t: 'slide'; cells: (Block | null)[] }
	| Burst
	| { t: 'arrive'; ids: number[]; centre: number; mids?: number[]; cells: (Block | null)[] } // centre: the id dropped there, or -1; mids: all of them, when a line move drops several
	| { t: 'breath'; balls: number[]; cells: (Block | null)[] } // where Bijou's fireballs land, before they do
	| { t: 'pearl'; pairs: [number, number][]; cells: (Block | null)[] }; // Perle's breath: each pair [kept, gone] fused

/* ---------- Helpers ---------- */

export const rc = (i: number): [number, number] => [Math.floor(i / N), i % N];
const at = (r: number, c: number): number => r * N + c;
const inside = (r: number, c: number): boolean => r >= 0 && r < N && c >= 0 && c < N;
const STEP: Record<Dir, [number, number]> = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] };
const NEIGH: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** Stable 32-bit mix of a seed and a counter. */
export function hash2(a: number, b: number): number {
	let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
	x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
	x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
	return (x ^ (x >>> 16)) >>> 0;
}

const movable = (b: Block | null): boolean => !!b && b.kind !== 'rock' && !b.ice;
const colourOf = (b: Block | null): number => (b && b.kind === 'gem' ? b.color : -1);
const snap = (s: State): (Block | null)[] => s.cells.map((b) => (b ? { ...b } : null));

/** A gem colour: one of four, or the fifth with probability `fifth`. */
const gemColour = (rng: () => number, fifth: number): number => (rng() < fifth ? 4 : Math.floor(rng() * 4));

/* ---------- The arrival streams ---------- */

export interface Arrival {
	kind: 'gem' | 'chest';
	color: number;
}

/** Endless mode climbs in announced steps: every STEP_MOVES moves, a little more of the fifth colour. */
export const STEP_MOVES = 25;
const STEP_FIFTH = 0.04;
const MAX_FIFTH = 0.3;
export const endlessStep = (s: State): number => (s.cfg.goal > 0 ? 0 : Math.floor(s.moves / STEP_MOVES));
export const fifthNow = (s: State): number => (s.cfg.goal > 0 ? s.cfg.fifth : Math.min(MAX_FIFTH, s.cfg.fifth + endlessStep(s) * STEP_FIFTH));

/** Edge arrival n of a game: the same for everyone on the same seed, whatever was played before. */
export function arrivalAt(cfg: EclatsCfg, n: number, fifth = cfg.fifth): Arrival {
	if (cfg.chestEvery && (n + 1) % cfg.chestEvery === 0) return { kind: 'chest', color: 0 };
	return { kind: 'gem', color: gemColour(mulberry32(hash2(cfg.seed, n)), fifth) };
}

/** Centre gem n: its own stream, so the preview can show it whatever the edge takes. */
export const centreAt = (cfg: EclatsCfg, n: number, fifth = cfg.fifth): number => gemColour(mulberry32(hash2(cfg.seed ^ 0x5c3e7a11, n)), fifth);

/** The next k edge arrivals, for the preview. */
export const upcoming = (s: State, k: number): Arrival[] => Array.from({ length: k }, (_, i) => arrivalAt(s.cfg, s.arrivals + i, fifthNow(s)));
export const nextCentre = (s: State): number => centreAt(s.cfg, s.centred, fifthNow(s));

/** Cells from the centre outward, ties in reading order: where the centre gem lands. */
export const CENTRE_ORDER: number[] = Array.from({ length: N * N }, (_, i) => i).sort((a, b) => {
	const m = (N - 1) / 2;
	const d = (i: number): number => (rc(i)[0] - m) ** 2 + (rc(i)[1] - m) ** 2;
	return d(a) - d(b) || a - b;
});

/* ---------- Setup ---------- */

/**
 * A hand-made board, one character a cell, by rows from the top: `.` empty, `0`-`4` a gem of that colour,
 * `a`-`e` charged (rank 2), `A`-`E` a jewel (rank 3), `v`-`z` a crown (rank 4), `C` a chest, `L` a locked
 * chest, `R` a rock.
 */
export const LAYOUT_CODES = '.01234abcdeABCDEvwxyzCLR';

function block(s: State, kind: Kind, color = 0, extra: Partial<Block> = {}): Block {
	return { id: s.nextId++, kind, color, rank: 1, ice: kind === 'chest' && !!s.cfg.frostChests, lock: false, ...extra };
}

function groupSize(s: State, i: number): number {
	const k = colourOf(s.cells[i]);
	if (k < 0) return 0;
	const seen = new Set([i]);
	const stack = [i];
	while (stack.length) {
		const [r, c] = rc(stack.pop()!);
		for (const [dr, dc] of NEIGH) {
			if (!inside(r + dr, c + dc)) continue;
			const j = at(r + dr, c + dc);
			if (!seen.has(j) && colourOf(s.cells[j]) === k) {
				seen.add(j);
				stack.push(j);
			}
		}
	}
	return seen.size;
}

export function createGame(cfg: EclatsCfg): State {
	const s: State = {
		cfg, cells: new Array(N * N).fill(null), nextId: 1, moves: 0, arrivals: 0, centred: 0, opened: 0, score: 0,
		fire: Math.min(fireFull(cfg), cfg.fire ?? 0), limit: cfg.limit ?? 0, status: 'playing',
	};
	if (cfg.layout) {
		lay(s, cfg.layout);
		return s;
	}
	const rng = mulberry32(hash2(cfg.seed, 0x51a7));
	const free = (inner: boolean): number[] =>
		s.cells.map((b, i) => (b || (inner && (rc(i)[0] % (N - 1) === 0 || rc(i)[1] % (N - 1) === 0)) ? -1 : i)).filter((i) => i >= 0);
	const place = (count: number, make: (k: number) => Block, inner: boolean): void => {
		for (let k = 0; k < count; k++) {
			const spots = free(inner);
			if (!spots.length) return;
			s.cells[spots[Math.floor(rng() * spots.length)]] = make(k);
		}
	};
	// Rocks and chests away from the walls, so a slide can bring gems on every side of them.
	place(cfg.rocks, () => block(s, 'rock'), true);
	place(cfg.chests, (k) => block(s, 'chest', 0, { lock: k < cfg.locked }), true);
	for (let i = 0; i < N * N; i++) {
		if (s.cells[i] || rng() > cfg.fill) continue;
		s.cells[i] = block(s, 'gem', gemColour(rng, cfg.fifth));
		// Nothing explodes before the first swipe.
		for (let t = 0; t < 5 && groupSize(s, i) >= 3; t++) s.cells[i]!.color = (s.cells[i]!.color + 1) % (cfg.fifth > 0 ? 5 : 4);
		if (groupSize(s, i) >= 3) s.cells[i] = null;
	}
	const gems = s.cells.map((b, i) => (b?.kind === 'gem' ? i : -1)).filter((i) => i >= 0);
	for (let k = 0; k < cfg.ice && gems.length; k++) s.cells[gems.splice(Math.floor(rng() * gems.length), 1)[0]]!.ice = true;
	return s;
}

/** Puts a hand-made board down (LAYOUT_CODES); the ids go in reading order. */
function lay(s: State, layout: string): void {
	if (layout.length !== N * N) throw new Error(`a layout has ${N * N} cells, not ${layout.length}`);
	for (let i = 0; i < N * N; i++) {
		const ch = layout[i];
		if (ch === '.') continue;
		const k = LAYOUT_CODES.indexOf(ch);
		if (k < 0) throw new Error(`unknown layout code ${ch}`);
		if (ch === 'C' || ch === 'L') s.cells[i] = block(s, 'chest', 0, { lock: ch === 'L' });
		else if (ch === 'R') s.cells[i] = block(s, 'rock');
		else s.cells[i] = block(s, 'gem', (k - 1) % 5, { rank: 1 + Math.floor((k - 1) / 5) });
	}
}

export function cloneState(s: State): State {
	return { ...s, cells: snap(s) };
}

/* ---------- Sliding ---------- */

/** The cells of each line along dir, ordered from the wall the blocks slide to. */
function lines(dir: Dir): number[][] {
	const out: number[][] = [];
	for (let k = 0; k < N; k++) {
		const line: number[] = [];
		for (let t = 0; t < N; t++) {
			if (dir === 'up') line.push(at(t, k));
			else if (dir === 'down') line.push(at(N - 1 - t, k));
			else if (dir === 'left') line.push(at(k, t));
			else line.push(at(k, N - 1 - t));
		}
		out.push(line);
	}
	return out;
}

/**
 * The line rule (?glisse=ligne, a test): one row (left, right) or column (up, down) moves `steps` cells at most
 * toward dir, its blocks stacking at the wall, the rest of the board staying. A full line turns instead, what leaves
 * one end coming back at the other; its rocks and frozen gems stay put. `fill`: what arrives after the move, the
 * cells left empty at the line's far end, or only the centre gems.
 */
export interface LineMove {
	line: number; // the row for left and right, the column for up and down
	steps: number;
	fill?: 'line' | 'centre';
	centre?: number; // gems dropped at the centre after the move: 1 unless set
}

/** One leg of a line move's path: a line moved one way. A path is one move: the finger turns, the held gem's line
 * or column moves, and only once it lets go does anything burst or arrive. */
export interface LineSeg extends LineMove {
	dir: Dir;
}

/** A line move's line with no empty cell: it turns rather than stacks. */
export const lineFull = (s: State, dir: Dir, line: number): boolean => lines(dir)[line].every((i) => s.cells[i]);

/** A full line's cells that turn: all but its rocks and frozen gems, from the wall dir points to. */
const turning = (s: State, dir: Dir, line: number): number[] => lines(dir)[line].filter((i) => movable(s.cells[i]!));

/** Slide every movable block toward dir, or only a line move's (a full one turns); rocks and frozen gems split a line.
 * True if anything moved. */
export function slide(s: State, dir: Dir, move?: LineMove): boolean {
	if (move && lineFull(s, dir, move.line)) {
		const slots = turning(s, dir, move.line);
		const was = slots.map((i) => s.cells[i]);
		slots.forEach((i, k) => (s.cells[i] = was[(k + move.steps) % slots.length]));
		return slots.some((i, k) => s.cells[i] !== was[k]);
	}
	let moved = false;
	const all = lines(dir);
	for (const line of move ? [all[move.line]] : all) {
		const reach = move ? move.steps : N;
		let write = 0;
		for (let k = 0; k < line.length; k++) {
			const b = s.cells[line[k]];
			if (!b) continue;
			if (!movable(b)) {
				write = k + 1;
				continue;
			}
			const to = Math.max(write, k - reach);
			if (to !== k) {
				s.cells[line[to]] = b;
				s.cells[line[k]] = null;
				moved = true;
			}
			write = to + 1;
		}
	}
	return moved;
}

export const canSlide = (s: State, dir: Dir, move?: LineMove): boolean => slide(cloneState(s), dir, move);

/** How far a line can move at most: past it, a longer drag changes nothing (a full line: one turn less one cell).
 * 0 when it cannot move. */
export function lineReach(s: State, dir: Dir, line: number): number {
	if (lineFull(s, dir, line)) {
		const m = turning(s, dir, line).length;
		return m > 1 && canSlide(s, dir, { line, steps: 1 }) ? m - 1 : 0;
	}
	let write = 0;
	let most = 0;
	lines(dir)[line].forEach((i, k) => {
		const b = s.cells[i];
		if (!b) return;
		if (!movable(b)) write = k + 1;
		else most = Math.max(most, k - write++);
	});
	return most;
}

/**
 * The push rule (?glisse=pousse, a test, Raphaël 2026-12-17): the held gem moves along its row (left, right) or column
 * (up, down), cell by cell. Each cell it advances pushes the gems ahead of it, one of three ways:
 * - 'stack': the run of gems ahead moves one cell up to the first empty cell; a run packed against the edge stops, and
 *   the held gem with it.
 * - 'wrap': the line is a ring: the run goes on past the edge from the far end, so a gem pushed off the edge comes back
 *   at the other end. The cell the held gem leaves is free, so the run can always end there; the held gem stops at the edge.
 * - 'turn': the whole line turns one cell, empty cells too, as if it were full; the held gem goes round with it.
 * - 'stackTurn': 'stack', but a full line turns as under 'turn'.
 * Rocks, frozen gems and padlocked chests are walls: a run reaching one cannot move, nor the held gem ('turn': they stay
 * put and the rest turns round them). On release, bursts resolve, then new gems arrive: 'line', the moved line's empty
 * cells fill; 'random', PUSH_SCATTER gems land on empty cells anywhere, apart from each other; 'lineThenRandom', the
 * line fills, and when fewer than PUSH_LEAST gems came that way, the rest up to it land anywhere, room allowing.
 */
export type PushRule = 'stack' | 'stackTurn' | 'wrap' | 'turn';
export type PushFill = 'line' | 'random' | 'lineThenRandom';
export const PUSH_SCATTER = 5;
export const PUSH_LEAST = 3;

export interface PushMove {
	cell: number; // where the held gem starts
	steps: Dir[]; // one per cell it moved, all along one axis
	rule?: PushRule; // 'wrap' unless set
	fill?: PushFill; // 'line' unless set
}

const pushable = (b: Block | null): boolean => movable(b) && !(b!.kind === 'chest' && b!.lock);

/** The row (left, right) or column (up, down) through `cell`, in board order. */
export const pushLine = (dir: Dir, cell: number): number[] => {
	const [r, c] = rc(cell);
	return Array.from({ length: N }, (_, k) => (dir === 'left' || dir === 'right' ? at(r, k) : at(k, c)));
};

/** One cell of a push: the held gem at `held` moves one cell toward dir, pushing the run ahead. The cell it reaches, or
 * -1 when it cannot move (at the edge, a wall ahead, or under 'stack' a run packed against the edge). */
export function pushStep(s: State, held: number, dir: Dir, rule: PushRule = 'wrap'): number {
	if (!pushable(s.cells[held])) return -1;
	const line = pushLine(dir, held);
	const d = dir === 'right' || dir === 'down' ? 1 : -1;
	if (rule === 'stackTurn') rule = line.every((i) => s.cells[i]) ? 'turn' : 'stack';
	if (rule === 'turn') {
		const slots = line.filter((i) => !s.cells[i] || pushable(s.cells[i]));
		const m = slots.length;
		if (m < 2) return -1;
		const was = slots.map((i) => s.cells[i]);
		slots.forEach((i, j) => (s.cells[i] = was[(j - d + m) % m]));
		return slots[(slots.indexOf(held) + d + m) % m];
	}
	const h = line.indexOf(held);
	const next = h + d;
	if (next < 0 || next >= N) return -1;
	// The run ahead up to the first empty cell; 'wrap' goes on round the ring, up to the held gem's own cell, free once it moves.
	const run: number[] = [];
	let k = next;
	while (k !== h && s.cells[line[k]]) {
		if (!pushable(s.cells[line[k]])) return -1;
		run.push(k);
		if (rule === 'stack' && (k + d < 0 || k + d >= N)) return -1;
		k = (k + d + N) % N;
	}
	const gem = s.cells[held];
	for (let j = run.length - 1; j >= 0; j--) s.cells[line[(run[j] + d + N) % N]] = s.cells[line[run[j]]];
	if (k !== h) s.cells[held] = null;
	s.cells[line[next]] = gem;
	return line[next];
}

/** The held gem's cell after these steps from `cell`, and how many it could take; the steps it could not take are
 * dropped. */
export function pushAll(s: State, move: PushMove): { held: number; done: Dir[] } {
	let held = move.cell;
	const done: Dir[] = [];
	for (const dir of move.steps) {
		const to = pushStep(s, held, dir, move.rule);
		if (to < 0) continue;
		held = to;
		done.push(dir);
	}
	return { held, done };
}

/** Where a push's scattered gems land: `count` empty cells picked from the move's own seed, none touching another when
 * the board leaves room. */
function scatterCells(s: State, count: number): number[] {
	const rng = mulberry32(hash2(s.cfg.seed ^ 0x2f6b9d13, s.moves));
	const out: number[] = [];
	for (let k = 0; k < count; k++) {
		const free = s.cells.map((b, i) => (b || out.includes(i) ? -1 : i)).filter((i) => i >= 0);
		if (!free.length) break;
		const apart = free.filter((i) => out.every((j) => Math.max(Math.abs(rc(i)[0] - rc(j)[0]), Math.abs(rc(i)[1] - rc(j)[1])) > 1));
		const pool = apart.length ? apart : free;
		out.push(pool[Math.floor(rng() * pool.length)]);
	}
	return out;
}

const isPush = (move: unknown): move is PushMove => !!move && !Array.isArray(move) && 'cell' in (move as object);

/** The edge new blocks enter by: the one opposite the swipe, in a fixed order. */
export function entryEdge(dir: Dir): number[] {
	const k = Array.from({ length: N }, (_, i) => i);
	if (dir === 'up') return k.map((c) => at(N - 1, c));
	if (dir === 'down') return k.map((c) => at(0, c));
	if (dir === 'left') return k.map((r) => at(r, N - 1));
	return k.map((r) => at(r, 0));
}

/** The cells new blocks enter: the entry edge, or for a line move the empty end of each line of its path, from the edge in. */
function entryCells(s: State, dir: Dir, path?: LineSeg[]): number[] {
	if (!path) return entryEdge(dir);
	const out: number[] = [];
	for (const seg of path) {
		if (seg.fill === 'centre') continue;
		const line = lines(seg.dir)[seg.line];
		for (let k = N - 1; k >= 0 && !s.cells[line[k]]; k--) if (!out.includes(line[k])) out.push(line[k]);
	}
	return out;
}

/** Fill every empty cell of the entry edge (a line move: its lines' empty ends) from the stream, then drop the centre gem if asked. */
function refill(s: State, dir: Dir, centre: boolean, path?: LineSeg[]): { ids: number[]; centre: number; mids: number[] } {
	const ids: number[] = [];
	for (const i of entryCells(s, dir, path)) {
		if (s.cells[i]) continue;
		const a = arrivalAt(s.cfg, s.arrivals++, fifthNow(s));
		const b = block(s, a.kind, a.color);
		s.cells[i] = b;
		ids.push(b.id);
	}
	const mids: number[] = [];
	for (let k = centre ? (path?.[0]?.centre ?? 1) : 0; k > 0; k--) {
		const spot = CENTRE_ORDER.find((i) => !s.cells[i]);
		if (spot === undefined) break;
		const b = block(s, 'gem', centreAt(s.cfg, s.centred++, fifthNow(s)));
		s.cells[spot] = b;
		ids.push(b.id);
		mids.push(b.id);
	}
	return { ids, centre: mids[0] ?? -1, mids };
}

/* ---------- Explosions ---------- */

/** Same-colour groups of 3+ (any rank), each in flood order from its most advanced cell along dir. */
export function findGroups(s: State, dir: Dir = 'down'): number[][] {
	const seen = new Uint8Array(N * N);
	const out: number[][] = [];
	const [sr, sc] = STEP[dir];
	const lead = (i: number): number => rc(i)[0] * sr + rc(i)[1] * sc;
	for (let i = 0; i < N * N; i++) {
		const k = colourOf(s.cells[i]);
		if (k < 0 || seen[i]) continue;
		const comp: number[] = [];
		const stack = [i];
		seen[i] = 1;
		while (stack.length) {
			const j = stack.pop()!;
			comp.push(j);
			const [r, c] = rc(j);
			for (const [dr, dc] of NEIGH) {
				if (!inside(r + dr, c + dc)) continue;
				const n = at(r + dr, c + dc);
				if (!seen[n] && colourOf(s.cells[n]) === k) {
					seen[n] = 1;
					stack.push(n);
				}
			}
		}
		if (comp.length < 3) continue;
		const set = new Set(comp);
		if (s.cfg.shapes === 'strict') {
			const keep = shapeCells(set);
			if (!keep.size) continue;
			for (const i of comp) if (!keep.has(i)) set.delete(i);
		}
		// Breadth-first from the leading cell (first in reading order on a tie), so the screen
		// can pop it outward and a fusion lands on a cell the player can predict.
		const start = comp.reduce((a, b) => (lead(b) > lead(a) || (lead(b) === lead(a) && b < a) ? b : a));
		const all = new Set(comp);
		const order = [start];
		const done = new Set([start]);
		for (let q = 0; q < order.length; q++) {
			const [r, c] = rc(order[q]);
			for (const [dr, dc] of NEIGH) {
				const n = at(r + dr, c + dc);
				if (inside(r + dr, c + dc) && all.has(n) && !done.has(n)) {
					done.add(n);
					order.push(n);
				}
			}
		}
		// The shape rule keeps the whole group's order, as the app's study does: its fusion lands on the first cell kept.
		out.push(order.filter((i) => set.has(i)));
	}
	return out;
}

/** The cells of a group lying in a row or column run of 3+ or in a 2×2 square (the shape rule). */
export function shapeCells(group: Set<number>): Set<number> {
	const keep = new Set<number>();
	for (const i of group) {
		const [r, c] = rc(i);
		if (c === 0 || !group.has(i - 1)) {
			let n = 0;
			while (c + n < N && group.has(i + n)) n++;
			if (n >= 3) for (let q = 0; q < n; q++) keep.add(i + q);
		}
		if (r === 0 || !group.has(i - N)) {
			let n = 0;
			while (r + n < N && group.has(i + n * N)) n++;
			if (n >= 3) for (let q = 0; q < n; q++) keep.add(i + q * N);
		}
		if (c < N - 1 && r < N - 1 && group.has(i + 1) && group.has(i + N) && group.has(i + N + 1)) [i, i + 1, i + N, i + N + 1].forEach((k) => keep.add(k));
	}
	return keep;
}

/** The groups a swipe would set off by itself, before any arrival: what the screen previews. */
export function previewGroups(s: State, dir: Dir, move?: LineMove): number[][] {
	const t = cloneState(s);
	if (!slide(t, dir, move)) return [];
	return findGroups(t, dir);
}

/** The shape rule's cross: the first cell, in the group's order, where a row run of 3+ meets a column run of 3+
 * and is not the end of both (a + or a T, not an L). -1 when the group holds none. */
export function crossAt(group: number[]): number {
	const set = new Set(group);
	const run = (i: number, dr: number, dc: number): [number, boolean] => {
		const [r, c] = rc(i);
		let back = 0;
		let fwd = 0;
		while (inside(r - (back + 1) * dr, c - (back + 1) * dc) && set.has(at(r - (back + 1) * dr, c - (back + 1) * dc))) back++;
		while (inside(r + (fwd + 1) * dr, c + (fwd + 1) * dc) && set.has(at(r + (fwd + 1) * dr, c + (fwd + 1) * dc))) fwd++;
		return [back + fwd + 1, back === 0 || fwd === 0];
	};
	for (const i of group) {
		const [h, rowEnd] = run(i, 0, 1);
		const [v, colEnd] = run(i, 1, 0);
		if (h >= 3 && v >= 3 && !(rowEnd && colEnd)) return i;
	}
	return -1;
}

/** True if the group holds a 2×2 square. */
export function hasSquare(group: number[]): boolean {
	const set = new Set(group);
	return group.some((i) => i % N < N - 1 && set.has(i + 1) && set.has(i + N) && set.has(i + N + 1));
}

/** The rank a group fuses into, or 0 when it explodes. */
export function fusedRank(group: number[], cells: (Block | null)[]): number {
	const top = Math.max(...group.map((i) => cells[i]!.rank));
	if (group.length < FUSE_AT || top >= MAX_RANK) return 0;
	return Math.min(MAX_RANK, top + (group.length >= LEAP_AT ? 2 : 1));
}

const POINTS = { chest: 100, rock: 20 };
/** A gem is worth three of the rank below it. */
export const gemPoints = (rank: number): number => 10 * 3 ** (rank - 1);

/**
 * One wave: explode or fuse every group, with everything it sets off. Null when nothing bursts.
 * `strike`: the cells Bijou's fireballs hit instead, without any group.
 */
function burst(s: State, dir: Dir, wave: number, strike?: number[]): Burst | null {
	const groups = strike ? [] : findGroups(s, dir);
	if (!groups.length && !strike) return null;
	const step: Burst = { t: 'burst', wave, groups, popped: [], fused: [], releases: [], comets: [], crosses: [], opened: [], thawed: [], unlocked: [], points: 0, cells: [] };

	// A big group fuses into its leading cell: that gem stays, the others fly into it.
	const born: { cell: number; rank: number }[] = [];
	const into = new Map<number, number>();
	const squares: number[] = [];
	for (const g of groups) {
		const centre = s.cfg.shapes === 'strict' ? crossAt(g) : -1;
		if (centre >= 0) step.crosses.push({ cell: centre, color: s.cells[centre]!.color });
		const rank = centre >= 0 ? 0 : fusedRank(g, s.cells);
		if (rank) {
			born.push({ cell: g[0], rank });
			for (const i of g.slice(1)) into.set(i, g[0]);
		}
		if (hasSquare(g)) squares.push(g[0]);
	}
	const keep = new Set(born.map((b) => b.cell));

	// The groups, then every blast they set off. Whatever sits beside an explosion is "touched":
	// chests open, rocks break, ice thaws. A comet strikes once the rest has settled, so it never
	// aims at a chest this wave opens anyway.
	const hit = new Map<number, boolean>(); // cell → caught by a comet
	const touch = new Map<number, boolean>();
	const queue: number[] = [];
	let late = false;
	const add = (i: number): void => {
		if (keep.has(i) || hit.has(i) || !s.cells[i]) return;
		hit.set(i, late);
		queue.push(i);
	};
	const blast = (i: number, rad: number): void => {
		const [r, c] = rc(i);
		for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) if (inside(r + dr, c + dc)) add(at(r + dr, c + dc));
	};
	const drain = (): void => {
		while (queue.length) {
			const i = queue.shift()!;
			const b = s.cells[i]!;
			if (b.kind === 'chest' || b.kind === 'rock') continue; // a hit chest or rock is not an explosion itself
			if (b.rank >= 2 && !into.has(i)) {
				step.releases.push({ cell: i, rank: b.rank, color: b.color, late });
				if (b.rank >= MAX_RANK) {
					s.cells.forEach((o, j) => { if (o && o.kind === 'gem' && o.color === b.color) add(j); });
					blast(i, 1);
				} else blast(i, b.rank - 1);
			}
			const [r, c] = rc(i);
			for (const [dr, dc] of NEIGH) {
				if (!inside(r + dr, c + dc)) continue;
				const j = at(r + dr, c + dc);
				if (s.cells[j] && !hit.has(j) && !keep.has(j) && !touch.has(j)) touch.set(j, late);
			}
		}
	};
	for (const g of groups) for (const i of g) add(i);
	for (const i of strike ?? []) add(i);
	// A cross clears its row, left to right, then its column, top to bottom.
	for (const x of step.crosses) {
		const [xr, xc] = rc(x.cell);
		for (let c = 0; c < N; c++) add(at(xr, c));
		for (let r = 0; r < N; r++) add(at(r, xc));
	}
	drain();
	// A fusion explodes too: what sits beside the gem it leaves is touched as well.
	for (const i of keep) {
		const [r, c] = rc(i);
		for (const [dr, dc] of NEIGH) {
			const j = at(r + dr, c + dc);
			if (inside(r + dr, c + dc) && s.cells[j] && !hit.has(j) && !keep.has(j) && !touch.has(j)) touch.set(j, false);
		}
	}
	late = true;
	for (const from of squares) {
		const [fr, fc] = rc(from);
		const dist = (j: number): number => Math.abs(rc(j)[0] - fr) + Math.abs(rc(j)[1] - fc);
		let to = -1;
		s.cells.forEach((o, j) => {
			if (o?.kind === 'chest' && !hit.has(j) && !touch.has(j) && (to < 0 || dist(j) < dist(to))) to = j;
		});
		if (to < 0) {
			// No chest left to aim at: the 3×3 with the most gems still standing, a flight away.
			let most = -1;
			for (let j = 0; j < N * N; j++) {
				if (dist(j) < 3) continue;
				const [r, c] = rc(j);
				let n = 0;
				for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (inside(r + dr, c + dc) && s.cells[at(r + dr, c + dc)]?.kind === 'gem' && !hit.has(at(r + dr, c + dc))) n++;
				if (n > most) { most = n; to = j; }
			}
		}
		step.comets.push({ from, to });
		blast(to, 1);
		drain();
	}

	// A chest or rock caught in a blast counts as touched; gems hit are gone.
	for (const [i, byComet] of hit) {
		const b = s.cells[i]!;
		if (b.kind === 'chest' || b.kind === 'rock') {
			if (!touch.has(i)) touch.set(i, byComet);
			continue;
		}
		step.popped.push({ id: b.id, cell: i, kind: b.kind, color: b.color, rank: b.rank, into: into.get(i) ?? -1, late: byComet });
		s.cells[i] = null;
	}
	for (const [i, byComet] of touch) {
		const b = s.cells[i];
		if (!b) continue;
		if (b.kind === 'chest') {
			// A frozen chest only thaws: the padlock and the lid wait for the next explosions.
			if (b.ice) {
				b.ice = false;
				step.thawed.push(i);
			} else if (b.lock) {
				b.lock = false;
				step.unlocked.push(i);
			} else {
				step.opened.push(i);
				step.popped.push({ id: b.id, cell: i, kind: 'chest', color: 0, rank: 1, into: -1, late: byComet });
				s.cells[i] = null;
			}
		} else if (b.kind === 'rock') {
			step.popped.push({ id: b.id, cell: i, kind: 'rock', color: 0, rank: 1, into: -1, late: byComet });
			s.cells[i] = null;
		} else if (b.ice) {
			b.ice = false;
			step.thawed.push(i);
		}
	}
	for (const b of born) {
		const g = s.cells[b.cell]!;
		s.cells[b.cell] = { ...g, rank: b.rank, ice: false };
		step.fused.push({ id: g.id, cell: b.cell, rank: b.rank, color: g.color });
	}

	s.opened += step.opened.length;
	step.points = step.popped.reduce((t, p) => t + (p.kind === 'gem' ? gemPoints(p.rank) * wave : POINTS[p.kind]), 0);
	s.score += step.points;
	step.cells = snap(s);
	return step;
}

/* ---------- A move ---------- */

/** Most refills a move can run: a safety net, the stream runs out of matches long before. */
const MAX_ROUNDS = 16;

/**
 * Swipe the board. Null when nothing moves (the swipe is refused). Otherwise the timeline: the slide,
 * every wave (burst, slide) until nothing explodes, the arrivals at the entry edge and the centre,
 * and more waves if the arrivals made a group. One centre gem per swipe, however long the cascade.
 */
/** A swipe, or a line move: one line, or a path of them (`dir` is then the last leg's). */
export function play(s: State, dir: Dir, move?: LineMove | LineSeg[] | PushMove): Step[] | null {
	if (isPush(move)) return playPush(s, dir, move);
	const path = move && (Array.isArray(move) ? move : [{ ...move, dir }]);
	if (path?.length) dir = path[path.length - 1].dir;
	if (s.status !== 'playing' || outOfMoves(s)) return null;
	if (path) {
		const before = snap(s);
		for (const seg of path) slide(s, seg.dir, seg);
		if (s.cells.every((b, i) => b?.id === before[i]?.id)) return null;
	} else if (!slide(s, dir)) return null;
	s.moves++;
	const steps: Step[] = [{ t: 'slide', cells: snap(s) }];
	const won = (): boolean => s.cfg.goal > 0 && s.opened >= s.cfg.goal;
	let wave = 0;
	for (let round = 0; round < MAX_ROUNDS && !won(); round++) {
		let burstNow = false;
		for (let b = burst(s, dir, wave + 1); b; b = won() ? null : burst(s, dir, wave + 1)) {
			wave++;
			burstNow = true;
			steps.push(b);
			s.fire = Math.min(fireFull(s.cfg), s.fire + b.popped.filter((p) => p.kind === 'gem').length);
			if (won()) break; // the last chest ends the level at once
			// After a wave a moved line stacks at the wall again (a full one stays); the rest of the board stays.
			let again = false;
			if (path) for (const seg of path) again = (!lineFull(s, seg.dir, seg.line) && slide(s, seg.dir, { ...seg, steps: N })) || again;
			else again = slide(s, dir);
			if (again) steps.push({ t: 'slide', cells: snap(s) });
		}
		if (won() || (round > 0 && !burstNow)) break;
		const a = refill(s, dir, round === 0, path);
		if (!a.ids.length) break;
		steps.push({ t: 'arrive', ids: a.ids, centre: a.centre, ...(a.mids.length > 1 ? { mids: a.mids } : {}), cells: snap(s) });
	}
	if (won()) s.status = 'won';
	else if ((!s.cells.some((b) => !b) || outOfMoves(s)) && !canBreathe(s)) s.status = 'lost';
	return steps;
}


/** A push (the push rule's test): the held gem's steps, then every wave, nothing sliding after one, then the new gems
 * from the stream: the moved line's empty cells, again while that makes a group (topped up anywhere to PUSH_LEAST the
 * first time under 'lineThenRandom'), or PUSH_SCATTER on empty cells anywhere, once. No other arrival, no wind. A full
 * board is no loss. */
function playPush(s: State, dir: Dir, move: PushMove): Step[] | null {
	if (s.status !== 'playing' || outOfMoves(s) || !move.steps.length) return null;
	const before = snap(s);
	pushAll(s, move);
	if (s.cells.every((b, i) => b?.id === before[i]?.id)) return null;
	s.moves++;
	const line = pushLine(move.steps[0], move.cell);
	const steps: Step[] = [{ t: 'slide', cells: snap(s) }];
	const won = (): boolean => s.cfg.goal > 0 && s.opened >= s.cfg.goal;
	let wave = 0;
	for (let round = 0; round < MAX_ROUNDS && !won(); round++) {
		let burstNow = false;
		for (let b = burst(s, dir, wave + 1); b; b = won() ? null : burst(s, dir, wave + 1)) {
			wave++;
			burstNow = true;
			steps.push(b);
			s.fire = Math.min(fireFull(s.cfg), s.fire + b.popped.filter((p) => p.kind === 'gem').length);
			if (won()) break;
		}
		if (won() || (round > 0 && !burstNow)) break;
		const scatter = move.fill === 'random';
		if (scatter && round > 0) break;
		const ids: number[] = [];
		const drops: number[] = [];
		const put = (i: number, drop: boolean): void => {
			const a = arrivalAt(s.cfg, s.arrivals++, fifthNow(s));
			const b = block(s, a.kind, a.color);
			s.cells[i] = b;
			ids.push(b.id);
			if (drop) drops.push(b.id);
		};
		if (scatter) for (const i of scatterCells(s, PUSH_SCATTER)) put(i, true);
		else {
			for (const i of line) if (!s.cells[i]) put(i, false);
			if (move.fill === 'lineThenRandom' && round === 0) for (const i of scatterCells(s, PUSH_LEAST - ids.length)) put(i, true);
		}
		if (!ids.length) break;
		// Scattered gems drop in where they land, as the centre gems do; a line's slide in from the edge.
		steps.push({ t: 'arrive', ids, centre: drops[0] ?? -1, ...(drops.length > 1 ? { mids: drops } : {}), cells: snap(s) });
	}
	if (won()) s.status = 'won';
	else if (outOfMoves(s) && !canBreathe(s)) s.status = 'lost';
	return steps;
}

/** No swipe left: the level's limit is reached. */
export const outOfMoves = (s: State): boolean => s.limit > 0 && s.moves >= s.limit;

/** Swipes left before the limit, or Infinity without one. */
export const movesLeft = (s: State): number => (s.limit > 0 ? Math.max(0, s.limit - s.moves) : Infinity);

/**
 * A lost level plays on: `more` swipes past the ones played (when it has a limit) and Bijou's gauge full,
 * so a full board can be breathed clear. False unless the level was lost.
 */
export function revive(s: State, more: number): boolean {
	if (s.status !== 'lost') return false;
	if (s.limit > 0) s.limit = Math.max(s.limit, s.moves) + more;
	s.fire = fireFull(s.cfg);
	s.status = 'playing';
	return true;
}

/* ---------- Bijou's breath ---------- */

/** A cell and its neighbours, the 3×3 a fireball blows up. */
function around(i: number): number[] {
	const [r, c] = rc(i);
	const out: number[] = [];
	for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (inside(r + dr, c + dc)) out.push(at(r + dr, c + dc));
	return out;
}

/** The gems that fill the dragon's gauge on this board: Bijou's by day, Perle's at night. */
export const fireFull = (cfg: EclatsCfg): number => (cfg.night ? NIGHT_FIRE_FULL : FIRE_FULL);

export const canBreathe = (s: State): boolean => s.status === 'playing' && s.fire >= fireFull(s.cfg);

/** Where the fireballs land: on the chests first, nearest Bijou's corner (top right), then on the 3×3 with the most gems left. */
export function fireTargets(s: State): number[] {
	const dist = (i: number): number => rc(i)[0] + (N - 1 - rc(i)[1]);
	const hit = new Set<number>();
	const balls: number[] = [];
	const take = (i: number): void => {
		balls.push(i);
		for (const j of around(i)) hit.add(j);
	};
	const chests = s.cells.map((b, i) => (b?.kind === 'chest' ? i : -1)).filter((i) => i >= 0).sort((a, b) => dist(a) - dist(b) || a - b);
	for (const i of chests) if (balls.length < FIREBALLS && !hit.has(i)) take(i);
	while (balls.length < FIREBALLS) {
		let best = 0;
		let most = -1;
		for (let i = 0; i < N * N; i++) {
			if (balls.includes(i)) continue;
			const n = around(i).filter((j) => !hit.has(j) && s.cells[j]?.kind === 'gem').length;
			if (n > most) {
				most = n;
				best = i;
			}
		}
		take(best);
	}
	return balls;
}

/**
 * The dragon breathes: the gauge empties and, by day, Bijou's three fireballs blow up a 3×3 each, opening what
 * they touch like any explosion; at night Perle fuses half the gems instead (pearlBreath). Not a swipe: nothing
 * slides, nothing arrives, the move count stays. Null unless the gauge is full.
 */
export function breathe(s: State): Step[] | null {
	if (!canBreathe(s)) return null;
	s.fire = 0;
	const steps = s.cfg.night ? pearlBreath(s) : fireballs(s);
	if (s.cfg.goal > 0 && s.opened >= s.cfg.goal) s.status = 'won';
	else if (outOfMoves(s)) s.status = 'lost';
	return steps;
}

/** Bijou's fireballs: where they land, then their one wave. */
function fireballs(s: State): Step[] {
	const balls = fireTargets(s);
	const steps: Step[] = [{ t: 'breath', balls, cells: snap(s) }];
	steps.push(burst(s, 'down', 1, balls.flatMap(around))!);
	return steps;
}

/**
 * Perle's breath, at night: the gems of each colour, frozen ones aside, pair up in reading order and fuse, the second
 * into the first, a rank up (an odd one out stays as it is). Then whatever groups that made go off, wave after wave,
 * nothing sliding. Like Bijou's fireballs, the gems it destroys feed no gauge.
 */
function pearlBreath(s: State): Step[] {
	const pairs: [number, number][] = [];
	for (let colour = 0; colour < 5; colour++) {
		const gems = s.cells.map((b, i) => (b?.kind === 'gem' && !b.ice && b.color === colour ? i : -1)).filter((i) => i >= 0);
		for (let k = 0; k + 1 < gems.length; k += 2) {
			const [keep, gone] = [gems[k], gems[k + 1]];
			const a = s.cells[keep]!;
			s.cells[keep] = { ...a, rank: Math.min(MAX_RANK, Math.max(a.rank, s.cells[gone]!.rank) + 1) };
			s.cells[gone] = null;
			pairs.push([keep, gone]);
		}
	}
	const steps: Step[] = [{ t: 'pearl', pairs, cells: snap(s) }];
	for (let wave = 1; ; wave++) {
		const b = burst(s, 'down', wave);
		if (!b) break;
		steps.push(b);
		if (s.cfg.goal > 0 && s.opened >= s.cfg.goal) break; // the last chest ends the level at once
	}
	return steps;
}

/* ---------- Reading the board ---------- */

export const countWaves = (steps: Step[]): number => steps.filter((x) => x.t === 'burst').length;
export const emptyCells = (s: State): number => s.cells.filter((b) => !b).length;
export const chestsLeft = (s: State): number => s.cells.filter((b) => b?.kind === 'chest').length;
