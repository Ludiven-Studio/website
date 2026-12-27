import { describe, expect, it } from 'vitest';
import { awaitsReport, byApp, inAppLines, sumChain, weekOf, weeks } from './inAppChain';
import { income, periodLine } from './income';
import { where } from '../components/admin/AdminRecentBuys';
import { productName, type AppStoreSales, type PlayOrders, type Purchase, type Purchases, type Rates } from './statsAdmin';

const RATES: Rates = { generatedAt: '', date: '2026-12-05', perEur: { EUR: 1, USD: 1.25 } };
const buy = (at: string, app: string, item: string, store: string, kind: Purchase['kind'] = 'real'): Purchase =>
	({ at: `${at}T10:00:00Z`, app, item, store, later: false, kind, buyer: null });
const SEEN: Purchases = {
	generatedAt: '', from: '', counted: 4, buyers: 3, errors: [],
	purchases: [
		buy('2026-12-06', 'Dragon Gems', 'hearts', 'play'),
		buy('2026-12-05', 'Dragon Gems', 'coins1', 'appstore'),
		buy('2026-12-05', 'Dragon Gems', 'coins1', 'appstore'),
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
	sales: [{ date: '2026-12-05', app: 'Dragon Gems', units: 2, proceeds: 2.83, currency: 'EUR', gross: 3.98, grossCurrency: 'EUR' }],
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
		expect(r.lines).toHaveLength(3);
		const play = r.lines.find((l) => l.store === 'play' && !l.refund)!;
		// 3 $ = 2.40 € paid, 2.5 $ = 2 € before tax, 15 %: 1.70 € net.
		expect(play).toMatchObject({ ttc: 2.4, vat: 0.4, ht: 2, commission: 0.3, net: 1.7, vatFrom: 'country', country: 'US' });
		const apple = r.lines.find((l) => l.store === 'appstore')!;
		expect(apple).toMatchObject({ units: 2, ttc: 3.98, ht: 3.32, net: 2.83, commission: 0.49, commissionFrom: 'report' });
	});

	it('takes a refund off on its own day: with its sale the net is zero, of an older sale it is under zero', () => {
		const one = (at: string, status: string, sign = 1) => ({ at: `${at}T09:00:00Z`, app: 'Pétanque Game', package: '', product: 'Sans publicité', status, currency: 'EUR', price: sign * 2.49, charged: sign * 2.99, country: 'FR' });
		const of = (...orders: PlayOrders['orders']) => sumChain(inAppLines({ orders: { ...ORDERS, orders }, apple: null, seen: null, rates: RATES }).lines);
		expect(of(one('2026-12-02', 'charged'), one('2026-12-05', 'refund'))).toEqual({ units: 0, ttc: 0, vat: 0, ht: 0, commission: 0, net: 0 });
		// The sale was in November: December only sees the money going back, Google's 15 % with it.
		expect(of(one('2026-12-05', 'refund'))).toEqual({ units: -1, ttc: -2.99, vat: -0.5, ht: -2.49, commission: -0.37, net: -2.12 });
		// Whatever the report's sign, and its words for a part of the price.
		expect(of(one('2026-12-05', 'refund', -1)).net).toBe(-2.12);
		expect(of(one('2026-12-05', 'partial refund')).net).toBe(-2.12);
	});

	it('leaves out a currency with no rate, and says so', () => {
		const r = inAppLines({ orders: ORDERS, apple: null, seen: null, rates: null });
		expect(r.lines.map((l) => l.refund)).toEqual([true]);
		expect(r.unconverted).toEqual(['USD']);
	});

	it('groups per app then product, and income counts the same net', () => {
		const cuts = { play: 0.3, appstore: 0.15 };
		const r = inAppLines({ orders: null, apple: null, seen: SEEN, rates: RATES, cuts });
		const days = new Set(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
		const apps = byApp(r.lines, days);
		expect(apps.map((a) => [a.name, a.units])).toEqual([['Dragon Gems', 3], ['Pétanque Game', 1]]);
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

describe('a product’s name (27-12-2026: « com.ludivenstudio.petanquegame.coins4000 » ran off the phone)', () => {
	it('is the same from Google’s report as from the apps', () => {
		const pg = 'com.ludivenstudio.petanquegame.', dg = 'com.ludivenstudio.dragonsgems.', nino = 'com.ludivenstudio.ninorush.';
		expect(['coins500', 'coins1500', 'coins4000', 'noads'].map((id) => productName(pg + id))).toEqual(['1 000 pièces', '3 000 pièces', '8 000 pièces', 'Sans publicité']);
		expect(['coins_s', 'coins_m', 'coins_l', 'no_ads'].map(productName)).toEqual(['1 000 pièces', '3 000 pièces', '8 000 pièces', 'Sans publicité']);
		expect(['hearts', 'coins1', 'coins2', 'coins3'].map((id) => productName(dg + id))).toEqual(['Cœurs illimités', '2 000 pièces', '6 000 pièces', '15 000 pièces']);
		expect([nino + 'full', nino + 'wardrobe', 'premium_lifetime'].map(productName)).toEqual(["L'aventure complète", 'Le grand dressing', 'Premium (Pétanque Scan)']);
	});

	it('is the id without its prefix for a product not named yet, never an object’s own word', () => {
		expect(productName('com.ludivenstudio.petanquegame.coins9000')).toBe('coins9000');
		expect(['toString', 'constructor', ''].map(productName)).toEqual(['toString', 'constructor', '']);
	});

	it('names Google’s orders in the lines of /admin/revenus/', () => {
		const order = { at: '2026-12-27T08:11:00Z', app: 'Pétanque Game', package: 'com.ludivenstudio.petanquegame', product: 'com.ludivenstudio.petanquegame.coins4000', status: 'charged', currency: 'EUR', price: 4.11, charged: 4.44, country: 'CH' };
		const r = inAppLines({ orders: { generatedAt: '', from: '', errors: [], totals: [], orders: [order] }, apple: null, seen: null, rates: RATES });
		expect(r.lines.map((l) => l.product)).toEqual(['8 000 pièces']);
	});
});

describe('a purchase an app saw that the store’s report does not hold yet (18-12-2026)', () => {
	// Raphaël's 18 December: Google's report ends with an order of the 17th; the app saw « Sans publicité » at 15:06
	// Paris on the 18th. Apple's report is not read: its purchases come from the apps, without a country.
	const NOW = new Date('2026-12-18T15:30:00Z');
	const at = (iso: string, app: string, item: string, store: string): Purchase => ({ at: iso, app, item, store, later: false, kind: 'real', buyer: null });
	const order = (iso: string, app = 'Pétanque Game'): PlayOrders['orders'][number] =>
		({ at: iso, app, package: '', product: 'no_ads', status: 'charged', currency: 'EUR', price: 2.49, charged: 2.99, country: 'FR' });
	const report = (...orders: PlayOrders['orders']): PlayOrders => ({ generatedAt: '', from: '', errors: [], totals: [], orders });
	const seen = (...purchases: Purchase[]): Purchases => ({ generatedAt: '', from: '', counted: purchases.length, buyers: 1, errors: [], purchases });

	it('counts it at once, marked, and its line names where it comes from', () => {
		const today = at('2026-12-18T14:06:00Z', 'Pétanque Game', 'no_ads', 'play');
		const apple = at('2026-12-18T11:16:00Z', 'Pétanque Game', 'coins_m', 'appstore');
		const r = inAppLines({ orders: report(order('2026-12-17T20:00:00Z')), apple: null, seen: seen(today, apple), rates: RATES, now: NOW });
		expect(r.from).toEqual({ play: 'report', appstore: 'apps' });
		expect(r.lines.map((l) => [l.store, l.from, !!l.pending])).toEqual([['play', 'apps', true], ['appstore', 'apps', false], ['play', 'report', false]]);
		expect(r.lines.map(where)).toEqual(['en attente du relevé', "vu par l'appli", 'France']);
		// The totals count it too, and say so.
		const inc = income({ revenue: null, orders: report(order('2026-12-17T20:00:00Z')), apple: null, seen: seen(today), rates: RATES, now: NOW });
		expect(inc.month.play.gross).toBe(5.98);
		expect(inc.pending.month).toEqual({ play: 1, appstore: 0 });
		expect(periodLine(inc, 'month').paid.find((l) => l.startsWith('Google Play'))?.replace(/\s/g, ' '))
			.toBe("Google Play : 5,98 € payés, 4,24 € net (relevé Google ; dont 1 achat vu par l'appli, en attente du relevé)");
	});

	it('never counts twice a purchase the report may already hold', () => {
		const p = at('2026-12-18T14:06:00Z', 'Pétanque Game', 'no_ads', 'play');
		// Google's order a few seconds before the app's event: the report holds it.
		expect(awaitsReport(p, 'play', report(order('2026-12-18T14:05:50Z')), null, NOW)).toBe(false);
		// Any later order: the report covers that time.
		expect(awaitsReport(p, 'play', report(order('2026-12-18T15:00:00Z', 'Dragon Gems')), null, NOW)).toBe(false);
		// Another app's order just before does not hold it.
		expect(awaitsReport(p, 'play', report(order('2026-12-18T14:05:50Z', 'Dragon Gems')), null, NOW)).toBe(true);
		// Past 3 days, the report is the truth: a purchase it never got is left out.
		expect(awaitsReport({ ...p, at: '2026-12-14T14:06:00Z' }, 'play', report(), null, NOW)).toBe(false);
		// Apple: only a later Pacific day than its newest sale. 01:00 UTC on the 18th is still the 17th in California.
		const sale = (date: string): AppStoreSales => ({ ...APPLE, sales: [{ ...APPLE.sales[0], date }] });
		const a = at('2026-12-18T01:00:00Z', 'Dragon Gems', 'coins1', 'appstore');
		expect(awaitsReport(a, 'appstore', null, sale('2026-12-17'), NOW)).toBe(false);
		expect(awaitsReport(a, 'appstore', null, sale('2026-12-16'), NOW)).toBe(true);
	});

	it('keeps testers and simulated purchases out, as before', () => {
		const t = { ...at('2026-12-18T14:06:00Z', 'Pétanque Game', 'no_ads', 'play'), kind: 'tester' as const };
		expect(inAppLines({ orders: report(), apple: null, seen: seen(t), rates: RATES, now: NOW }).lines).toHaveLength(0);
	});
});
