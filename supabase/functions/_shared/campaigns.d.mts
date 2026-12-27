// Types of campaigns.mjs, for the site's TypeScript and the function's Deno check.

interface Count { key: string; count: number }

export interface Campaign {
	id: string;
	name: string;
	app: string;
	/** The app's Umami website domain (its store bundle id), for its new players. */
	appDomain?: string;
	source: string;
	campaign: string;
	ads: string[];
	start: string;
	end: string;
	dailySpend: number;
	currency: string;
}
/** New players (app_open first=yes) per platform. */
export interface Players { android: number; ios: number }
/** One Paris day: visits per ad (and « other »), store taps per store and per ad, the day's spend, the app's new
 *  players (null when not read); read is false when Umami refused visits or taps (then named in errors). */
export interface CampaignDay {
	day: string;
	visits: Record<string, number>;
	taps: { play: number; appstore: number };
	tapsByAd: Record<string, number>;
	spend: number;
	players: Players | null;
	read: boolean;
}
/** playersBefore: the daily average of new players over the PLAYERS_BEFORE_DAYS days before the start. */
export interface CampaignStats extends Omit<Campaign, 'appDomain'> { budget: number; playersBefore: Players | null; days: CampaignDay[] }
type Values = (event: string, property: string, startAt: number, endAt: number, filters?: Record<string, string>) => Promise<Count[]>;
export interface AppReader { values: Values; platforms: Record<string, string[]> }
/** A download page read by source. */
export interface Landing { app: string; name: string; paths: string[]; start: string; newPage: string | null }
export interface SourceCell { visits: number; taps: number; os: Record<string, { visits: number; taps: number }> }
/** One Paris day of a download page. detailed: from dl_visit, every source with its systems; else the ad and
 *  « rest » (the page's views and taps minus the ad's). read is false when Umami refused a count. */
export interface LandingDay { day: string; detailed: boolean; views: number | null; sources: Record<string, SourceCell>; read: boolean }
export interface LandingStats extends Landing { days: LandingDay[] }
export interface Campaigns { generatedAt: string; campaigns: CampaignStats[]; landings?: LandingStats[]; errors: string[]; cached?: boolean; reading?: boolean }

export const CAMPAIGNS_KEY: string;
export const CAMPAIGNS_CACHE_MINUTES: number;
export const SITE_WEBSITE_ID: string;
export const CAMPAIGNS: Campaign[];
export const PLAYERS_BEFORE_DAYS: number;
export const PLATFORMS: string[];
export const LANDINGS: Landing[];
export const SOURCES: string[];
export const DEVICE_OS: string[];
export function sourceGroup(src: string, campaigns?: Campaign[]): string;
export function landingDay(
	l: Landing,
	day: string,
	reads: { dl: Count[] | null; dlTaps: Count[] | null; views: number | null; pageTaps: number | null; ad: { visits: number; taps: number } | null },
	campaigns?: Campaign[],
): LandingDay;
export function readLandings(
	values: Values,
	pageViews: (startAt: number, endAt: number) => Promise<Count[]>,
	now: number,
	campaignRows: CampaignStats[],
	fail: (what: string, e: unknown) => null,
	landings?: Landing[],
	campaigns?: Campaign[],
): Promise<LandingStats[]>;
export function parisDay(ms: number): string;
export function parisMidnight(day: string): number;
export function campaignDays(c: Campaign, now: number): string[];
export function campaignDay(c: Campaign, day: string, visits: Count[] | null, taps: Count[] | null): Omit<CampaignDay, 'read' | 'players'>;
export function readCampaigns(
	values: (event: string, property: string, startAt: number, endAt: number) => Promise<Count[]>,
	now: number,
	campaigns?: Campaign[],
	appReader?: ((c: Campaign) => Promise<AppReader | null>) | null,
	pageViews?: ((startAt: number, endAt: number) => Promise<Count[]>) | null,
	landings?: Landing[],
): Promise<Campaigns>;
export function umamiValues(u: { get: (path: string) => Promise<unknown> }, readCounts: (raw: unknown) => Count[], websiteId?: string): Values;
