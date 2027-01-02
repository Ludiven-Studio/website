import { describe, expect, it } from 'vitest';
import { BONNE, SETS, ballGeometry, skittleGeometry } from './gear';
import { BALL_R, PIN_H, PIN_R } from './physics';

describe('the wood', () => {
	it('a skittle fills the shape the physics knows, painted or not', () => {
		for (const bands of [[], BONNE, ...SETS]) {
			const g = skittleGeometry(bands);
			g.computeBoundingBox();
			const b = g.boundingBox!;
			expect(b.max.y - b.min.y).toBeCloseTo(PIN_H, 5);
			expect(b.max.x).toBeCloseTo(PIN_R, 5);
			for (const name of ['position', 'normal', 'uv', 'color']) expect([...g.getAttribute(name).array].every(Number.isFinite)).toBe(true);
		}
	});

	it('the ball is round, cut at the top only, and no triangle spans the seam of its grain', () => {
		const g = ballGeometry(), at = g.getAttribute('position'), uv = g.getAttribute('uv');
		let low = BALL_R, high = 0;
		for (let i = 0; i < at.count; i++) {
			const r = Math.hypot(at.getX(i), at.getY(i), at.getZ(i));
			high = Math.max(high, r);
			if (at.getY(i) < 0) expect(r).toBeCloseTo(BALL_R, 4);
			low = Math.min(low, r);
		}
		expect(high).toBeCloseTo(BALL_R, 4);
		expect(low).toBeLessThan(BALL_R - 0.03);
		for (let i = 0; i < uv.count; i += 3) {
			const k = [i, i + 1, i + 2], u = k.map((j) => uv.getX(j));
			// Away from the two ends of the grain, where the turns meet.
			if (k.every((j) => at.getY(j) < 0 && Math.abs(at.getX(j)) < BALL_R * 0.8)) expect(Math.max(...u) - Math.min(...u)).toBeLessThan(0.3);
		}
	});
});
