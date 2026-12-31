import { describe, expect, it } from 'vitest';
import { ADS_RELOAD_MS, NO_TRACK, copyNote, dbSizeLine, deltaLabel, dueReload, houseAdLines, liveShort, liveTile, statsLines, statsShort, testLines, track, trendLine, waitLines } from './adminHome';
import { REVENUE_CACHE_MINUTES } from '../../supabase/functions/_shared/statsAdmin.mjs';
import type { Board, BoardApp, Overview } from './statsAdmin';

const nbsp = (s: string) => s.replace(/\s/g, ' ');
const app = (name: string, d7: [number, number], d28: [number, number], ads: { ad: string; show: number; tap: number }[] = []) =>
	({ name, periods: { d1: null, d7: { visitors: d7[0], visits: d7[1], pageviews: 0 }, d28: { visitors: d28[0], visits: d28[1], pageviews: 0 } }, ads });
const OVERVIEW = {
	generatedAt: '',
	apps: [
		app('Dragon\'s Gems', [251, 527], [530, 1378], [{ ad: 'petanque-game', show: 1830, tap: 37 }]),
		app('Pétanque Game', [640, 1344], [1204, 3130], [{ ad: 'dragon-gems', show: 4120, tap: 61 }, { ad: 'nino-rush', show: 3890, tap: 44 }]),
		app('Nino Rush', [170, 357], [388, 1009], [{ ad: 'dragon-gems', show: 990, tap: 9 }]),
	],
} as unknown as Overview;

describe('admin home lines', () => {
	it('says an old copy is being read again, or that the reading did not end (31-12-2026)', () => {
		const now = new Date('2026-12-31T08:50:00Z');
		const old = '2026-12-31T05:58:00Z';
		expect(copyNote({ generatedAt: old, reading: true }, now)).toBe('relecture en cours');
		expect(copyNote({ generatedAt: old, reading: false }, now)).toBe("la relecture n'a pas abouti");
		expect(copyNote({ generatedAt: '2026-12-31T08:15:00Z' }, now)).toBeNull();
		expect(copyNote({ generatedAt: '' }, now)).toBeNull();
		expect(copyNote(null, now)).toBeNull();
	});

	it('compares the visitors of the last 7 days with the 7 days before', () => {
		const prev = (o: Overview, visitors: number[]) =>
			({ ...o, apps: o.apps.map((a, i) => ({ ...a, periods: { ...a.periods, prev7: { visitors: visitors[i], visits: 0, pageviews: 0 } } })) }) as Overview;
		// 1061 visitors now against 1100 before: −4 %.
		expect(statsLines(prev(OVERVIEW, [200, 700, 200])).map(nbsp)).toEqual([
			'Pétanque Game en tête : 640 visiteurs',
			"Visiteurs : −4 % par rapport aux 7 jours d'avant (1 100)",
		]);
		// The tile's short lines; the trend in full goes under « Détails ».
		expect(statsShort(prev(OVERVIEW, [200, 700, 200])).map(nbsp)).toEqual(['visiteurs sur 7 jours · −4 %', 'Pétanque Game en tête : 640']);
		expect(nbsp(trendLine(prev(OVERVIEW, [200, 700, 200])) ?? '')).toBe("Visiteurs : −4 % par rapport aux 7 jours d'avant (1 100)");
	});

	it('falls back on the 28 days’ average for an answer cached without the week before', () => {
		// 2228 visits in 7 days against 5517 / 4 = 1379.25 a week: +62 %.
		expect(statsLines(OVERVIEW).map(nbsp)).toEqual([
			'Pétanque Game en tête : 640 visiteurs',
			'Visites : +62 % par rapport à la moyenne des 28 derniers jours',
		]);
		expect(statsShort(OVERVIEW).map(nbsp)).toEqual(['visiteurs sur 7 jours', 'Pétanque Game en tête : 640']);
		expect(statsShort({ generatedAt: '', apps: [] } as unknown as Overview)).toEqual(['visiteurs sur 7 jours']);
	});

	it('lists the first three waits with their app, then how many more', () => {
		const row = (name: string, waits: string[]) => ({ name, waits }) as BoardApp;
		const board: Board = { generatedAt: '', apps: [row('Pétanque Game', ['Soumettre la 1.0.19 à Apple']), row('Nino Rush', []), row('Dragon Gems', ['Data safety', 'Fiche App Store', 'Prix'])] };
		expect(waitLines(board)).toEqual(["Pétanque Game : Soumettre la 1.0.19 à Apple", "Dragon Gems : Data safety", "Dragon Gems : Fiche App Store", 'et 1 autre']);
		expect(waitLines({ generatedAt: '', apps: [] })).toEqual([]);
	});

	it('lists the two newest test builds', () => {
		const b = (name: string, version: string, at: string | null) => ({ name, version, date: at ? new Date(at) : null });
		expect(testLines([b('Dominoland', '0.4.0', '2026-11-20T10:00:00Z'), b('Pétanque Game', '1.0.19', '2026-11-25T18:00:00Z'), b('Drone Battle', '0.2', null), b('Dragon Gems', '1.1.9', '2026-11-24T09:00:00Z')]))
			.toEqual(['Pétanque Game 1.0.19, le 25 nov.', "Dragon Gems 1.1.9, le 24 nov."]);
	});

	it('sums the house ads over every app and names the one tapped most', () => {
		expect(houseAdLines(OVERVIEW).map(nbsp)).toEqual([
			'10 830 affichages, 1,4 % de clics sur les 28 derniers jours',
			"La plus cliquée : Dragon Gems (70 clics)",
		]);
		expect(houseAdLines({ generatedAt: '', apps: [] } as unknown as Overview)).toEqual([]);
	});
});

