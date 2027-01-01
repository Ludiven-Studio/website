// Levels-mode progression client. Talks to the `submit-level` Edge Function
// (server-side best-retained upsert) and reads the RLS-protected game_progress
// table. Mirrors to localStorage for instant paint + offline play.
//
// A game opts into levels mode by exporting a LevelPlan (see below) and calling
// getProgression / submitLevel — no per-game backend change beyond its games row.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../data/site';
import { leaderboardEnabled } from './leaderboard';
import { playerId } from './scores';
import { hasUnlock } from './wallet';

// Stays 100: ~30 levels.ts use it as the ramp denominator, so raising it would flatten
// every difficulty curve. The Expert pack raises `plan.count` instead.
export const LEVEL_COUNT = 100;

/** Result of a finished level run. `score` = time in centiseconds (time games) or points (score games).
    `stat` is an optional secondary metric a game may use for its star rule (e.g. lives left, hints used). */
export interface LevelResult {
	score: number;
	won: boolean;
	stat?: number;
	raw?: Record<string, unknown>;
}

/** Per-game difficulty ramp + star rules. Cfg is the game's own difficulty shape. */
export interface LevelPlan<Cfg> {
	count: number; // LEVEL_COUNT
	metric: 'time' | 'score'; // decides best-retained direction (time = lower is better)
	config(level: number): Cfg;
	/** Stars earned for a finished run — 0 = failed (no unlock). */
	stars(level: number, r: LevelResult): 0 | 1 | 2 | 3;
	/** Human hint of the 2★ / 3★ targets, shown in the UI. */
	starHint(level: number): { two: string; three: string };
}

export interface GameProgress {
	stars: Record<number, 1 | 2 | 3>; // level → best stars (absent = never cleared)
	best: Record<number, number>; // level → best score/time
	count?: number; // effective level cap — the plan's, once the Expert pack is bought
}

const emptyProgress = (): GameProgress => ({ stars: {}, best: {} });

export interface ExtendOpts<Cfg> {
	/** Which base level an extended level replays. Default: the upper half, in order. */
	mapBack?(level: number, baseCount: number): number;
	/** The real hardening, written per game — this is where the Expert notch goes. */
	configExt(base: Cfg, level: number, baseLevel: number): Cfg;
}

/** Deterministic reshuffle of a level seed, so 101-200 are new boards, not replays. */
const mixSeed = (seed: number, level: number): number => {
	let x = (Math.imul(seed | 0, 2654435761) ^ Math.imul(level, 40503)) >>> 0;
	x = Math.imul(x ^ (x >>> 16), 2246822507) >>> 0;
	x = Math.imul(x ^ (x >>> 13), 3266489909) >>> 0;
	return ((x ^ (x >>> 16)) >>> 0) % 1_000_000;
};

/**
 * Double a game's level plan: 101-200 replay the upper half of the ramp with a fresh seed
 * and the game's own hardening on top. `count` is a getter, so LevelOutcome and useLevels
 * pick the new cap up on their own the moment the pack is bought.
 */
export function extendPlan<Cfg>(gameId: string, plan: LevelPlan<Cfg>, opts: ExtendOpts<Cfg>): LevelPlan<Cfg> {
	const base = plan.count;
	// The extended half stretches the upper half of the ramp over twice as many levels.
	const start = Math.floor(base / 2) + 1;
	const back = (l: number): number => Math.max(1, Math.min(base, opts.mapBack
		? opts.mapBack(l, base)
		: base <= 1 ? 1 : start + Math.floor(((l - base - 1) * (base - start)) / (base - 1))));
	return {
		get count(): number {
			return hasUnlock(gameId) ? base * 2 : base;
		},
		metric: plan.metric,
		config(level: number): Cfg {
			if (level <= base) return plan.config(level);
			const b = back(level);
			const cfg = { ...plan.config(b) } as Cfg & { seed?: number };
			if (typeof cfg.seed === 'number') cfg.seed = mixSeed(cfg.seed, level);
			return opts.configExt(cfg, level, b);
		},
		// Plans grade with `this.config(level)`. Past the base count that has to resolve to the
		// hardened config, so `this` is swapped for one that hands back exactly that.
		stars(level, r) {
			if (level <= base) return plan.stars(level, r);
			const cfg = this.config(level);
			return plan.stars.call({ ...plan, config: () => cfg }, back(level), r);
		},
		starHint(level) {
			if (level <= base) return plan.starHint(level);
			const cfg = this.config(level);
			return plan.starHint.call({ ...plan, config: () => cfg }, back(level));
		},
	};
}

