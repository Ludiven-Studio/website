// Games per Paris day over the last GAME_DAYS days, per app: duels from Umami (match_start.mode), and the games an
// app records in its own table (counted per day, never read).
import { parisDay, parisMidnight } from './campaigns.mjs';

export const GAME_DAYS = 28;

/** The match_start modes played between phones, and how many starts one game sends: each phone sends its own in a
 *  Pétanque Game online match, only the host in a DroneBattle Wi-Fi duel. Any app sending one of them shows up. */
export const DUEL_MODES = { online: 2, duel_wifi: 1 };

/** The apps' own tables of games: rows counted per day of `column`. */
export const DB_GAME_DAYS = [
	{ app: 'petanque-meet', table: 'meetup_events', column: 'starts_at', where: [['eq', 'status', 'open']] },
];

const DAY = 86_400_000;
const fail = (errors, what, e) => {
	errors.push(`${what}: ${String(e?.message ?? e).slice(0, 160)}`);
	return null;
};

/** The last n Paris days, oldest first: each day's first instant and the next day's (today's ends now). */
export function lastParisDays(now, n = GAME_DAYS) {
	const t = now.getTime();
	// Noon of today, minus whole days: an hour of daylight saving never moves it off its day.
	const noon = parisMidnight(parisDay(t)) + DAY / 2;
	return Array.from({ length: n }, (_, i) => {
		const day = parisDay(noon - (n - 1 - i) * DAY);
		const start = parisMidnight(day);
		// 26 h later is always the next day, even across a 23 h or 25 h day.
		return { day, start, end: Math.min(parisMidnight(parisDay(start + 26 * 3_600_000)), t) };
	});
}

/** One app's duels per day. values(event, property, startAt, endAt) → [{ key, count }]. Null when no day saw a duel
 *  mode; a day Umami refused has null games and an error line. */
export async function umamiGameDays(values, now, errors) {
	const days = lastParisDays(now);
	const read = await Promise.all(days.map((d) =>
		Promise.resolve().then(() => values('match_start', 'mode', d.start, d.end - 1)).catch((e) => fail(errors, `match_start.mode ${d.day}`, e))));
	const modes = new Set();
	const rows = days.map((d, i) => {
		if (!read[i]) return { day: d.day, games: null, starts: null };
		let games = 0, starts = 0;
		for (const c of read[i]) {
			const mode = String(c.key).toLowerCase();
			if (!Object.hasOwn(DUEL_MODES, mode)) continue;
			modes.add(mode);
			starts += c.count;
			games += c.count / DUEL_MODES[mode];
		}
		return { day: d.day, games, starts };
	});
	if (!modes.size) return null;
	return { source: 'umami', modes: [...modes].sort().map((mode) => ({ mode, startsPerGame: DUEL_MODES[mode] })), days: rows };
}

/** Sent once a scan has measured something (Pétanque Scan, 3D or photo): the app plays no game, its scans are shown. */
export const SCAN_EVENT = 'scan_completed';

/** An app's scans per day. perDay(startAt, endAt) → a Map day → count per store host. Null without a scan or when the
 *  reading failed (an error line says it). */
export async function umamiScanDays(perDay, now, errors) {
	const days = lastParisDays(now);
	const maps = await Promise.resolve().then(() => perDay(days[0].start, now.getTime())).catch((e) => fail(errors, `${SCAN_EVENT} par jour`, e));
	if (!maps?.some((m) => m.size)) return null;
	return { source: 'umami', unit: 'scan', days: days.map((d) => ({ day: d.day, games: maps.reduce((s, m) => s + (m.get(d.day) ?? 0), 0) })) };
}

/** Each app's recorded games per day through reader.count(table, where): one exact count a day, no row read. */
export async function dbGameDays(reader, now, errors, specs = DB_GAME_DAYS) {
	const days = lastParisDays(now);
	const iso = (t) => new Date(t).toISOString();
	return Promise.all(specs.map(async (s) => {
		const counts = await Promise.all(days.map((d) =>
			Promise.resolve().then(() => reader.count(s.table, [...s.where, ['gte', s.column, iso(d.start)], ['lt', s.column, iso(d.end)]]))
				.catch((e) => fail(errors, `${s.table} ${d.day}`, e))));
		return { app: s.app, source: 'db', days: days.map((d, i) => ({ day: d.day, games: counts[i] })) };
	}));
}
