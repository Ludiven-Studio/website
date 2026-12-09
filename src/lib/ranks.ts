// /admin/classements/: each app's lines (an App Store chart in a country and genre, or a searched word), today's rank,
// its move over 7 days and its last 90 days, from stats-admin's « ranks » action.
import type { RankList, RankRow, RankStore, Ranks } from '../../supabase/functions/_shared/storeRanks.d.mts';
import { CHART_COUNTRIES } from '../../supabase/functions/_shared/storeRanks.mjs';

export const LIST_NAMES: Record<RankList | 'search', string> = { free: 'top gratuit', grossing: 'top rentable', search: 'recherche' };
export const STORE_LABEL: Record<RankStore, string> = { appstore: 'App Store', play: 'Google Play' };
const COUNTRY = new Intl.DisplayNames(['fr'], { type: 'region' });
export const countryName = (cc: string): string => COUNTRY.of(cc.toUpperCase()) ?? cc;
const DAY = 86_400_000;

export interface RankLine {
	key: string;
	store: RankStore;
	list: RankList | 'search';
	country: string;
	/** The genre's name or the word. */
	label: string;
	rank: number | null;
	/** How many entries the store gave: Apple's charts stop at 100. */
	depth: number;
	/** Positive: up that many places since the reading 7 days ago; null when either day has no rank. */
	moved: number | null;
	/** One value per day of `days`, null where the app was not in the list (or not read). */
	trend: (number | null)[];
}

export interface AppRanks {
	app: string;
	name: string;
	charts: RankLine[];
	/** Chart lines out of the top 100 today and never ranked in the history: counted, not listed. */
	unranked: number;
	/** The searches where the app is found today or was in the history. */
	searches: RankLine[];
	/** The app's own words where it is not found, per store and country: listed in one line. */
	unfound: { store: RankStore; country: string; depth: number; words: string[] }[];
}

const keyOf = (r: { store: string; list: string; country: string; scope: string }) => `${r.store}|${r.list}|${r.country}|${r.scope}`;
export const parisDay = (d: Date): string => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

/** The `n` Paris days that end with the reading's day, oldest first. */
export function lastDays(at: Date, n = 90): string[] {
	const end = Date.parse(`${parisDay(at)}T12:00:00Z`);
	return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * DAY).toISOString().slice(0, 10));
}

/** France first, then the charts' order. */
const countryOrder = (cc: string) => (CHART_COUNTRIES.indexOf(cc) + 1 || 99);

/** Rank 1 first, then the others by rank, unranked last. */
const byRank = (a: RankLine, b: RankLine) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || a.label.localeCompare(b.label, 'fr');

export function appRanks(data: Ranks, days = 90): { days: string[]; apps: AppRanks[] } {
	const at = new Date(data.generatedAt);
	const span = lastDays(at, days);
	const index = new Map(span.map((d, i) => [d, i]));
	const history = new Map<string, (number | null)[]>();
	for (const r of data.history ?? []) {
		const i = index.get(String(r.day).slice(0, 10));
		if (i === undefined || r.rank == null) continue;
		const k = `${r.app}|${keyOf(r)}`;
		if (!history.has(k)) history.set(k, Array(span.length).fill(null));
		history.get(k)![i] = r.rank;
	}
	const today = span.length - 1;
	const line = (app: string, base: Omit<RankLine, 'key' | 'moved' | 'trend'>, scope: string): RankLine => {
		const key = keyOf({ ...base, scope });
		const trend = history.get(`${app}|${key}`) ?? Array(span.length).fill(null);
		trend[today] = base.rank;
		const before = trend[today - 7] ?? null;
		return { ...base, key, trend, moved: base.rank != null && before != null ? before - base.rank : null };
	};
	const apps = data.apps.map(({ app, name }) => {
		const all = data.charts.filter((c) => c.app === app)
			.map((c) => line(app, { store: 'appstore', list: c.list, country: c.country, label: c.genreName, rank: c.rank, depth: c.depth }, String(c.genre)));
		const charts = all.filter((l) => l.trend.some((v) => v != null)).sort(byRank);
		const words = data.searches.filter((s) => s.app === app)
			.map((s) => line(app, { store: s.store, list: 'search', country: s.country, label: s.word, rank: s.rank, depth: s.depth }, s.word))
			.sort((a, b) => a.store.localeCompare(b.store) || countryOrder(a.country) - countryOrder(b.country) || byRank(a, b));
		const searches = words.filter((l) => l.trend.some((v) => v != null));
		const unfound: AppRanks['unfound'] = [];
		for (const l of words.filter((w) => !searches.includes(w))) {
			let group = unfound.find((u) => u.store === l.store && u.country === l.country);
			if (!group) unfound.push(group = { store: l.store, country: l.country, depth: l.depth, words: [] });
			group.words.push(l.label);
			group.depth = Math.min(group.depth, l.depth);
		}
		return { app, name, charts, unranked: all.length - charts.length, searches, unfound };
	});
	return { days: span, apps };
}

/** The home tile: the best chart rank of the studio today, and how many apps are in a chart. */
export function ranksTile(data: Ranks): { figure: string; lines: string[] } {
	const ranked = data.charts.filter((c) => c.rank != null).sort((a, b) => a.rank! - b.rank!);
	const names = new Map(data.apps.map((a) => [a.app, a.name]));
	if (!ranked.length) return { figure: '–', lines: ["aucune appli dans un top 100 de l'App Store aujourd'hui"] };
	const best = ranked[0];
	const apps = new Set(ranked.map((c) => c.app)).size;
	return {
		figure: `#${best.rank}`,
		lines: [
			`${names.get(best.app) ?? best.app}, ${best.genreName}, ${LIST_NAMES[best.list]}, ${countryName(best.country)}`,
			`${apps} appli${apps > 1 ? 's' : ''} dans ${ranked.length} top 100 de l'App Store`,
		],
	};
}

export type { RankRow, Ranks };