const localKey = (gameId: string): string => `ludiven-progress-${gameId}`;

/** Keep only level numbers mapped to valid values: a string or a list here would throw on the next win. */
function levels<T>(value: unknown, keep: (v: number) => T | null): Record<number, T> {
	const out: Record<number, T> = {};
	if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
	for (const [k, v] of Object.entries(value)) {
		const level = Number(k);
		const ok = Number.isInteger(level) && level >= 1 && typeof v === 'number' ? keep(v) : null;
		if (ok !== null) out[level] = ok;
	}
	return out;
}

function loadLocal(gameId: string): GameProgress {
	try {
		const raw = localStorage.getItem(localKey(gameId));
		if (!raw) return emptyProgress();
		const p = JSON.parse(raw) as Partial<GameProgress> | null;
		return { stars: levels(p?.stars, (v) => (v === 1 || v === 2 || v === 3 ? v : null)), best: levels(p?.best, (v) => (Number.isFinite(v) ? v : null)) };
	} catch {
		return emptyProgress();
	}
}

function saveLocal(gameId: string, p: GameProgress): void {
	try {
		localStorage.setItem(localKey(gameId), JSON.stringify(p));
	} catch {
		/* storage unavailable — stay in memory only */
	}
}

/** The stars a win adds to the best already had. `shown`: what the page knows, older than the storage once another tab has
 *  cleared the level, or a replay ended before the server answered. */
export const starsGained = (gameId: string, level: number, stars: number, shown: number): number =>
	Math.max(0, stars - Math.max(shown, loadLocal(gameId).stars[level] ?? 0));

/** A cleared level the server has not confirmed: kept before it is sent, so a lost network or a closed page sends it later.
 *  The server keeps the best: sent twice, it changes nothing. One key a level: two tabs never erase each other's. */
interface Waiting { game_id: string; level: number; stars: number; score: number; raw_data: Record<string, unknown> | null }
const WAITING = 'ludiven-level-waiting:', RESEND_MAX = 10;
const waitingKey = (gameId: string, level: number): string => `${WAITING}${gameId}:${level}`;

