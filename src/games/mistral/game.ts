import { trackEvent } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { dailyDifficultyIndex, dailyTierOrdinal } from '../../lib/leaderboard';
import { dailyNumber, loadDailyPools, pickDaily, type DailyBoard } from './daily';
import { after, colorsPresent, count, drain, drop, parseRows, play, roll, settleRoll, slide, squareBoard, turnGrid, type Dir, type Rolled, type Rule, type Step, type Trace } from './engine';
import { PALETTE, RULES, starsFor } from './levels';
import NIVEAUX from './niveaux.json';
import { GAME_NAME, HOW_TO, HOW_TO_END, PLAY_RULE } from './settings';
import { levelsFor, readTest, TEST_KEY, testUrl, writeTest, type AnyLevel, type TestPrefs } from './variants';
import { levelParam, mergeSaved, readSaved, type Saved } from './save';
import { note, sfx } from './sound';

// ?regle= picks the rule set; each keeps its own progress. The first set's levels changed, hence v2.
// ?regle=tour: « Tour complet », a test where the board rolls a quarter turn onto the chosen side (engine.ts roll).
// ?regle=gravite: « Gravité », a test where everything is glued and a tapped colour comes loose and falls.
// ?regle=filtre: « Filtre », everything falls, and only the chosen colour passes the grille at the bottom.
// Without ?regle the game plays PLAY_RULE (settings.ts), with its 100 levels, its pictures (?images) and its daily (?defi).
const RULE: Rule | 'tour' | 'gravite' | 'filtre' = (() => {
	const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('regle');
	return q === 'classique' || q === 'roule' || q === 'rassemble' || q === 'tour' || q === 'gravite' || q === 'filtre' ? q : PLAY_RULE;
})();
const TOUR = RULE === 'tour';
/** Gravité and Filtre share their play: taps, quarter turns, the square frame and the tray. */
const GRAVITE = RULE === 'gravite' || RULE === 'filtre';
const FILTRE = RULE === 'filtre';
// &billes: Filtre with one colour made of marbles, which roll off a cube's edge.
const BILLES = FILTRE && typeof location !== 'undefined' && new URLSearchParams(location.search).has('billes');
const FILT_NOTE = 'Filtre (test) : tout tombe, comme un tas. Le bas du cadre est une grille : seule la couleur choisie la traverse et tombe dans le bac, là où elle touche la grille ; le reste s’y pose. Touchez une couleur pour la choisir ; tournez le cadre d’un quart de tour (← →) : tout retombe vers le nouveau bas. Chaque toucher et chaque tour compte un coup.';
const GRAV_NOTE = 'Gravité (test) : tout est collé. Touchez une couleur : elle seule se décolle et tombe par le bas du cadre, qui est ouvert, ou se pose sur ce qui la retient. Tournez le cadre d’un quart de tour (← →) : la couleur décollée coule vers le nouveau bas. Toucher une autre couleur recolle la précédente. Chaque toucher et chaque tour compte un coup. Ce qui tombe remplit le bac.';
const TOUR_NOTE = 'Tour complet (test) : le cadre bascule d’un quart de tour du côté choisi. La couleur choisie glisse et tombe de ce côté, puis le reste retombe sur le nouveau sol. On peut basculer même si rien ne tombe : ça compte un coup.';
const BILLES_NOTE = ' Les billes (rondes) roulent : posées sur le bord d’un cube, elles descendent en diagonale, à gauche d’abord, sinon à droite. Les cubes s’empilent.';
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
// &sansbac: Gravité and Filtre without the tray; what falls leaves the screen.
const NOBAC = GRAVITE && params.has('sansbac');
// ?test: a panel to switch rule, marbles, tray and board on the same level; the choices are kept in this browser.
const TEST = params.has('test');
/** The game as players will see it: no ?regle, no ?test. */
const PUBLIC = !TEST && !params.has('regle');
// ?grand (tests) or ?images: the 32×32 pictures, with their own progress.
const GRAND = params.has('grand') || params.has('images');
// ?defi: the day's board, for the rules that have daily pools.
const DEFI = params.has('defi') && !GRAND;
const DAILY_POOLS: Partial<Record<string, () => Promise<DailyBoard[][]>>> = { classique: loadDailyPools };
/** The 100 levels exist for the classique rule; the other rules play their 20 test levels until theirs are made. */
const HUNDRED = PUBLIC && !GRAND && !DEFI && RULE === 'classique';
const STORE = DEFI
	? `mistral:v2:${RULE}:defi:${typeof location === 'undefined' ? 0 : dailyNumber()}`
	: `mistral:v2:${RULE}${BILLES ? ':billes' : ''}${GRAND ? ':grand' : ''}${HUNDRED ? ':cent' : ''}`;
/** The day's board is added once its pool is loaded. */
const LEVELS: AnyLevel[] = DEFI ? [] : HUNDRED ? NIVEAUX.map((l) => ({ ...l, chain: 0 })) : levelsFor(RULE, GRAND, BILLES);
const RATE_AFTER = 5;

/** Tour complet: a cube during a roll, in the board's frame before the turn; x runs along its row toward the side. */
interface RollCube {
	id: number;
	x: number;
	y: number;
	v: number;
	/** Where it stops sliding (the chosen colour) and where it lands once the board is on its side. */
	t1: number;
	t2: number;
	/** The chosen colour: it slides as soon as the slope beats friction. */
	slips: boolean;
	out: boolean;
	at1: boolean;
	gone: boolean;
}

interface Flyer {
	color: string;
	/** The cube's top-left corner in cells from the board's, so a resize or a scroll carries it along. */
	x: number;
	y: number;
	vx: number;
	vy: number;
	edge: number;
	dir: Dir;
	rot: number;
	spin: number;
	falling: boolean;
	delay: number;
}

interface Anim {
	t: number;
	slideDur: number;
	/** Each cube's cell before the move, after the slide, then after each tick of falls and rolls. */
	start: Map<number, number>;
	frames: Map<number, number>[];
	/** Cubes drawn by the animation, not from the grid. */
	ids: Set<number>;
	/** Leaving cubes not launched yet: at which tick, from which cell. */
	pending: { id: number; from: number; tick: number; burst: boolean }[];
	dir: Dir;
}

const GRAV = 60; // cells / s²
const SLIDE_SPEED = 30; // cells / s
const TICK = 0.055; // s per cell of fall or roll
// Tour complet: the board tips over in TIP s, faster and faster like a falling box, then bounces once.
const TIP = 0.5;
const BOUNCE = 0.16;
/** Friction of the chosen colour: it starts to slide past 8°. */
const SLIP = Math.tan((8 * Math.PI) / 180);
/** px / s²: the rest falling onto the new floor once the board has landed, the same on screen whatever the cube size. */
const FALL_PX = 9500;
// Gravité: px / s² of a falling cube, and the board's quarter turn.
const DROP_PX = 4200;
const TURN_T = 0.42;

/** Gravité: a loose cube falling, in px from the board's top left corner; it rests at `to`, or (null) falls through
 *  the open bottom into the tray's column under it. */
interface Dropper {
	id: number;
	x: number;
	y: number;
	v: number;
	to: number | null;
	col: number;
	/** Start and end, in px: a marble that rolls slides sideways as it falls. */
	x0: number;
	y0: number;
	tx: number;
	ty: number;
}

function load(): Saved {
	try {
		return readSaved(localStorage.getItem(STORE), LEVELS.length);
	} catch {
		// Storage blocked (private mode, cookies off).
		return { done: {} };
	}
}

/** Another tab may have won levels since this one read the save: what storage holds now is folded in first. */
function save(s: Saved): void {
	try {
		mergeSaved(s, readSaved(localStorage.getItem(STORE), LEVELS.length));
		localStorage.setItem(STORE, JSON.stringify(s));
	} catch {
		/* private mode */
	}
}

const lums = new Map<string, number>();
function lum(hex: string): number {
	const hit = lums.get(hex);
	if (hit !== undefined) return hit;
	const n = parseInt(hex.slice(1), 16);
	const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
	lums.set(hex, l);
	return l;
}

const shades = new Map<string, string>();
function shadeOf(hex: string, k: number): string {
	const key = `${hex}${k}`;
	let v = shades.get(key);
	if (v === undefined) shades.set(key, (v = shade(hex, k)));
	return v;
}

