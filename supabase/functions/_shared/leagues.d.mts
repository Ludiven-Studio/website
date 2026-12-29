import type { Count } from './statsAdmin.d.mts';

export type LeagueFormat = 1 | 2 | 3;
/** One format's ladder. wins: each cup's wins (replays too), 0 the Débutant Bronze, 27 the Professionnel Platine.
 *  passed: its wins and the skips over it (cup_skip, from 1.0.41); missing in an older copy. least, most: the bounds of the players past each of GATES. partial: least comes from a part of the wins. */
export interface LeagueLadder { players: LeagueFormat; wins: number[]; passed?: number[]; least: number[]; most: number[]; partial: boolean }
export interface LeagueFigures {
	generatedAt: string;
	id: string;
	/** The period asked; 0 is everything. */
	days: number;
	from: string;
	/** Everything since the first version with events: only then do the new phones make a base. */
	all: boolean;
	/** New phones of the period, null when not read. */
	phones: number | null;
	formats: LeagueLadder[];
	errors: string[];
	cached?: boolean;
	stale?: string;
}
export interface LeagueApi {
	values(event: string, property: string, startAt: number, endAt: number, filters?: Record<string, string>): Promise<Count[]>;
	events(event: string, startAt: number, endAt: number, filters: Record<string, string>, page: number, pageSize: number): Promise<{ data?: unknown; count?: unknown }>;
}
export const LEAGUES_KEY: string;
export const LEAGUES_CACHE_MINUTES: number;
export const LEAGUES_FROM: string;
export const LEAGUE_PERIODS: number[];
export const LEAGUE_FORMATS: LeagueFormat[];
export const CUPS: number;
export const GATES: number[];
export const PHONE_PAGE: number;
export const PHONE_PAGES: number;
export function hasLeagues(site: { name?: string; domain?: string } | null | undefined): boolean;
export function phoneOf(event: unknown): string | null;
export function mostPast(passed: number[], gate: number, ever?: number[]): number;
export function leagueFigures(api: LeagueApi, site: { id: string | number }, now: Date, days: number, opts?: { until?: number; clock?: () => number }): Promise<LeagueFigures>;
