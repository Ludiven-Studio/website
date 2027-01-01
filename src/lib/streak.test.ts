import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { recordDailyDone, globalStreak, gameStreak } from './streak';

// Minimal localStorage shim (vitest runs in the node environment).
class MemStorage {
	private m = new Map<string, string>();
	getItem(k: string): string | null {
		return this.m.has(k) ? this.m.get(k)! : null;
	}
	setItem(k: string, v: string): void {
		this.m.set(k, v);
	}
	removeItem(k: string): void {
		this.m.delete(k);
	}
	clear(): void {
		this.m.clear();
	}
}

const setDay = (isoDay: string): void => {
	vi.setSystemTime(new Date(`${isoDay}T12:00:00Z`));
};

beforeEach(() => {
	vi.stubGlobal('localStorage', new MemStorage());
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('streak', () => {
	it('starts at 1 on the first completion', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		expect(globalStreak().count).toBe(1);
		expect(gameStreak('sudoku').count).toBe(1);
		expect(globalStreak().playedToday).toBe(true);
	});

	it('increments on consecutive days', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		setDay('2026-03-11');
		recordDailyDone('sudoku');
		setDay('2026-03-12');
		recordDailyDone('sudoku');
		expect(gameStreak('sudoku').count).toBe(3);
		expect(globalStreak().count).toBe(3);
	});

	it('a daily of the day before, finished after midnight, goes on with the streak instead of ending it', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		setDay('2026-03-12'); // the 11th's board, finished at 00:05 on the 12th
		recordDailyDone('sudoku', '2026-03-11');
		expect(gameStreak('sudoku')).toEqual({ count: 2, playedToday: false, atRisk: true });
		recordDailyDone('sudoku');
		expect(gameStreak('sudoku').count).toBe(3);
		recordDailyDone('sudoku', '2026-03-11'); // an older day never takes the streak back
		expect(gameStreak('sudoku')).toEqual({ count: 3, playedToday: true, atRisk: false });
	});

	it('two dailies across midnight, the new day’s ended first: the streak goes on', () => {
		setDay('2026-03-09');
		for (const d of ['2026-03-07', '2026-03-08', '2026-03-09']) recordDailyDone('sudoku', d);
		setDay('2026-03-11'); // 00:02: the 11th's Reines, then the 10th's Sudoku at 00:05
		recordDailyDone('reines');
		expect(globalStreak().count).toBe(1);
		recordDailyDone('sudoku', '2026-03-10');
		expect(globalStreak()).toEqual({ count: 5, playedToday: true, atRisk: false });
		recordDailyDone('sudoku', '2026-03-10');
		expect(globalStreak().count).toBe(5);
		setDay('2026-03-12');
		recordDailyDone('sudoku');
		expect(globalStreak().count).toBe(6);
	});

	it('is idempotent within a day', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		recordDailyDone('sudoku');
		expect(gameStreak('sudoku').count).toBe(1);
	});

	it('resets to 1 after a skipped day', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		setDay('2026-03-11');
		recordDailyDone('sudoku');
		setDay('2026-03-13'); // skipped the 12th
		recordDailyDone('sudoku');
		expect(gameStreak('sudoku').count).toBe(1);
	});

	it('is at risk (alive but not continued) the day after', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		setDay('2026-03-11'); // not played yet today
		const v = gameStreak('sudoku');
		expect(v.count).toBe(1);
		expect(v.atRisk).toBe(true);
		expect(v.playedToday).toBe(false);
	});

	it('lapses to 0 once a full day is missed', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		setDay('2026-03-12'); // two days later, untouched
		expect(gameStreak('sudoku').count).toBe(0);
	});

	it('tracks the global streak across different games', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		setDay('2026-03-11');
		recordDailyDone('mots-meles'); // a different game the next day
		expect(globalStreak().count).toBe(2);
		expect(gameStreak('sudoku').count).toBe(1); // sudoku not played on the 11th → at risk
		expect(gameStreak('sudoku').atRisk).toBe(true);
		expect(gameStreak('mots-meles').count).toBe(1);
	});

	it("survives a day played while the device's date was ahead", () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		setDay('2026-03-11');
		recordDailyDone('sudoku');
		setDay('2026-03-12'); // the clock runs a day ahead
		recordDailyDone('sudoku');
		setDay('2026-03-11'); // and is put right
		expect(gameStreak('sudoku')).toEqual({ count: 3, playedToday: false, atRisk: true });
		setDay('2026-03-12');
		recordDailyDone('sudoku');
		expect(gameStreak('sudoku').count).toBeGreaterThanOrEqual(3);
	});

	it('a first streak whose two days end in the wrong order counts both', () => {
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		recordDailyDone('chemin', '2026-03-09'); // begun before midnight, ended after the new day's
		expect(globalStreak()).toEqual({ count: 2, playedToday: true, atRisk: false });
		recordDailyDone('chemin', '2026-03-09');
		expect(globalStreak().count).toBe(2);
	});

	it('a date years ahead does not freeze the streak', () => {
		setDay('2030-01-01');
		recordDailyDone('sudoku');
		setDay('2026-03-10');
		recordDailyDone('sudoku');
		expect(gameStreak('sudoku')).toEqual({ count: 2, playedToday: true, atRisk: false });
		setDay('2026-03-11');
		recordDailyDone('sudoku');
		expect(gameStreak('sudoku').count).toBe(3);
	});

	it('a broken count reads as none', () => {
		setDay('2026-03-10');
		for (const count of ['1e999', '-4', '"x"', 'null']) {
			localStorage.setItem('ludiven-streak-sudoku', `{"count":${count},"lastDate":"2026-03-10"}`);
			expect(gameStreak('sudoku').count).toBe(0);
		}
	});
});
