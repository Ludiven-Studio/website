// The studio's income in euros, the one count behind /admin/revenus/ and the admin home's tiles: ads (LevelPlay, in
// US dollars), Google Play's and the App Store's in-app sales, each converted at the ECB's rate of the day.
// Net is what reaches the studio: LevelPlay's figure as it is (what the networks announce, business to business, no VAT;
// Unity pays Unity Ads and ironSource, Google pays AdMob, LevelPlay pays nobody), Apple's proceeds,
// and for Google Play an estimate, the price before tax less Google's commission. Each store's own report is used when
// it answers; without it, the purchases its apps saw, at the French catalogue price less 20 % VAT then the store's
// commission (`inAppFrom` says which). The in-app figures are inAppChain's lines, the ones /admin/revenus/ lists.
import { extraAdDay, settledRevenue } from './adNetworks';
import { DEFAULT_CUTS, appOf, inAppLines, toEur, type Cuts, type Store } from './inAppChain';
import type { AppStoreSales, PlayOrders, Purchases, Rates, Revenue } from './statsAdmin';

export { toEur };
export const PLAY_CUT = DEFAULT_CUTS.play;
export const SOURCES = ['ads', 'play', 'appstore'] as const;
export type Source = (typeof SOURCES)[number];
/** `gross`: what was paid, in euros. For the ads, what the networks announce, so the same as net. */
export interface Amount { net: number; gross: number }
export type InAppFrom = 'report' | 'apps' | null;
/** Per source and `total`: net over the 30 days. `inApp`: the in-app sales alone (both stores), net this month and
 *  over 30 days, paid over 30 days, and net per day, for the card of an app that sells without ads. */
export interface IncomeApp {
	key: string; name: string; ads: number; play: number; appstore: number; total: number;
	inApp: { month: number; last30: number; paid30: number; days: Map<string, number> };
}
export interface Income {
	days: string[];
	monthStart: string;
	byDay: Record<Source, Map<string, number>>;
	month: Record<Source, Amount>;
	last30: Record<Source, Amount>;
	/** The last 7 of the 30 days, today included; for the ads, the 7 whole days before LevelPlay's today. */
	last7: Record<Source, Amount>;
	/** Net over 30 days, largest first. */
	apps: IncomeApp[];
	/** Currencies met without a rate: their amounts are left out. */
	unconverted: string[];
	/** The ads in their own currency, as LevelPlay gives them. */
	adsPaid: { currency: string; month: number; last30: number; last7: number; today: number } | null;
	/** LevelPlay's partial today in euros: 0 when nothing came in yet or the dollar has no rate. */
	adsToday: number;
	/** Where each store's figures come from: its own report, the purchases its apps saw, or nowhere. */
	inAppFrom: { play: InAppFrom; appstore: InAppFrom };
	/** The stores' commissions the in-app net was counted with. */
	cuts: Cuts;
	/** Per period and store, the purchases an app saw that its read report does not hold yet, counted above. */
	pending: Record<Period, Record<Store, number>>;
}
type Period = 'month' | 'last30' | 'last7';

const DAY = 86_400_000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const round = (n: number) => Math.round(n * 100) / 100;
const NBSP = String.fromCharCode(0xa0);

