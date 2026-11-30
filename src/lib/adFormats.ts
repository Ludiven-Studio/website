// The ads per format of /admin/revenus/: LevelPlay's impressions per format and network, and the ad starts the apps
// send Umami (ad_start), which count a banner once per session and also count the house ads.
import type { AppStats, RevenueFormat } from './statsAdmin';

const int = new Intl.NumberFormat('fr-FR');
export const FORMAT_LABELS: Record<string, string> = { rewarded: 'Récompensée', interstitial: 'Interstitielle', banner: 'Bandeau' };

/** A format's name for the page: LevelPlay's own name when it is none of the three. */
export const formatLabel = (f: string) => FORMAT_LABELS[f] ?? f;

/** The format column shows each format once, on its first network's row. */
export function formatRows(formats: RevenueFormat[]): (RevenueFormat & { first: boolean })[] {
	return formats.map((f, i) => ({ ...f, first: i === 0 || formats[i - 1].format !== f.format }));
}

/** The app's own count over 28 days: « 12 récompensées · 6 interstitielles · 5 sessions avec bandeau · dont 3 pubs maison ». */
export function startsLine(starts: AppStats['adStarts']): string | null {
	if (!starts) return null;
	const n = (k: string) => starts.formats.find((c) => c.key === k)?.count ?? 0;
	const parts = [
		n('rewarded') ? `${int.format(n('rewarded'))} récompensée${n('rewarded') > 1 ? 's' : ''}` : '',
		n('interstitial') ? `${int.format(n('interstitial'))} interstitielle${n('interstitial') > 1 ? 's' : ''}` : '',
		n('banner') ? `${int.format(n('banner'))} session${n('banner') > 1 ? 's' : ''} avec bandeau` : '',
	].filter(Boolean);
	if (!parts.length) return null;
	const house = starts.sources.find((c) => c.key === 'house')?.count ?? 0;
	return parts.join(' · ') + (house ? ` · dont ${int.format(house)} pub${house > 1 ? 's' : ''} maison` : '');
}
