// The saved progress and the ?niveau= parameter, read so that a cut, old or hand-edited value never breaks the page.

export interface Saved {
	done: Record<number, { best: number; stars: number }>;
	rated?: boolean;
	mute?: boolean;
}

/** The progress in raw (the stored text) for a set of `levels`: entries that do not fit the set are dropped. */
export function readSaved(raw: string | null, levels: number): Saved {
	const out: Saved = { done: {} };
	let s: unknown;
	try {
		s = JSON.parse(raw ?? '');
	} catch {
		return out;
	}
	if (!s || typeof s !== 'object') return out;
	const o = s as Record<string, unknown>;
	if (o.done && typeof o.done === 'object') {
		for (const [k, v] of Object.entries(o.done as Record<string, unknown>)) {
			const i = Number(k);
			if (!Number.isInteger(i) || String(i) !== k || i < 0 || i >= levels || !v || typeof v !== 'object') continue;
			const { best, stars } = v as { best?: unknown; stars?: unknown };
			if (typeof best !== 'number' || !Number.isInteger(best) || best < 1) continue;
			if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 3) continue;
			out.done[i] = { best, stars };
		}
	}
	if (o.rated === true) out.rated = true;
	if (o.mute === true) out.mute = true;
	return out;
}

/** The level ?niveau= asks for, counted from 0; -1 when it is missing, not a whole number or not in the set. */
export function levelParam(search: string, levels: number): number {
	const v = new URLSearchParams(search).get('niveau');
	if (v === null || !/^\d+$/.test(v.trim())) return -1;
	const n = Number(v);
	return n >= 1 && n <= levels ? n - 1 : -1;
}

/** Folds `other` (another tab's progress, read from storage) into `mine`: each level keeps its best moves and most stars. */
export function mergeSaved(mine: Saved, other: Saved): Saved {
	for (const [k, d] of Object.entries(other.done)) {
		const i = Number(k);
		const m = mine.done[i];
		mine.done[i] = m ? { best: Math.min(m.best, d.best), stars: Math.max(m.stars, d.stars) } : d;
	}
	if (other.rated) mine.rated = true;
	return mine;
}
