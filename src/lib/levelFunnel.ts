// The Progression card's rows: per level, the win rate, the share of its winners who do not win the next level, and
// the levels where either stands out from the world's other levels.
import type { FunnelLevel, FunnelWorld } from './statsAdmin';

/** A level is judged from this many finished tries (or winners, for the drop). */
export const MIN_SAMPLE = 20;
// A level stands out above the world's median by twice the median deviation, and at least by these.
const DROP_MARGIN = 0.1;
const LOSS_MARGIN = 0.15;

export type LevelFlag = 'drop' | 'loss';
export interface LevelRow extends FunnelLevel {
	ends: number;
	/** Started and never finished: the player quit mid-level, or the app was closed. */
	quits: number;
	winRate: number | null;
	lossRate: number | null;
	/** Winners of this level who did not win the next one, from 0; null without the next level or enough winners. */
	drop: number | null;
	flags: LevelFlag[];
}

export const WORLD_NAMES: Record<string, string> = {
	map: 'Carte', night: 'Nuit', depths: 'Profondeurs', isles: 'Îles', sky: 'Ciel', volcano: 'Volcan',
};
export const worldName = (mode: string): string => WORLD_NAMES[mode] ?? mode;

function median(xs: number[]): number {
	const s = [...xs].sort((a, b) => a - b);
	const m = s.length >> 1;
	return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The threshold above which a value stands out among `xs`; null with too few values to say. */
export function outlierAbove(xs: number[], margin: number): number | null {
	if (xs.length < 5) return null;
	const m = median(xs);
	const mad = median(xs.map((x) => Math.abs(x - m)));
	return m + Math.max(margin, 2 * mad);
}

export function levelRows(world: FunnelWorld): LevelRow[] {
	const byLevel = new Map(world.levels.map((l) => [l.level, l]));
	const rows = world.levels.map((l) => {
		const ends = l.won + l.lost;
		const next = byLevel.get(l.level + 1);
		const judged = world.ends && ends >= MIN_SAMPLE;
		return {
			...l,
			ends,
			quits: Math.max(0, l.starts - ends),
			winRate: world.ends && ends > 0 ? l.won / ends : null,
			lossRate: judged ? l.lost / ends : null,
			// Replays of a won level for its stars can make the next level's winners outnumber this one's.
			drop: world.ends && next && l.won >= MIN_SAMPLE ? Math.max(0, 1 - next.won / l.won) : null,
			flags: [] as LevelFlag[],
		};
	});
	const dropAt = outlierAbove(rows.flatMap((r) => (r.drop === null ? [] : [r.drop])), DROP_MARGIN);
	const lossAt = outlierAbove(rows.flatMap((r) => (r.lossRate === null ? [] : [r.lossRate])), LOSS_MARGIN);
	for (const r of rows) {
		if (dropAt !== null && r.drop !== null && r.drop > dropAt) r.flags.push('drop');
		if (lossAt !== null && r.lossRate !== null && r.lossRate > lossAt) r.flags.push('loss');
	}
	return rows;
}

/** The value at quantile q (0 to 1) of a distribution of counts, sorted by value; null when empty. */
export function quantile(dist: { value: number; count: number }[], q: number): number | null {
	const total = dist.reduce((n, d) => n + d.count, 0);
	if (!total) return null;
	let seen = 0;
	for (const d of dist) {
		seen += d.count;
		if (seen >= q * total) return d.value;
	}
	return dist[dist.length - 1].value;
}

/** Visits by levels finished, one bar per count up to `cap`, the rest in a last « cap+ » bar. */
export function visitBars(visits: { levels: number; count: number }[], cap = 20): { key: string; label: string; count: number }[] {
	const bars = new Map<number, number>();
	for (const v of visits) bars.set(Math.min(v.levels, cap), (bars.get(Math.min(v.levels, cap)) ?? 0) + v.count);
	const top = Math.max(0, ...bars.keys());
	return Array.from({ length: top }, (_, i) => i + 1).map((n) => ({ key: String(n), label: n === cap ? `${cap} et plus` : String(n), count: bars.get(n) ?? 0 }));
}
