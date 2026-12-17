import { challengeDayOrdinal } from '../../lib/day';
import { mulberry32 } from '../prng';

/** A daily board with its proven par (scripts/mistral-levels.ts, pools in defis.json). */
export interface DailyBoard {
	rows: string[];
	par: number;
	greedy: number;
	sol: string;
}

/** The first day of the daily: its number 1. Set to the day the page goes public. */
export const FIRST_DAY = '2026-12-21';

/** « Défi n° N », counted from FIRST_DAY (Paris day, like every daily on the site). */
export const dailyNumber = (d: Date = new Date()): number =>
	challengeDayOrdinal(d) - challengeDayOrdinal(new Date(`${FIRST_DAY}T12:00:00Z`)) + 1;

/** Each tier's pool walked in one fixed shuffled order: no board comes back before the whole pool has been played. */
export function orderOf(n: number, tier: number): number[] {
	const r = mulberry32(0x6d697374 + tier);
	const o = Array.from({ length: n }, (_, i) => i);
	for (let i = n - 1; i > 0; i--) {
		const j = Math.floor(r() * (i + 1));
		[o[i], o[j]] = [o[j], o[i]];
	}
	return o;
}

/** The board for draw `nth` of a tier (0 = Mon-Tue, 1 = Wed-Fri, 2 = weekend; nth = dailyTierOrdinal). */
export function pickDaily(pools: DailyBoard[][], tier: number, nth: number): DailyBoard {
	const pool = pools[Math.max(0, Math.min(pools.length - 1, tier))];
	const o = orderOf(pool.length, tier);
	return pool[o[((nth % o.length) + o.length) % o.length]];
}

/** The pools are 60 kB: fetched only when the daily opens. */
export const loadDailyPools = (): Promise<DailyBoard[][]> => import('./defis.json').then((m) => m.default as DailyBoard[][]);
