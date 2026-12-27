import { describe, expect, it } from 'vitest';
import { consentTable } from './adConsent';
import type { AppStats, Consent } from './statsAdmin';

const c = (o: Record<string, number>) => Object.entries(o).map(([key, count]) => ({ key, count }));
const table = (consent: Consent, name = 'Pétanque Meet', domain = 'com.ludivenstudio.petanquemeet') => consentTable([{
	id: 'w', name, domain, consent, events: null, hosts: null, ads: null, errors: [],
	periods: { d1: null, d7: null, d28: { visitors: 100, visits: 100, pageviews: 0 } },
	purchases: { items: null, results: null }, signIn: { providers: null, results: null },
} as AppStats]);
const at = (launches: Record<string, number>, opens = launches): Consent => ({ answers: [], opens: c(opens), platforms: null, since: '1.1.10', launches: c(launches) });

describe('the words of ad_consent.result', () => {
	it.each([['yes', 1, 0], ['google_yes', 1, 0], ['no', 0, 1], ['google_no', 0, 1]])('%s', (word, yes, no) => {
		expect(table({ answers: c({ [word]: 1 }), opens: [], platforms: null }).rows[0]).toMatchObject({ yes, no });
	});
});

describe('the words of app_open.ads, from the version that says them right', () => {
	const NONE = { allowed: 0, refused: 0, waiting: 0, unknown: 0 };
	it.each([
		['yes', { allowed: 1 }], ['google_yes', { allowed: 1 }],
		['no', { refused: 1 }], ['google_no', { refused: 1 }],
		['due', { waiting: 1 }], ['google_due', { waiting: 1 }],
		['unasked', { unknown: 1 }], ['offline', { unknown: 1 }], ['error', { unknown: 1 }],
	])('%s', (word, group) => {
		expect(table(at({ [word]: 1 })).launches).toEqual([expect.objectContaining({ since: '1.1.10', old: false, launches: 1, ...NONE, ...group })]);
	});

	it('keeps the old versions of a wrong app out of every share', () => {
		const t = table(at({ google_yes: 6, due: 3, offline: 1 }, { google_yes: 6, due: 3, offline: 1, unasked: 900, yes: 80 }));
		expect(t.rows[0].none).toEqual({ kind: 'measured', rate: 0.3, launches: 10, since: '1.1.10' });
		expect(t.launches).toHaveLength(1);
	});

	it("keeps Pétanque Game's old measure on a line of its own, without the new versions' launches", () => {
		const t = table({ answers: [], opens: c({ yes: 70, no: 20, unasked: 15, google_due: 5 }), platforms: null, since: '1.0.42', launches: c({ yes: 10, unasked: 5, google_due: 5 }) },
			'Pétanque Game', 'com.ludivenstudio.petanquegame');
		expect(t.launches).toEqual([
			expect.objectContaining({ since: '1.0.42', old: false, launches: 20, allowed: 0.5, refused: 0, waiting: 0.25, unknown: 0.25 }),
			expect.objectContaining({ since: '1.0.42', old: true, launches: 90, allowed: 60 / 90, refused: 20 / 90, waiting: 10 / 90, unknown: 0 }),
		]);
	});

	it('has no launch line before a new version is out', () => {
		expect(table({ answers: c({ yes: 1 }), opens: c({ unasked: 9 }), platforms: null }).launches).toEqual([]);
	});

	it('splits them per platform', () => {
		const t = table({ answers: [], opens: c({ yes: 3 }), since: '1.1.10', launches: c({ yes: 3 }), platforms: [
			{ platform: 'android', visitors: 2, answers: [], opens: c({ yes: 2 }), launches: c({ yes: 2 }) },
			{ platform: 'ios', visitors: 1, answers: [], opens: c({ yes: 1 }), launches: c({ yes: 1 }) },
		] });
		expect(t.launches.map((r) => [r.platform, r.launches])).toEqual([['android', 2], ['ios', 1]]);
	});
});
