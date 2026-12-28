/** One limit as the night's reading gives it (ops limits/): what it is worth, and when it would be full at its pace. */
export interface QuotaCounter {
	key: string;
	group: string;
	/** « auto »: read by the night; « capture »: from a screenshot Raphaël sends. */
	source: string;
	label: string;
	stops: string;
	value: number | null;
	limit: number | null;
	unit: string;
	/** YYYY-MM-DD of the reading, null when it never was. */
	date: string | null;
	perDay: number | null;
	usedPct: number | null;
	/** YYYY-MM-DD, « passed », or null: no date to give. */
	fullBy: string | null;
}
export interface Quotas { takenAt: string | null; counters: QuotaCounter[] }
export const QUOTAS_KEY: string;
export function readQuotas(body: unknown): Quotas | null;
