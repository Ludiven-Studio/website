// Types of campaigns.mjs, for the site's TypeScript and the function's Deno check.

interface Count { key: string; count: number }

export interface Campaign {
	id: string;
	name: string;
	app: string;
	source: string;
	campaign: string;
	ads: string[];
	start: string;
	end: string;
	dailySpend: number;
	currency: string;
}
/** One Paris day: visits per ad (and « other »), store taps per store and per ad, the day's spend; read is false
 *  when Umami refused one of the two counts (then named in errors). */
export interface CampaignDay {
	day: string;
	visits: Record<string, number>;
	taps: { play: number; appstore: number };
	tapsByAd: Record<string, number>;
	spend: number;
	read: boolean;
}
export interface CampaignStats extends Campaign { budget: number; days: CampaignDay[] }
export interface Campaigns { generatedAt: string; campaigns: CampaignStats[]; errors: string[]; cached?: boolean }

export const CAMPAIGNS_KEY: string;
export const CAMPAIGNS_CACHE_MINUTES: number;
export const SITE_WEBSITE_ID: string;
export const CAMPAIGNS: Campaign[];
export function parisDay(ms: number): string;
export function parisMidnight(day: string): number;
export function campaignDays(c: Campaign, now: number): string[];
export function campaignDay(c: Campaign, day: string, visits: Count[] | null, taps: Count[] | null): Omit<CampaignDay, 'read'>;
export function readCampaigns(
	values: (event: string, property: string, startAt: number, endAt: number) => Promise<Count[]>,
	now: number,
	campaigns?: Campaign[],
): Promise<Campaigns>;
export function umamiValues(u: { get: (path: string) => Promise<unknown> }, readCounts: (raw: unknown) => Count[], websiteId?: string): (event: string, property: string, startAt: number, endAt: number) => Promise<Count[]>;
