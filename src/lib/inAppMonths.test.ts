import { describe, expect, it } from 'vitest';
import { inAppLines, storeCuts } from './inAppChain';
import { inAppMonths, monthKeys } from './inAppMonths';
import type { AppStoreSales, PlayOrders, Rates } from './statsAdmin';

const NOW = new Date('2026-12-09T10:00:00Z');
const RATES: Pick<Rates, 'perEur'> = { perEur: { EUR: 1, USD: 1.25 } };
const PG = 'com.ludivenstudio.petanquegame';

const ORDERS = {
	generatedAt: NOW.toISOString(), from: '', orders: [], totals: [], errors: [],
	monthsFrom: '2026-07',
	months: [
		// October: closed, Google's earnings replace the estimate; December: estimated, at the rate read.
		{ month: '2026-10', app: 'Pétanque Game', package: PG, currency: 'EUR', orders: 2, price: 8.32, charged: 9.98 },
		{ month: '2026-10', app: 'Pétanque Game', package: PG, currency: 'USD', orders: 1, price: 2.5, charged: 2.5 },
		{ month: '2026-12', app: 'Pétanque Game', package: PG, currency: 'EUR', orders: 1, price: 4.16, charged: 4.99 },
		// Before the six months: left out.
		{ month: '2026-05', app: 'Pétanque Game', package: PG, currency: 'EUR', orders: 1, price: 4.16, charged: 4.99 },
	],
	earnings: [{ month: '2026-10', package: PG, app: 'Pétanque Game', currency: 'EUR', charges: 3, charge: 11.98, tax: -1.66, fee: -1.55, net: 8.77 }],
	earningsStatus: 'ok', cut: { rate: 0.3, samples: 3 },
} as PlayOrders;

const APPLE = {
	generatedAt: NOW.toISOString(), from: '2026-11-09', to: '2026-12-08', errors: [],
	sales: [{ date: '2026-12-03', app: 'Pétanque Scan', product: 'Premium', country: 'BE', units: 1, proceeds: 7.02, currency: 'EUR', gross: 9.99, grossCurrency: 'EUR' }],
	monthsFrom: '2026-07', cut: { rate: 0.15, samples: 4 },
	months: [
		{ month: '2026-12', app: 'Pétanque Scan', units: 1, proceeds: 7.02, currency: 'EUR', gross: 9.99, grossCurrency: 'EUR' },
		{ month: '2026-10', app: 'Pétanque Game', units: 1, proceeds: 2, currency: 'USD', gross: 2.99, grossCurrency: 'USD' },
		{ month: '2026-10', app: 'Pétanque Game', units: 1, proceeds: 1, currency: 'JPY', gross: 1, grossCurrency: 'JPY' },
	],
} as AppStoreSales;

describe('the in-app sales per month and game', () => {
	it('lists the six months up to the current one', () => {
		expect(monthKeys(NOW)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
		expect(monthKeys(new Date('2027-02-01T00:00:00Z'), 3)).toEqual(['2026-12', '2027-01', '2027-02']);
	});

	it("takes Google's earnings for a closed month, the estimate otherwise, and Apple's proceeds", () => {
		const { cuts, read } = storeCuts(ORDERS, APPLE);
		expect([cuts, read.play?.samples]).toEqual([{ play: 0.3, appstore: 0.15 }, 3]);
		const m = inAppMonths({ orders: ORDERS, apple: APPLE, rates: RATES, cuts, now: NOW });
		const pg = m.rows.find((r) => r.key === 'petanque-game')!;
		// October: paid 9.98 € + 2.50 $ (2 €) on Play + 2.99 $ (2.39 €) on the App Store; net Google's 8.77 € + Apple's 2 $ (1.60 €).
		expect(pg.months['2026-10']).toEqual({ ttc: 14.37, net: 10.37, exact: true });
		// December: 4.16 € before tax less the 30 % read.
		expect(pg.months['2026-12']).toEqual({ ttc: 4.99, net: 2.91, exact: false });
		expect(pg.months['2026-05']).toBeUndefined();
		expect(m.rows.find((r) => r.key === 'petanque-scan')!.months['2026-12']).toEqual({ ttc: 9.99, net: 7.02, exact: true });
		expect(m.totals['2026-12']).toEqual({ ttc: 14.98, net: 9.93, exact: false });
		expect(m.unconverted).toEqual(['JPY']);
	});

	it('says 15 % until a report is read, and keeps the App Store product and storefront VAT on each line', () => {
		expect(storeCuts(null, null).cuts).toEqual({ play: 0.15, appstore: 0.15 });
		const [line] = inAppLines({ orders: null, apple: APPLE, seen: null, rates: RATES }).lines;
		// Belgium's 21 % VAT: 9.99 paid is 8.26 before tax, Apple's 7.02 leaves 1.24 of commission.
		expect(line).toMatchObject({ product: 'Premium', country: 'BE', vatFrom: 'country', ttc: 9.99, vat: 1.73, ht: 8.26, commission: 1.24, net: 7.02 });
	});
});
