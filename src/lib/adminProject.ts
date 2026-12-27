// /admin/projet/: one page per studio project, gathering what the other admin pages show for every app at once.
import { UMAMI_HOST } from '../data/site';
import { APP_NAMES, appKey, type AppKey } from './appColors';
import type { IncomeApp } from './income';
import type {
	AppStats, Board, BoardApp, DbApp, DbFigures, LiveApp, Live, Overview, PlayOrder, PlayOrders, Purchase, Purchases, Revenue, RevenueApp, Review, ReviewApp, Reviews,
} from './statsAdmin';

export interface Project { key: string; name: string }

/** The studio's projects: the five apps with a colour first, then the ones only the board knows. */
export const PROJECTS: Project[] = [
	...(Object.entries(APP_NAMES) as [AppKey, string][]).map(([key, name]) => ({ key, name })),
	{ key: 'dominoland', name: 'Dominoland' },
	{ key: 'cap-etoile', name: 'Cap Étoile' },
	{ key: 'drone-battle', name: 'Drone Battle' },
	{ key: 'site', name: 'Site web' },
];

const plain = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const OTHERS: [RegExp, string][] = [[/domino/, 'dominoland'], [/^cap$|cap[ -]?etoile/, 'cap-etoile'], [/drone/, 'drone-battle'], [/ludiven[ -]?studio\.fr$|^ludiven studio$/, 'site']];

/** The project behind a name, a domain, a board key or a bundle id; null for anything else. */
export function projectKey(...names: (string | null | undefined)[]): string | null {
	const known = appKey(...names);
	if (known) return known;
	for (const name of names) {
		if (!name) continue;
		const hit = OTHERS.find(([re]) => re.test(plain(name)));
		if (hit) return hit[1];
	}
	return null;
}

/** The project a page address asks for (?app=), or null for the list. */
export function projectFrom(search: string): Project | null {
	const key = new URLSearchParams(search).get('app');
	return PROJECTS.find((p) => p.key === key) ?? null;
}

export const projectHref = (key: string): string => `/admin/projet/?app=${encodeURIComponent(key)}`;
/** A website's own page in the studio's Umami. */
export const umamiPage = (id: string): string => `${UMAMI_HOST}/websites/${encodeURIComponent(id)}`;

export interface Sources {
	board?: Board | null; live?: Live | null; overview?: Overview | null; revenue?: Revenue | null; purchases?: Purchases | null;
	orders?: PlayOrders | null; reviews?: Reviews | null; db?: DbFigures | null; income?: IncomeApp[] | null;
}

export interface ProjectData {
	board?: BoardApp; live?: LiveApp; stats?: AppStats; revenue?: RevenueApp; purchases: Purchase[]; orders: PlayOrder[];
	rating?: ReviewApp; reviews: Review[]; db?: DbApp; income?: IncomeApp;
}

/** Each source's part for one project; a source not loaded gives nothing. */
export function projectData(key: string, s: Sources): ProjectData {
	const is = (...names: (string | null | undefined)[]) => projectKey(...names) === key;
	return {
		board: s.board?.apps.find((a) => is(a.name, a.app)),
		live: s.live?.apps.find((a) => is(a.name)),
		stats: s.overview?.apps.find((a) => is(a.name, a.domain)),
		revenue: s.revenue?.apps.find((a) => is(a.name)),
		purchases: s.purchases?.purchases.filter((p) => is(p.app)) ?? [],
		orders: s.orders?.orders.filter((o) => is(o.app, o.package)) ?? [],
		rating: s.reviews?.apps.find((a) => is(a.name, a.app)),
		reviews: s.reviews?.reviews.filter((r) => is(r.app)) ?? [],
		db: s.db?.apps.find((a) => a.app === key),
		income: s.income?.find((a) => is(a.key, a.name)),
	};
}

/** One line per project for the list and the home tile: what waits, who is in it now. */
export function projectLine(d: ProjectData): string {
	const parts: string[] = [];
	if (d.live?.live != null) parts.push(`${d.live.live} en ce moment`);
	const v = d.stats?.periods.d7?.visitors;
	if (v != null) parts.push(`${v} visiteurs en 7 j`);
	if (d.board?.waits.length) parts.push(`${d.board.waits.length} t'attend${d.board.waits.length > 1 ? 'ent' : ''}`);
	return parts.join(' · ');
}

export type TopBy = 'visitors' | 'revenue';
export interface TopRow { key: string; name: string; visitors: number | null; revenue: number | null }

/** The projects that do best, by Umami visitors over 7 days or net income in euros over 30 days; a project with
 *  neither figure is left out. */
export function topProjects(overview: Overview | null, apps: IncomeApp[] | null, by: TopBy, n = 5): TopRow[] {
	return PROJECTS.map((p) => {
		const d = projectData(p.key, { overview, income: apps });
		return { key: p.key, name: p.name, visitors: d.stats?.periods.d7?.visitors ?? null, revenue: d.income?.total ?? null };
	})
		.filter((r) => (r.visitors ?? 0) > 0 || (r.revenue ?? 0) > 0)
		.sort((a, b) => (b[by] ?? -1) - (a[by] ?? -1) || (b.visitors ?? 0) - (a.visitors ?? 0))
		.slice(0, n);
}
