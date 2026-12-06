import { describe, expect, it } from 'vitest';
import { FUNNEL_DAYS, levelFunnel } from '../../supabase/functions/_shared/levelFunnel.mjs';
import { levelRows, outlierAbove, quantile, visitBars } from './levelFunnel';
import type { FunnelWorld } from './statsAdmin';

type Ev = { name: string; n: number; [prop: string]: string | number };
const NOW = new Date('2026-12-06T12:00:00Z');

/** A fake Umami event-data values endpoint over `events`, honouring epf<n>=1.eq.<prop>.<value> unless `ignore`. */
function fakeValues(events: Ev[], calls: string[], ignore = false) {
	return async (event: string, property: string, startAt: number, endAt: number, filters: Record<string, string> = {}) => {
		expect(endAt - startAt).toBe(FUNNEL_DAYS * 86_400_000);
		calls.push(`${event}.${property} ${Object.values(filters).join(' ')}`.trim());
		const conds = ignore ? [] : Object.values(filters).map((f) => f.match(/^1\.eq\.([^.]+)\.(.*)$/)!.slice(1));
		const sums = new Map<string, number>();
		for (const e of events) {
			if (e.name !== event) continue;
			if (conds.some(([p, v]) => e[p] !== v)) continue;
			const key = String(e[property]);
			sums.set(key, (sums.get(key) ?? 0) + e.n);
		}
		return [...sums].map(([key, count]) => ({ key, count }));
	};
}

const EVENTS: Ev[] = [
	{ name: 'level_start', mode: 'map', level: '1', n: 100 },
	{ name: 'level_start', mode: 'map', level: '2', n: 90 },
	{ name: 'level_start', mode: 'night', level: '1', n: 30 },
	{ name: 'level_start', mode: 'daily', level: 'easy', n: 40 },
	{ name: 'level_start', mode: 'summit', level: 'summit', n: 5 },
	{ name: 'level_end', mode: 'map', level: '1', result: 'won', n: 80 },
	{ name: 'level_end', mode: 'map', level: '1', result: 'lost', n: 15 },
	{ name: 'level_end', mode: 'map', level: '2', result: 'won', n: 60 },
	{ name: 'level_end', mode: 'map', level: '2', result: 'lost', n: 25 },
	{ name: 'level_end', mode: 'night', level: '1', result: 'won', n: 20 },
	{ name: 'level_end', mode: 'night', level: '1', result: 'lost', n: 8 },
	{ name: 'level_end', mode: 'daily', level: 'easy', result: 'won', n: 30 },
];

