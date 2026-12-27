// The studio's limits for /admin/quotas/: written each night in admin_stats_cache (key « quotas ») by ops limits/, as
// { taken_at, counters: [...] }. Only the fields the page shows go out, whatever else the row holds.
export const QUOTAS_KEY = 'quotas';

const text = (v, max = 160) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const day = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : null);

/** The row as the page's list; null when it is not a reading. */
export function readQuotas(body) {
	const list = Array.isArray(body?.counters) ? body.counters : null;
	if (!list) return null;
	const counters = list.filter((c) => c && typeof c === 'object' && typeof c.key === 'string' && c.key).slice(0, 100).map((c) => ({
		key: text(c.key, 60), group: text(c.group, 20), source: c.source === 'capture' ? 'capture' : 'auto', label: text(c.label), stops: text(c.stops),
		value: num(c.value), limit: num(c.limit), unit: text(c.unit, 12), date: day(c.date), perDay: num(c.per_day), usedPct: num(c.used_pct),
		fullBy: c.full_by === 'passed' ? 'passed' : day(c.full_by),
	}));
	const at = typeof body.taken_at === 'string' && Number.isFinite(Date.parse(body.taken_at)) ? new Date(body.taken_at).toISOString() : null;
	return { takenAt: at, counters };
}
