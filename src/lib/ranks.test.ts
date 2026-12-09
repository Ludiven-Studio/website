import { describe, it, expect } from 'vitest';
import { appRanks, lastDays, ranksTile } from './ranks';
import type { Ranks } from '../../supabase/functions/_shared/storeRanks.d.mts';

const DATA: Ranks = {
	generatedAt: '2026-12-09T08:00:00Z',
	apps: [{ app: 'petanque-game', name: 'Pétanque Game' }, { app: 'nino-rush', name: 'Nino Rush' }],
	charts: [
		{ app: 'petanque-game', country: 'fr', list: 'free', genre: 7016, genreName: 'Jeux de sport', rank: 34, depth: 100 },
		{ app: 'petanque-game', country: 'be', list: 'free', genre: 7016, genreName: 'Jeux de sport', rank: 54, depth: 100 },
		{ app: 'petanque-game', country: 'fr', list: 'grossing', genre: 7016, genreName: 'Jeux de sport', rank: null, depth: 100 },
		{ app: 'petanque-game', country: 'us', list: 'free', genre: 7016, genreName: 'Jeux de sport', rank: null, depth: 100 },
		{ app: 'nino-rush', country: 'fr', list: 'free', genre: 7003, genreName: "Jeux d'arcade", rank: null, depth: 100 },
	],
	searches: [
		{ app: 'petanque-game', store: 'play', country: 'fr', word: 'boules', rank: 11, depth: 30 },
		{ app: 'petanque-game', store: 'appstore', country: 'fr', word: 'pétanque', rank: 4, depth: 137 },
		{ app: 'petanque-game', store: 'appstore', country: 'fr', word: 'boules', rank: null, depth: 177 },
	],
	errors: [],
	history: [
		{ day: '2026-12-02', app: 'petanque-game', store: 'appstore', list: 'free', country: 'fr', scope: '7016', rank: 40 },
		// Ranked once, a month ago: the line stays listed though it is out of the top 100 today.
		{ day: '2026-11-09', app: 'petanque-game', store: 'appstore', list: 'grossing', country: 'fr', scope: '7016', rank: 90 },
		{ day: '2026-12-02', app: 'petanque-game', store: 'appstore', list: 'search', country: 'fr', scope: 'pétanque', rank: 3 },
		// Older than the 90 days shown: ignored.
		{ day: '2026-08-01', app: 'petanque-game', store: 'appstore', list: 'free', country: 'us', scope: '7016', rank: 80 },
	],
};

describe('ranks page', () => {
	it('counts 90 Paris days ending on the reading day', () => {
		const d = lastDays(new Date('2026-12-09T23:30:00Z'), 90);
		expect(d).toHaveLength(90);
		expect(d[89]).toBe('2026-12-10');
		expect(d[0]).toBe('2026-09-12');
	});

	it('lists the chart lines ranked today or in the history, best first, and counts the others', () => {
		const pg = appRanks(DATA).apps[0];
		expect(pg.charts.map((l) => `${l.country} ${l.list} ${l.rank}`)).toEqual(['fr free 34', 'be free 54', 'fr grossing null']);
		expect(pg.unranked).toBe(1);
		expect(appRanks(DATA).apps[1]).toMatchObject({ charts: [], unranked: 1, searches: [] });
	});

	it('says the move over 7 days as places gained, and none without a rank a week ago', () => {
		const pg = appRanks(DATA).apps[0];
		expect(pg.charts[0].moved).toBe(6);
		expect(pg.charts[1].moved).toBeNull();
		const search = pg.searches.find((l) => l.label === 'pétanque')!;
		expect(search.moved).toBe(-1);
		expect(search.trend.filter((v) => v != null)).toEqual([3, 4]);
	});

	it('lists the searches found, App Store first, and gathers the words not found per store and country', () => {
		const pg = appRanks(DATA).apps[0];
		expect(pg.searches.map((l) => `${l.store} ${l.label} ${l.rank}`)).toEqual(['appstore pétanque 4', 'play boules 11']);
		expect(pg.unfound).toEqual([{ store: 'appstore', country: 'fr', depth: 177, words: ['boules'] }]);
	});

	it('gives the home tile the best rank and where it is', () => {
		expect(ranksTile(DATA)).toEqual({ figure: '#34', lines: ['Pétanque Game, Jeux de sport, top gratuit, France', "1 appli dans 2 top 100 de l'App Store"] });
		expect(ranksTile({ ...DATA, charts: [] }).figure).toBe('–');
	});
});
