import { describe, expect, it } from 'vitest';
import { levelsFor, testUrl, type TestPrefs } from './variants';

const prefs = (p: Partial<TestPrefs>): TestPrefs => ({ regle: 'classique', grand: false, billes: false, bac: true, niveau: -1, ...p });

describe('test panel variants', () => {
	it('keeps the same picture across rules, whatever each series’ order', () => {
		const filt = levelsFor('filtre', true, false);
		const grav = levelsFor('gravite', true, false);
		expect(filt[0].title).not.toBe(grav[0].title);
		const title = grav[0].title;
		const n = filt.findIndex((l) => l.title === title);
		expect(testUrl(prefs({ regle: 'filtre', grand: true, niveau: 0, titre: title }))).toBe(`?test&regle=filtre&grand&niveau=${n + 1}`);
	});

	it('falls back to the index, and to the list past the series’ end', () => {
		expect(testUrl(prefs({ regle: 'gravite', niveau: 5 }))).toBe('?test&regle=gravite&niveau=6');
		expect(testUrl(prefs({ regle: 'gravite', niveau: 30 }))).toBe('?test&regle=gravite');
	});

	it('sends marbles only with Filtre, and the tray switch', () => {
		expect(testUrl(prefs({ regle: 'gravite', billes: true, bac: false }))).toBe('?test&regle=gravite&sansbac');
		expect(testUrl(prefs({ regle: 'filtre', billes: true }))).toBe('?test&regle=filtre&billes');
		expect(levelsFor('filtre', false, true).every((l) => typeof l.marb === 'string')).toBe(true);
	});
});
