// The « Parties et scans par jour » card of /admin/stats/: one row per app that plays games between players, from
// Umami's duels (overview) or an app's own table (db action), and Pétanque Scan's scans.
import { PROJECTS, projectKey } from './adminProject';
import { appColor } from './appColors';
import type { AppStats, DbFigures, GameDays, ProjectStats } from './statsAdmin';

export interface GameRow { key: string; name: string; label?: string; color: string; g: GameDays; days: string[]; byDay: Map<string, number>; total: number; unread: number; note: string; unit: 'partie' | 'scan' }

const nameOf = (key: string): string => PROJECTS.find((p) => p.key === key)?.name ?? key;

/** How a row counts its games, in one line. */
export function gameNote(name: string, g: GameDays): string {
	if (g.unit === 'scan') return `${name} : un scan compte dès la première distance mesurée, en 3D ou en photo ; une photo reprise aussitôt n'est pas recomptée. Versions de test exclues.`;
	if (g.source === 'db') return `${name} : les parties organisées dans l'appli, au jour où elles se jouent, annulées exclues.`;
	const how = (g.modes ?? []).map((m) => (m.startsPerGame === 2
		? `chaque téléphone envoie son début de partie (${m.mode}), donc parties = débuts ÷ 2`
		: `seul l'hôte envoie le début de partie (${m.mode}), donc une partie par début`));
	return `${name} : ${how.join(' ; ')}.`;
}

/** The rows, Umami's apps first in the overview's order, then the apps' own tables. */
export function gameRows(apps: AppStats[] | null | undefined, db: DbFigures | null | undefined): GameRow[] {
	const row = (key: string, name: string, color: string, g: GameDays): GameRow => {
		const byDay = new Map<string, number>();
		for (const d of g.days) if (d.games) byDay.set(d.day, d.games);
		const total = g.days.reduce((s, d) => s + (d.games ?? 0), 0);
		return { key, name, color, g, days: g.days.map((d) => d.day), byDay, total, unread: g.days.filter((d) => d.games === null).length, note: gameNote(name, g), unit: g.unit ?? 'partie' };
	};
	const out: GameRow[] = [];
	for (const a of apps ?? []) if (a.gameDays?.days.length) out.push(row(projectKey(a.name, a.domain) ?? a.id, a.name, appColor(a.name, a.domain), a.gameDays));
	for (const g of db?.gameDays ?? []) if (g.app && g.days.length) out.push(row(`${g.app}-db`, nameOf(g.app), appColor(g.app), g));
	return out;
}

/** The card's title, by what its rows count. */
export function gameDaysTitle(rows: GameRow[]): string {
	const scans = rows.filter((r) => r.unit === 'scan').length;
	return scans === 0 ? 'Parties par jour' : scans === rows.length ? 'Scans par jour' : 'Parties et scans par jour';
}

/** One project's rows: its Umami row and its own table's, counted as on /admin/stats/. */
export function projectGameRows(rows: GameRow[], key: string): GameRow[] {
	return rows.filter((r) => r.key === key || r.key === `${key}-db`);
}

/** A project's games card: its online rows, then its solo games (projectStats), each with its own title. */
export function projectGameCard(rows: GameRow[], key: string, name: string, color: string, solo: ProjectStats['soloGames'] | undefined): GameRow[] {
	const out: GameRow[] = projectGameRows(rows, key).map((r) => ({ ...r, label: r.unit === 'scan' ? 'Scans' : r.g.source === 'db' ? "Parties organisées dans l'appli" : 'Entre joueurs' }));
	if (solo) {
		const byDay = new Map<string, number>();
		for (const d of solo.days) if (d.games) byDay.set(d.day, d.games);
		const counted = solo.events.map((e) => `${e.label} (${e.total})`).join(' ; ');
		out.push({
			key: `${key}-solo`, name, label: 'Solo', color, g: { source: 'umami', days: solo.days }, days: solo.days.map((d) => d.day), byDay,
			total: solo.days.reduce((s, d) => s + d.games, 0), unread: 0, unit: 'partie', note: `Solo : une partie par fin de partie envoyée, ${counted}.`,
		});
	}
	return out;
}
