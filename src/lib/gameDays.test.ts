import { describe, expect, it } from 'vitest';
import { gameRows, projectGameRows } from './gameDays';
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
