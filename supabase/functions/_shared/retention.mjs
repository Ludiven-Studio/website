// New and returning players per Paris day and platform, from the apps' `active {day}` event (LudivenTools ActiveDays):
// sent once per day of use, day = days since the first launch, "0" to "30", then "31+", "old" for an install from
// before the event. No id: the players who arrived on D and came back on D+N are the N events of D+N, over the 0
// events of D. This module only counts; src/lib/retention.ts does the sums.
//
// Umami dates an event when it receives it, so a day that is over never changes: it is read once and kept, a row a month.
import { parisDay, parisMidnight } from './campaigns.mjs';
import { seriesByDay } from './projectStats.mjs';

export const RETENTION_KEY = 'retention:';
export const RETENTION_MONTH_KEY = 'retention-month:';
export const RETENTION_CACHE_MINUTES = 10;
/** The day before the first store version with the event (Pétanque Game 1.0.36, 2026-12-22). */
export const RETENTION_FROM = '2026-12-21';
/** Days read at once: each takes 4 calls per platform and store build. */
export const RETENTION_BATCH = 3;
/** How long after its end a day is kept for good. */
export const SETTLE_MS = 3_600_000;

const DAY = 86_400_000;
const DAY_VALUE = /^(?:\d|[12]\d|30|31\+|old)$/;
/** A test build's hostname: its id ends in .dev or .beta, or, for Pétanque Scan and Meet, starts with dev. or beta. */
export const TEST_HOST = /^(dev|beta)\.|\.(dev|beta)$/i;
// Umami's names for the apps' phones, read whatever its list says: a platform left out would be kept as an empty day.
const OS_NAMES = { android: 'Android OS', ios: 'iOS' };
const sum = (o) => Object.values(o).reduce((s, n) => s + n, 0);
const why = (e) => String(e?.message ?? e).slice(0, 160);

/** Each Paris day from `from` to `to`, both included. */
export function daysFrom(from, to) {
	const out = [];
	for (let at = parisMidnight(from) + DAY / 2; parisDay(at) <= to; at += DAY) out.push(parisDay(at));
	return out;
}

const dayStart = (day) => parisMidnight(day);
// 26 h later is always the next day, even across a 23 h or 25 h day.
const dayEnd = (day) => parisMidnight(parisDay(parisMidnight(day) + 26 * 3_600_000));

function tally(lists, keep = () => true) {
	const out = {};
	for (const list of lists) for (const { key, count } of list) if (count > 0 && keep(key)) out[key] = (out[key] ?? 0) + count;
	return out;
}

/** One platform's counts of one day, over its OS names and the app's store builds. */
async function readPlatform(values, osNames, hosts, startAt, endAt) {
	const read = (event, property, more = {}) => Promise.all(osNames.flatMap((os) => hosts.map((h) =>
		values(event, property, startAt, endAt, { os, host: h, hostname: h, ...more }))));
	const [active, versions, first, opens] = await Promise.all([
		read('active', 'day'), read('active', 'app_version', { epf0: '1.eq.day.0' }), read('app_open', 'first'), read('app_open', 'app_version'),
	]);
	const row = { active: tally(active, (k) => DAY_VALUE.test(k)), versions: tally(versions), first: tally(first).yes ?? 0, opens: tally(opens) };
	// An older Umami ignores the property filter and gives every event's version, not the first days' only.
	if (sum(row.versions) > (row.active['0'] ?? 0)) row.versions = {};
	return row;
}

/**
 * Every day since RETENTION_FROM. api: { series(event, filters, startAt, endAt), values(event, property, startAt, endAt,
 * filters) → Count[], platforms(startAt, endAt) → { android?: [os], ios?: [os] }, hosts(startAt, endAt) → [hostname] }.
 * store: { get(month) → { days } or null, put(month, body) }; a failed get throws, or a month would be written over.
 * A day that could not be read is missing from `days` with an error line, never an empty day; past `until` the days left
 * are counted in `pending`, for the next call.
 */
export async function retentionDays(api, site, now, store, { until = Infinity, clock = Date.now } = {}) {
	const at = now.getTime(), today = parisDay(at);
	const all = daysFrom(RETENTION_FROM, today);
	const months = new Map();
	for (const m of new Set(all.map((d) => d.slice(0, 7)))) months.set(m, { days: { ...((await store.get(m))?.days ?? {}) } });
	const kept = (d) => months.get(d.slice(0, 7)).days[d];
	const days = {}, errors = [];
	for (const d of all) if (kept(d)) days[d] = kept(d);
	const missing = all.filter((d) => !kept(d));
	const startAt = dayStart(missing[0]);
	const sent = seriesByDay(await api.series('active', {}, startAt, at), 'active');
	let pending = 0;
	if (sent.size || Object.values(days).some((r) => Object.keys(r).length)) {
		const [platforms, builds] = sent.size ? await Promise.all([api.platforms(startAt, at), api.hosts(startAt, at)]) : [{}, []];
		if (sent.size && !builds.length) throw new Error('no hostname for the events');
		const hosts = builds.filter((h) => h && !TEST_HOST.test(h));
		const names = Object.entries(OS_NAMES).map(([p, os]) => [p, [...new Set([...(platforms[p] ?? []), os])]]);
		for (let i = 0; i < missing.length; i += RETENTION_BATCH) {
			if (clock() > until) {
				pending = missing.length - i;
				break;
			}
			const touched = new Set();
			await Promise.all(missing.slice(i, i + RETENTION_BATCH).map(async (d) => {
				const end = dayEnd(d), row = {};
				try {
					if (sent.get(d)) for (const [p, os] of names) {
						const r = await readPlatform(api.values, os, hosts, dayStart(d), Math.min(end - 1, at));
						if (sum(r.active) || r.first || sum(r.opens)) row[p] = r;
					}
				} catch (e) {
					errors.push(`${d}: ${why(e)}`);
					return;
				}
				// An Umami that ignores a filter gives each platform the whole app: more events than the day had.
				if (Object.values(row).reduce((s, r) => s + sum(r.active), 0) > (sent.get(d) ?? 0) && end <= at) {
					errors.push(`${d}: Umami did not filter by platform`);
					return;
				}
				days[d] = row;
				if (at >= end + SETTLE_MS) {
					months.get(d.slice(0, 7)).days[d] = row;
					touched.add(d.slice(0, 7));
				}
			}));
			await Promise.all([...touched].map((m) => Promise.resolve().then(() => store.put(m, months.get(m))).catch(() => undefined)));
		}
	}
	// The days before the app's first event say nothing.
	const first = Object.keys(days).sort().find((d) => Object.keys(days[d]).length);
	const shown = Object.fromEntries(Object.keys(days).sort().filter((d) => first && d >= first).map((d) => [d, days[d]]));
	return { generatedAt: now.toISOString(), id: String(site.id), today, days: shown, pending, errors: errors.sort() };
}
