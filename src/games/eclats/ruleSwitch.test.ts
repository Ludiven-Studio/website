import { describe, expect, it } from 'vitest';
import versionFile from '../../../public/dragons-gems/version.json';
import { SHAPES_FROM, parseShapesFrom, shapesNow, shapesOnDay } from './ruleSwitch';

const at = (iso: string): number => Date.parse(iso);

describe('Éclats shape rule switch', () => {
	it('reads the shipped version.json: no field means no switch, a field must be readable', () => {
		const field = (versionFile as { shapes_from?: unknown }).shapes_from;
		if (field === undefined) expect(SHAPES_FROM).toBeNull();
		else expect(SHAPES_FROM).not.toBeNull();
	});

	it('no field, or an unreadable one: the old rule everywhere', () => {
		for (const bad of [undefined, null, '', '2026-12-18', '2026-12-18T00:00:00', 'demain', 20261218]) {
			const from = parseShapesFrom(bad);
			expect(from).toBeNull();
			expect(shapesNow(at('2030-01-01T00:00:00Z'), from)).toBe(false);
			expect(shapesOnDay('2030-01-01', from)).toBe(false);
		}
	});

	it('takes ISO 8601 with an explicit offset', () => {
		expect(parseShapesFrom('2026-12-18T00:00:00+01:00')).toBe(at('2026-12-17T23:00:00Z'));
		expect(parseShapesFrom('2026-12-17T23:00Z')).toBe(at('2026-12-17T23:00:00Z'));
	});

	it('Paris midnight in winter: free play flips on the instant, the daily from that day', () => {
		const from = parseShapesFrom('2026-12-18T00:00:00+01:00');
		expect(shapesNow(at('2026-12-17T22:59:59.999Z'), from)).toBe(false);
		expect(shapesNow(at('2026-12-17T23:00:00Z'), from)).toBe(true);
		expect(shapesOnDay('2026-12-17', from)).toBe(false);
		expect(shapesOnDay('2026-12-18', from)).toBe(true);
		expect(shapesOnDay('2027-01-02', from)).toBe(true);
	});

	it('a switch in the middle of a day applies to the daily from the next day', () => {
		const from = parseShapesFrom('2026-12-18T14:30:00+01:00');
		expect(shapesNow(at('2026-12-18T13:29:00Z'), from)).toBe(false);
		expect(shapesNow(at('2026-12-18T13:31:00Z'), from)).toBe(true);
		expect(shapesOnDay('2026-12-18', from)).toBe(false);
		expect(shapesOnDay('2026-12-19', from)).toBe(true);
	});

	it('the offset counts: the same wall clock in UTC is one hour later in Paris', () => {
		const from = parseShapesFrom('2026-12-18T00:00:00Z'); // 01:00 in Paris, so the 18th is mid-switch
		expect(shapesOnDay('2026-12-18', from)).toBe(false);
		expect(shapesOnDay('2026-12-19', from)).toBe(true);
	});

	it('summer time: Paris midnight at +02:00', () => {
		const from = parseShapesFrom('2027-07-01T00:00:00+02:00');
		expect(shapesOnDay('2027-06-30', from)).toBe(false);
		expect(shapesOnDay('2027-07-01', from)).toBe(true);
	});
});
