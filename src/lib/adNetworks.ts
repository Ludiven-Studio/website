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
