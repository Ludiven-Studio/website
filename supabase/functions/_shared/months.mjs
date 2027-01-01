// The studio's month for /admin/mois/, once it is over: each app's visitors, new players, games and new versions, from
// Umami, read ONE question at a time, each answer kept at once, so a reading cut in the middle goes on where it stopped and
// a month read whole is never asked again. Umami drops a day's detail after DETAIL_DAYS (ops umami-history): past that,
// only what it keeps longer is read, and the page says what is gone.
// Also kept with the month, because no source keeps them: the stores' ratings, the limits and the euro's rates near its end.
import { parisDay, parisMidnight } from './campaigns.mjs';
import { DB_GAME_DAYS, DUEL_MODES, SCAN_EVENT } from './gameDays.mjs';
import { seriesByDay, soloSpec } from './projectStats.mjs';

/** The first month with figures of its own here; November 2026 has the income only. */
export const MONTHS_FROM = '2026-12';
/** Umami's first day here: a month before it was not counted from its 1st. */
export const UMAMI_FROM = '2026-11-02';
/** One row a month in admin_stats_cache; GIVEN: totals read elsewhere (the server, the database) and written by hand;
 *  END: the ratings, limits and rates seen on the month's last days. */
export const MONTH_KEY = 'month-', MONTH_GIVEN_KEY = 'month-given-', MONTH_END_KEY = 'month-end-';
/** How long Umami keeps a day's detail, and the app_open events (ops umami-history, kept_events). */
export const DETAIL_DAYS = 35, OPENS_DAYS = 90;
/** A question with no answer after that is a failure. Asked again, it gets longer, on a worker young enough: on 27-12-2026
 *  28 days took 45 to 120 s a question, ten at once. */
export const QUESTION_MS = 60_000, AGAIN_MS = 100_000;
/** Kept at a worker's end for saving and answering. */
const SAVE_MS = 8_000;
/** Ratings and limits read later than that after the month say nothing of it. */
const SNAPSHOT_DAYS = 10;
const DAY = 86_400_000, NOON = DAY / 2, SETTLE_MS = 3_600_000;

const shift = (month, n) => {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
export const monthBefore = (month) => shift(month, -1);

/** A month's Paris days and instants; null for anything that is not a month. */
export function monthRange(month) {
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month ?? ''))) return null;
	const start = parisMidnight(`${month}-01`), end = parisMidnight(`${shift(month, 1)}-01`);
	return { month, start, end, first: `${month}-01`, last: parisDay(end - NOON), days: Math.round((end - start) / DAY),
		// By the calendar: 28 times 24 hours start an hour off across a clock change.
		start28: parisMidnight(new Date(Date.parse(parisDay(end - NOON)) - 27 * DAY).toISOString().slice(0, 10)) };
}
const daysSince = (day, today) => Math.round((Date.parse(today) - Date.parse(day)) / DAY);
/** The last Paris day the whole month's detail can still be read. */
export const readUntil = (month) => parisDay(monthRange(month).start + NOON + DETAIL_DAYS * DAY);

const versionParts = (v) => v.split('.').map(Number);
const newer = (a, b) => {
	const x = versionParts(a), y = versionParts(b);
	for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
	return false;
};
/** The versions players got during the month: newer than every version launched on its first day, with a real share of the
 *  launches (a phone never updated or a store's own test does not count). Newest first. */
export function newVersions(month, firstDay) {
	const total = month.reduce((n, v) => n + v.count, 0), least = Math.max(3, total * 0.005);
	const before = firstDay.map((v) => v.key).reduce((top, v) => (top === null || newer(v, top) ? v : top), null);
	if (before === null) return null;
	return month.filter((v) => newer(v.key, before) && v.count >= least).sort((a, b) => (newer(a.key, b.key) ? -1 : 1)).map((v) => ({ version: v.key, launches: v.count }));
}

const perDay = (map) => Object.fromEntries([...map].sort(([a], [b]) => a.localeCompare(b)));
/** The questions still to ask about one app, in order; the first one's answer (the events it sent) decides the others.
 *  detail: the month's detail is still there; opens: so are the launches, and since which day. */
