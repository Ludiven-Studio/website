import { trackEvent } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { after, colorsPresent, count, parseRows, play, slide, type Dir, type Rule, type Trace } from './engine';
import { PALETTE, RULES, SETS, starsFor } from './levels';
import { note, sfx } from './sound';

// ?regle= picks the rule set; each keeps its own progress. The first set's levels changed, hence v2.
const RULE: Rule = (() => {
	const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('regle');
	return q === 'roule' || q === 'rassemble' ? q : 'classique';
})();
const STORE = `mistral:v2:${RULE}`;
const LEVELS = SETS[RULE];
const RATE_AFTER = 5;

interface Saved {
	done: Record<number, { best: number; stars: number }>;
	rated?: boolean;
	mute?: boolean;
}

interface Flyer {
	color: string;
	/** Page coordinates of the cube's top-left corner, px. */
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

function load(): Saved {
	try {
		const s = JSON.parse(localStorage.getItem(STORE) ?? '') as Saved;
		if (s && typeof s.done === 'object') return s;
	} catch {
		/* first visit */
	}
	return { done: {} };
}

function save(s: Saved): void {
	try {
		localStorage.setItem(STORE, JSON.stringify(s));
	} catch {
		/* private mode */
	}
}

function lum(hex: string): number {
	const n = parseInt(hex.slice(1), 16);
	return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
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
	const gap = Math.max(1, s * 0.08);
	const sz = s - gap;
	const r = Math.min(4, sz * 0.14);
	const j = ((((id * 2654435761) >>> 0) % 5) - 2) * 0.025;
	ctx.save();
	ctx.translate(cx, cy);
	if (rot) ctx.rotate(rot);
	ctx.fillStyle = j ? shade(hex, j) : hex;
	roundRect(ctx, -sz / 2, -sz / 2, sz, sz, r);
	ctx.fill();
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
	let chars: string[] = [];
	let hist: { cells: Int8Array; ids: Int16Array }[] = [];
	let moves = 0;
	let undos = 0;
	let sel = -1;
	let anim: Anim | null = null;
	let shake = 0;
	let shakeDir: Dir = 1;
	let flyers: Flyer[] = [];
	let won = false;
	let bestChain = 0;
	// The solution walk-through: the next move to show (-1 when closed), and whether this attempt used it (no stars).
	let solStep = -1;
	let solUsed = false;
	let solMoves: [number, Dir][] = [];
	const rule = RULE;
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
		playView.hidden = true;
		listView.hidden = false;
		renderList();
	}

	// ---------- a level ----------
	function open(i: number): void {
		li = i;
		listView.hidden = true;
		playView.hidden = false;
		reset();
		trackEvent('mistral:level_start', { level: i + 1, rule });
		window.scrollTo({ top: 0 });
	}

	function reset(): void {
		const b = parseRows(LEVELS[li].rows);
		W = b.W;
		H = b.H;
		chars = b.chars;
		cells = b.cells;
		ids = new Int16Array(cells.length).map((_, i) => (cells[i] >= 0 ? i : -1));
		idColor = Array.from(cells, (c) => (c >= 0 ? PALETTE[chars[c]][0] : ''));
		hist = [];
		bestChain = 0;
		closeSolution();
		solUsed = false;
		moves = 0;
		undos = 0;
		anim = null;
		won = false;
		win.hidden = true;
		sel = firstColor();
		head.textContent = `Niveau ${li + 1} · ${LEVELS[li].title}`;
		say('Glissez un cube à gauche ou à droite : toute sa couleur suit le vent.');
		renderChips();
		layout();
		hud();
		draw();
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
		$('.ms-why').textContent = `Pourquoi c'est dur : par ${lv.par}, le joueur glouton (toujours le plus de cubes) en fait ${lv.greedy}${lv.chain ? `, la meilleure solution fait tomber ${lv.chain} cube${lv.chain > 1 ? 's' : ''} en chaîne` : ''}.`;
		for (const [btn, cnt, d] of [[btnL, cntL, -1], [btnR, cntR, 1]] as const) {
			const n = exitCount(d);
			cnt.textContent = n < 0 ? '–' : String(n);
			btn.classList.toggle('ms-dead', n < 0);
		}
	}

