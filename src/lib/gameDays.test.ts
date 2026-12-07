import { describe, expect, it } from 'vitest';
import { gameRows, projectGameCard, projectGameRows } from './gameDays';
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
