// The ad networks of the LevelPlay report as the admin pages read them. LevelPlay's spelling of a network varies
// (unityAds, Unity Ads, UnityAds Bidding, an instance name), so Unity Ads is any name holding « unity ».
import type { RevenueNetwork } from './statsAdmin';

const squash = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function isUnityAds(n: Pick<RevenueNetwork, 'network' | 'name'>): boolean {
	return squash(`${n.network} ${n.name}`).includes('unity');
}

/** Unity Ads' share of a period over every network spelled as Unity; null when the report has no split. */
export function unityShare(networks: RevenueNetwork[] | undefined, period: 'month' | 'last30'): number | null {
	if (!networks) return null;
	return Math.round(networks.filter(isUnityAds).reduce((s, n) => s + n[period], 0) * 100) / 100;
}

export function isAdMob(n: Pick<RevenueNetwork, 'network' | 'name'>): boolean {
	return /admob|googleads|google/.test(squash(`${n.network} ${n.name}`));
}

/** Each ad network's part of a period, its spellings merged (Unity Ads, AdMob), largest first, with its percent;
 *  null when the report has no split, empty when the period earned nothing. */
export function networkSplit(networks: RevenueNetwork[] | undefined, period: 'month' | 'last30'): { name: string; amount: number; percent: number }[] | null {
	if (!networks) return null;
	const parts = new Map<string, number>();
	for (const n of networks) {
		const name = isUnityAds(n) ? 'Unity Ads' : isAdMob(n) ? 'AdMob' : n.network === '?' ? 'autre' : n.name || n.network;
		parts.set(name, (parts.get(name) ?? 0) + n[period]);
	}
	const total = [...parts.values()].reduce((s, v) => s + v, 0);
	if (total <= 0) return [];
	return [...parts].filter(([, v]) => v > 0)
		.map(([name, v]) => ({ name, amount: Math.round(v * 100) / 100, percent: Math.round((v / total) * 100) }))
		.sort((a, b) => b.amount - a.amount);
}

/** The label under « Par régie »: LevelPlay's own spelling, so a name the page does not know shows as it is. */
export function networkLabel(n: Pick<RevenueNetwork, 'network'>): string {
	return n.network === '?' ? 'sans régie dans le relevé' : n.network;
}

/** The group a LevelPlay network key is shown under, its spellings merged like networkSplit. */
export function networkGroup(key: string): string {
	const n = { network: key, name: key };
	if (isUnityAds(n)) return 'Unity Ads';
	if (isAdMob(n)) return 'AdMob';
	if (key === '?') return 'autre';
	if (/^ironsource/i.test(key)) return 'ironSource Ads';
	return key;
}

/** Each network group's revenue per day, largest first; null when no day carries the split. A paid day without
 *  its split counts under « autre », so no revenue drops out of the bars. */
export function dailyByNetwork(days: { date: string; revenue?: number; networks?: Record<string, number> }[]): { name: string; byDay: Map<string, number>; total: number }[] | null {
	if (!days.some((d) => d.networks)) return null;
	const groups = new Map<string, { name: string; byDay: Map<string, number>; total: number }>();
	for (const d of days)
		for (const [key, v] of Object.entries(d.networks ?? (d.revenue ? { '?': d.revenue } : {}))) {
			if (!v) continue;
			const name = networkGroup(key);
			const g = groups.get(name) ?? { name, byDay: new Map(), total: 0 };
			g.byDay.set(d.date, Math.round(((g.byDay.get(d.date) ?? 0) + v) * 100) / 100);
			g.total += v;
			groups.set(name, g);
		}
	return [...groups.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

const NETWORK_COLORS: Record<string, string> = { AdMob: '#3f7fd0', 'Unity Ads': '#8a8f99', 'ironSource Ads': '#e08a3c', autre: '#a98bd6' };
const SPARE_COLORS = ['#4fa38a', '#d06a8a', '#c9a227'];

/** A network group's colour: fixed for the known ones, from the name for the others, so it is the same on every card. */
export function networkColor(name: string): string {
	if (NETWORK_COLORS[name]) return NETWORK_COLORS[name];
	let h = 0;
	for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return SPARE_COLORS[h % SPARE_COLORS.length];
}

interface AdPart {
	month: number;
	last30: number;
	days: { date: string; revenue: number; networks?: Record<string, number> }[];
	networks?: RevenueNetwork[];
}

/** The ad totals without LevelPlay's day still running (the report's last day), like the summary's « jusqu'à hier »:
 *  the month, the 30 days and their split by network. The days stay: the chart shows that one as partial. */
export function settledRevenue<P extends AdPart, T extends { to: string; monthStart: string; total: P; apps: P[] }>(rev: T): T {
	const r2 = (n: number) => Math.round(n * 100) / 100;
	const inMonth = rev.to >= rev.monthStart;
	const cut = (p: P): P => {
		const today = p.days.find((d) => d.date === rev.to);
		if (!today) return p;
		const networks = p.networks?.map((n) => {
			const v = today.networks?.[n.network] ?? 0;
			return { ...n, month: r2(n.month - (inMonth ? v : 0)), last30: r2(n.last30 - v) };
		});
		return { ...p, month: r2(p.month - (inMonth ? today.revenue : 0)), last30: r2(p.last30 - today.revenue), ...(networks ? { networks } : {}) };
	};
	return { ...rev, total: cut(rev.total), apps: rev.apps.map(cut) };
}
