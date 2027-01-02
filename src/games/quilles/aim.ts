// QUILLES DE HUIT — from the player's pull to a throw, and the computer's own throws.
import { BALL_R, PIN_H, SPOTS, clampLine, lineX, lineZ, playOut, speedFor, type Field, type Kind, type Throw, type Vec } from './physics';
import { BONNE, scoreCoup, type Distance } from './rules';

/** From the thrower's feet to where each piece leaves the hand, before the heading turns it. */
export const HAND: Record<Kind, Vec> = { quille: { x: 0.02, y: 0.78, z: -0.5 }, boule: { x: 0.16, y: 0.4, z: -0.55 } };
/** The feet stay that far behind the gabarit. */
export const BEHIND = 0.75;
export const MAX_SPEED: Record<Kind, number> = { quille: 18, boule: 13 };
export const LOFT: Record<Kind, [number, number]> = { quille: [0.05, 0.75], boule: [0.02, 0.45] };
export const HIT_Y = PIN_H * 0.6;

export const loftFor = (kind: Kind, d: Distance): number => (kind === 'boule' ? (d === 1 ? 0.06 : 0.07 + d * 0.006) : { 1: 0.1, 5: 0.12, 10: 0.22, 15: 0.33, 20: 0.44 }[d]);

/** World place of the hand for a thrower standing behind the gabarit at `x`, turned by `yaw`. */
export function handAt(kind: Kind, d: Distance, x: number, yaw: number): Vec {
	const h = HAND[kind], c = Math.cos(yaw), s = Math.sin(yaw);
	return { x: x + h.x * c - h.z * s, y: h.y, z: lineZ(d) + BEHIND + h.x * s + h.z * c };
}

/** Heading from the thrower's place to a point of the field, the hand's own offset taken in. */
export function headingTo(kind: Kind, d: Distance, x: number, to: { x: number; z: number }): number {
	let yaw = 0;
	for (let i = 0; i < 4; i++) {
		const h = handAt(kind, d, x, yaw);
		yaw = Math.atan2(to.x - h.x, h.z - to.z);
	}
	return yaw;
}

/** The speed that brings this throw on the target: through the skittle's body, or for the ball a strong roll. */
export function goodSpeed(kind: Kind, d: Distance, from: Vec, to: { x: number; z: number }, loft: number): number {
	const dist = Math.hypot(to.x - from.x, to.z - from.z);
	if (kind === 'boule') return d === 1 ? 8 : Math.min(MAX_SPEED.boule, 8 + d * 0.22);
	return Math.min(MAX_SPEED.quille, Math.max(7, speedFor(dist, HIT_Y - from.y, loft)));
}

export const target = (d: Distance): { x: number; z: number } => SPOTS.find((s) => s.n === (d === 1 ? 3 : BONNE))!;

/** The camera turned further than this is looking at the village, not aiming. */
export const turnMax = (d: Distance): number => Math.atan2(2.2, lineZ(d) + BEHIND);

/** How far the gabarit may slide, from the left end of its slider to the right one. */
export const SLIDE: [number, number] = [clampLine(-99), clampLine(99)];
/** The gabarit's place for a finger at `x` on a slider `width` wide. */
export const slideAt = (x: number, left: number, width: number): number => clampLine(SLIDE[0] + ((x - left) / Math.max(1, width)) * (SLIDE[1] - SLIDE[0]));
/** One step of the gabarit towards where it is wanted: quick, without a jump, the same at any frame rate. */
export const glide = (at: number, to: number, dt: number): number => (Math.abs(to - at) < 0.002 ? to : to + (at - to) * Math.exp(-14 * dt));

/** Where a finger on the ball sets the height: flat at its top, high at its bottom, as in the pétanque game. */
export function loftAt(kind: Kind, y: number, top: number, height: number): number {
	const [a, b] = LOFT[kind], edge = Math.min(10, height / 8);
	return a + (b - a) * Math.max(0, Math.min(1, (y - top - edge) / (height - 2 * edge)));
}
/** Strength of a pull: nothing while the finger is still on the ball, full `reach` above it. */
export const powerAt = (y: number, top: number, reach: number): number => Math.max(0, Math.min(1, (top - y) / reach));

