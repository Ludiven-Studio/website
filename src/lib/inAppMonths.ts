// The in-app sales per month and game, in euros: what the players paid, then the net to the studio. Google Play: the
// orders' price before tax less the commission, replaced by Google's own earnings once a month is closed; App Store:
// Apple's proceeds. exact: every figure of the cell comes from what the store pays (Google's earnings, Apple's proceeds).
import { appOf, toEur, type Cuts } from './inAppChain';
import type { AppStoreSales, PlayOrders, Rates } from './statsAdmin';

export interface MonthCell { ttc: number; net: number; exact: boolean }
export interface MonthRow { key: string; name: string; months: Record<string, MonthCell> }
export interface Months { keys: string[]; rows: MonthRow[]; totals: Record<string, MonthCell>; unconverted: string[] }

const round = (n: number) => Math.round(n * 100) / 100;

/** The `n` months up to `now`'s (UTC), oldest first, as YYYY-MM. */
export function monthKeys(now: Date, n = 6): string[] {
	const y = now.getUTCFullYear(), m = now.getUTCMonth();
	return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - (n - 1 - i), 1)).toISOString().slice(0, 7));
}

export function inAppMonths({ orders, apple, rates, cuts, now }: {
	orders: PlayOrders | null; apple: AppStoreSales | null; rates: Pick<Rates, 'perEur'> | null; cuts: Cuts; now: Date;
}): Months {
	const keys = monthKeys(now);
	const rows = new Map<string, MonthRow>();
	const missing = new Set<string>();
	const eur = (n: number, c: string) => {
		const e = toEur(n, c, rates);
		if (e === null) missing.add(c);
		return e;
	};
	const add = (app: { key: string; name: string }, month: string, ttc: number, net: number, exact: boolean) => {
		if (!keys.includes(month)) return;
		const row = rows.get(app.key) ?? { key: app.key, name: app.name, months: {} };
		const c = row.months[month] ?? { ttc: 0, net: 0, exact: true };
		row.months[month] = { ttc: round(c.ttc + ttc), net: round(c.net + net), exact: c.exact && exact };
		rows.set(app.key, row);
	};

	// Google's earnings per month and package: they replace the estimated net of the orders.
	const earned = new Map<string, number>();
	for (const e of orders?.earnings ?? []) {
		const n = eur(e.net, e.currency);
		if (n !== null) earned.set(`${e.month}|${e.package}`, (earned.get(`${e.month}|${e.package}`) ?? 0) + n);
	}
	const usedEarnings = new Set<string>();
	for (const m of orders?.months ?? []) {
		const ttc = eur(m.charged, m.currency), ht = eur(m.price, m.currency);
		if (ttc === null || ht === null) continue;
		const k = `${m.month}|${m.package}`;
		const app = appOf(m.app, m.package);
		if (earned.has(k)) {
			// The earnings' net once per month and package, whatever the currencies of its orders.
			add(app, m.month, ttc, usedEarnings.has(k) ? 0 : earned.get(k)!, true);
			usedEarnings.add(k);
		} else add(app, m.month, ttc, ht * (1 - cuts.play), false);
	}
	for (const m of apple?.months ?? []) {
		const ttc = eur(m.gross, m.grossCurrency), net = eur(m.proceeds, m.currency);
		if (ttc === null || net === null) continue;
		add(appOf(m.app), m.month, ttc, net, true);
	}

	const list = [...rows.values()].sort((a, b) => {
		const sum = (r: MonthRow) => Object.values(r.months).reduce((n, c) => n + c.net, 0);
		return sum(b) - sum(a) || a.name.localeCompare(b.name);
	});
	const totals: Record<string, MonthCell> = {};
	for (const k of keys) {
		const cells = list.map((r) => r.months[k]).filter(Boolean);
		if (cells.length) totals[k] = { ttc: round(cells.reduce((n, c) => n + c.ttc, 0)), net: round(cells.reduce((n, c) => n + c.net, 0)), exact: cells.every((c) => c.exact) };
	}
	return { keys, rows: list, totals, unconverted: [...missing].sort() };
}
