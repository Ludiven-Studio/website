// The admin home's short lines under each figure, read off answers the page already has (overview, board):
// what matters first on each card, two or three lines at most.
import { APP_NAMES, appKey, shownAppName } from './appColors';
import type { Board, Live, Overview } from './statsAdmin';

const int = new Intl.NumberFormat('fr-FR');
const pct = (n: number, digits = 0) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits })}${String.fromCharCode(0xa0)}%`;
const nameOf = (id: string) => {
	const key = appKey(id);
	return key ? APP_NAMES[key] : id;
};

const signed = (change: number) => `${change > 0 ? '+' : change < 0 ? '−' : ''}${pct(Math.abs(change))}`;

/** The Statistiques card: the app most visited, then the visitors of the last 7 days against the 7 days before.
 *  An answer cached before stats-admin read those (no `prev7`) compares the visits with the 28 days' weekly
 *  average instead: Umami counts visitors once per period, so only visits add up across weeks. */
export function statsLines(o: Overview): string[] {
	const top = topApp(o);
	const trend = trendLine(o);
	return [...(top ? [`${top.name} en tête : ${int.format(top.visitors)} visiteurs`] : []), ...(trend ? [trend] : [])];
}

/** The Statistiques tile's short lines: the figure's label with the change against the 7 days before, then the app
 *  most visited. */
export function statsShort(o: Overview): string[] {
	const top = topApp(o);
	const change = visitorsChange(o);
	return [`visiteurs sur 7 jours${change ? ` · ${signed(change.pct)}` : ''}`, ...(top ? [`${top.name} en tête : ${int.format(top.visitors)}`] : [])];
}

/** The trend in full, under « Détails »: the visitors against the 7 days before, or the visits against the 28 days'
 *  weekly average. */
export function trendLine(o: Overview): string | null {
	const change = visitorsChange(o);
	if (change) return `Visiteurs : ${signed(change.pct)} par rapport aux 7 jours d'avant (${int.format(change.before)})`;
	const v7 = o.apps.reduce((n, a) => n + (a.periods.d7?.visits ?? 0), 0);
	const v28 = o.apps.reduce((n, a) => n + (a.periods.d28?.visits ?? 0), 0);
	return v28 > 0 ? `Visites : ${signed(Math.round((v7 / (v28 / 4) - 1) * 100))} par rapport à la moyenne des 28 derniers jours` : null;
}

function topApp(o: Overview): { name: string; visitors: number } | null {
	const top = [...o.apps].sort((a, b) => (b.periods.d7?.visitors ?? 0) - (a.periods.d7?.visitors ?? 0))[0];
	const visitors = top?.periods.d7?.visitors ?? 0;
	return top && visitors ? { name: top.name, visitors } : null;
}

function visitorsChange(o: Overview): { pct: number; before: number } | null {
	const withPrev = o.apps.filter((a) => a.periods.prev7 && a.periods.d7);
	const before = withPrev.reduce((n, a) => n + (a.periods.prev7?.visitors ?? 0), 0);
	if (!(before > 0)) return null;
	const now = withPrev.reduce((n, a) => n + (a.periods.d7?.visitors ?? 0), 0);
	return { pct: Math.round((now / before - 1) * 100), before };
}

/** The database's size on the Statistiques card, in MB of the Free plan's 500; null when stats-admin gave no db answer. */
export function dbSizeLine(size: { bytes: number; limit: number; warn: boolean } | null | undefined): string {
	if (!size) return 'Base de données : taille pas lue';
	const mb = (b: number) => int.format(Math.round(b / (1024 * 1024)));
	const of = `${mb(size.bytes)} Mo sur ${mb(size.limit)} Mo (plan gratuit)`;
	return size.warn ? `⚠ Base de données presque pleine : ${of}` : `Base de données : ${of}`;
}

/** The Versions card: the first waits of the board, in its order, each with its app; then how many more. */
export function waitLines(b: Board, max = 3): string[] {
	const all = b.apps.flatMap((a) => a.waits.map((w) => `${shownAppName(a.name)} : ${w}`));
	const more = all.length - max;
	return [...all.slice(0, max), ...(more > 0 ? [`et ${more} autre${more > 1 ? 's' : ''}`] : [])];
}

/** The Versions de test card: the newest test builds, « Pétanque Game 1.0.19, le 25 nov. ». */
export function testLines(builds: { name: string; version: string; date: Date | null }[], max = 2): string[] {
	return builds
		// A date the manifest got wrong never pushes a good one out, nor reads « Invalid Date ».
		.filter((b): b is { name: string; version: string; date: Date } => !!b.date && Number.isFinite(b.date.getTime()))
		.sort((a, b) => b.date.getTime() - a.date.getTime())
		.slice(0, max)
		.map((b) => `${shownAppName(b.name)} ${b.version}, le ${b.date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })}`);
}

/** The Pubs maison card: shows and tap rate over 28 days, and the ad tapped most. */
export function houseAdLines(o: Overview): string[] {
	const byAd = new Map<string, { show: number; tap: number }>();
	for (const a of o.apps) for (const r of a.ads ?? []) {
		const t = byAd.get(r.ad) ?? { show: 0, tap: 0 };
		t.show += r.show;
		t.tap += r.tap;
		byAd.set(r.ad, t);
	}
	const show = [...byAd.values()].reduce((n, t) => n + t.show, 0);
	if (!show) return [];
	const tap = [...byAd.values()].reduce((n, t) => n + t.tap, 0);
	const lines = [`${int.format(show)} affichages, ${pct((tap / show) * 100, 1)} de clics sur les 28 derniers jours`];
	const [best, t] = [...byAd.entries()].sort((x, y) => y[1].tap - x[1].tap)[0];
	if (t.tap) lines.push(`La plus cliquée : ${nameOf(best)} (${int.format(t.tap)} clics)`);
	return lines;
}

