import { describe, expect, it } from 'vitest';
import { byApp, inAppLines, sumChain, weekOf, weeks } from './inAppChain';
import { income } from './income';
import type { AppStoreSales, PlayOrders, Purchase, Purchases, Rates } from './statsAdmin';

const RATES: Rates = { generatedAt: '', date: '2026-12-05', perEur: { EUR: 1, USD: 1.25 } };
const buy = (at: string, app: string, item: string, store: string, kind: Purchase['kind'] = 'real'): Purchase =>
	({ at: `${at}T10:00:00Z`, app, item, store, later: false, kind, buyer: null });
const SEEN: Purchases = {
	generatedAt: '', from: '', counted: 4, buyers: 3, errors: [],
	purchases: [
		buy('2026-12-06', "Dragon's Gems", 'hearts', 'play'),
		buy('2026-12-05', "Dragon's Gems", 'coins1', 'appstore'),
		buy('2026-12-05', "Dragon's Gems", 'coins1', 'appstore'),
		buy('2026-12-04', 'Pétanque Game', 'no_ads', 'play'),
		buy('2026-12-04', 'Pétanque Game', 'no_ads', 'play', 'tester'),
		buy('2026-12-03', 'Pétanque Game', 'mystery', 'play'),
	],
};
const ORDERS: PlayOrders = {
	generatedAt: '', from: '', errors: [], totals: [],
	orders: [
		{ at: '2026-12-06T09:00:00Z', app: 'Pétanque Game', package: '', product: 'Sans publicité', status: 'charged', currency: 'USD', price: 2.5, charged: 3, country: 'US' },
		{ at: '2026-12-05T09:00:00Z', app: 'Pétanque Game', package: '', product: 'Sans publicité', status: 'refund', currency: 'EUR', price: 2.49, charged: 2.99, country: 'FR' },
	],
};
const APPLE: AppStoreSales = {
	generatedAt: '', from: '', to: '', errors: [],
	sales: [{ date: '2026-12-05', app: "Dragon's Gems", units: 2, proceeds: 2.83, currency: 'EUR', gross: 3.98, grossCurrency: 'EUR' }],
};

describe('in-app sales, from paid to net', () => {
	it('without the stores\' reports: real purchases at the catalogue price, 20 % VAT, then each store\'s commission', () => {
		const r = inAppLines({ orders: null, apple: null, seen: SEEN, rates: RATES, cuts: { play: 0.15, appstore: 0.3 } });
		expect(r.from).toEqual({ play: 'apps', appstore: 'apps' });
		expect(r.unpriced).toBe(1);
		expect(r.lines.map((l) => l.product)).toEqual(['Cœurs illimités', '2 000 pièces', '2 000 pièces', 'Sans publicité']);
		// 6.99 TTC: VAT 1.16, 5.83 before tax, Google 15 % 0.88, 4.95 net.
		expect(r.lines[0]).toMatchObject({ ttc: 6.99, vat: 1.16, ht: 5.83, commission: 0.88, net: 4.95, vatFrom: 'estimate', from: 'apps' });
		// 1.99 TTC on the App Store at 30 %: 1.66 before tax, 1.16 net.
		expect(r.lines[1]).toMatchObject({ ttc: 1.99, ht: 1.66, net: 1.16, store: 'appstore' });
		for (const l of r.lines) expect(Math.round((l.ttc - l.vat - l.commission) * 100) / 100).toBe(l.net);
	});

	it('with the reports: Google\'s VAT from the buyer\'s country and Apple\'s proceeds as net', () => {
		const r = inAppLines({ orders: ORDERS, apple: APPLE, seen: SEEN, rates: RATES });
		expect(r.from).toEqual({ play: 'report', appstore: 'report' });
		expect(r.lines).toHaveLength(2);
		const play = r.lines.find((l) => l.store === 'play')!;
		// 3 $ = 2.40 € paid, 2.5 $ = 2 € before tax, 15 %: 1.70 € net.
		expect(play).toMatchObject({ ttc: 2.4, vat: 0.4, ht: 2, commission: 0.3, net: 1.7, vatFrom: 'country', country: 'US' });
		const apple = r.lines.find((l) => l.store === 'appstore')!;
		expect(apple).toMatchObject({ units: 2, ttc: 3.98, ht: 3.32, net: 2.83, commission: 0.49, commissionFrom: 'report' });
	});

	it('leaves out a currency with no rate, and says so', () => {
		const r = inAppLines({ orders: ORDERS, apple: null, seen: null, rates: null });
		expect(r.lines).toHaveLength(0);
		expect(r.unconverted).toEqual(['USD']);
	});

	it('groups per app then product, and income counts the same net', () => {
		const cuts = { play: 0.3, appstore: 0.15 };
		const r = inAppLines({ orders: null, apple: null, seen: SEEN, rates: RATES, cuts });
		const days = new Set(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
		const apps = byApp(r.lines, days);
		expect(apps.map((a) => [a.name, a.units])).toEqual([["Dragon's Gems", 3], ['Pétanque Game', 1]]);
		expect(apps[0].products.map((p) => [p.product, p.units])).toEqual([['Cœurs illimités', 1], ['2 000 pièces', 2]]);
		const all = sumChain(apps);
		const inc = income({ revenue: null, orders: null, apple: null, seen: SEEN, rates: RATES, now: new Date('2026-12-07T12:00:00Z'), cuts });
		expect(Math.round((inc.last30.play.net + inc.last30.appstore.net) * 100) / 100).toBe(all.net);
		expect(Math.round((inc.last30.play.gross + inc.last30.appstore.gross) * 100) / 100).toBe(all.ttc);
	});

	it('weeks start on Monday', () => {
		expect(weekOf('2026-12-07')).toBe('2026-12-07');
		expect(weekOf('2026-12-06')).toBe('2026-11-30');
		expect(weeks(['2026-12-06', '2026-12-01', '2026-12-07'])).toEqual(['2026-11-30', '2026-12-07']);
	});
});