describe('levelFunnel (stats-admin)', () => {
	it('reads each numbered world per level, map first, by mode and result', async () => {
		const calls: string[] = [];
		const errors: string[] = [];
		const f = await levelFunnel(fakeValues(EVENTS, calls), NOW, errors);
		expect(errors).toEqual([]);
		expect(f?.worlds.map((w) => w.mode)).toEqual(['map', 'night']);
		expect(f?.worlds[0]).toEqual({
			mode: 'map', starts: 190, partial: false, ends: true,
			levels: [{ level: 1, starts: 100, won: 80, lost: 15 }, { level: 2, starts: 90, won: 60, lost: 25 }],
		});
		// The summit has too few starts to be read; the daily's levels are not numbered.
		expect(calls).not.toContain('level_start.level 1.eq.mode.summit');
		expect(calls).not.toContain('level_end.level 1.eq.mode.daily 1.eq.result.won');
		expect(calls).toContain('level_end.level 1.eq.mode.night 1.eq.result.lost');
		// Modes, starts of 3 modes, won and lost of 2 worlds, then app_open.max_mode and visit_end, both empty.
		expect(calls.length).toBe(1 + 3 + 2 * 2 + 2);
		expect(f).toMatchObject({ reach: [], visits: [] });
	});

	it('reads the highest level per land and the levels per visit', async () => {
		const calls: string[] = [];
		const errors: string[] = [];
		const f = await levelFunnel(fakeValues([
			...EVENTS,
			{ name: 'app_open', max_mode: 'map', max_level: '0', n: 12 },
			{ name: 'app_open', max_mode: 'map', max_level: '14', n: 30 },
			{ name: 'app_open', max_mode: 'map', max_level: '3', n: 20 },
			{ name: 'app_open', max_mode: 'night', max_level: '2', n: 9 },
			{ name: 'visit_end', run_levels: '4', n: 7 },
			{ name: 'visit_end', run_levels: '1', n: 11 },
		], calls), NOW, errors);
		expect(errors).toEqual([]);
		expect(f?.reach).toEqual([
			{ mode: 'map', opens: 62, partial: false, levels: [{ level: 0, count: 12 }, { level: 3, count: 20 }, { level: 14, count: 30 }] },
			{ mode: 'night', opens: 9, partial: false, levels: [{ level: 2, count: 9 }] },
		]);
		expect(f?.visits).toEqual([{ levels: 1, count: 11 }, { levels: 4, count: 7 }]);
		expect(calls).toContain('app_open.max_level 1.eq.max_mode.night');
	});

	it('names an Umami that ignores the filters and shows nothing mixed', async () => {
		const errors: string[] = [];
		const f = await levelFunnel(fakeValues(EVENTS, [], true), NOW, errors);
		expect(f?.worlds).toEqual([]);
		expect(errors.some((e) => e.includes('filtre par mode ignoré'))).toBe(true);
	});

	it('is null for an app with no level_start, and keeps the starts when the results fail', async () => {
		expect(await levelFunnel(fakeValues([], []), NOW, [])).toBeNull();
		const errors: string[] = [];
		const base = fakeValues(EVENTS, []);
		const f = await levelFunnel((e, p, s, t, filters) => (e === 'level_end' ? Promise.reject(new Error('500')) : base(e, p, s, t, filters)), NOW, errors);
		expect(f?.worlds[0].ends).toBe(false);
		expect(f?.worlds[0].levels[0]).toEqual({ level: 1, starts: 100, won: 0, lost: 0 });
		expect(errors[0]).toMatch(/^level_end\.level \(map, won\): 500/);
	});
});

describe('distributions', () => {
	it('gives the median of counts and caps the visit bars', () => {
		expect(quantile([{ value: 0, count: 12 }, { value: 3, count: 20 }, { value: 14, count: 30 }], 0.5)).toBe(3);
		expect(quantile([], 0.5)).toBeNull();
		const bars = visitBars([{ levels: 2, count: 5 }, { levels: 25, count: 2 }, { levels: 31, count: 1 }], 20);
		expect(bars).toHaveLength(20);
		expect(bars[0]).toEqual({ key: '1', label: '1', count: 0 });
		expect(bars[19]).toEqual({ key: '20', label: '20 et plus', count: 3 });
	});
});

describe('levelRows', () => {
	const world = (levels: [number, number, number, number][], ends = true): FunnelWorld => ({
		mode: 'map', starts: 0, partial: false, ends, levels: levels.map(([level, starts, won, lost]) => ({ level, starts, won, lost })),
	});

	it('gives rates, quits and the drop to the next level', () => {
		const [a, b] = levelRows(world([[1, 120, 100, 10], [2, 100, 70, 20]]));
		expect(a).toMatchObject({ ends: 110, quits: 10 });
		expect(a.drop).toBeCloseTo(0.3);
		expect(a.winRate).toBeCloseTo(100 / 110);
		expect(b.drop).toBeNull();
	});

	it('flags the level whose drop or losses stand out', () => {
		// Steady 5 % drops and 20 % losses, then level 4 loses half its winners and level 6 fails 70 %.
		const rows = levelRows(world([
			[1, 120, 100, 25], [2, 120, 95, 24], [3, 115, 90, 23], [4, 110, 86, 22], [5, 60, 43, 11], [6, 140, 41, 96], [7, 50, 39, 10], [8, 45, 37, 9],
		]));
		expect(rows.filter((r) => r.flags.includes('drop')).map((r) => r.level)).toEqual([4]);
		expect(rows.filter((r) => r.flags.includes('loss')).map((r) => r.level)).toEqual([6]);
	});

	it('judges nothing on small samples or unread results', () => {
		expect(levelRows(world([[1, 10, 8, 2], [2, 8, 2, 6]])).every((r) => r.drop === null && r.lossRate === null)).toBe(true);
		const r = levelRows(world([[1, 50, 0, 0], [2, 40, 0, 0]], false));
		expect(r[0]).toMatchObject({ winRate: null, drop: null, quits: 50 });
		expect(outlierAbove([0.1, 0.2], 0.1)).toBeNull();
	});
});
