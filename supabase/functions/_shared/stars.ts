// Dragon's Gems' stars: one entry per level, 0 to 3.

/** The phone keeps as many levels (Progress.MostLevelsKept); the game has 1500 since 1.3.0. */
export const MOST_LEVELS = 10_000;

/** A star chest every 30 stars (Core/Daily.cs StarChest): 150 for 1.3.0's 1500 levels, 75 cut them off. */
export const MOST_STAR_CHESTS = MOST_LEVELS * 3 / 30;

const star = (v: unknown): number =>
	Math.min(3, Math.max(0, typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0));

/** Stars never go down in the game: each level keeps the best of the stored and the incoming copy, so an older
 *  phone that cuts its list (1.2.x keeps 750) never erases the levels past it. */
export function mergeStars(stored: unknown, incoming: unknown): number[] {
	const a = Array.isArray(stored) ? stored.slice(0, MOST_LEVELS) : [];
	const b = Array.isArray(incoming) ? incoming.slice(0, MOST_LEVELS) : [];
	return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => Math.max(star(a[i]), star(b[i])));
}
