// Daily leaderboard via Supabase REST (no SDK — keeps the bundle small).
// Inactive until SUPABASE_URL + SUPABASE_ANON_KEY are set in src/data/site.ts.

import { dateSeed } from '../games/prng';
import { boardOpen, challengeDay, challengeDayOrdinal, challengeWeekday } from './day';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../data/site';
import { cleanPlayerName } from './names';
import { trackGame } from './analytics';
import { recordDailyDone } from './streak';
import { earn } from './wallet';

export type Metric = 'time' | 'score';
export interface ScoreRow {
	name: string;
	value: number;
	created_at?: string;
}

export const leaderboardEnabled = (): boolean => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** The puzzle "day" as YYYY-MM-DD, shared by everyone — see lib/day. */
export const todayKey = (d: Date = new Date()): string => challengeDay(d);

const hashStr = (s: string): number => {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
};

/** Deterministic seed (client fallback): same date + game → same grid. */
export const dailySeed = (gameId: string, d: Date = new Date()): number =>
	(Math.imul(dateSeed(d), 2654435761) ^ hashStr(gameId)) >>> 0;

const WEEKDAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
export const dailyWeekdayLabel = (d: Date = new Date()): string => WEEKDAYS_FR[challengeWeekday(d)];

// Sun..Sat → difficulty tier: Mon/Tue facile, Wed/Thu/Fri moyen, Sat/Sun difficile.
const TIER_BY_WEEKDAY = [2, 0, 0, 1, 1, 1, 2];

/** Difficulty tier 0..2, easier early week → harder weekend (client fallback). */
export const dailyDifficultyIndex = (d: Date = new Date()): number => TIER_BY_WEEKDAY[challengeWeekday(d)];

/**
 * How many dailies of the same tier came before this one. A tier only comes round 2-3 days
 * a week, so content walked without repetition needs this dense counter, not the day number.
 */
export const dailyTierOrdinal = (d: Date = new Date()): number => {
	const ord = challengeDayOrdinal(d);
	const weekdayOf = (o: number): number => (o + 4) % 7; // day 0 = 1970-01-01, a Thursday
	const tier = TIER_BY_WEEKDAY[weekdayOf(ord)];
	const weeks = Math.floor(ord / 7);
	let n = weeks * TIER_BY_WEEKDAY.filter((t) => t === tier).length;
	for (let i = weeks * 7; i < ord; i++) if (TIER_BY_WEEKDAY[weekdayOf(i)] === tier) n++;
	return n;
};

const NAME_KEY = 'ludiven-player';
/** The stored name, '' when the filter refuses it (one saved before the filter existed). */
export const playerName = (): string => {
	try {
		return cleanPlayerName(localStorage.getItem(NAME_KEY) || '');
	} catch {
		return '';
	}
};
/** False, and nothing saved, when the leaderboards' filter refuses the name (src/lib/names.ts). */
export const setPlayerName = (name: string): boolean => {
	const clean = cleanPlayerName(name);
	if (!clean) return false;
	try {
		localStorage.setItem(NAME_KEY, clean);
	} catch {
		/* ignore */
	}
	return true;
};

/** Snapshot of today's daily attempt (one try per device, resumable). */
export interface DailyRun {
	/** Chrono epoch, NOT a real date: games read it as `Date.now() - startedAt`. It is
	 *  rebased on load so time spent away from the game is not billed — see elapsedMs. */
	startedAt: number;
	done: boolean;
	finalTime?: number;
	seed?: number;
	diffIndex?: number;
	state?: unknown; // game-specific (e.g. Sudoku entries)
	/** Play time accrued so far, stamped on every save. Leaving the page and coming back
	 *  resumes from this instead of the wall clock, so a break costs nothing. */
	elapsedMs?: number;
	// The player asked to see the solution instead of finishing. The attempt is spent
	// (no replay today) but it earned nothing: no score, no streak, no cocoins.
	abandoned?: boolean;
	/** This board's reward was paid, by this tab or another: never twice. Written by saveDailyRun. */
	paid?: boolean;
}

