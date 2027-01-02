/**
 * QUILLES DE HUIT — the field and the wood, on Rapier (the deterministic build the mölkky loads). Metres, seconds, y up.
 * The « bonne » stands at the origin; the thrower is at +z and faces -z, +x on the right.
 * Every size and place comes from the federation's rules (annexe 3): skittles a metre apart, set askew in rows of 3, 3, 2.
 */
import type * as RapierNS from '@dimforge/rapier3d-deterministic-compat';
import { RAPIER_URL } from '../molkky/physics';
import type { Distance } from './rules';

type Rapier = typeof RapierNS;
const RAPIER_PKG = '@dimforge/rapier3d-deterministic-compat';
let RAPIER: Rapier;

export const PIN_H = 0.6;
export const PIN_R = 0.035;
export const BALL_R = 0.135;
/** Field limits: 2.80 m left of the axis, 3.20 m right; the back line goes through skittle 7. */
export const LEFT = -2.8, RIGHT = 3.2, BACK = -2.35;
export const BARRIER = BACK - 1.5;
/** The « gabarit », the iron frame the thrower stays behind: 3 m long, its ends folded over 1 m. */
export const GABARIT_L = 3, GABARIT_D = 1;
export const DT = 1 / 120;
const REST_CAP_S = 7;
const DOWN = 0.8; // a skittle leaning more than ~37° is down: held up by another, it would not stand alone

export interface Spot { n: number; x: number; z: number }
/** Left row 3-4-5, middle row 2-9-6, right row 8-7. */
export const SPOTS: Spot[] = [
	{ n: 2, x: 0, z: 0 }, { n: 9, x: -0.245, z: -0.975 }, { n: 6, x: -0.585, z: -1.92 },
	{ n: 3, x: -0.905, z: 0.43 }, { n: 4, x: -1.15, z: -0.545 }, { n: 5, x: -1.49, z: -1.49 },
	{ n: 8, x: 0.613, z: -1.383 }, { n: 7, x: 0.32, z: -2.35 },
];
const spot = (n: number): Spot => SPOTS.find((s) => s.n === n)!;

/** Where the gabarit lies: from skittle 3 at 1 m, from the bonne elsewhere. */
export const lineZ = (d: Distance): number => (d === 1 ? spot(3).z + 1 : d);
/** Its middle, before the thrower slides it. */
export const lineX = (d: Distance): number => (d === 1 ? spot(3).x : 0);
/** It may slide over the whole width of the field, never on the next one. */
export const clampLine = (x: number): number => Math.max(LEFT + GABARIT_L / 2, Math.min(RIGHT - GABARIT_L / 2, x));

export type Kind = 'quille' | 'boule';
/** yaw > 0 to the right; loft in radians over the ground. */
export interface Throw { yaw: number; speed: number; loft: number }
export interface Vec { x: number; y: number; z: number }
export interface Quat extends Vec { w: number }
export interface View { x: number; y: number; z: number; q: Quat }
export interface Knock { kind: 'wood' | 'ground'; power: number }

export const velocityOf = (t: Throw): Vec => ({ x: Math.sin(t.yaw) * Math.cos(t.loft) * t.speed, y: Math.sin(t.loft) * t.speed, z: -Math.cos(t.yaw) * Math.cos(t.loft) * t.speed });

/** The speed that carries a throw through a point `dist` metres away and `rise` higher. */
export function speedFor(dist: number, rise: number, loft: number): number {
	const drop = dist * Math.tan(loft) - rise;
	return drop < 0.02 ? 40 : Math.sqrt((9.81 * dist * dist) / (2 * Math.cos(loft) ** 2 * drop));
}

let ready: Promise<void> | null = null;
export const loadPhysics = (): Promise<void> => (ready ??= (async () => {
	const spec = typeof window === 'undefined' ? RAPIER_PKG : RAPIER_URL;
	const mod = (await import(/* @vite-ignore */ spec)) as { default?: Rapier } & Rapier;
	RAPIER = mod.default ?? mod;
	await RAPIER.init();
})().catch((e) => {
	ready = null;
	throw e;
}));

const up = (q: Quat): number => 1 - 2 * (q.x * q.x + q.z * q.z);
const len = (v: Vec): number => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
const STILL = { x: 0, y: 0, z: 0 }, UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

export class Field {
	/** Seconds since the last throw. */
	t = 0;
	/** The throw under way left the field before reaching the skittles: nothing it fells counts. */
	cancelled = false;
	knocks: Knock[] = [];
	private calm = 0;
	/** A skittle is on its way down: the time limit waits for it. */
	private toppling = false;
	private touched = false;
	private flying: Kind | null = null;
	private speeds = new Map<number, Vec>();
	/** The thrown piece hit a wall or left the field: it stops at once. */
	private spent = false;

