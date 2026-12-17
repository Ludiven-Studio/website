import { trackEvent } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { colorsPresent, count, parseRows, settle, slide, type Dir } from './engine';
import { LEVELS, PALETTE, starsFor } from './levels';
import { note, sfx } from './sound';

const STORE = 'mistral:v1';
const RATE_AFTER = 5;

interface Saved {
	done: Record<number, { best: number; stars: number }>;
	rated?: boolean;
	mute?: boolean;
}

interface Mover {
	id: number;
	/** Grid positions (x, y) before the slide, after it, after the fall. */
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	y2: number;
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
}

interface Anim {
	t: number;
	slideDur: number;
	fallDur: number;
	movers: Mover[];
	ids: Set<number>;
}

const GRAV = 60; // cells / s²
const BOUNCE = 0.14; // s
const SLIDE_SPEED = 30; // cells / s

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
	function unlocked(i: number): boolean {
		return i === 0 || !!saved.done[i - 1] || !!saved.done[i];
	}

	function renderList(): void {
		grid.innerHTML = '';
		LEVELS.forEach((lv, i) => {
			const d = saved.done[i];
			const b = document.createElement('button');
			b.className = 'ms-tile';
			b.disabled = !unlocked(i);
			b.dataset.level = String(i + 1);
			const stars = d ? '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars) : '';
			b.innerHTML = `<span class="ms-tile-n">${i + 1}</span><span class="ms-tile-t">${lv.title}</span><span class="ms-tile-s" aria-hidden="true">${stars}</span><span class="ms-tile-b">${d ? `${d.best} coups · par ${lv.par}` : b.disabled ? 'à venir' : `par ${lv.par}`}</span>`;
			b.setAttribute('aria-label', `Niveau ${i + 1}, ${lv.title}${d ? `, ${d.stars} étoiles, meilleur ${d.best} coups` : ''}${b.disabled ? ', verrouillé' : ''}`);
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
		trackEvent('mistral:level_start', { level: i + 1 });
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
		const par = LEVELS[li].par;
		movesEl.textContent = `Coups : ${moves} · par : ${par}${undos ? ` · annulés : ${undos}` : ''}`;
		for (const [btn, cnt, d] of [[btnL, cntL, -1], [btnR, cntR, 1]] as const) {
			const n = exitCount(d);
			cnt.textContent = n < 0 ? '–' : String(n);
			btn.classList.toggle('ms-dead', n < 0);
		}
	}

	function exitCount(d: Dir): number {
		if (sel < 0 || won) return -1;
		const g = cells.slice();
		const st = slide(g, W, H, sel, d);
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
		anim = null;
	}

	function gust(d: Dir): void {
		if (won) return;
		if (sel < 0) {
			sfx.bonk();
			say('Choisissez d’abord une couleur.');
			return;
		}
		if (anim) finishAnim();
		const g = cells.slice();
		const nid = ids.slice();
		const before = new Map<number, number>();
		for (let i = 0; i < nid.length; i++) if (nid[i] >= 0) before.set(nid[i], i);
		const st = slide(g, W, H, sel, d, nid);
		if (!st) {
			sfx.bonk();
			shake = 0.3;
			shakeDir = d;
			say(`Rien ne bouge vers la ${d < 0 ? 'gauche' : 'droite'} : cette couleur est calée.`);
			kick();
			return;
		}
		const mid = new Map<number, number>();
		for (let i = 0; i < nid.length; i++) if (nid[i] >= 0) mid.set(nid[i], i);
		settle(g, W, H, nid);
		hist.push({ cells, ids });
		cells = g;
		ids = nid;
		moves++;

		const movers: Mover[] = [];
		let maxSlide = 0;
		let maxFall = 0;
		for (let i = 0; i < nid.length; i++) {
			const id = nid[i];
			if (id < 0) continue;
			const a = before.get(id)!;
			const m = mid.get(id)!;
			if (a === i) continue;
			const mv = { id, x0: a % W, y0: (a / W) | 0, x1: m % W, y1: (m / W) | 0, y2: (i / W) | 0 };
			movers.push(mv);
			maxSlide = Math.max(maxSlide, Math.abs(mv.x1 - mv.x0));
			maxFall = Math.max(maxFall, mv.y2 - mv.y1);
		}
		const slideDur = maxSlide ? Math.min(0.32, Math.max(0.1, maxSlide / SLIDE_SPEED)) : st.gone ? 0.08 : 0;
		const fallT = maxFall ? Math.sqrt((2 * maxFall) / GRAV) : 0;
		anim = { t: 0, slideDur, fallDur: maxFall ? fallT + BOUNCE : 0, movers, ids: new Set(movers.map((m) => m.id)) };
		if (reduced) anim = null;

		// The leaving cubes roll to the edge, then tumble off the screen.
		const rect = canvas.getBoundingClientRect();
		const bx = rect.left + (cssW - W * s) / 2;
		const by = rect.top + (cssH - H * s) / 2;
		for (const e of st.exits) {
			const x = e.from % W;
			const y = (e.from / W) | 0;
			flyers.push({
				color: idColor[e.id],
				x: bx + x * s,
				y: by + y * s,
				vx: d * SLIDE_SPEED * s * (0.9 + Math.random() * 0.25),
				vy: 0,
				edge: d < 0 ? bx - s * 0.5 : bx + W * s - s * 0.5,
				dir: d,
				rot: 0,
				spin: 0,
				falling: false,
			});
		}

		if (st.gone > 0) {
			sfx.whoosh();
			const n = Math.min(7, 2 + Math.ceil(st.gone / 6));
			const t0 = sfx.now() + 0.07;
			for (let k = 0; k < n; k++) sfx.box(note(sel + k), t0 + k * 0.06, 0.05);
		} else sfx.slide();
		if (maxFall) {
			const lands = new Set(movers.filter((m) => m.y2 > m.y1).map((m) => Math.round(Math.sqrt((2 * (m.y2 - m.y1)) / GRAV) * 20)));
			let k = 0;
			for (const t of lands) if (k++ < 4) sfx.thud(slideDur + t / 20, 0.1);
		}

		const slid = movers.length;
		const left = count(cells);
		say(
			st.gone
				? `${st.gone} cube${st.gone > 1 ? 's' : ''} envolé${st.gone > 1 ? 's' : ''}${left ? '' : ' : l’image est défaite !'}`
				: `${slid} cube${slid > 1 ? 's ont' : ' a'} glissé, rien n’est sorti.`,
		);
		renderChips();
		hud();
		if (!left) {
			won = true;
			setTimeout(showWin, reduced ? 200 : 900 / pace);
		}
		kick();
	}

	function undo(): void {
		if (won || !hist.length) return;
		const h = hist.pop()!;
		finishAnim();
		cells = h.cells;
		ids = h.ids;
		undos++;
		trackEvent('mistral:undo', { level: li + 1, moves });
		renderChips();
		hud();
		draw();
		say(`Image remise. Le coup reste compté (${moves}).`);
	}

	function restart(): void {
		trackEvent('mistral:restart', { level: li + 1, moves });
		reset();
	}

	function showWin(): void {
		const par = LEVELS[li].par;
		const st = starsFor(moves, par);
		const prev = saved.done[li];
		saved.done[li] = { best: prev ? Math.min(prev.best, moves) : moves, stars: Math.max(prev?.stars ?? 0, st) };
		save(saved);
		trackEvent('mistral:level_end', { level: li + 1, moves, par, stars: st });
		sfx.win();
		$('.ms-win-stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
		$('.ms-win-stars').setAttribute('aria-label', `${st} étoile${st > 1 ? 's' : ''} sur 3`);
		$('.ms-win-text').textContent =
			st === 3 ? `${moves} coups : à la par. Parfait.` : `${moves} coups. La par est de ${par} : il y a plus court.`;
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
			for (const m of a.movers) {
				let x = m.x1;
				let y = m.y1;
				if (a.t < a.slideDur) {
					const k = a.t / a.slideDur;
					const e = 1 - Math.pow(1 - k, 3);
					x = m.x0 + (m.x1 - m.x0) * e;
					y = m.y0;
				} else if (m.y2 > m.y1) {
					const t = a.t - a.slideDur;
					const tf = Math.sqrt((2 * (m.y2 - m.y1)) / GRAV);
					if (t < tf) y = m.y1 + 0.5 * GRAV * t * t;
					else {
						const u = Math.min(1, (t - tf) / BOUNCE);
						y = m.y2 - 0.12 * Math.sin(Math.PI * u);
					}
				}
				drawCube(ctx, (x + 0.5) * s, (y + 0.5) * s, s, idColor[m.id], dk, m.id, 0, false);
			}
		}
	}

	function drawFx(dt: number): void {
		fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
		const dk = dark();
		const g = GRAV * s;
		for (const f of flyers) {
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
			if (anim.t >= anim.slideDur + anim.fallDur) anim = null;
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
	$('.ms-back').addEventListener('click', showList);
	$('.ms-back-win').addEventListener('click', showList);
	$('.ms-next').addEventListener('click', () => open(li + 1));
	root.querySelectorAll<HTMLButtonElement>('.ms-rate [data-score]').forEach((b) =>
		b.addEventListener('click', () => {
			trackEvent('mistral:rating', { score: Number(b.dataset.score), level: li + 1 });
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

	renderList();
	const q = Number(new URLSearchParams(location.search).get('niveau'));
	if (q >= 1 && q <= LEVELS.length && unlocked(q - 1)) open(q - 1);
}
