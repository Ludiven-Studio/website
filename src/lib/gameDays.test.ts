import { describe, expect, it } from 'vitest';
import { umamiScanDays } from '../../supabase/functions/_shared/gameDays.mjs';
import { gameDaysTitle, gameRows, projectGameCard, projectGameRows } from './gameDays';
import type { AppStats, DbFigures, GameDays } from './statsAdmin';

const umami: GameDays = { source: 'umami', modes: [{ mode: 'duel', startsPerGame: 2 }], days: [{ day: '2026-12-05', games: 3 }, { day: '2026-12-06', games: null }] };
const db: GameDays = { source: 'db', app: 'petanque-meet', days: [{ day: '2026-12-06', games: 4 }] };
const apps = [{ id: 'u1', name: 'Pétanque Game', domain: 'petanque-game', gameDays: umami }, { id: 'u2', name: "Dragon's Gems", domain: 'dragon-gems', gameDays: null }] as unknown as AppStats[];
const figures = { generatedAt: '', apps: [], gameDays: [db], errors: [] } as DbFigures;

describe('projectGameRows', () => {
	const rows = gameRows(apps, figures);

	it('keeps the same counts as the overview card', () => {
		const [pg] = projectGameRows(rows, 'petanque-game');
		expect(pg).toBe(rows.find((r) => r.key === 'petanque-game'));
		expect(pg.total).toBe(3);
		expect(pg.unread).toBe(1);
	});

	it("takes a project's own table row", () => {
		expect(projectGameRows(rows, 'petanque-meet').map((r) => [r.key, r.total])).toEqual([['petanque-meet-db', 4]]);
	});

	it('gives nothing to an app with no games between players', () => {
		expect(projectGameRows(rows, 'dragon-gems')).toEqual([]);
	});
});

describe('Pétanque Scan, that scans and plays no game', () => {
	const NOW = new Date('2026-12-06T10:00:00Z');
	const scans: GameDays = { source: 'umami', unit: 'scan', days: [{ day: '2026-12-05', games: 12 }, { day: '2026-12-06', games: 5 }] };
	const scan = [...apps, { id: 'u3', name: 'Pétanque Scan', domain: 'com.raphbenpro.petanquear', gameDays: scans }] as unknown as AppStats[];

	it('adds the store hosts per day, a day without a scan being 0', async () => {
		const errors: string[] = [];
		const g = await umamiScanDays(async () => [new Map([['2026-12-05', 9], ['2026-12-06', 5]]), new Map([['2026-12-05', 3]])], NOW, errors);
		expect([g?.unit, g?.days.length, errors]).toEqual(['scan', 28, []]);
		expect(g?.days.slice(-3).map((d) => d.games)).toEqual([0, 12, 5]);
	});

	it('shows nothing without a scan, and names a failed reading', async () => {
		const errors: string[] = [];
		expect(await umamiScanDays(async () => [new Map()], NOW, errors)).toBeNull();
		expect(await umamiScanDays(async () => Promise.reject(new Error('timeout')), NOW, errors)).toBeNull();
		expect(errors).toEqual(['scan_completed par jour: timeout']);
	});

	it('has its own row, in scans, beside the games', () => {
		const rows = gameRows(scan, figures);
		expect(rows.map((r) => [r.key, r.total, r.unit])).toEqual([['petanque-game', 3, 'partie'], ['petanque-scan', 17, 'scan'], ['petanque-meet-db', 4, 'partie']]);
		expect(rows[1].note).toMatch(/^Pétanque Scan : un scan compte dès la première distance mesurée/);
		expect(gameDaysTitle(rows)).toBe('Parties et scans par jour');
		expect(gameDaysTitle(gameRows(apps, figures))).toBe('Parties par jour');
	});

	it("is called « Scans » on the project's page", () => {
		const card = projectGameCard(gameRows(scan, figures), 'petanque-scan', 'Pétanque Scan', 'red', null);
		expect(card.map((r) => [r.label, r.total])).toEqual([['Scans', 17]]);
		expect(gameDaysTitle(card)).toBe('Scans par jour');
	});
});

describe('projectGameCard', () => {
	const rows = gameRows(apps, figures);
	const solo = { events: [{ event: 'match_end', mode: 'free', label: 'match_end, mode free', total: 5 }, { event: 'shots_end', mode: null, label: 'shots_end', total: 2 }], days: [{ day: '2026-12-05', games: 0 }, { day: '2026-12-06', games: 7 }] };

	it('puts the solo games after the online ones, saying which events count', () => {
		const card = projectGameCard(rows, 'petanque-game', 'Pétanque Game', 'red', solo);
		expect(card.map((r) => [r.label, r.total])).toEqual([['Entre joueurs', 3], ['Solo', 7]]);
		expect(card[1].byDay.get('2026-12-06')).toBe(7);
		expect(card[1].note).toMatch(/match_end, mode free \(5\) ; shots_end \(2\)/);
	});

	it('gives a solo game its own card and an app without games none', () => {
		expect(projectGameCard(rows, 'dragon-gems', "Dragon's Gems", 'red', solo).map((r) => r.label)).toEqual(['Solo']);
		expect(projectGameCard(rows, 'petanque-meet', 'Pétanque Meet', 'red', null).map((r) => r.label)).toEqual(["Parties organisées dans l'appli"]);
		expect(projectGameCard(rows, 'petanque-scan', 'Pétanque Scan', 'red', null)).toEqual([]);
	});
});