describe('admin home reloads', () => {
	const min = 60_000;
	it('reloads only in a visible tab, once the last reading is half an hour old', () => {
		expect(dueReload('visible', 0, Date.UTC(2026, 10, 26))).toBe(true); // never read yet
		expect(dueReload('visible', 10 * min, 39 * min)).toBe(false);
		expect(dueReload('visible', 10 * min, 40 * min)).toBe(true);
		expect(dueReload('hidden', 10 * min, 60 * min)).toBe(false);
		expect(dueReload('visible', 10 * min, 90 * min)).toBe(true); // back on the tab after a long while
	});

	it('reads the ads every 5 minutes, and the server never answers that question with the copy before', () => {
		expect(dueReload('visible', 10 * min, 14 * min, ADS_RELOAD_MS)).toBe(false);
		expect(dueReload('visible', 10 * min, 15 * min, ADS_RELOAD_MS)).toBe(true);
		// The minute's look a few milliseconds early does not wait for the next one.
		expect(dueReload('visible', 10 * min, 15 * min - 20, ADS_RELOAD_MS)).toBe(true);
		// The copy is dated when LevelPlay has answered, up to half a minute after the question.
		const age = ADS_RELOAD_MS - min / 2;
		expect(age).toBeGreaterThanOrEqual(REVENUE_CACHE_MINUTES * min);
	});

	it('badges a figure that moved, and clears it at the next reading that brings no change', () => {
		let t = track(NO_TRACK, 'visitors', 1061);
		expect(t.delta).toEqual({}); // the first reading has nothing to compare with
		t = track(t, 'visitors', 1076);
		t = track(t, 'waits', 4);
		expect(t.delta).toEqual({ visitors: 15 });
		t = track(t, 'waits', 3);
		expect(t.delta).toEqual({ visitors: 15, waits: -1 }); // a figure not read again keeps its badge
		t = track(t, 'visitors', 1076);
		expect(t.delta).toEqual({ waits: -1 });
		expect(track(track(NO_TRACK, 'revenue', 12.37), 'revenue', 12.79).delta).toEqual({ revenue: 0.42 });
	});

	it('writes the change with its sign', () => {
		expect(deltaLabel(15)).toBe('+15');
		expect(deltaLabel(-1)).toBe('−1');
		expect(nbsp(deltaLabel(0.42, '€'))).toBe('+0,42 €');
		expect(nbsp(deltaLabel(-1200))).toBe('−1 200');
	});
});

