// The retention figures of /admin/projet/ and /admin/stats/, from the counts of stats-admin's « retention » action
// (_shared/retention.mjs): the players who arrived on day D and came back on D+N are the N events of D+N over the 0
// events of D. Both sides always cover the same arrival days, and a day still running or not read counts on neither.
import type { RetentionDays, RetentionPlatform } from '../../supabase/functions/_shared/retention.mjs';
import { compareVersions } from './versionBoard';

export const STEPS = [1, 3, 7, 14, 30] as const;
/** No figure under this many new players: at 100, « 20 % » means « 13 to 29 % ». */
export const MIN_PLAYERS = 100;
/** Arrival days behind each figure by default, and on each side of a version. */
export const WINDOW = 28;
/** The days start once this share of the first launches (app_open) also sent their day 0. */
export const COMPLETE = 0.9;
/** A version has taken over once this share of the new players arrive on it or a later one; it begins at 1 - this. */
const TAKEN = 0.9;
/** And only if it led by itself one day: a few phones on an old version always sit under « this one or later ». */
const LEADS = 0.5;
/** A day with fewer new players says nothing of a version's share. */
const MIN_SHARE_PLAYERS = 5;
const PLATFORMS: RetentionPlatform[] = ['android', 'ios'];

const DAY = 86_400_000;
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const total = (o: Record<string, number>): number => Object.values(o).reduce((s, n) => s + n, 0);
const platformsOf = (os?: RetentionPlatform | null): RetentionPlatform[] => (os ? [os] : PLATFORMS);

export interface Rate { p: number; n: number; back: number; lo: number; hi: number; from: string; to: string }
export interface Cohort { day: string; os: RetentionPlatform; n: number }

/** "1.0.36" from "1.0.36" or "1.0.36 (136)"; null for a beta or anything else. */
export function plainVersion(v: string): string | null {
	const m = /beta/i.test(v) ? null : /^(\d+)\.(\d+)\.(\d+)/.exec(v.trim());
	return m ? `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}` : null;
}
/** 95 % margin of a share (Wilson), right for small groups and small shares too. */
export function wilson(back: number, n: number): { lo: number; hi: number } {
	const z = 1.96, p = Math.min(1, back / n), den = 1 + (z * z) / n;
	const mid = (p + (z * z) / (2 * n)) / den;
	const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
	return { lo: Math.max(0, mid - half), hi: Math.min(1, mid + half) };
}

/** The first full day of measure on a platform: the day 0 events match the first launches that day and over the week
 *  from it, so the days when stores still gave the version before are left out. Null before that. */
export function startDay(d: RetentionDays, os: RetentionPlatform): string | null {
	const days = Object.keys(d.days).filter((x) => x < d.today).sort();
	const count = (list: string[]) => list.reduce((s, x) => {
		const r = d.days[x][os];
		return { zero: s.zero + (r?.active['0'] ?? 0), first: s.first + (r?.first ?? 0) };
	}, { zero: 0, first: 0 });
	const full = (c: { zero: number; first: number }) => c.first > 0 && c.zero >= COMPLETE * c.first;
	return days.find((x, i) => full(count([x])) && full(count(days.slice(i, i + 7)))) ?? null;
}

/** The new players of each full day of measure, per platform; today's, still arriving, too. */
export function cohorts(d: RetentionDays, os?: RetentionPlatform | null): Cohort[] {
	return platformsOf(os).flatMap((p) => {
		const start = startDay(d, p);
		return start ? Object.keys(d.days).filter((x) => x >= start).sort().map((day) => ({ day, os: p, n: d.days[day][p]?.active['0'] ?? 0 })) : [];
	});
}

/** The day `step` figure of these arrivals, on those whose day `step` is over and read; `last`: their latest n arrival
 *  days only. Null without any. */
export function rateOf(d: RetentionDays, list: Cohort[], step: number, last = Infinity): Rate | null {
	let ready = list.filter((c) => { const on = addDays(c.day, step); return on < d.today && !!d.days[on]; });
	if (!ready.length) return null;
	const to = ready.reduce((m, c) => (c.day > m ? c.day : m), ready[0].day);
	if (Number.isFinite(last)) ready = ready.filter((c) => daysBetween(c.day, to) < last);
	const n = ready.reduce((s, c) => s + c.n, 0);
	if (!n) return null;
	const back = ready.reduce((s, c) => s + (d.days[addDays(c.day, step)][c.os]?.active[String(step)] ?? 0), 0);
	return { p: Math.min(1, back / n), n, back, ...wilson(back, n), from: ready.reduce((m, c) => (c.day < m ? c.day : m), to), to };
}

