import { expect, it } from 'vitest';
import { revenueSummary } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { income } from './income';
import type { AppStoreSales, PlayOrders, Rates } from './statsAdmin';

/* The revenue figures against a plain sum of their source rows, on random reports from a seed: every app, platform and
   network, refunds, three currencies, and the days where a period starts or ends. */
const DAY = 86_400_000;
const dice = (seed: number) => () => {
	seed = (seed + 0x6d2b79f5) >>> 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
	return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const APPS = ['Pétanque Game', 'Dragon Gems', 'Pétanque Meet'];
const RATES: Rates = { generatedAt: '', date: '2026-12-01', perEur: { EUR: 1, USD: 1.25, CHF: 0.8 } };
const VAT: Record<string, number> = { FR: 0.2, CH: 0.081 };

// The first and last days of a month, a 31st, the night of a year's end, and the hour Paris is already tomorrow.
const NOWS = ['2026-12-01T00:30:00Z', '2026-12-31T22:59:00Z', '2026-12-31T23:30:00Z', '2027-01-01T00:00:00Z', '2027-03-01T12:00:00Z', '2027-03-28T01:30:00Z'];

it.each(NOWS)('ads: the month, the 30 days, each day and each network are the rows added up (%s)', (at) => {
	const now = new Date(at), today = iso(now.getTime()), from30 = iso(now.getTime() - 29 * DAY), monthStart = `${today.slice(0, 8)}01`;
	const roll = dice(Date.parse(at) / 1000);
	const rows = Array.from({ length: 600 }, () => ({
		date: iso(now.getTime() + Math.floor(roll() * 66 - 64) * DAY), // two months back, and a day that is not here yet
		appName: `${APPS[Math.floor(roll() * 3)]}${roll() < 0.5 ? ' (Android)' : ' (iOS)'}`, platform: roll() < 0.5 ? 'Android' : 'iOS',
		networkName: ['unityAds', 'AdMob', 'ironSource', ''][Math.floor(roll() * 4)], revenue: Math.round(roll() * 500) / 100, impressions: 10,
	}));
	const got = revenueSummary(rows, now);
	const within = (from: string, name?: string) => sum(rows.filter((r) => r.date >= from && r.date <= today && (!name || r.appName.startsWith(name))).map((r) => r.revenue));
	expect(got.total.month).toBeCloseTo(within(monthStart), 2);
	expect(got.total.last30).toBeCloseTo(within(from30), 2);
	expect(got.total.days.map((d) => d.date)).toEqual(Array.from({ length: 30 }, (_, i) => iso(now.getTime() - (29 - i) * DAY)));
	for (const d of got.total.days) expect(d.revenue).toBeCloseTo(sum(rows.filter((r) => r.date === d.date).map((r) => r.revenue)), 2);
	expect(got.apps.map((a) => a.name).sort()).toEqual([...APPS].sort());
	for (const a of got.apps) {
		expect(a.month).toBeCloseTo(within(monthStart, a.name), 2);
		expect(a.last30).toBeCloseTo(within(from30, a.name), 2);
		expect(sum((a.networks ?? []).map((n) => n.last30))).toBeCloseTo(a.last30, 1);
	}
});

it.each(NOWS)('sales: net and paid are the orders added up, refunds taken off, in euros (%s)', (at) => {
	const now = new Date(at), today = iso(now.getTime()), from30 = iso(now.getTime() - 29 * DAY), monthStart = `${today.slice(0, 8)}01`;
	const roll = dice(Date.parse(at) / 7);
	const orders = Array.from({ length: 200 }, () => {
		const country = roll() < 0.7 ? 'FR' : 'CH', charged = [1.99, 4.99, 9.99][Math.floor(roll() * 3)];
		return {
			at: new Date(now.getTime() - Math.floor(roll() * 55 * DAY)).toISOString(), app: APPS[Math.floor(roll() * 3)], package: '', product: 'x', country,
			status: roll() < 0.15 ? 'refund' : 'charged', currency: country === 'CH' ? 'CHF' : 'EUR', charged, price: Math.round((charged / (1 + VAT[country])) * 100) / 100,
		};
	});
	const sales = Array.from({ length: 80 }, () => {
		const back = roll() < 0.1 ? -1 : 1, usd = roll() < 0.3;
		return { date: iso(now.getTime() - Math.floor(1 + roll() * 55) * DAY), app: APPS[Math.floor(roll() * 3)], product: 'y', country: usd ? 'US' : 'FR', units: back, proceeds: back * 3.5, currency: usd ? 'USD' : 'EUR', gross: back * 4.99, grossCurrency: usd ? 'USD' : 'EUR' };
	});
	const got = income({ revenue: null, orders: { generatedAt: at, from: '', errors: [], totals: [], orders } as PlayOrders, apple: { generatedAt: at, from: '', to: '', errors: [], sales } as AppStoreSales, rates: RATES, now });
	const eur = (n: number, c: string) => n / RATES.perEur[c];
	// Google writes a refund as a line of its own, beside the sale's.
	const play = (from: string, name?: string) => sum(orders.filter((o) => o.at.slice(0, 10) >= from && (!name || o.app === name)).map((o) => (o.status === 'refund' ? -1 : 1) * eur(o.price * 0.85, o.currency)));
	const apple = (from: string, name?: string) => sum(sales.filter((s) => s.date >= from && (!name || s.app === name)).map((s) => eur(s.proceeds, s.currency)));
	// Each line is rounded to the cent: as many half cents as lines, at most.
	const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1);
	near(got.last30.play.net, play(from30));
	near(got.month.play.net, play(monthStart));
	near(got.last30.appstore.net, apple(from30));
	near(got.month.appstore.net, apple(monthStart));
	for (const a of got.apps) near(a.total, play(from30, a.name) + apple(from30, a.name));
	expect(sum(got.apps.map((a) => a.total))).toBeCloseTo(got.last30.play.net + got.last30.appstore.net, 1);
	expect(got.unconverted).toEqual([]);
});
