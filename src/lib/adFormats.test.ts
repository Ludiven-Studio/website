import { describe, expect, it } from 'vitest';
import { formatLabel, formatRows, startsLine } from './adFormats';

const sp = (s: string | null) => s?.replace(/\s/g, ' ') ?? null;

describe('ad formats', () => {
	it('labels the three formats and keeps any other name', () => {
		expect(['rewarded', 'interstitial', 'banner', 'Native Ad'].map(formatLabel)).toEqual(['Récompensée', 'Interstitielle', 'Bandeau', 'Native Ad']);
	});

	it('marks the first row of each format', () => {
		const f = (format: string, network: string) => ({ format, network, name: network, impressions: 1, revenue: 0 });
		expect(formatRows([f('rewarded', 'a'), f('rewarded', 'b'), f('banner', 'a')]).map((r) => r.first)).toEqual([true, false, true]);
	});

	it('says what the app counted, banners as sessions, house ads apart', () => {
		expect(sp(startsLine({ formats: [{ key: 'rewarded', count: 1200 }, { key: 'banner', count: 1 }], sources: [{ key: 'house', count: 3 }] })))
			.toBe('1 200 récompensées · 1 session avec bandeau · dont 3 pubs maison');
		expect(startsLine({ formats: [], sources: [] })).toBeNull();
		expect(startsLine(null)).toBeNull();
	});
});