function shade(hex: string, k: number): string {
	const n = parseInt(hex.slice(1), 16);
	const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
	return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

/** A cube's fill: a shade lighter or darker by id, so a flat area does not look printed. */
function cubeFill(hex: string, id: number): string {
	const j = ((((id * 2654435761) >>> 0) % 5) - 2) * 0.025;
	return j ? shadeOf(hex, j) : hex;
}

/** Under this cube size (32-cube pictures on a phone) moving cubes are drawn in batches: one path per fill and no
 *  light strips (a pixel wide there), so a thousand of them cost a few dozen fills a frame, not three thousand. */
const BATCH_BELOW = 14;
/** Filtre with marbles: 1 for the ids drawn round. */
let roundId = new Uint8Array(0);
const batch = new Map<string, number[]>();
/** The outline of a fill's cubes, as drawCube gives very light ones (and very dark ones in dark mode). */
const batchEdge = new Map<string, string>();

function batchCube(hex: string, id: number, dark: boolean, x: number, y: number, rot: number): void {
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

function flushCubes(ctx: CanvasRenderingContext2D, s: number): void {
	const h = (s - (s < 10 ? 0 : Math.max(1, s * 0.08))) / 2;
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
function drawCube(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, hex: string, dark: boolean, id: number, rot = 0, ring = false): void {
	// Small cubes touch: a pixel of gap is a fifth of a 5 px cube, and the picture turns into a grid.
	const gap = s < 10 ? 0 : Math.max(1, s * 0.08);
	const sz = s - gap;
	const r = Math.min(4, sz * 0.14);
	if (roundId[id]) {
		drawMarble(ctx, cx, cy, sz, hex, dark, id, ring);
		return;
	}
	ctx.save();
	ctx.translate(cx, cy);
	if (rot) ctx.rotate(rot);
	ctx.fillStyle = cubeFill(hex, id);
	// Under a pixel and a half the rounding does not show: a plain square is far cheaper for a 48-cube picture.
	if (r < 1.5) ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
	else {
		roundRect(ctx, -sz / 2, -sz / 2, sz, sz, r);
		ctx.fill();
	}
	if (sz > 8) {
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

/** The board's tilt at time t of a roll, in radians: 0 flat, π/2 on its side. */
function tipAngle(t: number): number {
	if (t < TIP) return (Math.PI / 2) * (t / TIP) ** 2;
	if (t < TIP + BOUNCE) return Math.PI / 2 - 0.09 * Math.sin((Math.PI * (t - TIP)) / BOUNCE);
	return Math.PI / 2;
}

/** How far a cube slides by the time the board is at 80° under unit gravity: the slide's gravity is scaled so
 *  the farthest cube of the chosen colour is off the board before the board lands. */
const REACH = (() => {
	let v = 0;
	let x = 0;
	const dt = 1 / 600;
	for (let t = 0; t < TIP * Math.sqrt(80 / 90); t += dt) {
		const th = tipAngle(t);
		v += Math.max(0, Math.sin(th) - SLIP * Math.cos(th)) * dt;
		x += v * dt;
	}
	return x;
})();

export function start(root: HTMLElement): void {
	const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
	root.classList.toggle('ms-grand', GRAND);
	const listView = $('.ms-list');
	const playView = $('.ms-play');
	const grid = $('.ms-levels');
	const canvas = $<HTMLCanvasElement>('.ms-board');
	const ctx = canvas.getContext('2d')!;
	const fx = $<HTMLCanvasElement>('.ms-fx');
	const fxCtx = fx.getContext('2d')!;
	const chips = $('.ms-chips');
	const msg = $('.ms-msg');
	const head = $('.ms-head-level');
	const movesEl = $('.ms-moves');
	const btnL = $<HTMLButtonElement>('.ms-left');
	const btnR = $<HTMLButtonElement>('.ms-right');
	const cntL = $('.ms-left .ms-count');
	const cntR = $('.ms-right .ms-count');
	const win = $('.ms-win');
	const mute = $<HTMLButtonElement>('.ms-mute');
	const solbar = $('.ms-solbar');
	const solText = $('.ms-sol-text');
	const solPrev = $<HTMLButtonElement>('.ms-sol-prev');
	const solNext = $<HTMLButtonElement>('.ms-sol-next');
	const trayEl = $<HTMLCanvasElement>('.ms-tray');
	const tctx = trayEl.getContext('2d')!;
	trayEl.hidden = !GRAVITE || NOBAC;

	const saved = load();
	/** The daily: no win yet today, so this one goes to the board; the line to share; the board's React root. */
	let dailyFirst = false;
	let shareText = '';
	let lbRoot: { render(n: unknown): void } | null = null;
	sfx.on = !saved.mute;

	let li = 0;
	let W = 0;
	let H = 0;
	let cells: Int8Array = new Int8Array(0);
	let ids: Int16Array = new Int16Array(0);
	let idColor: string[] = [];
	/** Each cube's colour index, by id (an id is the cube's cell at the level's start). */
	let idC: Int8Array = new Int8Array(0);
	let chars: string[] = [];
	let hist: { cells: Int8Array; ids: Int16Array; chain: number; W: number; H: number; loose?: number; tray?: string[][] }[] = [];
	/** Gravité: the loose colours (a bit each), the board turning, the cubes falling and the tray's columns, bottom up. */
	let loose = 0;
	/** Filtre with marbles: the colours made of marbles, a bit each. */
	let marb = 0;
	let gturn: { t: number; d: Dir; g0: Int8Array; ids0: Int16Array; then: () => void } | null = null;
	let drops: Dropper[] = [];
	const moving = new Set<number>();
	let tray: string[][] = [];
	let trayH = 0;
	/** Tour complet: the roll being shown, drawn on the effects layer while the board's own canvas stays empty. */
	let rolling: { r: Rolled; d: Dir; t: number; g1: number; cubes: RollCube[]; landed: boolean; whoosh: boolean; bg: string } | null = null;
	let moves = 0;
	let undos = 0;
	let sel = -1;
	// The colour was picked by the game (the chosen one has gone): a second tap while the gust still plays is
	// ignored, so a double tap never blows a colour the player has not seen chosen.
	let autoSel = false;
	let busyUntil = 0;
	/** The finger or button down on the board: where, and the colour under it then. */
	let down: { x: number; y: number; id: number; color: number } | null = null;
	let anim: Anim | null = null;
	let shake = 0;
	let shakeDir: Dir = 1;
	let flyers: Flyer[] = [];
	let won = false;
	let winTimer = 0;
	let bestChain = 0;
	// The solution walk-through: the next move to show (-1 when closed), and whether this attempt used it (no stars).
	let solStep = -1;
	let solUsed = false;
	/** A step of the solution: a colour and a side; in Gravité a tap is [colour, 0] and a turn [-1, side]. */
	let solMoves: [number, Dir | 0][] = [];
	const rule: Rule = TOUR || GRAVITE ? 'classique' : RULE;
	let s = 30;
	let cssW = 0;
	let cssH = 0;
	let raf = 0;
	let last = 0;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	// ?ralenti plays the moves at 15 % speed, to film or show the fall.
	const pace = new URLSearchParams(location.search).has('ralenti') ? 0.15 : 1;
	const dark = () => document.documentElement.classList.contains('theme-dark');

	// ---------- level list ----------
	// Every level is open while the game is tested (Raphaël, 2026-12-17).
	function renderList(): void {
		grid.innerHTML = '';
		LEVELS.forEach((lv, i) => {
			const d = saved.done[i];
			const b = document.createElement('button');
			b.className = 'ms-tile';
			b.dataset.level = String(i + 1);
			const stars = d ? '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars) : '';
			b.innerHTML = `<span class="ms-tile-n">${i + 1}</span><span class="ms-tile-t">${lv.title}</span><span class="ms-tile-s" aria-hidden="true">${stars}</span><span class="ms-tile-b">${d ? `${d.best} coups · par ${lv.par}` : `par ${lv.par}`}</span>`;
			if (GRAND) {
				b.classList.add('ms-tile-img');
				b.prepend(thumb(lv.rows));
			}
			b.setAttribute('aria-label', `Niveau ${i + 1}, ${lv.title}${d ? `, ${d.stars} étoiles, meilleur ${d.best} coups` : ''}`);
			b.addEventListener('click', () => open(i));
			grid.appendChild(b);
		});
		const n = Object.keys(saved.done).length;
		$('.ms-progress').textContent = n ? `${n} niveau${n > 1 ? 'x' : ''} sur ${LEVELS.length} réussi${n > 1 ? 's' : ''}.` : '';
	}

	/** A picture drawn small, a few pixels a cube, for the gallery. */
	function thumb(rows: string[]): HTMLCanvasElement {
		const c = document.createElement('canvas');
		const n = Math.max(rows.length, ...rows.map((r) => r.length));
		const k = Math.max(1, Math.floor(96 / n));
		c.width = c.height = n * k;
		c.className = 'ms-thumb';
		c.setAttribute('aria-hidden', 'true');
		const g = c.getContext('2d');
		if (!g) return c;
		rows.forEach((r, y) => {
			for (let x = 0; x < r.length; x++) {
				const p = PALETTE[r[x]];
				if (!p) continue;
				g.fillStyle = p[0];
				g.fillRect(x * k, y * k, k, k);
			}
		});
		return c;
	}

	function showList(): void {
		clearTimeout(winTimer);
		cancelAnim();
		urlLevel(null);
		playView.hidden = true;
		listView.hidden = false;
		renderList();
	}

	// ---------- a level ----------
	function open(i: number): void {
		li = i;
		urlLevel(i + 1);
		listView.hidden = true;
		playView.hidden = false;
		reset();
		trackEvent('mistral:level_start', { level: i + 1, rule: RULE });
		window.scrollTo({ top: 0 });
	}

	function reset(): void {
		// Tour complet: a square frame, so a roll never changes the board's shape.
		const b = TOUR || GRAVITE ? squareBoard(parseRows(LEVELS[li].rows)) : parseRows(LEVELS[li].rows);
		W = b.W;
		H = b.H;
		chars = b.chars;
		cells = b.cells;
		ids = new Int16Array(cells.length).map((_, i) => (cells[i] >= 0 ? i : -1));
		idC = cells.slice();
		idColor = Array.from(cells, (c) => (c >= 0 ? PALETTE[chars[c]][0] : ''));
		const m = LEVELS[li].marb;
		marb = BILLES && m ? 1 << chars.indexOf(m) : 0;
		roundId = Uint8Array.from(idC, (c) => (c >= 0 && (marb >> c) & 1 ? 1 : 0));
		// Marbles on an edge have already rolled: the level opens on a resting heap.
		if (marb) settleRoll(cells, W, H, marb, ids);
		hist = [];
		bestChain = 0;
		closeSolution();
		solUsed = false;
		moves = 0;
		undos = 0;
		cancelAnim();
		won = false;
		clearTimeout(winTimer);
		win.hidden = true;
		sel = GRAVITE ? -1 : firstColor();
		autoSel = false;
		loose = 0;
		tray = Array.from({ length: W }, () => []);
		head.textContent = DEFI ? LEVELS[li].title : `Niveau ${li + 1} · ${LEVELS[li].title}`;
		say(FILTRE ? 'Touchez une couleur : seule celle-là traverse la grille du bas. Tournez le cadre (← →) : tout retombe vers le nouveau bas.' : GRAVITE ? 'Touchez une couleur : elle se décolle et tombe. Tournez le cadre (← →) pour qu’elle continue de couler.' : TOUR ? 'Glissez un cube à gauche ou à droite : l’image roule de ce côté.' : 'Glissez un cube à gauche ou à droite : toute sa couleur suit le vent.');
		renderChips();
		layout();
		hud();
		draw();
		drawTray();
	}

	/** ?niveau= follows the level shown, so a reload or a shared link opens it again. */
	function urlLevel(n: number | null): void {
		const u = new URL(location.href);
		if (n === null) u.searchParams.delete('niveau');
		else u.searchParams.set('niveau', String(n));
		if (TEST) testLevel(n === null ? -1 : n - 1);
		try {
			history.replaceState(history.state, '', u);
		} catch {
			/* sandboxed frame */
		}
	}

	function firstColor(): number {
		const pr = colorsPresent(cells, chars.length);
		return pr.indexOf(true);
	}

	function say(t: string): void {
		msg.textContent = t;
	}

	function hud(): void {
		const lv = LEVELS[li];
		movesEl.textContent = `Coups : ${moves} · par : ${lv.par}${undos ? ` · annulés : ${undos}` : ''}`;
		$('.ms-why').textContent = lv.bound !== undefined
			? `Mode test : par ${lv.par} = la meilleure solution trouvée${lv.par === lv.bound ? ', et c\'est le minimum' : lv.bound > 1 ? `, impossible en moins de ${lv.bound}` : ''} ; le joueur glouton en fait ${lv.greedy}.`
			: `Pourquoi c'est dur : par ${lv.par}, le joueur glouton (toujours le plus de cubes) en fait ${lv.greedy}${lv.chain ? `, la meilleure solution fait tomber ${lv.chain} cube${lv.chain > 1 ? 's' : ''} en chaîne` : ''}.`;
		for (const [btn, cnt, d] of [[btnL, cntL, -1], [btnR, cntR, 1]] as const) {
			const n = exitCount(d);
			cnt.textContent = n < 0 ? '–' : String(n);
			btn.classList.toggle('ms-dead', n < 0);
		}
	}

	function exitCount(d: Dir): number {
		if (GRAVITE) {
			if (won || gturn) return -1;
			if (!loose) return 0;
			const t = turnGrid(cells, W, H, d);
			if (!FILTRE) return drop(t, W, H, loose)?.gone ?? 0;
			settleRoll(t, W, H, marb);
			return drain(t, W, H, 31 - Math.clz32(loose), undefined, marb).gone;
		}
		if (sel < 0 || won) return -1;
		if (TOUR) return rolling ? -1 : roll(cells, W, H, sel, d).step.gone;
		const g = cells.slice();
		const st = play(g, W, H, sel, d, undefined, rule);
		return st ? st.gone : -1;
	}

	function renderChips(): void {
		chips.innerHTML = '';
		const pr = colorsPresent(cells, chars.length);
		if (GRAVITE) {
			if (sel >= 0 && !pr[sel]) sel = -1;
		} else if (sel >= 0 && !pr[sel]) {
			sel = firstColor();
			autoSel = true;
		}
		chars.forEach((ch, c) => {
			if (!pr[c]) return;
			const b = document.createElement('button');
			b.className = (marb >> c) & 1 ? 'ms-chip ms-chip-bille' : 'ms-chip';
			b.style.background = PALETTE[ch][0];
			b.setAttribute('aria-label', `${(marb >> c) & 1 ? 'Billes' : 'Couleur'} ${PALETTE[ch][1]}`);
			b.setAttribute('aria-pressed', String(c === sel));
			b.dataset.c = String(c);
			b.addEventListener('click', () => select(c));
			chips.appendChild(b);
		});
	}

	function select(c: number): void {
		if (won) return;
		if (GRAVITE) {
			if (solStep >= 0) closeSolution();
			tapMove(c);
			return;
		}
		if (solStep >= 0 && solStep < solMoves.length && c !== solMoves[solStep][0]) closeSolution();
		sel = c;
		autoSel = false;
		sfx.pick();
		chips.querySelectorAll<HTMLElement>('.ms-chip').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.c) === c)));
		say(`Couleur : ${PALETTE[chars[c]][1]}. Soufflez à gauche ou à droite.`);
		hud();
		draw();
	}

	function finishAnim(): void {
		if (anim) for (const e of anim.pending) launch(e.id, e.from, anim.dir, e.burst, 0);
		anim = null;
	}

	/** Stops a move's animation and its flying cubes: the board is about to show another position. */
	function cancelAnim(): void {
		dropRoll();
		dropGrav();
		anim = null;
		autoSel = false;
		busyUntil = 0;
		// A finger still down belongs to the position that is going away.
		down = null;
		flyers = [];
		shake = 0;
		fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
	}

	function gust(d: Dir, fromSol = false): boolean {
		if (won) return false;
		if (!fromSol && autoSel && (anim || performance.now() < busyUntil)) return false;
		if (!fromSol && solStep >= 0) closeSolution();
		if (sel < 0 && !GRAVITE) {
			sfx.bonk();
			say('Choisissez d’abord une couleur.');
			return false;
		}
		if (GRAVITE) return turnMove(d);
		if (anim) finishAnim();
		if (TOUR) return rollMove(d);
		const g = cells.slice();
		const nid = ids.slice();
		const before = cellsOf(nid);
		const st = slide(g, W, H, sel, d, nid);
		if (!st) {
			sfx.bonk();
			if (!reduced) shake = 0.3;
			shakeDir = d;
			say(`Rien ne bouge vers la ${d < 0 ? 'gauche' : 'droite'} : cette couleur est calée.`);
			kick();
			return false;
		}
		const mid = cellsOf(nid);
		const trace: Trace = { frames: [], exits: [], bursts: [] };
		st.chain = after(g, W, H, d, rule, nid, trace);
		st.gone += st.chain;
		hist.push({ cells, ids, chain: bestChain, W, H });
		bestChain = Math.max(bestChain, st.chain);
		cells = g;
		ids = nid;
		moves++;

		const frames = [mid, ...trace.frames.map(cellsOf)];
		const moving = new Set<number>();
		let maxSlide = 0;
		for (const [id, at] of before) {
			const m = mid.get(id);
			if (m !== undefined && m !== at) maxSlide = Math.max(maxSlide, Math.abs((m % W) - (at % W)));
			for (let k = 0; k < frames.length; k++) {
				const prev = k ? frames[k - 1].get(id) : at;
				if (frames[k].get(id) !== prev) moving.add(id);
			}
		}
		for (const e of [...trace.exits, ...trace.bursts]) moving.add(e.id);
		const slideDur = maxSlide ? Math.min(0.32, Math.max(0.1, maxSlide / SLIDE_SPEED)) : st.gone ? 0.08 : 0;
		const pending = [...trace.exits.map((e) => ({ ...e, burst: false })), ...trace.bursts.map((e) => ({ ...e, burst: true }))];
		anim = { t: 0, slideDur, start: before, frames, ids: moving, pending, dir: d };
		const animDur = slideDur + trace.frames.length * TICK;
		busyUntil = performance.now() + Math.max(250, reduced ? 0 : (animDur * 1000) / pace);
		if (reduced) {
			anim = null;
			for (const e of pending) launch(e.id, e.from, d, e.burst, 0);
		}

		// The cubes blown off roll to the edge, then tumble off the screen.
		for (const e of st.exits) launch(e.id, e.from, d, false, 0);

		if (st.gone > 0) {
			sfx.whoosh();
			const n = Math.min(7, 2 + Math.ceil(st.gone / 6));
			const t0 = sfx.now() + 0.07;
			for (let k = 0; k < n; k++) sfx.box(note(sel + k), t0 + k * 0.06, 0.05);
		} else sfx.slide();
		// Under reduced motion the board jumps to its end: its sounds come at once.
		if (trace.frames.length) sfx.thud(reduced ? 0.05 : animDur / pace, 0.1);
		if (trace.bursts.length) sfx.box(note(sel + 7), sfx.now() + (reduced ? 0 : slideDur / pace) + 0.1, 0.07);

		const left = count(cells);
		const chainWord = st.chain ? ` (dont ${st.chain} en chaîne)` : '';
		say(
			st.gone
				? `${st.gone} cube${st.gone > 1 ? 's' : ''} envolé${st.gone > 1 ? 's' : ''}${chainWord}${left ? '' : ' : l’image est défaite !'}`
				: `${moving.size} cube${moving.size > 1 ? 's ont' : ' a'} bougé, rien n’est sorti.`,
		);
		renderChips();
		hud();
		if (!left) {
			won = true;
			const stars = recordWin();
			winTimer = window.setTimeout(() => showWin(stars), reduced ? 200 : (animDur * 1000 + 700) / pace);
		}
		kick();
		return true;
	}

	function restore(h: (typeof hist)[number]): void {
		const resized = h.W !== W || h.H !== H;
		cells = h.cells;
		ids = h.ids;
		bestChain = h.chain;
		W = h.W;
		H = h.H;
		if (h.loose !== undefined) loose = h.loose;
		if (h.tray) {
			tray = h.tray;
			sel = loose ? 31 - Math.clz32(loose) : -1;
			drawTray();
		}
		if (resized) layout();
	}

	// ---------- Tour complet: the board tips onto a side ----------
	function rollMove(d: Dir): boolean {
		completeRoll();
		const r = roll(cells, W, H, sel, d, ids);
		hist.push({ cells, ids, chain: bestChain, W, H });
		moves++;
		const gone = r.step.gone;
		say(gone ? `${gone} cube${gone > 1 ? 's' : ''} tombé${gone > 1 ? 's' : ''}${count(r.g) ? '' : ' : l’image est défaite !'}` : 'Rien n’est tombé, mais le cadre a basculé.');
		const slid = cellsOf(r.slid!);
		const packed = cellsOf(r.packed!);
		const cubes: RollCube[] = [];
		let far = 0;
		for (const [id, i] of cellsOf(ids)) {
			const x = i % W;
			const s1 = slid.get(id);
			const p = packed.get(id);
			const slips = idC[id] === sel;
			const k: RollCube = { id, x, y: (i / W) | 0, v: 0, t1: s1 === undefined ? x : s1 % W, t2: p === undefined ? x : p % W, slips, out: s1 === undefined, at1: !slips || s1 === i, gone: false };
			if (!k.at1) far = Math.max(far, k.out ? (d > 0 ? W - 0.5 - x : x + 0.5) : Math.abs(k.t1 - x));
			cubes.push(k);
		}
		const bg = getComputedStyle(canvas).backgroundColor;
		rolling = { r, d, t: 0, g1: Math.max(60, far / REACH), cubes, landed: false, whoosh: false, bg };
		// The game is in the end state at once (the roll is only drawn): the solution's next step reads it.
		cells = r.g;
		ids = r.ids!;
		if (reduced) landRoll();
		else {
			canvas.style.background = 'transparent';
			busyUntil = performance.now() + ((TIP + BOUNCE + 0.3) * 1000) / pace;
		}
		hud();
		kick();
		return true;
	}

	/** One frame of the roll: the board tips, the chosen colour slides once the slope beats friction and what reaches
	 *  the edge falls off; once the board has landed on its side, the rest drops onto it. */
	function stepRoll(dt: number): void {
		const ro = rolling!;
		ro.t += dt;
		const th = tipAngle(ro.t);
		const a1 = ro.g1 * Math.max(0, Math.sin(th) - SLIP * Math.cos(th));
		if (ro.t >= TIP && !ro.landed) {
			ro.landed = true;
			sfx.thud(0, 0.14);
		}
		const d = ro.d;
		let busy = false;
		let rect: DOMRect | undefined;
		for (const k of ro.cubes) {
			if (k.gone) continue;
			let to: number;
			let acc: number;
			if (!k.at1) {
				to = k.out ? (d > 0 ? Infinity : -Infinity) : k.t1;
				acc = a1;
			} else if (ro.landed && k.x !== k.t2) {
				to = k.t2;
				acc = FALL_PX / s;
			} else continue;
			busy = true;
			k.v += acc * dt;
			k.x += d * k.v * dt;
			if (k.out && (d > 0 ? k.x > W - 0.5 : k.x < -0.5)) {
				k.gone = true;
				fallOff(k, ro, th, (rect ??= canvas.getBoundingClientRect()));
			} else if (!k.out && d * (k.x - to) >= 0) {
				k.x = to;
				k.v = 0;
				k.at1 = true;
			}
		}
		if (!busy && ro.t >= TIP + BOUNCE) landRoll();
	}

	/** Where the tipped board is on screen: its centre rises as it pivots on its corner. */
	function rollFrame(ro: NonNullable<typeof rolling>, th: number, r: DOMRect): { cx: number; cy: number; al: number } {
		const lift = (cssW / Math.SQRT2) * Math.sin(Math.PI / 4 + th) - cssW / 2;
		return { cx: r.left + cssW / 2, cy: r.top + cssH / 2 - lift, al: ro.d * th };
	}

	/** A cube of the chosen colour leaves the tipped board: it carries on along the slope, then falls. */
	function fallOff(k: RollCube, ro: NonNullable<typeof rolling>, th: number, r: DOMRect): void {
		if (!ro.whoosh) {
			ro.whoosh = true;
			sfx.whoosh();
			const t0 = sfx.now() + 0.04;
			for (let j = 0; j < Math.min(7, 2 + Math.ceil(ro.r.step.gone / 6)); j++) sfx.box(note(sel + j), t0 + j * 0.06, 0.05);
		}
		const { cx, cy, al } = rollFrame(ro, th, r);
		const lx = (k.x + 0.5) * s - cssW / 2;
		const ly = (k.y + 0.5) * s - cssH / 2;
		const c = Math.cos(al);
		const sn = Math.sin(al);
		flyers.push({
			color: idColor[k.id],
			x: (cx + lx * c - ly * sn - r.left) / s - 0.5,
			y: (cy + lx * sn + ly * c - r.top) / s - 0.5,
			vx: ro.d * k.v * c,
			vy: ro.d * k.v * sn,
			edge: 0,
			dir: ro.d,
			rot: al,
			spin: ro.d * (4 + Math.random() * 4),
			falling: true,
			delay: 0,
		});
	}

	/** The tipped board and its cubes, on the effects layer. */
	function drawRoll(dk: boolean, r: DOMRect): void {
		const ro = rolling!;
		const th = tipAngle(ro.t);
		const { cx, cy, al } = rollFrame(ro, th, r);
		fxCtx.save();
		fxCtx.translate(cx, cy);
		fxCtx.rotate(al);
		fxCtx.fillStyle = 'rgba(150,130,105,0.2)';
		fxCtx.fillStyle = ro.bg;
		roundRect(fxCtx, -cssW / 2, -cssH / 2, cssW, cssH, 8);
		fxCtx.fill();
		// Light stays on top: past 45° each cube is drawn a quarter turn back, which looks the same but lit the same
		// way as once the board has landed.
		const back = th > Math.PI / 4 ? (-ro.d * Math.PI) / 2 : 0;
		const small = s < BATCH_BELOW;
		for (const k of ro.cubes) {
			if (k.gone) continue;
			const x = (k.x + 0.5) * s - cssW / 2;
			const y = (k.y + 0.5) * s - cssH / 2;
			if (small) batchCube(idColor[k.id], k.id, dk, x, y, 0);
			else drawCube(fxCtx, x, y, s, idColor[k.id], dk, k.id, back, false);
		}
		if (small) flushCubes(fxCtx, s);
		fxCtx.restore();
	}

	/** The roll's end: the board stands on its new floor, drawn upright (the frame is square, so nothing jumps). */
	function landRoll(): void {
		if (!rolling) return;
		const { r } = rolling;
		rolling = null;
		canvas.style.background = '';
		W = r.W;
		H = r.H;
		cells = r.g;
		ids = r.ids!;
		anim = null;
		renderChips();
		hud();
		draw();
		if (!count(cells) && !won) {
			won = true;
			const stars = recordWin();
			winTimer = window.setTimeout(() => showWin(stars), reduced ? 200 : 800 / pace);
		}
	}

	/** A new move or the solution's next step: the roll in progress ends at once. */
	function completeRoll(): void {
		if (rolling) landRoll();
	}

	/** Undo, restart, leaving: the roll in progress is dropped (the caller sets the position). */
	function dropRoll(): void {
		if (!rolling) return;
		rolling = null;
		canvas.style.background = '';
	}

	// ---------- Gravité: a tapped colour comes loose and falls; a turn changes where down is ----------
	function gravSnap(): (typeof hist)[number] {
		return { cells, ids, chain: bestChain, W, H, loose, tray: tray.map((c) => c.slice()) };
	}

	/** Tap: colour c comes loose (the one loose before is glued again where it lies) and falls at once. */
	function tapMove(c: number, fromSol = false): boolean {
		if (won || (!fromSol && solStep >= 0)) return false;
		finishGrav();
		if (won) return false;
		if (loose === 1 << c) {
			sfx.pick();
			say(`La couleur ${PALETTE[chars[c]][1]} est déjà décollée : tournez le cadre pour qu’elle continue de couler.`);
			return false;
		}
		hist.push(gravSnap());
		moves++;
		loose = 1 << c;
		sel = c;
		sfx.pick();
		const before = ids;
		const g = cells.slice();
		const nid = ids.slice();
		const st = FILTRE ? drain(g, W, H, c, nid, marb) : drop(g, W, H, loose, nid);
		cells = g;
		ids = nid;
		if (FILTRE) say(st?.gone ? `Seule la couleur ${PALETTE[chars[c]][1]} passe la grille : ${st.gone} ${(marb >> c) & 1 ? 'bille' : 'cube'}${st.gone > 1 ? 's' : ''} ${NOBAC ? `tombé${st.gone > 1 ? 's' : ''}` : 'dans le bac'}.` : `Couleur ${PALETTE[chars[c]][1]} choisie, mais elle ne touche pas la grille.`);
		else say(st?.gone ? `Couleur ${PALETTE[chars[c]][1]} décollée : ${st.gone} cube${st.gone > 1 ? 's' : ''} tombé${st.gone > 1 ? 's' : ''}.` : `Couleur ${PALETTE[chars[c]][1]} décollée, mais rien ne peut tomber par ce bas-là.`);
		startDrops(before, st);
		drawTray();
		renderChips();
		hud();
		draw();
		return true;
	}

	/** Turn: the board turns a quarter turn (everything glued turns with it), then the loose colour falls the new way. */
	function turnMove(d: Dir, fromSol = false): boolean {
		if (won || (!fromSol && solStep >= 0)) return false;
		finishGrav();
		if (won) return false;
		hist.push(gravSnap());
		moves++;
		const g0 = cells;
		const ids0 = ids;
		const gT = turnGrid(cells, W, H, d);
		const idsT = turnGrid(ids, W, H, d);
		const g = gT.slice();
		const nid = idsT.slice();
		if (FILTRE) settleRoll(g, W, H, marb, nid);
		const st = !loose ? null : FILTRE ? drain(g, W, H, 31 - Math.clz32(loose), nid, marb) : drop(g, W, H, loose, nid);
		cells = g;
		ids = nid;
		say(st?.gone ? `Tourné : ${st.gone} cube${st.gone > 1 ? 's' : ''} tombé${st.gone > 1 ? 's' : ''}.` : loose ? 'Tourné : rien ne tombe de ce côté.' : 'Tourné. Touchez une couleur pour la décoller.');
		sfx.slide();
		renderChips();
		if (reduced) startDrops(idsT, st);
		else {
			gturn = { t: 0, d, g0, ids0, then: () => startDrops(idsT, st) };
			canvas.style.background = 'transparent';
		}
		hud();
		draw();
		kick();
		return true;
	}

	/** The loose cubes that moved fall from where they were (in `before`) to where they rest, or into the tray. */
	function startDrops(before: Int16Array, st: Step | null): void {
		{
			const now = cellsOf(ids);
			// Where each cube left through the grille: a marble may roll to another column first.
			const out = new Map((st?.exits ?? []).map((e) => [e.id, e.from % W]));
			for (const [id, i] of cellsOf(before)) {
				const to = now.get(id);
				if (to === i) continue;
				const x = i % W;
				const x0 = (x + 0.5) * s;
				const y0 = (((i / W) | 0) + 0.5) * s;
				const col = to === undefined ? (out.get(id) ?? x) : to % W;
				const ty = to === undefined ? cssH - s / 2 : (((to / W) | 0) + 0.5) * s;
				drops.push({ id, x: x0, y: y0, v: 0, to: to === undefined ? null : ty, col, x0, y0, tx: (col + 0.5) * s, ty });
				if (to !== undefined) moving.add(id);
			}
			if (st?.gone) {
				sfx.whoosh();
				const t0 = sfx.now() + 0.15;
				for (let k = 0; k < Math.min(7, 2 + Math.ceil(st.gone / 6)); k++) sfx.box(note(sel + k), t0 + k * 0.06, 0.05);
			}
		}
		if (reduced) finishGrav();
		renderChips();
		hud();
		draw();
		kick();
		checkGravWin();
	}

	/** One frame of falling: each cube speeds up as it falls; a cube out of the board lands on its tray column. */
	function stepGrav(dt: number): void {
		if (gturn) {
			gturn.t += dt;
			if (gturn.t >= TURN_T) {
				const then = gturn.then;
				gturn = null;
				canvas.style.background = '';
				sfx.thud(0, 0.1);
				then();
			}
			return;
		}
		if (!drops.length) return;
		const tr = trayTop();
		const lh = trayLayer();
		drops = drops.filter((k) => {
			k.v += DROP_PX * dt;
			k.y += k.v * dt;
			if (k.tx !== k.x0) k.x = k.x0 + (k.tx - k.x0) * Math.min(1, (k.y - k.y0) / Math.max(1, k.ty - k.y0));
			if (k.to !== null) {
				if (k.y < k.to) return true;
				moving.delete(k.id);
				return false;
			}
			if (NOBAC) return k.y < window.innerHeight - canvas.getBoundingClientRect().top + s;
			if (k.y < tr + trayH - 2 - (tray[k.col].length + 0.5) * lh) return true;
			tray[k.col].push(cubeFill(idColor[k.id], k.id));
			return false;
		});
		drawTray();
		if (!drops.length) checkGravWin();
	}

	/** The tray's top, in px from the board's top. */
	function trayTop(): number {
		return trayEl.getBoundingClientRect().top - canvas.getBoundingClientRect().top;
	}

	/** Height of one cube in the tray: a full cube until a column runs out of room, then thinner, like sand. */
	function trayLayer(): number {
		let top = 1;
		for (const c of tray) top = Math.max(top, c.length);
		return Math.min(s, (trayH - 4) / top);
	}

	function drawTray(): void {
		if (!GRAVITE || NOBAC) return;
		tctx.clearRect(0, 0, cssW, trayH);
		if (FILTRE) {
			const pass = loose ? PALETTE[chars[31 - Math.clz32(loose)]][0] : 'rgba(90,80,70,0.6)';
			tctx.fillStyle = 'rgba(60,52,44,0.55)';
			tctx.fillRect(0, 0, cssW, 2);
			tctx.fillStyle = pass;
			for (let x = 0; x < W; x++) tctx.fillRect(x * s + s * 0.15, 2, s * 0.7, 4);
		}
		const lh = trayLayer();
		const gap = s < 10 ? 0 : Math.max(1, s * 0.08);
		for (let x = 0; x < tray.length; x++)
			for (let k = 0; k < tray[x].length; k++) {
				tctx.fillStyle = tray[x][k];
				tctx.fillRect(x * s + gap / 2, trayH - 2 - (k + 1) * lh, s - gap, Math.max(1, lh - (lh > 6 ? 1 : 0)));
			}
	}

	/** The turning board and the falling cubes, on the effects layer. */
	function drawGrav(dk: boolean, r: DOMRect): void {
		const small = s < BATCH_BELOW;
		if (gturn) {
			const u = Math.min(1, gturn.t / TURN_T);
			const th = (Math.PI / 2) * (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
			fxCtx.save();
			fxCtx.translate(r.left + cssW / 2, r.top + cssH / 2);
			fxCtx.rotate(gturn.d * th);
			fxCtx.fillStyle = 'rgba(150,130,105,0.2)';
			fxCtx.fillStyle = getComputedStyle(trayEl).backgroundColor;
			roundRect(fxCtx, -cssW / 2, -cssH / 2, cssW, cssH, 8);
			fxCtx.fill();
			const back = th > Math.PI / 4 ? (-gturn.d * Math.PI) / 2 : 0;
			for (let i = 0; i < gturn.g0.length; i++) {
				const id = gturn.ids0[i];
				if (id < 0) continue;
				const x = ((i % W) + 0.5) * s - cssW / 2;
				const y = (((i / W) | 0) + 0.5) * s - cssH / 2;
				if (small) batchCube(idColor[id], id, dk, x, y, 0);
				else drawCube(fxCtx, x, y, s, idColor[id], dk, id, back, false);
			}
			if (small) flushCubes(fxCtx, s);
			fxCtx.restore();
		}
		for (const k of drops) {
			if (small) batchCube(idColor[k.id], k.id, dk, r.left + k.x, r.top + k.y, 0);
			else drawCube(fxCtx, r.left + k.x, r.top + k.y, s, idColor[k.id], dk, k.id, 0, false);
		}
		if (small) flushCubes(fxCtx, s);
	}

	/** A new move: what is still falling lands at once. */
	function finishGrav(): void {
		if (gturn) {
			const then = gturn.then;
			gturn = null;
			canvas.style.background = '';
			then();
		}
		for (const k of drops) if (k.to === null) tray[k.col].push(cubeFill(idColor[k.id], k.id));
		drops = [];
		moving.clear();
		drawTray();
		draw();
		checkGravWin();
	}

	/** Undo, restart, leaving: what falls is dropped (the caller sets the position and the tray). */
	function dropGrav(): void {
		if (gturn) canvas.style.background = '';
		gturn = null;
		drops = [];
		moving.clear();
	}

	function checkGravWin(): void {
		if (!GRAVITE || won || count(cells) || drops.length || gturn) return;
		won = true;
		const stars = recordWin();
		winTimer = window.setTimeout(() => showWin(stars), reduced ? 200 : 600 / pace);
	}

	// ---------- the solution, step by step ----------
	function openSolution(): void {
		if (won) return;
		// It walks from the level's start: a position already changed is set back first.
		const restarted = moves > 0;
		if (restarted) reset();
		solMoves = GRAVITE
			? [...LEVELS[li].sol].map((m) => (m === '<' ? [-1, -1] : m === '>' ? [-1, 1] : [chars.indexOf(m), 0]))
			: (LEVELS[li].sol.match(/[a-z][<>]/g) ?? []).map((m) => [chars.indexOf(m[0]), m[1] === '<' ? -1 : 1]);
		solStep = 0;
		solUsed = true;
		trackEvent('mistral:solution', { level: li + 1, rule: RULE, restarted });
		showStep(restarted ? 'La solution repart du début du niveau.' : '');
	}

	function showStep(lead = ''): void {
		const n = solMoves.length;
		solbar.hidden = false;
		btnL.classList.remove('ms-hint');
		btnR.classList.remove('ms-hint');
		if (solStep < n && GRAVITE) {
			const [c, d] = solMoves[solStep];
			if (d) (d < 0 ? btnL : btnR).classList.add('ms-hint');
			solText.textContent = `${lead ? `${lead} ` : ''}Coup ${solStep + 1}/${n} : ${d ? `tourner ${d < 0 ? '← à gauche' : '→ à droite'}` : `${FILTRE ? 'choisir' : 'décoller'} la couleur ${PALETTE[chars[c]][1]}`}`;
			hud();
			draw();
		} else if (solStep < n) {
			const [c, d] = solMoves[solStep] as [number, Dir];
			sel = c;
			autoSel = false;
			chips.querySelectorAll<HTMLElement>('.ms-chip').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.c) === c)));
			(d < 0 ? btnL : btnR).classList.add('ms-hint');
			const what = TOUR && !roll(cells, W, H, c, d).step.gone ? 'basculer, rien ne tombe,' : PALETTE[chars[c]][1];
			solText.textContent = `${lead ? `${lead} ` : ''}Coup ${solStep + 1}/${n} : ${what} ${d < 0 ? '← gauche' : '→ droite'}`;
			hud();
			draw();
		} else solText.textContent = `Image défaite en ${n} coups : c'est la par.`;
		solPrev.disabled = solStep <= 0 || won;
		solNext.disabled = solStep >= n || won;
	}

	function solForward(): void {
		if (solStep < 0 || solStep >= solMoves.length || won) return;
		const [c, d] = solMoves[solStep];
		if (GRAVITE) {
			if (!(d ? turnMove(d, true) : tapMove(c, true))) return;
		} else {
			sel = c;
			if (!gust(d as Dir, true)) return;
		}
		solStep++;
		showStep();
	}

	function solBack(): void {
		if (solStep <= 0 || won || !hist.length) return;
		const h = hist.pop()!;
		cancelAnim();
		restore(h);
		moves--;
		solStep--;
		renderChips();
		say('Coup repris.');
		showStep();
	}

	function closeSolution(): void {
		solStep = -1;
		solbar.hidden = true;
		btnL.classList.remove('ms-hint');
		btnR.classList.remove('ms-hint');
	}

	function cellsOf(g: Int16Array): Map<number, number> {
		const m = new Map<number, number>();
		for (let i = 0; i < g.length; i++) if (g[i] >= 0) m.set(g[i], i);
		return m;
	}

	/** A cube leaving the board: blown or rolled off an edge (it tumbles away), or burst (it pops). */
	function launch(id: number, from: number, d: Dir, burst: boolean, delay: number): void {
		// Reduced motion: a leaving cube just goes.
		if (reduced) return;
		flyers.push({
			color: idColor[id],
			x: from % W,
			y: (from / W) | 0,
			vx: burst ? (Math.random() - 0.5) * 6 : d * SLIDE_SPEED * (0.9 + Math.random() * 0.25),
			vy: burst ? -(4 + Math.random() * 4) : 0,
			edge: d < 0 ? -0.5 : W - 0.5,
			dir: d,
			rot: 0,
			spin: burst ? (Math.random() - 0.5) * 14 : 0,
			falling: burst,
			delay,
		});
	}

	function undo(): void {
		if (won) return;
		if (!hist.length) {
			// Solution opened at the start: Annuler leaves it.
			if (solStep >= 0) {
				closeSolution();
				say('Solution fermée.');
			}
			return;
		}
		closeSolution();
		const h = hist.pop()!;
		cancelAnim();
		restore(h);
		undos++;
		trackEvent('mistral:undo', { level: li + 1, moves, rule: RULE });
		renderChips();
		hud();
		draw();
		say(`Image remise. Le coup reste compté (${moves}).`);
	}

	function restart(): void {
		trackEvent('mistral:restart', { level: li + 1, moves, rule: RULE });
		reset();
	}

	/** Keeps the result the moment the last cube leaves: a restart or a back before the card shows can't change it. */
	function recordWin(): number {
		const par = LEVELS[li].par;
		// A level finished with the solution shown earns no star and leaves the saved best alone.
		const st = solUsed ? 0 : starsFor(moves, par);
		if (!solUsed) {
			const prev = saved.done[li];
			saved.done[li] = { best: prev ? Math.min(prev.best, moves) : moves, stars: Math.max(prev?.stars ?? 0, st) };
			save(saved);
		}
		trackEvent('mistral:level_end', { level: li + 1, moves, par, stars: st, rule: RULE, solution: solUsed });
		return st;
	}

	function showWin(st: number): void {
		const par = LEVELS[li].par;
		sfx.win();
		$('.ms-win-stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
		$('.ms-win-stars').setAttribute('aria-label', solUsed ? 'Pas d’étoile avec la solution' : `${st} étoile${st > 1 ? 's' : ''} sur 3`);
		$('.ms-win-text').textContent =
			(solUsed
				? `Défait avec la solution, en ${moves} coups. Rejouez-le sans pour gagner les étoiles.`
				: st === 3
					? `${moves} coups : à la par. Parfait.`
					: `${moves} coups. La par est de ${par} : il y a plus court.`) +
			(bestChain ? ` Plus longue chaîne : ${bestChain} cube${bestChain > 1 ? 's' : ''}.` : '');
		const next = $<HTMLButtonElement>('.ms-next');
		next.hidden = li + 1 >= LEVELS.length;
		$('.ms-win-end').hidden = DEFI || li + 1 < LEVELS.length;
		$('.ms-back-win').textContent = DEFI ? 'Retour' : 'Niveaux';
		if (DEFI) showDaily(st);
		const rate = $('.ms-rate');
		rate.hidden = !(li + 1 >= RATE_AFTER && !saved.rated);
		win.hidden = false;
		const focus = !rate.hidden ? rate.querySelector<HTMLButtonElement>('button') : next.hidden ? $<HTMLButtonElement>('.ms-back-win') : next;
		focus?.focus({ preventScroll: true });
	}

	// ---------- drawing ----------
	function layout(): void {
		const wrap = canvas.parentElement!;
		// Measure the room left by the arrows, not the canvas's own width.
		canvas.style.width = '0px';
		canvas.style.height = '0px';
		// The tray too: at its default 300 px it would widen the row it is measured in.
		trayEl.style.width = '0px';
		const avail = wrap.clientWidth;
		const maxH = GRAND ? 512 : Math.max(220, Math.min(window.innerHeight * 0.52, 520));
		// Tour complet: sized for the longer side, so the board keeps its cube size and fits when it turns.
		const fw = TOUR ? Math.max(W, H) : W;
		const fh = TOUR ? Math.max(W, H) : H;
		s = Math.max(GRAND ? 3 : 14, Math.floor(Math.min(avail / fw, maxH / fh, 44)));
		cssW = W * s;
		cssH = H * s;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.style.width = `${cssW}px`;
		canvas.style.height = `${cssH}px`;
		canvas.width = Math.round(cssW * dpr);
		canvas.height = Math.round(cssH * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		if (GRAVITE && !NOBAC) {
			trayH = Math.max(72, Math.round(GRAND ? cssW * 0.34 : s * 3));
			trayEl.style.width = `${cssW}px`;
			trayEl.style.height = `${trayH}px`;
			trayEl.width = Math.round(cssW * dpr);
			trayEl.height = Math.round(trayH * dpr);
			tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			drawTray();
		}
		const fdpr = dpr;
		fx.width = Math.round(window.innerWidth * fdpr);
		fx.height = Math.round(window.innerHeight * fdpr);
		fxCtx.setTransform(fdpr, 0, 0, fdpr, 0, 0);
	}

	function draw(): void {
		const dk = dark();
		ctx.clearRect(0, 0, cssW, cssH);
		if (rolling || gturn) return;
		let ox = 0;
		if (shake > 0) ox = Math.sin(shake * 60) * 4 * (shake / 0.3) * shakeDir;
		const a = anim;
		for (let i = 0; i < cells.length; i++) {
			const c = cells[i];
			if (c < 0) continue;
			if (a && a.ids.has(ids[i])) continue;
			if (moving.has(ids[i])) continue;
			const x = i % W;
			const y = (i / W) | 0;
			drawCube(ctx, (x + 0.5) * s + (c === sel ? ox : 0), (y + 0.5) * s, s, idColor[ids[i]], dk, ids[i], 0, c === sel && !won);
		}
		if (a)
			for (const id of a.ids) {
				const at = animAt(a, id);
				if (at) drawCube(ctx, (at[0] + 0.5) * s, (at[1] + 0.5) * s, s, idColor[id], dk, id, 0, false);
			}
	}

	/** Where a moving cube is drawn now, in cells; null once it has left the board. */
	function animAt(a: Anim, id: number): [number, number] | null {
		let p0: number | undefined;
		let p1: number | undefined;
		let e: number;
		if (a.t < a.slideDur) {
			p0 = a.start.get(id);
			p1 = a.frames[0].get(id);
			// Blown off by the slide: it already flies as an effect from the start.
			if (p1 === undefined) return null;
			e = 1 - Math.pow(1 - a.t / a.slideDur, 3);
		} else {
			const k = (a.t - a.slideDur) / TICK;
			const i0 = Math.min(a.frames.length - 1, Math.floor(k));
			e = Math.min(1, k - i0);
			p0 = a.frames[i0].get(id);
			p1 = i0 + 1 < a.frames.length ? a.frames[i0 + 1].get(id) : p0;
		}
		if (p0 === undefined) return null;
		if (p1 === undefined) p1 = p0;
		return [(p0 % W) + ((p1 % W) - (p0 % W)) * e, ((p0 / W) | 0) + (((p1 / W) | 0) - ((p0 / W) | 0)) * e];
	}

	function drawFx(dt: number): void {
		fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
		const dk = dark();
		const r = canvas.getBoundingClientRect();
		if (rolling) drawRoll(dk, r);
		if (gturn || drops.length) drawGrav(dk, r);
		for (const f of flyers) {
			if (f.delay > 0) {
				f.delay -= dt;
				continue;
			}
			if (!f.falling) {
				f.x += f.vx * dt;
				if ((f.dir < 0 && f.x < f.edge) || (f.dir > 0 && f.x > f.edge)) {
					f.falling = true;
					f.vx *= 0.35;
					f.vy = -3 * Math.random();
					f.spin = f.dir * (5 + Math.random() * 4);
				}
			} else {
				f.vy += GRAV * dt;
				f.x += f.vx * dt;
				f.y += f.vy * dt;
				f.rot += f.spin * dt;
			}
			if (s < BATCH_BELOW) batchCube(f.color, 0, dk, r.left + (f.x + 0.5) * s, r.top + (f.y + 0.5) * s, f.rot);
			else drawCube(fxCtx, r.left + (f.x + 0.5) * s, r.top + (f.y + 0.5) * s, s, f.color, dk, 0, f.rot, false);
		}
		flushCubes(fxCtx, s);
		flyers = flyers.filter((f) => r.top + f.y * s < window.innerHeight + s * 2 && r.left + f.x * s > -s * 3 && r.left + f.x * s < window.innerWidth + s * 3);
	}

	function frame(t: number): void {
		const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)) * pace;
		last = t;
		if (shake > 0) shake = Math.max(0, shake - dt);
		if (anim) {
			anim.t += dt;
			const a = anim;
			const now = (a.t - a.slideDur) / TICK;
			a.pending = a.pending.filter((e) => {
				if (now < e.tick) return true;
				launch(e.id, e.from, a.dir, e.burst, 0);
				return false;
			});
			if (a.t >= a.slideDur + (a.frames.length - 1) * TICK) {
				for (const e of a.pending) launch(e.id, e.from, a.dir, e.burst, 0);
				anim = null;
			}
		}
		if (rolling) stepRoll(dt);
		if (gturn || drops.length) stepGrav(dt);
		draw();
		drawFx(dt);
		if (anim || rolling || gturn || drops.length || shake > 0 || flyers.length) raf = requestAnimationFrame(frame);
		else raf = 0;
	}

	function kick(): void {
		if (raf) return;
		last = performance.now();
		raf = requestAnimationFrame(frame);
	}

	// ---------- input ----------
	/** The colour of the cube drawn under the point: during a move, where the cubes are shown, not where they end. */
	function colorAt(px: number, py: number): number {
		const r = canvas.getBoundingClientRect();
		const fx = (px - r.left) / s;
		const fy = (py - r.top) / s;
		if (fx < 0 || fy < 0 || fx >= W || fy >= H) return -1;
		// Gravité, Filtre: during a turn or a fall the cells already hold the end position, not what is drawn.
		if (gturn || drops.length) return -1;
		const a = anim;
		// A cube still drawn whose colour the move has already cleared is no colour to choose.
		const present = colorsPresent(cells, chars.length);
		if (a)
			for (const id of a.ids) {
				const at = animAt(a, id);
				if (at && fx >= at[0] && fx < at[0] + 1 && fy >= at[1] && fy < at[1] + 1) return present[idC[id]] ? idC[id] : -1;
			}
		const i = Math.floor(fy) * W + Math.floor(fx);
		return cells[i] >= 0 && !(a && a.ids.has(ids[i])) ? cells[i] : -1;
	}
	canvas.addEventListener('pointerdown', (e) => {
		down = { x: e.clientX, y: e.clientY, id: e.pointerId, color: colorAt(e.clientX, e.clientY) };
	});
	window.addEventListener('pointerup', (e) => {
		if (!down || e.pointerId !== down.id) return;
		const dx = e.clientX - down.x;
		const dy = e.clientY - down.y;
		// The colour it started on may have left since (a key, another finger): then it is no colour.
		const start = down.color >= 0 && colorsPresent(cells, chars.length)[down.color] ? down.color : -1;
		down = null;
		if (playView.hidden) return;
		if (GRAVITE && Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy)) {
			gust(dx < 0 ? -1 : 1);
			return;
		}
		if (Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy)) {
			// A swipe that starts on a cube blows that cube's colour; elsewhere, the chosen one.
			if (start >= 0 && !won) autoSel = false;
			if (start >= 0 && start !== sel && !won) {
				sel = start;
				chips.querySelectorAll<HTMLElement>('.ms-chip').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.c) === start)));
			}
			gust(dx < 0 ? -1 : 1);
			return;
		}
		if (Math.hypot(dx, dy) > 12) return;
		const c = colorAt(e.clientX, e.clientY);
		if (c >= 0) select(c);
	});
	window.addEventListener('pointercancel', () => {
		down = null;
	});
	btnL.addEventListener('click', () => gust(-1));
	btnR.addEventListener('click', () => gust(1));
	$('.ms-undo').addEventListener('click', undo);
	$('.ms-restart').addEventListener('click', restart);
	$('.ms-sol').addEventListener('click', openSolution);
	solNext.addEventListener('click', solForward);
	solPrev.addEventListener('click', solBack);
	$('.ms-sol-close').addEventListener('click', closeSolution);
	$('.ms-back').addEventListener('click', showList);
	$('.ms-back-win').addEventListener('click', showList);
	$('.ms-next').addEventListener('click', () => open(li + 1));
	root.querySelectorAll<HTMLButtonElement>('.ms-rate [data-score]').forEach((b) =>
		b.addEventListener('click', () => {
			trackEvent('mistral:rating', { score: Number(b.dataset.score), level: li + 1, rule: RULE });
			saved.rated = true;
			save(saved);
			$('.ms-rate').innerHTML = '<p class="ms-thanks">Merci !</p>';
		}),
	);
	mute.addEventListener('click', () => {
		sfx.on = !sfx.on;
		saved.mute = !sfx.on;
		save(saved);
		muteLabel();
	});
	function muteLabel(): void {
		mute.textContent = sfx.on ? '🔊' : '🔇';
		mute.setAttribute('aria-label', sfx.on ? 'Couper le son' : 'Remettre le son');
		mute.setAttribute('aria-pressed', String(!sfx.on));
	}
	muteLabel();

	window.addEventListener('keydown', (e) => {
		if (isTypingTarget(e.target) || playView.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
		// A held arrow repeats: one gust per press.
		if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.repeat) e.preventDefault();
		else if (e.key === 'ArrowLeft') gust(-1);
		else if (e.key === 'ArrowRight') gust(1);
		else if (e.key === 'u' || e.key === 'U') undo();
		else if (e.key === 'r' || e.key === 'R') restart();
		else if (/^[1-9]$/.test(e.key)) {
			const pr = colorsPresent(cells, chars.length);
			const list = chars.map((_, c) => c).filter((c) => pr[c]);
			const c = list[Number(e.key) - 1];
			if (c !== undefined) select(c);
			else return;
		} else return;
		e.preventDefault();
	});
	['pointerdown', 'keydown', 'touchend'].forEach((ev) => document.addEventListener(ev, () => sfx.init(), { capture: true, passive: true }));
	window.addEventListener('resize', () => {
		if (playView.hidden) return;
		// layout() clears the effects layer: the cubes in flight are drawn again at once.
		layout();
		draw();
		drawFx(0);
	});
	new MutationObserver(() => {
		if (!playView.hidden) draw();
	}).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

	root.querySelectorAll<HTMLAnchorElement>('.ms-rule a').forEach((a) => {
		if (a.dataset.rule === RULE) a.setAttribute('aria-current', 'true');
		if (GRAND) a.href = `?regle=${a.dataset.rule}&grand`;
	});
	if (GRAND && !PUBLIC) $('.ms-note').textContent = 'Mode test : des images de 32 cubes de côté, de la plus facile à la plus dure. Un ciel vide en roulé et en rassemblé.';
	$('.ms-rule-note').textContent = BILLES ? FILT_NOTE + BILLES_NOTE : FILTRE ? FILT_NOTE : GRAVITE ? GRAV_NOTE : TOUR ? TOUR_NOTE : RULES[rule];
	if (PUBLIC) {
		// The game as it will ship: three tabs, the rule's own how-to, no test switches.
		$('.ms-rule').hidden = true;
		$('.ms-rule-note').hidden = true;
		const tabs = $('.ms-tabs');
		tabs.hidden = false;
		const here = DEFI ? 'defi' : GRAND ? 'images' : 'niveaux';
		tabs.querySelectorAll<HTMLAnchorElement>('a').forEach((a) => {
			if (a.dataset.tab === here) a.setAttribute('aria-current', 'page');
			if (a.dataset.tab === 'defi' && !DAILY_POOLS[RULE]) a.hidden = true;
		});
		const how = $('.ms-rules');
		how.innerHTML = '';
		for (const line of [...(HOW_TO[RULE as keyof typeof HOW_TO] ?? []), ...HOW_TO_END]) how.appendChild(Object.assign(document.createElement('li'), { textContent: line }));
	}
	renderList();
	window.addEventListener('storage', (e) => {
		if (e.key !== STORE) return;
		mergeSaved(saved, load());
		if (playView.hidden) renderList();
	});
	if (DEFI) startDaily();
	else {
		const q = levelParam(location.search, LEVELS.length);
		if (q >= 0) open(q);
	}
	if (TEST) setupTest();

	// ---------- the daily ----------
	function startDaily(): void {
		const pools = DAILY_POOLS[RULE];
		if (!pools) {
			$('.ms-progress').textContent = 'Le défi du jour viendra avec la règle choisie.';
			return;
		}
		pools().then((all) => {
			const b = pickDaily(all, dailyDifficultyIndex(), dailyTierOrdinal());
			const n = dailyNumber();
			const day = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
			LEVELS.push({ title: n >= 1 ? `Défi n° ${n}` : `Défi du ${day}`, rows: b.rows, par: b.par, greedy: b.greedy, sol: b.sol, chain: 0 });
			mergeSaved(saved, load());
			dailyFirst = !saved.done[0];
			renderList();
			open(0);
		}, () => {
			$('.ms-progress').textContent = 'Le défi du jour n’a pas pu se charger. Rechargez la page.';
		});
	}

	/** The daily's win: a line to share, and the day's board. Only the day's first win is ranked, without the solution. */
	function showDaily(st: number): void {
		const box = $('.ms-daily');
		box.hidden = false;
		const lv = LEVELS[0];
		shareText = `${GAME_NAME} · ${lv.title} · ${moves} coup${moves > 1 ? 's' : ''} (par ${lv.par}) ${solUsed ? '· avec la solution' : '★'.repeat(st) + '☆'.repeat(3 - st)}`;
		$('.ms-share-line').textContent = shareText;
		const ranked = dailyFirst && !solUsed ? moves : undefined;
		dailyFirst = false;
		void Promise.all([import('react-dom/client'), import('react'), import('./MistralBoard')]).then(([{ createRoot }, { createElement }, { default: Board }]) => {
			lbRoot ??= createRoot($('.ms-lb'));
			lbRoot.render(createElement(Board, { value: ranked }));
		});
	}

	async function shareDaily(): Promise<void> {
		const url = `${location.origin}${location.pathname}?defi`;
		const btn = $<HTMLButtonElement>('.ms-share');
		try {
			if (navigator.share) await navigator.share({ title: GAME_NAME, text: shareText, url });
			else {
				await navigator.clipboard.writeText(`${shareText}\n${url}`);
				btn.textContent = 'Copié !';
				setTimeout(() => (btn.textContent = 'Partager'), 1800);
			}
		} catch {
			/* share sheet closed */
		}
	}
	$('.ms-share').addEventListener('click', () => void shareDaily());

	// ---------- ?test: one panel for every variant ----------
	function setupTest(): void {
		const q = new URLSearchParams(location.search);
		const saved = readTest();
		// Only ?test: open the variant chosen last time.
		if ([...q.keys()].length === 1 && saved) {
			location.replace(testUrl(saved));
			return;
		}
		const at = levelParam(location.search, LEVELS.length);
		const cur: TestPrefs = { regle: RULE, grand: GRAND, billes: BILLES, bac: !NOBAC, niveau: at, titre: LEVELS[at]?.title };
		writeTest(cur);
		const panel = $<HTMLDetailsElement>('.ms-test');
		panel.hidden = false;
		try {
			panel.open = localStorage.getItem(`${TEST_KEY}:open`) !== '0';
		} catch {
			panel.open = true;
		}
		panel.addEventListener('toggle', () => {
			try {
				localStorage.setItem(`${TEST_KEY}:open`, panel.open ? '1' : '0');
			} catch {
				/* storage full or blocked */
			}
		});
		const go = (p: Partial<TestPrefs>) => {
			const now = readTest();
			const next = { ...cur, niveau: now?.niveau ?? cur.niveau, titre: now?.titre ?? cur.titre, ...p };
			writeTest(next);
			location.assign(testUrl(next));
		};
		panel.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => {
			const k = b.dataset.k as 'regle' | 'grand' | 'billes' | 'bac';
			const v = b.dataset.v!;
			const on = k === 'regle' ? cur.regle === v : String(cur[k]) === v;
			b.setAttribute('aria-pressed', String(on));
			if (k === 'billes') b.disabled = !FILTRE;
			if (k === 'bac') b.disabled = !GRAVITE;
			b.addEventListener('click', () => {
				if (!on) go(k === 'regle' ? { regle: v } : { [k]: v === 'true' });
			});
		});
		const pick = $<HTMLSelectElement>('.ms-test-level');
		pick.add(new Option('— la liste des niveaux —', '-1'));
		LEVELS.forEach((lv, i) => pick.add(new Option(`${i + 1} · ${lv.title}`, String(i))));
		pick.value = String(cur.niveau);
		pick.addEventListener('change', () => {
			const n = Number(pick.value);
			if (n < 0) showList();
			else open(n);
		});
		$('.ms-test-undo').addEventListener('click', () => !playView.hidden && undo());
		$('.ms-test-restart').addEventListener('click', () => !playView.hidden && restart());
		$('.ms-test-sol').addEventListener('click', () => !playView.hidden && openSolution());
		testLevel(cur.niveau);
	}

	/** The level shown changed: the panel's picker, its par line and the kept choice follow. */
	function testLevel(n: number): void {
		const pick = root.querySelector<HTMLSelectElement>('.ms-test-level');
		if (!pick) return;
		pick.value = String(n);
		const lv = LEVELS[n];
		$('.ms-test-par').textContent = !lv
			? 'Choisissez un niveau.'
			: `Par ${lv.par}${lv.bound !== undefined ? ' (meilleure trouvée)' : ''} · glouton ${lv.greedy ?? 'non mesuré'}${lv.bound !== undefined ? ` · plancher ${lv.bound}` : ''}${lv.marb ? ` · billes : ${PALETTE[lv.marb][1]}` : ''}`;
		const t = readTest();
		if (t) writeTest({ ...t, niveau: n, titre: lv?.title });
	}

	// Back or forward within the page (an anchor in between) brings another ?niveau=: show that one.
	window.addEventListener('popstate', () => {
		const n = levelParam(location.search, LEVELS.length);
		if (n < 0 && !playView.hidden) showList();
		else if (n >= 0 && (playView.hidden || n !== li)) open(n);
	});
}
