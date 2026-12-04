// The launches per app version as shares: the newest versions by name, the rest in « autres ».
import type { AppVersions, Count } from './statsAdmin';

export interface Share { key: string; count: number; pct: number }

/** The newest `top` versions, then « autres »; newest first, as the reader gives them. */
export function shares(list: Count[], top = 4): Share[] {
	const n = list.reduce((s, c) => s + c.count, 0);
	if (!n) return [];
	const head = list.slice(0, top);
	const rest = list.slice(top).reduce((s, c) => s + c.count, 0);
	const rows = rest ? [...head, { key: 'autres', count: rest }] : head;
	return rows.map((c) => ({ ...c, pct: (100 * c.count) / n }));
}

export const pctLabel = (p: number): string => (p > 0 && p < 1 ? '< 1 %' : `${Math.round(p)} %`);

/** One line for /admin/versions/: the newest version's share of the launches. */
export function usageLine(v: AppVersions | null | undefined): string | null {
	const s = v ? shares(v.total) : [];
	if (!s.length || !v) return null;
	return `${s[0].key} : ${pctLabel(s[0].pct)} des lancements (${v.days} j)${v.allBuilds ? ', tests compris' : ''}`;
}
