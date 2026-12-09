// The App Store's in-app sales per app and day, from App Store Connect's Sales and Trends reports (DAILY, SALES,
// SUMMARY, a gzipped TSV per day), read with a team API key that has the Sales or Finance role. Plain JavaScript
// on fetch and WebCrypto, so vitest runs it against a fake Apple and Deno serves it (stats-admin).
// Also the euro's reference rates of the European Central Bank, to show the studio's income in one currency.
// Per month, MONTHS back: the MONTHLY summary of each closed month (Apple publishes it a few days after), else that
// month's days; and Apple's commission as its proceeds show it, per country where the VAT in the price is known.

import { VAT, readCut } from './storeCut.mjs';

export const APPSTORE_KEY = 'appstore';
export const APPSTORE_CACHE_MINUTES = 60;
export const RATES_KEY = 'rates';
export const RATES_CACHE_MINUTES = 12 * 60;
export const ASC_API = 'https://api.appstoreconnect.apple.com/v1/salesReports';
export const ECB_RATES = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const DAY = 86_400_000;
const PARALLEL = 6;
export const MONTHS = 6;

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text64url = (s) => b64url(new TextEncoder().encode(s));
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);

/** A short-lived App Store Connect token: an ES256 JWT signed with the .p8 key (WebCrypto signs ECDSA in the raw
 *  r||s form JWT wants). */
export async function ascToken(env, now) {
	const pem = String(env.ASC_PRIVATE_KEY ?? '').replace(/\\n/g, '\n');
	const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
	const signer = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
	const iat = Math.floor(now.getTime() / 1000);
	const unsigned = `${text64url(JSON.stringify({ alg: 'ES256', kid: String(env.ASC_KEY_ID).trim(), typ: 'JWT' }))}.${text64url(JSON.stringify({ iss: String(env.ASC_ISSUER_ID).trim(), iat, exp: iat + 1200, aud: 'appstoreconnect-v1' }))}`;
	const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, new TextEncoder().encode(unsigned));
	return `${unsigned}.${b64url(sig)}`;
}

