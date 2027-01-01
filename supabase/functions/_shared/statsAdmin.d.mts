// Types of statsAdmin.mjs, for the site's TypeScript and the function's Deno check.
import type { RankRow } from './storeRanks.d.mts';
import type { ProjectApi, ProjectStats } from './projectStats.d.mts';
import type { LeagueFigures } from './leagues.d.mts';
import type { RetentionDays, RetentionStore } from './retention.d.mts';

export interface Count { key: string; count: number }
export interface Stats { visitors: number; visits: number; pageviews: number; /** The last Paris day counted, when it is not now: the daily totals end yesterday. */ until?: string }
export interface Host { host: string; visitors: number; test: boolean }
export interface AdRate { ad: string; show: number; tap: number; rate: number | null }
export type ConsentPlatform = 'android' | 'ios';
/** One platform's consent figures; visitors are Umami's 28-day visitors on that OS. */
export interface ConsentSplit { platform: ConsentPlatform; visitors: number; answers: Count[]; opens: Count[]; launches?: Count[] }
/** answers: ad_consent's result (yes, no, google_yes, google_no); opens: app_open's ads, every version; null when the call failed.
 *  platforms: null when the app sends neither event, or Umami could not split them by OS. */
export interface Consent {
	answers: Count[] | null;
	opens: Count[] | null;
	platforms: ConsentSplit[] | null;
	/** The first version whose app_open says its ads words right, and the store launches from it on; absent before one. */
	since?: string;
	launches?: Count[];
}
/** The first version of each app that sends AdsStat's words; `app` matches its name or its id. */
export const ADS_WORDS_FROM: { app: RegExp; since: string }[];
/** mixed: a fail from a version that had no cancel value, so a failure or a closed sheet. */
export type Outcome = 'ok' | 'fail' | 'mixed' | 'cancel' | 'later' | 'other';
/** again: the failures followed by « Réessayer »; mixed and again are missing from a cache written before them. */
export type OutcomeSplit = { key: string; mixed?: number; again?: number } & Record<Exclude<Outcome, 'mixed'>, number>;
/** platform: android, ios, other or ? (unknown); build: store, dev, beta or ?; version: x.y.z or ?. */
export interface Failure { key: string; outcome?: 'fail' | 'mixed' | 'cancel'; reason: string; platform: string; build: string; version?: string; count: number }
/** cancels: the cancels by reason, platform and version; missing from a cache written before them. */
export interface Outcomes { split: OutcomeSplit[]; failures: Failure[]; cancels?: Failure[]; read: number; total: number; partial: boolean }

/** An app's coins over 28 days: balance bands at launch and at a match's end, the « not enough coins » moments
 *  by item and whether an ad offered the rest, the coins challenges and prizes gave (total, events). */
export interface Coins {
	balance: Count[] | null;
	matchEnd: Count[] | null;
	short: { items: Count[]; offer: Count[] } | null;
	challenges: { total: number; n: number } | null;
	prizes: { total: number; n: number } | null;
}
export const COIN_EVENTS: Record<'balance' | 'matchEnd' | 'shortItem' | 'shortOffer' | 'challenges' | 'prizes', [string, string]>;
export function amounts(counts: Count[] | null): { total: number; n: number } | null;
export function readCoins(values: (event: string, property: string) => Promise<Count[] | null>, events: Count[] | null): Promise<Coins | null>;
export interface AppStats {
	id: string;
	name: string;
	domain: string;
	/** `prev7`: the 7 days before `d7`; missing from an answer cached before it existed. */
	periods: { d1: Stats | null; d7: Stats | null; d28: Stats | null; prev7?: Stats | null };
	events: Count[] | null;
	/** Missing from an overview cached before it. */
	coins?: Coins | null;
	/** Online match starts over 28 days per app version (two per game: each phone sends its own); missing from figures cached before it. */
	online?: OnlineMatches | null;
	gameDays?: GameDays | null;
	levels?: LevelFunnel | null;
	/** The store builds' launches per version over 28 days; missing from figures cached before it, null without app_open. */
	versions?: AppVersions | null;
	/** The website only: its views per page path over 7 days; null when unread, missing for the apps. */
	paths?: Count[] | null;
	hosts: Host[] | null;
	/** outcomes: missing from a cache written before them, null when unread or without any result. */
	purchases: { items: Count[] | null; results: Count[] | null; outcomes?: Outcomes | null };
	signIn: { providers: Count[] | null; results: Count[] | null; outcomes?: Outcomes | null };
	ads: AdRate[] | null;
	/** ad_start over 28 days by format and by source (network, house); missing from figures cached before it. */
	adStarts?: { formats: Count[]; sources: Count[] } | null;
	/** Null when both consent reads failed; missing from figures cached before it. */
	consent?: Consent | null;
	errors: string[];
	/** The outcome blocks still being read, shown without them meanwhile. */
	reading?: ('purchases' | 'signIn')[];
}

