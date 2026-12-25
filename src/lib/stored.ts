/** A list of ids kept in localStorage; [] when it is missing, cut or not a list (its callers read it at load). */
export function storedIds(key: string): string[] {
	try {
		const v: unknown = JSON.parse(localStorage.getItem(key) || '[]');
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
}

/** A number kept in localStorage (a best score, a best time), or null when it is missing, broken or not a number. */
export function storedNumber(key: string): number | null {
	try {
		const raw = localStorage.getItem(key);
		const n = raw ? Number(raw) : NaN;
		return Number.isFinite(n) ? n : null;
	} catch {
		return null;
	}
}

/** Keep a value; a full or blocked storage loses it, never the game under way. */
export function store(key: string, value: string | number): void {
	try {
		localStorage.setItem(key, String(value));
	} catch {
		/* kept for this visit only */
	}
}
