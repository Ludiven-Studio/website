import { describe, expect, it } from 'vitest';
import { LOFT, SLIDE, glide, loftAt, powerAt, slideAt, turnMax } from './aim';

describe('the throwing ball', () => {
	it('throws flat from its top and high from its bottom, without leaving the range', () => {
		expect(loftAt('quille', 700, 700, 124)).toBeCloseTo(LOFT.quille[0]);
		expect(loftAt('quille', 824, 700, 124)).toBeCloseTo(LOFT.quille[1]);
		expect(loftAt('boule', 762, 700, 124)).toBeCloseTo((LOFT.boule[0] + LOFT.boule[1]) / 2);
	});
	it('gives no strength while the finger is on it, full strength at the end of the pull', () => {
		expect(powerAt(790, 700, 160)).toBe(0);
		expect(powerAt(700, 700, 160)).toBe(0);
		expect(powerAt(620, 700, 160)).toBeCloseTo(0.5);
		expect(powerAt(300, 700, 160)).toBe(1);
	});
	it('lets the camera aim less and less as the field gets longer', () => {
		expect(turnMax(1)).toBeGreaterThan(0.6);
		expect(turnMax(20)).toBeLessThan(0.12);
	});
});

describe('the gabarit slider', () => {
	it('covers the whole slide, and no more', () => {
		expect(slideAt(100, 100, 200)).toBeCloseTo(SLIDE[0]);
		expect(slideAt(200, 100, 200)).toBeCloseTo((SLIDE[0] + SLIDE[1]) / 2);
		expect(slideAt(300, 100, 200)).toBeCloseTo(SLIDE[1]);
		expect(slideAt(900, 100, 200)).toBe(SLIDE[1]);
	});
	it('glides from end to end in under half a second, without a jump, at any frame rate', () => {
		for (const fps of [30, 60, 120]) {
			let at = SLIDE[0], biggest = 0;
			for (let i = 0; i < fps / 2; i++) { const next = glide(at, SLIDE[1], 1 / fps); biggest = Math.max(biggest, next - at); at = next; }
			expect(at).toBeCloseTo(SLIDE[1], 2);
			expect(biggest * fps).toBeLessThan(45);
		}
	});
});