const keyFor = (game: string, day: string): string => `ludiven-dailyrun-${game}-${day}`;

/* The day of the board on screen, set when a game opens its daily (loadDailyRun). A run opened at 23:59
   and finished at 00:01 belongs to that day: saving it under the new day would spend tomorrow's attempt
   with yesterday's board. Every save, checkpoint and read follows it until the next open, which moves to
   today unless the pinned run is still in progress and its board still takes it (then it resumes). */
const openedDay = new Map<string, string>();

/** Forget the opened days: for tests, whose stores start empty. */
export const resetDailyDays = (): void => openedDay.clear();

function runDay(game: string): string {
	return openedDay.get(game) ?? todayKey();
}

/** The day of the daily board on screen (after loadDailyRun): today, or the pinned day of a run resumed past midnight. */
export const dailyRunDay = (game: string): string => runDay(game);

/** The day of a leaderboard: its game's daily on screen, else today. A few boards go by « <game>-t » (the timed ones). */
export const boardDay = (board: string): string => openedDay.get(board) ?? openedDay.get(board.replace(/-t$/, '')) ?? todayKey();

function dayToOpen(game: string): string {
	const pinned = openedDay.get(game);
	const today = todayKey();
	if (!pinned || pinned === today) return today;
	try {
		const run = decodeRun(localStorage.getItem(keyFor(game, pinned)));
		if (run && !run.done && boardOpen(pinned)) return pinned;
	} catch {
		/* storage unavailable */
	}
	return today;
}

const runKey = (game: string): string => keyFor(game, runDay(game));

/** Dailies that are a fixed-duration race rather than a chrono. Their countdown has to
 *  keep burning while the player is away, or the blitz could be solved a slice at a time. */
const WALL_CLOCK_DAILIES = new Set(['meli-melo']);

/** A stored run, or null when it is missing, truncated or not a run (a full disk, an old bug, a hand edit). */
function decodeRun(raw: string | null): DailyRun | null {
	if (!raw) return null;
	try {
		const run = JSON.parse(raw) as Partial<DailyRun> | null;
		if (!run || typeof run !== 'object' || Array.isArray(run)) return null;
		if (typeof run.done !== 'boolean') return null;
		// A finished run stays finished whatever its chrono: losing it would hand out a second attempt.
		if (!run.done && !Number.isFinite(run.startedAt)) return null;
		if (run.elapsedMs != null && !Number.isFinite(run.elapsedMs)) delete run.elapsedMs;
		if (run.finalTime != null && !Number.isFinite(run.finalTime)) delete run.finalTime;
		// The games read their tier by this index: out of range, some have no board to show.
		if (run.diffIndex != null && ![0, 1, 2].includes(run.diffIndex)) delete run.diffIndex;
		// No seed, no board: an unfinished run without one starts over, a finished one stays spent.
		if (run.seed != null && !Number.isFinite(run.seed)) {
			if (!run.done) return null;
			run.seed = 0;
		}
		return run as DailyRun;
	} catch {
		return null;
	}
}

/** Open today's daily (or resume the one in progress): call it when the board is laid out. */
export function loadDailyRun(game: string): DailyRun | null {
	openedDay.set(game, dayToOpen(game));
	return readDailyRun(game);
}

/** The run of the board on screen, without opening a new day: for a game that reads it mid-play. */
export function readDailyRun(game: string): DailyRun | null {
	try {
		const run = decodeRun(localStorage.getItem(runKey(game)));
		if (!run) return null;
		// Hand back an epoch that already discounts the break. Runs saved before elapsedMs
		// existed have none, and keep their old wall-clock behaviour.
		if (!run.done && run.elapsedMs != null && !WALL_CLOCK_DAILIES.has(game))
			return { ...run, startedAt: Date.now() - run.elapsedMs };
		return run;
	} catch {
		return null;
	}
}

