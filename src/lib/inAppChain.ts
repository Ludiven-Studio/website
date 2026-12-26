// The in-app sales from what the buyer paid to what reaches the studio: paid incl. VAT, less VAT, = before tax, less the
// store's commission, = net. One line per Google Play order (its report: VAT from the buyer's country), per App Store
// day, app, product and storefront (Apple's proceeds: VAT from the storefront, its commission what is left), or per
// purchase an app saw when a store's report is missing (French catalogue price, VAT estimated at 20 %), or newer than
// what the report holds yet (`pending`: Google's and Apple's reports come a day or so late; Raphaël, 18-12-2026: « dans
// stats et dans revenus on n'a pas les mêmes infos »). income.ts counts these same lines. The commission is what the
// stores' reports show (storeCuts), 15 % until they are read.
import { APP_NAMES, appKey } from './appColors';
import { COUNTED_KINDS, PRODUCTS, type AppStoreSales, type PlayOrders, type Purchase, type Purchases, type Rates, type StoreCut } from './statsAdmin';
import { cataloguePrice } from './inAppWeek';
import { VAT } from '../../supabase/functions/_shared/storeCut.mjs';

export type Store = 'play' | 'appstore';
/** The store's commission on the price before tax, per store: 15 % under the small-business programmes, else 30 %. */
export type Cuts = Record<Store, number>;
export const DEFAULT_CUTS: Cuts = { play: 0.15, appstore: 0.15 };

/** Each store's commission as its reports show it (Google's earnings report, Apple's proceeds), else 15 %. read: what
 *  the reports said, null when they were not read. */
export function storeCuts(orders: PlayOrders | null, apple: AppStoreSales | null): { cuts: Cuts; read: Record<Store, StoreCut | null> } {
	const read = { play: orders?.cut ?? null, appstore: apple?.cut ?? null };
	return { cuts: { play: read.play?.rate ?? DEFAULT_CUTS.play, appstore: read.appstore?.rate ?? DEFAULT_CUTS.appstore }, read };
}
/** French VAT, the estimate when the buyer's country is unknown. */
export const FR_VAT = 0.2;

export interface Chain { units: number; ttc: number; vat: number; ht: number; commission: number; net: number }
export interface ChainLine extends Chain {
	/** UTC day (the App Store: its Pacific day). */
	date: string;
	/** The time, for a single purchase or order. */
	at: string | null;
	app: { key: string; name: string };
	store: Store;
	product: string;
	/** Where the figures come from: the store's report or the purchases the app saw. */
	from: 'report' | 'apps';
	/** Money given back to a buyer, on the day of the refund whatever the sale's: every amount is negative. */
	refund?: boolean;
	/** A purchase an app saw that the store's report, read, does not hold yet: its line until the report's own. */
	pending?: boolean;
	/** VAT from the buyer's country (Google's report) or estimated at 20 %. */
	vatFrom: 'country' | 'estimate';
	/** Commission at the page's rate, or what the store's own proceeds leave (Apple). */
	commissionFrom: 'rate' | 'report';
	country: string | null;
}
export interface Lines {
	lines: ChainLine[];
	/** Where each store's lines come from, null when neither its report nor the apps' purchases were read. */
	from: Record<Store, 'report' | 'apps' | null>;
	/** Currencies without a rate: their lines are left out. */
	unconverted: string[];
	/** Purchases an app saw of a product with no catalogue price: left out. */
	unpriced: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

export function appOf(...names: (string | undefined)[]): { key: string; name: string } {
	const key = appKey(...names);
	if (key) return { key, name: APP_NAMES[key] };
	const name = names.find(Boolean) ?? '?';
	return { key: plain(name) || '?', name };
}

/** The euros an amount in a currency is worth at the ECB's rate; null without a rate. */
export function toEur(amount: number, currency: string, rates: Pick<Rates, 'perEur'> | null): number | null {
	if (currency === 'EUR') return amount;
	// Only the table's own currencies: « constructor » or « toString » are not rates.
	const rate = rates && Object.hasOwn(rates.perEur, currency) ? rates.perEur[currency] : undefined;
	return typeof rate === 'number' && rate > 0 ? amount / rate : null;
}

/** The chain in cents, each step the difference of the two around it, so a line always adds up as shown. */
function chain(units: number, ttc: number, ht: number, net: number): Chain {
	const t = round(ttc), h = round(ht), n = round(net);
	return { units, ttc: t, vat: round(t - h), ht: h, commission: round(h - n), net: n };
}

export const productName = (item: string): string => (Object.hasOwn(PRODUCTS, item) ? PRODUCTS[item].name : item);

/** How long a purchase an app saw may wait for its store's report before the report is taken as the truth. */
export const PENDING_DAYS = 3;
/** Google's order and the app's event of one purchase are minutes apart at most. */
const SAME_PURCHASE_MS = 30 * 60_000;
const DAY_MS = 86_400_000;
const pacificDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });

