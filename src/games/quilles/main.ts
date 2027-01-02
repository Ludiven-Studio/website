// QUILLES DE HUIT — menus, the throwing board, the cameras and the running of a game around the rules and the field.
import * as THREE from 'three';
import { isTypingTarget } from '../../lib/keyboard';
import { swayAt } from '../petanque/sway';
import { BEHIND, LEVELS, LOFT, SLIDE, flightOf, glide, handAt, headingTo, loftAt, loftFor, planThrow, powerAt, pullToThrow, slideAt, target, turnMax, type Level } from './aim';
import { lessonFor } from './coach';
import { PLAYERS, Person, type Look } from './people';
import { PLACES } from './places';
import { BALL_R, BARRIER, DT, Field, LEFT, PIN_R, RIGHT, SPOTS, clampLine, closeThrow, lineX, lineZ, loadPhysics, type Kind, type Throw, type Vec } from './physics';
import { BONNE, COUPS, aimText, ballNeeded, scoreCoup, total, type Distance } from './rules';
import { buildVillage } from './scene';
import { Sfx } from './sfx';

type Mode = 'solo' | 'bot' | 'duo';
type Phase = 'menu' | 'intro' | 'aim' | 'think' | 'swing' | 'fly' | 'told' | 'reset' | 'end';
interface Side { look: Look; who: string; human: boolean; card: (number | null)[]; body: Person }

// Test aids: ?auto lets the computer throw for everybody, ?x=4 runs the game four times faster, ?coup=7 starts at the 7th, ?lieu=rodez picks the place.
const params = new URLSearchParams(location.search), AUTO = params.has('auto'), FAST = Math.max(0.25, Math.min(8, Number(params.get('x')) || 1));
const FIRST = Math.max(1, Math.min(9, Math.floor(Number(params.get('coup')) || 1))) - 1;
const BEST = 'ludiven-quilles-best', PICK = 'ludiven-quilles-player', GUIDED = 'ludiven-quilles-guided', WHERE = 'ludiven-quilles-place';
const SWAY = 0.009; // rad: a hand's width at 20 m
const GOOD = 0x9be36b, PLAIN = 0xffffff, WEAK = 0xffb35c;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(`q8-${id}`) as T;
const readNum = (k: string): number => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const keepNum = (k: string, v: number): void => { try { localStorage.setItem(k, String(v)); } catch { /* storage blocked */ } };
const many = (n: number, word = 'quille') => `${n} ${word}${n > 1 ? 's' : ''}`;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** The larger of the two, eased where they cross: the camera brakes instead of stopping dead. */
const softMax = (a: number, b: number) => Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));

