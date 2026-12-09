export type RankList = 'free' | 'grossing';
export type RankStore = 'appstore' | 'play';
export interface RankApp { app: string; name: string; apple: number; package: string }
export interface RankWord { country: string; word: string; apps: string[] }
export interface RankChart { app: string; country: string; list: RankList; genre: number; genreName: string; rank: number | null; depth: number }
export interface RankSearch { app: string; store: RankStore; country: string; word: string; rank: number | null; depth: number }
/** One row of store_ranks: `list` is a chart list or 'search', `scope` the genre id or the word. */
export interface RankRow { day: string; app: string; store: RankStore; list: RankList | 'search'; country: string; scope: string; rank: number | null }
export interface Ranks {
	generatedAt: string;
	apps: { app: string; name: string }[];
	charts: RankChart[];
	searches: RankSearch[];
	errors: string[];
	/** The ranked rows of store_ranks' last RANKS_HISTORY_DAYS days, this reading included; absent when the table is not there yet. */
	history?: RankRow[];
	cached?: boolean;
}
export const RANKS_KEY: string;
export const RANKS_CACHE_MINUTES: number;
export const RANKS_REFRESH_MIN_MINUTES: number;
export const RANKS_HISTORY_DAYS: number;
export const PLAY_UA: string;
export const SEARCH_GAP_MS: number;
export const PLAY_GAP_MS: number;
export const RANK_APPS: RankApp[];
export const CHART_COUNTRIES: string[];
export const CHART_LISTS: Record<RankList, string>;
export const RANK_WORDS: RankWord[];
export const GENRE_NAMES: Record<number, string>;
export function readChart(body: unknown): number[];
export function readSearch(body: unknown): number[];
export function readPlaySearch(html: string): string[];
export function storeRanks(fetchFn: typeof fetch, now: Date, opts?: { gapMs?: number; playGapMs?: number }): Promise<Ranks>;
export function historyRows(data: Ranks): RankRow[];