/** Whether a store's report, read, does not hold a purchase its app saw yet: the purchase is at most PENDING_DAYS old
 *  and newer than the report's newest line (Google: an order of any app, with none of that app in the half hour
 *  before it; Apple: a later Pacific day than its newest sale). Never true for a purchase the report may hold. */
export function awaitsReport(b: Purchase, store: Store, orders: PlayOrders | null, apple: AppStoreSales | null, now: Date): boolean {
	const t = Date.parse(b.at);
	if (!(t > now.getTime() - PENDING_DAYS * DAY_MS)) return false;
	if (store === 'appstore') return pacificDay.format(new Date(t)) > (apple?.sales ?? []).reduce((d, s) => (s.date > d ? s.date : d), '');
	const list = orders?.orders ?? [];
	if (list.some((o) => Date.parse(o.at) >= t)) return false;
	const app = appOf(b.app).key;
	return !list.some((o) => appOf(o.app, o.package).key === app && t - Date.parse(o.at) <= SAME_PURCHASE_MS);
}

/** « Refund », « Partial refund »: a line of its own in Google's sales report, beside the sale's. */
export const isRefund = (status: string): boolean => /refund/i.test(status);

export function inAppLines({ orders, apple, seen, rates, cuts = DEFAULT_CUTS, now = new Date() }: {
	orders: PlayOrders | null; apple: AppStoreSales | null; seen: Purchases | null; rates: Pick<Rates, 'perEur'> | null; cuts?: Cuts; now?: Date;
}): Lines {
	const from: Lines['from'] = { play: orders ? 'report' : seen ? 'apps' : null, appstore: apple ? 'report' : seen ? 'apps' : null };
	const lines: ChainLine[] = [];
	const missing = new Set<string>();
	let unpriced = 0;
	const eur = (n: number, c: string) => {
		const e = toEur(n, c, rates);
		if (e === null) missing.add(c);
		return e;
	};

	for (const o of orders?.orders ?? []) {
		const refund = isRefund(o.status);
		if ((!refund && !/^charged/.test(o.status)) || !o.currency) continue;
		const ttc = eur(o.charged, o.currency), ht = eur(o.price, o.currency);
		if (ttc === null || ht === null) continue;
		// Google gives its commission back with the refund. The report's sign is not documented: always taken off.
		const sign = refund ? -1 : 1, t = sign * Math.abs(ttc), h = sign * Math.abs(ht);
		lines.push({
			...chain(sign, t, h, h * (1 - cuts.play)), date: o.at.slice(0, 10), at: o.at, app: appOf(o.app, o.package), store: 'play',
			product: productName(o.product), from: 'report', vatFrom: 'country', commissionFrom: 'rate', country: o.country || null,
			...(refund ? { refund } : {}),
		});
	}
	for (const s of apple?.sales ?? []) {
		const ttc = eur(s.gross, s.grossCurrency), net = eur(s.proceeds, s.currency);
		if (ttc === null || net === null) continue;
		const vat = s.country && Object.hasOwn(VAT, s.country) ? VAT[s.country] : undefined;
		lines.push({
			...chain(s.units, ttc, ttc / (1 + (vat ?? FR_VAT)), net), date: s.date, at: null, app: appOf(s.app), store: 'appstore',
			product: s.product || 'Achats intégrés', from: 'report', vatFrom: vat === undefined ? 'estimate' : 'country', commissionFrom: 'report', country: s.country || null,
		});
	}
	for (const b of [...(seen?.purchases ?? []), ...(seen?.older ?? [])]) {
		const store: Store = b.store === 'appstore' ? 'appstore' : 'play';
		if (!COUNTED_KINDS.includes(b.kind)) continue;
		const pending = from[store] === 'report' && awaitsReport(b, store, orders, apple, now);
		if (from[store] !== 'apps' && !pending) continue;
		const price = cataloguePrice(b.item);
		if (price === null) {
			unpriced++;
			continue;
		}
		// The share in one factor, as inAppWeek's NET_SHARE: the home's figure and this one round alike.
		lines.push({
			...chain(1, price, price / (1 + FR_VAT), price * ((1 / (1 + FR_VAT)) * (1 - cuts[store]))), date: b.at.slice(0, 10), at: b.at,
			app: appOf(b.app), store, product: productName(b.item), from: 'apps', vatFrom: 'estimate', commissionFrom: 'rate', country: null,
			...(pending ? { pending } : {}),
		});
	}
	lines.sort((x, y) => (y.at ?? `${y.date}T23:59`).localeCompare(x.at ?? `${x.date}T23:59`));
	return { lines, from, unconverted: [...missing].sort(), unpriced };
}

