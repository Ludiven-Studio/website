// Renversant's levels and daily: the 32×32 pictures under the classique rule.

import { extendPlan, type LevelPlan, type LevelResult } from '../../lib/progression';
import { bigLevels } from './big';
import { orderOf } from './daily';
import EXPERT from './images-expert.json';
import { starsFor } from './levels';
import { mirror, type Picture } from './picture';

export { dailyNumber } from './daily';

export const GAME_ID = 'renversant';

/** Easiest first: by the moves of a player who always blows the most cubes, which grows with both the picture's length
 *  and how much thinking beats that habit; then by par. */
const easiestFirst = <T extends { greedy: number; par: number }>(a: T, b: T) => a.greedy - b.greedy || a.par - b.par;

/** Drawn pictures that read badly next to the pixel art (review 19-12-2026); Codex redrew the same subjects. */
const DROPPED = new Set(['chat', 'tasse', 'poisson', 'boule', 'escargot']);

/** Levels 1-100. */
export const PICTURES: Picture[] = bigLevels('classique', DROPPED)
	.sort(easiestFirst)
	.map(({ title, rows, par, sol }) => ({ title, rows, par, sol }));

/** Levels 101-200, the Expert pack's: busier pictures drawn for it, easiest first. */
export const EXPERT_PICTURES: Picture[] = [...EXPERT]
	.sort(easiestFirst)
	.map(({ title, rows, par, sol }) => ({ title, rows, par, sol }));

const at = (level: number): Picture => PICTURES[Math.max(1, Math.min(PICTURES.length, level)) - 1];

const basePlan: LevelPlan<Picture> = {
	count: PICTURES.length,
	// Fewer moves is better, like a time.
	metric: 'time',
	config: at,
	// `this.config`: past the base count, extendPlan hands the Expert picture in that way.
	stars(level: number, r: LevelResult): 0 | 1 | 2 | 3 {
		return r.won ? (starsFor(r.score, this.config(level).par) as 1 | 2 | 3) : 0;
	},
	starHint(level: number) {
		const par = this.config(level).par;
		return { two: `≤ ${par + 2} coups`, three: `≤ ${par} coups` };
	},
};

export const renversantLevels = extendPlan(GAME_ID, basePlan, {
	configExt: (_base, level) => EXPERT_PICTURES[Math.max(0, Math.min(EXPERT_PICTURES.length - 1, level - PICTURES.length - 1))],
});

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
