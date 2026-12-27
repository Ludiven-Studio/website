import { describe, expect, it } from 'vitest';
import { ADS_WORDS_FROM, readConsent } from '../../supabase/functions/_shared/statsAdmin.mjs';

type Row = { version: string; os: string; ads: string; count: number; host?: string };
const OS = [{ key: 'Android OS', count: 40 }, { key: 'iOS', count: 20 }];
const HOSTS = [{ key: 'app.petanquemeet', count: 50 }, { key: 'beta.app.petanquemeet', count: 9 }, { key: 'dev.app.petanquemeet', count: 3 }];
const MEET = 'Pétanque Meet com.ludivenstudio.petanquemeet';

/** Umami's values endpoint over a list of launches, with its OS, host and property filters. */
function umami(rows: Row[], opts: { propIgnored?: boolean; fail?: RegExp } = {}) {
	const calls: string[] = [];
	const values = async (event: string, property: string, f: Record<string, string> = {}) => {
		calls.push(`${event}.${property} ${JSON.stringify(f)}`);
		if (opts.fail?.test(calls[calls.length - 1])) return null;
		if (event === 'ad_consent') return [{ key: 'google_yes', count: 7 }, { key: 'yes', count: 3 }].filter((_, i) => !f.os || (f.os === 'iOS') === (i === 1));
		const version = opts.propIgnored ? undefined : f.epf0?.replace('1.eq.app_version.', '');
		const sums = new Map<string, number>();
		for (const r of rows) {
			if ((f.os && r.os !== f.os) || (f.hostname && (r.host ?? 'app.petanquemeet') !== f.hostname) || (version && r.version !== version)) continue;
			const key = property === 'ads' ? r.ads : r.version;
			sums.set(key, (sums.get(key) ?? 0) + r.count);
		}
		return [...sums].map(([key, count]) => ({ key, count }));
	};
	return { values, calls };
}

const LAUNCHES: Row[] = [
	{ version: '1.1.9', os: 'Android OS', ads: 'unasked', count: 500 }, { version: '1.1.9', os: 'iOS', ads: 'yes', count: 60 },
	{ version: '1.1.10', os: 'Android OS', ads: 'google_yes', count: 40 }, { version: '1.1.10', os: 'Android OS', ads: 'unasked', count: 2 },
	{ version: '1.1.10', os: 'iOS', ads: 'due', count: 10 }, { version: '1.1.11', os: 'iOS', ads: 'offline', count: 3 },
	{ version: '1.1.10', os: 'Android OS', ads: 'google_no', count: 99, host: 'beta.app.petanquemeet' },
];

describe('the ads words of app_open, from the version that says them right', () => {
	it('reads the launches of the new store versions alone, whole and per platform', async () => {
		const errors: string[] = [];
		const c = (await readConsent(umami(LAUNCHES).values, OS, errors, HOSTS, MEET))!;
		expect(errors).toEqual([]);
		expect(c.since).toBe('1.1.10');
		expect(c.launches).toEqual([{ key: 'google_yes', count: 40 }, { key: 'due', count: 10 }, { key: 'offline', count: 3 }, { key: 'unasked', count: 2 }]);
		expect(c.platforms?.map((p) => [p.platform, p.launches])).toEqual([
			['android', [{ key: 'google_yes', count: 40 }, { key: 'unasked', count: 2 }]],
			['ios', [{ key: 'due', count: 10 }, { key: 'offline', count: 3 }]],
		]);
		// The whole keeps every version, as before.
		expect(c.opens?.find((o) => o.key === 'unasked')?.count).toBe(502);
	});

	it('asks nothing more, and says nothing, before the first new version is launched', async () => {
		const { values, calls } = umami(LAUNCHES.filter((r) => r.version === '1.1.9'));
		const c = (await readConsent(values, OS, [], HOSTS, MEET))!;
		expect(c).not.toHaveProperty('launches');
		expect(calls.some((x) => x.includes('epf0'))).toBe(false);
	});

	it('gives no new measure when Umami ignores the version filter, and says so', async () => {
		const errors: string[] = [];
		const c = (await readConsent(umami(LAUNCHES, { propIgnored: true }).values, OS, errors, HOSTS, MEET))!;
		expect(c).not.toHaveProperty('launches');
		expect(errors).toHaveLength(1);
	});

	it('knows each app by its name or its id, and leaves the others alone', async () => {
		const since = async (app: string) => (await readConsent(umami([{ version: '9.9.9', os: 'iOS', ads: 'yes', count: 1, host: 'x' }]).values, OS, [], [{ key: 'x', count: 1 }], app))?.since;
		expect(await since('PetanqueAR app.petanquear')).toBe('1.2.26');
		expect(await since('Pétanque Scan com.raphbenpro.petanquear')).toBe('1.2.26');
		expect(await since('Pétanque Game com.ludivenstudio.petanquegame')).toBe('1.0.42');
		expect(await since('Nino Rush com.ludivenstudio.ninorush')).toBeUndefined();
		expect(ADS_WORDS_FROM.every((a) => /^\d+\.\d+\.\d+$/.test(a.since))).toBe(true);
	});
});
