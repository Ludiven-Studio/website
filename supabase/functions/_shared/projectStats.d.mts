import type { Count } from './statsAdmin.d.mts';

export const PROJECT_KEY: string;
export const PROJECT_CACHE_MINUTES: number;
export const PROJECT_DAYS_KEY: string;
export const TOP_SCREENS: number;
export interface SoloEvent { event: string; mode?: string; label: string }
export const SOLO_GAMES: { match: RegExp; events: SoloEvent[] }[];
export function soloSpec(name: string, domain: string): SoloEvent[] | null;
export function seriesDay(t: unknown): string | null;
export function seriesByDay(rows: unknown, event: string): Map<string, number>;
export interface RewardedFunnel { offered: number; started: number; rewarded: number; taps: number }
export function rewardedFunnel(offers: Count[] | null, formats: Count[] | null, results: Count[] | null): RewardedFunnel | null;
export interface ProjectApi {
	series(event: string, filters: Record<string, string>, startAt: number, endAt: number): Promise<unknown>;
	sessions(startAt: number, endAt: number): Promise<{ visits: number; visitors: number; until?: string }>;
	stats(startAt: number, endAt: number): Promise<{ visits: number; pageviews: number; totaltime: number }>;
	paths(startAt: number, endAt: number, limit: number): Promise<Count[]>;
	values(event: string, property: string, startAt: number, endAt: number): Promise<Count[]>;
}
export interface ProjectDays { get(): Promise<{ days?: Record<string, { visits: number; visitors: number }> } | null | undefined>; put(body: unknown): Promise<unknown> }
/** Null parts: the app does not send it, or a read failed (then an error line says which). */
export interface ProjectStats {
	generatedAt: string;
	id: string;
	days: number;
	soloGames: { events: { event: string; mode: string | null; label: string; total: number }[]; days: { day: string; games: number }[] } | null;
	newPlayers: { day: string; count: number }[] | null;
	/** A day Umami refused has null figures. */
	visits: { day: string; visits: number | null; visitors: number | null }[] | null;
	visitTime: { seconds: number; visits: number } | null;
	screens: Count[] | null;
	rewarded: RewardedFunnel | null;
	errors: string[];
	cached?: boolean;
	reading?: boolean;
	/** The last copy, and when it was read: the new reading failed. */
	stale?: string;
}
export function projectStats(api: ProjectApi, site: { id: string | number; name?: string; domain?: string }, now: Date, store?: ProjectDays): Promise<ProjectStats>;