export const enough = (r: Rate | null): r is Rate => !!r && r.n >= MIN_PLAYERS;

/** Day 1 to 30, the days with enough new players only. */
export function curve(d: RetentionDays, os: RetentionPlatform | null, last: number): (Rate & { step: number })[] {
	const list = cohorts(d, os);
	return Array.from({ length: 30 }, (_, i) => ({ step: i + 1, r: rateOf(d, list, i + 1, last) })).flatMap(({ step, r }) => (enough(r) ? [{ step, ...r }] : []));
}

/** What one figure shows: the figure, too few players, the day it can be read, or nothing (its days were not read). */
export type Cell = { state: 'ok' | 'few'; rate: Rate } | { state: 'wait'; ready: string } | { state: 'none' };

/** A figure over `list`, or the first day it can be read. */
export function cellOf(d: RetentionDays, list: Cohort[], step: number, last = Infinity): Cell {
	const rate = rateOf(d, list, step, last);
	if (rate) return { state: enough(rate) ? 'ok' : 'few', rate };
	const first = list.map((c) => c.day).sort()[0];
	const ready = first && addDays(first, step + 1);
	return ready && ready > d.today ? { state: 'wait', ready } : { state: 'none' };
}

export interface Week { from: string; to: string; days: number; n: number; running: boolean; versions: string[]; cells: { step: number; cell: Cell }[] }

/** One row per week of arrival (Monday to Sunday), newest first. A cell is read once the whole week is old enough. */
export function weeks(d: RetentionDays, os: RetentionPlatform | null): Week[] {
	const list = cohorts(d, os);
	if (!list.length) return [];
	const first = list.map((c) => c.day).sort()[0];
	const monday = (day: string) => addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
	const changes = versionChanges(d, os);
	const out: Week[] = [];
	for (let m = monday(first); m <= d.today; m = addDays(m, 7)) {
		const to = addDays(m, 6), from = m < first ? first : m;
		const inWeek = list.filter((c) => c.day >= from && c.day <= to);
		out.unshift({
			from, to, days: daysBetween(from, to) + 1, n: inWeek.reduce((s, c) => s + c.n, 0), running: to >= d.today,
			versions: changes.filter((c) => c.from >= from && c.from <= to).map((c) => c.version),
			cells: STEPS.map((step) => {
				const ready = addDays(to, step + 1);
				return { step, cell: ready > d.today ? { state: 'wait', ready } : cellOf(d, inWeek, step) };
			}),
		});
	}
	return out;
}

/** A version that took over among the new players: per platform, its first day and the first day nearly all arrive on it. */
export interface VersionChange { version: string; from: string; on: Partial<Record<RetentionPlatform, { from: string; taken: string }>> }

/** The version changes since the measure began, newest first. The first version measured has no « before ». */
export function versionChanges(d: RetentionDays, os?: RetentionPlatform | null): VersionChange[] {
	const found = new Map<string, VersionChange>();
	for (const p of platformsOf(os)) {
		const days = cohorts(d, p).filter((c) => c.day < d.today).map((c) => {
			const by = new Map<string, number>();
			for (const [k, n] of Object.entries(d.days[c.day][p]?.versions ?? {})) {
				const v = plainVersion(k);
				if (v) by.set(v, (by.get(v) ?? 0) + n);
			}
			return { day: c.day, by, n: [...by.values()].reduce((s, n) => s + n, 0) };
		}).filter((x) => x.n >= MIN_SHARE_PLAYERS);
		const start = days[0]?.day;
		for (const v of new Set(days.flatMap((x) => [...x.by.keys()]))) {
			const share = (x: (typeof days)[number]) => [...x.by].reduce((s, [k, n]) => s + (compareVersions(k, v) >= 0 ? n : 0), 0) / x.n;
			const from = days.find((x) => x.by.has(v) && share(x) >= 1 - TAKEN)?.day;
			const taken = from && days.find((x) => x.day >= from && share(x) >= TAKEN)?.day;
			if (!from || !taken || from <= start || !days.some((x) => (x.by.get(v) ?? 0) >= LEADS * x.n)) continue;
			const c = found.get(v) ?? { version: v, from, on: {} };
			c.on[p] = { from, taken };
			if (from < c.from) c.from = from;
			found.set(v, c);
		}
	}
	return [...found.values()].sort((a, b) => compareVersions(b.version, a.version));
}

export interface Duel { step: number; a: Cell; b: Cell; diff: number | null; sure: boolean }

