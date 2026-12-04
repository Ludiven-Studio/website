// The website's pages grouped by section for /admin/projet/?app=site, from Umami's views per path (never a query
// string: the site sends none). A language prefix (/en/, /es/, /de/, /it/) counts with its section.

export type SectionKey = 'jeux' | 'services' | 'travaux' | 'applis' | 'autres';
export interface Section { key: SectionKey; label: string; views: number; pages: { path: string; views: number }[] }

export const SECTION_LABELS: Record<SectionKey, string> = {
	jeux: 'Mini-jeux',
	services: 'Services',
	travaux: 'Travaux',
	applis: 'Applis',
	autres: 'Accueil et autres',
};

// The first part of a path, per section. Anything else is « autres » (home, about, legal pages, courses, admin).
const FIRST: Record<string, SectionKey> = {
	jeux: 'jeux', labo: 'jeux', prototypes: 'jeux',
	services: 'services', prestations: 'services', partenariats: 'services', publicite: 'services', contact: 'services', 'tournoi-petanque': 'services',
	work: 'travaux', 'prefab-fusion': 'travaux',
	petanque: 'applis', 'petanque-game': 'applis', 'petanque-meet': 'applis', 'petanque-scanner': 'applis', 'dragons-gems': 'applis', 'nino-rush': 'applis',
	dominoland: 'applis', 'cap-etoile': 'applis', 'drone-battle': 'applis', 'table-tennis-tactics': 'applis', rencontres: 'applis', tests: 'applis',
};
const LANGS = new Set(['en', 'es', 'de', 'it']);

/** The section of a page path. */
export function sectionOf(path: string): SectionKey {
	const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
	const first = parts[0] && LANGS.has(parts[0]) ? parts[1] : parts[0];
	return (first && FIRST[first.replace(/\.html$/, '')]) || 'autres';
}

/** The views per section, most viewed first, each with its most viewed pages. Null without a reading. */
export function siteSections(paths: { key: string; count: number }[] | null | undefined, top = 5): Section[] | null {
	if (!paths) return null;
	const by = new Map<SectionKey, Section>();
	for (const { key, count } of paths) {
		const k = sectionOf(key);
		const s = by.get(k) ?? { key: k, label: SECTION_LABELS[k], views: 0, pages: [] };
		s.views += count;
		s.pages.push({ path: key, views: count });
		by.set(k, s);
	}
	return [...by.values()]
		.map((s) => ({ ...s, pages: s.pages.sort((a, b) => b.views - a.views).slice(0, top) }))
		.sort((a, b) => b.views - a.views);
}
