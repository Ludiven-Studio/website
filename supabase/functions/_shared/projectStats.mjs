// One app's extra figures for /admin/projet/, over the last 28 Paris days: its solo games and new players per day
// (Umami's events/series, one call each), its visits per day (sessions/stats, one call a day: no series counts the
// apps' event-only visits), the mean time of a visit with screens, its most seen screens and its rewarded videos.
import { GAME_DAYS, lastParisDays } from './gameDays.mjs';
import { parisDay } from './campaigns.mjs';

export const PROJECT_KEY = 'project:';
export const PROJECT_CACHE_MINUTES = 10;
export const PROJECT_DAYS_KEY = 'project-days:';
/** How long after its end a day is kept for good, and how many new ones are read between two saves. */
const SETTLE_MS = 3_600_000, SAVE_EVERY = 6;
export const TOP_SCREENS = 8;

/** Each app's finished solo games, found by its Umami name or domain: the events counted, each with its filter. */
export const SOLO_GAMES = [
	{ match: /petanque ?game|petanquegame/, events: [
		{ event: 'match_end', mode: 'free', label: "match_end, mode free : contre l'ordinateur" },
		{ event: 'match_end', mode: 'cup', label: 'match_end, mode cup : les matchs des coupes' },
		{ event: 'shots_end', label: 'shots_end : les concours de tir' },
	] },
	{ match: /dragon/, events: [
		{ event: 'level_end', label: 'level_end : les niveaux, gagnés ou perdus' },
		{ event: 'run_end', label: 'run_end : défi du jour, sans fin, sommet' },
	] },
	{ match: /nino/, events: [{ event: 'level_end', label: "level_end : une partie, quelle qu'en soit la fin" }] },
];

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The solo events of an app, or null when it has none. */
export function soloSpec(name, domain) {
	const text = `${plain(name)} ${plain(domain)}`;
	return SOLO_GAMES.find((s) => s.match.test(text))?.events ?? null;
}

/** A series' Paris day: Umami gives the local day as "YYYY-MM-DD HH:MM:SS", an ISO instant is turned into one. */
export function seriesDay(t) {
	const s = String(t ?? '');
	if (/^\d{4}-\d{2}-\d{2}(?:[ T]00:00(?::00)?)?$/.test(s)) return s.slice(0, 10);
	const at = Date.parse(s);
	return Number.isFinite(at) ? parisDay(at) : null;
}

/** events/series rows of one event as a count per day; rows of another event (a filter Umami ignored) are dropped. */
export function seriesByDay(rows, event) {
	const out = new Map();
	for (const r of Array.isArray(rows) ? rows : []) {
		if (r?.x !== event) continue;
		const day = seriesDay(r.t);
		const y = Number(r.y);
		if (day && Number.isFinite(y) && y > 0) out.set(day, (out.get(day) ?? 0) + y);
	}
	return out;
}

const sum = (counts) => (counts ?? []).reduce((s, c) => s + c.count, 0);
const countOf = (counts, key) => (counts ?? []).filter((c) => String(c.key).toLowerCase() === key).reduce((s, c) => s + c.count, 0);

/** The rewarded videos' funnel: offered (ad_offer), started (ad_start of format rewarded), rewarded (ad_rewarded
 *  watched), and the taps (every ad_rewarded). Null when the app sends none of them. */
export function rewardedFunnel(offers, formats, results) {
	const f = { offered: sum(offers), started: countOf(formats, 'rewarded'), rewarded: countOf(results, 'watched'), taps: sum(results) };
	return f.offered || f.started || f.taps ? f : null;
}

/** api: { series(event, filters, startAt, endAt), sessions(startAt, endAt) → { visits, visitors },
 *  stats(startAt, endAt) → { visits, pageviews, totaltime }, paths(startAt, endAt, limit) → Count[],
 *  values(event, property, startAt, endAt) → Count[] }. Each part that fails is null with an error line.
 *  store: { get() → { days } or nothing, put(body) } keeps the visits of the days that are over: one question a day,
 *  28 of the 38. Saved on the way, so a reading cut in the middle still moves on. */
