/**
 * PÉTANQUE — the breathing circle, a test aim (?visee=cercle). The aim holds still. A white circle on the ground,
 * round where the throw would come down, shrinks and grows, and the throw lands at a random point inside it as it
 * is at the release: the player times the release on the tight phase rather than on the hand's sway.
 */
import { blindSim, release, stepSim, type Boule, type Impact, type Sim, type Velocity } from './engine';

export const BREATH_PERIOD_S = 1.3; // one breath, slow enough for a beginner
export const BREATH_HOLD = 0.25; // share of the breath the circle rests at its tightest
// Radius, a little wider than a boule's 3.75 cm: a shot then reaches any boule (7.5 cm centre to centre), not
// always the jack (5.25 cm).
export const BREATH_TIGHT_M = 0.06;
export const BREATH_WIDE_M = 0.45;

/** The circle `sec` seconds into a press: wide at the press, tight half a breath later and resting there a
 *  moment, eased both ways so it never jumps. `pulse` runs 0 to 1 through that rest, null outside it. */
export function breathRadius(sec: number): { r: number; tight: boolean; pulse: number | null } {
	const phase = (((sec / BREATH_PERIOD_S) % 1) + 1) % 1;
	const d = Math.abs(phase - 0.5) * 2; // 1 wide, 0 tight
	const k = Math.max(0, (d - BREATH_HOLD) / (1 - BREATH_HOLD));
	const f = k * k * (3 - 2 * k);
	const tight = k === 0;
	return {
		r: BREATH_TIGHT_M + (BREATH_WIDE_M - BREATH_TIGHT_M) * f, tight,
		pulse: tight ? Math.min(1, (phase - 0.5 + BREATH_HOLD / 2) / BREATH_HOLD) : null,
	};
}

/** A point drawn evenly inside a circle of radius `r`, from two uniform draws in [0, 1). */
export function pointIn(r: number, u: number, v: number): { dx: number; dy: number } {
	const rho = r * Math.sqrt(u), a = 2 * Math.PI * v;
	return { dx: rho * Math.cos(a), dy: rho * Math.sin(a) };
}

/** Where a throw first comes down with nobody in the way, or null when it leaves the pitch first. */
export function landingOf(s: Sim, v: Velocity, mk: (c: Sim) => Boule): { x: number; y: number } | null {
	const c = blindSim(s);
	c.bs = [];
	const b = release(c.t, mk(c), v);
	c.bs.push(b);
	const imp: Impact[] = [];
	for (let k = 0; k < 900; k++) {
		imp.length = 0;
		stepSim(c, 1 / 90, imp);
		if (!b.live) return null;
		// Where it touched, not where the step left it after the bounce.
		const down = imp.find((e) => e.kind === 'ground');
		if (down) return { x: down.x, y: down.y };
	}
	return null;
}

/**
 * The body a throw comes down on, its index in `s.bs`: met before the throw first touches the ground (a shot, or a
 * boule dropped on the jack). Null for a throw that lands first, even when its roll then meets one: a point lights
 * nothing (Raphaël, 16/12: the jack lit while the boule landed well short and rolled).
 */
export function struckOf(s: Sim, v: Velocity, mk: (c: Sim) => Boule): number | null {
	const c = blindSim(s);
	const at = c.bs.map((o) => ({ x: o.x, y: o.y }));
	const b = release(c.t, mk(c), v);
	c.bs.push(b);
	const imp: Impact[] = [];
	for (let k = 0; k < 900; k++) {
		imp.length = 0;
		stepSim(c, 1 / 90, imp);
		const hit = at.findIndex((p, i) => c.bs[i].x !== p.x || c.bs[i].y !== p.y);
		if (hit >= 0) return hit;
		if (!b.live || imp.some((e) => e.kind === 'ground')) return null;
	}
	return null;
}

/**
 * Heading and speed that bring a throw down at `to`, the loft unchanged: the heading turned by the bearing from
 * where it came down, the speed found by a secant on the range (which goes nearly as the speed squared). `fly`
 * says where a heading and a speed come down; `dir` is the lane's direction, as the aim's heading uses it.
 */
export function aimAt(
	from: { x: number; y: number }, yaw: number, speed: number, dir: number, to: { x: number; y: number },
	fly: (yaw: number, speed: number) => { x: number; y: number } | null,
): { yaw: number; speed: number } {
	const bearing = (p: { x: number; y: number }) => Math.atan2((p.x - from.x) * dir, (p.y - from.y) * dir);
	const range = (p: { x: number; y: number }) => Math.hypot(p.x - from.x, p.y - from.y);
	const want = range(to);
	let y = yaw, s = speed;
	for (let pass = 0; pass < 3; pass++) {
		const at = fly(y, s);
		if (!at) break;
		const turn = bearing(to) - bearing(at);
		y += Math.atan2(Math.sin(turn), Math.cos(turn));
		let s0 = s, r0 = range(fly(y, s0) ?? at);
		let s1 = s0 * Math.sqrt(want / Math.max(0.01, r0));
		for (let k = 0; k < 4; k++) {
			const p = fly(y, s1);
			if (!p) break;
			const r1 = range(p);
			if (Math.abs(r1 - want) < 0.001 || r1 === r0) break;
			const s2 = s1 + ((want - r1) * (s1 - s0)) / (r1 - r0);
			s0 = s1; r0 = r1; s1 = s2;
		}
		s = s1;
	}
	return { yaw: y, speed: s };
}