export function saveDailyRun(game: string, run: DailyRun): void {
	try {
		// One-shot Umami events (first save of the day = daily played; first save with done = daily finished).
		const prevRaw = localStorage.getItem(runKey(game));
		const prev = decodeRun(prevRaw);
		// Another tab may have finished this board already: its reward is not paid again when this one ends.
		const paid = prev?.done === true || prev?.paid === true;
		const stamped = { ...run, ...(run.done ? {} : { elapsedMs: Math.max(0, Date.now() - run.startedAt) }), ...(paid ? { paid } : {}) };
		localStorage.setItem(runKey(game), JSON.stringify(stamped));
		if (prevRaw === null) trackGame(game, 'daily_played');
		if (run.done) {
			// An unreadable previous run must not stop the reward: the new one is already written.
			if (!paid) {
				if (run.abandoned) {
					trackGame(game, 'daily_revealed');
				} else {
					trackGame(game, 'daily_done');
					recordDailyDone(game, runDay(game)); // first completion of that board → advance the streaks
					earn(10); // cocoins bonus for finishing a daily challenge
				}
			}
		}
	} catch {
		/* ignore */
	}
}

/** Bank the chrono without touching the board — for when the page is hidden mid-thought.
 *  Saves only happen on a move, so without this a long pause after the last move would
 *  rewind to that move. Ignores a finished run. */
export function checkpointDailyClock(game: string, elapsedMs: number): void {
	try {
		const raw = localStorage.getItem(runKey(game));
		if (!raw) return;
		const run = decodeRun(raw);
		if (!run || run.done) return;
		run.elapsedMs = Math.max(0, Math.round(elapsedMs));
		localStorage.setItem(runKey(game), JSON.stringify(run));
	} catch {
		/* ignore */
	}
}

const headers = (): Record<string, string> => ({
	apikey: SUPABASE_ANON_KEY,
	Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
	'Content-Type': 'application/json',
});

/** Daily seed + difficulty from the server (authoritative, unpredictable).
 *  Falls back to a date-derived seed when Supabase is off or unreachable. */
export async function getDaily(gameId: string): Promise<{ seed: number; diffIndex: number }> {
	const fallback = { seed: dailySeed(gameId), diffIndex: dailyDifficultyIndex() };
	if (!leaderboardEnabled()) return fallback;
	// Bound the fetch: a hung connection must not leave the daily stuck on loading.
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), 4000);
	try {
		const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_daily`, {
			method: 'POST',
			headers: headers(),
			body: JSON.stringify({ p_game: gameId }),
			signal: ctrl.signal,
		});
		if (!res.ok) return fallback;
		const rows = await res.json();
		const row = Array.isArray(rows) ? rows[0] : rows;
		if (!row || row.seed == null) return fallback;
		return { seed: Number(row.seed) >>> 0, diffIndex: Number(row.diff_index) || 0 };
	} catch {
		return fallback;
	} finally {
		clearTimeout(timer);
	}
}

/** False when there is nothing to send or the server refuses it; throws when it never got there, so the board offers a retry. */
async function submitScore(game: string, value: number, metric: Metric, day: string): Promise<boolean> {
	if (!leaderboardEnabled()) return false;
	value = Math.round(value); // p_value is a bigint: a fractional value (e.g. Drift lap ms) would 404 the RPC
	const name = playerName().trim();
	if (!name) return false;
	// The RPC is the only write path, and it only accepts the games not yet in SECURED_GAMES
	// (see the allow-list in supabase/migrations/20260923120000_legacy_scores_harden.sql).
	const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_score`, {
		method: 'POST',
		headers: headers(),
		body: JSON.stringify({ p_game: game, p_day: day, p_name: name, p_value: value, p_metric: metric }),
	});
	if (res.status >= 500 || res.status === 429) throw new Error(`submit_score ${res.status}`);
	return res.ok;
}

