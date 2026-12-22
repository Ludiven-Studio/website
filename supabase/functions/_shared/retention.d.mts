import type { Count } from './statsAdmin.d.mts';

export type RetentionPlatform = 'android' | 'ios';
/** One platform's store builds on one Paris day. active: the `active` events by day value ("0"…"30", "31+", "old");
 *  versions: the "0" ones by app version; first: app_open's first launches; opens: every app_open by app version. */
export interface RetentionCounts { active: Record<string, number>; versions: Record<string, number>; first: number; opens: Record<string, number> }
export type RetentionRow = Partial<Record<RetentionPlatform, RetentionCounts>>;
export interface RetentionDays {
	generatedAt: string;
	id: string;
	/** The Paris day still running. */
	today: string;
	/** From the app's first event; a day not read is missing, a day without any event is {}. */
	days: Record<string, RetentionRow>;
	/** Days left to read at the next call. */
	pending: number;
	errors: string[];
	cached?: boolean;
	stale?: string;
}
export interface RetentionApi {
	series(event: string, filters: Record<string, string>, startAt: number, endAt: number): Promise<unknown>;
	values(event: string, property: string, startAt: number, endAt: number, filters?: Record<string, string>): Promise<Count[]>;
	platforms(startAt: number, endAt: number): Promise<Partial<Record<RetentionPlatform, string[]>>>;
	hosts(startAt: number, endAt: number): Promise<string[]>;
}
export interface RetentionMonth { days: Record<string, RetentionRow> }
export interface RetentionStore { get(month: string): Promise<RetentionMonth | null>; put(month: string, body: RetentionMonth): Promise<void> }
export const RETENTION_KEY: string;
export const RETENTION_MONTH_KEY: string;
export const RETENTION_CACHE_MINUTES: number;
export const RETENTION_FROM: string;
export const RETENTION_BATCH: number;
export const SETTLE_MS: number;
export function daysFrom(from: string, to: string): string[];
export function retentionDays(api: RetentionApi, site: { id: string | number }, now: Date, store: RetentionStore, opts?: { until?: number; clock?: () => number }): Promise<RetentionDays>;
