// One colour per studio app, the same on every admin page. The values live in admin.css (--app-<key>), light and
// dark; the order below is the order they were checked in for colour-blind separation.
export const APP_KEYS = ['petanque-game', 'dragon-gems', 'petanque-meet', 'nino-rush', 'petanque-scan'] as const;
export type AppKey = (typeof APP_KEYS)[number];

/** Each studio app's name as the admin pages write it. */
export const APP_NAMES: Record<AppKey, string> = {
	'petanque-game': 'Pétanque Game', 'dragon-gems': 'Dragon Gems', 'petanque-meet': 'Pétanque Meet', 'nino-rush': 'Nino Rush', 'petanque-scan': 'Pétanque Scan',
};

const MATCH: [RegExp, AppKey][] = [
	[/petanque[ -]?game/, 'petanque-game'],
	[/dragon/, 'dragon-gems'],
	[/meet/, 'petanque-meet'],
	[/nino/, 'nino-rush'],
	[/scan|petanque ?ar\b/, 'petanque-scan'],
];

const plain = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The app behind a name, a domain, a bundle id or a catalogue id; null for anything else. */
export function appKey(...names: (string | null | undefined)[]): AppKey | null {
	for (const name of names) {
		if (!name) continue;
		const hit = MATCH.find(([re]) => re.test(plain(name)));
		if (hit) return hit[1];
	}
	return null;
}

/** A name from a source (LevelPlay, Umami, a store, the board) as the admin pages write it: « Dragon Gems », never
 *  « Dragon's Gems » (Raphaël, 2026-12-17). */
export function shownAppName(name: string): string {
	return name.replace(/Dragon['’]s Gems/g, 'Dragon Gems');
}

/** The CSS colour of an app, grey when it is none of the studio's known apps. */
export function appColor(...names: (string | null | undefined)[]): string {
	const key = appKey(...names);
	return key ? `var(--app-${key})` : 'var(--app-other)';
}
