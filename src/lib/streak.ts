// Daily-challenge streaks: a global "did any daily today" streak plus one per game.
// Stored in localStorage and keyed by the challenge day (lib/day) so the streak
// rolls over at the same instant as the puzzle itself.

import { challengeDay, dayBefore } from './day';

export interface Streak {
	count: number;
	lastDate: string; // YYYY-MM-DD of the last completed challenge day
	before?: Streak; // the streak a missed day ended: that day's board may still end after midnight, once the new day's has
}

export interface StreakView {
	count: number; // 0 once the streak has lapsed (a full day was missed)
	playedToday: boolean;
	atRisk: boolean; // still alive, but not continued today yet
}

const GLOBAL_KEY = 'ludiven-streak-global';
const ACTIVITY_KEY = 'ludiven-streak-activity'; // played ANY game (free/daily/levels) today
const gameKey = (gameId: string): string => `ludiven-streak-${gameId}`;

const read = (key: string): Streak => {
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return { count: 0, lastDate: '' };
		const s = JSON.parse(raw) as Streak;
		const today = challengeDay();
		const last = String(s.lastDate || '');
		// Saved while the device's clock ran ahead: count it as yesterday, or the right date would end the streak.
		const lastDate = /^\d{4}-\d\d-\d\d$/.test(last) && last > today ? dayBefore(today) : last;
		const n = Number(s.count);
		const b = s.before;
		const before = b && Number.isInteger(b.count) && b.count > 0 && typeof b.lastDate === 'string' ? { count: b.count, lastDate: b.lastDate } : undefined;
		return { count: Number.isFinite(n) && n > 0 ? Math.floor(n) : 0, lastDate, ...(before ? { before } : {}) };
	} catch {
		return { count: 0, lastDate: '' };
	}
};

const write = (key: string, s: Streak): void => {
	try {
		localStorage.setItem(key, JSON.stringify(s));
	} catch {
		/* storage unavailable — stay in memory only */
	}
};

/** Advance one streak for "completed today". Idempotent within a challenge day. */
const bump = (key: string, today: string): void => {
	const s = read(key);
	if (s.before && s.count === 1 && today === dayBefore(s.lastDate)) {
		// The missing day, ended after the next one: it joins the two.
		write(key, { count: (s.before.lastDate === dayBefore(today) ? s.before.count : 0) + 2, lastDate: s.lastDate });
		return;
	}
	if (s.lastDate >= today) return; // already counted, or a later day is
	if (s.lastDate === dayBefore(today)) write(key, { count: s.count + 1, lastDate: today });
	else write(key, { count: 1, lastDate: today, ...(s.count > 0 ? { before: { count: s.count, lastDate: s.lastDate } } : {}) });
};

/** Record that a daily challenge was completed — bumps the global streak and this game's. `day`: its board's, which may be
 *  yesterday's when it ends after midnight; counted for today, it would have ended the streak it goes on with. */
export function recordDailyDone(gameId: string, day: string = challengeDay()): void {
	bump(GLOBAL_KEY, day);
	bump(gameKey(gameId), day);
}

/** Record that ANY game was played today (free/daily/levels) — the daily-return streak. Idempotent. */
export function recordDayActivity(): void {
	bump(ACTIVITY_KEY, challengeDay());
}

const view = (s: Streak): StreakView => {
	const today = challengeDay();
	if (s.lastDate === today) return { count: s.count, playedToday: true, atRisk: false };
	if (s.lastDate === dayBefore(today)) return { count: s.count, playedToday: false, atRisk: true };
	return { count: 0, playedToday: false, atRisk: false };
};

/** Current global streak (across all daily challenges). */
export const globalStreak = (): StreakView => view(read(GLOBAL_KEY));

/** Current streak for one game. */
export const gameStreak = (gameId: string): StreakView => view(read(gameKey(gameId)));

/** Days-in-a-row playing any game (free/daily/levels) — the daily-return streak. */
export const activityStreak = (): StreakView => view(read(ACTIVITY_KEY));
