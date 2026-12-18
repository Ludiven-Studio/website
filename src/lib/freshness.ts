// When a stats-admin figure was read from its source, and when the next reading can come: « Relevé à 22:05 (il y a
// 12 min) · prochain vers 23:05 », in Paris time.

/** How long stats-admin keeps each source, in minutes: the same values as the function's (freshness.test.ts). */
export const CACHE_MINUTES = {
	overview: 10,
	purchases: 10,
	campaigns: 10,
	project: 10,
	revenue: 10,
	orders: 60,
	appstore: 60,
	reviews: 60,
	rates: 12 * 60,
	ranks: 8 * 60,
} as const;

export type CachedSource = keyof typeof CACHE_MINUTES;

const MIN = 60_000;
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
const parisDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });

function at(t: Date, now: Date): string {
	return parisDay.format(t) === parisDay.format(now) ? `à ${clock.format(t)}` : `le ${day.format(t)} à ${clock.format(t)}`;
}

/** « à l'instant », « il y a 12 min », « il y a 1 h 05 », « il y a 3 j ». */
export function ago(ms: number): string {
	const m = Math.floor(Math.max(0, ms) / MIN);
	if (m < 1) return "à l'instant";
	if (m < 60) return `il y a ${m} min`;
	const h = Math.floor(m / 60);
	if (h < 48) return `il y a ${h} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
	return `il y a ${Math.floor(h / 24)} j`;
}

/** The line under a figure; null without a valid reading time. The next reading is left out once it is due.
 *  `brief`: the time only, « Relevé à 22:05 », for the admin home's tiles. */
export function freshLine(generatedAt: string | null | undefined, source: CachedSource, now: Date, label = 'Relevé', brief = false): string | null {
	const t = generatedAt ? new Date(generatedAt) : null;
	if (!t || Number.isNaN(t.getTime())) return null;
	if (brief) return `${label} ${at(t, now)}`;
	const next = new Date(t.getTime() + CACHE_MINUTES[source] * MIN);
	const read = `${label} ${at(t, now)} (${ago(now.getTime() - t.getTime())})`;
	return next.getTime() > now.getTime() ? `${read} · prochain vers ${clock.format(next)}` : read;
}

/** Whether a reading is older than its source's cache, so the next call reads the source again. */
export function isDue(generatedAt: string | null | undefined, source: CachedSource, now: Date): boolean {
	const t = generatedAt ? new Date(generatedAt).getTime() : NaN;
	return Number.isNaN(t) || now.getTime() - t >= CACHE_MINUTES[source] * MIN;
}
