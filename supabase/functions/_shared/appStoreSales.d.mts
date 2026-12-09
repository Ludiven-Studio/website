// Types of appStoreSales.mjs, for the site's TypeScript and the function's Deno check.
import type { StoreCut } from './storeCut.mjs';

export interface SalesRow {
	date: string;
	sku: string;
	title: string;
	type: string;
	parent: string;
	units: number;
	proceeds: number;
	currency: string;
	gross: number;
	grossCurrency: string;
	country: string;
}
/** One day's in-app sales of one app, product and storefront: proceeds (net of Apple's cut and tax) in their currency,
 *  gross in the buyers'. product, country: absent from a copy cached before they were kept. */
export interface AppStoreSale { date: string; app: string; product?: string; country?: string; units: number; proceeds: number; currency: string; gross: number; grossCurrency: string }
/** One month's in-app sales of one app. */
export interface AppStoreMonth { month: string; app: string; units: number; proceeds: number; currency: string; gross: number; grossCurrency: string }
export interface AppStoreSales {
	generatedAt: string; from: string; to: string; sales: AppStoreSale[]; errors: string[]; cached?: boolean;
	monthsFrom?: string; months?: AppStoreMonth[]; cut?: StoreCut;
}
export interface Rates { generatedAt: string; date: string; perEur: Record<string, number>; cached?: boolean }

export const APPSTORE_KEY: string;
export const APPSTORE_CACHE_MINUTES: number;
export const RATES_KEY: string;
export const RATES_CACHE_MINUTES: number;
export const ASC_API: string;
export const ECB_RATES: string;
export const MONTHS: number;
export function appStoreMonths(rows: SalesRow[], month: string): AppStoreMonth[];
export function appleShares(rows: SalesRow[]): number[];
export function lastMonths(now: Date, n?: number): string[];
export function ascToken(env: { ASC_PRIVATE_KEY?: string; ASC_KEY_ID?: string; ASC_ISSUER_ID?: string }, now: Date): Promise<string>;
export function gunzip(buf: ArrayBuffer | Uint8Array): Promise<string>;
export function readSalesTsv(text: string): SalesRow[];
export function isInApp(row: Pick<SalesRow, 'type' | 'parent'>): boolean;
export function appStoreDays(now: Date): string[];
export function appStoreSummary(rows: SalesRow[], now: Date): { generatedAt: string; sales: AppStoreSale[] };
export function appStoreSales(env: Record<string, string | undefined>, fetchFn: typeof fetch, now: Date): Promise<AppStoreSales>;
export function readEcbRates(xml: string): { date: string; perEur: Record<string, number> };
export function ecbRates(fetchFn: typeof fetch, now: Date): Promise<Rates>;
