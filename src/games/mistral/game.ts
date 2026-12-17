import { trackEvent } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { after, colorsPresent, count, parseRows, play, roll, slide, type Dir, type Rolled, type Rule, type Trace } from './engine';
import { PALETTE, RULES, SETS, starsFor, type Level } from './levels';
import { bigLevels } from './big';
import TOUR_LEVELS from './tour.json';
import { levelParam, mergeSaved, readSaved, type Saved } from './save';
import { note, sfx } from './sound';

// ?regle= picks the rule set; each keeps its own progress. The first set's levels changed, hence v2.
// ?regle=tour: « Tour complet », a test where the board rolls a quarter turn onto the chosen side (engine.ts roll).
const RULE: Rule | 'tour' = (() => {
	const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('regle');
	return q === 'roule' || q === 'rassemble' || q === 'tour' ? q : 'classique';
})();
const TOUR = RULE === 'tour';
const TOUR_NOTE = 'Tour complet (test) : l’image roule d’un quart de tour du côté choisi. La couleur tombe de ce côté, puis tout tombe vers le nouveau sol.';
// ?grand: the test mode's big pictures (24, 32 and 48 cubes a side), with their own progress.
const GRAND = typeof location !== 'undefined' && new URLSearchParams(location.search).has('grand');
const STORE = `mistral:v2:${RULE}${GRAND ? ':grand' : ''}`;
const LEVELS: (Level & { bound?: number })[] = TOUR ? TOUR_LEVELS : GRAND ? bigLevels(RULE) : SETS[RULE];
const RATE_AFTER = 5;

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
const TURN = 0.36; // s for the board's quarter turn (Tour complet)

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

