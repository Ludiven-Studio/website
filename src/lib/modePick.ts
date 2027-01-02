import { useEffect } from 'react';
import { getDaily } from './leaderboard';

/** The mode tabs a page's visitor picked: an answer asked for one tab must not land on the next. */
let picks = 0;
let leaves = 0; // the picks that leave the day's challenge
const onLeave = new Set<() => void>();

export function modePicked(daily: boolean): void {
	picks++;
	if (daily) return;
	leaves++;
	for (const f of [...onLeave]) f();
}

/** True once another tab is picked after this call. */
export function pickWatch(): () => boolean {
	const at = picks;
	return () => at !== picks;
}

/** getDaily for a game's « Défi » tab. Left before the answer: it never comes, so nothing after the `await` runs. */
export async function drawDaily(gameId: string): Promise<{ seed: number; diffIndex: number }> {
	const at = leaves;
	const day = await getDaily(gameId);
	return at === leaves ? day : new Promise<never>(() => undefined);
}

/** « Préparation… » of the « Défi » tab, off as soon as the tab is left. */
export function useDailyLeft(setLoading: (on: boolean) => void): void {
	useEffect(() => {
		const off = () => setLoading(false);
		onLeave.add(off);
		return () => void onLeave.delete(off);
	}, [setLoading]);
}