export interface BoardApp {
	app: string;
	name: string;
	order: number;
	play_prod: string;
	play_test: string;
	ios: string;
	beta: string;
	main: string;
	waits: string[];
	updatedAt: string | null;
}
export interface Board { generatedAt: string; apps: BoardApp[] }
export interface BoardRow { app: string; data: unknown; updated_at: string }

/** pending: the apps still being read when the overview answered, left out of apps. */
export interface Overview { generatedAt: string; apps: AppStats[]; pending?: { id: string; name: string }[]; cached?: boolean; /** The last copy, being read again right now: ask again soon. */ reading?: boolean }

/** networks: that day's revenue per LevelPlay network key; missing on days read before the split. */
export interface RevenueDay { date: string; revenue: number; networks?: Record<string, number> }
/** One ad network's share: network is LevelPlay's networkName (unityAds…), « ? » when the row has none. */
export interface RevenueNetwork { network: string; name: string; month: number; last30: number }
export interface RevenueApp {
	name: string;
	keys: string[];
	platforms: { platform: string; month: number }[];
	month: number;
	last30: number;
	impressions30: number;
	days: RevenueDay[];
	/** Missing from a report cached before the split by network. */
	networks?: RevenueNetwork[];
	/** The last 30 days per ad format and network; only when LevelPlay gave the format. */
	formats?: RevenueFormat[];
}
export interface RevenueFormat { format: string; network: string; name: string; impressions: number; revenue: number }
export interface Revenue {
	generatedAt: string;
	currency: string;
	/** The first report row's field names; missing from a report cached before them. */
	fields?: string[];
	monthStart: string;
	from: string;
	to: string;
	total: { month: number; last30: number; days: RevenueDay[]; networks?: RevenueNetwork[] };
	apps: RevenueApp[];
	/** Kept days before the report's first day, since historyFrom, per app. */
	older?: { date: string; name: string; revenue: number; networks?: Record<string, number> }[];
	historyFrom?: string;
	cached?: boolean;
	stale?: string;
	staleWhy?: string;
}

export type PurchaseKind = 'real' | 'unchecked' | 'tester' | 'promo' | 'dev' | 'beta';
export interface Purchase { at: string; app: string; item: string; store: string; later: boolean; kind: PurchaseKind; buyer: number | null; tx?: string }
export function onePerTransaction<P extends { at: string; app: string; tx?: string }>(list: P[], seen?: Set<string>): P[];
export interface Purchases { generatedAt: string; from: string; purchases: Purchase[]; counted: number; buyers: number; errors: string[]; cached?: boolean; reading?: boolean; /** Kept days before the 30 days, since historyFrom. */ older?: Purchase[]; historyFrom?: string; /** Stale copy: when it dates from (the server) or why the read failed (the page). */ stale?: string; staleWhy?: string }

export interface Cache {
	get(key: string): Promise<{ body: unknown; fetchedAt: string } | null> | { body: unknown; fetchedAt: string } | null;
	put(key: string, body: unknown): Promise<unknown> | unknown;
	/** A mark one caller at a time holds (the month's reading). */
	claim?(key: string, ms: number): Promise<string | null>;
	free?(key: string, mine: string): Promise<unknown>;
}

/** admin_stats_cache through a Supabase client; a failed read throws. */
export function tableCache(db: unknown): Cache;

export interface StatsEnv {
	UMAMI_URL?: string;
	UMAMI_USER?: string;
	UMAMI_PASSWORD?: string;
	PROMO_ADMIN_USER_ID?: string;
	PROMO_ADMIN_EMAIL?: string;
	LEVELPLAY_SECRET_KEY?: string;
	LEVELPLAY_REFRESH_TOKEN?: string;
	PLAY_REPORTS_KEY?: string;
	PLAY_REPORTS_BUCKET?: string;
}

export const CACHE_MINUTES: number;
export const REFRESH_MIN_MINUTES: number;
export const CACHE_KEY: string;
export const PERIODS: { d1: number; d7: number; d28: number };
export const TIMEZONE: string;

