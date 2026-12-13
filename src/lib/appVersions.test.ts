import { describe, expect, it } from 'vitest';
import { readVersions, storeVersions } from '../../supabase/functions/_shared/statsAdmin.mjs';

type F = Record<string, string>;
const OS = [{ key: 'Android OS', count: 30 }, { key: 'iOS', count: 10 }, { key: 'Windows', count: 1 }];
const HOSTS = [{ key: 'com.ludiven.app', count: 40 }, { key: 'com.ludiven.app.dev', count: 2 }];

describe('launches per app version', () => {
	it('merges a version written several ways, drops betas, sorts newest first', () => {
		expect(storeVersions([
			{ key: '1.0.9', count: 1 }, { key: '1.0.24', count: 5 }, { key: '1.0.24 (124)', count: 2 }, { key: '1.0.25-beta2', count: 9 }, { key: 'x', count: 3 },
		])).toEqual([{ key: '1.0.24', count: 7 }, { key: '1.0.9', count: 1 }]);
	});

	it('reads the store hosts, then each platform with the OS filter', async () => {
		const calls: F[] = [];
		const values = async (_e: string, _p: string, f: F = {}) => {
			calls.push(f);
			if (!f.host) return [{ key: '1.0.24', count: 80 }, { key: '0.1.57', count: 20 }];
			if (f.os === 'Android OS') return [{ key: '1.0.24', count: 50 }, { key: '1.0.23', count: 10 }];
			if (f.os === 'iOS') return [{ key: '1.0.24', count: 20 }];
			return [{ key: '1.0.24', count: 70 }, { key: '1.0.23', count: 10 }];
		};
		const errors: string[] = [];
		const v = await readVersions(values, OS, HOSTS, 'com.ludiven.app', errors);
		expect(errors).toEqual([]);
		expect(v).toEqual({
			days: 28, allBuilds: false,
			total: [{ key: '1.0.24', count: 70 }, { key: '1.0.23', count: 10 }],
			platforms: [{ platform: 'android', versions: [{ key: '1.0.24', count: 50 }, { key: '1.0.23', count: 10 }] }, { platform: 'ios', versions: [{ key: '1.0.24', count: 20 }] }],
		});
		expect(calls.every((f) => !f.host || (f.host === 'com.ludiven.app' && f.hostname === 'com.ludiven.app'))).toBe(true);
	});

	it('sums an iOS bundle id that differs from the Android one', async () => {
		const values = async (_e: string, _p: string, f: F = {}) => (!f.host ? [{ key: '2.0.0', count: 9 }] : f.host === 'a.ios' ? [{ key: '2.0.0', count: 3 }] : [{ key: '2.0.0', count: 5 }]);
		const v = await readVersions(values, null, [{ key: 'a.android', count: 5 }, { key: 'a.ios', count: 3 }], 'a.android', []);
		expect(v?.total).toEqual([{ key: '2.0.0', count: 8 }]);
		expect((await readVersions(values, null, [{ key: 'a.android', count: 5 }], 'a.android', [], 3))?.days).toBe(3);
	});

	it('says so when Umami ignores the host filter, and when it ignores the OS filter', async () => {
		const errors: string[] = [];
		const same = async () => [{ key: '1.0.24', count: 10 }];
		const v = await readVersions(same, OS, HOSTS, 'com.ludiven.app', errors);
		expect([v?.allBuilds, v?.platforms]).toEqual([true, null]);
		expect(errors).toEqual(['app_version: Umami did not filter by host, test builds included']);
		const noOs = async (_e: string, _p: string, f: F = {}) => (!f.host ? [{ key: '1.0.24', count: 12 }] : [{ key: '1.0.24', count: 10 }]);
		const e2: string[] = [];
		expect((await readVersions(noOs, OS, HOSTS, 'com.ludiven.app', e2))?.platforms).toBeNull();
		expect(e2).toEqual(['app_version per platform: Umami did not filter by OS']);
	});

	it('gives nothing for an app that sends no app_open', async () => {
		expect(await readVersions(async () => [], OS, HOSTS, 'com.ludiven.app', [])).toBeNull();
	});
});

describe('version shares', async () => {
	const { shares, usageLine } = await import('./versionShares');
	it('keeps the newest four and puts the rest in « autres »', () => {
		const s = shares([5, 4, 3, 2, 1, 1].map((count, i) => ({ key: `1.0.${9 - i}`, count })));
		expect(s.map((x) => [x.key, x.count])).toEqual([['1.0.9', 5], ['1.0.8', 4], ['1.0.7', 3], ['1.0.6', 2], ['autres', 2]]);
		expect(Math.round(s[0].pct)).toBe(31);
	});
	it('writes the line of /admin/versions/', () => {
		const v = { days: 28, total: [{ key: '1.0.24', count: 82 }, { key: '1.0.23', count: 17 }, { key: '1.0.9', count: 1 }], platforms: null, allBuilds: false };
		expect(usageLine(v)?.replace(/\s/g, ' ')).toBe('1.0.24 : 82 % des lancements (28 j)');
		expect(usageLine({ ...v, total: [] })).toBeNull();
		expect(usageLine(null)).toBeNull();
	});
});

describe('the install reports probe line', async () => {
	const { probeLine } = await import('../components/admin/AdminVersions');
	it('says what the account may do', () => {
		const at = '2026-12-04T00:00:00Z';
		expect(probeLine({ list: 403, read: null, files: 0, versionFiles: [], checkedAt: at })).toMatch(/^refusés \(403\)/);
		expect(probeLine({ list: 200, read: 403, files: 3, versionFiles: ['a.csv'], checkedAt: at })).toBe('liste lisible, fichiers refusés (403)');
		expect(probeLine({ list: 200, read: 200, files: 3, versionFiles: ['b.csv', 'a.csv'], checkedAt: at })).toBe('lisibles : 2 rapports par version, le dernier b.csv');
	});
});
