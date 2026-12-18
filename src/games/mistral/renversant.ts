// Renversant's levels and daily: the 32×32 pictures under the classique rule.

import type { LevelPlan, LevelResult } from '../../lib/progression';
import { bigLevels } from './big';
import { orderOf } from './daily';
import { starsFor } from './levels';
import { mirror, type Picture } from './picture';

export { dailyNumber } from './daily';

export const GAME_ID = 'renversant';

/** The pictures, easiest first: by the moves of a player who always blows the most cubes, which grows with both the
 *  picture's length and how much thinking beats that habit; then by par. */
export const PICTURES: Picture[] = bigLevels('classique')
	.sort((a, b) => a.greedy - b.greedy || a.par - b.par)
	.map(({ title, rows, par, sol }) => ({ title, rows, par, sol }));

const at = (level: number): Picture => PICTURES[Math.max(1, Math.min(PICTURES.length, level)) - 1];

export const renversantLevels: LevelPlan<Picture> = {
	count: PICTURES.length,
	// Fewer moves is better, like a time.
	metric: 'time',
	config: at,
	stars(level: number, r: LevelResult): 0 | 1 | 2 | 3 {
		return r.won ? (starsFor(r.score, at(level).par) as 1 | 2 | 3) : 0;
	},
	starHint(level: number) {
		const par = at(level).par;
		return { two: `≤ ${par + 2} coups`, three: `≤ ${par} coups` };
	},
};

/** The daily's three pools, by the weekday's tier (0 Mon-Tue, 1 Wed-Fri, 2 weekend): a third of the pictures each. */
export function dailyPools(): Picture[][] {
	const n = PICTURES.length;
	return [0, 1, 2].map((t) => PICTURES.slice(Math.round((t * n) / 3), Math.round(((t + 1) * n) / 3)));
}

/** The day's picture, seen in a mirror so it is not the level's own; each pool is walked in one shuffled order, so no
 *  picture comes back before its whole pool has been played. */
export function dailyPicture(tier: number, nth: number): Picture {
	const pools = dailyPools();
	const pool = pools[Math.max(0, Math.min(pools.length - 1, tier))];
	const o = orderOf(pool.length, tier + 0x10);
	return mirror(pool[o[((nth % o.length) + o.length) % o.length]]);
}

/** A picture for free play: any of them, mirrored or not. */
export function freePicture(rand: () => number = Math.random): Picture {
	const p = PICTURES[Math.floor(rand() * PICTURES.length)];
	return rand() < 0.5 ? mirror(p) : p;
}
