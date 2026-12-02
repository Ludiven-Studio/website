// shot-prizes' rules, apart so they are tested without a database or Unity (shotPrizes_test.ts).
// Pétanque Game's shooting challenge pays the best places of its Unity Leaderboards rankings: the day's
// best ten, the week's best fifty, less and less down the ranking (owner's call, 2026-11-17). The same table
// as the game's ShotChallenge.DayPrizes / WeekPrizes.

export const DAY_BOARD = 'shots_day';
export const WEEK_BOARD = 'shots_week';
/** The classic challenge's rankings (20 shots, owner's call 2026-12-02), paid as the quick one's. */
export const CLASSIC_DAY_BOARD = 'shots20_day';
export const CLASSIC_WEEK_BOARD = 'shots20_week';

/** (last rank, coins), best first. */
export const DAY_PRIZES: readonly [number, number][] = [[1, 500], [2, 300], [3, 200], [4, 150], [5, 125], [6, 100], [7, 90], [8, 80], [9, 70], [10, 60]];
export const WEEK_PRIZES: readonly [number, number][] = [[1, 2000], [2, 1200], [3, 800], [10, 400], [20, 200], [50, 100]];

/** Rows older than this go (pg_cron's own purge, apart from the snapshots): the game claims within days. */
export const KEEP_DAYS = 30;

/** The prizes a player may still claim: those kept in the last `KEEP_DAYS` days, by when they were kept (a week's
 * period starts 7 days before it closes), as long as the purge keeps them. ISO instant for created_at. */
export const claimSince = (now: number): string => new Date(now - KEEP_DAYS * 86_400_000).toISOString();

/** Lines read beyond the paid places, for the deleted accounts' lines skipped. */
export const SPARE_LINES = 20;

/** `rank` from 1. */
export function prize(week: boolean, rank: number): number {
	if (!(rank >= 1)) return 0;
	for (const [last, coins] of week ? WEEK_PRIZES : DAY_PRIZES) if (rank <= last) return coins;
	return 0;
}

/** How many places a ranking pays. */
export const paidPlaces = (week: boolean): number => (week ? WEEK_PRIZES : DAY_PRIZES).at(-1)![0];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date): string => d.toISOString().slice(0, 10);

/**
 * The periods closing on `day` (UTC, « YYYY-MM-DD », sent by the cron job as computed a minute before
 * midnight): the day, and the week on a Sunday (the week runs Monday to Sunday, as the game's rankings reset).
 * Each period is named by its first day. Null when `day` is not today at `now`: past midnight Unity has reset
 * the rankings, and reading them would close the finished period empty.
 */
export function closing(day: string, now: Date): { board: string; week: boolean; period: string }[] | null {
	if (!DAY_RE.test(day) || day !== iso(now)) return null;
	const d = new Date(day + 'T00:00:00Z');
	const out: Period[] = [];
	for (const pair of PAIRS) {
		if (d.getTime() + DAY_MS < pair.firstEnd) continue;
		out.push({ board: pair.day, week: false, period: day });
		if (d.getUTCDay() === 0) out.push({ board: pair.week, week: true, period: iso(new Date(d.getTime() - 6 * DAY_MS)) });
	}
	return out;
}

export const DAY_MS = 86_400_000;

/** A period's first instant and its end (Unity's reset), in ms. */
export function bounds(week: boolean, period: string): { start: number; end: number } {
	const start = Date.parse(period + 'T00:00:00Z');
	return { start, end: start + (week ? 7 : 1) * DAY_MS };
}

/**
 * When the snapshot reads the closing rankings a last time: 10 s before Unity's reset. Unity's Admin API reads only
 * the live ranking (a reset one only if archived, and the game's rankings are not: an archive keeps every name for
 * good), so the last seconds before the reset are never counted; the reading a minute earlier stays the fallback.
 */
export const LAST_READ_MS = 10_000;

