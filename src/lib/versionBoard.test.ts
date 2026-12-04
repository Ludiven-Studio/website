import { describe, expect, it } from 'vitest';
import { compareVersions, liveVersion, readVersionJson, versionFile, versionGaps } from './versionBoard';

const PG = readVersionJson({ latest_android: '1.0.24', latest_ios: '1.0.24', min: '1.0.0', online_min_android: '1.0.24', online_min_ios: '1.0.24' })!;

describe('version.json beside the board', () => {
	it('finds the file by board key, or by name', () => {
		expect(versionFile('pg', 'x')).toBe('/jeux/petanque/version.json');
		expect(versionFile('petanque-scan', 'Pétanque Scan')).toBe('/petanque-scanner/version.json');
		expect(versionFile('cap', 'Cap Étoile')).toBeUndefined();
	});

	it('reads the file, an empty min included', () => {
		expect(readVersionJson({ latest_android: '1.0.24', latest_ios: '1.0.24', min: '' })).toMatchObject({ min: '', online_min_ios: '' });
		expect(readVersionJson({ min: '1.0.0' })).toBeNull();
		expect(readVersionJson('x')).toBeNull();
	});

	it('compares number by number', () => {
		expect(compareVersions('1.0.9', '1.0.24')).toBe(-1);
		expect(compareVersions('1.1', '1.1.0')).toBe(0);
	});

	it("reads the live version from board.py's cells", () => {
		expect(liveVersion('1.0.24 (124) : en ligne', 'play')).toBe('1.0.24');
		expect(liveVersion('aucune', 'play')).toBeNull();
		expect(liveVersion('1.0.24 en ligne | 1.0.25 : en examen', 'ios')).toBe('1.0.24');
		expect(liveVersion('aucune | 1.0.0 : en examen', 'ios')).toBeNull();
	});

	it('flags nothing when all agree', () => {
		expect(versionGaps(PG, '1.0.24 (124) : en ligne', '1.0.24 en ligne')).toEqual({ onStores: true, flagged: new Set(), lines: [] });
	});

	it('flags a version.json ahead of or behind a store, and minimums past the latest', () => {
		const g = versionGaps({ ...PG, latest_ios: '1.0.23', online_min_android: '1.0.25' }, '1.0.22 (122) : en ligne', '1.0.24 en ligne');
		expect([...g.flagged].sort()).toEqual(['latest_android', 'latest_ios', 'online_min_android', 'online_min_ios']);
		expect(g.lines).toEqual([
			"Android : version.json propose 1.0.24, Google Play n'a que 1.0.22",
			'Android : jeu en ligne dès 1.0.25, après la dernière version 1.0.24',
			"iPhone : version.json en retard (1.0.23), l'App Store a 1.0.24",
			'iPhone : jeu en ligne dès 1.0.24, après la dernière version 1.0.23',
		]);
		expect(versionGaps({ ...PG, min: '2.0.0' }, '1.0.24 (1) : en ligne', '').lines).toEqual(['minimum 2.0.0 après la dernière version']);
	});

	it('flags nothing for an app on no store yet', () => {
		expect(versionGaps(PG, 'aucune', 'aucune')).toEqual({ onStores: false, flagged: new Set(), lines: [] });
	});
});