function questionsOf(site, done, r, { detail, opensFrom, website }) {
	const q = [];
	const ask = (key, run) => { if (!Object.hasOwn(done, key)) q.push({ key, run }); };
	const to = r.end - 1;
	const sent = (event) => (done.events ?? []).some((e) => e.key === event && e.count > 0);
	if (detail) {
		ask('events', (api) => api.events(r.start, to));
		if (!done.events) return q;
		if (done.events.length || website) {
			ask('visits', (api) => api.sessions(r.start, to));
			// The one fair comparison with a month of which only the last 28 days were counted.
			ask('visits28', (api) => api.sessions(r.start28, to));
		}
		if (website) ask('views', (api) => api.views(r.start, to));
	}
	if (website) return q;
	if (opensFrom !== null && (!detail || sent('app_open'))) ask('first', async (api) => perDay(seriesByDay(await api.series('app_open', { epf0: '1.eq.first.yes' }, opensFrom, to), 'app_open')));
	if (!detail) return q;
	for (const e of soloSpec(site.name, site.domain) ?? []) {
		if (sent(e.event)) ask(`solo ${e.event}${e.mode ? ` ${e.mode}` : ''}`, async (api) => perDay(seriesByDay(await api.series(e.event, e.mode ? { epf0: `1.eq.mode.${e.mode}` } : {}, r.start, to), e.event)));
	}
	if (sent('match_start')) for (const mode of Object.keys(DUEL_MODES)) ask(`duel ${mode}`, async (api) => perDay(seriesByDay(await api.series('match_start', { epf0: `1.eq.mode.${mode}` }, r.start, to), 'match_start')));
	if (sent(SCAN_EVENT) || sent('app_open')) {
		ask('hosts', (api) => api.hosts(r.start, to));
		if (!done.hosts) return q;
		if (sent(SCAN_EVENT)) ask('scans', async (api) => perDay(await api.onHosts(done.hosts, async (f) => seriesByDay(await api.series(SCAN_EVENT, f, r.start, to), SCAN_EVENT))));
		if (sent('app_open')) {
			ask('versions', (api) => api.versions(done.hosts, r.start, to));
			ask('versions1', (api) => api.versions(done.hosts, r.start, r.start + DAY - 1));
		}
	}
	return q;
}

/** What is known of a month before anything is read, and whether it can still be read whole. */
export function monthState(month, now, kept) {
	const r = monthRange(month), today = parisDay(now.getTime());
	return {
		range: r,
		over: now.getTime() >= r.end + SETTLE_MS,
		detail: daysSince(r.first, today) <= DETAIL_DAYS,
		state: kept ?? { month, startedAt: now.toISOString(), readAt: null, complete: false, apps: {}, db: {}, near: null },
	};
}

/**
 * Goes on with a month's reading until `until`, one question at a time, each answer saved before the next question.
 * left(): what the worker still has to live; allow(ms): the time the next question gets; stopped(): asked from the page.
 * sites: [{ id, name, domain }]; apiOf(site) → { events, sessions, views, series, hosts, onHosts, versions };
 * reader: { count(table, where) } or nothing; save(state) must throw when nothing was written. A question refused or out of
 * time is never kept as a zero: it goes after all the others, also at the next call, and the second one ends this call.
 */
