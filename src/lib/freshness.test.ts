import { describe, it, expect } from 'vitest';
import { CACHE_MINUTES, ago, freshLine, isDue } from './freshness';
import { CACHE_MINUTES as UMAMI, PURCHASES_CACHE_MINUTES, REVENUE_CACHE_MINUTES } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { ORDERS_CACHE_MINUTES } from '../../supabase/functions/_shared/playSales.mjs';
import { APPSTORE_CACHE_MINUTES, RATES_CACHE_MINUTES } from '../../supabase/functions/_shared/appStoreSales.mjs';
import { REVIEWS_CACHE_MINUTES } from '../../supabase/functions/_shared/storeReviews.mjs';
import { CAMPAIGNS_CACHE_MINUTES } from '../../supabase/functions/_shared/campaigns.mjs';
import { PROJECT_CACHE_MINUTES } from '../../supabase/functions/_shared/projectStats.mjs';
import { RANKS_CACHE_MINUTES } from '../../supabase/functions/_shared/storeRanks.mjs';

describe('freshness', () => {
	it('keeps the same cache times as stats-admin', () => {
		expect(CACHE_MINUTES).toEqual({
			overview: UMAMI, purchases: PURCHASES_CACHE_MINUTES, campaigns: CAMPAIGNS_CACHE_MINUTES, project: PROJECT_CACHE_MINUTES,
			revenue: REVENUE_CACHE_MINUTES, orders: ORDERS_CACHE_MINUTES, appstore: APPSTORE_CACHE_MINUTES,
			reviews: REVIEWS_CACHE_MINUTES, rates: RATES_CACHE_MINUTES, ranks: RANKS_CACHE_MINUTES,
		});
	});

	it('says the reading time in Paris, its age and the next reading', () => {
		// 21:05 UTC is 22:05 in Paris in December.
		const now = new Date('2026-12-08T21:17:00Z');
		expect(freshLine('2026-12-08T21:05:00Z', 'orders', now)).toBe('Relevé à 22:05 (il y a 12 min) · prochain vers 23:05');
		expect(freshLine('2026-12-08T21:14:30Z', 'revenue', now, 'Pubs relevées')).toBe('Pubs relevées à 22:14 (il y a 2 min) · prochain vers 22:18');
	});

	it('drops the next reading once it is due, and dates a reading of another day', () => {
		const now = new Date('2026-12-08T08:00:00Z');
		expect(freshLine('2026-12-07T21:05:00Z', 'reviews', now)).toBe('Relevé le 7 déc. à 22:05 (il y a 10 h 55)');
	});

	it('gives the time only on a brief line, with the day when it is not today', () => {
		const now = new Date('2026-12-08T21:17:00Z');
		expect(freshLine('2026-12-08T21:05:00Z', 'orders', now, 'Relevé', true)).toBe('Relevé à 22:05');
		expect(freshLine('2026-12-07T21:05:00Z', 'reviews', now, 'Relevé', true)).toBe('Relevé le 7 déc. à 22:05');
		expect(freshLine(undefined, 'reviews', now, 'Relevé', true)).toBeNull();
	});

	it('counts the Paris day, not the UTC one', () => {
		// 23:30 UTC on the 7th is already 00:30 on the 8th in Paris.
		expect(freshLine('2026-12-07T23:30:00Z', 'rates', new Date('2026-12-08T00:00:00Z'))).toMatch(/^Relevé à 00:30 \(il y a 30 min\)/);
	});

	it('shows nothing without a valid time', () => {
		expect(freshLine(undefined, 'overview', new Date())).toBeNull();
		expect(freshLine('not a date', 'overview', new Date())).toBeNull();
	});

	it('words the age', () => {
		expect(ago(-5000)).toBe("à l'instant");
		expect(ago(59_000)).toBe("à l'instant");
		expect(ago(60 * 60_000)).toBe('il y a 1 h');
		expect(ago(72 * 3_600_000)).toBe('il y a 3 j');
	});

	it('says when a reading is due again', () => {
		const now = new Date('2026-12-10T16:00:00Z');
		expect(isDue('2026-12-10T14:01:00Z', 'ranks', now)).toBe(false);
		expect(isDue('2026-12-10T14:00:00Z', 'ranks', now)).toBe(true);
		expect(isDue('2026-12-09T08:55:00Z', 'ranks', now)).toBe(true);
		expect(isDue(undefined, 'ranks', now)).toBe(true);
	});
});
