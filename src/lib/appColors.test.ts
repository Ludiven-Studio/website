import { describe, expect, it } from 'vitest';
import { appKey, shownAppName } from './appColors';

describe('app names on the admin pages', () => {
	it('writes Dragon Gems, never Dragon\'s Gems, whatever the source spells', () => {
		expect(shownAppName("Dragon's Gems")).toBe('Dragon Gems');
		expect(shownAppName('Dragon’s Gems Swipe')).toBe('Dragon Gems Swipe');
		expect(shownAppName("Dragon's Gems : Publier la fiche")).toBe('Dragon Gems : Publier la fiche');
	});

	it('leaves every other name as it is, and still finds the app', () => {
		for (const n of ['Pétanque Game', 'Pétanque Scanner', 'Nino Rush', 'Dragon Gems']) expect(shownAppName(n)).toBe(n);
		expect(appKey(shownAppName("Dragon's Gems"))).toBe('dragon-gems');
	});
});