export async function readMonth({ state, range: r, detail, sites, websiteId, apiOf, reader, save, now, until, left = () => Infinity, allow = () => undefined, stopped = async () => false, clock = Date.now }) {
	const today = parisDay(now.getTime()), before = monthRange(monthBefore(r.month));
	const since = (day) => daysSince(day, today) <= OPENS_DAYS;
	const opensFrom = since(before.first) ? before.start : since(r.first) ? r.start : null;
	const timed = (work, questionMs) => {
		let timer;
		const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${Math.round(questionMs / 1000)} s`)), questionMs); });
		return Promise.race([work, late]).finally(() => clearTimeout(timer));
	};
	const write = async () => {
		state.readAt = new Date(clock()).toISOString();
		await save(state);
	};
	let asked = 0, error = null, fails = 0;
	state.failed ??= [];
	const timeOf = (id) => (state.failed.includes(id) ? AGAIN_MS : QUESTION_MS);
	const one = async (id, what, run, into, key) => {
		let value;
		const ms = timeOf(id);
		allow(ms);
		try {
			value = await timed(Promise.resolve().then(run), ms);
		} catch (e) {
			error = `${what}: ${String(e?.message ?? e).slice(0, 160)}`;
			fails++;
			state.failed = [...state.failed.filter((f) => f !== id), id];
			await write();
			return;
		}
		into[key] = value;
		state.failed = state.failed.filter((f) => f !== id);
		asked++;
		await write();
	};
	for (const s of reader ? DB_GAME_DAYS : []) {
		if (state.db[s.app]) continue;
		if (clock() >= until || left() < timeOf(s.app) + SAVE_MS) return { asked, pending: true, error };
		const count = (x) => reader.count(s.table, [...s.where, ['gte', s.column, new Date(x.start).toISOString()], ['lt', s.column, new Date(x.end).toISOString()]]);
		await one(s.app, s.table, async () => ({ count: await count(r), before: await count(before) }), state.db, s.app);
	}
	const failedBefore = new Set(state.failed), failedNow = new Set();
	for (const again of [false, true]) for (const site of sites) {
		const app = state.apps[site.id] ??= { name: String(site.name ?? site.domain ?? site.id), domain: String(site.domain ?? ''), done: {} };
		const api = apiOf(site), opts = { detail, opensFrom, website: String(site.id) === String(websiteId) };
		const idOf = (q) => `${site.id} ${q.key}`;
		for (let next; (next = questionsOf(app, app.done, r, opts).find((q) => !failedNow.has(idOf(q)) && (again || !failedBefore.has(idOf(q)))));) {
			if (fails > 1 || clock() >= until || left() < timeOf(idOf(next)) + SAVE_MS) return { asked, pending: true, error };
			if (await stopped()) return { asked, pending: true, error, stopped: true };
			await one(idOf(next), `${app.name}, ${next.key}`, () => next.run(api), app.done, next.key);
			if (state.failed.includes(idOf(next))) failedNow.add(idOf(next));
		}
	}
	if (fails) return { asked, pending: true, error };
	state.complete = true;
	if (!detail) state.late = true;
	await write();
	return { asked, pending: false, error: null };
}

/** Each part from the first copy that has it; null without any. */
export function mergeNear(...copies) {
	const part = (k) => copies.find((c) => c?.[k])?.[k] ?? null;
	const near = { ratings: part('ratings'), quotas: part('quotas'), rates: part('rates') };
	return near.ratings || near.quotas || near.rates ? near : null;
}
/** The ratings, the limits and the rates from their last copies (no source is asked), each with the time it was read. */
export async function nearEnd(get) {
	const of = async (key) => Promise.resolve().then(() => get(key)).catch(() => null);
	const [reviews, quotas, rates] = [await of('reviews'), await of('quotas'), await of('rates')];
	const ratings = Array.isArray(reviews?.body?.apps) ? reviews.body.apps.map((a) => ({
		app: a.app, name: a.name, stores: (a.stores ?? []).map(({ store, live, average, count }) => ({ app: a.app, store, live, average, count })),
	})) : null;
	return {
		ratings: ratings && { at: reviews.fetchedAt, apps: ratings },
		quotas: quotas?.body ? { at: quotas.fetchedAt, body: quotas.body } : null,
		rates: rates?.body?.perEur ? { at: rates.fetchedAt, perEur: rates.body.perEur } : null,
	};
}
/** The month whose last two days are running, or null: when nearEnd is worth keeping. */
export function endingMonth(now) {
	const t = now.getTime(), month = parisDay(t).slice(0, 7);
	return monthRange(month).end - t <= 2 * DAY ? month : null;
}
export const nearEnough = (month, now) => now.getTime() - monthRange(month).end <= SNAPSHOT_DAYS * DAY;

const sumOf = (byDay) => Object.values(byDay).reduce((n, c) => n + c, 0);
const inMonth = (byDay, month) => Object.fromEntries(Object.entries(byDay).filter(([d]) => d.startsWith(month)));

/** Totals written by hand: only whole, dated lines with their source, or nothing. */
export function readGiven(body) {
	const text = (v, n = 120) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
	const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? v : null);
	return (Array.isArray(body?.rows) ? body.rows : []).flatMap((x) => {
		const row = { app: text(x?.app, 40) || null, key: text(x?.key, 40), label: text(x?.label), value: x?.value, from: day(x?.from), to: day(x?.to), source: text(x?.source), readAt: day(x?.readAt) };
		return row.key && Number.isFinite(row.value) && row.value >= 0 && row.from && row.to && row.source && row.readAt ? [row] : [];
	});
}

/** A first launch in the count's first week: later, an app that had none cannot be told from one that did not count yet. */
const wasCounted = (byDay, from) => Object.keys(byDay).some((d) => daysSince(from, d) < 7);

/** One app's month for the page; a figure not read is null, never 0. */
function appMonth(id, a, month, websiteId) {
	const d = a.done, before = monthBefore(month);
	const website = id === String(websiteId);
	// Games with a question left are no total: the part read would pass for the whole, for good when the detail is gone.
	const left = questionsOf(a, d, monthRange(month), { detail: true, opensFrom: null, website }).map((q) => q.key);
	const counted = !left.some((k) => /^(events|hosts|scans|solo |duel )/.test(k));
	const parts = [];
	let byDay = {};
	const add = (label, days, per = 1) => {
		const own = inMonth(days, month);
		if (!sumOf(own)) return;
		parts.push({ label, count: Math.round(sumOf(own) / per) });
		for (const [day, n] of Object.entries(own)) byDay[day] = (byDay[day] ?? 0) + n / per;
	};
	for (const e of soloSpec(a.name, a.domain) ?? []) {
		const k = `solo ${e.event}${e.mode ? ` ${e.mode}` : ''}`;
		if (d[k]) add(e.label.split(' : ').pop(), d[k]);
	}
	if (d['duel online']) add('en ligne', d['duel online'], DUEL_MODES.online);
	if (d['duel duel_wifi']) add('en duel Wi-Fi', d['duel duel_wifi'], DUEL_MODES.duel_wifi);
	const scans = !parts.length && d.scans ? inMonth(d.scans, month) : null;
	if (scans && sumOf(scans)) {
		parts.push({ label: 'scans', count: sumOf(scans) });
		byDay = scans;
	}
	const covered = `${before}-01` > UMAMI_FROM ? `${before}-01` : UMAMI_FROM;
	const fresh = d.first ? inMonth(d.first, month) : null, old = d.first ? inMonth(d.first, before) : null;
	return {
		id, name: a.name, domain: a.domain, ...(website ? { website: true } : {}),
		visitors: d.visits?.visitors ?? null, visits: d.visits?.visits ?? null, visitors28: d.visits28?.visitors ?? null, views: d.views ?? null,
		fresh: fresh && sumOf(fresh) ? { total: sumOf(fresh), byDay: fresh, before: wasCounted(old, covered) ? { total: sumOf(old), from: covered } : null } : null,
		games: counted && parts.length ? { total: parts.reduce((n, p) => n + p.count, 0), unit: scans ? 'scan' : 'game', parts, byDay: Object.fromEntries(Object.entries(byDay).sort(([x], [y]) => x.localeCompare(y)).map(([k, n]) => [k, Math.round(n)])) } : null,
		versions: d.versions && d.versions1 ? newVersions(d.versions, d.versions1) : null,
	};
}

/** The answer for the page. before: the month before's kept state, for the games and the visitors over 28 days. */
export function monthAnswer({ state, given, givenBefore, before, now, websiteId, pending = false, reading = false, stopped = false, error = null }) {
	const month = state.month, r = monthRange(month);
	const apps = Object.entries(state.apps).map(([id, a]) => appMonth(id, a, month, websiteId)).filter((a) => a.visitors || a.fresh || a.games);
	const old = before ? Object.entries(before.apps).map(([id, a]) => appMonth(id, a, before.month, websiteId)) : [];
	return {
		generatedAt: state.readAt ?? now.toISOString(), month, from: r.first, to: r.last, days: r.days, readUntil: readUntil(month),
		complete: !!state.complete, late: !!state.late || (!state.complete && daysSince(r.first, parisDay(now.getTime())) > DETAIL_DAYS), pending, reading, stopped, error,
		apps: apps.map((a) => {
			const o = old.find((x) => x.id === a.id);
			return { ...a, before: o ? { visitors28: o.visitors28, games: o.games && o.games.unit === a.games?.unit ? o.games.total : null } : null };
		}),
		db: Object.entries(state.db).map(([app, v]) => ({ app, ...v })),
		near: state.near ?? null,
		given: [...given, ...givenBefore],
	};
}
