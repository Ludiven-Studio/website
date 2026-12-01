// The coin figures of /admin/stats/ and the project pages, read from the apps' Umami events (statsAdmin.readCoins).
import type { Count } from './statsAdmin';

/** Bands such as « 0-99 », « 100-499 », « 5000+ » in their own order, with their share of the total. */
export function bandRows(bands: Count[] | null | undefined): { band: string; count: number; share: number }[] {
	const rows = (bands ?? []).filter((b) => b.count > 0);
	const total = rows.reduce((n, b) => n + b.count, 0);
	const start = (b: string) => Number(/^\d+/.exec(b)?.[0] ?? Infinity);
	return rows.sort((a, b) => start(a.key) - start(b.key)).map((b) => ({ band: b.key, count: b.count, share: total ? b.count / total : 0 }));
}

/** How many « not enough coins » moments an ad could make up: the « yes » of the offer property. */
export function offered(offer: Count[] | null | undefined): { yes: number; all: number } {
	const all = (offer ?? []).reduce((n, o) => n + o.count, 0);
	return { yes: (offer ?? []).find((o) => o.key === 'yes')?.count ?? 0, all };
}
