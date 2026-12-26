import { describe, expect, it } from 'vitest';
import { compareMonth } from './revenueCompare';
import { inAppLines } from './inAppChain';
import type { AppStoreSales, PlayOrders, Rates, Revenue } from './statsAdmin';

const RATES: Rates = { generatedAt: '', date: '2026-12-24', perEur: { EUR: 1, USD: 1.25 } };
const NOW = new Date('2026-12-26T10:00:00Z');
const net = (network: string, month: number) => ({ network, name: network, month, last30: month });
const REVENUE = {
	generatedAt: '', currency: 'USD', monthStart: '2026-12-01', from: '2026-11-27', to: '2026-12-26', apps: [],
	total: {
		month: 65, last30: 65, networks: [net('unityAds', 21), net('ironSource', 8), net('ironSourceExchange', 4), net('AdMob', 32)],
		days: [{ date: '2026-12-25', revenue: 60, networks: { unityAds: 20, ironSource: 8, ironSourceExchange: 4, AdMob: 28 } }, { date: '2026-12-26', revenue: 5, networks: { unityAds: 1, AdMob: 4 } }],
	},
} as unknown as Revenue;
const order = (at: string, status = 'charged') => ({ at: `${at}T09:00:00Z`, app: 'Pétanque Game', package: '', product: 'x', status, currency: 'EUR', price: 10, charged: 12, country: 'FR' });
const ORDERS: PlayOrders = { generatedAt: '', from: '', errors: [], totals: [], orders: [order('2026-12-26'), order('2026-12-10'), order('2026-12-12'), order('2026-12-15', 'refund'), order('2026-11-29')] };
const APPLE: AppStoreSales = { generatedAt: '', from: '', to: '', errors: [], sales: [{ date: '2026-12-05', app: 'Dragon Gems', units: 1, proceeds: 7, currency: 'EUR', gross: 9.99, grossCurrency: 'EUR' }] };
const sold = (over = {}) => inAppLines({ orders: ORDERS, apple: APPLE, seen: null, rates: RATES, now: NOW, ...over });

describe('the page held against each dashboard', () => {
	it('gives each network its line without today, ironSource\'s two together, and their sum', () => {
		const c = compareMonth({ revenue: REVENUE, sold: sold(), rates: RATES, now: NOW });
		expect([c.from, c.to]).toEqual(['2026-12-01', '2026-12-25']);
		const ads = c.rows.filter((r) => r.status === 'estimation' && r.key !== 'play-net');
		expect(ads.map((r) => [r.label, r.usd, r.eur])).toEqual([['AdMob', 28, 22.4], ['Unity Ads', 20, 16], ['ironSource Ads', 12, 9.6], ['Toutes les pubs', 60, 48]]);
		expect(ads.slice(0, 3).reduce((n, r) => n + r.usd!, 0)).toBe(ads[3].usd);
	});

	it('counts the stores\' month up to yesterday, the refund taken off, and says where each figure comes from', () => {
		const rows = compareMonth({ revenue: REVENUE, sold: sold(), rates: RATES, now: NOW }).rows.slice(4);
		// Two sales and a refund in December before the 26th.
		expect(rows.map((r) => [r.key, r.eur, r.usd, r.status])).toEqual([['play-paid', 12, 15, 'relevé du store'], ['play-net', 8.5, 10.63, 'estimation'], ['apple-net', 7, 8.75, 'relevé du store']]);
		const seen = compareMonth({ revenue: null, sold: { lines: [], from: { play: 'apps', appstore: null } }, rates: null, now: NOW }).rows;
		expect(seen.map((r) => [r.key, r.status, r.usd])).toEqual([['play-paid', 'vu par les applis', null], ['play-net', 'vu par les applis', null]]);
	});

	it('on the 1st, compares the month that ended the day before, the stores only', () => {
		const first = { ...REVENUE, monthStart: '2027-01-01', to: '2027-01-01' } as Revenue;
		const c = compareMonth({ revenue: first, sold: sold(), rates: RATES, now: new Date('2027-01-01T10:00:00Z') });
		expect([c.from, c.to]).toEqual(['2026-12-01', '2026-12-31']);
		expect(c.rows.map((r) => r.key)).toEqual(['play-paid', 'play-net', 'apple-net']);
	});
});