/** One cube centred on (cx, cy), side s. */
function drawCube(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, hex: string, dark: boolean, id: number, rot = 0, ring = false): void {
	// Small cubes touch: a pixel of gap is a fifth of a 5 px cube, and the picture turns into a grid.
	const gap = s < 10 ? 0 : Math.max(1, s * 0.08);
	const sz = s - gap;
	const r = Math.min(4, sz * 0.14);
	const j = ((((id * 2654435761) >>> 0) % 5) - 2) * 0.025;
	ctx.save();
	ctx.translate(cx, cy);
	if (rot) ctx.rotate(rot);
	ctx.fillStyle = j ? shadeOf(hex, j) : hex;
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

	const saved = load();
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
	let hist: { cells: Int8Array; ids: Int16Array; chain: number; W: number; H: number }[] = [];
	/** Tour complet: the roll being shown (the board turns, then everything falls to the new floor). */
	let rolling: { r: Rolled; d: Dir; timer: number; slid: Map<number, number> } | null = null;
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
	let solMoves: [number, Dir][] = [];
	const rule: Rule = TOUR ? 'classique' : RULE;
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
			b.setAttribute('aria-label', `Niveau ${i + 1}, ${lv.title}${d ? `, ${d.stars} étoiles, meilleur ${d.best} coups` : ''}`);
			b.addEventListener('click', () => open(i));
			grid.appendChild(b);
		});
		const n = Object.keys(saved.done).length;
		$('.ms-progress').textContent = n ? `${n} niveau${n > 1 ? 'x' : ''} sur ${LEVELS.length} réussi${n > 1 ? 's' : ''}.` : '';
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
		const b = parseRows(LEVELS[li].rows);
		W = b.W;
		H = b.H;
		chars = b.chars;
		cells = b.cells;
		ids = new Int16Array(cells.length).map((_, i) => (cells[i] >= 0 ? i : -1));
		idC = cells.slice();
		idColor = Array.from(cells, (c) => (c >= 0 ? PALETTE[chars[c]][0] : ''));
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
		sel = firstColor();
		autoSel = false;
		head.textContent = `Niveau ${li + 1} · ${LEVELS[li].title}`;
		say(TOUR ? 'Glissez un cube à gauche ou à droite : l’image roule de ce côté.' : 'Glissez un cube à gauche ou à droite : toute sa couleur suit le vent.');
		renderChips();
		layout();
		hud();
		draw();
	}

	/** ?niveau= follows the level shown, so a reload or a shared link opens it again. */
	function urlLevel(n: number | null): void {
		const u = new URL(location.href);
		if (n === null) u.searchParams.delete('niveau');
		else u.searchParams.set('niveau', String(n));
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
		if (sel < 0 || won) return -1;
		if (TOUR) return rolling ? -1 : (roll(cells, W, H, sel, d)?.step.gone ?? -1);
		const g = cells.slice();
		const st = play(g, W, H, sel, d, undefined, rule);
		return st ? st.gone : -1;
	}

	function renderChips(): void {
		chips.innerHTML = '';
		const pr = colorsPresent(cells, chars.length);
		if (sel >= 0 && !pr[sel]) {
			sel = firstColor();
			autoSel = true;
		}
		chars.forEach((ch, c) => {
			if (!pr[c]) return;
			const b = document.createElement('button');
			b.className = 'ms-chip';
			b.style.background = PALETTE[ch][0];
			b.setAttribute('aria-label', `Couleur ${PALETTE[ch][1]}`);
			b.setAttribute('aria-pressed', String(c === sel));
			b.dataset.c = String(c);
			b.addEventListener('click', () => select(c));
			chips.appendChild(b);
		});
	}

	function select(c: number): void {
		if (won) return;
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
		if (sel < 0) {
			sfx.bonk();
			say('Choisissez d’abord une couleur.');
			return false;
		}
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
		if (resized) layout();
	}

	// ---------- Tour complet: slide, quarter turn, fall ----------
	function rollMove(d: Dir): boolean {
		completeRoll();
		const r = roll(cells, W, H, sel, d, ids);
		if (!r) {
			sfx.bonk();
			if (!reduced) shake = 0.3;
			shakeDir = d;
			say(`Rien ne bouge vers la ${d < 0 ? 'gauche' : 'droite'} : cette couleur est calée.`);
			kick();
			return false;
		}
		hist.push({ cells, ids, chain: bestChain, W, H });
		moves++;
		const before = cellsOf(ids);
		const slid = cellsOf(r.slid!);
		const moving = new Set<number>();
		let maxSlide = 0;
		for (const [id, at] of before) {
			const m = slid.get(id);
			if (m !== at) moving.add(id);
			if (m !== undefined && m !== at) maxSlide = Math.max(maxSlide, Math.abs((m % W) - (at % W)));
		}
		// The colour slides in the board as it is; what leaves flies off that side.
		const slideDur = maxSlide ? Math.min(0.32, Math.max(0.12, maxSlide / SLIDE_SPEED)) : 0.1;
		anim = { t: 0, slideDur, start: before, frames: [slid], ids: moving, pending: [], dir: d };
		cells = Int8Array.from(r.slid!, (id) => (id >= 0 ? idC[id] : -1));
		ids = r.slid!;
		for (const e of r.step.exits) launch(e.id, e.from, d, false, 0);
		if (r.step.gone) {
			sfx.whoosh();
			const t0 = sfx.now() + 0.07;
			for (let k = 0; k < Math.min(7, 2 + Math.ceil(r.step.gone / 6)); k++) sfx.box(note(sel + k), t0 + k * 0.06, 0.05);
		} else sfx.slide();
		rolling = { r, d, slid, timer: 0 };
		if (reduced) completeRoll();
		else {
			rolling.timer = window.setTimeout(turnBoard, (slideDur * 1000) / pace);
			busyUntil = performance.now() + ((slideDur + TURN + 0.25) * 1000) / pace;
		}
		const left = count(r.g);
		say(r.step.gone ? `${r.step.gone} cube${r.step.gone > 1 ? 's' : ''} tombé${r.step.gone > 1 ? 's' : ''}${left ? '' : ' : l’image est défaite !'}` : 'Rien n’est tombé, mais l’image a roulé.');
		hud();
		kick();
		return true;
	}

	/** The board rolls a quarter turn onto side d (a CSS turn of the canvas); then the new frame is drawn upright. */
	function turnBoard(): void {
		if (!rolling) return;
		const ro = rolling;
		canvas.style.transition = `transform ${TURN / pace}s ease-in-out`;
		canvas.style.transform = `rotate(${ro.d < 0 ? -90 : 90}deg)`;
		ro.timer = window.setTimeout(() => {
			if (rolling !== ro) return;
			// Where each cube now is, turned with the board, before it falls to the new floor.
			const turned = new Map<number, number>();
			for (const [id, i] of ro.slid) {
				const x = i % W;
				const y = (i / W) | 0;
				turned.set(id, ro.d < 0 ? (W - 1 - x) * H + y : x * H + (H - 1 - y));
			}
			landRoll();
			const fall = cellsOf(ids);
			const moving = new Set<number>();
			for (const [id, at] of fall) if (turned.get(id) !== at) moving.add(id);
			if (moving.size) {
				anim = { t: 0, slideDur: 0.22, start: turned, frames: [fall], ids: moving, pending: [], dir: 1 };
				sfx.thud(0.2 / pace, 0.1);
			}
			kick();
		}, (TURN * 1000) / pace);
	}

	/** The roll's end state, drawn upright: width and height swap. */
	function landRoll(): void {
		if (!rolling) return;
		const { r } = rolling;
		clearTimeout(rolling.timer);
		rolling = null;
		canvas.style.transition = 'none';
		canvas.style.transform = '';
		W = r.W;
		H = r.H;
		cells = r.g;
		ids = r.ids!;
		anim = null;
		layout();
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
		clearTimeout(rolling.timer);
		rolling = null;
		canvas.style.transition = 'none';
		canvas.style.transform = '';
	}

	// ---------- the solution, step by step ----------
	function openSolution(): void {
		if (won) return;
		// It walks from the level's start: a position already changed is set back first.
		const restarted = moves > 0;
		if (restarted) reset();
		solMoves = (LEVELS[li].sol.match(/[a-z][<>]/g) ?? []).map((m) => [chars.indexOf(m[0]), m[1] === '<' ? -1 : 1]);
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
		if (solStep < n) {
			const [c, d] = solMoves[solStep];
			sel = c;
			autoSel = false;
			chips.querySelectorAll<HTMLElement>('.ms-chip').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.c) === c)));
			(d < 0 ? btnL : btnR).classList.add('ms-hint');
			solText.textContent = `${lead ? `${lead} ` : ''}Coup ${solStep + 1}/${n} : ${PALETTE[chars[c]][1]} ${d < 0 ? '← gauche' : '→ droite'}`;
			hud();
			draw();
		} else solText.textContent = `Image défaite en ${n} coups : c'est la par.`;
		solPrev.disabled = solStep <= 0 || won;
		solNext.disabled = solStep >= n || won;
	}

	function solForward(): void {
		if (solStep < 0 || solStep >= solMoves.length || won) return;
		sel = solMoves[solStep][0];
		if (!gust(solMoves[solStep][1], true)) return;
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
		$('.ms-win-end').hidden = li + 1 < LEVELS.length;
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
		const fdpr = dpr;
		fx.width = Math.round(window.innerWidth * fdpr);
		fx.height = Math.round(window.innerHeight * fdpr);
		fxCtx.setTransform(fdpr, 0, 0, fdpr, 0, 0);
	}

	function draw(): void {
		const dk = dark();
		ctx.clearRect(0, 0, cssW, cssH);
		let ox = 0;
		if (shake > 0) ox = Math.sin(shake * 60) * 4 * (shake / 0.3) * shakeDir;
		const a = anim;
		for (let i = 0; i < cells.length; i++) {
			const c = cells[i];
			if (c < 0) continue;
			if (a && a.ids.has(ids[i])) continue;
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
			drawCube(fxCtx, r.left + (f.x + 0.5) * s, r.top + (f.y + 0.5) * s, s, f.color, dk, 0, f.rot, false);
		}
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
		draw();
		drawFx(dt);
		if (anim || shake > 0 || flyers.length) raf = requestAnimationFrame(frame);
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
	if (GRAND) $('.ms-note').textContent = 'Mode test : des images de 32 cubes de côté, de la plus facile à la plus dure. Un ciel vide en roulé et en rassemblé.';
	$('.ms-rule-note').textContent = TOUR ? TOUR_NOTE : RULES[rule];
	renderList();
	window.addEventListener('storage', (e) => {
		if (e.key !== STORE) return;
		mergeSaved(saved, load());
		if (playView.hidden) renderList();
	});
	const q = levelParam(location.search, LEVELS.length);
	if (q >= 0) open(q);
	// Back or forward within the page (an anchor in between) brings another ?niveau=: show that one.
	window.addEventListener('popstate', () => {
		const n = levelParam(location.search, LEVELS.length);
		if (n < 0 && !playView.hidden) showList();
		else if (n >= 0 && (playView.hidden || n !== li)) open(n);
	});
}