function readWaiting(key: string): Waiting | null {
	try {
		const w = JSON.parse(localStorage.getItem(key) || 'null') as Waiting | null;
		return w && key === waitingKey(w.game_id, w.level) && [1, 2, 3].includes(w.stars) && Number.isInteger(w.score) && w.score >= 0 ? w : null;
	} catch {
		return null;
	}
}
/** done: kept by the server, or refused for good. later: this one waits. down: no use sending the others. */
async function postLevel(w: Waiting): Promise<'done' | 'later' | 'down'> {
	try {
		const res = await fetch(`${SUPABASE_URL}/functions/v1/submit-level`, {
			method: 'POST',
			headers: {
				apikey: SUPABASE_ANON_KEY,
				Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({ ...w, player_id: playerId() }),
		});
		if (res.ok) return 'done';
		if (res.status === 401 || res.status === 403) return 'later';
		return res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 ? 'done' : 'down';
	} catch {
		return 'down'; // offline
	}
}
async function sendWaiting(key: string, w: Waiting): Promise<'done' | 'later' | 'down'> {
	const sent = await postLevel(w);
	try {
		// A better run of the same level may have come meanwhile: it stays.
		if (sent === 'done' && localStorage.getItem(key) === JSON.stringify(w)) localStorage.removeItem(key);
	} catch {
		/* nothing was kept */
	}
	return sent;
}
let resending = false;
async function resendWaiting(): Promise<void> {
	if (resending) return;
	resending = true;
	try {
		const keys = Array.from({ length: localStorage.length || 0 }, (_, i) => localStorage.key(i) ?? '').filter((k) => k.startsWith(WAITING));
		for (const key of keys.slice(0, RESEND_MAX)) {
			const w = readWaiting(key);
			if (!w) localStorage.removeItem(key);
			else if (await sendWaiting(key, w) === 'down') return;
		}
	} catch {
		/* storage unavailable */
	} finally {
		resending = false;
	}
}

/** Highest playable level: one past the highest cleared level (min 1). */
export function unlockedUpTo(p: GameProgress): number {
	let max = 0;
	for (const lvl of Object.keys(p.stars)) {
		const n = Number(lvl);
		if (p.stars[n] >= 1 && n > max) max = n;
	}
	return Math.min(p.count ?? LEVEL_COUNT, max + 1);
}

/** Read the player's progression: localStorage first (instant), then reconcile with the server. */
const PROGRESS_TIMEOUT_MS = 2500;

export async function getProgression(gameId: string, metricIsTime?: boolean): Promise<GameProgress> {
	const local = loadLocal(gameId);
	if (!leaderboardEnabled()) return local;
	// Games wait on this before laying their first board, so a stalled network must not stall the
	// page: past the cap, the local copy is the answer.
	const abort = new AbortController();
	const timer = setTimeout(() => abort.abort(), PROGRESS_TIMEOUT_MS);
	try {
		// The table is not readable: an open read would publish every player_id.
		const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_progress`, {
			method: 'POST',
			headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ p_game: gameId, p_player: playerId() }),
			signal: abort.signal,
		});
		if (!res.ok) return local;
		const rows: { level: number; stars: number; best_score: number }[] = await res.json();
		// Read the local copy again: a level cleared (here or in another tab) during the fetch must stay.
		const merged = mergeIntoLocal(loadLocal(gameId), rows, metricIsTime);
		saveLocal(gameId, merged);
		void resendWaiting(); // the server answers
		return merged;
	} catch {
		return local;
	} finally {
		clearTimeout(timer);
	}
}

/** Server rows win on higher stars. On a tie the better score stays; with no metric given, the local one. */
export function mergeIntoLocal(
	local: GameProgress,
	rows: { level: number; stars: number; best_score: number }[],
	metricIsTime?: boolean,
): GameProgress {
	const merged: GameProgress = { stars: { ...local.stars }, best: { ...local.best } };
	for (const r of rows) {
		const stars = Math.max(1, Math.min(3, r.stars)) as 1 | 2 | 3;
		const had = merged.stars[r.level] ?? 0;
		const mine = merged.best[r.level];
		if (stars > had) {
			merged.stars[r.level] = stars;
			merged.best[r.level] = r.best_score;
		} else if (stars === had) {
			const serverBetter = mine == null
				|| (metricIsTime === true && r.best_score < mine)
				|| (metricIsTime === false && r.best_score > mine);
			if (serverBetter) merged.best[r.level] = r.best_score;
		}
	}
	return merged;
}

export interface SubmitLevelArgs {
	gameId: string;
	level: number;
	stars: 1 | 2 | 3;
	score: number;
	metricIsTime: boolean; // decides which score is "better" when updating the local mirror
	rawData?: Record<string, unknown>;
}

/** Record a cleared level. Updates the local mirror immediately, then posts to the server. */
export async function submitLevel(args: SubmitLevelArgs): Promise<GameProgress> {
	const { gameId, level, stars, score, metricIsTime } = args;
	// Optimistic local update — keep best stars, best score on a tie.
	const local = loadLocal(gameId);
	const prevStars = local.stars[level] ?? 0;
	const prevBest = local.best[level];
	const better = prevBest == null || (metricIsTime ? score < prevBest : score > prevBest);
	if (stars > prevStars || (stars === prevStars && better)) {
		local.stars[level] = Math.max(stars, prevStars) as 1 | 2 | 3;
		local.best[level] = stars > prevStars ? score : better ? score : prevBest;
	}
	saveLocal(gameId, local);

	if (leaderboardEnabled()) {
		const key = waitingKey(gameId, level), old = readWaiting(key);
		const now: Waiting = { game_id: gameId, level, stars, score: Math.round(score), raw_data: args.rawData ?? null };
		const keepOld = old && (old.stars > stars || (old.stars === stars && (metricIsTime ? old.score <= now.score : old.score >= now.score)));
		const w = keepOld ? old : now;
		try {
			if (!keepOld) localStorage.setItem(key, JSON.stringify(w));
		} catch {
			/* sent this once only */
		}
		await sendWaiting(key, w); // offline, the local mirror already has the result
	}
	return local;
}
