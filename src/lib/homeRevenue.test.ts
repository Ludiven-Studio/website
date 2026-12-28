import { describe, expect, it } from 'vitest';
import { brief, homeIncome, latestAds, revenueTile, weekLine, weekShort, type HomeMoney } from './homeRevenue';
import { approx, income, periodLine, since, withToday } from './income';
import { NET_SHARE } from './inAppWeek';
import type { PlayOrders, Purchase, Purchases, Rates, Revenue } from './statsAdmin';

// Raphaël's November, 24 Nov 2026: 2,06 $ of ads (1,88 € on /admin/revenus/ at the ECB's 1,0957 $ for 1 €) and
// three real Google Play purchases the apps saw, with no store report answering.
const NOW = new Date('2026-11-24T10:30:00Z');
const RATES: Rates = { generatedAt: '', date: '2026-11-21', perEur: { EUR: 1, USD: 1.0957 } };
const days = () => {
	const out = [];
	for (let t = Date.parse('2026-10-26T00:00:00Z'); t <= Date.parse('2026-11-24T00:00:00Z'); t += 86_400_000) {
		const date = new Date(t).toISOString().slice(0, 10);
		out.push({ date, revenue: date === '2026-11-20' ? 1.5 : date === '2026-11-22' ? 0.56 : 0 });
	}
	return out;
};
const MONEY = {
	generatedAt: '', currency: 'USD', monthStart: '2026-11-01', from: '2026-10-26', to: '2026-11-24',
	total: { month: 2.06, last30: 2.06, days: [] },
	apps: [{ name: 'Pétanque Game', keys: [], platforms: [], month: 2.06, last30: 2.06, impressions30: 0, days: days() }],
} as unknown as Revenue;
const buy = (at: string, item: string, kind: Purchase['kind'] = 'real', store = 'play'): Purchase =>
	({ at, app: 'Pétanque Game', item, store, later: false, kind, buyer: null });
const SEEN: Purchases = {
	generatedAt: '', from: '', counted: 3, buyers: 3, errors: [],
	purchases: [
		buy('2026-11-23T12:03:00Z', 'coins_l'), buy('2026-11-22T21:33:00Z', 'premium'), buy('2026-11-19T12:37:00Z', 'coins_m'),
		buy('2026-11-21T10:00:00Z', 'coins_l', 'tester'), buy('2026-11-20T18:00:00Z', 'hearts', 'dev'),
	],
};
const NOVEMBER: HomeMoney = { money: MONEY, orders: null, apple: null, seen: SEEN, rates: RATES, now: NOW };
const nbsp = (s: string | undefined) => s?.replace(/\s/g, ' ');