/** By pseudo: the board keeps one line a name, and two people may share a device. */
const bestKey = (game: string, day: string): string => `ludiven-dailybest-${game}-${day}-${playerName().trim().toLowerCase()}`;

/** Submit only when it beats the player's own best of the day (fewer rows). */
export async function submitDaily(game: string, value: number, metric: Metric, day: string = todayKey()): Promise<boolean> {
	value = Math.round(value); // the RPC's p_value is bigint — never send a fractional value (e.g. Drift lap ms)
	// One key for the whole call: an answer arriving after midnight must not set tomorrow's best.
	const key = bestKey(game, day);
	let prev: number | null = null;
	try {
		const v = localStorage.getItem(key);
		const n = v == null ? NaN : Number(v);
		prev = Number.isFinite(n) ? n : null;
	} catch {
		/* ignore */
	}
	const better = prev == null || (metric === 'time' ? value < prev : value > prev);
	if (!better) return false;
	const ok = await submitScore(game, value, metric, day);
	if (ok) {
		try {
			localStorage.setItem(key, String(value));
		} catch {
			/* ignore */
		}
	}
	return ok;
}

const PAGE = 1000, MAX_PAGES = 10;
/** Every row of a read: the API hands out at most 1000 a request, whatever the limit asks. `query` must set an order. */
export async function readAllRows<T>(query: string): Promise<T[]> {
	const rows: T[] = [];
	for (let p = 0; p < MAX_PAGES; p++) {
		const res = await fetch(`${SUPABASE_URL}/rest/v1/${query}&limit=${PAGE}&offset=${p * PAGE}`, { headers: headers() });
		if (!res.ok) throw new Error(`leaderboard ${res.status}`);
		const page: T[] = await res.json();
		rows.push(...page);
		if (page.length < PAGE) break;
	}
	return rows;
}

/** Best entry + unique-player count per game for a day — powers the
    "record du jour" and "N participants" on cards. */
export async function fetchDailyTops(day: string = todayKey()): Promise<Record<string, { name: string; value: number; players: number }>> {
	if (!leaderboardEnabled()) return {};
	try {
		const rows = await readAllRows<{ game: string; name: string; value: number; metric: Metric }>(
			`scores?day=eq.${day}&select=game,name,value,metric&order=created_at.asc,game.asc,name.asc`);
		const best: Record<string, { name: string; value: number; players: number }> = {};
		const players: Record<string, Set<string>> = {};
		for (const r of rows) {
			(players[r.game] ??= new Set()).add(r.name.toLowerCase());
			const cur = best[r.game];
			const better = !cur || (r.metric === 'time' ? r.value < cur.value : r.value > cur.value);
			if (better) best[r.game] = { name: r.name, value: r.value, players: 0 };
		}
		for (const g in best) best[g].players = players[g].size;
		return best;
	} catch {
		return {};
	}
}

/** Top-N for a game on a day. Dedupes to each player's best entry.
    Throws on transport/HTTP failure so the UI can tell "empty" from "unreachable". */
export async function fetchLeaderboard(
	game: string,
	metric: Metric,
	day: string = todayKey(),
	limit = 50,
): Promise<ScoreRow[]> {
	if (!leaderboardEnabled()) return [];
	const order = metric === 'time' ? 'value.asc' : 'value.desc';
	const res = await fetch(
		`${SUPABASE_URL}/rest/v1/scores?game=eq.${encodeURIComponent(game)}&day=eq.${day}&select=name,value,created_at&order=${order},created_at.asc&limit=${limit}`,
		{ headers: headers() },
	);
	if (!res.ok) throw new Error(`leaderboard ${res.status}`);
	const rows: ScoreRow[] = await res.json();
	// Keep each player's best (rows already ordered best-first).
	const seen = new Set<string>();
	const out: ScoreRow[] = [];
	for (const r of rows) {
		const key = r.name.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(r);
	}
	return out;
}