export function income({ revenue, orders, apple, seen = null, rates, now, cuts = DEFAULT_CUTS }: {
	revenue: Revenue | null; orders: PlayOrders | null; apple: AppStoreSales | null; seen?: Purchases | null; rates: Rates | null; now: Date; cuts?: Cuts;
}): Income {
	const to = revenue?.to ?? isoDay(now.getTime());
	const from = revenue?.from ?? isoDay(Date.parse(`${to}T00:00:00Z`) - 29 * DAY);
	const monthStart = `${to.slice(0, 8)}01`;
	const days: string[] = [];
	for (let t = Date.parse(`${from}T00:00:00Z`); isoDay(t) <= to; t += DAY) days.push(isoDay(t));
	const in30 = new Set(days);
	const in7 = new Set(days.slice(-7));
	// The ads' periods end yesterday (LevelPlay's today is partial): 7 whole days, and 30 with the kept day before.
	const extra = revenue ? extraAdDay(revenue) : null;
	const ads30 = new Set([...(extra ? [extra] : []), ...days.slice(0, -1)]);
	const ads7 = new Set(days.slice(-8, -1));
	const zero = (): Amount => ({ net: 0, gross: 0 });
	const sold = inAppLines({ orders, apple, seen, rates, cuts, now });
	const out: Income = {
		days, monthStart,
		byDay: { ads: new Map(), play: new Map(), appstore: new Map() },
		month: { ads: zero(), play: zero(), appstore: zero() },
		last30: { ads: zero(), play: zero(), appstore: zero() },
		last7: { ads: zero(), play: zero(), appstore: zero() },
		apps: [],
		unconverted: [],
		adsPaid: null,
		adsToday: 0,
		inAppFrom: sold.from,
		cuts,
		pending: { month: { play: 0, appstore: 0 }, last30: { play: 0, appstore: 0 }, last7: { play: 0, appstore: 0 } },
	};
	const apps = new Map<string, IncomeApp>();
	const missing = new Set<string>();

	function add(source: Source, date: string, app: { key: string; name: string }, net: number, netCurrency: string, gross: number, grossCurrency: string, pending = false) {
		const n = toEur(net, netCurrency, rates);
		const g = toEur(gross, grossCurrency, rates);
		if (n === null) missing.add(netCurrency);
		if (g === null) missing.add(grossCurrency);
		if (n === null || g === null) return;
		const a = apps.get(app.key) ?? { ...app, ads: 0, play: 0, appstore: 0, total: 0, inApp: { month: 0, last30: 0, paid30: 0, days: new Map<string, number>() } };
		apps.set(app.key, a);
		const store = source !== 'ads';
		const waits = (period: Period) => {
			if (pending && source !== 'ads') out.pending[period][source]++;
		};
		// LevelPlay's current day fills in hours late: its bar shows, the periods stop at yesterday.
		if (source === 'ads' && revenue && date === revenue.to) {
			out.byDay.ads.set(date, (out.byDay.ads.get(date) ?? 0) + n);
			return;
		}
		if (date >= monthStart && date <= to) {
			out.month[source].net += n;
			out.month[source].gross += g;
			if (store) a.inApp.month += n;
			waits('month');
		}
		if (!(source === 'ads' ? ads30 : in30).has(date)) return;
		out.last30[source].net += n;
		out.last30[source].gross += g;
		waits('last30');
		if ((source === 'ads' ? ads7 : in7).has(date)) {
			out.last7[source].net += n;
			out.last7[source].gross += g;
			waits('last7');
		}
		out.byDay[source].set(date, (out.byDay[source].get(date) ?? 0) + n);
		a[source] += n;
		a.total += n;
		if (store) {
			a.inApp.last30 += n;
			a.inApp.paid30 += g;
			a.inApp.days.set(date, (a.inApp.days.get(date) ?? 0) + n);
		}
	}

	for (const a of revenue?.apps ?? []) {
		const app = appOf(a.name);
		for (const d of a.days) if (d.revenue) add('ads', d.date, app, d.revenue, revenue!.currency, d.revenue, revenue!.currency);
	}
	for (const d of revenue?.older ?? []) add('ads', d.date, appOf(d.name), d.revenue, revenue!.currency, d.revenue, revenue!.currency);
	for (const l of sold.lines) add(l.store, l.date, l.app, l.net, 'EUR', l.ttc, 'EUR', !!l.pending);
	for (const c of sold.unconverted) missing.add(c);

	for (const src of SOURCES) {
		for (const period of [out.month, out.last30, out.last7]) period[src] = { net: round(period[src].net), gross: round(period[src].gross) };
		for (const [d, v] of out.byDay[src]) out.byDay[src].set(d, round(v));
	}
	out.apps = [...apps.values()].filter((a) => a.total || a.inApp.month)
		.map((a) => ({
			...a, ads: round(a.ads), play: round(a.play), appstore: round(a.appstore), total: round(a.total),
			inApp: { month: round(a.inApp.month), last30: round(a.inApp.last30), paid30: round(a.inApp.paid30), days: new Map([...a.inApp.days].map(([d, v]) => [d, round(v)])) },
		}))
		.sort((x, y) => y.total - x.total || x.name.localeCompare(y.name));
	out.unconverted = [...missing].sort();
	/* The periods' ads from LevelPlay's own totals, as the Publicité block shows them: each app's days are rounded
	   to the cent, and their sum drifted a few cents from it. The days still draw the bars and the apps. */
	if (revenue) {
		const today = revenue.total.days.find((d) => d.date === revenue.to)?.revenue ?? 0;
		const last7 = round(revenue.total.days.filter((d) => ads7.has(d.date)).reduce((n, d) => n + d.revenue, 0));
		const { month, last30 } = settledRevenue(revenue).total;
		out.adsPaid = { currency: revenue.currency, month, last30, last7, today };
		out.adsToday = today > 0 ? round(toEur(today, revenue.currency, rates) ?? 0) : 0;
		for (const [period, usd] of [['month', month], ['last30', last30], ['last7', last7]] as const) {
			const e = toEur(usd, revenue.currency, rates);
			if (e !== null) out[period].ads = { net: round(e), gross: round(e) };
		}
	}
	return out;
}

