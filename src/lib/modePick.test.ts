import { afterEach, describe, expect, it, vi } from 'vitest';

let answer: (d: { seed: number; diffIndex: number }) => void;
vi.mock('./leaderboard', () => ({ getDaily: () => new Promise((res) => { answer = res; }) }));
import { drawDaily, modePicked, pickWatch } from './modePick';

const DAY = { seed: 7, diffIndex: 1 };
const settled = async (p: Promise<unknown>) => {
	let got: unknown = 'nothing';
	void p.then((v) => { got = v; });
	await new Promise((r) => setTimeout(r, 5));
	return got;
};
afterEach(() => vi.clearAllMocks());

describe("the day's draw on a slow network", () => {
	it('comes when the tab is still the same, or was tapped twice', async () => {
		const p = drawDaily('mine');
		modePicked(true);
		answer(DAY);
		expect(await settled(p)).toEqual(DAY);
	});
	it('never comes once another tab was picked, and the next one does', async () => {
		const p = drawDaily('mine');
		const first = answer;
		modePicked(false);
		modePicked(true);
		const q = drawDaily('mine');
		first(DAY);
		expect(await settled(p)).toBe('nothing');
		answer({ seed: 8, diffIndex: 2 });
		expect(await settled(q)).toEqual({ seed: 8, diffIndex: 2 });
	});
	it('the level list knows that a tab was picked, the daily one included', () => {
		const moved = pickWatch();
		expect(moved()).toBe(false);
		modePicked(true);
		expect(moved()).toBe(true);
	});
});