export async function start(): Promise<void> {
	const root = $('root'), canvas = $<HTMLCanvasElement>('view'), goBtn = $<HTMLButtonElement>('go');
	let gl: THREE.WebGLRenderer;
	try {
		gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	} catch {
		$('load').textContent = 'Ce navigateur ne sait pas afficher la 3D.';
		return;
	}
	gl.shadowMap.enabled = true;
	gl.shadowMap.type = THREE.PCFShadowMap;
	gl.toneMapping = THREE.ACESFilmicToneMapping;
	gl.toneMappingExposure = 1.12;
	gl.autoClear = false;
	const village = buildVillage(), sfx = new Sfx();
	const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 400), loupe = new THREE.PerspectiveCamera(36, 1.3, 0.1, 400);
	loupe.position.set(0.5, 2.6, 4.6);
	loupe.lookAt(-0.4, 0.15, -0.9);

	// ---------- State ----------
	let phase: Phase = 'menu', mode: Mode = 'bot', level: Level = 'moyen', pick = clamp(readNum(PICK), 0, PLAYERS.length - 1);
	let where = Math.max(0, PLACES.findIndex((p) => p.id === params.get('lieu')), params.has('lieu') ? 0 : clamp(readNum(WHERE), 0, PLACES.length - 1));
	let sides: Side[] = [], coup = 0, turn = 0, kind: Kind = 'boule', clock = 0, paused = false;
	let field: Field | null = null, before: number[] = [], got = { quille: [] as number[], boule: [] as number[] }, quilleCancelled = false;
	let lineAt = 0, lineTo = 0, loft = 0.2, throwNow: Throw | null = null, released = false, acc = 0, lastCount = 0;
	let plan: ReturnType<typeof planThrow> | null = null, planned: { x: number; th: Throw } | null = null;
	let held: { x: number; y: number; left: number; top: number; aim: number; from: number; side: number; power: number; secs: number; phase: number; turn: number; key: boolean } | null = null;
	// The eye, turned by a finger anywhere but on the board; the throw follows it.
	const look = { yaw: 0, pitch: 0, home: false };
	let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
	let keySide = 0, cheer = 0, hidden = 0;
	const keys = new Set<string>();
	// On until a whole game has been played with it.
	let guide = !readNum(GUIDED);
	const learnt = new Set<string>();
	let lesson = '';
	const d = (): Distance => COUPS[Math.min(coup, COUPS.length - 1)];
	const side = (): Side => sides[turn];
	const human = () => side().human && !AUTO;

	const model = new Map<Look, Person>();
	const personOf = (l: Look) => {
		let p = model.get(l);
		if (!p) { p = new Person(l); model.set(l, p); village.scene.add(p.group); p.dress().catch(() => undefined); }
		return p;
	};
	const showOnly = (on: Person[]) => { for (const p of model.values()) p.group.visible = on.includes(p); };

	// ---------- Screens ----------
	const screens = ['menu', 'rules', 'pausemenu', 'results', 'coach'] as const;
	const open = (id: (typeof screens)[number] | null) => {
		for (const s of screens) $(s).hidden = s !== id;
		$('hud').hidden = id === 'menu' || id === 'results' || phase === 'menu';
	};
	const say = (text: string, sub = '', tone: '' | 'good' | 'bad' = '') => {
		const m = $('msg');
		m.className = `q8-msg ${tone && `q8-${tone}`}`;
		m.replaceChildren(Object.assign(document.createElement('b'), { textContent: text }), Object.assign(document.createElement('span'), { textContent: sub }));
		m.hidden = !text;
	};
	const tell = (text: string) => { $('tip').textContent = text; $('tip').hidden = !text; };

	function drawCards(): void {
		$('cards').replaceChildren(...sides.map((s, i) => {
			const row = document.createElement('div');
			row.className = `q8-row${i === turn && phase !== 'end' ? ' q8-on' : ''}`;
			row.style.setProperty('--c', s.look.shirt);
			const cell = (cls: string, text: string, label = '') => {
				const e = document.createElement('span');
				e.className = cls;
				e.textContent = text;
				if (label) e.title = label;
				return e;
			};
			row.append(cell('q8-name', s.who), ...s.card.map((p, c) => cell(`q8-cell${c === coup && i === turn && phase !== 'end' ? ' q8-now' : ''}${p === 0 ? ' q8-zero' : ''}`, p === null ? '' : String(p), `Coup ${c + 1}, ${COUPS[c]} m`)), cell('q8-total', String(total(s.card))));
			return row;
		}));
		const head = $('heads');
		if (!head.childElementCount) head.append(document.createElement('span'), ...COUPS.map((m) => Object.assign(document.createElement('span'), { textContent: `${m}` })), Object.assign(document.createElement('span'), { textContent: 'Total' }));
	}

	function setGuide(on: boolean): void {
		guide = on;
		keepNum(GUIDED, on ? 0 : 1);
		$('guide').setAttribute('aria-pressed', String(on));
	}

	function showPlace(): void {
		$('place-name').textContent = PLACES[where].name;
		$('place-note').textContent = PLACES[where].note;
		village.setPlace(PLACES[where]);
		const name = PLACES[where].name;
		for (const id of ['tell', 'tell2']) {
			$(id).textContent = `Tu connais ${name}\u00a0? Dis-nous ce qui manque`;
			$<HTMLAnchorElement>(id).href = `mailto:contact@ludiven-studio.fr?subject=${encodeURIComponent(`Quilles de huit\u00a0: le décor de ${name}`)}`;
		}
	}

	function showPick(): void {
		const l = PLAYERS[pick], p = personOf(l);
		$('pick-name').textContent = l.name;
		$('pick-club').textContent = l.club;
		showOnly([p]);
		p.group.position.set(1.25, 0, 2.9);
		p.group.rotation.y = Math.PI + 0.28;
		p.go('joy', 0.25);
		setTimeout(() => phase === 'menu' && p === personOf(PLAYERS[pick]) && p.go('ball', 0.5), 800);
		const best = readNum(BEST);
		$('best').textContent = best ? `Ton record : ${many(best)}` : '';
	}

	function toMenu(): void {
		phase = 'menu';
		village.pointer.visible = false;
		paused = false;
		field?.free();
		field = Field.create();
		village.draw(field);
		village.arc.show(null, 0);
		village.gabarit.position.set(0, 0, 5);
		village.referee.group.visible = false;
		say('');
		tell('');
		showPick();
		showPlace();
		open('menu');
		camNow = null;
	}

	// ---------- A game ----------
	function begin(): void {
		sfx.unlock();
		const me = PLAYERS[pick], rest = PLAYERS.filter((l) => l !== me), other = rest[Math.floor(Math.random() * rest.length)];
		const make = (look: Look, who: string, isHuman: boolean): Side => ({ look, who, human: isHuman, card: COUPS.map(() => null), body: personOf(look) });
		sides = [make(me, mode === 'duo' ? me.name : 'Toi', true)];
		if (mode !== 'solo') sides.push(make(other, other.name, mode === 'duo'));
		showOnly(sides.map((s) => s.body));
		village.referee.group.visible = true;
		coup = FIRST;
		learnt.clear();
		turn = 0;
		startCoup();
		open(null);
	}

	function startCoup(): void {
		field?.free();
		field = Field.create();
		got = { quille: [], boule: [] };
		quilleCancelled = false;
		kind = d() === 1 ? 'boule' : 'quille';
		lineAt = lineTo = lineX(d());
		loft = loftFor(kind, d());
		keySide = 0;
		look.home = true;
		village.draw(field);
		stand();
		camNow = null;
		phase = 'intro';
		clock = 0;
		syncControls();
		drawCards();
		say(d() === 1 ? 'Le rabat : 1 mètre' : `${d()} mètres`, `${sides.length > 1 ? `${side().who} · ` : ''}coup ${coup + 1} sur 9`);
		tell('');
		sfx.click();
	}

	/** Everyone in the place the rules give them. */
	function stand(): void {
		const z = lineZ(d()), far = d() >= 15;
		village.gabarit.position.set(lineAt, 0, z);
		for (const [i, s] of sides.entries()) {
			if (i === turn) {
				s.body.group.position.set(lineAt, 0, z + BEHIND);
				s.body.group.rotation.y = -headingTo(kind, d(), lineAt, target(d()));
				s.body.go(kind === 'quille' ? 'ready' : 'ball', 0.35);
			} else {
				s.body.group.position.set(2.75, 0, far ? 7.5 : 3.1);
				s.body.group.rotation.y = Math.PI / 2 - 0.5;
				s.body.go('watch', 0.35);
			}
		}
		village.referee.group.position.set(LEFT + 0.35, 0, far ? 2.6 : Math.max(2.6, z));
		village.referee.group.rotation.y = -0.45;
	}

	function startAim(): void {
		phase = human() ? 'aim' : 'think';
		clock = 0;
		look.home = true;
		say('');
		before = field!.fallen();
		hint();
		loft = loftFor(kind, d());
		stand();
		syncControls();
		tell(human() ? aimText(d(), kind === 'boule' && d() !== 1 ? got.quille : null) : `${side().who} vise…`);
		village.pointer.visible = guide && human() && d() !== 1 && !before.includes(BONNE);
		teach();
		$('step').textContent = d() === 1 ? 'La boule' : kind === 'quille' ? '1 · La quille joueuse' : '2 · La boule';
		if (!human()) {
			planned = null;
			plan = planThrow(field!, kind, d(), got.quille, side().human ? 'fort' : level, Math.random);
		}
	}

	/** The game waits while a new rule is read. */
	function teach(): void {
		const l = guide && human() && !paused ? lessonFor(d(), kind, got.quille, learnt) : null;
		if (!l) return;
		lesson = l.id;
		paused = true;
		$('coach-title').textContent = l.title;
		$('coach-text').textContent = l.text;
		open('coach');
		$('coach-ok').focus({ preventScroll: true });
	}

	function syncControls(): void {
		const on = phase === 'aim';
		$('controls').hidden = !on;
		$('step').hidden = phase !== 'aim' && phase !== 'think';
		const [a, b] = LOFT[kind], at = (v: number) => String((v - a) / (b - a));
		$('pad').style.setProperty('--t', at(loft));
		$('pad').style.setProperty('--good', at(loftFor(kind, d())));
		// Once the skittle is played the gabarit stays where it is.
		const locked = kind === 'boule' && d() !== 1;
		$('gab').classList.toggle('q8-locked', locked);
		$('gab').setAttribute('aria-disabled', String(locked));
		$('gab').style.setProperty('--mid', String(alongSlide(lineX(d()))));
		showSlide();
	}

	const alongSlide = (x: number): number => (x - SLIDE[0]) / (SLIDE[1] - SLIDE[0]);
	/** The handle is under the finger at once; the gabarit and the thrower glide after it. */
	function showSlide(): void {
		$('gab').style.setProperty('--x', String(alongSlide(lineTo)));
		$('gab').setAttribute('aria-valuenow', String(Math.round(alongSlide(lineTo) * 100)));
	}
	function slideTo(x: number): void {
		if (phase !== 'aim' || paused || held || (kind === 'boule' && d() !== 1)) return;
		lineTo = clampLine(x);
		showSlide();
	}

	/** What the camera adds to the heading: nothing once it is turned away to look at the village. */
	const eyeAim = (): number => (Math.abs(look.yaw) <= turnMax(d()) && !look.home ? look.yaw : 0);
	const heading = (): number => headingTo(kind, d(), lineAt, { x: target(d()).x + keySide, z: target(d()).z }) + eyeAim();

	/** The throw as the hand holds it now, sway included. */
	function aimed(): Throw {
		const h = held!, sway = swayAt(h.secs, SWAY, h.phase, h.turn);
		const th = pullToThrow(kind, d(), lineAt, h.side, h.power, loft);
		return { ...th, yaw: th.yaw + h.aim + sway.yaw, speed: th.speed * (1 + sway.speed) };
	}

	function swing(th: Throw): void {
		throwNow = th;
		village.pointer.visible = false;
		held = null;
		released = false;
		phase = 'swing';
		clock = 0;
		village.arc.show(null, 0);
		tell('');
		syncControls();
		side().body.group.rotation.y = -th.yaw;
		side().body.go(kind === 'quille' ? 'strike' : 'ballGo', 0.2);
		sfx.swing();
	}

	function endThrow(): void {
		const { felled, cancelled } = closeThrow(field!, before);
		got[kind] = felled;
		if (kind === 'quille') quilleCancelled = cancelled;
		village.draw(field);
		phase = 'told';
		clock = 0;
		if (kind === 'quille' && ballNeeded(d(), felled)) {
			const safe = scoreCoup({ d: d(), byQuille: felled, byBoule: [] });
			say(cancelled ? 'Hors du terrain' : felled.length ? many(felled.length) : 'À blanc', cancelled ? 'La quille joueuse est annulée' : safe.valid ? (felled.includes(2) ? 'La bonne est tombée' : 'Dispensé de la bonne') : 'La bonne reste à faire', safe.valid ? 'good' : '');
			side().body.go(safe.valid ? 'joy' : 'idle', 0.3);
			if (felled.length) sfx.clap(felled.length / 16);
			return;
		}
		const s = scoreCoup({ d: d(), byQuille: got.quille, byBoule: got.boule, quilleCancelled });
		side().card[coup] = s.points;
		const top = d() === 1 ? 8 : 9, full = s.points === top;
		say(full ? `${s.points} : tout est tombé !` : many(s.points), !s.valid ? 'La bonne est restée debout : coup nul' : d() === 1 ? 'au rabat' : `${s.points - 1} tombée${s.points > 2 ? 's' : ''} + la quille joueuse`, s.points >= 5 ? 'good' : s.points ? '' : 'bad');
		if (!s.valid || (quilleCancelled && s.points)) $('msg').lastElementChild!.textContent = !s.valid ? 'La bonne est restée debout : coup nul' : 'La quille joueuse, sortie du terrain, ne compte pas';
		side().body.go(s.points >= 5 ? 'joy' : s.points < 3 ? 'sad' : 'idle', 0.3);
		if (s.points >= 5) { sfx.good(); sfx.clap(s.points / 9); cheer = 2.2; } else if (!s.points) sfx.bad();
		else sfx.clap(0.1);
		drawCards();
	}

	function next(): void {
		if (kind === 'quille' && ballNeeded(d(), got.quille)) {
			kind = 'boule';
			startAim();
			return;
		}
		phase = 'reset';
		clock = 0;
		say('');
		village.rise(0);
	}

	function afterReset(): void {
		turn++;
		if (turn >= sides.length) { turn = 0; coup++; }
		if (coup < COUPS.length) return startCoup();
		finish();
	}

	function finish(): void {
		phase = 'end';
		if (guide && human()) setGuide(false);
		drawCards();
		const [a, b] = sides, ta = total(a.card), tb = b ? total(b.card) : 0, old = readNum(BEST);
		if (!AUTO && mode !== 'duo' && ta > old) keepNum(BEST, ta);
		$('result-title').textContent = !b ? `${many(ta)} sur 80` : ta === tb ? 'Égalité !' : ta > tb ? (mode === 'duo' ? `${a.who} gagne !` : 'Gagné !') : mode === 'duo' ? `${b.who} gagne !` : `${b.who} gagne`;
		$('result-note').textContent = `${b ? `${ta} à ${tb}. ` : ''}${ta >= 45 ? 'Tu joues comme un bon licencié : autour de 45 quilles par partie.' : 'Un bon joueur de club fait autour de 45 quilles. Le record est de 68.'}${mode !== 'duo' && ta > old && old ? ' Nouveau record !' : ''}`;
		$('result-cards').replaceChildren(...[...$('heads').cloneNode(true).childNodes].length ? [$('heads').cloneNode(true) as HTMLElement, $('cards').cloneNode(true) as HTMLElement].map((e) => { e.removeAttribute('id'); return e; }) : []);
		const won = !b || ta >= tb;
		a.body.go(won ? 'joy' : 'idle', 0.4);
		b?.body.go(won ? 'watch' : 'joy', 0.4);
		// Both before the skittles, facing the camera, over the score card.
		for (const [i, s] of sides.entries()) {
			s.body.group.position.set(b ? i * 1.1 - 0.2 : 0.35, 0, 3.2);
			s.body.group.rotation.y = Math.PI + (i ? 0.15 : -0.15);
		}
		camNow = null;
		if (won) { sfx.good(); sfx.clap(1); cheer = 5; }
		open('results');
	}

	// ---------- Input ----------
	const pad = $('pad'), STEER = 8; // px of slack before the finger steers
	const reach = () => Math.min(190, Math.min(root.clientWidth, root.clientHeight) * 0.42);
	const hint = () => {
		const p = held?.power ?? 0;
		$('power-text').textContent = !held ? '▲ Pose le doigt sur la boule, puis monte' : p < 0.08 ? 'Monte pour donner la force' : '◀ ▶ vise, puis lâche';
		$('arm').style.setProperty('--p', String(p));
	};
	/** From where the finger landed on the ball to where it is now. */
	const pullLine = (x: number, y: number, dx: number, dy: number) => {
		for (const [k, v] of Object.entries({ '--px': `${x}px`, '--py': `${y}px`, '--len': `${Math.hypot(dx, dy)}px`, '--deg': `${Math.atan2(dx, -dy)}rad` })) pad.style.setProperty(k, v);
	};
	const press = (x: number, y: number, key = false) => {
		if (phase !== 'aim' || held || paused) return;
		const box = pad.getBoundingClientRect(), aim = eyeAim();
		if (!key) { loft = loftAt(kind, y, box.top, box.height); pad.classList.remove('q8-call'); pullLine(x - box.left, y - box.top, 0, 0); }
		// Turned away to the village: the eye comes back to the game.
		if (!aim) look.home = true;
		held = { x, y, left: box.left, top: box.top, aim, from: keySide, side: keySide, power: 0, secs: 0, phase: Math.random() * 6.3, turn: Math.random() * 6.3, key };
		side().body.go(kind === 'quille' ? 'back' : 'ballBack', 0.45);
		pad.classList.toggle('q8-held', !key);
		syncControls();
		hint();
	};
	const pull = (x: number, y: number) => {
		if (!held || held.key) return;
		const dx = x - held.x, off = Math.abs(dx) <= STEER ? 0 : dx - Math.sign(dx) * STEER;
		held.side = clamp(held.from + (off / Math.min(root.clientWidth, root.clientHeight)) * 4.2, -3, 3);
		held.power = powerAt(y, held.top, reach());
		pullLine(held.x - held.left, held.y - held.top, dx, y - held.y);
		hint();
	};
	const letGo = (drop = false) => {
		if (!held) return;
		pad.classList.remove('q8-held');
		// Still on the board, or back on it: nothing leaves.
		if (drop || held.power < 0.08) {
			held = null;
			village.arc.show(null, 0);
			side().body.go(kind === 'quille' ? 'ready' : 'ball', 0.25);
			hint();
			return;
		}
		if (held.key) keySide = held.side;
		swing(aimed());
		hint();
	};
	/** Once the piece has left, the camera follows it. */
	const free = () => phase === 'intro' || phase === 'aim' || phase === 'think' || phase === 'swing';
	const turnFrom = (x: number, y: number) => {
		if (paused || !free()) return;
		look.home = false;
		drag = { x, y, yaw: look.yaw, pitch: look.pitch };
	};
	const turnTo = (x: number, y: number) => {
		if (!drag || held || !free()) return;
		// The finger pulls the scenery along, as in the pétanque game.
		look.yaw = clamp(drag.yaw - (x - drag.x) * 0.0045, -Math.PI, Math.PI);
		look.pitch = clamp(drag.pitch - (y - drag.y) * 0.002, -0.22, 0.45);
	};
	// iOS: native touch events; the mouse goes through pointer events.
	const finger = (on: HTMLElement, down: (x: number, y: number) => void, move: (x: number, y: number) => void, up: (drop: boolean) => void) => {
		let id: number | null = null;
		const mine = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === id);
		on.addEventListener('touchstart', (e) => { e.preventDefault(); if (id !== null && [...e.touches].some((t) => t.identifier === id)) return; const t = e.changedTouches[0]; id = t.identifier; down(t.clientX, t.clientY); }, { passive: false });
		on.addEventListener('touchmove', (e) => { e.preventDefault(); const t = mine(e); if (t) move(t.clientX, t.clientY); }, { passive: false });
		on.addEventListener('touchend', (e) => { e.preventDefault(); if (mine(e)) { id = null; up(false); } }, { passive: false });
		on.addEventListener('touchcancel', (e) => { if (mine(e)) { id = null; up(true); } });
		let mouse = false;
		on.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' && e.button === 0) { mouse = true; down(e.clientX, e.clientY); } });
		window.addEventListener('pointermove', (e) => {
			if (!mouse || e.pointerType === 'touch') return;
			// Let go outside the window: nobody told us, and nothing must leave.
			if (!e.buttons) { mouse = false; up(true); } else move(e.clientX, e.clientY);
		});
		window.addEventListener('pointercancel', (e) => { if (mouse && e.pointerType !== 'touch') { mouse = false; up(true); } });
		window.addEventListener('pointerup', (e) => { if (mouse && e.pointerType !== 'touch') { mouse = false; up(false); } });
		on.addEventListener('contextmenu', (e) => e.preventDefault());
	};
	finger(pad, press, pull, (drop) => { if (!held?.key) letGo(drop); });
	const gab = $('gab'), slideBy = (x: number) => { const t = $('rail').getBoundingClientRect(); slideTo(slideAt(x, t.left, t.width)); };
	finger(gab, slideBy, slideBy, () => undefined);
	finger(canvas, turnFrom, turnTo, () => { drag = null; });

	const pause = (on = !paused) => {
		if (phase === 'menu' || phase === 'end') return;
		// Closed by its button or a key, the lesson is read; hidden by another tab, it comes back.
		if (!on && !$('coach').hidden) learnt.add(lesson);
		paused = on;
		letGo(true);
		drag = null;
		keys.clear();
		open(on ? 'pausemenu' : null);
		if (!on && phase === 'aim') teach();
	};
	window.addEventListener('keydown', (e) => {
		if (isTypingTarget(e.target) || phase === 'menu' || phase === 'end') return;
		if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { e.preventDefault(); return pause(); }
		if (paused || phase !== 'aim') return;
		if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(0, 0, true); return; }
		if (!/^(Arrow\w+|Key[AQD])$/.test(e.code)) return;
		if (!e.code.startsWith('Key')) e.preventDefault();
		keys.add(e.code);
	});
	window.addEventListener('keyup', (e) => {
		keys.delete(e.code);
		if (e.code === 'Space' && held?.key) { e.preventDefault(); letGo(); }
	});
	window.addEventListener('blur', () => { keys.clear(); letGo(true); });
	document.addEventListener('visibilitychange', () => { if (document.hidden && !AUTO) pause(true); });

	const click = (id: string, fn: () => void) => $(id).addEventListener('click', fn);
	const step = (by: number) => { pick = (pick + by + PLAYERS.length) % PLAYERS.length; keepNum(PICK, pick); sfx.unlock(); sfx.click(); showPick(); };
	const travel = (by: number) => { where = (where + by + PLACES.length) % PLACES.length; keepNum(WHERE, where); sfx.unlock(); sfx.click(); showPlace(); };
	click('place-prev', () => travel(-1));
	click('place-next', () => travel(1));
	click('prev', () => step(-1));
	click('next', () => step(1));
	click('go', begin);
	click('again', begin);
	click('restart', () => { paused = false; begin(); });
	click('resume', () => pause(false));
	click('coach-ok', () => pause(false));
	click('guide', () => { setGuide(!guide); sfx.unlock(); sfx.click(); });
	setGuide(guide);
	click('pause', () => pause(true));
	click('home', toMenu);
	click('quit', toMenu);
	click('help', () => open('rules'));
	click('help2', () => open('rules'));
	click('rules-ok', () => open(phase === 'menu' ? 'menu' : 'pausemenu'));
	click('recenter', () => { look.home = true; });
	const choose = (group: string, set: (v: string) => void) => {
		const all = [...$(group).querySelectorAll('button')];
		for (const b of all) b.addEventListener('click', () => {
			for (const o of all) o.setAttribute('aria-pressed', String(o === b));
			set(b.value);
			sfx.unlock();
			sfx.click();
		});
	};
	choose('mode', (v) => { mode = v as Mode; $('level').hidden = mode !== 'bot'; });
	choose('level', (v) => { level = v as Level; });
	for (const b of $('level').querySelectorAll('button')) b.textContent = LEVELS[b.value as Level].name;
	const sound = () => { $('sound').textContent = sfx.muted ? 'Son : coupé' : 'Son : activé'; };
	click('sound', () => { sfx.unlock(); sfx.setMuted(!sfx.muted); sound(); });
	sound();

	// ---------- Cameras ----------
	let camNow: { at: THREE.Vector3; to: THREE.Vector3 } | null = null;
	const wantAt = new THREE.Vector3(), wantTo = new THREE.Vector3(), tmp = new THREE.Vector3(), dir = new THREE.Vector3(), quat = new THREE.Quaternion();
	function camera(dt: number): void {
		const tall = cam.aspect < 0.8;
		cam.fov = tall ? 64 : 48;
		const z = lineZ(d()), x = lineAt;
		if (phase === 'menu') {
			const a = Math.sin(performance.now() / 5200) * 0.35;
			wantAt.set((tall ? 1.3 : 0.5) + a, 1.55, tall ? 7.4 : 6.3);
			wantTo.set(tall ? 1.1 : 0.35, tall ? -0.55 : 0.95, 0);
		} else if (phase === 'end') {
			wantAt.set(0.35, 1.5, tall ? 7.6 : 7);
			wantTo.set(0.35, tall ? 0.6 : 0.3, 3);
		} else if ((phase === 'fly' && clock > 0.12) || phase === 'told' || phase === 'reset') {
			wantAt.set(d() === 1 ? 1.4 : 0.6, tall ? 2.5 : 2, d() === 1 ? 3.3 : tall ? 4.1 : 3.2);
			wantTo.set(-0.4, 0.25, -0.9);
			// Ride behind the piece, stop before the skittles so as not to run over them, and keep looking at it.
			const v = phase === 'fly' && throwNow && field?.views()[kind];
			if (v) {
				// Less and less sideways as it arrives: the skittles stay in the picture.
				const aside = clamp(0.2 + v.z / 8, 0.2, 0.7), home = -0.25 * (1 - aside);
				wantAt.set(clamp(v.x, LEFT, RIGHT) * aside + 0.55 + home, Math.max(tall ? 1.7 : 1.45, v.y + 0.65), softMax(v.z + 2.1, tall ? 2.7 : 2.1));
				wantTo.set(clamp(v.x, LEFT - 1, RIGHT + 1) * aside + home, v.y * 0.7 + 0.1, Math.max(v.z - 0.6, BARRIER));
			}
		} else {
			// Far enough back for the whole thrower, above the board on a phone held upright.
			const close = d() === 1, back = BEHIND + (tall ? 3.5 : 3.3), drop = tall ? 0.4 : 0.28;
			wantAt.set(x + (tall ? 0.68 : close ? 1.3 : 1.05), tall ? 2.3 : close ? 2.15 : 2, z + back);
			wantTo.set(close ? x + (tall ? 0.3 : 0.45) : x * 0.3 + 0.1, 0, Math.min(0, z - 9));
			wantTo.y = wantAt.y - drop * Math.hypot(wantTo.x - wantAt.x, wantTo.z - wantAt.z);
		}
		if (!camNow) camNow = { at: wantAt.clone(), to: wantTo.clone() };
		const k = 1 - Math.exp(-dt * (phase === 'fly' ? 6 + 24 * Math.min(1, clock / 0.5) : 3.6));
		camNow.at.lerp(wantAt, k);
		camNow.to.lerp(wantTo, k);
		// The finger's turn goes round the thrower, on top of the camera's own moves.
		if (look.home || !free()) { const e = Math.exp(-dt * 5); look.yaw *= e; look.pitch *= e; if (Math.abs(look.yaw) + Math.abs(look.pitch) < 0.004) { look.yaw = look.pitch = 0; look.home = false; } }
		const px = x, pz = z + BEHIND, cs = Math.cos(look.yaw), sn = Math.sin(look.yaw);
		const round = (v: THREE.Vector3) => v.set(px + (v.x - px) * cs - (v.z - pz) * sn, v.y, pz + (v.x - px) * sn + (v.z - pz) * cs);
		const eye = round(tmp.copy(camNow.at)), to = round(dir.copy(camNow.to)), away = Math.hypot(to.x - eye.x, to.z - eye.z);
		eye.y = Math.max(0.5, eye.y - look.pitch * 1.6);
		to.y += look.pitch * away;
		cam.position.copy(eye);
		cam.lookAt(to);
		$('recenter').hidden = look.home || phase !== 'aim' || Math.abs(look.yaw) + Math.abs(look.pitch) < 0.12;
		cam.updateProjectionMatrix();
	}

	// ---------- What the hands hold ----------
	const flatQuat = (yaw: number) => quat.set(Math.sin(yaw) * Math.SQRT1_2, 0, -Math.cos(yaw) * Math.SQRT1_2, Math.SQRT1_2);
	function carry(): void {
		const show = field?.views();
		const p = phase === 'menu' ? personOf(PLAYERS[pick]) : sides[turn]?.body;
		const waiting = phase === 'intro' || phase === 'aim' || phase === 'think' || (phase === 'swing' && !released);
		village.quille.visible = !!show?.quille || (waiting && kind === 'quille');
		village.boule.visible = phase === 'menu' || !!show?.boule || (phase !== 'end' && phase !== 'reset' && !show?.boule && (kind === 'quille' || waiting));
		if (!p) return;
		if (phase === 'menu' || !show?.boule) {
			p.gripAt('R', tmp);
			dir.set(0, 1, 0).applyQuaternion(p.gripR.getWorldQuaternion(quat));
			village.boule.position.copy(tmp).addScaledVector(dir, BALL_R - 0.02);
			village.boule.quaternion.setFromUnitVectors(tmp.set(0, 1, 0), dir.negate());
		}
		if (waiting && kind === 'quille') {
			const yaw = -p.group.rotation.y;
			p.gripAt('L', tmp);
			village.quille.position.set(tmp.x + Math.cos(yaw) * 0.27, tmp.y, tmp.z + Math.sin(yaw) * 0.27);
			village.quille.quaternion.copy(flatQuat(yaw));
		}
	}

	/** Whether this flight meets a standing skittle. */
	function meets(pts: Vec[]): boolean {
		const up = SPOTS.filter((s) => !before.includes(s.n)), wide = kind === 'quille' ? 0.3 : BALL_R + PIN_R;
		return pts.some((p) => p.y < 0.66 && up.some((s) => Math.abs(p.x - s.x) < wide && Math.abs(p.z - s.z) < 0.28));
	}
	function preview(): void {
		const th = aimed(), from = handAt(kind, d(), lineAt, th.yaw), pts = flightOf(kind, th, from);
		if (kind === 'boule') {
			const end = pts[pts.length - 1];
			// The ball rolls on: shown up to the first skittles.
			for (let z = end.z - 0.3; z > 0.4 && pts.length < 200; z -= 0.3) pts.push({ x: end.x + (end.z - z) * Math.tan(th.yaw), y: BALL_R, z });
		}
		village.arc.show(pts, meets(pts) || (kind === 'boule' && meets([...Array(10)].map((_, i) => ({ x: pts[pts.length - 1].x - i * 0.3 * -Math.tan(th.yaw), y: 0.1, z: pts[pts.length - 1].z - i * 0.3 })))) ? GOOD : held!.power < 0.3 ? WEAK : PLAIN);
		side().body.group.rotation.y = -th.yaw;
	}

	// ---------- Loop ----------
	function update(dt: number): void {
		clock += dt;
		if (phase === 'intro' && clock > 1.5) startAim();
		else if (phase === 'aim') {
			const turnBy = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0), rise = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
			// On the slider itself, the arrows move the gabarit.
			const onGab = document.activeElement === gab, along = (keys.has('KeyD') || (onGab && turnBy > 0) ? 1 : 0) - (keys.has('KeyA') || keys.has('KeyQ') || (onGab && turnBy < 0) ? 1 : 0);
			if (along) slideTo(lineTo + along * dt * 1.6);
			if (lineAt !== lineTo) village.gabarit.position.x = side().body.group.position.x = lineAt = glide(lineAt, lineTo, dt);
			if (turnBy && !onGab) { keySide = clamp(keySide + turnBy * dt * 0.8, -3, 3); if (held?.key) held.side = keySide; }
			if (!held) side().body.group.rotation.y = -heading();
			if (rise) { const [a, b] = LOFT[kind]; loft = clamp(loft + rise * dt * 0.25, a, b); syncControls(); }
			if (held) {
				held.secs += dt;
				// The bar goes up and comes back while the key is held.
				if (held.key) { const t = (held.secs * 0.62) % 2; held.power = t < 1 ? t : 2 - t; hint(); }
				preview();
			}
		} else if (phase === 'think') {
			const until = performance.now() + 9;
			while (plan && performance.now() < until) { const r = plan.next(); if (r.done) { planned = r.value; plan = null; side().body.go(kind === 'quille' ? 'back' : 'ballBack', 0.5); clock = Math.min(clock, 0.6); } }
			if (planned && clock > 1.3) swing(planned.th);
		} else if (phase === 'swing' && !released && clock >= 0.2) {
			released = true;
			const at = handAt(kind, d(), lineAt, throwNow!.yaw);
			field!.launch(kind, throwNow!, at);
			if (kind === 'quille') sfx.strike();
			side().body.go(kind === 'quille' ? 'after' : 'ballAfter', 0.28);
			phase = 'fly';
			clock = acc = lastCount = 0;
		} else if (phase === 'fly') {
			acc += dt;
			while (acc >= DT) { field!.step(); acc -= DT; }
			for (const k of field!.knocks.splice(0)) if (k.kind === 'wood') sfx.wood(k.power); else sfx.ground(k.power);
			const v = field!.views(), b = v[kind];
			if (b && b.y < 0.22 && b.z > BARRIER && Math.random() < 0.3 && clock < 3) village.dust(b, 2);
			const n = field!.fallen().filter((x) => !before.includes(x)).length;
			if (n !== lastCount) { lastCount = n; say(String(n)); }
			if (field!.atRest()) endThrow();
		} else if (phase === 'told' && clock > (kind === 'quille' && ballNeeded(d(), got.quille) ? 1.5 : 2.3)) next();
		else if (phase === 'reset') {
			village.rise(Math.max(0.001, Math.min(1, clock / 0.7)));
			if (clock > 0.85) afterReset();
		}
		if (phase === 'fly' || phase === 'swing') village.draw(field);
	}

	function resize(): void {
		const w = root.clientWidth, h = root.clientHeight;
		gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		gl.setSize(w, h, false);
		cam.aspect = w / h;
	}
	new ResizeObserver(resize).observe(root);
	resize();

	const lens = $('lens');
	function draw(): void {
		const w = root.clientWidth, h = root.clientHeight;
		gl.setViewport(0, 0, w, h);
		gl.clear();
		gl.render(village.scene, cam);
		const on = (phase === 'aim' || phase === 'think') && d() >= 10 && !paused;
		lens.hidden = !on;
		if (!on) return;
		const r = lens.getBoundingClientRect(), o = root.getBoundingClientRect(), y = h - (r.bottom - o.top);
		gl.setScissorTest(true);
		gl.setViewport(r.left - o.left, y, r.width, r.height);
		gl.setScissor(r.left - o.left, y, r.width, r.height);
		loupe.aspect = r.width / r.height;
		loupe.updateProjectionMatrix();
		gl.clear();
		gl.shadowMap.autoUpdate = false;
		gl.render(village.scene, loupe);
		gl.shadowMap.autoUpdate = true;
		gl.setScissorTest(false);
	}

	let last = performance.now(), tick = 0;
	function frame(now: number): void {
		requestAnimationFrame(frame);
		const real = Math.min(0.05, (now - last) / 1000);
		last = now;
		tick++;
		if (document.hidden) return;
		const dt = paused ? 0 : real * FAST;
		if (!paused && phase !== 'menu' && phase !== 'end') update(dt);
		cheer = Math.max(0, cheer - dt);
		hidden += dt;
		for (const p of model.values()) if (p.group.visible) p.update(dt, phase === 'swing' ? 'whip' : 'smooth');
		village.referee.update(dt);
		village.crowd.forEach((p, i) => {
			if (cheer > 0 && Math.floor(hidden * 7 + i * 0.37) !== Math.floor((hidden - dt) * 7 + i * 0.37)) p.go(Math.floor(hidden * 7 + i * 0.37) % 2 ? 'clapA' : 'clapB', 0.1);
			else if (cheer === 0 && p.group.userData.cheered) p.go(i % 3 ? 'watch' : 'idle', 0.4);
			p.group.userData.cheered = cheer > 0;
			// Half of the crowd a frame: lighter on a phone, and nobody sees it.
			if ((i + tick) % 2) p.update(dt * 2);
		});
		camera(paused ? real : real * FAST);
		village.scene.updateMatrixWorld();
		carry();
		village.update(dt);
		village.pointer.position.y = 0.98 + Math.sin(now / 220) * 0.06;
		draw();
	}

	goBtn.disabled = true;
	try {
		await loadPhysics();
	} catch {
		$('load').textContent = 'Le jeu n’a pas pu se charger. Vérifie ta connexion, puis recharge la page.';
		return;
	}
	// The first player's body, a moment; the others come as they are needed.
	const first = new Person(PLAYERS[pick]);
	model.set(PLAYERS[pick], first);
	village.scene.add(first.group);
	await Promise.race([first.dress().catch(() => undefined), new Promise((r) => setTimeout(r, 4000))]);
	for (const p of [village.referee, ...village.crowd, ...village.neighbours]) p.dress().catch(() => undefined);
	$('load').hidden = true;
	goBtn.disabled = false;
	toMenu();
	requestAnimationFrame(frame);
	if (AUTO) begin();
}