	function exitCount(d: Dir): number {
		if (sel < 0 || won) return -1;
		const g = cells.slice();
		const st = play(g, W, H, sel, d, undefined, rule);
		return st ? st.gone : -1;
	}

	function renderChips(): void {
		chips.innerHTML = '';
		const pr = colorsPresent(cells, chars.length);
		if (sel >= 0 && !pr[sel]) sel = firstColor();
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
		sel = c;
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

	function gust(d: Dir, fromSol = false): boolean {
		if (won) return false;
		if (!fromSol && solStep >= 0) closeSolution();
		if (sel < 0) {
			sfx.bonk();
			say('Choisissez d’abord une couleur.');
			return false;
		}
		if (anim) finishAnim();
		const g = cells.slice();
		const nid = ids.slice();
		const before = cellsOf(nid);
		const st = slide(g, W, H, sel, d, nid);
		if (!st) {
			sfx.bonk();
			shake = 0.3;
			shakeDir = d;
			say(`Rien ne bouge vers la ${d < 0 ? 'gauche' : 'droite'} : cette couleur est calée.`);
			kick();
			return false;
		}
		const mid = cellsOf(nid);
		const trace: Trace = { frames: [], exits: [], bursts: [] };
		st.chain = after(g, W, H, d, rule, nid, trace);
		st.gone += st.chain;
		bestChain = Math.max(bestChain, st.chain);
		hist.push({ cells, ids });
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
		if (trace.frames.length) sfx.thud((slideDur + trace.frames.length * TICK) / pace, 0.1);
		if (trace.bursts.length) sfx.box(note(sel + 7), sfx.now() + slideDur / pace + 0.1, 0.07);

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
			setTimeout(showWin, reduced ? 200 : (animDur * 1000 + 700) / pace);
		}
		kick();
		return true;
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
		trackEvent('mistral:solution', { level: li + 1, rule, restarted });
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
		finishAnim();
		cells = h.cells;
		ids = h.ids;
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
		const rect = canvas.getBoundingClientRect();
		const bx = rect.left;
		const by = rect.top;
		const x = from % W;
		const y = (from / W) | 0;
		flyers.push({
			color: idColor[id],
			x: bx + x * s,
			y: by + y * s,
			vx: burst ? (Math.random() - 0.5) * s * 6 : d * SLIDE_SPEED * s * (0.9 + Math.random() * 0.25),
			vy: burst ? -s * (4 + Math.random() * 4) : 0,
			edge: d < 0 ? bx - s * 0.5 : bx + W * s - s * 0.5,
			dir: d,
			rot: 0,
			spin: burst ? (Math.random() - 0.5) * 14 : 0,
			falling: burst,
			delay,
		});
	}

	function undo(): void {
		if (won || !hist.length) return;
		closeSolution();
		const h = hist.pop()!;
		finishAnim();
		cells = h.cells;
		ids = h.ids;
		undos++;
		trackEvent('mistral:undo', { level: li + 1, moves, rule });
		renderChips();
		hud();
		draw();
		say(`Image remise. Le coup reste compté (${moves}).`);
	}

	function restart(): void {
		trackEvent('mistral:restart', { level: li + 1, moves, rule });
		reset();
	}

