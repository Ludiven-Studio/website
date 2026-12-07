// The extra cards of /admin/projet/ (projectStats.mjs): what each one shows, read from one app's figures.
import type { ProjectStats } from './statsAdmin';

/** « 45 s », « 2 min 05 s », « 1 h 03 min ». */
export function duration(seconds: number): string {
	const s = Math.max(0, Math.round(seconds));
	if (s < 60) return `${s} s`;
	if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
	return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min`;
}

/** Visits and new players per day as maps for DayStack, with their totals over the read days. */
export function visitSeries(p: ProjectStats) {
	const visits = new Map<string, number>(), players = new Map<string, number>();
	for (const d of p.visits ?? []) if (d.visits) visits.set(d.day, d.visits);
	for (const d of p.newPlayers ?? []) if (d.count) players.set(d.day, d.count);
	const days = (p.visits ?? p.newPlayers ?? []).map((d) => d.day);
	const sum = (m: Map<string, number>) => [...m.values()].reduce((s, n) => s + n, 0);
	return { days, visits, players, totalVisits: sum(visits), totalPlayers: sum(players), unread: (p.visits ?? []).filter((d) => d.visits === null).length };
}

/** The rewarded videos' steps, each as a share of the offers (of the starts when the app sends no offer). */
export function rewardedSteps(r: NonNullable<ProjectStats['rewarded']>) {
	const base = r.offered || r.started || r.taps;
	return [
		{ key: 'offered', label: 'Proposées', value: r.offered, rate: r.offered ? r.offered / base : null },
		{ key: 'started', label: 'Lancées', value: r.started, rate: base ? r.started / base : null },
		{ key: 'rewarded', label: 'Récompensées', value: r.rewarded, rate: base ? r.rewarded / base : null },
	];
}
