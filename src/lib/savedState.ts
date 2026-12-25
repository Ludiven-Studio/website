// A daily's saved board, checked before it is shown. A board cut short, edited by hand or saved by an
// older page used to crash the game, and to crash it again at each visit until the next day.

/** Does `v` look like `like`? A number is finite, a list has the same length and the same kind of items
 *  (an empty list in `like` takes any list), an object has at least the same fields, and a null in `like`
 *  (an empty cell) takes any plain value. */
export function sameShape(v: unknown, like: unknown): boolean {
	if (like === null) return v === null || (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' || typeof v === 'boolean');
	if (Array.isArray(like)) {
		return Array.isArray(v) && (like.length === 0 || (v.length === like.length && like.every((l, i) => sameShape(v[i], l))));
	}
	if (typeof like === 'object') {
		return !!v && typeof v === 'object' && !Array.isArray(v)
			&& Object.entries(like as object).every(([k, l]) => sameShape((v as Record<string, unknown>)[k], l));
	}
	return typeof v === typeof like && (typeof v !== 'number' || Number.isFinite(v));
}

/** The saved state when it has the shape of `fresh` and passes the game's own test, else `fresh`: the board
 *  starts over, the attempt and its chrono stay. */
export function restore<T>(saved: unknown, fresh: T, fits: (s: T) => boolean = () => true): T {
	try {
		return sameShape(saved, fresh) && fits(saved as T) ? (saved as T) : fresh;
	} catch {
		return fresh;
	}
}

/** A whole number in [min, max[: an index read from a save. */
export const isIndex = (v: unknown, max: number, min = 0): boolean => Number.isInteger(v) && (v as number) >= min && (v as number) < max;
