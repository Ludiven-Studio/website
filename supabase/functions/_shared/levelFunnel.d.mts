import type { Count, LevelFunnel } from './statsAdmin.d.mts';

export const FUNNEL_DAYS: number;
export const FUNNEL_MIN_STARTS: number;
export const FUNNEL_MAX_MODES: number;
export const VALUES_LIMIT: number;
export function levelFunnel(
	values: (event: string, property: string, startAt: number, endAt: number, filters?: Record<string, string>) => Promise<Count[]> | Count[],
	now: Date,
	errors: string[],
): Promise<LevelFunnel | null>;