	function showWin(): void {
		const par = LEVELS[li].par;
		// A level finished with the solution shown earns no star and leaves the saved best alone.
		const st = solUsed ? 0 : starsFor(moves, par);
		if (!solUsed) {
			const prev = saved.done[li];
			saved.done[li] = { best: prev ? Math.min(prev.best, moves) : moves, stars: Math.max(prev?.stars ?? 0, st) };
			save(saved);
		}
		trackEvent('mistral:level_end', { level: li + 1, moves, par, stars: st, rule, solution: solUsed });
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
		const maxH = Math.max(220, Math.min(window.innerHeight * 0.52, 520));
		s = Math.max(14, Math.floor(Math.min(avail / W, maxH / H, 44)));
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
		if (a) {
			let fx: number;
			let k = 0;
			if (a.t < a.slideDur) fx = 1 - Math.pow(1 - a.t / a.slideDur, 3);
			else {
				fx = 1;
				k = (a.t - a.slideDur) / TICK;
			}
			const i0 = Math.min(a.frames.length - 1, Math.floor(k));
			const u = Math.min(1, k - i0);
			for (const id of a.ids) {
				let p0: number | undefined;
				let p1: number | undefined;
				let e = u;
				if (a.t < a.slideDur) {
					p0 = a.start.get(id);
					p1 = a.frames[0].get(id);
					e = fx;
				} else {
					p0 = a.frames[i0].get(id);
					p1 = i0 + 1 < a.frames.length ? a.frames[i0 + 1].get(id) : p0;
				}
				if (p0 === undefined) continue;
				if (p1 === undefined) p1 = p0;
				const x = (p0 % W) + ((p1 % W) - (p0 % W)) * e;
				const y = ((p0 / W) | 0) + (((p1 / W) | 0) - ((p0 / W) | 0)) * e;
				drawCube(ctx, (x + 0.5) * s, (y + 0.5) * s, s, idColor[id], dk, id, 0, false);
			}
		}
	}

	function drawFx(dt: number): void {
		fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
		const dk = dark();
		const g = GRAV * s;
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
					f.vy = -s * 3 * Math.random();
					f.spin = f.dir * (5 + Math.random() * 4);
				}
			} else {
				f.vy += g * dt;
				f.x += f.vx * dt;
				f.y += f.vy * dt;
				f.rot += f.spin * dt;
			}
			drawCube(fxCtx, f.x + s / 2, f.y + s / 2, s, f.color, dk, 0, f.rot, false);
		}
		flyers = flyers.filter((f) => f.y < window.innerHeight + s * 2 && f.x > -s * 3 && f.x < window.innerWidth + s * 3);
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
	let down: { x: number; y: number; id: number; color: number } | null = null;
	function colorAt(px: number, py: number): number {
		const r = canvas.getBoundingClientRect();
		const gx = Math.floor((px - r.left) / s);
		const gy = Math.floor((py - r.top) / s);
		if (gx < 0 || gy < 0 || gx >= W || gy >= H) return -1;
		return cells[gy * W + gx];
	}
	canvas.addEventListener('pointerdown', (e) => {
		down = { x: e.clientX, y: e.clientY, id: e.pointerId, color: colorAt(e.clientX, e.clientY) };
	});
	window.addEventListener('pointerup', (e) => {
		if (!down || e.pointerId !== down.id) return;
		const dx = e.clientX - down.x;
		const dy = e.clientY - down.y;
		const start = down.color;
		down = null;
		if (Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy)) {
			// A swipe that starts on a cube blows that cube's colour; elsewhere, the chosen one.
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
			trackEvent('mistral:rating', { score: Number(b.dataset.score), level: li + 1, rule });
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
		if (e.key === 'ArrowLeft') gust(-1);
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
		layout();
		draw();
	});
	new MutationObserver(() => {
		if (!playView.hidden) draw();
	}).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

	root.querySelectorAll<HTMLAnchorElement>('.ms-rule a').forEach((a) => {
		if (a.dataset.rule === rule) a.setAttribute('aria-current', 'true');
	});
	$('.ms-rule-note').textContent = RULES[rule];
	renderList();
	const q = Number(new URLSearchParams(location.search).get('niveau'));
	if (q >= 1 && q <= LEVELS.length) open(q - 1);
}