	private constructor(private world: RapierNS.World, private pins: { n: number; body: RapierNS.RigidBody }[], private thrown: Record<Kind, RapierNS.RigidBody | null>) {}

	static create(): Field {
		const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
		world.timestep = DT;
		world.integrationParameters.numSolverIterations = 8;
		const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
		const box = (hx: number, hy: number, hz: number, x: number, y: number, z: number, friction: number, bounce: number) =>
			world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(friction).setRestitution(bounce).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min), fixed);
		// Beaten earth. Off centre: a skittle standing right over the box's middle toppled by itself (the bonne did).
		box(40, 0.5, 40, 7.3, -0.5, 5.7, 0.6, 0.12);
		box((RIGHT - LEFT) / 2 + 0.6, 1, 0.35, (LEFT + RIGHT) / 2, 1, BARRIER - 0.35, 1, 0); // the sleepers: nothing comes back into play
		for (const x of [LEFT - 0.03, RIGHT + 0.03]) box(0.03, 0.125, 2.25, x, 0.125, BARRIER + 2.25, 0.5, 0.05); // side boards
		const pins = SPOTS.map((s) => ({ n: s.n, body: Field.wood(world, { x: s.x, y: PIN_H / 2, z: s.z }, UPRIGHT) }));
		return new Field(world, pins, { quille: null, boule: null });
	}

	private static wood(world: RapierNS.World, at: Vec, q: Quat): RapierNS.RigidBody {
		const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(q).setCcdEnabled(true).setLinearDamping(0.02).setAngularDamping(0.25));
		// Beech: 1.6 kg for 60 cm.
		world.createCollider(RAPIER.ColliderDesc.cylinder(PIN_H / 2, PIN_R).setDensity(700).setFriction(0.4).setRestitution(0.45), body);
		return body;
	}

	/** A copy for the computer to try throws on, in steps twice as long. Free it after. */
	clone(): Field {
		const world = RAPIER.World.restoreSnapshot(this.world.takeSnapshot());
		world.timestep = DT * 2;
		const same = (b: RapierNS.RigidBody | null) => b && world.getRigidBody(b.handle);
		return new Field(world, this.pins.map((p) => ({ n: p.n, body: world.getRigidBody(p.body.handle) })), { quille: same(this.thrown.quille), boule: same(this.thrown.boule) });
	}

	free(): void {
		this.world.free();
	}

	/** The played skittle leaves flat, across its path, turning slowly; the ball leaves rolling forward. */
	launch(kind: Kind, th: Throw, from: Vec): void {
		const v = velocityOf(th), c = Math.cos(th.yaw), s = Math.sin(th.yaw);
		if (kind === 'quille') {
			// The skittle's axis (y) laid onto the thrower's right, (cos yaw, 0, sin yaw).
			const k = Math.SQRT1_2;
			const body = Field.wood(this.world, from, { x: s * k, y: 0, z: -c * k, w: k });
			body.setLinvel(v, true);
			body.setAngvel({ x: -c * 2, y: 1.2, z: -s * 2 }, true);
			this.thrown.quille = body;
		} else {
			const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(from.x, from.y, from.z).setLinvel(v.x, v.y, v.z)
				.setAngvel({ x: (-c * th.speed) / BALL_R / 2, y: 0, z: (-s * th.speed) / BALL_R / 2 }).setLinearDamping(0.12).setAngularDamping(0.2).setCcdEnabled(true));
			// 5 kg of walnut.
			this.world.createCollider(RAPIER.ColliderDesc.ball(BALL_R).setDensity(485).setFriction(0.5).setRestitution(0.3), body);
			this.thrown.boule = body;
		}
		this.flying = kind;
		this.t = this.calm = 0;
		this.touched = this.cancelled = this.spent = false;
		this.speeds.clear();
		for (const p of this.pins) p.body.wakeUp();
	}

	/** Against the sleepers or a side board with a knock, or out of the field for good. */
	private static ended(at: Vec, knock: number): boolean {
		if (at.x < LEFT - 0.4 || at.x > RIGHT + 0.4) return true;
		const wall = at.z < BARRIER + 0.35 || (at.z < BARRIER + 4.5 && at.y < 0.45 && (at.x < LEFT + 0.35 || at.x > RIGHT - 0.35));
		return wall && knock > 0.3;
	}

	private bodies(): RapierNS.RigidBody[] {
		return [...this.pins.map((p) => p.body), this.thrown.quille, this.thrown.boule].filter((b) => b !== null);
	}

	step(): void {
		this.world.step();
		const dt = this.world.timestep;
		this.t += dt;
		let moving = false;
		this.toppling = false;
		for (const b of this.bodies()) {
			const v = b.linvel(), before = this.speeds.get(b.handle), at = b.translation();
			this.speeds.set(b.handle, { x: v.x, y: v.y, z: v.z });
			const played = this.flying !== null && b === this.thrown[this.flying], spent = played && this.spent;
			// Wood lying down may still turn a little: it fells nothing more.
			const flat = spent || (b !== this.thrown.boule && at.y < PIN_R + 0.03 && Math.abs(up(b.rotation())) < 0.2);
			if (!b.isSleeping() && (len(v) > (flat ? 0.2 : 0.04) || (!flat && len(b.angvel()) > 0.15))) {
				moving = true;
				const lean = up(b.rotation());
				if (b !== this.thrown.boule && lean > DOWN && lean < 0.995) this.toppling = true;
			}
			if (!before) continue;
			const side = Math.hypot(v.x - before.x, v.z - before.z), rise = Math.abs(v.y - before.y);
			if (played && !spent && Field.ended(at, side)) {
				this.spent = true;
				b.setLinearDamping(5);
				b.setAngularDamping(8);
				continue;
			}
			if (side > 0.7) this.knocks.push({ kind: 'wood', power: side });
			else if (rise > 0.9 && at.y < 0.4) this.knocks.push({ kind: 'ground', power: rise });
			// Wood lying on the earth stops: Rapier has no rolling resistance.
			if (!spent && b !== this.thrown.boule && at.y < PIN_R + 0.03) {
				b.setLinearDamping(1.1);
				b.setAngularDamping(2.5);
			}
		}
		const b = this.flying && this.thrown[this.flying];
		if (b && !this.touched) {
			const p = b.translation();
			if (p.x < LEFT || p.x > RIGHT) this.cancelled = true;
			// Wood left lying may stir when the throw wakes it up: only what the piece is next to counts as reached.
			if (this.pins.some((x) => { const o = x.body.translation(); return len(x.body.linvel()) > 0.3 && Math.hypot(o.x - p.x, o.z - p.z) < 1; })) this.touched = true;
		}
		this.calm = moving ? 0 : this.calm + dt;
	}

	atRest(): boolean {
		return this.t >= REST_CAP_S + (this.toppling ? 2 : 0) || (this.t > 0.5 && this.calm > (this.spent ? 0.15 : 0.3));
	}

	settle(cap = Infinity): void {
		while (!this.atRest() && this.t < cap) this.step();
	}

	fallen(): number[] {
		return this.pins.filter((p) => up(p.body.rotation()) < DOWN).map((p) => p.n).sort((a, b) => a - b);
	}

	/** After a throw: a skittle moved but standing goes back on its plate. After a cancelled throw, so do the ones it felled. */
	tidy(standing: number[]): void {
		for (const p of this.pins) {
			if (!standing.includes(p.n)) continue;
			const s = spot(p.n);
			p.body.setTranslation({ x: s.x, y: PIN_H / 2, z: s.z }, true);
			p.body.setRotation(UPRIGHT, true);
			p.body.setLinvel(STILL, true);
			p.body.setAngvel(STILL, true);
			p.body.setLinearDamping(0.02);
			p.body.setAngularDamping(0.25);
			// What lies on the plate is pushed off it, or the skittle would jump.
			for (const o of this.bodies()) {
				if (o === p.body) continue;
				const t = o.translation();
				if (t.y < 0.2 && Math.hypot(t.x - s.x, t.z - s.z) < 0.12) o.setTranslation({ x: t.x + 0.35, y: t.y, z: t.z }, true);
			}
		}
		this.flying = null;
	}

	views(): { pins: (View & { n: number })[]; quille: View | null; boule: View | null } {
		const view = (b: RapierNS.RigidBody): View => {
			const t = b.translation(), q = b.rotation();
			return { x: t.x, y: t.y, z: t.z, q: { x: q.x, y: q.y, z: q.z, w: q.w } };
		};
		const of = (k: Kind) => { const b = this.thrown[k]; return b && view(b); };
		return { pins: this.pins.map((p) => ({ n: p.n, ...view(p.body) })), quille: of('quille'), boule: of('boule') };
	}
}

/** One throw played to its end: the skittles it fells, none when it was cancelled. */
export function playOut(f: Field, kind: Kind, th: Throw, from: Vec, cap?: number): { felled: number[]; cancelled: boolean } {
	const before = f.fallen();
	f.launch(kind, th, from);
	f.settle(cap);
	return closeThrow(f, before);
}

/** What a finished throw gave, and the field made ready for the next one. */
export function closeThrow(f: Field, before: number[]): { felled: number[]; cancelled: boolean } {
	const now = f.fallen(), cancelled = f.cancelled;
	const felled = cancelled ? [] : now.filter((n) => !before.includes(n));
	f.tidy(SPOTS.map((s) => s.n).filter((n) => !before.includes(n) && !felled.includes(n)));
	return { felled, cancelled };
}