/** No reading of a period starts later than this before its end: it could come back from the reset ranking. */
export const READ_MARGIN_MS = 2_000;

/** Nor sooner than this after its start: Unity resets « to the minute », so the last period may still be there. */
export const READ_AFTER_START_MS = 5 * 60_000;

/** Whether a reading started at `startedAt` may stand for the period: after its start and before the reset, with margins. */
export function readable(week: boolean, period: string, startedAt: number): boolean {
	const { start, end } = bounds(week, period);
	return startedAt >= start + READ_AFTER_START_MS && startedAt < end - READ_MARGIN_MS;
}

export interface Period {
	board: string;
	week: boolean;
	period: string;
}

/** The periods running at `now`: the day, and the week from its Monday. */
export function openPeriods(now: Date): Period[] {
	const day = iso(now);
	const monday = new Date(Date.parse(day + 'T00:00:00Z') - ((now.getUTCDay() + 6) % 7) * DAY_MS);
	const out: Period[] = [];
	for (const pair of PAIRS) {
		if (bounds(false, day).end < pair.firstEnd) continue;
		out.push({ board: pair.day, week: false, period: day }, { board: pair.week, week: true, period: iso(monday) });
	}
	return out;
}

/** How far back a run looks for a period left unclosed. */
export const CATCH_UP_DAYS = 8;

/** The first reset the server snapshotted (2026-11-17's day): earlier periods were never kept. */
export const FIRST_END = Date.parse('2026-11-18T00:00:00Z');

/** The classic rankings' first reset kept: the first midnight after this function's deploy (set it at deploy time),
 * so the days before it are not caught up as missed. */
export const CLASSIC_FIRST_END = Date.parse('2026-12-04T00:00:00Z');

/** Each pair of rankings, day and week, and its first reset kept. */
export const PAIRS: readonly { day: string; week: string; firstEnd: number }[] = [
	{ day: DAY_BOARD, week: WEEK_BOARD, firstEnd: FIRST_END },
	{ day: CLASSIC_DAY_BOARD, week: CLASSIC_WEEK_BOARD, firstEnd: CLASSIC_FIRST_END },
];

/** The periods that ended in the last `CATCH_UP_DAYS` days (none before `FIRST_END`), by start. */
export function endedPeriods(now: Date): Period[] {
	const today = Date.parse(iso(now) + 'T00:00:00Z');
	const out: Period[] = [];
	for (const pair of PAIRS) {
		const from = Math.max(now.getTime() - CATCH_UP_DAYS * DAY_MS, pair.firstEnd);
		for (let start = today - (CATCH_UP_DAYS + 7) * DAY_MS; start < today; start += DAY_MS) {
			const period = iso(new Date(start));
			for (const week of [false, true]) {
				if (week && new Date(start).getUTCDay() !== 1) continue;
				const { end } = bounds(week, period);
				if (end >= from && end <= now.getTime()) out.push({ board: week ? pair.week : pair.day, week, period });
			}
		}
	}
	return out;
}

/** One line of Unity's Leaderboards Admin API « Get Scores ». */
export interface UnityScore {
	playerId: string;
	rank: number; // from 0
	score: number;
	metadata?: string;
}

export interface PrizeRow {
	board: string;
	period: string;
	player_id: string;
	rank: number;
	score: number;
	coins: number;
}

/** A line the game marked gone as its account was deleted (metadata « gone »: "1"). */
function gone(metadata: string | undefined): boolean {
	if (!metadata) return false;
	try {
		return JSON.parse(metadata)?.gone === '1';
	} catch {
		return false;
	}
}

/** The value's time part, in 1e-9 units below the fives (/100) and threes (/1e4): 99 999 − the series' tenths of a
 *  second, so the fastest series ranks first on a tie (Pétanque Game 1.0.26, Raphaël's call, 2026-12-09). */
const TIME_UNITS = 100_000;

