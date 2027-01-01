import { describe, expect, it } from 'vitest';
import { LOFT, loftAt, powerAt, turnMax } from './aim';

describe('the throwing board', () => {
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