const ZERO = (): Chain => ({ units: 0, ttc: 0, vat: 0, ht: 0, commission: 0, net: 0 });

export function sumChain(lines: Iterable<Chain>): Chain {
	const s = ZERO();
	for (const l of lines) for (const k of Object.keys(s) as (keyof Chain)[]) s[k] += l[k];
	for (const k of Object.keys(s) as (keyof Chain)[]) if (k !== 'units') s[k] = round(s[k]);
	return s;
}

export interface ProductRow extends Chain { key: string; app: { key: string; name: string }; store: Store; product: string }
export interface AppRow extends Chain { key: string; name: string; products: ProductRow[] }

/** The lines of a set of days per app, then per product and store inside each app, largest net first. */
export function byApp(lines: ChainLine[], days: ReadonlySet<string>): AppRow[] {
	const apps = new Map<string, { name: string; lines: ChainLine[] }>();
	for (const l of lines) {
		if (!days.has(l.date)) continue;
		const a = apps.get(l.app.key) ?? { name: l.app.name, lines: [] };
		a.lines.push(l);
		apps.set(l.app.key, a);
	}
	return [...apps].map(([key, a]) => {
		const products = new Map<string, ChainLine[]>();
		for (const l of a.lines) {
			const k = `${l.store}|${l.product}`;
			products.set(k, [...(products.get(k) ?? []), l]);
		}
		const rows = [...products].map(([k, ls]) => ({ key: k, app: ls[0].app, store: ls[0].store, product: ls[0].product, ...sumChain(ls) }))
			.sort((x, y) => y.net - x.net || x.product.localeCompare(y.product));
		return { key, name: a.name, products: rows, ...sumChain(a.lines) };
	}).sort((x, y) => y.net - x.net || x.name.localeCompare(y.name));
}

/** The Monday of a UTC day's week. */
export function weekOf(date: string): string {
	const t = Date.parse(`${date}T00:00:00Z`);
	const back = (new Date(t).getUTCDay() + 6) % 7;
	return new Date(t - back * 86_400_000).toISOString().slice(0, 10);
}

/** Per week (its Monday), oldest first, the weeks that hold one of `days`. */
export function weeks(days: readonly string[]): string[] {
	return [...new Set(days.map(weekOf))].sort();
}
