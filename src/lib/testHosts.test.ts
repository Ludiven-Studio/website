import { describe, expect, it } from 'vitest';
import { buildOf, readHosts, readVersions } from '../../supabase/functions/_shared/statsAdmin.mjs';

const HOSTS = [{ key: 'app.petanquemeet', count: 50 }, { key: 'beta.app.petanquemeet', count: 9 }, { key: 'dev.app.petanquemeet', count: 3 }];
const LAUNCHES: Record<string, number> = { 'app.petanquemeet': 52, 'beta.app.petanquemeet': 99, 'dev.app.petanquemeet': 7 };
const values = async (_event: string, _property: string, f: Record<string, string> = {}) =>
	[{ key: '1.1.10', count: f.hostname ? LAUNCHES[f.hostname] ?? 0 : 158 }];

describe('the test builds of Scan and Meet, named dev.app.… and beta.app.…', () => {
	it('are no store builds', async () => {
		expect(buildOf('beta.app.petanquear')).toBe('beta');
		expect(buildOf('dev.app.petanquemeet')).toBe('dev');
		expect(buildOf('app.petanquemeet')).toBe('store');
		expect(readHosts(HOSTS).map((h) => [h.host, h.test])).toEqual([['app.petanquemeet', false], ['beta.app.petanquemeet', true], ['dev.app.petanquemeet', true]]);
		const v = await readVersions(values, null, HOSTS, 'com.ludivenstudio.petanquemeet', []);
		expect(v?.total.find((x) => x.key === '1.1.10')?.count).toBe(52);
	});
});