/** Whether two figures differ by more than chance (two-sided, 95 %); diff in points, b over a. */
export function duel(step: number, a: Cell, b: Cell): Duel {
	if (a.state !== 'ok' || b.state !== 'ok') return { step, a, b, diff: null, sure: false };
	const x = a.rate, y = b.rate, p = (x.back + y.back) / (x.n + y.n);
	const se = Math.sqrt(p * (1 - p) * (1 / x.n + 1 / y.n));
	return { step, a, b, diff: (y.p - x.p) * 100, sure: se > 0 && Math.abs(y.p - x.p) / se > 1.96 };
}

/** The arrivals before a version against those once it took over, WINDOW arrival days on each side. A player from before
 *  counts only while their day N fell before the version came; the days in between are on neither side. */
export function beforeAfter(d: RetentionDays, change: VersionChange, os: RetentionPlatform | null): Duel[] {
	const list = cohorts(d, os).filter((c) => change.on[c.os]);
	return STEPS.map((step) => {
		const before = list.filter((c) => { const last = addDays(change.on[c.os]!.from, -step - 1); return c.day <= last && daysBetween(c.day, last) < WINDOW; });
		const after = list.filter((c) => { const t = change.on[c.os]!.taken; return c.day >= t && daysBetween(t, c.day) < WINDOW; });
		return duel(step, cellOf(d, before, step), cellOf(d, after, step));
	});
}

/** Android against iPhone, on the same window as the curve. */
export function byPlatform(d: RetentionDays, last: number): Duel[] {
	const a = cohorts(d, 'android'), b = cohorts(d, 'ios');
	return STEPS.map((step) => duel(step, cellOf(d, a, step, last), cellOf(d, b, step, last)));
}

export interface Actives { days: string[]; fresh: Map<string, number>; back: Map<string, number> }

/** Phones per day: on their first day, and all the others (an install from before the measure too). A day not read is
 *  in neither map. */
export function actives(d: RetentionDays, os: RetentionPlatform | null, n = WINDOW): Actives {
	const first = Object.keys(d.days).sort()[0];
	const days = Array.from({ length: n }, (_, i) => addDays(d.today, i - n + 1)).filter((x) => first && x >= first);
	const fresh = new Map<string, number>(), back = new Map<string, number>();
	for (const day of days) {
		if (!d.days[day]) continue;
		const rows = platformsOf(os).flatMap((p) => d.days[day][p] ?? []);
		const zero = rows.reduce((s, r) => s + (r.active['0'] ?? 0), 0);
		fresh.set(day, zero);
		back.set(day, rows.reduce((s, r) => s + total(r.active), 0) - zero);
	}
	return { days, fresh, back };
}

/** The share of the launches, over the last 3 full days, from a version that measures: under it, returning players are
 *  missing from the counts. Null without launches. */
export function coverage(d: RetentionDays, os: RetentionPlatform | null): number | null {
	let all = 0, seen = 0;
	for (const p of platformsOf(os)) {
		// The oldest version a day 0 came from: those before it send nothing.
		const measured = Object.values(d.days).flatMap((row) => Object.keys(row[p]?.versions ?? {})).flatMap((v) => plainVersion(v) ?? []).sort(compareVersions)[0];
		for (const day of Object.keys(d.days).filter((x) => x < d.today).sort().slice(-3)) {
			for (const [k, n] of Object.entries(d.days[day][p]?.opens ?? {})) {
				const v = plainVersion(k);
				if (!v) continue;
				all += n;
				if (measured && compareVersions(v, measured) >= 0) seen += n;
			}
		}
	}
	return all ? seen / all : null;
}

/** The share of the first launches whose day 0 arrived, since the measure is complete; before that, over the days with
 *  the event. A low share means missing new players, and rates too high. */
export function received(d: RetentionDays, os: RetentionPlatform | null): number | null {
	let zero = 0, first = 0;
	for (const p of platformsOf(os)) {
		const start = startDay(d, p) ?? '';
		for (const [day, row] of Object.entries(d.days)) if (day >= start && day < d.today) {
			zero += row[p]?.active['0'] ?? 0;
			first += row[p]?.first ?? 0;
		}
	}
	return first ? zero / first : null;
}

/** The first full day of measure over the platforms asked for, or null. */
export const measuredFrom = (d: RetentionDays, os: RetentionPlatform | null): string | null =>
	platformsOf(os).flatMap((p) => startDay(d, p) ?? []).sort()[0] ?? null;

/** Whether an app of the overview sends the event yet (its events of the last 28 days). */
export const sendsRetention = (app: { events: { key: string; count: number }[] | null }): boolean =>
	!!app.events?.some((e) => e.key === 'active' && e.count > 0);