/** A gzip body as text. */
export async function gunzip(buf) {
	return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

const num = (s) => {
	const n = Number(String(s ?? '').trim());
	return Number.isFinite(n) ? n : 0;
};
const cell = (s, max = 80) => String(s ?? '').trim().slice(0, max);

/** A Sales SUMMARY report's rows: per unit amounts multiplied by the units (negative for a refund). */
export function readSalesTsv(text) {
	const lines = String(text ?? '').split(/\r?\n/).filter((l) => l.trim());
	if (!lines.length) return [];
	const head = lines[0].split('\t').map((h) => h.trim().toLowerCase());
	const col = (name) => head.indexOf(name);
	const at = { sku: col('sku'), title: col('title'), type: col('product type identifier'), units: col('units'), proceeds: col('developer proceeds'), begin: col('begin date'), proceedsCurrency: col('currency of proceeds'), price: col('customer price'), customerCurrency: col('customer currency'), parent: col('parent identifier'), country: col('country code') };
	return lines.slice(1).map((line) => {
		const r = line.split('\t');
		const units = num(r[at.units]);
		// MM/DD/YYYY in the report.
		const [m, d, y] = cell(r[at.begin], 10).split('/');
		return {
			date: y && m && d ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : '',
			sku: cell(r[at.sku]),
			title: cell(r[at.title]),
			type: cell(r[at.type], 10).toUpperCase(),
			parent: cell(r[at.parent]),
			units,
			proceeds: Math.round(num(r[at.proceeds]) * units * 100) / 100,
			currency: cell(r[at.proceedsCurrency], 3).toUpperCase(),
			gross: Math.round(num(r[at.price]) * units * 100) / 100,
			grossCurrency: cell(r[at.customerCurrency], 3).toUpperCase(),
			country: cell(r[at.country], 2).toUpperCase(),
		};
	});
}

/** An in-app purchase row (IA…, FI…, or any row with a parent app), not an app download. */
export const isInApp = (row) => /^(IA|FI)/.test(row.type) || !!row.parent;

/** The report's days: from the earlier of the month's first day and 29 days ago, to yesterday (today has none yet). */
export function appStoreDays(now) {
	const today = isoDay(now);
	const monthStart = `${today.slice(0, 8)}01`;
	const from30 = isoDay(now.getTime() - 29 * DAY);
	const days = [];
	for (let t = Date.parse(`${from30 < monthStart ? from30 : monthStart}T00:00:00Z`); isoDay(t) < today; t += DAY) days.push(isoDay(t));
	return days;
}

/** The app names of the reports' rows: its own download rows when there are some, else the in-app row's parent. */
const appNames = (rows) => new Map(rows.filter((r) => !isInApp(r) && r.sku && r.title).map((r) => [r.sku, r.title]));

/** The in-app sales of the reports' rows, per day, app, product, country and currency. */
export function appStoreSummary(rows, now) {
	const names = appNames(rows);
	const sales = new Map();
	for (const r of rows.filter(isInApp)) {
		if (!r.date) continue;
		const app = names.get(r.parent) ?? (r.parent || r.title);
		const key = `${r.date}|${app}|${r.title}|${r.country}|${r.currency}|${r.grossCurrency}`;
		const s = sales.get(key) ?? { date: r.date, app, product: r.title, country: r.country, units: 0, proceeds: 0, currency: r.currency, gross: 0, grossCurrency: r.grossCurrency };
		s.units += r.units;
		s.proceeds = Math.round((s.proceeds + r.proceeds) * 100) / 100;
		s.gross = Math.round((s.gross + r.gross) * 100) / 100;
		sales.set(key, s);
	}
	return { generatedAt: now.toISOString(), sales: [...sales.values()].sort((a, b) => a.date.localeCompare(b.date) || a.app.localeCompare(b.app)) };
}

/** In-app rows summed per month, app and currency. */
export function appStoreMonths(rows, month) {
	const names = appNames(rows);
	const out = new Map();
	for (const r of rows.filter(isInApp)) {
		const app = names.get(r.parent) ?? (r.parent || r.title);
		const key = `${app}|${r.currency}|${r.grossCurrency}`;
		const m = out.get(key) ?? { month, app, units: 0, proceeds: 0, currency: r.currency, gross: 0, grossCurrency: r.grossCurrency };
		m.units += r.units;
		m.proceeds = Math.round((m.proceeds + r.proceeds) * 100) / 100;
		m.gross = Math.round((m.gross + r.gross) * 100) / 100;
		out.set(key, m);
	}
	return [...out.values()];
}

/** Apple's commission per unit sold: 1 − proceeds ÷ the price before VAT, where the price and the proceeds share a
 *  currency and the country's VAT is known. */
export const appleShares = (rows) => rows.filter(isInApp).flatMap((r) => {
	const vat = Object.hasOwn(VAT, r.country) ? VAT[r.country] : undefined;
	if (vat === undefined || r.currency !== r.grossCurrency || r.units <= 0 || r.gross <= 0) return [];
	return Array(Math.min(r.units, 50)).fill(1 - (r.proceeds / r.gross) * (1 + vat));
});

const ym = (t) => new Date(t).toISOString().slice(0, 7);
/** The MONTHS months up to `now`'s, oldest first, as YYYY-MM. */
export function lastMonths(now, n = MONTHS) {
	const y = now.getUTCFullYear(), m = now.getUTCMonth();
	return Array.from({ length: n }, (_, i) => ym(Date.UTC(y, m - (n - 1 - i), 1)));
}

/** Every day's report of the 30 days and the month, a few at a time (a day with no sale answers 404); then each
 *  closed month of the MONTHS: its MONTHLY report, else, before Apple publishes it, its days. */
export async function appStoreSales(env, fetchFn, now) {
	const token = await ascToken(env, now);
	const errors = [];
	const report = async (frequency, date) => {
		const q = new URLSearchParams({
			'filter[frequency]': frequency, 'filter[reportDate]': date, 'filter[reportSubType]': 'SUMMARY',
			'filter[reportType]': 'SALES', 'filter[vendorNumber]': String(env.ASC_VENDOR_NUMBER).trim(), 'filter[version]': '1_0',
		});
		const res = await fetchFn(`${ASC_API}?${q}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/a-gzip' } });
		if (res.status === 404) return null;
		if (res.status === 401 || res.status === 403) throw new Error(`App Store Connect: ${res.status}`);
		if (!res.ok) {
			errors.push(`${date} : ${res.status}`);
			return [];
		}
		try {
			return readSalesTsv(await gunzip(await res.arrayBuffer()));
		} catch (e) {
			errors.push(`${date} : ${String(e?.message ?? e).slice(0, 120)}`);
			return [];
		}
	};
	const daily = async (days) => {
		const out = [];
		for (let i = 0; i < days.length; i += PARALLEL) {
			for (const got of await Promise.all(days.slice(i, i + PARALLEL).map((d) => report('DAILY', d)))) if (got) out.push(...got);
		}
		return out;
	};
	const days = appStoreDays(now);
	const rows = await daily(days);
	const months = lastMonths(now);
	const current = months[months.length - 1];
	const monthRows = new Map([[current, rows.filter((r) => r.date.startsWith(current))]]);
	for (const m of months.slice(0, -1)) {
		const got = await report('MONTHLY', m);
		if (got) monthRows.set(m, got.map((r) => ({ ...r, date: r.date || `${m}-01` })));
		// No MONTHLY report for an older month: it had no sale.
		else if (m !== months[months.length - 2]) monthRows.set(m, []);
		else {
			// The previous month's report is not published yet: its days, those the 30 days do not already hold.
			const all = [];
			for (let t = Date.parse(`${m}-01T00:00:00Z`); ym(t) === m; t += DAY) all.push(isoDay(t));
			const missing = all.filter((d) => !days.includes(d));
			monthRows.set(m, [...rows.filter((r) => r.date.startsWith(m)), ...(await daily(missing))]);
		}
	}
	const monthly = [...monthRows].flatMap(([m, r]) => appStoreMonths(r, m));
	const sharesFrom = [...monthRows.values()].flat();
	return {
		...appStoreSummary(rows, now), from: days[0], to: days[days.length - 1],
		monthsFrom: months[0], months: monthly.sort((a, b) => a.month.localeCompare(b.month) || a.app.localeCompare(b.app)),
		cut: readCut(appleShares(sharesFrom)), errors,
	};
}

/** The ECB's reference rates: how much of each currency one euro buys, on the day they give. */
export function readEcbRates(xml) {
	const date = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1] ?? '';
	const perEur = { EUR: 1 };
	for (const m of String(xml).matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) perEur[m[1]] = Number(m[2]);
	return { date, perEur };
}

export async function ecbRates(fetchFn, now) {
	const res = await fetchFn(ECB_RATES);
	if (!res.ok) throw new Error(`ECB: ${res.status}`);
	const rates = readEcbRates(await res.text());
	if (!rates.date || !rates.perEur.USD) throw new Error('ECB: no rates in the answer');
	return { generatedAt: now.toISOString(), ...rates };
}
