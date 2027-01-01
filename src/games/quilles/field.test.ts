import { beforeAll, describe, expect, it } from 'vitest';
import { BARRIER, Field, LEFT, SPOTS, closeThrow, lineZ, loadPhysics, playOut } from './physics';
import { LEVELS, handAt, loftFor, planThrow, pullToThrow, type Level } from './aim';
import { COUPS, ballNeeded, scoreCoup, type Distance } from './rules';

beforeAll(loadPhysics);
const dist = (a: number, b: number) => { const p = SPOTS.find((s) => s.n === a)!, q = SPOTS.find((s) => s.n === b)!; return Math.hypot(p.x - q.x, p.z - q.z); };

describe('the field', () => {
	it('sets the eight skittles as annexe 3 draws them', () => {
		for (const [a, b] of [[3, 4], [4, 5], [2, 9], [9, 6], [3, 2], [4, 9], [5, 6], [6, 7], [8, 7]]) expect(dist(a, b)).toBeCloseTo(1, 1);
		expect(dist(9, 8)).toBeCloseTo(0.95, 2);
		expect(lineZ(20)).toBe(20);
		expect(lineZ(1)).toBeCloseTo(1.43, 2);
	});

	it('keeps them standing when nothing is thrown', () => {
		const f = Field.create();
		f.launch('boule', { yaw: 0, speed: 0.5, loft: 0 }, { x: 2, y: 0.2, z: 24 }); // wakes them all up
		for (let i = 0; i < 1200; i++) f.step();
		expect(f.fallen()).toEqual([]);
		f.free();
	});

	it.each([5, 10, 15, 20] as Distance[])('a well-struck skittle fells the bonne from %i m', (d) => {
		const f = Field.create(), th = pullToThrow('quille', d, 0, 0, 0.6, loftFor('quille', d));
		expect(playOut(f, 'quille', th, handAt('quille', d, 0, th.yaw)).felled).toContain(2);
		f.free();
	});

	it('the ball reaches the skittles from 20 m', () => {
		const f = Field.create(), th = pullToThrow('boule', 20, 0, 0, 0.6, loftFor('boule', 20));
		expect(playOut(f, 'boule', th, handAt('boule', 20, 0, th.yaw)).felled).toContain(2);
		f.free();
	});

	it('cancels a throw that leaves the field on its way, and stands up what it felled', () => {
		const f = Field.create();
		f.launch('boule', { yaw: -0.5, speed: 9, loft: 0.05 }, { x: LEFT + 0.5, y: 0.4, z: 8 });
		f.settle();
		expect(closeThrow(f, [])).toEqual({ felled: [], cancelled: true });
		expect(f.fallen()).toEqual([]);
		f.free();
	});

	it('ends the throw as soon as the ball has hit the straw', () => {
		const f = Field.create(), th = pullToThrow('boule', 5, 0, 2, 0.6, loftFor('boule', 5));
		f.launch('boule', th, handAt('boule', 5, 0, th.yaw));
		while (f.views().boule!.z > BARRIER + 0.3 && f.t < 6) f.step();
		const hit = f.t;
		f.settle();
		expect(hit).toBeLessThan(2);
		expect(f.t - hit).toBeLessThan(0.8);
		f.free();
	});

	// Thrown back by the straw, a skittle can stand a moment on its end before it falls.
	it.each([[0, 0.7, 2], [0.6, 0.7, 8]])('still counts a skittle that topples after the ball has stopped (%f, %f)', (side, power, n) => {
		const f = Field.create(), th = pullToThrow('boule', 20, 0, side, power, loftFor('boule', 20));
		expect(playOut(f, 'boule', th, handAt('boule', 20, 0, th.yaw)).felled).toContain(n);
		f.free();
	});

	it('waits for a skittle on its way down when the time is up', () => {
		const f = Field.create(), pin = (f as unknown as { pins: { body: { setRotation(q: object, wake: boolean): void; setAngvel(v: object, wake: boolean): void } }[] }).pins[0].body;
		f.launch('boule', { yaw: 0, speed: 0.5, loft: 0 }, { x: 2, y: 0.2, z: 24 });
		pin.setRotation({ x: Math.sin(0.2), y: 0, z: 0, w: Math.cos(0.2) }, true);
		pin.setAngvel({ x: 1.5, y: 0, z: 0 }, true);
		f.t = 6.99;
		f.settle();
		expect(f.fallen()).toHaveLength(1);
		expect(f.t).toBeLessThan(9.1);
		f.free();
	});

	it('cancels a throw that leaves the field although a skittle far away stirs', () => {
		const f = Field.create(), pin = (f as unknown as { pins: { body: { setLinvel(v: object, wake: boolean): void } }[] }).pins[0].body;
		f.launch('boule', { yaw: -0.5, speed: 9, loft: 0.05 }, { x: LEFT + 0.5, y: 0.4, z: 8 });
		pin.setLinvel({ x: 0, y: 0, z: -0.6 }, true);
		f.settle();
		expect(f.cancelled).toBe(true);
		f.free();
	});

	it('leaves the fallen skittles lying for the ball', () => {
		const f = Field.create(), th = pullToThrow('quille', 5, 0, 0, 0.6, loftFor('quille', 5));
		const { felled } = playOut(f, 'quille', th, handAt('quille', 5, 0, th.yaw));
		for (let i = 0; i < 240; i++) f.step();
		expect(f.fallen()).toEqual(felled);
		f.free();
	});
});

describe('the computer', () => {
	it('plays better from one level to the next, never past the record', { timeout: 120_000 }, () => {
		const game = (level: Level, seed: number) => {
			let s = seed;
			const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
			return COUPS.map((d) => {
				const f = Field.create(), got = { quille: [] as number[], boule: [] as number[] };
				let quilleCancelled = false;
				for (const kind of d === 1 ? (['boule'] as const) : (['quille', 'boule'] as const)) {
					if (kind === 'boule' && !ballNeeded(d, got.quille)) break;
					const plan = planThrow(f, kind, d, got.quille, level, rnd);
					let r = plan.next();
					while (!r.done) r = plan.next();
					const end = playOut(f, kind, r.value.th, handAt(kind, d, r.value.x, r.value.th.yaw));
					got[kind] = end.felled;
					if (kind === 'quille') quilleCancelled = end.cancelled;
				}
				f.free();
				return scoreCoup({ d, byQuille: got.quille, byBoule: got.boule, quilleCancelled }).points;
			});
		};
		const sum = (level: Level, seed: number) => game(level, seed).reduce((a, b) => a + b);
		const [weak, strong] = [sum('facile', 7919), sum('fort', 7919)];
		if (process.env.QUILLES_MEASURE) for (const l of Object.keys(LEVELS) as Level[]) console.log(l, [1, 2, 3, 4].map((n) => sum(l, n * 7919)).join(' '));
		expect(weak).toBeLessThan(strong);
		expect(strong).toBeGreaterThan(40);
		expect(strong).toBeLessThan(70);
	});
});