export function num(v: unknown): number;
export function readStats(raw: unknown): Stats;
export function readCounts(raw: unknown): Count[];
export function tapRates(shows: Count[], taps: Count[]): AdRate[];
export function readHosts(counts: Count[]): Host[];
export function osPlatform(os: string): ConsentPlatform | null;
export const OUTCOME_PAGE: number;
export const OUTCOME_PAGES: number;
export function outcomeOf(result: unknown): Exclude<Outcome, 'mixed'>;
export const NO_CANCEL: Record<string, { sign_in?: string; iap_result?: string }>;
export function baseVersion(v: unknown): string | null;
export function versionAtMost(a: string, b: string): boolean;
export const ONLINE_PATH: string;
/** versions: newest first; total: match_start's whole « online » count, null when unread. */
export interface OnlineMatches { versions: Count[]; total: number | null }
/** One Paris day's games; null when that day's read failed. starts: the duel starts Umami counted. */
export interface GameDay { day: string; games: number | null; starts?: number | null }
/** An app's games per day over 28 days, oldest first: duels from Umami (each mode with its starts per game), or the
 *  rows of its own table (app: its key). */
/** One level of a world over the funnel's days: level_start, and level_end won or lost. */
export interface FunnelLevel { level: number; starts: number; won: number; lost: number }
/** A world (level_start's mode) of numbered levels; partial when Umami cut its values at 100. */
export interface FunnelWorld { mode: string; starts: number; partial: boolean; ends: boolean; levels: FunnelLevel[] }
/** A land's launches by the highest level won (app_open's max_mode and max_level). */
export interface ReachLand { mode: string; opens: number; partial: boolean; levels: { level: number; count: number }[] }
/** Null: not read; empty: the app does not send it yet. */
export interface LevelFunnel { days: number; worlds: FunnelWorld[]; reach?: ReachLand[] | null; visits?: { levels: number; count: number }[] | null }
export interface GameDays { source: 'umami' | 'db'; /** 'scan': scans, not games (Pétanque Scan). */ unit?: 'scan'; app?: string; modes?: { mode: string; startsPerGame: number }[]; days: GameDay[] }
/** total and each platform's versions: newest first. allBuilds: Umami ignored the host filter, test builds counted. */
export interface AppVersions { days: number; total: Count[]; platforms: { platform: ConsentPlatform; versions: Count[] }[] | null; allBuilds: boolean }
export function storeVersions(counts: Count[] | null): Count[];
export function readVersions(
	values: (event: string, property: string, filters?: Record<string, string>) => Promise<Count[] | null>,
	osVisitors: Count[] | null,
	hosts: Count[] | null,
	domain: string,
	errors: string[],
	days?: number,
): Promise<AppVersions | null>;
export function onlineMatches(byVersion: Count[] | null, modes: Count[] | null, errors: string[]): OnlineMatches | null;
export function buildOf(hostname: string | undefined, appVersion?: string): 'store' | 'dev' | 'beta' | '?';
export function readOutcomes(
	u: { get: (path: string) => Promise<unknown> },
	id: string,
	range: { startAt: number; endAt: number },
	event: string,
	keyProp: string,
	opts?: { noCancelUpTo?: string },
): Promise<Outcomes>;
export interface OutcomeTally {
	rows: { key: string; outcome: string; reason: string; platform: string; build: string; version: string; count: number; again: number }[];
	read: number;
	total: number;
	partial: boolean;
}
export function readOutcomeTally(
	u: { get: (path: string) => Promise<unknown> },
	id: string,
	range: { startAt: number; endAt: number },
	event: string,
	keyProp: string,
	opts?: { noCancelUpTo?: string },
): Promise<OutcomeTally>;
export function outcomesFrom(tallies: OutcomeTally[]): Outcomes;
export const OUTCOME_DAYS: number;
export const HISTORY_FROM: string;
export function purchasesWithHistory(env: StatsEnv, fetchFn: typeof fetch, now: Date, cache: Cache, read?: (env: StatsEnv, fetchFn: typeof fetch, now: Date, opts: { since?: number }) => Promise<Purchases>): Promise<Purchases>;
export const PART_SPREAD_MINUTES: number;
export function partSpread(id: string): number;
export const WALL_MS: number;
export const LATE_TRIES: number;
export const LATE_WAIT_MINUTES: number;
export const WALL_MARGIN_MS: number;
export function wallLeft(t?: number, boot?: number): number;
export function dueIn(t?: number, boot?: number): number;
export function failureCause(error: unknown, detail?: unknown): string;
export function readOutcomesByDay(
	u: { get: (path: string) => Promise<unknown> },
	id: string,
	end: number,
	event: string,
	keyProp: string,
	opts: { noCancelUpTo?: string },
	dayPart: (name: string, run: (errors: string[]) => Promise<unknown>) => Promise<{ value: unknown; errors: string[] }>,
	errors: string[],
): Promise<Outcomes | null>;
export function readConsent(
	values: (event: string, property: string, filters?: Record<string, string>) => Promise<Count[] | null>,
	osVisitors: Count[] | null,
	errors: string[],
	hosts?: Count[] | null,
	app?: string,
): Promise<Consent | null>;
export const UMAMI_AT_ONCE: number;
export function lane(max: number): <T>(work: () => Promise<T>) => Promise<T>;
export function umami(base: string, fetchFn: typeof fetch): {
	login(username: string, password: string): Promise<void>;
	get(path: string): Promise<unknown>;
	post(path: string, body: unknown): Promise<unknown>;
};
export type Part = <T>(name: string, run: (errors: string[]) => Promise<T> | T, minutes?: number) => Promise<{ value: T; errors: string[] }>;
export const plainPart: Part;
export function appStats(u: ReturnType<typeof umami>, site: { id: string; name?: string; domain?: string }, now: Date, part?: Part, opts?: { until?: number; late?: (work: Promise<unknown>) => void }): Promise<AppStats>;
/** `u` asking the stats server's daily totals first (TOTALS_URL, TOTALS_KEY), Umami for the rest. */
export function withTotals<T extends { get(path: string): Promise<unknown> }>(u: T, env: Record<string, string | undefined>, fetchFn: typeof fetch, log?: (line: string) => void): T;
export const TOTALS_TIMEOUT_MS: number;
export function umamiSites(env: StatsEnv, fetchFn: typeof fetch): Promise<{ u: ReturnType<typeof umami>; sites: { id: string; name?: string; domain?: string }[] }>;
export function cacheSlot(key: string): string;
export const APP_KEY: string;
export const OVERVIEW_BUDGET_MS: number;
export const PART_KEY: string;
export const PAST_DAY_MINUTES: number;
export const PART_MINUTES: number;
export const OUTCOME_BATCH: number;
export function overview(env: StatsEnv, fetchFn: typeof fetch, now: Date, opts?: {
	fromCache?: (key: string, minutes?: number, fixed?: boolean) => Promise<unknown> | unknown;
	save?: (key: string, body: unknown) => Promise<void> | void;
	defer?: (work: Promise<unknown>) => void;
	budgetMs?: number;
	log?: (line: string) => void;
}): Promise<Overview>;
export function projectApi(u: ReturnType<typeof umami>, websiteId: string): ProjectApi;
export const VERSION_DAYS: number[];
export const VERSIONS_KEY: string;
export interface VersionFigures { generatedAt: string; days: number; versions: AppVersions | null; errors: string[]; cached?: boolean; reading?: boolean; /** The last copy, and when it was read: the new reading failed. */ stale?: string }
export function versionFigures(env: StatsEnv, fetchFn: typeof fetch, now: Date, siteId: string, days: number): Promise<VersionFigures | null>;
export function retentionFigures(env: StatsEnv, fetchFn: typeof fetch, now: Date, siteId: string, store: RetentionStore, opts?: { until?: number; clock?: () => number }): Promise<RetentionDays | null>;
export function leaguesOf(env: StatsEnv, fetchFn: typeof fetch, now: Date, siteId: string, days: number, opts?: { until?: number; clock?: () => number }): Promise<LeagueFigures | null>;
export function projectFigures(env: StatsEnv, fetchFn: typeof fetch, now: Date, siteId: string, cache?: Cache): Promise<ProjectStats | null>;
export const BOARD_FIELDS: string[];
export function readBoard(rows: unknown, now: Date): Board;
export const LEVELPLAY: string;
export const REVENUE_KEY: string;
export const REVENUE_CACHE_MINUTES: number;
export const PURCHASES_CACHE_MINUTES: number;
export const CAMPAIGN_DAYS_KEY: string;
export function campaignStats(env: StatsEnv, fetchFn: typeof fetch, now: Date, cache?: Cache): Promise<import('./campaigns.d.mts').Campaigns>;
export const REVENUE_DAYS: number;
export function revenueRange(now: Date): { today: string; monthStart: string; from30: string; startDate: string };
export function readRevenueRow(row: unknown): { date: string; key: string; name: string; platform: string; network: string; format: string; revenue: number; impressions: number } | null;
export function adFormat(v: unknown): string;
export const NETWORK_NAMES: Record<string, string>;
export function revenueSummary(rows: unknown[], now: Date): Revenue;
export function levelPlayRows(env: StatsEnv, fetchFn: typeof fetch, now: Date, opts?: { since?: string }): Promise<unknown[]>;
export const PURCHASES_KEY: string;
export const PURCHASES_DAYS: number;
export const COUNTED: Set<string>;
export function purchaseKind(props: Map<string, string>, hostname?: string): PurchaseKind;
export function readPurchase(entry: unknown, app: string): (Omit<Purchase, 'buyer'> & { props: Map<string, string> }) | null;
export function revenueWithHistory(env: StatsEnv, fetchFn: typeof fetch, now: Date, cache: Cache, read?: (env: StatsEnv, fetchFn: typeof fetch, now: Date, opts: { since?: string }) => Promise<unknown[]>): Promise<Revenue>;
export function recentPurchases(env: StatsEnv, fetchFn: typeof fetch, now: Date, opts?: { since?: number }): Promise<Purchases>;
/** One app's count of people there right now: app-presence's phones (6 min) or Umami's active visitors (5 min). */
export interface LiveApp { name: string; live: number | null; source: 'presence' | 'umami'; minutes: number; umami?: number | null }
export interface Live { generatedAt: string; apps: LiveApp[]; errors: string[]; cached?: boolean }
export const LIVE_KEY: string;
export const LIVE_CACHE_MINUTES: number;
export const PRESENCE_APPS: Record<string, string>;
export const PRESENCE_MODE_URLS: Record<string, string>;
export function lobbyApps(fetchFn: typeof fetch): Promise<Set<string>>;
export function readActive(raw: unknown): number;
export function liveCounts(env: StatsEnv, fetchFn: typeof fetch, presence: { counts(): Promise<{ app: string; online: number }[]> } | undefined, now: Date): Promise<Live>;
/** A database filter: [operator, column, value]; a value { ago: days } is a date that many days before now. */
export type DbFilter = ['eq' | 'gte' | 'lt', string, unknown];
export interface DbFigureSpec { app: string; key: string; label: string; sub: string; table: string | string[]; where: DbFilter[]; warn?: boolean; sum?: string }
export interface DbFigure { key: string; label: string; sub: string; value: number | null; warn: boolean }
export interface DbApp { app: string; figures: DbFigure[] }
export interface DbSize { bytes: number; limit: number; warn: boolean }
export interface DbFigures { generatedAt: string; apps: DbApp[]; gameDays?: GameDays[]; size?: DbSize | null; errors: string[]; cached?: boolean }
export interface DbReader { count(table: string, where: DbFilter[]): Promise<number>; sum(table: string, column: string, where: DbFilter[]): Promise<number>; size?(): Promise<number> }
export const DB_LIMIT_BYTES: number;
export const DB_WARN_BYTES: number;
export const DB_KEY: string;
export const DB_CACHE_MINUTES: number;
export const DB_FIGURES: DbFigureSpec[];
export function dbWhere(where: DbFilter[], now: Date): DbFilter[];
export function dbFigures(reader: DbReader, now: Date): Promise<DbFigures>;
export { adminJwtLook, authStatus, isAdminUser } from './adminAuth.d.mts';
export function statsHandler(deps: {
	env: StatsEnv;
	isAdmin: (req: Request) => Promise<boolean>;
	cache: Cache;
	board?: { list(): Promise<BoardRow[]> };
	presence?: { counts(): Promise<{ app: string; online: number }[]> };
	tables?: DbReader;
	totals?: (from: string, to: string) => Promise<import('./months.d.mts').DayTotals>;
	ranks?: { save(rows: RankRow[]): Promise<void>; since(day: string): Promise<RankRow[]> };
	fetch?: typeof fetch;
	now?: () => Date;
	ranksOptions?: { gapMs?: number; playGapMs?: number };
	defer?: (work: Promise<unknown>) => void;
	overviewBudgetMs?: number;
	log?: (line: string) => void;
}): ((req: Request) => Promise<Response>) & { /** The actions not answered yet. */ running(): string[] };