/** The shortest series a board pays, in tenths of a second: 0.3 s a boule, 10 boules quick, 20 classic. */
export const MIN_SERIES_TENTHS: Readonly<Record<string, number>> = { shots_day: 30, shots_week: 30, shots20_day: 60, shots20_week: 60 };

/** The series' time in tenths of a second, or null for a value with no time part (1.0.24, the first 1.0.26). */
export function seriesTenths(value: number): number | null {
	if (!Number.isFinite(value)) return null;
	const part = Math.round((value - Math.floor(value)) * 1e9) % TIME_UNITS;
	return part === 0 ? null : TIME_UNITS - 1 - part;
}

/** A series faster than a human can throw: paid nothing, skipped like a deleted account's line. */
export function tooFast(board: string, value: number): boolean {
	const t = seriesTenths(value);
	return t !== null && t < (MIN_SERIES_TENTHS[board] ?? 0);
}

/**
 * The rows to keep from a ranking's best lines, in Unity's order: deleted accounts' lines (as the game's screen shows
 * them) and series too fast to be thrown skipped, the places counted again without them; the paid places with a
 * score over 0, no name. The score is the value's whole part (its fractions only break ties in the game).
 */
export function rowsFrom(results: UnityScore[], board: string, week: boolean, period: string): PrizeRow[] {
	const rows: PrizeRow[] = [];
	let rank = 0;
	for (const r of [...results].sort((a, b) => a.rank - b.rank)) {
		if (gone(r.metadata) || typeof r.playerId !== 'string' || r.playerId.length === 0) continue;
		if (tooFast(board, r.score)) continue;
		rank++;
		const score = Math.floor(r.score + 1e-6);
		const coins = score > 0 ? prize(week, rank) : 0;
		if (coins > 0) rows.push({ board, period, player_id: r.playerId, rank, score, coins });
	}
	return rows;
}

/** The public file the game reads instead of calling « mine » (no invocation): bucket game-data, made by migration
 * 20261208120000. */
export const PRIZES_BUCKET = 'game-data';
export const PRIZES_PATH = 'petanquegame/shot-prizes.json';
/** The CDN may serve a copy this old: a fresh close shows within about five minutes. */
export const PRIZES_CACHE_SECONDS = 300;

/** A player's key in the file: lowercase hex SHA-256 of « shot-prizes: » and the Unity player id. The file names
 * no player id; the game computes its own key. */
export async function prizeKey(playerId: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('shot-prizes:' + playerId));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface KeptPrize { player_id: string; board: string; period: string; rank: number; score: number; coins: number }
export interface PrizesFile {
	v: 1;
	generatedAt: string;
	since: string;
	prizes: Record<string, { board: string; period: string; rank: number; score: number; coins: number }[]>;
}

/** The file from the rows « mine » would give each player (kept since `claimSince`), oldest period first. `now` is
 *  when the rows were read: it orders two publishes that overlap (see `newerThan`). */
export async function prizesFile(rows: KeptPrize[], now: number): Promise<PrizesFile> {
	const prizes: PrizesFile['prizes'] = {};
	const sorted = [...rows].sort((a, b) => a.period.localeCompare(b.period) || a.board.localeCompare(b.board));
	for (const { player_id, board, period, rank, score, coins } of sorted) {
		(prizes[await prizeKey(player_id)] ??= []).push({ board, period, rank, score, coins });
	}
	return { v: 1, generatedAt: new Date(now).toISOString(), since: claimSince(now), prizes };
}

/** True when the file online was read from the table after `readAt`: a slower publish must not put back what a
 *  later one removed (a forgotten player's rows) or hide what it added. An unreadable file counts as older. */
export function newerThan(online: string | null, readAt: number): boolean {
	if (!online) return false;
	try {
		const at = Date.parse(JSON.parse(online)?.generatedAt);
		return Number.isFinite(at) && at > readAt;
	} catch {
		return false;
	}
}
