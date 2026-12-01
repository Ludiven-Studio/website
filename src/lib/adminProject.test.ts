import { describe, expect, it } from 'vitest';
import { PROJECTS, projectData, projectFrom, projectHref, projectKey, projectLine, topProjects } from './adminProject';
import type { Board, DbFigures, Live, Overview, PlayOrders, Purchases, Reviews } from './statsAdmin';

describe('projectKey', () => {
	it('finds the five apps by name, domain, board key or bundle id', () => {
		expect(projectKey("Dragon's Gems")).toBe('dragon-gems');
		expect(projectKey('dg', 'Dragon Gems Swipe')).toBe('dragon-gems');
		expect(projectKey('com.ludivenstudio.petanquegame')).toBe('petanque-game');
		expect(projectKey('Pétanque Meet')).toBe('petanque-meet');
	});
	it('finds the projects only the board knows', () => {
		expect(projectKey('domino', 'Dominoland')).toBe('dominoland');
		expect(projectKey('cap')).toBe('cap-etoile');
		expect(projectKey('Cap Étoile')).toBe('cap-etoile');
		expect(projectKey('drone', 'Drone Battle')).toBe('drone-battle');
		expect(projectKey('capture', 'Autre')).toBeNull();
	});
	it('reads ?app= and builds the link back', () => {
		expect(projectFrom('?app=nino-rush')?.name).toBe('Nino Rush');
		expect(projectFrom('?app=nope')).toBeNull();
		expect(projectFrom(projectHref('cap-etoile').split('/admin/projet/')[1])?.key).toBe('cap-etoile');
		expect(new Set(PROJECTS.map((p) => p.key)).size).toBe(PROJECTS.length);
	});
});

describe('projectData', () => {
	const board = { generatedAt: '2026-12-01T10:00:00Z', apps: [
		{ app: 'pg', name: 'Pétanque Game', waits: ['Choisir le prix'] },
		{ app: 'drone', name: 'Drone Battle', waits: [] },
	] } as unknown as Board;
	const live = { generatedAt: '', errors: [], apps: [{ name: 'Pétanque Game', live: 3, source: 'presence', minutes: 6 }] } as Live;
	const overview = { generatedAt: '', apps: [
		{ name: 'Pétanque Game', domain: 'petanquegame.app', periods: { d7: { visitors: 120 } } },
		{ name: 'Nino Rush', domain: 'ninorush.app', periods: {} },
	] } as unknown as Overview;
	const purchases = { purchases: [{ app: 'Pétanque Game', kind: 'real' }, { app: 'Nino Rush', kind: 'real' }] } as unknown as Purchases;
	const orders = { orders: [{ app: 'Nino Rush', package: 'com.ludivenstudio.ninorush' }] } as unknown as PlayOrders;
	const reviews = { play: 'ok', apps: [{ app: 'petanquegame', name: 'Pétanque Game', stores: [] }], reviews: [{ app: 'petanquegame' }, { app: 'ninorush' }] } as unknown as Reviews;
	const db = { generatedAt: '', errors: [], apps: [{ app: 'petanque-game', figures: [] }] } as DbFigures;
	const all = { board, live, overview, purchases, orders, reviews, db };

	it("keeps only this project's part of each source", () => {
		const d = projectData('petanque-game', all);
		expect(d.board?.app).toBe('pg');
		expect(d.live?.live).toBe(3);
		expect(d.stats?.name).toBe('Pétanque Game');
		expect(d.purchases).toHaveLength(1);
		expect(d.orders).toHaveLength(0);
		expect(d.reviews).toHaveLength(1);
		expect(d.db?.app).toBe('petanque-game');
		expect(projectLine(d)).toBe("3 en ce moment · 120 visiteurs en 7 j · 1 t'attend");
	});
	it('gives empty parts for a source not loaded or a project it lacks', () => {
		const d = projectData('drone-battle', all);
		expect(d.board?.name).toBe('Drone Battle');
		expect(d.stats).toBeUndefined();
		expect(projectData('nino-rush', {}).purchases).toEqual([]);
		expect(projectLine(projectData('nino-rush', {}))).toBe('');
	});
});

describe('topProjects', () => {
	const ov = { generatedAt: '', apps: [
		{ name: 'Pétanque Game', domain: 'pg', periods: { d7: { visitors: 640 } } },
		{ name: 'Nino Rush', domain: 'nino', periods: { d7: { visitors: 170 } } },
		{ name: 'Pétanque Scan', domain: 'scan', periods: { d7: { visitors: 0 } } },
		{ name: 'Pétanque Meet', domain: 'meet', periods: {} },
	] } as unknown as Overview;
	const money = [
		{ key: 'nino-rush', name: 'Nino Rush', total: 80 },
		{ key: 'petanque-game', name: 'Pétanque Game', total: 44 },
		{ key: 'dragon-gems', name: "Dragon's Gems", total: 3 },
	] as unknown as Parameters<typeof topProjects>[1];

	it('sorts by visitors or by revenue and leaves out projects with neither', () => {
		expect(topProjects(ov, money, 'visitors').map((r) => r.key)).toEqual(['petanque-game', 'nino-rush', 'dragon-gems']);
		expect(topProjects(ov, money, 'revenue').map((r) => r.key)).toEqual(['nino-rush', 'petanque-game', 'dragon-gems']);
		expect(topProjects(ov, money, 'revenue', 1)[0]).toEqual({ key: 'nino-rush', name: 'Nino Rush', visitors: 170, revenue: 80 });
		expect(topProjects(null, null, 'visitors')).toEqual([]);
	});
});
