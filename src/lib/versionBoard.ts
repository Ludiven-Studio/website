// version.json beside the studio board: the file of each app, the live store version from board.py, the gaps.

export interface VersionJson {
	latest_android: string;
	latest_ios: string;
	min: string;
	online_min_android: string;
	online_min_ios: string;
}

/** The version.json of each app, by studio_board key. */
const FILES: Record<string, string> = {
	pg: '/jeux/petanque/version.json',
	meet: '/petanque-meet/version.json',
	scan: '/petanque-scanner/version.json',
	dg: '/dragons-gems/version.json',
	nino: '/nino-rush/version.json',
	domino: '/dominoland/version.json',
};
const BY_NAME: Record<string, string> = {
	'Pétanque Game': 'pg', 'Pétanque Meet': 'meet', 'Pétanque Scan': 'scan', "Dragon's Gems": 'dg', 'Nino Rush': 'nino', Dominoland: 'domino',
};

export function versionFile(app: string, name: string): string | undefined {
	return FILES[app] ?? FILES[BY_NAME[name] ?? ''];
}

export function readVersionJson(j: unknown): VersionJson | null {
	if (!j || typeof j !== 'object') return null;
	const o = j as Record<string, unknown>;
	const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '');
	const v: VersionJson = { latest_android: s('latest_android'), latest_ios: s('latest_ios'), min: s('min'), online_min_android: s('online_min_android'), online_min_ios: s('online_min_ios') };
	return v.latest_android || v.latest_ios ? v : null;
}

/** -1, 0 or 1, number by number: 1.0.9 < 1.0.24. */
export function compareVersions(a: string, b: string): number {
	const x = a.split('.').map((n) => parseInt(n, 10) || 0);
	const y = b.split('.').map((n) => parseInt(n, 10) || 0);
	for (let i = 0; i < Math.max(x.length, y.length); i++) {
		const d = (x[i] ?? 0) - (y[i] ?? 0);
		if (d) return Math.sign(d);
	}
	return 0;
}

/** The version live on a store, from board.py's cell: « 1.0.24 (124) : en ligne », « 1.0.24 en ligne | 1.0.25 : en examen », « aucune ». */
export function liveVersion(cell: string, store: 'play' | 'ios'): string | null {
	const first = cell.split('|')[0].trim();
	const m = /^(\d+(?:\.\d+)+)/.exec(first);
	if (!m) return null;
	if (store === 'ios' && !/en ligne/i.test(first)) return null;
	return m[1];
}

export interface VersionGaps {
	onStores: boolean;
	/** The fields to show in orange. */
	flagged: Set<keyof VersionJson>;
	lines: string[];
}

/** What disagrees: version.json against the stores' live versions, and its own minimums against its latest. */
export function versionGaps(v: VersionJson, playCell: string, iosCell: string): VersionGaps {
	const flagged = new Set<keyof VersionJson>();
	const lines: string[] = [];
	const live = { android: liveVersion(playCell, 'play'), ios: liveVersion(iosCell, 'ios') };
	const onStores = !!(live.android || live.ios);
	if (!onStores) return { onStores, flagged, lines };
	for (const [p, store, label] of [['android', 'Google Play', 'Android'], ['ios', "l'App Store", 'iPhone']] as const) {
		const latest = v[`latest_${p}`];
		const on = live[p];
		if (!on || !latest) continue;
		const c = compareVersions(latest, on);
		if (c > 0) lines.push(`${label} : version.json propose ${latest}, ${store} n'a que ${on}`);
		if (c < 0) lines.push(`${label} : version.json en retard (${latest}), ${store} a ${on}`);
		if (c) flagged.add(`latest_${p}`);
		const online = v[`online_min_${p}`];
		if (online && compareVersions(online, latest) > 0) {
			lines.push(`${label} : jeu en ligne dès ${online}, après la dernière version ${latest}`);
			flagged.add(`online_min_${p}`);
		}
	}
	const latests = [v.latest_android, v.latest_ios].filter(Boolean);
	if (v.min && latests.some((l) => compareVersions(v.min, l) > 0)) {
		lines.push(`minimum ${v.min} après la dernière version`);
		flagged.add('min');
	}
	return { onStores, flagged, lines };
}
