// The admin home's money lines, read off the same count as /admin/revenus/ (`income`): the Revenus tile is the
// month's net total with its parts, the Statistiques tile's extra line the in-app purchases of the last 7 days.
import { approx, income, periodLine, since, type Income } from './income';
import type { AppStoreSales, PlayOrders, Purchases, Rates, Revenue } from './statsAdmin';

const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export interface HomeMoney { money: Revenue | null; orders: PlayOrders | null; apple: AppStoreSales | null; seen: Purchases | null; rates: Rates | null; now: Date }

/** The latest of two readings of the ads: a slow reload of every source must not bring back an older one. */
export const latestAds = (read: Revenue | null, shown: Revenue | null): Revenue | null =>
	read && shown && read.generatedAt < shown.generatedAt ? shown : read ?? shown;

export const homeIncome = (h: HomeMoney): Income =>
	income({ revenue: h.money, orders: h.orders, apple: h.apple, seen: h.seen, rates: h.rates, now: h.now });

/** A tile's short amount: no cents from 100 up, as on the figure (« 175 € », « 1,85 € »). */
export function brief(n: number): string {
	const digits = Math.abs(n) >= 100 ? 0 : 2;
	return n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const buys = (r: Income) => !!(r.inAppFrom.play || r.inAppFrom.appstore);

/** The Revenus tile: the month's net total, then the ads and the purchases on one line, and today's partial ads once
 *  LevelPlay has a figure for today (the total is then an estimate). `more`, under « Détails »: the sum, what was paid
 *  and how net is counted. Nothing read at all gives no figure. */
export function revenueTile(r: Income): { figure?: string; total?: number; lines: string[]; more: string[] } {
	if (!r.adsPaid && !buys(r)) return { lines: [], more: [] };
	const m = periodLine(r, 'month');
	const p = r.month;
	const parts = [r.adsPaid ? `Pubs ${brief(p.ads.net)}` : 'pubs non relevées', buys(r) ? `Achats ${brief(Math.round((p.play.net + p.appstore.net) * 100) / 100)}` : 'achats non relevés'];
	const lines = [`net ${since(r.monthStart)}`, parts.join(' · ')];
	const more = [m.sum, ...m.paid, m.net];
	if (m.estimate) return { figure: approx(m.estimate.total), total: m.estimate.total, lines: [...lines, `Aujourd'hui +${brief(r.adsToday)} (partiel)`], more };
	return { figure: eur(m.total), total: m.total, lines, more };
}

/** The Statistiques tile's in-app line, the last 7 days; `why` when no source answered. */
export function weekLine(r: Income, why: string): string {
	if (!buys(r)) return `Achats intégrés : ${why}`;
	const w = r.last7;
	return `Achats intégrés des 7 derniers jours : ${eur(w.play.net + w.appstore.net)} net (${eur(w.play.gross + w.appstore.gross)} payés)`;
}

/** The same, short, for the tile's first lines: « Achats sur 7 jours : 19,57 € net ». */
export function weekShort(r: Income, why: string): string {
	if (!buys(r)) return `Achats : ${why}`;
	return `Achats sur 7 jours : ${brief(r.last7.play.net + r.last7.appstore.net)} net`;
}