describe('admin home live card', () => {
	it('sums the apps, names each source, and folds the empty sites into one line', () => {
		const t = liveTile({ generatedAt: '', errors: [], apps: [
			{ name: 'Pétanque Game', live: 3, source: 'presence', minutes: 6, umami: 2 },
			{ name: 'Nino Rush', live: 1, source: 'umami', minutes: 5 },
			{ name: 'Pétanque Meet', live: null, source: 'umami', minutes: 5 },
			{ name: 'Ludiven Studio', live: 0, source: 'umami', minutes: 5 },
			{ name: 'Pétanque Scan', live: 0, source: 'umami', minutes: 5 },
		] });
		expect(t.total).toBe(4);
		expect(t.lines.map(nbsp)).toEqual([
			'Pétanque Game : 3 en jeu · 2 actifs',
			'Nino Rush : 1 visiteur (5 min)',
			'Pétanque Meet : non lu',
			'2 autres sites sans personne',
		]);
	});

	it('keeps the two busiest apps on the tile, the others in one figure, and says what was not read', () => {
		const l = { generatedAt: '', errors: [], apps: [
			{ name: 'Nino Rush', live: 1, source: 'umami' as const, minutes: 5 },
			{ name: 'Pétanque Game', live: 4, source: 'presence' as const, minutes: 6, umami: 9 },
			{ name: "Dragon's Gems", live: 2, source: 'umami' as const, minutes: 5 },
			{ name: 'Ludiven Studio', live: 3, source: 'umami' as const, minutes: 5 },
			{ name: 'Pétanque Meet', live: null, source: 'umami' as const, minutes: 5 },
			{ name: 'Pétanque Scan', live: 0, source: 'umami' as const, minutes: 5 },
		] };
		// Pétanque Game counts Umami's 9 actives, as in the total.
		expect(liveShort(l, ['Pétanque Game']).map(nbsp)).toEqual(['Pétanque Game : 9', 'Ludiven Studio : 3', '+3 ailleurs', '1 appli non lue']);
		expect(liveShort(l).map(nbsp)).toEqual(['Pétanque Game : 4', 'Ludiven Studio : 3', '+3 ailleurs', '1 appli non lue']);
		expect(liveShort({ generatedAt: '', errors: [], apps: [{ name: 'Nino Rush', live: 0, source: 'umami', minutes: 5 }] })).toEqual([]);
	});

	it('says when the beats come only from versions before Lobby', () => {
		const apps = [{ name: 'Pétanque Game', live: 4, source: 'presence' as const, minutes: 6, umami: 9 }, { name: 'Nino Rush', live: 1, source: 'umami' as const, minutes: 5 }];
		const t = liveTile({ generatedAt: '', errors: [], apps }, ['Pétanque Game']);
		expect(t.lines.map(nbsp)).toEqual(['Pétanque Game : 9 joueurs actifs (Umami, 5 min) · 4 téléphones avant 1.0.26 vus en jeu (6 min)', 'Nino Rush : 1 visiteur (5 min)']);
		expect(t.total).toBe(10);
		// More beats than Umami's actives: the beats count.
		expect(liveTile({ generatedAt: '', errors: [], apps: [{ ...apps[0], live: 12 }] }, ['Pétanque Game']).total).toBe(12);
		expect(liveTile({ generatedAt: '', errors: [], apps: [{ ...apps[0], live: 1, umami: 1 }] }, ['Pétanque Game']).lines.map(nbsp)).toEqual(['Pétanque Game : 1 joueur actif (Umami, 5 min) · 1 téléphone avant 1.0.26 vu en jeu (6 min)']);
		expect(liveTile({ generatedAt: '', errors: [], apps: [{ ...apps[0], umami: undefined }] }, ['Pétanque Game']).lines.map(nbsp)).toEqual(['Pétanque Game : 4 téléphones en jeu (6 min) · versions avant 1.0.26']);
	});

	it('keeps the beating app on its line at 0', () => {
		const t = liveTile({ generatedAt: '', errors: [], apps: [{ name: 'Pétanque Game', live: 0, source: 'presence', minutes: 6 }] });
		expect(t).toEqual({ total: 0, lines: ['Pétanque Game : 0 téléphone en jeu (6 min)'] });
	});
});

describe('admin home test builds, hostile dates', () => {
	it('drops a build whose date is not a date', () => {
		expect(testLines([
			{ name: 'Nino Rush', version: '1.0', date: new Date(NaN) },
			{ name: 'Nino Rush', version: '1.1', date: new Date('2026-12-03T12:00:00Z') },
		], 1)).toEqual(['Nino Rush 1.1, le 3 déc.']);
	});

	it("words the database's size", () => {
		const mb = 1024 * 1024;
		expect(dbSizeLine({ bytes: 212.4 * mb, limit: 500 * mb, warn: false }).replace(/\s/g, ' ')).toBe('Base de données : 212 Mo sur 500 Mo (plan gratuit)');
		expect(dbSizeLine({ bytes: 361 * mb, limit: 500 * mb, warn: true }).replace(/\s/g, ' ')).toBe('⚠ Base de données presque pleine : 361 Mo sur 500 Mo (plan gratuit)');
		expect(dbSizeLine(null)).toBe('Base de données : taille pas lue');
	});
});
