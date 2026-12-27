// Types of playSales.mjs, for the site's TypeScript and the function's Deno check.
import type { StoreCut } from './storeCut.mjs';

export interface PlayOrder {
	at: string;
	app: string;
	package: string;
	product: string;
	status: string;
	currency: string;
	price: number;
	charged: number;
	country: string;
}
export interface PlayTotal { currency: string; orders: number; charged: number }
/** The orders of one month, app and currency, refunds taken off: price before tax, charged what the buyers paid. */
export interface PlayMonth { month: string; app: string; package: string; currency: string; orders: number; price: number; charged: number }
/** Google's earnings report of one closed month and app, in the merchant currency: net = charge + tax + fee (tax and
 *  fee negative). charges: the charge lines. */
export interface PlayEarning { month: string; package: string; app: string; currency: string; charges: number; charge: number; tax: number; fee: number; net: number }
/** months, earnings, cut: absent from a copy cached before they were read. earningsStatus: closed on a 403. */
export interface PlayOrders {
	generatedAt: string; from: string; orders: PlayOrder[]; totals: PlayTotal[]; errors: string[]; cached?: boolean;
	monthsFrom?: string; months?: PlayMonth[]; earnings?: PlayEarning[]; earningsStatus?: 'ok' | 'closed' | 'error'; cut?: StoreCut;
}

export const ORDERS_KEY: string;
export const ORDERS_CACHE_MINUTES: number;
export const ORDERS_DAYS: number;
export const MONTHS: number;
export function lastMonths(now: Date, n?: number): string[];
export function saleSign(status: string): 1 | 0 | -1;
export function ordersByMonth(orders: PlayOrder[]): PlayMonth[];
export function readEarnings(csvRows: string[][], monthKey: string): PlayEarning[];
export function playShares(earnings: PlayEarning[]): number[];
export function readKey(secret: unknown): { email: string; pem: string; tokenUrl: string };
export function readBucket(v: unknown): string;
export function googleToken(key: { email: string; pem: string; tokenUrl: string }, fetchFn: typeof fetch, now: Date): Promise<string>;
export function csvFromZip(buf: ArrayBuffer | Uint8Array): Promise<string>;
export function parseCsv(text: string): string[][];
export function readOrders(csvRows: string[][]): PlayOrder[];
export function playOrders(env: { PLAY_REPORTS_KEY?: string; PLAY_REPORTS_BUCKET?: string }, fetchFn: typeof fetch, now: Date): Promise<PlayOrders>;
/** list and read: Cloud Storage's HTTP status for listing stats/installs/ and for one file's metadata (null: no file). */
export interface InstallsProbe { list: number; read: number | null; files: number; versionFiles: string[]; checkedAt: string }
export function probeInstalls(env: { PLAY_REPORTS_KEY?: string; PLAY_REPORTS_BUCKET?: string }, fetchFn: typeof fetch, now: Date): Promise<InstallsProbe>;