export async function projectStats(api, site, now, store) {
	const errors = [];
	const days = lastParisDays(now, GAME_DAYS);
	const startAt = days[0].start, endAt = now.getTime();
	const safe = async (what, fn) => {
		try {
			return await fn();
		} catch (e) {
			errors.push(`${what}: ${String(e?.message ?? e).slice(0, 200)}`);
			return null;
		}
	};
	const list = (byDay) => days.map((d) => ({ day: d.day, count: byDay.get(d.day) ?? 0 }));
	const solo = soloSpec(site.name, site.domain);
	const before = store ? (await Promise.resolve().then(() => store.get()).catch(() => null))?.days ?? {} : {};
	const kept = Object.fromEntries(days.filter((d) => before[d.day]).map((d) => [d.day, before[d.day]]));
	let fresh = 0, saving = Promise.resolve();
	const save = () => {
		if (!store || !fresh) return saving;
		fresh = 0;
		return saving = saving.then(() => store.put({ days: { ...kept } })).catch(() => undefined);
	};
	const visitsOf = async (d) => {
		if (kept[d.day]) return kept[d.day];
		const r = await api.sessions(d.start, d.end - 1);
		// A day without a visit may be an answer in another shape: asked again. `until`: an answer that stops before the day's end.
		if (r.visits > 0 && !r.until && endAt >= d.end + SETTLE_MS) {
			kept[d.day] = { visits: r.visits, visitors: r.visitors };
			if (++fresh >= SAVE_EVERY) void save();
		}
		return r;
	};

	const [soloReads, firsts, visitDays, stats, screens, offers, formats, results] = await Promise.all([
		solo ? Promise.all(solo.map((e) => safe(`${e.event}${e.mode ? ` (${e.mode})` : ''} par jour`, async () =>
			seriesByDay(await api.series(e.event, e.mode ? { epf0: `1.eq.mode.${e.mode}` } : {}, startAt, endAt), e.event)))) : null,
		safe('app_open first par jour', async () => seriesByDay(await api.series('app_open', { epf0: '1.eq.first.yes' }, startAt, endAt), 'app_open')),
		Promise.all(days.map((d) => safe(`visites ${d.day}`, () => visitsOf(d)))),
		safe('durée des visites', () => api.stats(startAt, endAt)),
		safe('écrans', () => api.paths(startAt, endAt, TOP_SCREENS)),
		safe('ad_offer', () => api.values('ad_offer', 'placement', startAt, endAt)),
		safe('ad_start', () => api.values('ad_start', 'format', startAt, endAt)),
		safe('ad_rewarded', () => api.values('ad_rewarded', 'result', startAt, endAt)),
	]);

	await save();

	let soloGames = null;
	if (solo && soloReads && soloReads.every(Boolean)) {
		const events = solo.map((e, i) => ({ event: e.event, mode: e.mode ?? null, label: e.label, total: [...soloReads[i].values()].reduce((s, n) => s + n, 0) }));
		const byDay = new Map();
		for (const m of soloReads) for (const [day, n] of m) byDay.set(day, (byDay.get(day) ?? 0) + n);
		if (events.some((e) => e.total > 0)) soloGames = { events, days: days.map((d) => ({ day: d.day, games: byDay.get(d.day) ?? 0 })) };
	}
	const newPlayers = firsts && firsts.size ? list(firsts) : null;
	const visits = visitDays.some(Boolean)
		? days.map((d, i) => ({ day: d.day, visits: visitDays[i]?.visits ?? null, visitors: visitDays[i]?.visitors ?? null }))
		: null;
	// Umami times only the visits that showed a screen: an app sending events only has none.
	const visitTime = stats && stats.pageviews > 0 && stats.visits > 0 ? { seconds: stats.totaltime / stats.visits, visits: stats.visits } : null;
	return {
		generatedAt: now.toISOString(),
		id: String(site.id),
		days: GAME_DAYS,
		soloGames,
		newPlayers,
		visits,
		visitTime,
		screens: screens?.length ? screens.slice(0, TOP_SCREENS) : null,
		rewarded: rewardedFunnel(offers, formats, results),
		errors,
	};
}