/** The « En ce moment » card: everyone there now, then one line per app with its source, the busiest first.
 *  A count that did not come is left out of the total and says so on its line. */
/** `lobby`: apps whose recent versions count in Unity's sessions, so their beats come only from older phones. */
export function liveTile(l: Live, lobby: readonly string[] = []): { total: number; lines: string[] } {
	// A lobby app's beats miss its recent versions, so Umami's count, which sees every version, wins when larger.
	const isLobby = (a: Live['apps'][number]) => a.source === 'presence' && lobby.includes(a.name);
	const total = l.apps.reduce((n, a) => n + (isLobby(a) && a.umami != null ? Math.max(a.live ?? 0, a.umami) : a.live ?? 0), 0);
	const lines = l.apps
		.filter((a) => a.live !== 0 || a.source === 'presence')
		.map((a) => {
			const n = a.live;
			if (n === null) return `${nameOf(a.name)} : non lu`;
			if (isLobby(a) && a.umami != null) {
				return `${nameOf(a.name)} : ${int.format(a.umami)} joueur${a.umami > 1 ? 's' : ''} actif${a.umami > 1 ? 's' : ''} (Umami, 5 min) · ${int.format(n)} téléphone${n > 1 ? 's' : ''} avant 1.0.26 vu${n > 1 ? 's' : ''} en jeu (6 min)`;
			}
			const old = isLobby(a) ? ' · versions avant 1.0.26' : '';
			// A beating app also shows Umami's figure: phones on screen (6 min) and players who did something (5 min).
			if (a.source === 'presence' && a.umami != null) return `${nameOf(a.name)} : ${int.format(n)} en jeu${old} · ${int.format(a.umami)} actif${a.umami > 1 ? 's' : ''}`;
			const what = a.source === 'presence' ? `téléphone${n > 1 ? 's' : ''} en jeu` : `visiteur${n > 1 ? 's' : ''}`;
			return `${nameOf(a.name)} : ${int.format(n)} ${what} (${a.minutes} min)${old}`;
		});
	const quiet = l.apps.filter((a) => a.live === 0 && a.source !== 'presence').length;
	if (quiet) lines.push(`${quiet} autre${quiet > 1 ? 's' : ''} site${quiet > 1 ? 's' : ''} sans personne`);
	return { total, lines };
}

/** The « En ce moment » tile's short lines: the `max` busiest apps with what each adds to the total, then the others
 *  in one figure, and the apps not read. The lines of `liveTile` go under « Détails ». */
export function liveShort(l: Live, lobby: readonly string[] = [], max = 2): string[] {
	const counted = l.apps
		.filter((a) => a.live !== null)
		.map((a) => ({ name: nameOf(a.name), n: a.source === 'presence' && lobby.includes(a.name) && a.umami != null ? Math.max(a.live ?? 0, a.umami) : a.live ?? 0 }))
		.filter((a) => a.n > 0)
		.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
	const rest = counted.slice(max).reduce((n, a) => n + a.n, 0);
	const unread = l.apps.filter((a) => a.live === null).length;
	return [
		...counted.slice(0, max).map((a) => `${a.name} : ${int.format(a.n)}`),
		...(rest ? [`+${int.format(rest)} ailleurs`] : []),
		...(unread ? [`${unread} appli${unread > 1 ? 's' : ''} non lue${unread > 1 ? 's' : ''}`] : []),
	];
}

/** The live card reloads every two minutes, in a visible tab: its count is for the last few minutes. */
export const LIVE_RELOAD_MS = 2 * 60_000;

/** The home reloads its cards this often, and only in a visible tab. */
export const RELOAD_MS = 30 * 60_000;
/** The ad revenue alone, between two reloads of the cards. */
export const ADS_RELOAD_MS = 5 * 60_000;
// The home looks every minute: a look a few milliseconds early must not wait for the next one.
const EARLY_MS = 5_000;

/** Whether the cards are due a reload: the tab is visible and the last reading is `every` old. */
export function dueReload(visibility: DocumentVisibilityState, lastAt: number, now: number, every = RELOAD_MS): boolean {
	return visibility === 'visible' && now - lastAt >= every - EARLY_MS;
}

/** Beside a tile's « Relevé à … »: whether the copy shown is being read again, or is older than two reloads would leave it. */
export function copyNote(copy: { generatedAt?: string | null; reading?: boolean } | null | undefined, now: Date): string | null {
	if (!copy) return null;
	if (copy.reading) return 'relecture en cours';
	const age = now.getTime() - Date.parse(copy.generatedAt ?? '');
	return age > 2 * RELOAD_MS ? 'la relecture n\'a pas abouti' : null;
}

/** Each figure's last value, and its change against the reading before when it moved. */
export interface Track { last: Record<string, number>; delta: Record<string, number> }
export const NO_TRACK: Track = { last: {}, delta: {} };

/** A figure read again: its badge is the change from the last reading, gone when that reading brings no change.
 *  A figure that failed to load is not read again, so it keeps its value and its badge. */
export function track(t: Track, key: string, value: number): Track {
	const before = t.last[key];
	const { [key]: _, ...delta } = t.delta;
	const change = before === undefined ? 0 : Math.round((value - before) * 100) / 100;
	return { last: { ...t.last, [key]: value }, delta: change ? { ...delta, [key]: change } : delta };
}

/** « +15 », « −1 », « +0,42 € ». */
export function deltaLabel(change: number, unit = ''): string {
	const n = Math.abs(change).toLocaleString('fr-FR', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(change) ? 0 : 2 });
	return `${change > 0 ? '+' : '−'}${n}${unit ? `${String.fromCharCode(0xa0)}${unit}` : ''}`;
}