/** « depuis le 1er novembre », the month a `monthStart` opens. */
export function since(monthStart: string): string {
	return `depuis le 1er ${new Date(`${monthStart}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })}`;
}

export interface PeriodLine {
	total: number;
	/** « Pubs 2,15 € + Achats 12,37 € = 14,52 € net ». */
	sum: string;
	/** What was paid, and where each figure comes from: one line for the ads, one for the purchases. */
	paid: string[];
	/** How net is counted. */
	net: string;
	/** The month only, once LevelPlay has a figure for today: the total with that partial day added, and its split. */
	estimate?: { total: number; split: string };
}

/** « ≈ 297 € »: an estimate drops its cents from 100 up; below, they still tell (« ≈ 1,91 € », not « ≈ 2 € »). */
export function approx(n: number, currency = 'EUR'): string {
	const digits = Math.abs(n) >= 100 ? 0 : 2;
	return `≈${NBSP}${n.toLocaleString('fr-FR', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** A month-to-date ads figure stopped at yesterday, with LevelPlay's partial today added as an estimate when there is
 *  one (Raphaël, 17-12-2026: « je préfère avoir un estimatif total en grand »). */
export function withToday(month: number, today: number, currency: string): { value: string; split?: string } {
	const fmt = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency });
	if (!(today > 0)) return { value: fmt(month) };
	return { value: approx(month + today, currency), split: `${fmt(month)} jusqu'à hier + ${fmt(today)} aujourd'hui (partiel)` };
}

/** A period's net total as the sum of its parts, what was paid, and how net is counted. The home and
 *  /admin/revenus/ both show it. */
export function periodLine(r: Income, period: Period): PeriodLine {
	const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
	const p = r[period];
	const buyNet = round(p.play.net + p.appstore.net), buyPaid = round(p.play.gross + p.appstore.gross);
	const total = round(p.ads.net + buyNet);
	const ads = r.adsPaid;
	const usdOf = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: ads?.currency ?? 'USD' });
	const { play, appstore } = r.inAppFrom;
	const buys = !!(play || appstore);

	const terms = [ads && `Pubs ${eur(p.ads.net)}`, buys && `Achats ${eur(buyNet)}`].filter(Boolean);
	const missing = [!ads && 'pubs non relevées', !buys && 'achats non relevés'].filter(Boolean);
	const sum = [terms.length ? `${terms.join(' + ')} = ${eur(total)} net` : '', ...missing].filter(Boolean).join(' · ');

	// Each store on its own line: Raphaël wants to see which part a store vouches for (17-12-2026).
	const source = { play: { report: 'relevé Google', apps: "vus par l'appli, pas le relevé Google" }, appstore: { report: 'relevé Apple', apps: "vus par l'appli, non confirmés par Apple" } };
	const storeLine = (s: 'play' | 'appstore', label: string) => {
		const f = r.inAppFrom[s];
		if (!f) return `${label} : non relevé`;
		const wait = r.pending[period][s];
		const from = `${source[s][f]}${wait ? ` ; dont ${wait} achat${wait > 1 ? 's' : ''} vu${wait > 1 ? 's' : ''} par l'appli, en attente du relevé` : ''}`;
		// Nothing paid can also be a sale and its refund: the figure, not « no purchase ».
		return p[s].gross || p[s].net ? `${label} : ${eur(p[s].gross)} payés, ${eur(p[s].net)} net (${from})` : `${label} : ${eur(0)} (${from})`;
	};
	const paid = [
		ads && `Pubs : ${usdOf(ads[period])} annoncés par les régies jusqu'à hier${ads.today ? ` · aujourd'hui, chiffres partiels LevelPlay : ${usdOf(ads.today)}` : ''}`,
		...(buys ? [`Achats : ${eur(buyPaid)} payés`, storeLine('play', 'Google Play'), storeLine('appstore', 'App Store')] : []),
	].filter((l): l is string => !!l);

	const fromApps = play === 'apps' || appstore === 'apps';
	const pct = (n: number) => `(${Math.round(n * 100)}${NBSP}%)`;
	const cut = r.cuts.play === r.cuts.appstore ? pct(r.cuts.play) : `(Google Play ${pct(r.cuts.play).slice(1, -1)}, App Store ${pct(r.cuts.appstore).slice(1, -1)})`;
	const net = [
		buys && (fromApps ? `net = payé − TVA ${pct(0.2)} − commission du store ${cut}` : "net = payé − TVA du pays de l'acheteur − commission du store"),
		ads && (buys ? 'les pubs sont nettes telles quelles (ni TVA ni commission)' : 'net = ce que les régies annoncent (ni TVA ni commission)'),
	].filter(Boolean).join(' ; ');
	// Only the month runs up to today: the 30 and 7 days are whole days, and adding today would make them 31 and 8.
	const today = period === 'month' ? r.adsToday : 0;
	const estimate = today > 0
		? { total: round(total + today), split: `${eur(total)} net, pubs jusqu'à hier + ${eur(today)} de pubs aujourd'hui (partiel)` }
		: undefined;
	return { total, sum, paid, net, ...(estimate ? { estimate } : {}) };
}
