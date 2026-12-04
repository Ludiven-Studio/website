import { describe, expect, it } from 'vitest';
import { projectKey } from './adminProject';
import { sectionOf, siteSections } from './siteSections';
import { umamiSites } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { SITE_WEBSITE_ID } from '../../supabase/functions/_shared/campaigns.mjs';

describe('siteSections', () => {
	it('puts each page in its section, whatever its language', () => {
		expect(sectionOf('/jeux/sudoku/')).toBe('jeux');
		expect(sectionOf('/jeux/')).toBe('jeux');
		expect(sectionOf('/prestations/')).toBe('services');
		expect(sectionOf('/en/services/')).toBe('services');
		expect(sectionOf('/work/petanque-meet/')).toBe('travaux');
		expect(sectionOf('/en/work/axon/')).toBe('travaux');
		expect(sectionOf('/petanque-game/telecharger/')).toBe('applis');
		expect(sectionOf('/de/petanque-scanner/herunterladen/')).toBe('applis');
		expect(sectionOf('/')).toBe('autres');
		expect(sectionOf('/en/')).toBe('autres');
		expect(sectionOf('/mentions-legales/')).toBe('autres');
		// /petanque/ is the apps' hub, /petanque-xyz/ an app: neither is a game.
		expect(sectionOf('/petanque/')).toBe('applis');
		expect(sectionOf('/jeux/petanque/')).toBe('jeux');
	});

	it('adds the views per section, most viewed first, with the top pages', () => {
		const s = siteSections([
			{ key: '/jeux/sudoku/', count: 40 }, { key: '/jeux/2048/', count: 25 }, { key: '/en/services/', count: 3 },
			{ key: '/prestations/', count: 9 }, { key: '/', count: 30 }, { key: '/petanque-game/', count: 70 },
		], 1)!;
		expect(s.map((x) => [x.key, x.views])).toEqual([['applis', 70], ['jeux', 65], ['autres', 30], ['services', 12]]);
		expect(s[1].pages).toEqual([{ path: '/jeux/sudoku/', views: 40 }]);
		expect(siteSections(null)).toBeNull();
	});

	it("finds the website's own Umami site as the « site » project, not as an app", () => {
		expect(projectKey('Ludiven Studio', 'www.ludiven-studio.fr')).toBe('site');
		expect(projectKey('ludiven-studio.fr')).toBe('site');
		expect(projectKey('Pétanque Game', 'com.ludivenstudio.petanquegame')).toBe('petanque-game');
	});

	it('stats-admin adds the website when the Umami lists leave it out, and only then', async () => {
		const fetchWith = (listed: string[]) => (async (url: string) => {
			const u = String(url);
			const body = u.endsWith('/auth/login') ? { token: 't' }
				: u.includes(`/websites/${SITE_WEBSITE_ID}`) ? { id: SITE_WEBSITE_ID, name: 'Ludiven Studio', domain: 'www.ludiven-studio.fr' }
				: u.includes('/websites?') ? { data: listed.map((id) => ({ id, name: id })) }
				: [];
			return new Response(JSON.stringify(body), { status: 200 });
		}) as typeof fetch;
		const env = { UMAMI_URL: 'https://stats.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'p' };
		expect((await umamiSites(env, fetchWith(['pg']))).sites.map((s: { id: string }) => s.id)).toEqual(['pg', SITE_WEBSITE_ID]);
		expect((await umamiSites(env, fetchWith(['pg', SITE_WEBSITE_ID]))).sites.map((s: { id: string }) => s.id)).toEqual(['pg', SITE_WEBSITE_ID]);
	});
});
