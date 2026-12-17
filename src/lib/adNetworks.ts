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
	name?: string;
	month: number;
	last30: number;
	days: { date: string; revenue: number; networks?: Record<string, number> }[];
	networks?: RevenueNetwork[];
}
interface KeptDay { date: string; name: string; revenue: number; networks?: Record<string, number> }

const DAY = 86_400_000;
/** An app's name as the server merges them: no accents, case, spaces or signs. */
const sameApp = (a: string, b: string) => {
	const k = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
	return k(a) === k(b);
};
const dayBefore = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - DAY).toISOString().slice(0, 10);

/** The day before the report's first, when the kept days reach it: with it, the 30 days that end yesterday are whole. */
export function extraAdDay(rev: { from: string; older?: KeptDay[]; historyFrom?: string }): string | null {
	const d = dayBefore(rev.from);
	return rev.older && rev.historyFrom && rev.historyFrom <= d ? d : null;
}

/** The ad totals without LevelPlay's day still running (the report's last day), like the summary's « jusqu'à hier »:
 *  the month, and 30 whole days ending yesterday (the day before the report's first comes from the kept days), with
 *  their split by network. `from` is then that day. The days stay: the chart shows today as partial. */
export function settledRevenue<P extends AdPart, T extends { to: string; from: string; monthStart: string; total: P; apps: P[]; older?: KeptDay[]; historyFrom?: string }>(rev: T): T {
	const r2 = (n: number) => Math.round(n * 100) / 100;
	const inMonth = rev.to >= rev.monthStart;
	const extra = extraAdDay(rev);
	const cut = (p: P, kept: KeptDay[]): P => {
		const today = p.days.find((d) => d.date === rev.to);
		const t = today?.revenue ?? 0;
		const add = new Map<string, number>();
		for (const d of kept) for (const [k, v] of Object.entries(d.networks ?? (d.revenue ? { '?': d.revenue } : {}))) add.set(k, (add.get(k) ?? 0) + v);
		// A copy cached before the daily split: its split can't stop at yesterday, so none.
		const networks = today && !p.days.some((d) => d.networks) ? undefined : p.networks?.map((n) => {
			const v = today?.networks?.[n.network] ?? 0;
			return { ...n, month: r2(n.month - (inMonth ? v : 0)), last30: r2(n.last30 - v + (add.get(n.network) ?? 0)) };
		});
		if (networks) for (const [k, v] of add) if (!networks.some((n) => n.network === k)) networks.push({ network: k, name: k, month: 0, last30: r2(v) });
		return { ...p, month: r2(p.month - (inMonth ? t : 0)), last30: r2(p.last30 - t + kept.reduce((n, d) => n + d.revenue, 0)), networks };
	};
	const kept = extra ? (rev.older ?? []).filter((d) => d.date === extra) : [];
	return { ...rev, from: extra ?? rev.from, total: cut(rev.total, kept), apps: rev.apps.map((a) => cut(a, kept.filter((d) => sameApp(d.name, a.name ?? '')))) };
}
