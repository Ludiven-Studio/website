import { describe, expect, it } from 'vitest';
import { lessonFor } from './coach';
import { COUPS } from './rules';

describe('the beginner’s guide', () => {
	it('tells each rule once over a whole game, when it first matters', () => {
		const seen = new Set<string>(), told: string[] = [];
		for (const d of COUPS) for (const kind of d === 1 ? (['boule'] as const) : (['quille', 'boule'] as const)) {
			const l = lessonFor(d, kind, [2], seen);
			if (l) { seen.add(l.id); told.push(`${d} ${l.id}`); }
		}
		expect(told).toEqual(['1 rabat', '5 bonne', '5 boule', '10 dispense10', '15 dispense15']);
	});
	it('says what the ball must do, from what the skittle did', () => {
		expect(lessonFor(5, 'boule', [2, 4], new Set())!.text).toContain('Le coup compte');
		expect(lessonFor(5, 'boule', [4], new Set())!.text).toContain('le coup vaut 0');
	});
});
