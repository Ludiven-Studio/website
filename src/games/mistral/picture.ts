// Renversant's board: one picture under the classique rule. Pick a colour, blow it left or right: its cubes slide
// until blocked, those past the edge leave, then what lost its support falls. Ported from game.ts (the test page),
// classique only: the drawing, the move's animation, the flying cubes, taps and swipes, undo and the solution.

import { isTypingTarget } from '../../lib/keyboard';
import { BATCH_BELOW, batchCube, drawCube, flushCubes, lum, setRound, shade } from './draw';
import { after, colorsPresent, count, parseRows, play, slide, type Dir, type Trace } from './engine';
import { PALETTE } from './levels';
import { note, sfx } from './sound';

export interface Picture {
	title: string;
	rows: string[];
	par: number;
	/** One best solution: a colour letter then < or > per move. */
	sol: string;
}

export interface BoardState {
	moves: number;
	undos: number;
	/** The chosen colour's index, -1 for none. */
	sel: number;
	/** The colours still on the board, in the picture's order. */
	colors: { c: number; hex: string; name: string }[];
	/** Cubes a gust would blow off each way; -1 when the chosen colour cannot move that way. */
	left: number;
	right: number;
	msg: string;
	won: boolean;
	/** The solution walk-through, while it is open. */
	sol: { step: number; total: number; text: string } | null;
	/** The arrow the solution's next step uses. */
	hint: Dir | 0;
}

export interface Win {
	moves: number;
	/** The solution was opened on this attempt. */
	solUsed: boolean;
	bestChain: number;
}

export interface Hooks {
	state(s: BoardState): void;
	win(w: Win): void;
	/** False while a popup or a card covers the board: keys and taps go nowhere. */
	live(): boolean;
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
}

interface Anim {
	t: number;
	slideDur: number;
	/** Each cube's cell before the move, after the slide, then after each tick of falls. */
	start: Map<number, number>;
	frames: Map<number, number>[];
	/** Cubes drawn by the animation, not from the grid. */
	ids: Set<number>;
	/** Leaving cubes not launched yet: at which tick, from which cell. */
	pending: { id: number; from: number; tick: number; burst: boolean }[];
	dir: Dir;
}

interface Snap {
	cells: Int8Array;
	ids: Int16Array;
	chain: number;
}

const GRAV = 60; // cells / s²
const SLIDE_SPEED = 30; // cells / s
const TICK = 0.055; // s per cell of fall
/** The board's largest side on screen, px. */
const MAX_PX = 512;
/** Stars twinkling on the chosen colour; one twinkle lasts STAR_S seconds (rv-twinkle in RenversantGame). */
const STARS = 4;
const STAR_S = 1.6;
const GOLD = '#f2b705';

/** The same picture seen in a mirror: the par holds (left and right swap), and the solution's arrows swap too. */
export function mirror(p: Picture): Picture {
	return {
		...p,
		rows: p.rows.map((r) => [...r].reverse().join('')),
		sol: p.sol.replace(/[<>]/g, (m) => (m === '<' ? '>' : '<')),
	};
}

