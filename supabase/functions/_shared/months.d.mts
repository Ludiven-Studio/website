// Types of months.mjs, for the site's TypeScript and the function's Deno check.
import type { Count } from './statsAdmin.d.mts';
import type { ReviewStore } from './storeReviews.d.mts';
import type { DbFilter } from './statsAdmin.d.mts';

export type ByDay = Record<string, number>;
/** A total read elsewhere and written by hand, with where it comes from and when it was read. app: a project's key, or null. */
export interface GivenTotal { app: string | null; key: string; label: string; value: number; from: string; to: string; source: string; readAt: string }
/** One app over the month; null: not read, or the app does not send it. visitors28: the month's last 28 days. */
export interface MonthApp {
	id: string; name: string; domain: string; website?: boolean;
	visitors: number | null; visits: number | null; visitors28: number | null; views: number | null;
	/** First launches. before: the month before, from the first day that has any. */
	fresh: { total: number; byDay: ByDay; before: { total: number; from: string } | null } | null;
	games: { total: number; unit: 'game' | 'scan'; parts: { label: string; count: number }[]; byDay: ByDay } | null;
	versions: { version: string; launches: number }[] | null;
	before: { visitors28: number | null; games: number | null } | null;
}
export interface KeptRating { app: string; store: ReviewStore; live: boolean; average: number | null; count: number }
/** Last copies of what no source keeps, each with the time it was read. */
export interface NearEnd {
	ratings: { at: string; apps: { app: string; name: string; stores: KeptRating[] }[] } | null;
	quotas: { at: string; body: unknown } | null;
	rates: { at: string; perEur: Record<string, number> } | null;
}
export interface DayTotals { rows: { day: string; what: string; n: number }[]; /** Each count's first day. */ since: Record<string, string> }
export interface MonthFigures {
	generatedAt: string; month: string; from: string; to: string; days: number;
	/** The last day the whole month can still be read from Umami. */
	readUntil: string;
	complete: boolean;
	/** Umami's detail was already going when it was read: visitors and games are missing for good. */
	late: boolean;
	/** Questions are left: ask again. reading: another call is at it. */
	pending: boolean; reading: boolean; error: string | null;
	/** Stopped from the page: nothing is read until it says to go on. */
	stopped?: boolean;
	apps: MonthApp[];
	db: { app: string; count: number; before: number }[];
	near: NearEnd | null;
	given: GivenTotal[];
	totals?: DayTotals | null;
}
export interface MonthState {
	month: string; startedAt: string; readAt: string | null; complete: boolean; late?: boolean;
	apps: Record<string, { name: string; domain: string; done: Record<string, unknown> }>;
	db: Record<string, { count: number; before: number }>;
	near: NearEnd | null;
	/** The questions refused the last time they were asked: after the others. */
	failed?: string[];
}
export interface MonthRange { month: string; start: number; end: number; first: string; last: string; days: number; /** The first of its last 28 days. */ start28: number }
export interface MonthApi {
	events(startAt: number, endAt: number): Promise<Count[]>;
	sessions(startAt: number, endAt: number): Promise<{ visitors: number; visits: number }>;
	views(startAt: number, endAt: number): Promise<number>;
	series(event: string, filters: Record<string, string>, startAt: number, endAt: number): Promise<unknown>;
	hosts(startAt: number, endAt: number): Promise<string[]>;
	onHosts(hosts: string[], read: (filters: Record<string, string>) => Promise<Iterable<[string, number]>>): Promise<Map<string, number>>;
	versions(hosts: string[], startAt: number, endAt: number): Promise<Count[]>;
}
export const MONTHS_FROM: string;
export const UMAMI_FROM: string;
export const MONTH_KEY: string;
export const MONTH_GIVEN_KEY: string;
export const MONTH_END_KEY: string;
export const DETAIL_DAYS: number;
export const OPENS_DAYS: number;
export const QUESTION_MS: number;
export const AGAIN_MS: number;
export function monthBefore(month: string): string;
export function monthRange(month: unknown): MonthRange | null;
export function readUntil(month: string): string;
export function newVersions(month: Count[], firstDay: Count[]): { version: string; launches: number }[] | null;
export function monthState(month: string, now: Date, kept: MonthState | null): { range: MonthRange; over: boolean; detail: boolean; state: MonthState };
export function readMonth(o: {
	state: MonthState; range: MonthRange; detail: boolean; sites: { id: string; name?: string; domain?: string }[]; websiteId: string; apiOf: (site: { id: string }) => MonthApi;
	reader?: { count(table: string, where: DbFilter[]): Promise<number> }; save: (state: MonthState) => Promise<unknown> | unknown; now: Date; until: number; clock?: () => number;
	left?: () => number; allow?: (ms: number) => void; stopped?: () => Promise<boolean>;
}): Promise<{ asked: number; pending: boolean; error: string | null; stopped?: boolean }>;
export function mergeNear(...copies: (Partial<NearEnd> | null | undefined)[]): NearEnd | null;
export function nearEnd(get: (key: string) => Promise<{ body: unknown; fetchedAt: string } | null>): Promise<NearEnd>;
export function endingMonth(now: Date): string | null;
export function nearEnough(month: string, now: Date): boolean;
export function readGiven(body: unknown): GivenTotal[];
export function monthAnswer(o: {
	state: MonthState; given: GivenTotal[]; givenBefore: GivenTotal[]; before: MonthState | null; now: Date; websiteId: string; pending?: boolean; reading?: boolean; stopped?: boolean; error?: string | null;
}): MonthFigures;
