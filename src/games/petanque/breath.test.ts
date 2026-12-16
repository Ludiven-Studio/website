import { describe, it, expect } from 'vitest';
import { makeTerrain, SURFACES, PITCH_W } from './terrain';
import { makeBoule, makeJack, place, throwVelocity, type Sim } from './engine';
import { BREATH_PERIOD_S, BREATH_HOLD, BREATH_TIGHT_M, BREATH_WIDE_M, breathRadius, pointIn, landingOf, aimAt, struckOf } from './breath';

describe('the breathing circle', () => {
	it('starts wide, is tight half a breath later and rests there, never jumping', () => {
		expect(breathRadius(0).r).toBeCloseTo(BREATH_WIDE_M, 6);
		expect(breathRadius(0).tight).toBe(false);
		const mid = breathRadius(BREATH_PERIOD_S / 2);
		expect(mid.r).toBeCloseTo(BREATH_TIGHT_M, 6);
		expect(mid.tight).toBe(true);
		expect(breathRadius(BREATH_PERIOD_S * 3.5).r).toBeCloseTo(BREATH_TIGHT_M, 6);
		expect(mid.pulse).toBeCloseTo(0.5, 6); // the halo's pulse runs through the rest
		expect(breathRadius(BREATH_PERIOD_S * (0.5 - BREATH_HOLD / 2 + 0.001)).pulse).toBeLessThan(0.01);
		expect(breathRadius(BREATH_PERIOD_S * (0.5 + BREATH_HOLD / 2 - 0.001)).pulse).toBeGreaterThan(0.99);
		expect(breathRadius(0).pulse).toBeNull();
		let tight = 0, prev = breathRadius(0).r, jump = 0;
		const n = 13000;
		for (let i = 1; i <= n; i++) {
			const b = breathRadius((i / n) * BREATH_PERIOD_S);
			if (b.tight) tight++;
			jump = Math.max(jump, Math.abs(b.r - prev));
			prev = b.r;
			expect(b.r).toBeGreaterThanOrEqual(BREATH_TIGHT_M - 1e-9);
			expect(b.r).toBeLessThanOrEqual(BREATH_WIDE_M + 1e-9);
		}
		expect(tight / n).toBeGreaterThan(0.2); // a beginner's window, about a third of a second
		expect(tight / n).toBeLessThan(0.3);
		expect(jump).toBeLessThan(0.001); // under a millimetre a tenth of a millisecond: smooth
	});

	it('is tight a little wider than a boule, so a shot reaches any boule but not always the jack', () => {
		expect(BREATH_TIGHT_M).toBeGreaterThan(0.0375);
		expect(BREATH_TIGHT_M).toBeLessThan(0.075);
		expect(BREATH_TIGHT_M).toBeGreaterThan(0.0375 + 0.015);
	});

	it('draws evenly inside the circle', () => {
		let sum = 0;
		const n = 400;
		for (let i = 0; i < n; i++) {
			const p = pointIn(0.3, (i * 0.618) % 1, (i * 0.414) % 1);
			const d = Math.hypot(p.dx, p.dy);
			expect(d).toBeLessThanOrEqual(0.3 + 1e-9);
			sum += d;
		}
		expect(sum / n).toBeCloseTo(0.2, 1); // evenly over the area: the mean distance is two thirds of r
	});

	it('lights the body a throw comes down on, never one its roll meets', () => {
		const t = makeTerrain(4242, SURFACES['terre-battue'], 0.02, { slope: 0 });
		const from = { x: PITCH_W / 2, y: 0.6 };
		const mk = (c: Sim) => place(c.t, makeBoule(from.x, from.y, 0));
		const v = throwVelocity(0, 1, 8, 0.5);
		const land = landingOf({ t, bs: [], rng: 0 }, v, mk)!;
		// A jack 2 m past the landing, on the line: the roll meets it, but a point lights nothing.
		expect(struckOf({ t, bs: [place(t, makeJack(land.x, land.y + 2))], rng: 0 }, v, mk)).toBeNull();
		// A boule where the throw comes down, after a jack aside: that boule, by its index.
		const bs = [place(t, makeJack(land.x + 1, land.y + 2)), place(t, makeBoule(land.x, land.y, 1))];
		expect(struckOf({ t, bs, rng: 0 }, v, mk)).toBe(1);
		// The jack a metre aside: nothing.
		expect(struckOf({ t, bs: [place(t, makeJack(land.x + 1, land.y + 2))], rng: 0 }, v, mk)).toBeNull();
	});

	it('brings the throw down at the point drawn, inside the circle as it was', () => {
		const t = makeTerrain(4242, SURFACES['terre-battue'], 0.02, { slope: 0 });
		const s: Sim = { t, bs: [], rng: 0 };
		const from = { x: PITCH_W / 2, y: 0.6 }, dir = 1, loft = 0.5;
		const mk = (c: Sim) => place(c.t, makeBoule(from.x, from.y, 0));
		const fly = (yaw: number, speed: number) =>
			landingOf(s, throwVelocity(Math.sin(yaw) * dir, Math.cos(yaw) * dir, speed, loft), mk);
		const yaw0 = 0.02, speed0 = 8;
		const centre = fly(yaw0, speed0)!;
		expect(centre.y).toBeGreaterThan(4);
		for (const sec of [0, 0.2, BREATH_PERIOD_S / 2]) {
			const { r } = breathRadius(sec);
			for (let i = 0; i < 12; i++) {
				const o = pointIn(r, (i * 0.37 + 0.1) % 1, (i * 0.71 + 0.05) % 1);
				const to = { x: centre.x + o.dx, y: centre.y + o.dy };
				const a = aimAt(from, yaw0, speed0, dir, to, fly);
				const at = fly(a.yaw, a.speed)!;
				// The engine steps a boule 2 cm at most: the landing is known to that.
				expect(Math.hypot(at.x - to.x, at.y - to.y)).toBeLessThan(0.02);
				expect(Math.hypot(at.x - centre.x, at.y - centre.y)).toBeLessThan(r + 0.02);
			}
		}
	});
});