describe('one count for the admin home and /admin/revenus/', () => {
	it('keeps the latest reading of the ads, whichever answer comes last', () => {
		const at = (generatedAt: string) => ({ ...MONEY, generatedAt }) as Revenue;
		const old = at('2026-11-24T10:00:00Z'), fresh = at('2026-11-24T10:05:00Z');
		expect(latestAds(fresh, old)).toBe(fresh);
		expect(latestAds(old, fresh)).toBe(fresh);
		expect(latestAds(null, old)).toBe(old);
		expect(latestAds(old, null)).toBe(old);
		expect(latestAds(null, null)).toBeNull();
	});

	it('gives the same November on both: ads 1,88 € net (2,06 $), purchases 12,37 € net (17,47 € paid)', () => {
		const home = revenueTile(homeIncome(NOVEMBER));
		// The page calls the same function on the same answers.
		const page = periodLine(income({ revenue: MONEY, orders: null, apple: null, seen: SEEN, rates: RATES, now: NOW }), 'month');
		expect(page.total).toBe(14.25);
		expect(nbsp(home.figure)).toBe('14,25 €');
		expect(nbsp(page.sum)).toBe('Pubs 1,88 € + Achats 12,37 € = 14,25 € net');
		expect(page.paid.map(nbsp)).toEqual(["Pubs : 2,06 $US annoncés par les régies jusqu'à hier", "Achats : 17,47 € payés",
			"Google Play : 17,47 € payés, 12,37 € net (vus par l'appli, pas le relevé Google)", "App Store : 0,00 € (vus par l'appli, non confirmés par Apple)"]);
		expect(nbsp(page.net)).toBe('net = payé − TVA (20 %) − commission du store (15 %) ; les pubs sont nettes telles quelles (ni TVA ni commission)');
		// The tile keeps the parts on one short line; the sum, what was paid and how net is counted go under « Détails ».
		expect(home.lines.map(nbsp)).toEqual(['net depuis le 1er novembre', 'Pubs 1,88 € · Achats 12,37 €']);
		expect(home.more.map(nbsp)).toEqual([nbsp(page.sum), ...page.paid.map(nbsp), nbsp(page.net)]);
		expect(nbsp(weekLine(homeIncome(NOVEMBER), ''))).toBe('Achats intégrés des 7 derniers jours : 12,37 € net (17,47 € payés)');
		expect(nbsp(weekShort(homeIncome(NOVEMBER), ''))).toBe('Achats sur 7 jours : 12,37 € net');
	});

	it('keeps LevelPlay’s current day out of the periods and names it partial', () => {
		const today = { ...MONEY, total: { month: 2.56, last30: 2.56, days: [{ date: '2026-11-24', revenue: 0.5 }] },
			apps: [{ ...MONEY.apps[0], month: 2.56, last30: 2.56, days: days().map((d) => (d.date === '2026-11-24' ? { ...d, revenue: 0.5 } : d)) }] } as Revenue;
		const r = income({ revenue: today, orders: null, apple: null, seen: null, rates: RATES, now: NOW });
		expect(r.adsPaid).toMatchObject({ month: 2.06, last30: 2.06, today: 0.5 });
		expect(r.byDay.ads.get('2026-11-24')).toBeGreaterThan(0);
		expect(r.apps[0].ads).toBe(r.month.ads.net);
		expect(nbsp(periodLine(r, 'month').paid[0])).toBe("Pubs : 2,06 $US annoncés par les régies jusqu'à hier · aujourd'hui, chiffres partiels LevelPlay : 0,50 $US");
	});

	it('makes the month an estimate with today’s partial ads, in euros, split under it (17-12-2026)', () => {
		// 16,05 $US so far today, as on 17 December: 14,65 € at 1,0957 $ for 1 €.
		const rev = { ...MONEY, total: { month: 18.11, last30: 18.11, days: [{ date: '2026-11-24', revenue: 16.05 }] },
			apps: [{ ...MONEY.apps[0], month: 18.11, last30: 18.11, days: days().map((d) => (d.date === '2026-11-24' ? { ...d, revenue: 16.05 } : d)) }] } as Revenue;
		const r = income({ revenue: rev, orders: null, apple: null, seen: SEEN, rates: RATES, now: NOW });
		expect(r.adsToday).toBe(14.65);
		const m = periodLine(r, 'month');
		expect(m.total).toBe(14.25);
		expect(m.estimate?.total).toBe(28.9);
		expect(nbsp(m.estimate?.split)).toBe("14,25 € net, pubs jusqu'à hier + 14,65 € de pubs aujourd'hui (partiel)");
		// The 30 and 7 days stay whole days: no estimate there.
		expect(periodLine(r, 'last30').estimate).toBeUndefined();
		expect(periodLine(r, 'last7').estimate).toBeUndefined();
		const home = revenueTile(r);
		expect(nbsp(home.figure)).toBe('≈ 28,90 €');
		// The badge follows the figure shown.
		expect(home.total).toBe(28.9);
		expect(home.lines.map(nbsp)).toEqual(['net depuis le 1er novembre', 'Pubs 1,88 € · Achats 12,37 €', "Aujourd'hui +14,65 € (partiel)"]);
		expect(home.more.map(nbsp)).toEqual([nbsp(m.sum), ...m.paid.map(nbsp), nbsp(m.net)]);
	});

	it('gives no estimate when today has nothing yet, or the dollar no rate', () => {
		const zero = { ...MONEY, total: { month: 2.06, last30: 2.06, days: [{ date: '2026-11-24', revenue: 0 }] } } as Revenue;
		expect(periodLine(income({ revenue: zero, orders: null, apple: null, seen: SEEN, rates: RATES, now: NOW }), 'month').estimate).toBeUndefined();
		const today = { ...MONEY, total: { month: 2.56, last30: 2.56, days: [{ date: '2026-11-24', revenue: 0.5 }] } } as Revenue;
		const unrated = income({ revenue: today, orders: null, apple: null, seen: SEEN, rates: null, now: NOW });
		expect(unrated.adsToday).toBe(0);
		expect(revenueTile(unrated).lines[0]).toBe('net depuis le 1er novembre');
	});

	it('writes a month-to-date ads figure as an estimate only when today has one', () => {
		expect(nbsp(withToday(123.4, 0, 'USD').value)).toBe('123,40 $US');
		expect(withToday(123.4, 0, 'USD').split).toBeUndefined();
		const e = withToday(123.4, 4.1, 'USD');
		expect(nbsp(e.value)).toBe('≈ 128 $US');
		expect(nbsp(withToday(1.85, 0.03, 'EUR').value)).toBe('≈ 1,88 €');
		expect(nbsp(e.split)).toBe("123,40 $US jusqu'à hier + 4,10 $US aujourd'hui (partiel)");
		expect(nbsp(approx(296.6))).toBe('≈ 297 €');
		expect(nbsp(approx(99.996))).toBe('≈ 100,00 €');
	});

	it('counts the ads over 7 and 30 whole days before LevelPlay’s today, the 30th from the kept days (17-12-2026)', () => {
		// One dollar every day, 0,50 so far today; the kept day before the report's first is a dollar too.
		const every = days().map((d) => ({ ...d, revenue: d.date === '2026-11-24' ? 0.5 : 1 }));
		const rev = { ...MONEY, total: { month: 23.5, last30: 29.5, days: every }, apps: [{ ...MONEY.apps[0], month: 23.5, last30: 29.5, days: every }],
			older: [{ date: '2026-10-25', name: MONEY.apps[0].name, revenue: 1 }], historyFrom: '2026-11-01' } as Revenue;
		// The kept days start on 1 November: 25 October is not there, so the ads count 29 whole days.
		expect(income({ revenue: rev, orders: null, apple: null, seen: null, rates: RATES, now: NOW }).adsPaid).toMatchObject({ last30: 29, last7: 7, today: 0.5 });
		const r = income({ revenue: { ...rev, historyFrom: '2026-10-01' }, orders: null, apple: null, seen: null, rates: RATES, now: NOW });
		expect(r.adsPaid).toMatchObject({ month: 23, last30: 30, last7: 7 });
		expect(r.apps[0].ads).toBeCloseTo(30 / 1.0957, 1);
	});

	it('counts net from the apps as paid less 20 % VAT then the store’s 15 %', () => {
		// The 7 days Raphaël saw on 26 Nov: 14,98 € paid, 10,61 € net.
		expect(Math.round(14.98 * NET_SHARE * 100) / 100).toBe(10.61);
		expect(Math.round(17.47 * NET_SHARE * 100) / 100).toBe(12.37);
	});

	it('writes the month it counts from', () => {
		expect(since('2026-11-01')).toBe('depuis le 1er novembre');
		expect(since('2027-02-01')).toBe('depuis le 1er février');
	});

	it('takes a store’s own report once it answers, and says so', () => {
		const orders: PlayOrders = {
			generatedAt: '', from: '', errors: [], totals: [],
			orders: [{ at: '2026-11-23T12:03:00Z', app: 'Pétanque Game', package: '', product: 'coins_l', status: 'charged', currency: 'EUR', price: 4.16, charged: 4.99, country: 'FR' }],
		};
		const r = homeIncome({ ...NOVEMBER, orders });
		expect(r.inAppFrom).toEqual({ play: 'report', appstore: 'apps' });
		// Play from its report only (4,16 € less 15 %), the App Store from the apps (none seen).
		expect(r.month.play).toEqual({ net: 3.54, gross: 4.99 });
		// Each store on its line, with what vouches for it (17-12-2026).
		expect(periodLine(r, 'month').paid.slice(1).map(nbsp)).toEqual(['Achats : 4,99 € payés', 'Google Play : 4,99 € payés, 3,54 € net (relevé Google)', "App Store : 0,00 € (vus par l'appli, non confirmés par Apple)"]);
		const both = periodLine(homeIncome({ ...NOVEMBER, orders, apple: { generatedAt: '', from: '', errors: [], sales: [] } as never }), 'month');
		expect(both.paid.slice(2).map(nbsp)).toEqual(['Google Play : 4,99 € payés, 3,54 € net (relevé Google)', 'App Store : 0,00 € (relevé Apple)']);
		expect(nbsp(periodLine(homeIncome({ ...NOVEMBER, seen: null, orders }), 'month').paid.at(-1) ?? '')).toBe('App Store : non relevé');
		// A sale and its refund in Apple's report: nothing paid, but the net they leave still shows.
		const back = homeIncome({ ...NOVEMBER, orders, apple: { generatedAt: '', from: '', errors: [], sales: [
			{ date: '2026-11-20', app: 'Pétanque Game', product: 'coins', country: 'FR', units: 1, gross: 4.99, grossCurrency: 'EUR', proceeds: 3.54, currency: 'EUR' },
			{ date: '2026-11-21', app: 'Pétanque Game', product: 'coins', country: 'FR', units: -1, gross: -4.99, grossCurrency: 'EUR', proceeds: -3.53, currency: 'EUR' },
		] } as never });
		expect(nbsp(periodLine(back, 'month').paid.at(-1) ?? '')).toBe('App Store : 0,00 € payés, 0,01 € net (relevé Apple)');
		expect(nbsp(both.net)).toContain("net = payé − TVA du pays de l'acheteur − commission du store");
	});

	it('names what did not come', () => {
		const none = homeIncome({ ...NOVEMBER, seen: null });
		expect(nbsp(periodLine(none, 'month').sum)).toBe('Pubs 1,88 € = 1,88 € net · achats non relevés');
		expect(nbsp(revenueTile(none).lines[1])).toBe('Pubs 1,88 € · achats non relevés');
		expect(revenueTile(none).more).toContain('net = ce que les régies annoncent (ni TVA ni commission)');
		expect(weekLine(none, 'statistiques non branchées')).toBe('Achats intégrés : statistiques non branchées');
		expect(weekShort(none, 'statistiques non branchées')).toBe('Achats : statistiques non branchées');
		expect(revenueTile(homeIncome({ money: null, orders: null, apple: null, seen: null, rates: null, now: NOW }))).toEqual({ lines: [], more: [] });
	});

	it('drops the cents of a short amount from 100 up, as on the figure', () => {
		expect(nbsp(brief(175.32))).toBe('175 €');
		expect(nbsp(brief(99.5))).toBe('99,50 €');
		expect(nbsp(brief(1.85))).toBe('1,85 €');
	});
});