/** A pull of the finger: `side` in metres at the target, `power` 0 to 1, 0.6 being the right strength. */
export function pullToThrow(kind: Kind, d: Distance, x: number, side: number, power: number, loft: number): Throw {
	const t = target(d), at = { x: t.x + side, z: t.z };
	const yaw = headingTo(kind, d, x, at);
	const good = goodSpeed(kind, d, handAt(kind, d, x, yaw), at, loft);
	return { yaw, loft, speed: Math.min(MAX_SPEED[kind] * 1.1, good * (0.55 + 0.75 * power)) };
}

/** The flight, until it comes down to `floor`; the ball's goes on along the ground. */
export function flightOf(kind: Kind, th: Throw, from: Vec): Vec[] {
	const out: Vec[] = [], c = Math.cos(th.loft) * th.speed, floor = kind === 'boule' ? BALL_R : 0.04;
	for (let t = 0; t < 4; t += 0.03) {
		const y = from.y + Math.sin(th.loft) * th.speed * t - 4.905 * t * t;
		out.push({ x: from.x + Math.sin(th.yaw) * c * t, y: Math.max(floor, y), z: from.z - Math.cos(th.yaw) * c * t });
		if (y < floor) break;
	}
	return out;
}

export const LEVELS = {
	facile: { name: 'Débutant', yaw: 0.046, speed: 0.12 },
	moyen: { name: 'Habitué', yaw: 0.016, speed: 0.055 },
	fort: { name: 'Champion', yaw: 0.006, speed: 0.025 },
} as const;
export type Level = keyof typeof LEVELS;

const bell = (rnd: () => number): number => (rnd() + rnd() + rnd() - 1.5) / 0.75;

/** What a finished throw is worth to the computer: the points it holds, and the right to count them. */
function worth(d: Distance, kind: Kind, byQuille: number[], felled: number[]): number {
	const s = scoreCoup(kind === 'quille' ? { d, byQuille: felled, byBoule: [] } : { d, byQuille, byBoule: felled });
	return kind === 'quille' ? felled.length + (s.valid ? 4 : 0) : s.points + felled.length * 0.01;
}

/** The computer's throw: it tries a dozen on copies of the field, one a step, and plays the best with its hand's error. */
export function* planThrow(f: Field, kind: Kind, d: Distance, byQuille: number[], level: Level, rnd: () => number): Generator<void, { x: number; th: Throw }> {
	const down = f.fallen(), loft = loftFor(kind, d);
	const left = SPOTS.filter((s) => !down.includes(s.n));
	const spots = left.length ? left : SPOTS;
	const needs = d !== 1 && !scoreCoup({ d, byQuille, byBoule: [] }).valid && kind === 'boule' && !down.includes(BONNE);
	let best: { x: number; th: Throw } | null = null, bestV = -Infinity;
	for (const s of needs ? spots.filter((p) => p.n === BONNE) : spots) for (const off of [-0.05, 0.05]) {
		const x = lineX(d), at = { x: s.x + off, z: s.z }, yaw = headingTo(kind, d, x, at), from = handAt(kind, d, x, yaw);
		const th = { yaw, loft, speed: goodSpeed(kind, d, from, at, loft) };
		const copy = f.clone();
		const v = worth(d, kind, byQuille, playOut(copy, kind, th, from, 3.5).felled);
		copy.free();
		if (v > bestV) { bestV = v; best = { x, th }; }
		yield;
	}
	const { x, th } = best!, e = LEVELS[level];
	return { x, th: { loft: th.loft, yaw: th.yaw + bell(rnd) * e.yaw, speed: th.speed * (1 + bell(rnd) * e.speed) } };
}