export class PictureBoard {
	private readonly ctx: CanvasRenderingContext2D;
	private readonly fxCtx: CanvasRenderingContext2D;
	/** The chosen colour's highlight: a lighter copy, a shine swept across it and a few stars, both moved in CSS. */
	private readonly hlBase: HTMLCanvasElement;
	private readonly hlShine: HTMLCanvasElement;
	private readonly hlStars: HTMLElement[] = [];
	/** The chosen colour's cells, where the stars land. */
	private hlCells: number[] = [];
	/** What the highlight shows: a new colour restarts the shine, new cells move the stars. */
	private hlSel = -1;
	private hlKey = '';
	private pic: Picture | null = null;
	private W = 0;
	private H = 0;
	private cells: Int8Array = new Int8Array(0);
	private ids: Int16Array = new Int16Array(0);
	private idC: Int8Array = new Int8Array(0);
	private idColor: string[] = [];
	private chars: string[] = [];
	private hist: Snap[] = [];
	private moves = 0;
	private undos = 0;
	private sel = -1;
	// The colour was picked by the game (the chosen one has gone): a second tap while the gust still plays is
	// ignored, so a double tap never blows a colour the player has not seen chosen.
	private autoSel = false;
	private busyUntil = 0;
	private down: { x: number; y: number; id: number; color: number } | null = null;
	private anim: Anim | null = null;
	private shake = 0;
	private shakeDir: Dir = 1;
	private flyers: Flyer[] = [];
	private won = false;
	private bestChain = 0;
	private msg = '';
	private solStep = -1;
	private solUsed = false;
	private solMoves: [number, Dir][] = [];
	/** A line said before the solution's step, once. */
	private solLead = '';
	private winTimer = 0;
	private s = 10;
	private cssW = 0;
	private cssH = 0;
	private raf = 0;
	private last = 0;
	private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	private readonly off: (() => void)[] = [];

	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly fx: HTMLCanvasElement,
		private readonly hl: HTMLElement,
		private readonly hooks: Hooks,
	) {
		this.ctx = canvas.getContext('2d')!;
		this.fxCtx = fx.getContext('2d')!;
		this.hlBase = document.createElement('canvas');
		this.hlBase.className = 'rv-hl-base';
		this.hlShine = document.createElement('canvas');
		this.hlShine.className = 'rv-hl-shine';
		hl.append(this.hlBase, this.hlShine);
		for (let k = 0; k < STARS; k++) {
			const st = document.createElement('i');
			st.className = 'rv-star';
			st.style.animationDelay = `${(k * STAR_S) / STARS}s`;
			hl.append(st);
			this.hlStars.push(st);
		}
		setRound(new Uint8Array(0));
		const on = <K extends keyof WindowEventMap>(t: Window | HTMLElement, ev: K, f: (e: WindowEventMap[K]) => void) => {
			t.addEventListener(ev, f as EventListener);
			this.off.push(() => t.removeEventListener(ev, f as EventListener));
		};
		on(canvas, 'pointerdown', (e) => {
			if (!this.hooks.live()) return;
			this.down = { x: e.clientX, y: e.clientY, id: e.pointerId, color: this.colorAt(e.clientX, e.clientY) };
		});
		on(window, 'pointerup', (e) => this.pointerUp(e));
		on(window, 'pointercancel', () => (this.down = null));
		on(window, 'keydown', (e) => this.key(e));
		on(window, 'resize', () => {
			this.layout();
			this.draw();
			this.drawFx(0);
		});
		const mo = new MutationObserver(() => this.draw());
		mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
		this.off.push(() => mo.disconnect());
		for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) on(window, ev, () => sfx.init());
		// A star moves while it is out (each twinkle starts and ends unseen).
		for (const st of this.hlStars) on(st, 'animationiteration', () => this.placeStar(st));
	}

	destroy(): void {
		clearTimeout(this.winTimer);
		cancelAnimationFrame(this.raf);
		this.raf = 0;
		for (const f of this.off) f();
		this.off.length = 0;
		this.hl.replaceChildren();
	}

	load(p: Picture): void {
		this.pic = p;
		this.reset();
	}

	restart(): void {
		this.reset();
	}

	/** Sizes the board to its wrapper's width; call when the wrapper may have changed size. */
	layout(): void {
		if (!this.pic) return;
		const { canvas, W, H } = this;
		const wrap = canvas.parentElement!;
		canvas.style.width = '0px';
		canvas.style.height = '0px';
		const avail = wrap.clientWidth;
		const maxH = Math.max(160, Math.min(MAX_PX, window.innerHeight * 0.62));
		this.s = Math.max(3, Math.floor(Math.min(avail / W, maxH / H, 44)));
		this.cssW = W * this.s;
		this.cssH = H * this.s;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.style.width = `${this.cssW}px`;
		canvas.style.height = `${this.cssH}px`;
		canvas.width = Math.round(this.cssW * dpr);
		canvas.height = Math.round(this.cssH * dpr);
		this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		this.fx.width = Math.round(window.innerWidth * dpr);
		this.fx.height = Math.round(window.innerHeight * dpr);
		this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const { hl } = this;
		hl.style.left = `${canvas.offsetLeft}px`;
		hl.style.top = `${canvas.offsetTop}px`;
		hl.style.width = canvas.style.width;
		hl.style.height = canvas.style.height;
		for (const cv of [this.hlBase, this.hlShine]) {
			cv.width = canvas.width;
			cv.height = canvas.height;
			cv.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
		}
		this.hlKey = '';
		this.draw();
	}

	select(c: number): void {
		if (this.won || !this.present()[c]) return;
		if (this.solStep >= 0 && this.solStep < this.solMoves.length && c !== this.solMoves[this.solStep][0]) this.closeSolution();
		this.sel = c;
		this.autoSel = false;
		sfx.pick();
		this.msg = `Couleur : ${PALETTE[this.chars[c]][1]}. Souffle-la à gauche ou à droite.`;
		this.emit();
		this.draw();
	}

	/** Blows the chosen colour toward d. False when nothing moved (or nothing was chosen). */
	gust(d: Dir, fromSol = false): boolean {
		if (this.won || !this.pic) return false;
		if (!fromSol && this.autoSel && (this.anim || performance.now() < this.busyUntil)) return false;
		if (!fromSol && this.solStep >= 0) this.closeSolution();
		if (this.sel < 0) {
			sfx.bonk();
			this.say('Choisis d’abord une couleur.');
			return false;
		}
		if (this.anim) this.finishAnim();
		const { W, H, sel } = this;
		const g = this.cells.slice();
		const nid = this.ids.slice();
		const before = cellsOf(nid);
		const st = slide(g, W, H, sel, d, nid);
		if (!st) {
			sfx.bonk();
			if (!this.reduced) this.shake = 0.3;
			this.shakeDir = d;
			this.say(`Rien ne bouge vers la ${d < 0 ? 'gauche' : 'droite'} : cette couleur est calée.`);
			this.kick();
			return false;
		}
		const mid = cellsOf(nid);
		const trace: Trace = { frames: [], exits: [], bursts: [] };
		st.chain = after(g, W, H, d, 'classique', nid, trace);
		st.gone += st.chain;
		this.hist.push({ cells: this.cells, ids: this.ids, chain: this.bestChain });
		this.bestChain = Math.max(this.bestChain, st.chain);
		this.cells = g;
		this.ids = nid;
		this.moves++;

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
		this.anim = { t: 0, slideDur, start: before, frames, ids: moving, pending, dir: d };
		const animDur = slideDur + trace.frames.length * TICK;
		this.busyUntil = performance.now() + Math.max(250, this.reduced ? 0 : animDur * 1000);
		if (this.reduced) {
			this.anim = null;
			for (const e of pending) this.launch(e.id, e.from, d, e.burst);
		}
		// The cubes blown off roll to the edge, then tumble off the screen.
		for (const e of st.exits) this.launch(e.id, e.from, d, false);

		if (st.gone > 0) {
			sfx.whoosh();
			const n = Math.min(7, 2 + Math.ceil(st.gone / 6));
			const t0 = sfx.now() + 0.07;
			for (let k = 0; k < n; k++) sfx.box(note(sel + k), t0 + k * 0.06, 0.05);
		} else sfx.slide();
		if (trace.frames.length) sfx.thud(this.reduced ? 0.05 : animDur, 0.1);

		const left = count(this.cells);
		const chainWord = st.chain ? ` (dont ${st.chain} en chaîne)` : '';
		this.msg = st.gone
			? `${st.gone} cube${st.gone > 1 ? 's' : ''} envolé${st.gone > 1 ? 's' : ''}${chainWord}${left ? '' : ' : l’image est défaite !'}`
			: `${moving.size} cube${moving.size > 1 ? 's ont' : ' a'} bougé, rien n’est sorti.`;
		this.keepSel();
		if (!left) {
			this.won = true;
			// Recorded at once: a restart or another mode before the card must not lose it or move it. Only the
			// fanfare waits for the last cubes; the cards wait on their own.
			this.hooks.win({ moves: this.moves, solUsed: this.solUsed, bestChain: this.bestChain });
			this.winTimer = window.setTimeout(() => {
				if (this.won) sfx.win();
			}, this.reduced ? 200 : animDur * 1000 + 700);
		}
		this.emit();
		this.kick();
		return true;
	}

	/** Puts the board back one move; the move stays counted. */
	undo(): void {
		if (this.won) return;
		if (!this.hist.length) {
			if (this.solStep >= 0) {
				this.closeSolution();
				this.say('Solution fermée.');
			}
			return;
		}
		this.closeSolution();
		this.restore(this.hist.pop()!);
		this.undos++;
		this.keepSel();
		this.msg = `Image remise. Le coup reste compté (${this.moves}).`;
		this.emit();
		this.draw();
	}

	// ---------- the solution, step by step ----------
	openSolution(): void {
		if (this.won || !this.pic) return;
		// It walks from the level's start: a position already changed is set back first.
		const restarted = this.moves > 0;
		if (restarted) this.reset();
		this.solMoves = (this.pic.sol.match(/[a-z][<>]/g) ?? []).map((m) => [this.chars.indexOf(m[0]), m[1] === '<' ? -1 : 1]);
		this.solStep = 0;
		this.solUsed = true;
		this.msg = '';
		this.solLead = restarted ? 'La solution repart du début.' : '';
		this.showStep();
	}

	solForward(): void {
		if (this.solStep < 0 || this.solStep >= this.solMoves.length || this.won) return;
		const [c, d] = this.solMoves[this.solStep];
		this.sel = c;
		if (!this.gust(d, true)) return;
		this.solStep++;
		this.solLead = '';
		this.showStep();
	}

	solBack(): void {
		if (this.solStep <= 0 || this.won || !this.hist.length) return;
		this.cancelAnim();
		this.restore(this.hist.pop()!);
		this.moves--;
		this.solStep--;
		this.keepSel();
		this.msg = 'Coup repris.';
		this.solLead = '';
		this.showStep();
	}

	closeSolution(): void {
		if (this.solStep < 0) return;
		this.solStep = -1;
		this.emit();
	}

	// ---------- internals ----------
	private reset(): void {
		clearTimeout(this.winTimer);
		const b = parseRows(this.pic!.rows);
		this.W = b.W;
		this.H = b.H;
		this.chars = b.chars;
		this.cells = b.cells;
		this.ids = new Int16Array(b.cells.length).map((_, i) => (b.cells[i] >= 0 ? i : -1));
		this.idC = b.cells.slice();
		this.idColor = Array.from(b.cells, (c) => (c >= 0 ? PALETTE[b.chars[c]][0] : ''));
		this.hist = [];
		this.bestChain = 0;
		this.solStep = -1;
		this.solUsed = false;
		this.moves = 0;
		this.undos = 0;
		this.cancelAnim();
		this.won = false;
		this.sel = this.present().indexOf(true);
		this.autoSel = false;
		this.msg = 'Choisis une couleur, puis souffle-la à gauche ou à droite.';
		this.layout();
		this.emit();
	}

	private present(): boolean[] {
		return colorsPresent(this.cells, this.chars.length);
	}

	/** The chosen colour has gone: the game picks the first one left. */
	private keepSel(): void {
		const pr = this.present();
		if (this.sel >= 0 && !pr[this.sel]) {
			this.sel = pr.indexOf(true);
			this.autoSel = true;
		}
	}

	private say(t: string): void {
		this.msg = t;
		this.emit();
	}

	private exitCount(d: Dir): number {
		if (this.sel < 0 || this.won) return -1;
		const g = this.cells.slice();
		const st = play(g, this.W, this.H, this.sel, d, undefined, 'classique');
		return st ? st.gone : -1;
	}

	private emit(): void {
		const pr = this.present();
		const sol = this.solStep >= 0 ? this.solText() : null;
		this.hooks.state({
			moves: this.moves,
			undos: this.undos,
			sel: this.sel,
			colors: this.chars.flatMap((ch, c) => (pr[c] ? [{ c, hex: PALETTE[ch][0], name: PALETTE[ch][1] }] : [])),
			left: this.exitCount(-1),
			right: this.exitCount(1),
			msg: this.msg,
			won: this.won,
			sol,
			hint: sol && this.solStep < this.solMoves.length ? this.solMoves[this.solStep][1] : 0,
		});
	}

	private solText(): { step: number; total: number; text: string } {
		const lead = this.solLead;
		const n = this.solMoves.length;
		const text =
			this.solStep < n
				? `Coup ${this.solStep + 1}/${n} : ${PALETTE[this.chars[this.solMoves[this.solStep][0]]][1]} ${this.solMoves[this.solStep][1] < 0 ? '← gauche' : '→ droite'}`
				: `Image défaite en ${n} coups : c'est la par.`;
		return { step: this.solStep, total: n, text: lead ? `${lead} ${text}` : text };
	}

	private showStep(): void {
		if (this.solStep < this.solMoves.length) {
			this.sel = this.solMoves[this.solStep][0];
			this.autoSel = false;
		}
		this.emit();
		this.draw();
	}

	private restore(h: Snap): void {
		this.cells = h.cells;
		this.ids = h.ids;
		this.bestChain = h.chain;
		this.cancelAnim();
	}

	private finishAnim(): void {
		if (this.anim) for (const e of this.anim.pending) this.launch(e.id, e.from, this.anim.dir, e.burst);
		this.anim = null;
	}

	/** Stops a move's animation and its flying cubes: the board is about to show another position. */
	private cancelAnim(): void {
		this.anim = null;
		this.autoSel = false;
		this.busyUntil = 0;
		this.down = null;
		this.flyers = [];
		this.shake = 0;
		this.fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
	}

	/** A cube leaving the board: blown or rolled off an edge (it tumbles away), or burst (it pops). */
	private launch(id: number, from: number, d: Dir, burst: boolean): void {
		if (this.reduced) return;
		const { W } = this;
		this.flyers.push({
			color: this.idColor[id],
			x: from % W,
			y: (from / W) | 0,
			vx: burst ? (Math.random() - 0.5) * 6 : d * SLIDE_SPEED * (0.9 + Math.random() * 0.25),
			vy: burst ? -(4 + Math.random() * 4) : 0,
			edge: d < 0 ? -0.5 : W - 0.5,
			dir: d,
			rot: 0,
			spin: burst ? (Math.random() - 0.5) * 14 : 0,
			falling: burst,
		});
	}

	private dark(): boolean {
		return document.documentElement.classList.contains('theme-dark');
	}

	private draw(): void {
		const { ctx, s, W, cells, ids, sel, anim: a } = this;
		const dk = this.dark();
		ctx.clearRect(0, 0, this.cssW, this.cssH);
		let ox = 0;
		if (this.shake > 0) ox = Math.sin(this.shake * 60) * 4 * (this.shake / 0.3) * this.shakeDir;
		for (let i = 0; i < cells.length; i++) {
			const c = cells[i];
			if (c < 0 || (a && a.ids.has(ids[i]))) continue;
			const x = i % W;
			const y = (i / W) | 0;
			drawCube(ctx, (x + 0.5) * s + (c === sel ? ox : 0), (y + 0.5) * s, s, this.idColor[ids[i]], dk, ids[i]);
		}
		if (a)
			for (const id of a.ids) {
				const at = this.animAt(a, id);
				if (at) drawCube(ctx, (at[0] + 0.5) * s, (at[1] + 0.5) * s, s, this.idColor[id], dk, id, 0, false);
			}
		this.drawHighlight(!a && this.shake <= 0 && !this.won ? sel : -1);
	}

	/** The chosen colour's highlight; -1 hides it, as during a gust. */
	private drawHighlight(c: number): void {
		const { hl, s, W, cells } = this;
		if (c < 0) {
			hl.style.visibility = 'hidden';
			this.hlSel = -1;
			this.hlKey = '';
			return;
		}
		const list: number[] = [];
		for (let i = 0; i < cells.length; i++) if (cells[i] === c) list.push(i);
		const gap = s < 10 ? 0 : Math.max(1, s * 0.08);
		const sz = s - gap;
		const r = Math.min(4, sz * 0.14);
		const hex = PALETTE[this.chars[c]][0];
		// White does not show on a white or cream colour: there the shine and the stars are gold.
		const pale = lum(hex) > 0.82;
		const paint = (cv: HTMLCanvasElement, fill: string | null) => {
			const g = cv.getContext('2d')!;
			g.clearRect(0, 0, this.cssW, this.cssH);
			if (!fill) return;
			g.fillStyle = fill;
			// One path for every cube: the flyers keep this redrawn each frame after a gust.
			g.beginPath();
			for (const i of list) {
				const x = (i % W) * s + gap / 2;
				const y = ((i / W) | 0) * s + gap / 2;
				if (r < 1.5) {
					g.rect(x, y, sz, sz);
					continue;
				}
				g.moveTo(x + r, y);
				g.arcTo(x + sz, y, x + sz, y + sz, r);
				g.arcTo(x + sz, y + sz, x, y + sz, r);
				g.arcTo(x, y + sz, x, y, r);
				g.arcTo(x, y, x + sz, y, r);
				g.closePath();
			}
			g.fill();
		};
		paint(this.hlBase, pale ? null : shade(hex, 0.5));
		paint(this.hlShine, pale ? GOLD : '#fff');
		hl.style.setProperty('--rv-star', pale ? GOLD : '#fff');
		if (c !== this.hlSel) {
			// A new choice gets its shine at once.
			this.hlShine.style.animation = 'none';
			void this.hlShine.offsetWidth;
			this.hlShine.style.animation = '';
		}
		const key = `${c}:${list.length}:${list[0]}:${list[list.length - 1]}`;
		if (key !== this.hlKey) {
			this.hlCells = list;
			for (const st of this.hlStars) this.placeStar(st);
		}
		this.hlSel = c;
		this.hlKey = key;
		hl.style.visibility = 'visible';
	}

	private placeStar(st: HTMLElement): void {
		const { hlCells: list, s, W } = this;
		if (!list.length) return;
		const i = list[(Math.random() * list.length) | 0];
		const d = Math.round(Math.min(26, Math.max(12, s * 1.5)));
		st.style.left = `${((i % W) + 0.2 + Math.random() * 0.6) * s - d / 2}px`;
		st.style.top = `${(((i / W) | 0) + 0.2 + Math.random() * 0.6) * s - d / 2}px`;
		st.style.width = st.style.height = `${d}px`;
	}

	/** Where a moving cube is drawn now, in cells; null once it has left the board. */
	private animAt(a: Anim, id: number): [number, number] | null {
		const { W } = this;
		let p0: number | undefined;
		let p1: number | undefined;
		let e: number;
		if (a.t < a.slideDur) {
			p0 = a.start.get(id);
			p1 = a.frames[0].get(id);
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

	private drawFx(dt: number): void {
		const { fxCtx, s } = this;
		fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
		const dk = this.dark();
		const r = this.canvas.getBoundingClientRect();
		for (const f of this.flyers) {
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
		this.flyers = this.flyers.filter((f) => r.top + f.y * s < window.innerHeight + s * 2 && r.left + f.x * s > -s * 3 && r.left + f.x * s < window.innerWidth + s * 3);
	}

	private frame = (t: number): void => {
		const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
		this.last = t;
		if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
		const a = this.anim;
		if (a) {
			a.t += dt;
			const now = (a.t - a.slideDur) / TICK;
			a.pending = a.pending.filter((e) => {
				if (now < e.tick) return true;
				this.launch(e.id, e.from, a.dir, e.burst);
				return false;
			});
			if (a.t >= a.slideDur + (a.frames.length - 1) * TICK) {
				for (const e of a.pending) this.launch(e.id, e.from, a.dir, e.burst);
				this.anim = null;
			}
		}
		this.draw();
		this.drawFx(dt);
		if (this.anim || this.shake > 0 || this.flyers.length) this.raf = requestAnimationFrame(this.frame);
		else this.raf = 0;
	};

	private kick(): void {
		if (this.raf) return;
		this.last = performance.now();
		this.raf = requestAnimationFrame(this.frame);
	}

	/** The colour of the cube drawn under the point: during a move, where the cubes are shown, not where they end. */
	private colorAt(px: number, py: number): number {
		const r = this.canvas.getBoundingClientRect();
		const fx = (px - r.left) / this.s;
		const fy = (py - r.top) / this.s;
		if (fx < 0 || fy < 0 || fx >= this.W || fy >= this.H) return -1;
		const a = this.anim;
		const present = this.present();
		if (a)
			for (const id of a.ids) {
				const at = this.animAt(a, id);
				if (at && fx >= at[0] && fx < at[0] + 1 && fy >= at[1] && fy < at[1] + 1) return present[this.idC[id]] ? this.idC[id] : -1;
			}
		const i = Math.floor(fy) * this.W + Math.floor(fx);
		return this.cells[i] >= 0 && !(a && a.ids.has(this.ids[i])) ? this.cells[i] : -1;
	}

	private pointerUp(e: PointerEvent): void {
		const down = this.down;
		if (!down || e.pointerId !== down.id) return;
		this.down = null;
		if (!this.hooks.live()) return;
		const dx = e.clientX - down.x;
		const dy = e.clientY - down.y;
		// The colour it started on may have left since (a key, another finger): then it is no colour.
		const start = down.color >= 0 && this.present()[down.color] ? down.color : -1;
		if (Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy)) {
			// A swipe that starts on a cube blows that cube's colour; elsewhere, the chosen one.
			if (start >= 0 && !this.won) {
				this.autoSel = false;
				this.sel = start;
			}
			this.gust(dx < 0 ? -1 : 1);
			return;
		}
		if (Math.hypot(dx, dy) > 12) return;
		const c = this.colorAt(e.clientX, e.clientY);
		if (c >= 0) this.select(c);
	}

	private key(e: KeyboardEvent): void {
		if (!this.pic || !this.hooks.live() || isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
		// A held arrow repeats: one gust per press.
		if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.repeat) e.preventDefault();
		else if (e.key === 'ArrowLeft') this.gust(-1);
		else if (e.key === 'ArrowRight') this.gust(1);
		else if (e.key === 'u' || e.key === 'U') this.undo();
		else if (e.key === 'r' || e.key === 'R') this.restart();
		else if (/^[1-9]$/.test(e.key)) {
			const list = this.present().flatMap((p, c) => (p ? [c] : []));
			const c = list[Number(e.key) - 1];
			if (c === undefined) return;
			this.select(c);
		} else return;
		e.preventDefault();
	}
}

function cellsOf(g: Int16Array): Map<number, number> {
	const m = new Map<number, number>();
	for (let i = 0; i < g.length; i++) if (g[i] >= 0) m.set(g[i], i);
	return m;
}
