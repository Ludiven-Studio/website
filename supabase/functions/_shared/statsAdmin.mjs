// stats-admin's logic: the studio's figures per app, read from the self-hosted Umami (one website per app),
// for /admin/stats/ and the tiles of /admin/, the recent purchases, the studio board of /admin/versions/ and the ad revenue of /admin/revenus/ (LevelPlay). Plain JavaScript with its fetch, cache and admin check passed in,
// so vitest runs it against a fake Umami and a fake table, and Deno serves it (stats-admin/index.ts).
//
// Umami differs between v2 and v3 in a few names (stats as { value } or plain numbers, `eventName` or `event`,
// `host` or `hostname`): every read below accepts both, and a call that fails leaves its figure empty, named
// in `errors`, instead of failing the page.

import { ORDERS_CACHE_MINUTES, ORDERS_KEY, playOrders, probeInstalls } from './playSales.mjs';
import { QUOTAS_KEY, readQuotas } from './quotas.mjs';
import { MONTHS_FROM, MONTH_END_KEY, MONTH_GIVEN_KEY, MONTH_KEY, QUESTION_MS, endingMonth, monthAnswer, monthBefore, monthRange, mergeNear, monthState, nearEnd, nearEnough, readGiven, readMonth } from './months.mjs';
import { REVIEWS_CACHE_MINUTES, REVIEWS_KEY, storeReviews } from './storeReviews.mjs';
import { APPSTORE_CACHE_MINUTES, APPSTORE_KEY, RATES_CACHE_MINUTES, RATES_KEY, appStoreSales, ecbRates } from './appStoreSales.mjs';
import { CAMPAIGNS_CACHE_MINUTES, CAMPAIGNS_KEY, LANDINGS, PLAYERS_BEFORE_DAYS, SITE_WEBSITE_ID, parisMidnight, readCampaigns, readPosts, umamiValues } from './campaigns.mjs';
import { SCAN_EVENT, dbGameDays, umamiGameDays, umamiScanDays } from './gameDays.mjs';
import { LEAGUES_CACHE_MINUTES, LEAGUES_KEY, LEAGUE_PERIODS, hasLeagues, leagueFigures } from './leagues.mjs';
import { levelFunnel } from './levelFunnel.mjs';
import { PROJECT_CACHE_MINUTES, PROJECT_DAYS_KEY, PROJECT_KEY, projectStats, seriesByDay } from './projectStats.mjs';
import { RETENTION_CACHE_MINUTES, RETENTION_KEY, RETENTION_MONTH_KEY, TEST_HOST, retentionDays } from './retention.mjs';
import { RANKS_CACHE_MINUTES, RANKS_HISTORY_DAYS, RANKS_KEY, RANKS_REFRESH_MIN_MINUTES, historyRows, storeRanks } from './storeRanks.mjs';

/** admin_stats_cache through a Supabase client. A failed read throws: taken for a missing row, it would let a month's
 *  kept days be written over. */
export function tableCache(db) {
	return {
		async get(key) {
			const { data, error } = await db.from('admin_stats_cache').select('body, fetched_at').eq('key', key).maybeSingle();
			if (error) throw new Error(error.message);
			return data ? { body: data.body, fetchedAt: data.fetched_at } : null;
		},
		async put(key, body) {
			const { error } = await db.from('admin_stats_cache').upsert({ key, body, fetched_at: new Date().toISOString() });
			if (error) throw new Error(error.message);
		},
		/** Takes the mark `key` for `ms`, in one statement so two callers never both have it; null when another holds it. */
		async claim(key, ms) {
			const mine = crypto.randomUUID(), now = Date.now(), row = { body: { mine }, fetched_at: new Date(now).toISOString() };
			const old = await db.from('admin_stats_cache').update(row).eq('key', key).lt('fetched_at', new Date(now - ms).toISOString()).select('key');
			if (old.error) throw new Error(old.error.message);
			if (old.data?.length) return mine;
			const made = await db.from('admin_stats_cache').upsert({ key, ...row }, { onConflict: 'key', ignoreDuplicates: true }).select('key');
			if (made.error) throw new Error(made.error.message);
			return made.data?.length ? mine : null;
		},
		/** Gives the mark back, unless another has taken it since. */
		async free(key, mine) {
			const { error } = await db.from('admin_stats_cache').update({ fetched_at: new Date(0).toISOString() }).eq('key', key).eq('body->>mine', mine);
			if (error) throw new Error(error.message);
		},
	};
}

export const CACHE_MINUTES = 10;
/** « Actualiser » reads a source again only when its copy is at least this old. */
export const REFRESH_MIN_MINUTES = 1;
export const CACHE_KEY = 'overview';
// admin_stats_cache takes keys of 1 to 40 [a-z0-9_-] only. The keys with a « : » or an Umami id refused every write
// (versions from 13-12-2026, the overview's apps and parts from 14-12), so Pétanque Game never got further.
const SLOT = /^[a-z0-9_-]{1,40}$/;

/** The row key for a cache key: itself when the table takes it, else k- and a 64-bit FNV-1a hash of it. */
export function cacheSlot(key) {
	if (SLOT.test(key)) return key;
	let h = 0xcbf29ce484222325n;
	for (const b of new TextEncoder().encode(key)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
	return `k-${h.toString(16).padStart(16, '0')}`;
}
export const PERIODS = { d1: 1, d7: 7, d28: 28 };
export const TIMEZONE = 'Europe/Paris';
const DAY = 86_400_000;

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
	// Without it the browser asks for leave before almost every question: two calls for one.
	'Access-Control-Max-Age': '7200',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** A count from Umami: a number, or { value } (v2's stats). Anything else counts 0. */
export function num(v) {
	if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : 0;
	if (v && typeof v === 'object' && typeof v.value === 'number') return num(v.value);
	return 0;
}

/** Visitors, visits and page views of a stats answer. */
export function readStats(raw) {
	const r = raw && typeof raw === 'object' ? raw : {};
	return { visitors: num(r.visitors), visits: num(r.visits), pageviews: num(r.pageviews), ...(typeof r.until === 'string' ? { until: r.until } : {}) };
}

/** A metrics or event-data answer ([{ x, y }] or [{ value, total }]) as [{ key, count }], largest first.
 *  Keys stay data: a Map, never object properties. */
export function readCounts(raw) {
	const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
	const sums = new Map();
	for (const row of rows) {
		if (!row || typeof row !== 'object') continue;
		const key = row.x ?? row.value ?? row.name;
		if ((typeof key !== 'string' && typeof key !== 'number') || key === '') continue;
		const k = String(key).slice(0, 80);
		sums.set(k, (sums.get(k) ?? 0) + num(row.y ?? row.total ?? row.count));
	}
	return [...sums].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** Each ad's shows, taps and tap rate (null without a show). */
export function tapRates(shows, taps) {
	const ads = new Map(shows.map((s) => [s.key, { ad: s.key, show: s.count, tap: 0 }]));
	for (const t of taps) {
		const row = ads.get(t.key) ?? { ad: t.key, show: 0, tap: 0 };
		row.tap += t.count;
		ads.set(t.key, row);
	}
	return [...ads.values()].map((r) => ({ ...r, rate: r.show > 0 ? r.tap / r.show : null })).sort((a, b) => b.show - a.show || a.ad.localeCompare(b.ad));
}

const BETA_HOST = /^beta\.|\.beta$/i;
const DEV_HOST = /^dev\.|\.dev$/i;

/** The app's hostnames, the store build first. */
export function readHosts(counts) {
	return counts.map(({ key, count }) => ({ host: key, visitors: count, test: TEST_HOST.test(key) }))
		.sort((a, b) => Number(a.test) - Number(b.test) || b.visitors - a.visitors);
}

/** How many questions one call asks Umami at once about one app: its server has two processors, and the games' servers
 *  share them (30-12-2026: 17 long reads together took both). By app, so a slow one never holds the others back. */
export const UMAMI_AT_ONCE = 2;
/** Runs each work given, at most `max` at a time, the others in their order. */
export function lane(max) {
	let running = 0;
	const waiting = [];
	return async (work) => {
		if (running >= max) await new Promise((go) => waiting.push(go));
		else running++;
		try {
			return await work();
		} finally {
			// The place goes straight to the next one, so `running` only drops when nobody waits.
			const next = waiting.shift();
			if (next) next();
			else running--;
		}
	};
}

/** A small Umami client on `fetch`: login, then GET (UMAMI_AT_ONCE at a time per website) and POST with the token. */
export function umami(base, fetchFn) {
	const lanes = new Map();
	const inTurn = (path, work) => {
		const site = /^\/websites\/([^/?]+)\//.exec(path)?.[1] ?? '';
		if (!lanes.has(site)) lanes.set(site, lane(UMAMI_AT_ONCE));
		return lanes.get(site)(work);
	};
	const root = String(base).replace(/\/+$/, '');
	let token = '';
	async function call(method, path, body) {
		const res = await fetchFn(`${root}/api${path}`, {
			method,
			headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
			body: body ? JSON.stringify(body) : undefined,
		});
		if (!res.ok) {
			// Umami's 400 names the field it refused: keep a bit of it for the page's « Non lus » line.
			const why = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
			throw new Error(`Umami ${method} ${path.split('?')[0]}: ${res.status}${why && why !== '{}' ? ` ${why}` : ''}`);
		}
		return await res.json();
	}
	return {
		async login(username, password) {
			const r = await call('POST', '/auth/login', { username, password });
			if (!r?.token) throw new Error('Umami login: no token');
			token = r.token;
		},
		get: (path) => inTurn(path, () => call('GET', path)),
		post: (path, body) => call('POST', path, body),
	};
}

// The questions the stats server's daily totals can answer (ops umami-totals): the days that are over come from small
// ready tables, today from Umami's own. The same paths and answers as Umami's API.
const FROM_TOTALS = /^\/websites\/[0-9a-f-]{36}\/(?:event-data\/values|events\/series|stats|sessions\/stats|metrics)\?/i;
// An answer takes well under a second; a slower one is better asked of Umami, the function having 150 s in all.
export const TOTALS_TIMEOUT_MS = 6_000;
/** `u` asking the totals first, and Umami for what they do not hold (422) or when they do not answer: after three
 *  failures in a row they are left alone for this call. Without their address or key, `u` as it is. */
export function withTotals(u, env, fetchFn, log) {
	if (!env.TOTALS_URL || !env.TOTALS_KEY) return u;
	const root = String(env.TOTALS_URL).replace(/\/+$/, '');
	let failed = 0;
	const down = (why) => {
		if (++failed === 3) log?.(`stats-admin totals left alone: ${why}`);
	};
	return {
		...u,
		get: async (path) => {
			if (failed < 3 && FROM_TOTALS.test(path) && (!path.includes('/metrics?') || /[?&]type=event(?:&|$)/.test(path))) {
				try {
					const res = await fetchFn(`${root}${path}`, { headers: { Accept: 'application/json', 'x-totals-key': env.TOTALS_KEY }, signal: AbortSignal.timeout(TOTALS_TIMEOUT_MS) });
					if (res.ok) {
						const body = await res.json();
						failed = 0;
						return body;
					}
					if (res.status !== 422) down(String(res.status));
				} catch (e) {
					down(String(e?.name ?? 'error'));
				}
			}
			return u.get(path);
		},
	};
}

const query = (o) => new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString();

/** The platform of an Umami OS name (read from the apps' User-Agent), or null for any other. */
export function osPlatform(os) {
	if (/android/i.test(os)) return 'android';
	if (/^ios$|iphone|ipad/i.test(os)) return 'ios';
	return null;
}

const total = (counts) => (counts ?? []).reduce((s, c) => s + c.count, 0);

/** The first store version of each app whose app_open says « ads » once the consent window is known, in AdsStat's words
 *  (LudivenTools, 2026-12-27). Before it, « unasked » also covers players who had answered: never add the two up. */
export const ADS_WORDS_FROM = [
	{ app: /p[eé]tanque ?game/i, since: '1.0.42' },
	{ app: /p[eé]tanque ?meet/i, since: '1.1.10' },
	{ app: /p[eé]tanque ?(ar\b|scan)/i, since: '1.2.26' },
];

const sumCounts = (lists) => {
	const sums = new Map();
	for (const list of lists) for (const c of list ?? []) sums.set(c.key, (sums.get(c.key) ?? 0) + c.count);
	return [...sums].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
};

/** app_open's ads words of the store builds from `since` on, one read per version: { all, by(filters) }; null when no
 *  such version was launched, or a read failed. */
async function readAdsWords(values, hosts, since, errors) {
	const read = async (property, filters) => {
		const lists = await Promise.all(hosts.map((h) => values('app_open', property, { host: h, hostname: h, ...filters })));
		return lists.includes(null) ? null : sumCounts(lists);
	};
	const versions = (await read('app_version', {}))?.filter((c) => c.count > 0 && !/beta/i.test(c.key) && baseVersion(c.key) && versionAtMost(since, baseVersion(c.key)));
	if (!versions?.length) return null;
	const by = async (filters) => {
		const lists = await Promise.all(versions.map((v) => read('ads', { ...filters, epf0: `1.eq.app_version.${v.key}` })));
		return lists.includes(null) ? null : lists;
	};
	const lists = await by({});
	if (!lists) return null;
	const over = versions.find((v, i) => total(lists[i]) > v.count);
	if (over) {
		errors.push(`app_open.ads (${over.key}) : filtre par version ignoré par Umami`);
		return null;
	}
	return { all: sumCounts(lists), by: async (filters) => { const l = await by(filters); return l && sumCounts(l); } };
}

/** The ad consent figures of one app over 28 days: the answers to its window (ad_consent { result }), the state at
 *  each launch for the apps that send it (app_open { ads }), then the same per platform, read with Umami's OS filter.
 *  `values(event, property, filters)` reads one property; `osVisitors` is [{ key, count }]. `since` and `launches`:
 *  the launches of ADS_WORDS_FROM's versions alone, also counted in `opens`; `app`: its name, then its domain. */
export async function readConsent(values, osVisitors, errors, hosts = null, app = '') {
	const since = ADS_WORDS_FROM.find((a) => a.app.test(app))?.since;
	const [answers, opens, words] = await Promise.all([
		values('ad_consent', 'result'), values('app_open', 'ads'),
		since ? readAdsWords(values, storeHostsOf(hosts, app.split(' ').pop()), since, errors) : null,
	]);
	if (answers === null && opens === null) return null;
	const consent = { answers, opens, platforms: null, ...(words && { since, launches: words.all }) };
	if (!total(answers) && !total(opens)) return consent;
	if (!osVisitors) return consent;
	const byPlatform = new Map();
	for (const { key, count } of osVisitors) {
		const platform = osPlatform(key);
		if (!platform) continue;
		const row = byPlatform.get(platform) ?? { platform, os: [], visitors: 0 };
		row.os.push(key);
		row.visitors += count;
		byPlatform.set(platform, row);
	}
	const platforms = await Promise.all([...byPlatform.values()].map(async (p) => {
		const read = (event, property, has) => (has ? Promise.all(p.os.map((os) => values(event, property, { os }))) : Promise.resolve([[]]));
		const [a, o, w] = await Promise.all([
			read('ad_consent', 'result', total(answers) > 0), read('app_open', 'ads', total(opens) > 0),
			words ? Promise.all(p.os.map((os) => words.by({ os }))) : [],
		]);
		if (a.includes(null) || o.includes(null) || w.includes(null)) return null;
		return { platform: p.platform, visitors: p.visitors, answers: sumCounts(a), opens: sumCounts(o), ...(words && { launches: sumCounts(w) }) };
	}));
	if (platforms.includes(null)) return consent;
	// An Umami that ignores the OS filter answers every platform with the app's totals: more than the whole.
	const over = (field, all) => platforms.reduce((s, p) => s + total(p[field]), 0) > total(all);
	if (over('answers', answers) || over('opens', opens) || (words && over('launches', words.all))) {
		errors.push('consent per platform: Umami did not filter by OS');
		return consent;
	}
	consent.platforms = platforms.sort((x, y) => x.platform.localeCompare(y.platform));
	return consent;
}

/** The hostnames of an app's store builds. */
function storeHostsOf(hosts, domain) {
	const listed = (hosts ?? []).map((h) => h.key).filter((h) => h && !TEST_HOST.test(h));
	return listed.length ? listed : [baseAppKey(domain)].filter(Boolean);
}

/** app_open's versions, beta builds left out: one row per x.y.z, newest first. */
export function storeVersions(counts) {
	const sums = new Map();
	for (const { key, count } of counts ?? []) {
		if (/beta/i.test(key)) continue;
		const v = baseVersion(key);
		if (v) sums.set(v, (sums.get(v) ?? 0) + count);
	}
	return [...sums].map(([key, count]) => ({ key, count })).sort((a, b) => (a.key === b.key ? 0 : versionAtMost(a.key, b.key) ? 1 : -1));
}

/** The launches of the store builds per app version over 28 days (or `days`) (app_open.app_version, sent by every event of the
 *  Ludiven template), then per platform with Umami's OS filter. A store build's hostname is its bundle id, a test
 *  build's ends in .dev or .beta: each store host is read with Umami's host filter (host in v2, hostname in v3) and
 *  summed. Launches, not players. */
export async function readVersions(values, osVisitors, hosts, domain, errors, days = 28) {
	const storeHosts = storeHostsOf(hosts, domain);
	if (!storeHosts.length) return null;
	const read = async (filters = {}) => {
		const lists = await Promise.all(storeHosts.map((h) => values('app_open', 'app_version', { host: h, hostname: h, ...filters })));
		return lists.includes(null) ? null : lists.flat();
	};
	const [all, store] = await Promise.all([values('app_open', 'app_version'), read()]);
	if (store === null || !total(all ?? store)) return null;
	// An Umami that ignores the host filter answers each host with every build's launches: as many as without it, or more.
	const tests = (hosts ?? []).some((h) => TEST_HOST.test(h.key) && h.count > 0);
	const allBuilds = all !== null && total(all) > 0 && (tests || storeHosts.length > 1) && total(store) >= total(all);
	if (allBuilds) errors.push('app_version: Umami did not filter by host, test builds included');
	const versions = { days, total: storeVersions(allBuilds ? all : store), platforms: null, allBuilds };
	if (allBuilds) return versions;
	const byPlatform = new Map();
	for (const { key } of osVisitors ?? []) {
		const platform = osPlatform(key);
		if (platform) byPlatform.set(platform, [...(byPlatform.get(platform) ?? []), key]);
	}
	if (!byPlatform.size) return versions;
	const platforms = await Promise.all([...byPlatform].map(async ([platform, names]) => {
		const lists = await Promise.all(names.map((os) => read({ os })));
		return lists.includes(null) ? null : { platform, versions: storeVersions(lists.flat()) };
	}));
	if (platforms.includes(null)) return versions;
	if (platforms.reduce((n, p) => n + total(p.versions), 0) > total(versions.total)) {
		errors.push('app_version per platform: Umami did not filter by OS');
		return versions;
	}
	versions.platforms = platforms.sort((x, y) => x.platform.localeCompare(y.platform));
	return versions;
}

// The outcome of each purchase and sign-in, read event by event (Umami 3's event-data list): the gauges split by
// outcome, and the failures by reason, platform and build. The event list gives each failure's hostname and OS.
export const OUTCOME_PAGE = 100;
export const OUTCOME_PAGES = 20;
// Pages after the first are asked this many at a time: one after another, Pétanque Game's sign-ins never ended within
// a call (15-12-2026).
export const OUTCOME_BATCH = 5;

/** Pages 2…last of a list whose first page gave the count, OUTCOME_BATCH at a time, in page order. done(pages so far)
 *  stops between two batches. */
async function laterPages(last, read, done = () => false) {
	const out = [];
	for (let from = 2; from <= last; from += OUTCOME_BATCH) {
		if (done(out)) break;
		const batch = Array.from({ length: Math.min(OUTCOME_BATCH, last - from + 1) }, (_, i) => from + i);
		out.push(...(await Promise.all(batch.map(read))));
	}
	return out;
}
const pagesFor = (count) => (Number.isFinite(count) ? Math.min(OUTCOME_PAGES, Math.ceil(count / OUTCOME_PAGE)) : 1);
const OUTCOMES = { ok: 'ok', success: 'ok', fail: 'fail', failed: 'fail', error: 'fail', cancel: 'cancel', cancelled: 'cancel', canceled: 'cancel', later: 'later' };

/** ok, fail, cancel, later, or other: the apps word the same outcome differently. */
export const outcomeOf = (result) => OUTCOMES[String(result ?? '').toLowerCase()] ?? 'other';

// The reason a store gives when the player closed its sheet: a cancel, whatever the result says.
const USER_CANCEL = /^user_?cancel/;

// Store builds that sent a closed Google or Apple sheet, or a cancelled purchase, as a failure: up to these versions
// included, their fail reads « échoués ou annulés ». An event without a version stays a failure.
export const NO_CANCEL = {
	'com.ludivenstudio.petanquegame': { sign_in: '1.0.14', iap_result: '1.0.17' },
};

const baseAppKey = (domain) => String(domain ?? '').toLowerCase().replace(/\.(dev|beta)$/, '');

/** "1.0.14" from "1.0.14", "1.0.15-beta3" or "1.0.14 (114)"; null without one. */
export function baseVersion(v) {
	const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(v ?? '').trim());
	return m ? `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}` : null;
}

/** a <= b, both "x.y.z". */
export function versionAtMost(a, b) {
	const x = a.split('.').map(Number), y = b.split('.').map(Number);
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
	return true;
}

/** store, dev or beta from the build's hostname; ? without one. */
export function buildOf(hostname, appVersion = '') {
	if (/beta/i.test(appVersion) || BETA_HOST.test(hostname ?? '')) return 'beta';
	if (DEV_HOST.test(hostname ?? '')) return 'dev';
	return hostname ? 'store' : '?';
}

/** The screen an online match is played on (Pétanque Game 1.0.15 and later, where each screen is a page view). */
export const ONLINE_PATH = '/match/online';

/** Online match starts per app version, newest first, with match_start's whole « online » count beside them.
 *  Each phone sends its own start, so a game between two phones counts twice. Null when the app sends none, or
 *  when the screen filter was ignored (more starts by version than online starts in all). */
export function onlineMatches(byVersion, modes, errors) {
	if (!byVersion) return null;
	const total = modes ? modes.find((c) => c.key === 'online')?.count ?? 0 : null;
	const sum = byVersion.reduce((s, c) => s + c.count, 0);
	if (total !== null && sum > total) {
		errors.push(`match_start.app_version (${ONLINE_PATH}): filtre d'écran ignoré par Umami`);
		return null;
	}
	if (sum === 0 && !total) return null;
	const rank = (c) => baseVersion(c.key);
	const versions = [...byVersion].sort((a, b) => {
		const x = rank(a), y = rank(b);
		if (x && y && x !== y) return versionAtMost(x, y) ? 1 : -1;
		if (x && !y) return -1;
		if (y && !x) return 1;
		return String(b.key).localeCompare(String(a.key));
	});
	return { versions, total };
}

/** One event's properties, lowercased. */
function eventProps(entry) {
	const props = new Map();
	for (const p of Array.isArray(entry?.eventProperties) ? entry.eventProperties : []) {
		if (!p || typeof p.dataKey !== 'string') continue;
		const v = p.stringValue ?? p.numberValue ?? p.value;
		if (v != null) props.set(p.dataKey, str(v).toLowerCase());
	}
	return props;
}

/** One event's outcomes over the range, per value of keyProp (item, provider), and its failures by reason × key ×
 *  platform × build × version. partial: more events than OUTCOME_PAGES pages, the newest only are counted.
 *  noCancelUpTo: the last version whose fail also covers a cancel (« mixed »). */
export async function readOutcomes(u, id, range, event, keyProp, opts = {}) {
	return outcomesFrom([await readOutcomeTally(u, id, range, event, keyProp, opts)]);
}

/** One range's outcomes as tally rows (key × outcome × reason × platform × build × version, with their count and
 *  retries), small enough to keep: a past day's never change. */
export async function readOutcomeTally(u, id, range, event, keyProp, { noCancelUpTo } = {}) {
	const found = [];
	const dataPage = (page) => u.get(`/websites/${id}/event-data?${query({ ...range, event, page, pageSize: OUTCOME_PAGE })}`);
	const first = await dataPage(1);
	const count = Number(first?.count);
	const total = Number.isFinite(count) ? count : rows(first).length;
	const last = rows(first).length < OUTCOME_PAGE ? 1 : pagesFor(count);
	const partial = Number.isFinite(count) && Math.ceil(count / OUTCOME_PAGE) > OUTCOME_PAGES;
	for (const body of [first, ...(await laterPages(last, dataPage))]) {
		for (const e of rows(body)) {
			const name = e?.eventName ?? e?.event;
			if (name !== undefined && name !== event) continue;
			const props = eventProps(e);
			const version = props.get('app_version') ?? '';
			const base = baseVersion(version);
			const reason = (props.get('reason') || props.get('error') || '').slice(0, 60);
			let outcome = outcomeOf(props.get('result'));
			// A store that said the player cancelled (« UserCancelled », Pétanque Game up to 1.0.17) is a cancel.
			if (outcome === 'fail' && USER_CANCEL.test(reason)) outcome = 'cancel';
			else if (outcome === 'fail' && noCancelUpTo && base && versionAtMost(base, noCancelUpTo)) outcome = 'mixed';
			found.push({
				event: typeof e?.eventId === 'string' ? e.eventId : '',
				key: (props.get(keyProp) || '?').slice(0, 40),
				outcome,
				reason,
				version,
				base: base ?? '?',
				again: props.get('again') === 'yes',
			});
		}
	}

	// The hostname and OS of the failures only, from the event list (newest first, like the event-data list).
	const meta = new Map();
	const failed = (f) => f.outcome === 'fail' || f.outcome === 'mixed';
	const broken = (f) => failed(f) || f.outcome === 'cancel';
	const wanted = new Set(found.filter((f) => broken(f) && f.event).map((f) => f.event));
	const take = (body) => {
		for (const e of rows(body)) {
			if (!e || !wanted.has(e.id)) continue;
			meta.set(e.id, { host: typeof e.hostname === 'string' ? e.hostname : '', os: typeof e.os === 'string' ? e.os : '' });
			wanted.delete(e.id);
		}
	};
	if (wanted.size > 0) {
		const eventsPage = (page) => u.get(`/websites/${id}/events?${query({ ...range, event, page, pageSize: OUTCOME_PAGE })}`);
		const head = await eventsPage(1);
		take(head);
		const more = rows(head).length < OUTCOME_PAGE ? 1 : pagesFor(Number(head?.count));
		await laterPages(more, async (page) => take(await eventsPage(page)), () => wanted.size === 0);
	}

	const tally = new Map();
	for (const f of found) {
		let row;
		if (broken(f)) {
			const m = meta.get(f.event);
			const platform = m ? (osPlatform(m.os) ?? (m.os ? 'other' : '?')) : '?';
			row = { key: f.key, outcome: f.outcome, reason: f.reason, platform, build: buildOf(m?.host, f.version), version: f.base };
		} else row = { key: f.key, outcome: f.outcome, reason: '', platform: '', build: '', version: '' };
		const k = `${row.key}|${row.outcome}|${row.reason}|${row.platform}|${row.build}|${row.version}`;
		const t = tally.get(k) ?? { ...row, count: 0, again: 0 };
		t.count++;
		// « Réessayer » after a failure (again=yes, Pétanque Game from 1.0.18).
		if (f.again && failed(f)) t.again++;
		tally.set(k, t);
	}
	return { rows: [...tally.values()], read: found.length, total, partial };
}

/** The page's outcomes from one or more tallies (one per range, e.g. per day). */
export function outcomesFrom(tallies) {
	const split = new Map();
	const failures = new Map();
	const cancels = new Map();
	for (const t of tallies) {
		for (const r of t.rows) {
			const s = split.get(r.key) ?? { key: r.key, ok: 0, fail: 0, mixed: 0, cancel: 0, later: 0, other: 0, again: 0 };
			s[r.outcome] += r.count;
			s.again += r.again;
			split.set(r.key, s);
			if (r.outcome !== 'fail' && r.outcome !== 'mixed' && r.outcome !== 'cancel') continue;
			const into = r.outcome === 'cancel' ? cancels : failures;
			const k = `${r.key}|${r.outcome}|${r.reason}|${r.platform}|${r.build}|${r.version}`;
			const row = into.get(k) ?? { key: r.key, outcome: r.outcome, reason: r.reason, platform: r.platform, build: r.build, version: r.version, count: 0 };
			row.count += r.count;
			into.set(k, row);
		}
	}
	const byCount = (rows) => [...rows.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)).slice(0, 40);
	const sum = (s) => s.ok + s.fail + s.mixed + s.cancel + s.later + s.other;
	return {
		split: [...split.values()].sort((a, b) => sum(b) - sum(a) || a.key.localeCompare(b.key)),
		failures: byCount(failures),
		cancels: byCount(cancels),
		read: tallies.reduce((n, t) => n + t.read, 0),
		total: tallies.reduce((n, t) => n + t.total, 0),
		partial: tallies.some((t) => t.partial),
	};
}

export const OUTCOME_DAYS = 28;
// Days read at once: Umami answers each with up to OUTCOME_BATCH pages in flight.
const DAYS_AT_ONCE = 4;

/** An event's outcomes over the last OUTCOME_DAYS UTC days, one tally a day. dayPart(name, run) keeps a past day's
 *  (it no longer changes); today's is read at each call. A day that failed is named in errors and left out. */
export async function readOutcomesByDay(u, id, end, event, keyProp, opts, dayPart, errors) {
	const today = Math.floor(end / DAY) * DAY;
	const read = (startAt) => readOutcomeTally(u, id, { startAt, endAt: Math.min(startAt + DAY, end) }, event, keyProp, opts);
	// Today first: an Umami without the event list (v2) says so once.
	let first;
	try {
		first = await read(today);
	} catch (e) {
		errors.push(`${event} outcomes: ${String(e?.message ?? e).slice(0, 240)}`);
		return null;
	}
	const starts = Array.from({ length: OUTCOME_DAYS - 1 }, (_, i) => today - (i + 1) * DAY);
	const tallies = [first];
	for (let i = 0; i < starts.length; i += DAYS_AT_ONCE) {
		const got = await Promise.allSettled(starts.slice(i, i + DAYS_AT_ONCE).map((startAt) =>
			dayPart(`day ${event} outcomes ${startAt}`, () => read(startAt)).then((r) => r.value)));
		got.forEach((g, k) => {
			if (g.status === 'fulfilled') tallies.push(g.value);
			else errors.push(`${event} ${new Date(starts[i + k]).toISOString().slice(0, 10)}: ${String(g.reason?.message ?? g.reason).slice(0, 200)}`);
		});
	}
	return outcomesFrom(tallies);
}

/** A part read without a cache: run(errors) → { value, errors }. */
export async function plainPart(_name, run) {
	const errors = [];
	const value = await run(errors);
	return { value, errors };
}

/**
 * Everything the page shows for one Umami website; each failed call is named in `errors`. part(name, run, minutes?)
 * reads one piece (run(errors) → value) and gives { value, errors }: the overview keeps each piece on its own, so an
 * app too slow for one call still gets further at each call. until (epoch ms): an outcome part not read by then is left
 * out, named in `reading`, and handed to late(promise) to finish for a later call.
 */
export async function appStats(u, site, now, part = plainPart, { until, late } = {}) {
	const errors = [];
	const reading = [];
	// Pétanque Game's sign-ins took more than a whole call (15-12-2026): the app shows without them meanwhile.
	const slow = async (name, work) => {
		if (!until) return work;
		let timer;
		const LATE = Symbol('late');
		const over = new Promise((resolve) => { timer = setTimeout(() => resolve(LATE), Math.max(0, until - Date.now())); });
		const got = await Promise.race([work, over]);
		clearTimeout(timer);
		if (got !== LATE) return got;
		reading.push(name);
		late?.(work);
		return null;
	};
	const id = encodeURIComponent(site.id);
	const end = now.getTime();
	const range = (days, back = 0) => ({ startAt: end - (days + back) * DAY, endAt: end - back * DAY });
	const piece = async (name, run, minutes) => {
		const r = await part(name, run, minutes);
		errors.push(...r.errors);
		return r.value;
	};
	const safeIn = (errs) => async (what, fn) => {
		try {
			return await fn();
		} catch (e) {
			errs.push(`${what}: ${String(e?.message ?? e).slice(0, 240)}`);
			return null;
		}
	};
	const valuesIn = (errs) => (event, property, filters = {}) => safeIn(errs)(`${event}.${property}${filters.os ? ` (${filters.os})` : ''}`, async () =>
		readCounts(await u.get(`/websites/${id}/event-data/values?${query({ ...range(28), event, eventName: event, propertyName: property, ...filters })}`)));
	const [d1, d7, d28, prev7, events, hostname, iapItem, iapResult, signProvider, signResult, adShow, adTap, os, startFormat, startSource, onlineVersions, matchModes] = await piece('figures', (errs) => {
		const safe = safeIn(errs);
		const values = valuesIn(errs);
		const periodStats = (what, r) => safe(what, async () => {
			// /stats counts pageviews only; the apps send events only, so their visitors come from the session
			// stats, which count every event (Umami 2.14 and later). The larger of the two wins.
			const page = readStats(await u.get(`/websites/${id}/stats?${query(r)}`));
			const all = await u.get(`/websites/${id}/sessions/stats?${query(r)}`).then(readStats).catch(() => null);
			return all ? { ...page, visitors: Math.max(page.visitors, all.visitors), visits: Math.max(page.visits, all.visits) } : page;
		});
		return Promise.all([
			...Object.values(PERIODS).map((days) => periodStats(`stats ${days} j`, range(days))),
			// The 7 days before the last 7, for the week's trend.
			periodStats('stats 7 j précédents', range(7, 7)),
			safe('events', async () => readCounts(await u.get(`/websites/${id}/metrics?${query({ ...range(28), type: 'event' })}`))),
			safe('hosts', async () => {
				// Newer Umami names it hostname, older host; an empty answer to hostname is an answer.
				const v3 = await u.get(`/websites/${id}/metrics?${query({ ...range(28), type: 'hostname' })}`).then(readCounts).catch(() => null);
				return v3 ?? readCounts(await u.get(`/websites/${id}/metrics?${query({ ...range(28), type: 'host' })}`));
			}),
			values('iap_result', 'item'),
			values('iap_result', 'result'),
			values('sign_in', 'provider'),
			values('sign_in', 'result'),
			values('house_ad_show', 'ad'),
			values('house_ad_tap', 'ad'),
			safe('os', async () => readCounts(await u.get(`/websites/${id}/metrics?${query({ ...range(28), type: 'os' })}`))),
			// The ads the app put on screen (AdStats in LudivenTools): a banner counts once per session.
			values('ad_start', 'format'),
			values('ad_start', 'source'),
			// Umami 2 filters the screen on `url`, Umami 3 on `path`; each ignores the other's name.
			values('match_start', 'app_version', { url: ONLINE_PATH, path: ONLINE_PATH }),
			values('match_start', 'mode'),
		]);
	});
	const sent = (event) => (events ?? []).some((e) => e.key === event && e.count > 0);
	const some = (r) => (r ?? []).some((c) => c.count > 0);
	const noCancel = Object.hasOwn(NO_CANCEL, baseAppKey(site.domain)) ? NO_CANCEL[baseAppKey(site.domain)] : undefined;
	const umami = umamiValues(u, readCounts, site.id);
	const dayPart = (name, run) => part(name, run, PAST_DAY_MINUTES);
	// A past day's duels no longer change: each is kept a day on its own, so only today's is read again.
	const dayValues = (event, property, startAt, endAt, filters) => endAt < end - 1
		? part(`day ${event}.${property} ${startAt}`, () => umami(event, property, startAt, endAt, filters), PAST_DAY_MINUTES).then((r) => r.value)
		: umami(event, property, startAt, endAt, filters);
	// Scans per day: one light reading a store host, the test builds left out.
	const scansPerDay = (startAt, endAt) => Promise.all(storeHostsOf(hostname, site.domain).map(async (h) =>
		seriesByDay(await u.get(`/websites/${id}/events/series?${query({ startAt, endAt, unit: 'day', timezone: TIMEZONE, event: SCAN_EVENT, host: h, hostname: h })}`), SCAN_EVENT)));
	const [[consent, versions], paths, coins, gameDays, scanDays, levels, purchaseOutcomes, signInOutcomes] = await Promise.all([
		piece('versions', (errs) => Promise.all([readConsent(valuesIn(errs), os, errs, hostname, `${site.name ?? ''} ${site.domain ?? ''}`), readVersions(valuesIn(errs), os, hostname, site.domain, errs)])),
		// The website only: its views per page over 7 days, for its sections on /admin/projet/ (Umami 3 says path, 2 url).
		String(site.id) === SITE_WEBSITE_ID
			? piece('paths', (errs) => safeIn(errs)('paths 7 j', async () => {
				const v3 = await u.get(`/websites/${id}/metrics?${query({ ...range(7), type: 'path', limit: 500 })}`).then(readCounts).catch(() => null);
				return v3 ?? readCounts(await u.get(`/websites/${id}/metrics?${query({ ...range(7), type: 'url', limit: 500 })}`));
			}))
			: undefined,
		piece('coins', (errs) => readCoins(valuesIn(errs), events)),
		// Duels per day, for an app that sent any match_start: one read a day.
		sent('match_start') ? piece('duels', (errs) => umamiGameDays(dayValues, now, errs)) : null,
		sent(SCAN_EVENT) ? piece('scans', (errs) => umamiScanDays(scansPerDay, now, errs)) : null,
		// Starts, wins and losses per level, for an app that sent any level_start.
		sent('level_start') ? piece('levels', (errs) => levelFunnel(umami, now, errs)) : null,
		// Read day by day, each past day kept: Pétanque Game's 28 days of sign-ins never fitted in one call (15-12-2026).
		some(iapResult) ? slow('purchases', piece('iap_result outcomes', (errs) => readOutcomesByDay(u, id, end, 'iap_result', 'item', { noCancelUpTo: noCancel?.iap_result }, dayPart, errs))) : null,
		some(signResult) ? slow('signIn', piece('sign_in outcomes', (errs) => readOutcomesByDay(u, id, end, 'sign_in', 'provider', { noCancelUpTo: noCancel?.sign_in }, dayPart, errs))) : null,
	]);
	return {
		id: String(site.id),
		name: String(site.name ?? site.domain ?? site.id),
		domain: typeof site.domain === 'string' ? site.domain : '',
		periods: { d1, d7, d28, prev7 },
		events,
		hosts: hostname ? readHosts(hostname) : null,
		purchases: { items: iapItem, results: iapResult, outcomes: purchaseOutcomes },
		signIn: { providers: signProvider, results: signResult, outcomes: signInOutcomes },
		ads: adShow && adTap ? tapRates(adShow, adTap) : null,
		adStarts: startFormat || startSource ? { formats: startFormat ?? [], sources: startSource ?? [] } : null,
		coins,
		online: onlineMatches(onlineVersions, matchModes, errors),
		gameDays: gameDays ?? scanDays,
		levels,
		versions,
		paths,
		consent,
		errors,
		...(reading.length ? { reading } : {}),
	};
}

const rows = (r) => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : []);

/** The coin events an app sends (Pétanque Game, 2026-11): the balance at launch and at a match's end, in bands; the
 *  « not enough coins » moments; the coins a challenge or a shooting prize gave. */
export const COIN_EVENTS = { balance: ['app_open', 'balance'], matchEnd: ['match_end', 'coins'], shortItem: ['coins_short', 'item'], shortOffer: ['coins_short', 'offer'], challenges: ['challenge_claim', 'coins'], prizes: ['shots_prize', 'coins'] };

/** The total and the number of events of a property holding amounts. */
export function amounts(counts) {
	if (!counts) return null;
	let total = 0, n = 0;
	for (const c of counts) {
		const v = Number(c.key);
		if (!Number.isFinite(v)) continue;
		total += v * c.count;
		n += c.count;
	}
	return { total, n };
}

/** An app's coin figures over 28 days, read only for the events it sent; null when it sends none of them. */
export async function readCoins(values, events) {
	const sent = new Set((events ?? []).filter((e) => e.count > 0).map((e) => e.key));
	const keys = Object.keys(COIN_EVENTS).filter((k) => sent.has(COIN_EVENTS[k][0]));
	if (!keys.length) return null;
	const read = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await values(...COIN_EVENTS[k])])));
	if (!read.balance && !read.matchEnd && !read.shortItem && !read.challenges && !read.prizes) return null;
	return {
		balance: read.balance ?? null,
		matchEnd: read.matchEnd ?? null,
		short: read.shortItem ? { items: read.shortItem, offer: read.shortOffer ?? [] } : null,
		challenges: amounts(read.challenges),
		prizes: amounts(read.prizes),
	};
}


export const CAMPAIGN_DAYS_KEY = 'campaign-days';
const DAYS_SAVE_EVERY = 40;
/** The answers about a day that is over, kept for good in one row: read whole at each visit, the campaigns' days came to
 *  264 questions by 30-12-2026, eight more a day. Saved on the way, so a worker cut in the middle still moves on. An
 *  error or an empty list is not kept. A question asked twice in one reading goes out once. */
async function finishedDays(cache, now) {
	const row = cache ? await Promise.resolve().then(() => cache.get(CAMPAIGN_DAYS_KEY)).catch(() => null) : null;
	const days = { ...row?.body?.days }, asked = new Map();
	let fresh = 0, saving = Promise.resolve();
	const save = () => {
		if (!cache || !fresh) return saving;
		fresh = 0;
		saving = saving.then(() => cache.put(CAMPAIGN_DAYS_KEY, { days: { ...days } })).catch(() => undefined);
		return saving;
	};
	const once = (key, endAt, read) => {
		if (days[key]) return Promise.resolve(days[key]);
		if (!asked.has(key)) asked.set(key, read().then((list) => {
			// Ten minutes for an event still on its way.
			if (endAt < now.getTime() - 600_000 && list.length) {
				days[key] = list;
				if (++fresh >= DAYS_SAVE_EVERY) void save();
			}
			return list;
		}));
		return asked.get(key);
	};
	return { once, save };
}

/** The paid campaigns' days (campaigns.mjs), from the website's Umami, with the advertised app's new players read
 *  on the app's own website (found by its domain) for each OS name it saw since PLAYERS_BEFORE_DAYS before the start. */
export async function campaignStats(env, fetchFn, now, cache) {
	const kept = await finishedDays(cache, now);
	const keptValues = (website) => {
		const values = umamiValues(u, readCounts, website);
		return (event, property, startAt, endAt, filters = {}) =>
			kept.once([website, event, property, startAt, endAt, JSON.stringify(filters)].join('|'), endAt, () => values(event, property, startAt, endAt, filters));
	};
	const { u, sites } = await umamiSites(env, fetchFn);
	const appReader = async (c) => {
		const site = sites.find((s) => String(s.domain ?? '').toLowerCase() === c.appDomain);
		if (!site) throw new Error('no Umami website with that domain');
		const id = encodeURIComponent(site.id);
		const startAt = parisMidnight(c.start) - (PLAYERS_BEFORE_DAYS + 1) * DAY;
		const os = readCounts(await u.get(`/websites/${id}/metrics?${query({ startAt, endAt: now.getTime(), type: 'os' })}`));
		const platforms = {};
		for (const { key } of os) {
			const p = osPlatform(key);
			if (p) (platforms[p] ??= []).push(key);
		}
		return { values: keptValues(site.id), platforms };
	};
	// The site's page views per path: Umami 3 calls the metric « path », Umami 2 « url ».
	const site = encodeURIComponent(SITE_WEBSITE_ID);
	const shown = new Set(LANDINGS.flatMap((l) => l.paths));
	const readViews = async (startAt, endAt) =>
		(await u.get(`/websites/${site}/metrics?${query({ startAt, endAt, type: 'path', limit: 500 })}`).then(readCounts).catch(() => null))
		?? readCounts(await u.get(`/websites/${site}/metrics?${query({ startAt, endAt, type: 'url', limit: 500 })}`));
	const pageViews = (startAt, endAt) =>
		kept.once(['views', startAt, endAt, shown.size].join('|'), endAt, async () => (await readViews(startAt, endAt)).filter((x) => shown.has(x.key)));
	const values = keptValues(SITE_WEBSITE_ID);
	const [read, { errors, ...posts }] = await Promise.all([readCampaigns(values, now.getTime(), undefined, appReader, pageViews), readPosts(values, now.getTime())]);
	await kept.save();
	return { ...read, posts, errors: [...read.errors, ...errors] };
}

/** A logged-in Umami client and every website its user sees. strict: a list refused, unreadable or cut short throws,
 *  for figures kept for good: an app missing from it would be missing for good too. */
export async function umamiSites(env, fetchFn, { strict = false } = {}) {
	const umamiOnly = umami(env.UMAMI_URL, fetchFn);
	await umamiOnly.login(env.UMAMI_USER, env.UMAMI_PASSWORD);
	const u = withTotals(umamiOnly, env, fetchFn, (line) => console.log(line));
	// The user's own websites, then each of its teams' websites: this Umami does not mix team websites into
	// /websites, and the studio's sites belong to a team the dashboard user only views (2026-11-20).
	const or = (value) => (e) => {
		if (strict) throw e;
		return value;
	};
	const rows = (r) => {
		const list = Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : null;
		if (strict && (!list || num(r.count) > list.length)) throw new Error('Umami: a list of websites is not whole');
		return list ?? [];
	};
	const own = rows(await u.get(`/websites?${query({ includeTeams: 'true', pageSize: 200 })}`));
	const teams = rows(await u.get(`/me/teams?${query({ pageSize: 100 })}`).catch(() => u.get(`/teams?${query({ pageSize: 100 })}`)).catch(or([])));
	const teamSites = await Promise.all(teams.filter((t) => t && t.id != null)
		.map((t) => u.get(`/teams/${encodeURIComponent(t.id)}/websites?${query({ pageSize: 200 })}`).then(rows).catch(or([]))));
	const seen = new Set();
	const sites = [...own, ...teamSites.flat()]
		.filter((s) => s && (typeof s.id === 'string' || typeof s.id === 'number'))
		.filter((s) => !seen.has(s.id) && seen.add(s.id));
	// The website itself, when it sits outside the user's lists but the user may read it.
	if (!seen.has(SITE_WEBSITE_ID)) {
		const site = await u.get(`/websites/${encodeURIComponent(SITE_WEBSITE_ID)}`).catch(or(null));
		if (site && site.id != null) sites.push(site);
	}
	return { u, sites };
}

/** The Umami reads of projectStats for one website. */
export function projectApi(u, websiteId) {
	const id = encodeURIComponent(websiteId);
	const at = (startAt, endAt) => ({ startAt, endAt });
	return {
		series: async (event, filters, startAt, endAt) => u.get(`/websites/${id}/events/series?${query({ ...at(startAt, endAt), unit: 'day', timezone: TIMEZONE, event, ...filters })}`),
		sessions: async (startAt, endAt) => readStats(await u.get(`/websites/${id}/sessions/stats?${query(at(startAt, endAt))}`)),
		stats: async (startAt, endAt) => {
			const r = await u.get(`/websites/${id}/stats?${query(at(startAt, endAt))}`);
			return { ...readStats(r), totaltime: num(r?.totaltime) };
		},
		paths: async (startAt, endAt, limit) => readCounts(await u.get(`/websites/${id}/metrics?${query({ ...at(startAt, endAt), type: 'path', limit })}`)),
		values: async (event, property, startAt, endAt) =>
			readCounts(await u.get(`/websites/${id}/event-data/values?${query({ ...at(startAt, endAt), event, eventName: event, propertyName: property })}`)),
	};
}

/** One app's extra figures (projectStats.mjs), for a website the Umami user sees; null for any other id. cache keeps the
 *  visits of the days that are over. */
export async function projectFigures(env, fetchFn, now, siteId, cache) {
	const { u, sites } = await umamiSites(env, fetchFn);
	const site = sites.find((s) => String(s.id) === siteId);
	const key = `${PROJECT_DAYS_KEY}${siteId}`;
	return site ? projectStats(projectApi(u, site.id), site, now, cache && { get: async () => (await cache.get(key))?.body, put: (body) => cache.put(key, body) }) : null;
}

/** One app's `active` events per day and platform (retention.mjs), for a website the Umami user sees; null for any other
 *  id. store keeps the days that are over. */
export async function retentionFigures(env, fetchFn, now, siteId, store, opts) {
	const { u, sites } = await umamiSites(env, fetchFn);
	const site = sites.find((s) => String(s.id) === siteId);
	if (!site) return null;
	const id = encodeURIComponent(site.id);
	const metrics = (type, startAt, endAt) => u.get(`/websites/${id}/metrics?${query({ startAt, endAt, type })}`).then(readCounts);
	return retentionDays({
		series: projectApi(u, site.id).series,
		values: umamiValues(u, readCounts, site.id),
		async platforms(startAt, endAt) {
			const out = {};
			for (const { key } of await metrics('os', startAt, endAt)) {
				const p = osPlatform(key);
				if (p) out[p] = [...(out[p] ?? []), key];
			}
			return out;
		},
		hosts: async (startAt, endAt) =>
			((await metrics('hostname', startAt, endAt).catch(() => null)) ?? await metrics('host', startAt, endAt)).map((h) => h.key),
	}, site, now, store, opts);
}

/** Whether Umami answered what was asked: an unknown shape would be read as nothing, and kept as 0. */
function readable(path, r) {
	const count = (v) => typeof v === 'number' && Number.isFinite(v) || (!!v && typeof v === 'object' && count(v.value));
	if (/\/stats\?/.test(path)) return !!r && typeof r === 'object' && ['visitors', 'visits', ...(path.includes('/sessions/') ? [] : ['pageviews'])].every((k) => count(r[k]));
	const series = path.includes('/series?');
	const list = Array.isArray(r) ? r : !series && Array.isArray(r?.data) ? r.data : null;
	return !!list && list.every((x) => !!x && typeof x === 'object' && count(series ? Number(x.y) : x.y ?? x.total ?? x.count));
}

/** The month's questions about one website (months.mjs), each a single one to Umami but for the versions, one a store host. */
function monthApi(umamiClient, site) {
	const u = { get: async (path) => {
		const r = await umamiClient.get(path);
		if (!readable(path, r)) throw new Error(`Umami answered something else to ${path.split('?')[0].split('/').slice(3).join('/')}`);
		return r;
	} };
	const id = encodeURIComponent(site.id), api = projectApi(u, site.id);
	const metrics = (type, startAt, endAt) => u.get(`/websites/${id}/metrics?${query({ startAt, endAt, type })}`).then(readCounts);
	// An answer that stops before the month's end is not the month's.
	const whole = (r) => {
		if (r.until) throw new Error(`figures stop on ${r.until}`);
		return r;
	};
	const onHosts = async (hosts, read) => {
		const sums = new Map();
		for (const h of hosts) for (const [k, n] of await read({ host: h, hostname: h })) sums.set(k, (sums.get(k) ?? 0) + n);
		return sums;
	};
	return {
		series: api.series,
		events: (startAt, endAt) => metrics('event', startAt, endAt),
		sessions: async (startAt, endAt) => {
			const { visitors, visits } = whole(await api.sessions(startAt, endAt));
			return { visitors, visits };
		},
		views: async (startAt, endAt) => whole(await api.stats(startAt, endAt)).pageviews,
		hosts: async (startAt, endAt) => storeHostsOf(await metrics('hostname', startAt, endAt).catch(() => metrics('host', startAt, endAt)), site.domain),
		onHosts,
		versions: async (hosts, startAt, endAt) => {
			const values = umamiValues(u, readCounts, site.id);
			const sums = await onHosts(hosts, async (f) => (await values('app_open', 'app_version', startAt, endAt, f)).map((c) => [c.key, c.count]));
			return storeVersions([...sums].map(([key, count]) => ({ key, count })));
		},
	};
}

/** Pétanque Game's league levels over `days` (leagues.mjs); null for a website the Umami user does not see, or another app's. */
export async function leaguesOf(env, fetchFn, now, siteId, days, opts) {
	const { u, sites } = await umamiSites(env, fetchFn);
	const site = sites.find((s) => String(s.id) === siteId);
	if (!site || !hasLeagues(site)) return null;
	const id = encodeURIComponent(site.id);
	return leagueFigures({
		values: umamiValues(u, readCounts, site.id),
		events: (event, startAt, endAt, filters, page, pageSize) => u.get(`/websites/${id}/event-data?${query({ startAt, endAt, event, page, pageSize, ...filters })}`),
	}, site, now, days, opts);
}

// The periods of the « Versions en usage » card, in days.
export const VERSION_DAYS = [30, 14, 7, 3, 1];
export const VERSIONS_KEY = 'versions:';

/** readVersions over the last `days` for one website the Umami user sees: hosts and OS read over the same window;
 *  null for any other id. */
export async function versionFigures(env, fetchFn, now, siteId, days) {
	const { u, sites } = await umamiSites(env, fetchFn);
	const site = sites.find((s) => String(s.id) === siteId);
	if (!site) return null;
	const id = encodeURIComponent(site.id);
	const r = { startAt: now.getTime() - days * DAY, endAt: now.getTime() };
	const errors = [];
	const safe = async (what, fn) => {
		try {
			return await fn();
		} catch (e) {
			errors.push(`${what}: ${String(e?.message ?? e).slice(0, 240)}`);
			return null;
		}
	};
	const metrics = (type) => u.get(`/websites/${id}/metrics?${query({ ...r, type })}`).then(readCounts);
	const values = (event, property, filters = {}) => safe(`${event}.${property}${filters.os ? ` (${filters.os})` : ''}`, async () =>
		readCounts(await u.get(`/websites/${id}/event-data/values?${query({ ...r, event, eventName: event, propertyName: property, ...filters })}`)));
	const [hosts, os] = await Promise.all([
		safe('hosts', async () => (await metrics('hostname').catch(() => null)) ?? metrics('host')),
		safe('os', () => metrics('os')),
	]);
	const versions = await readVersions(values, os, hosts, site.domain, errors, days);
	return { generatedAt: now.toISOString(), days, versions, errors };
}

// Each app's figures are cached on their own, so a call cut short still keeps what it read.
export const APP_KEY = 'overview-app:';
// The Edge Runtime stops a call at 150 s of wall clock (546, 14-12-2026: the whole overview took 80 to 150 s): answer by
// then with the apps already read, and leave the others running for the next call.
export const OVERVIEW_BUDGET_MS = 100_000;
// Each part of an app (its base figures, versions, duels, outcomes…) is cached on its own too: Pétanque Game alone took
// more than 150 s (15-12-2026), so its read restarted from nothing at each call and never ended.
export const PART_KEY = 'overview-part:';
// A day that is over no longer changes: read once for the 28 days it shows (a day and its events asked again every
// morning were most of the overview's questions, 27-12-2026). One read with an error is not kept so long.
export const PAST_DAY_MINUTES = 30 * 24 * 60;
// A part outlives the app's 10 minutes: the home reloads every 10, and a part gone by then made Pétanque Game start over
// at each load (15-12-2026). Figures over 28 days hardly move in an hour.
export const PART_MINUTES = 60;
// Each app's parts last up to this many minutes more, so they do not all fall due at the same call (16-12-2026, 09:00:
// every app read again at once went past 150 s).
export const PART_SPREAD_MINUTES = 15;
/** The extra minutes of an app's parts, 0…PART_SPREAD_MINUTES - 1, the same at each call. */
export function partSpread(id) {
	let h = 0;
	for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
	return h % PART_SPREAD_MINUTES;
}

// A worker ends 150 s after it booted, taking every request it holds with it, even one that just came in (16-12-2026:
// the purchases died with an overview). Each answer is due a margin before that, and late work stops there too.
const BOOT = Date.now();
export const WALL_MS = 150_000;
export const WALL_MARGIN_MS = 20_000;
/** Milliseconds left before the worker's answers are due. */
export const wallLeft = (t = Date.now(), boot = BOOT) => boot + WALL_MS - WALL_MARGIN_MS - t;
// What a worker near its end keeps for sending the last copy.
const LAST_WORD_MS = 2_000;
/** Milliseconds a request may take on this worker: up to the margin, five seconds at least while they fit before its end. */
export function dueIn(t = Date.now(), boot = BOOT) {
	const due = Math.max(5_000, wallLeft(t, boot)), end = boot + WALL_MS - LAST_WORD_MS - t;
	// Past its end, it is no worker of the platform's: a local server, a test.
	return end > -LAST_WORD_MS ? Math.max(0, Math.min(due, end)) : due;
}
// Reading Umami's 28 days lasts one to two minutes (27-12-2026: 36 million rows, two processors): a copy younger than
// this goes out at once, « reading », and the reading goes on behind it, one at a time.
export const OLD_COPY_HOURS = 48;
const READING_KEY = 'reading-';
// After a reading that failed, the next one waits this long: the page asks every few seconds.
export const READING_RETRY_MINUTES = 2;
// A reading cut at the worker's end is started over whole by the next question, Umami still working on the first one:
// after this many in a row it waits. Not the overview's, which keeps each part it read.
export const LATE_TRIES = 2;
export const LATE_WAIT_MINUTES = 10;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/**
 * The whole overview: every website the Umami user sees, then each one's figures. opts: fromCache(key) → a fresh copy
 * or null (minutes: how old it may be, else the overview's own; fixed: kept even on refresh), save(key, body), defer(promise) to keep work running
 * after the answer, budgetMs, log(line) for each part's time. An app not read within the budget is left out of apps and
 * named in pending.
 */
export async function overview(env, fetchFn, now, opts = {}) {
	const { fromCache, save, defer, budgetMs = OVERVIEW_BUDGET_MS, log } = opts;
	const { u, sites } = await umamiSites(env, fetchFn);
	const cached = (key, minutes, fixed) => (fromCache ? Promise.resolve().then(() => fromCache(key, minutes, fixed)).catch(() => null) : Promise.resolve(null));
	const keep = (key, body) => (save ? Promise.resolve().then(() => save(key, body)).catch(() => undefined) : Promise.resolve());
	const partOf = (s) => async (name, run, minutes) => {
		const key = `${PART_KEY}${s.id}:${name}`;
		const hit = await cached(key, minutes ?? PART_MINUTES + partSpread(s.id), minutes !== undefined);
		if (hit && Array.isArray(hit.errors) && (minutes !== PAST_DAY_MINUTES || !hit.errors.length)) return hit;
		const t0 = Date.now();
		const r = await plainPart(name, run);
		// Times only, never a figure: which part is slow.
		if (log && !name.startsWith('day ')) log(`stats-admin part ${s.name ?? s.id} ${name}: ${Date.now() - t0} ms`);
		await keep(key, r);
		return r;
	};
	// An outcome part not read a little before the budget ends lets its app show without it.
	const until = Date.now() + budgetMs - Math.min(5_000, budgetMs / 5);
	const lateWork = [];
	const tasks = sites.map(async (s) => {
		const key = `${APP_KEY}${s.id}`;
		const hit = await cached(key);
		if (hit) return hit;
		const app = await appStats(u, s, now, partOf(s), { until, late: (work) => lateWork.push(work) });
		// Not the whole app: its parts are kept, not the app.
		if (!app.reading) await keep(key, app);
		return app;
	});
	const LATE = Symbol('late');
	let timer;
	const late = new Promise((resolve) => { timer = setTimeout(() => resolve(LATE), budgetMs); });
	const read = await Promise.all(tasks.map((t) => Promise.race([t, late])));
	clearTimeout(timer);
	const apps = read.filter((a) => a !== LATE);
	const pending = sites.filter((_, i) => read[i] === LATE).map((s) => ({ id: String(s.id), name: String(s.name ?? s.domain ?? s.id) }));
	if ((pending.length || lateWork.length) && defer) defer(Promise.race([Promise.allSettled(tasks).then(() => Promise.allSettled(lateWork)), sleep(wallLeft())]));
	apps.sort((a, b) => (b.periods.d28?.visitors ?? 0) - (a.periods.d28?.visitors ?? 0) || a.name.localeCompare(b.name));
	return pending.length ? { generatedAt: now.toISOString(), apps, pending } : { generatedAt: now.toISOString(), apps };
}

export const LIVE_KEY = 'live';
// A « live » count is stale fast: one minute, not the overview's ten.
export const LIVE_CACHE_MINUTES = 1;
// The apps that beat app-presence, by its app id; their count replaces Umami's, which only sees the last 5 minutes'
// events and so misses a phone left on a screen.
export const PRESENCE_APPS = { petanquegame: 'Pétanque Game' };
// Where each beating app says how it counts its players: « presence »: « lobby » there means Unity's sessions, and its
// phones no longer beat app-presence (Pétanque Game, 15-12-2026: the card said 1 with 58 in Umami), so Umami's count
// is shown instead.
export const PRESENCE_MODE_URLS = { petanquegame: 'https://www.ludiven-studio.fr/jeux/petanque/version.json' };

/** The beating apps whose version.json says they count in Unity's lobby; one that cannot be read keeps its beats. */
export async function lobbyApps(fetchFn) {
	const found = await Promise.all(Object.entries(PRESENCE_MODE_URLS).map(async ([id, url]) => {
		const answer = await fetchFn(url).catch(() => null);
		if (!answer?.ok) return null;
		const body = await answer.json().catch(() => null);
		return body?.presence === 'lobby' ? id : null;
	}));
	return new Set(found.filter(Boolean));
}
const plainName = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Umami's active visitors: { visitors } (v2.10 on, v3) or { x } (older v2). */
export function readActive(raw) {
	return num(raw?.visitors ?? raw?.x ?? raw?.value ?? raw);
}

/** Who is there right now, per app: app-presence's phones (heard in the last 6 minutes) for the apps that beat it,
 *  Umami's active visitors (the last 5 minutes) for every other website. `presence.counts()` gives { app, online }. */
export async function liveCounts(env, fetchFn, presence, now) {
	const errors = [];
	const beats = presence
		? await presence.counts().catch((e) => {
			errors.push(`presence: ${String(e?.message ?? e).slice(0, 160)}`);
			return null;
		})
		: null;
	// A read that worked counts a beating app that nobody plays as 0, not as missing (that fell back to Umami's count).
	const heard = new Map(beats ? Object.keys(PRESENCE_APPS).map((id) => [id, 0]) : []);
	for (const b of beats ?? []) heard.set(b.app, num(b.online));
	for (const id of await lobbyApps(fetchFn)) heard.delete(id);
	// Umami down or not set up still gives the beating apps' counts, read above.
	const umamiSet = !!(env.UMAMI_URL && env.UMAMI_USER && env.UMAMI_PASSWORD);
	const { u, sites } = await (umamiSet ? umamiSites(env, fetchFn) : Promise.reject(new Error('not configured'))).catch((e) => {
		errors.push(`umami: ${String(e?.message ?? e).slice(0, 160)}`);
		return { u: null, sites: [] };
	});
	// Each beating app goes to one Umami website only, so its count is never added twice: the one whose domain
	// ends with the app's id (the store app's bundle id) first, then the first that names it.
	const letters = (v) => plainName(v).replace(/[^a-z]/g, '');
	const owner = new Map();
	for (const id of Object.keys(PRESENCE_APPS)) {
		const site = sites.find((s) => letters(s.domain) === `comludivenstudio${id}`) ?? sites.find((s) => letters(`${s.name} ${s.domain}`).includes(id));
		if (site) owner.set(id, site.id);
	}
	const apps = await Promise.all(sites.map(async (s) => {
		const name = String(s.name ?? s.domain ?? s.id);
		const umamiLive = await u.get(`/websites/${encodeURIComponent(s.id)}/active`).then(readActive).catch((e) => {
			errors.push(`${name}: ${String(e?.message ?? e).slice(0, 160)}`);
			return null;
		});
		const beat = [...owner].find(([, site]) => site === s.id)?.[0];
		if (beat && heard.has(beat)) return { name, live: heard.get(beat), source: 'presence', minutes: 6, umami: umamiLive };
		return { name, live: umamiLive, source: 'umami', minutes: 5 };
	}));
	// An app that beats but has no Umami website still shows.
	for (const [id, name] of Object.entries(PRESENCE_APPS)) {
		if (heard.has(id) && !owner.has(id)) apps.push({ name, live: heard.get(id), source: 'presence', minutes: 6, umami: null });
	}
	apps.sort((a, b) => (b.live ?? -1) - (a.live ?? -1) || a.name.localeCompare(b.name));
	return { generatedAt: now.toISOString(), apps, errors };
}

export { adminJwtLook, authStatus, isAdminUser } from './adminAuth.mjs';

// The board's text fields, as board.py writes them; anything else in a row is left out.
export const BOARD_FIELDS = ['name', 'play_prod', 'play_test', 'ios', 'beta', 'main'];

/** studio_board rows ({ app, data, updated_at }) as the page's list, in the board's order. */
export function readBoard(rows, now) {
	const text = (v) => (typeof v === 'string' ? v.slice(0, 600) : '');
	const apps = (Array.isArray(rows) ? rows : [])
		.filter((r) => r && typeof r.app === 'string' && r.data && typeof r.data === 'object' && !Array.isArray(r.data))
		.map((r) => {
			const d = r.data;
			const app = { app: r.app, order: Number.isFinite(d.order) ? d.order : 999, updatedAt: typeof r.updated_at === 'string' ? r.updated_at : null };
			for (const f of BOARD_FIELDS) app[f] = text(d[f]);
			if (!app.name) app.name = r.app;
			app.waits = (Array.isArray(d.waits) ? d.waits : typeof d.waits === 'string' ? d.waits.split(' | ') : [])
				.map(text).map((w) => w.trim()).filter(Boolean).slice(0, 20);
			return app;
		});
	apps.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
	return { generatedAt: now.toISOString(), apps };
}

// Ad revenue from the LevelPlay Reporting API (every mediated network, Unity Ads included), per app and day.
export const LEVELPLAY = 'https://platform.ironsrc.com';
export const REVENUE_KEY = 'revenue';
// Under the admin home's 5 minutes: with the same time on both, a copy written a few seconds after the question was
// still kept at the next one, and the figure moved every other time only.
export const REVENUE_CACHE_MINUTES = 4;
export const REVENUE_DAYS = 30;
const MAX_PAGES = 20;

const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
const money = (v) => {
	const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
	return Number.isFinite(n) ? n : 0;
};
const round2 = (n) => Math.round(n * 100) / 100;
const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, 120) : '');
/** The first of the values that is not blank: an empty field never hides the next one. */
const firstStr = (...vs) => vs.map(str).find(Boolean) ?? '';

/** The report's dates: from the earlier of the month's first day and 29 days ago, to today (UTC, as LevelPlay). */
export function revenueRange(now) {
	const today = isoDay(now);
	const monthStart = `${today.slice(0, 8)}01`;
	const from30 = isoDay(now.getTime() - (REVENUE_DAYS - 1) * DAY);
	return { today, monthStart, from30, startDate: from30 < monthStart ? from30 : monthStart };
}

/** One report row as { date, key, name, platform, revenue, impressions }; null when it has no date.
 *  The docs show no example of the app breakdown's fields, so the likely names are all read. */
export function readRevenueRow(row) {
	if (!row || typeof row !== 'object') return null;
	const date = str(row.date ?? row.day).slice(0, 10);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
	const key = str(row.appKey ?? row.app_key ?? row.applicationKey ?? row.appId);
	const name = str(row.appName ?? row.app_name ?? row.applicationName ?? row.app ?? row.title) || key || '?';
	const platform = str(row.platform ?? row.os).toLowerCase();
	const network = firstStr(row.networkName, row.adNetwork, row.network, row.adSource, row.adSourceName, row.providerName, row.instanceName);
	const format = adFormat(row.adFormat ?? row.adUnits ?? row.adUnit ?? row.format);
	return { date, key, name, platform, network, format, revenue: money(row.revenue), impressions: money(row.impressions) };
}

/** LevelPlay's ad format (« Rewarded Video », « Interstitial », « Banner »…) as rewarded, interstitial, banner or its own name. */
export function adFormat(v) {
	const s = str(v);
	if (/reward/i.test(s)) return 'rewarded';
	if (/interstitial/i.test(s)) return 'interstitial';
	if (/banner/i.test(s)) return 'banner';
	return s;
}

// LevelPlay's networkName values (docs: naming and configurations), as the page shows them.
export const NETWORK_NAMES = { unityAds: 'Unity Ads', ironSource: 'ironSource Ads', ironSourceExchange: 'ironSource Ads' };

// « (Android) » and « (iOS) » name the same app; a store subtitle (« Dragon Gems Swipe: Bijou ») too, but only when
// another of the report's apps carries exactly the part before it, so two apps sharing a prefix never merge.
const platformLess = (name) => name.replace(/\s*\((android|ios)\)\s*$/i, '');
const plainKey = (name) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const appNamer = (names) => {
	const bare = new Set(names.map((n) => plainKey(platformLess(n))));
	return (name) => {
		const base = platformLess(name);
		const prefix = base.replace(/\s*:\s.*$/, '');
		return prefix !== base && bare.has(plainKey(prefix)) ? prefix : base;
	};
};

function addNetwork(map, network, month, last30) {
	const key = network || '?';
	const n = map.get(key) ?? { network: key, name: NETWORK_NAMES[key] ?? key, month: 0, last30: 0 };
	n.month += month;
	n.last30 += last30;
	map.set(key, n);
}
/** A day's revenue per network key ('?' when the row named none). */
function addNetDay(map, date, network, revenue) {
	const day = map.get(date) ?? new Map();
	const key = network || '?';
	day.set(key, (day.get(key) ?? 0) + revenue);
	map.set(date, day);
}
/** `{ networks }` for a day that has rows, nothing for an empty day. */
const netsOf = (day) => (day?.size ? { networks: Object.fromEntries([...day].map(([k, v]) => [k, round2(v)])) } : {});

const networkList = (map) => [...map.values()]
	.map((n) => ({ ...n, month: round2(n.month), last30: round2(n.last30) }))
	.sort((a, b) => b.last30 - a.last30 || b.month - a.month || a.name.localeCompare(b.name));

/** The page's figures from the report rows: totals, and per app (its platforms merged under its name)
 *  this month, the last 30 days and each of those days, each split by ad network. */
const FORMAT_ORDER = ['rewarded', 'interstitial', 'banner'];
export function revenueSummary(rows, now) {
	const r = revenueRange(now);
	const days = [];
	for (let t = new Date(`${r.from30}T00:00:00Z`).getTime(); isoDay(t) <= r.today; t += DAY) days.push(isoDay(t));
	const apps = new Map();
	const total = { month: 0, last30: 0, byDay: new Map(days.map((d) => [d, 0])), networks: new Map(), netDay: new Map() };
	const read = rows.map(readRevenueRow).filter(Boolean);
	const appName = appNamer(read.map((x) => x.name));
	for (const row of read) {
		const inMonth = row.date >= r.monthStart && row.date <= r.today;
		const in30 = row.date >= r.from30 && row.date <= r.today;
		// A row read only for the kept history (before both periods) makes no card of its own.
		if (!inMonth && !in30) continue;
		const id = plainKey(appName(row.name));
		let app = apps.get(id);
		if (!app) {
			app = { name: appName(row.name), keys: new Set(), platforms: new Map(), month: 0, last30: 0, impressions30: 0, byDay: new Map(days.map((d) => [d, 0])), networks: new Map(), netDay: new Map(), formats: new Map() };
			apps.set(id, app);
		}
		if (row.key) app.keys.add(row.key);
		addNetwork(app.networks, row.network, inMonth ? row.revenue : 0, in30 ? row.revenue : 0);
		addNetwork(total.networks, row.network, inMonth ? row.revenue : 0, in30 ? row.revenue : 0);
		if (inMonth) {
			app.month += row.revenue;
			total.month += row.revenue;
			// Up to yesterday, like the month the page shows: LevelPlay's today is partial.
			if (row.platform && row.date < r.today) app.platforms.set(row.platform, (app.platforms.get(row.platform) ?? 0) + row.revenue);
		}
		if (in30) {
			app.byDay.set(row.date, app.byDay.get(row.date) + row.revenue);
			total.byDay.set(row.date, total.byDay.get(row.date) + row.revenue);
			addNetDay(app.netDay, row.date, row.network, row.revenue);
			addNetDay(total.netDay, row.date, row.network, row.revenue);
			app.last30 += row.revenue;
			app.impressions30 += row.impressions;
			if (row.format) {
				const k = `${row.format}|${row.network || '?'}`;
				const f = app.formats.get(k) ?? { format: row.format, network: row.network || '?', name: NETWORK_NAMES[row.network] ?? (row.network || '?'), impressions: 0, revenue: 0 };
				f.impressions += row.impressions;
				f.revenue += row.revenue;
				app.formats.set(k, f);
			}
			total.last30 += row.revenue;
		}
	}
	const series = (m, net) => days.map((date) => ({ date, revenue: round2(m.get(date)), ...netsOf(net.get(date)) }));
	return {
		generatedAt: now.toISOString(),
		currency: 'USD',
		// The first row's field names: they show which one LevelPlay uses for the network when none matches.
		fields: Object.keys(rows.find((x) => x && typeof x === 'object') ?? {}).sort().slice(0, 40),
		monthStart: r.monthStart,
		from: r.from30,
		to: r.today,
		total: { month: round2(total.month), last30: round2(total.last30), days: series(total.byDay, total.netDay), networks: networkList(total.networks) },
		apps: [...apps.values()]
			.map((a) => ({
				name: a.name,
				keys: [...a.keys].sort(),
				platforms: [...a.platforms].map(([platform, month]) => ({ platform, month: round2(month) })).sort((x, y) => y.month - x.month),
				month: round2(a.month),
				last30: round2(a.last30),
				impressions30: Math.round(a.impressions30),
				days: series(a.byDay, a.netDay),
				networks: networkList(a.networks),
				// Only when LevelPlay gave the format: the page then shows impressions per format and network.
				...(a.formats.size ? { formats: [...a.formats.values()].map((f) => ({ ...f, impressions: Math.round(f.impressions), revenue: round2(f.revenue) })).sort((x, y) => FORMAT_ORDER.indexOf(x.format) - FORMAT_ORDER.indexOf(y.format) || y.impressions - x.impressions) } : {}),
			}))
			.sort((a, b) => b.last30 - a.last30 || b.month - a.month || a.name.localeCompare(b.name)),
	};
}

/** The report rows for those dates: a bearer token from the secret key and refresh token, then every page. */
export async function levelPlayRows(env, fetchFn, now, { since } = {}) {
	const auth = await fetchFn(`${LEVELPLAY}/partners/publisher/auth`, {
		method: 'GET',
		headers: { secretkey: env.LEVELPLAY_SECRET_KEY, refreshToken: env.LEVELPLAY_REFRESH_TOKEN },
	});
	if (!auth.ok) throw new Error(`LevelPlay auth: ${auth.status}`);
	// The docs show the token as the bare body, which their own example strips of quotes.
	const raw = (await auth.text()).trim();
	let token = raw.replace(/^"|"$/g, '');
	if (raw.startsWith('{')) {
		try { token = JSON.parse(raw).token ?? JSON.parse(raw).access_token ?? ''; } catch { token = ''; }
	}
	if (!token) throw new Error('LevelPlay auth: no token');
	const range = revenueRange(now);
	const today = range.today;
	const startDate = since && since < range.startDate ? since : range.startDate;
	// The ad format's breakdown name is not in the docs' examples: try both names seen, then go without the format.
	for (const extra of [',adFormat', ',adUnits', '']) {
		try {
			return await reportRows(fetchFn, token, startDate, today, `date,app,platform,adNetwork${extra}`);
		} catch (e) {
			// Only a refused breakdown (400, 422) tries the next one: a refused token or a rate limit is an error.
			if (!extra || !/report: (400|422)\b/.test(String(e?.message))) throw e;
		}
	}
	return [];
}

const PAGE_ROWS = 5000;

const ADS_MONTH = 'ads-';
const ADS_SPAN = 'ads-span';

/** The revenue summary plus `older`: each app's kept days before the report's first day, since HISTORY_FROM.
 *  Each complete past day read is kept, one row a month; a gap (none yet, or no read for a month) is read once. */
export async function revenueWithHistory(env, fetchFn, now, cache, read = levelPlayRows) {
	const { startDate, today, from30 } = revenueRange(now);
	const tryGet = (key) => Promise.resolve().then(() => cache.get(key)).then((r) => r?.body ?? null);
	const get = (key) => tryGet(key).catch(() => null);
	const put = (key, body) => Promise.resolve().then(() => cache.put(key, body)).then(() => true, () => false);
	const span = await get(ADS_SPAN);
	const gapFrom = !span || span.from > HISTORY_FROM ? HISTORY_FROM : span.to < startDate ? span.to : null;
	const since = gapFrom && gapFrom < startDate ? gapFrom : undefined;
	const rows = await read(env, fetchFn, now, { since });
	const data = revenueSummary(rows, now);
	const parsed = rows.map(readRevenueRow).filter(Boolean);
	const appName = appNamer(parsed.map((x) => x.name));
	const perDay = new Map();
	for (const row of parsed) {
		const day = perDay.get(row.date) ?? new Map();
		const name = appName(row.name);
		const a = day.get(name) ?? { revenue: 0, nets: new Map() };
		a.revenue += row.revenue;
		const key = row.network || '?';
		a.nets.set(key, (a.nets.get(key) ?? 0) + row.revenue);
		day.set(name, a);
		perDay.set(row.date, day);
	}
	const months = new Map();
	// A month the cache could not read is not a month with no kept day: it is never written back (its kept days would
	// be lost), the span does not move, and the answer gives no historyFrom (its days are not all there).
	const failed = new Set();
	const month = async (m) => {
		if (!months.has(m)) {
			try {
				months.set(m, (await tryGet(`${ADS_MONTH}${m}`)) ?? { days: {} });
			} catch {
				failed.add(m);
				months.set(m, { days: {} });
			}
		}
		return months.get(m);
	};
	const from = since ?? startDate;
	for (let t = Date.parse(`${from}T00:00:00Z`); isoDay(t) < today; t += DAY) {
		const d = isoDay(t);
		if (d < HISTORY_FROM) continue;
		const store = await month(d.slice(0, 7));
		const list = [...(perDay.get(d) ?? [])].map(([name, a]) => ({ name, revenue: round2(a.revenue), ...netsOf(a.nets) }));
		// A report with no row at all is a gap in LevelPlay's answer, not the figures: the days keep what they had. A day
		// alone without rows in a report that has others is the day's own answer (a payment taken back), so it is kept.
		if (!parsed.length && store.days[d]?.length) continue;
		store.days[d] = list;
	}
	// Nor does the span move past a month that could not be written: the next read takes it again.
	const written = await Promise.all([...months].filter(([m]) => !failed.has(m)).map(([m, body]) => put(`${ADS_MONTH}${m}`, body)));
	const kept = { from: span && span.from <= from ? span.from : from < HISTORY_FROM ? HISTORY_FROM : from, to: isoDay(Date.parse(`${today}T00:00:00Z`) - DAY) };
	if (!failed.size && written.every(Boolean)) await put(ADS_SPAN, kept);
	const older = [];
	// Up to the first of the 30 days, not the report's first day: on the 31st, the 1st was in neither list.
	for (const m of monthsBetween(kept.from, from30)) {
		for (const [d, list] of Object.entries((await month(m)).days))
			if (d < from30) for (const a of list) if (a.revenue) older.push({ date: d, ...a });
	}
	older.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
	return { ...data, older, ...(failed.size ? {} : { historyFrom: kept.from }) };
}

async function reportRows(fetchFn, token, startDate, today, breakdowns) {
	const rows = [];
	let total = null;
	for (let page = 1; page <= MAX_PAGES; page++) {
		const q = query({ startDate, endDate: today, breakdowns, metrics: 'revenue,impressions', page, resultsPerPage: PAGE_ROWS });
		const res = await fetchFn(`${LEVELPLAY}/levelPlay/reporting/v1?${q}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
		if (!res.ok) {
			const why = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
			throw new Error(`LevelPlay report: ${res.status}${why ? ` ${why}` : ''}`);
		}
		const body = await res.json();
		// Any other shape is an error, never an empty report cached for an hour as zero revenue.
		const data = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : null;
		if (!data) throw new Error('LevelPlay report: unexpected answer');
		rows.push(...data);
		// The total any page announced holds for the next ones; null or junk is no total.
		const told = body?.totalResults;
		if (told != null) {
			const n = Number(told);
			if (!Number.isInteger(n) || n < 0 || (total != null && n !== total)) throw new Error(`LevelPlay report: total ${told}`);
			total = n;
		}
		if (total != null && rows.length >= total) return rows;
		if (!data.length) {
			if (total != null) throw new Error(`LevelPlay report: ${rows.length} of ${total} rows`);
			return rows;
		}
		// Without a total, a page that is not full is the last one.
		if (total == null && data.length < PAGE_ROWS) return rows;
	}
	// The last page allowed was full: the report goes on, and a part of it must not pass for the whole.
	throw new Error(`LevelPlay report: more than ${MAX_PAGES} pages`);
}

// Recent purchases: the apps' iap_result events (ShopEvents in LudivenTools), read one by one with their
// properties through Umami's event-data list (Umami 3, newest first). The buyer is the Umami session (one device,
// salted anew each month), read from the events list and turned into « 1, 2, 3… » here: no id leaves the function.
export const PURCHASES_KEY = 'purchases';
// Thirty days read whole each time: under the home's half hour, so each reload finds them due.
export const PURCHASES_CACHE_MINUTES = 25;
// Purchases older than the 30 days read each time: every past UTC day is kept once, a row a month, from this day on.
export const HISTORY_FROM = '2026-11-01';
const BUYS_MONTH = 'buys-';
const BUYS_SPAN = 'buys-span';
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
/** Each month from `from`'s to `to`'s (YYYY-MM), once. */
const monthsBetween = (from, to) => {
	const out = [];
	for (let [y, m] = from.slice(0, 7).split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= to.slice(0, 7); m === 12 ? (y++, m = 1) : m++)
		out.push(`${y}-${String(m).padStart(2, '0')}`);
	return out;
};

/** The last 30 days' purchases, plus `older`: the kept days since HISTORY_FROM. Each complete past day read is kept;
 *  a gap in the kept days (none yet, or no read for a month) is read once from where it starts. A read with errors keeps
 *  nothing. */
export async function purchasesWithHistory(env, fetchFn, now, cache, read = recentPurchases) {
	const end = now.getTime();
	const startAt = end - PURCHASES_DAYS * DAY;
	const today = dayOf(end), first = dayOf(startAt);
	const tryGet = async (key) => (await cache.get(key))?.body ?? null;
	const put = (key, body) => Promise.resolve().then(() => cache.put(key, body)).then(() => true, () => false);
	const span = await tryGet(BUYS_SPAN).catch(() => null);
	const gapFrom = !span || span.from > HISTORY_FROM ? HISTORY_FROM : span.to < first ? span.to : null;
	const since = gapFrom && gapFrom < first ? Date.parse(`${gapFrom}T00:00:00Z`) : undefined;
	const data = await read(env, fetchFn, now, { since });
	const all = data.purchases ?? [];
	const recent = all.filter((p) => Date.parse(p.at) >= startAt);
	const months = new Map();
	// As the revenue's: a month that could not be read is never written back, and a month not read or not written leaves the span.
	const failed = new Set();
	const month = async (m) => {
		if (!months.has(m)) {
			try {
				months.set(m, (await tryGet(`${BUYS_MONTH}${m}`)) ?? { days: {} });
			} catch {
				failed.add(m);
				months.set(m, { days: {} });
			}
		}
		return months.get(m);
	};
	let kept = span;
	if (!data.errors?.length) {
		// Every complete day this read covered, those without a purchase too.
		const from = since !== undefined ? gapFrom : dayOf(startAt + DAY);
		const byDay = new Map();
		for (const { buyer: _buyer, ...p } of all) byDay.set(p.at.slice(0, 10), [...(byDay.get(p.at.slice(0, 10)) ?? []), p]);
		for (let t = Date.parse(`${from}T00:00:00Z`); dayOf(t) < today; t += DAY) {
			const d = dayOf(t);
			if (d < HISTORY_FROM) continue;
			(await month(d.slice(0, 7))).days[d] = byDay.get(d) ?? [];
		}
		const written = await Promise.all([...months].filter(([m]) => !failed.has(m)).map(([m, body]) => put(`${BUYS_MONTH}${m}`, body)));
		const yesterday = dayOf(Date.parse(`${today}T00:00:00Z`) - DAY);
		kept = { from: span && span.from <= from ? span.from : from < HISTORY_FROM ? HISTORY_FROM : from, to: yesterday };
		if (!failed.size && written.every(Boolean)) await put(BUYS_SPAN, kept);
	}
	// The kept days before the 30 days (and the first day's hours before them), newest first.
	let older = [];
	if (kept) {
		for (const m of monthsBetween(kept.from, first)) {
			for (const [d, list] of Object.entries((await month(m)).days)) {
				if (d > first) continue;
				for (const p of list) if (Date.parse(p.at) < startAt) older.push({ ...p, buyer: null });
			}
		}
	}
	older.sort((a, b) => b.at.localeCompare(a.at));
	older = onePerTransaction(older);
	const olderTx = new Set(older.filter((p) => p.tx).map((p) => `${p.app}|${p.tx}`));
	const recentOnce = onePerTransaction(recent, olderTx);
	return { ...data, from: new Date(startAt).toISOString(), purchases: recentOnce, counted: recentOnce.filter((p) => COUNTED.has(p.kind)).length, older, ...(kept && !failed.size ? { historyFrom: kept.from } : {}) };
}
export const PURCHASES_DAYS = 30;
const PURCHASE_PAGE = 100;
// 3,000 answers of the shop, the cancelled ones too. Past it the oldest are missing, and no day is kept any more.
const PURCHASE_PAGES = 30;
const TESTER = new Set(['yes', 'true', '1']);
// What a purchase that went through really was. Only real and unchecked count; the others show on request.
export const COUNTED = new Set(['real', 'unchecked']);

/** The purchase's kind from its event data (the template's ShopEvents and Pétanque Game's own):
 *  - beta: a beta build (« beta » in the app version, Raphaël's rule of 2026-11-23, or a .beta hostname);
 *  - dev: a simulated purchase (test=dev, store=dev, build=dev or a .dev hostname);
 *  - tester: a Play licence tester's card (test=yes); promo: a promo code;
 *  - real: test=no, or none on Google Play; unchecked: test=unknown, or none elsewhere (the App Store). */
export function purchaseKind(props, hostname = '') {
	const test = props.get('test') ?? '';
	if (/beta/i.test(props.get('app_version') ?? '') || BETA_HOST.test(hostname)) return 'beta';
	if (test === 'dev' || props.get('store') === 'dev' || props.get('build') === 'dev' || DEV_HOST.test(hostname)) return 'dev';
	if (TESTER.has(test)) return 'tester';
	if (test === 'promo') return 'promo';
	if (test === 'no' || (!test && props.get('store') === 'play')) return 'real';
	return 'unchecked';
}

/** One event-data entry as a purchase that went through (any kind), or null: another event or another result.
 *  Its props stay inside the function, for the hostname check. */
export function readPurchase(entry, app) {
	if (!entry || typeof entry !== 'object') return null;
	const name = entry.eventName ?? entry.event;
	if (name !== undefined && name !== 'iap_result') return null;
	const props = new Map();
	let at = '';
	for (const p of Array.isArray(entry.eventProperties) ? entry.eventProperties : []) {
		if (!p || typeof p.dataKey !== 'string') continue;
		const v = p.stringValue ?? p.numberValue ?? p.value;
		if (v != null) props.set(p.dataKey, str(v).toLowerCase());
		if (!at && p.createdAt) at = String(p.createdAt);
	}
	const time = Date.parse(at || entry.createdAt);
	if (props.get('result') !== 'ok' || !Number.isFinite(time)) return null;
	return {
		at: new Date(time).toISOString(),
		app,
		item: (props.get('item') || '?').slice(0, 40),
		store: (props.get('store') ?? '').slice(0, 20),
		later: props.get('asked') === 'no',
		kind: purchaseKind(props),
		// The store's transaction, hashed by the app (12 hex): a restore or a repeat carries the same one.
		...(/^[0-9a-f]{12}$/.test(props.get('tx') ?? '') ? { tx: props.get('tx') } : {}),
		props,
	};
}

/** One purchase per (app, transaction), the earliest; a purchase without one is kept as it is. `seen` holds the
 *  transactions already counted elsewhere (older kept days). */
export function onePerTransaction(list, seen = new Set()) {
	const first = new Map();
	for (const p of list) {
		if (!p.tx) continue;
		const k = `${p.app}|${p.tx}`;
		if (!seen.has(k) && (!first.has(k) || p.at < first.get(k).at)) first.set(k, p);
	}
	return list.filter((p) => !p.tx || first.get(`${p.app}|${p.tx}`) === p);
}

/** Every app's purchases of the last 30 days, newest first; an app that could not be read is named in errors. */
export async function recentPurchases(env, fetchFn, now, { since } = {}) {
	const { u, sites } = await umamiSites(env, fetchFn);
	const end = now.getTime();
	const startAt = since ?? end - PURCHASES_DAYS * DAY;
	const errors = [];
	const perSite = await Promise.all(sites.map(async (site) => {
		const name = String(site.name ?? site.domain ?? site.id);
		const found = [];
		const id = encodeURIComponent(site.id);
		try {
			for (let page = 1; page <= PURCHASE_PAGES; page++) {
				const q = query({ startAt, endAt: end, event: 'iap_result', page, pageSize: PURCHASE_PAGE });
				const body = await u.get(`/websites/${id}/event-data?${q}`);
				const data = rows(body);
				for (const e of data) {
					const p = readPurchase(e, name);
					if (p) found.push({ p, event: typeof e.eventId === 'string' ? e.eventId : '' });
				}
				const count = Number(body?.count);
				if (data.length < PURCHASE_PAGE || !Number.isFinite(count) || page * PURCHASE_PAGE >= count) break;
				if (page === PURCHASE_PAGES) errors.push(`${name} : plus de ${PURCHASE_PAGE * PURCHASE_PAGES} issues d'achat, seules les plus récentes sont lues`);
			}
		} catch (e) {
			errors.push(`${name} : ${String(e?.message ?? e).slice(0, 200)}`);
		}
		const sessions = new Map();
		const hosts = new Map();
		const wanted = new Set(found.map((f) => f.event).filter(Boolean));
		try {
			for (let page = 1; page <= PURCHASE_PAGES && wanted.size > 0; page++) {
				const q = query({ startAt, endAt: end, event: 'iap_result', page, pageSize: PURCHASE_PAGE });
				const body = await u.get(`/websites/${id}/events?${q}`);
				const data = rows(body);
				for (const e of data) {
					if (!e || !wanted.has(e.id)) continue;
					if (typeof e.hostname === 'string') hosts.set(e.id, e.hostname);
					if (typeof e.sessionId === 'string' || typeof e.sessionId === 'number') sessions.set(e.id, `${site.id}|${e.sessionId}`);
					wanted.delete(e.id);
				}
				if (data.length < PURCHASE_PAGE) break;
			}
		} catch (e) {
			errors.push(`${name} : acheteurs non lus (${String(e?.message ?? e).slice(0, 160)})`);
		}
		return found.map(({ p: { props, ...p }, event }) => ({
			...p,
			kind: hosts.has(event) ? purchaseKind(props, hosts.get(event)) : p.kind,
			session: sessions.get(event) ?? null,
		}));
	}));
	const sorted = onePerTransaction(perSite.flat()).sort((a, b) => b.at.localeCompare(a.at) || a.app.localeCompare(b.app));
	// Numbered in order of the newest purchase, within this answer only: the session never reaches the page.
	// The counted purchases' buyers first, so the default view reads 1, 2, 3 without gaps.
	const buyers = new Map();
	for (const counted of [true, false])
		for (const { session, kind } of sorted)
			if (session && COUNTED.has(kind) === counted && !buyers.has(session)) buyers.set(session, buyers.size + 1);
	const counted = sorted.filter((p) => COUNTED.has(p.kind));
	const purchases = sorted.map(({ session, ...p }) => ({ ...p, buyer: session ? buyers.get(session) : null }));
	return {
		generatedAt: now.toISOString(),
		from: new Date(startAt).toISOString(),
		purchases,
		counted: counted.length,
		buyers: new Set(counted.map((p) => p.session).filter(Boolean)).size,
		errors,
	};
}

export const DB_KEY = 'db';
export const DB_CACHE_MINUTES = 5;

// A filter's value: a date `ago` days before now (0: now), or a plain value.
const ago = (days) => ({ ago: days });
/** The database figures of each project's page, counted by the function's reader. `warn`: a figure that, above
 *  zero, waits for someone. `sum`: add up that column instead of counting rows. */
export const DB_FIGURES = [
	{ app: 'dragon-gems', key: 'saves', label: 'Sauvegardes en ligne', sub: 'comptes', table: 'app_saves', where: [['eq', 'app', 'dragonsgems']] },
	{ app: 'dragon-gems', key: 'saves7', label: 'Sauvegardes mises à jour', sub: '7 derniers jours', table: 'app_saves', where: [['eq', 'app', 'dragonsgems'], ['gte', 'updated_at', ago(7)]] },
	{ app: 'nino-rush', key: 'saves', label: 'Sauvegardes en ligne', sub: 'comptes', table: 'app_saves', where: [['eq', 'app', 'ninorush']] },
	{ app: 'nino-rush', key: 'saves7', label: 'Sauvegardes mises à jour', sub: '7 derniers jours', table: 'app_saves', where: [['eq', 'app', 'ninorush'], ['gte', 'updated_at', ago(7)]] },
	{ app: 'petanque-meet', key: 'events', label: 'Parties à venir', sub: 'ouvertes', table: 'meetup_events', where: [['eq', 'status', 'open'], ['gte', 'ends_at', ago(0)]] },
	{ app: 'petanque-meet', key: 'events28', label: 'Parties créées', sub: '28 derniers jours', table: 'meetup_events', where: [['gte', 'created_at', ago(28)]] },
	{ app: 'petanque-meet', key: 'signups7', label: 'Inscriptions aux parties', sub: '7 derniers jours', table: 'meetup_signups', where: [['gte', 'created_at', ago(7)]] },
	{ app: 'petanque-meet', key: 'tournaments', label: 'Concours à venir', sub: 'visibles', table: 'meetup_tournaments', where: [['eq', 'status', 'open'], ['eq', 'hidden', false], ['gte', 'starts_at', ago(0)]] },
	{ app: 'petanque-meet', key: 'tournaments28', label: 'Concours publiés', sub: '28 derniers jours', table: 'meetup_tournaments', where: [['gte', 'created_at', ago(28)]] },
	{ app: 'petanque-meet', key: 'posters', label: 'Affiches à valider', sub: 'en attente', table: 'meetup_tournaments', where: [['eq', 'poster_status', 'pending']], warn: true },
	{ app: 'petanque-meet', key: 'searches', label: 'Recherches de partenaire', sub: 'actives', table: 'meetup_partner_searches', where: [['eq', 'hidden', false], ['gte', 'contest_starts_at', ago(0)]] },
	{ app: 'petanque-meet', key: 'contacts7', label: 'Contacts entre joueurs', sub: '7 derniers jours', table: 'meetup_partner_contacts', where: [['gte', 'created_at', ago(7)]] },
	{ app: 'petanque-meet', key: 'reports28', label: 'Signalements', sub: 'concours et recherches, 28 jours', table: ['meetup_tournament_reports', 'meetup_partner_reports'], where: [['gte', 'created_at', ago(28)]], warn: true },
	{ app: 'petanque-meet', key: 'spots', label: 'Terrains', sub: 'sur la carte', table: 'meetup_spots', where: [] },
	{ app: 'petanque-game', key: 'prizes7', label: 'Lots du concours de tir', sub: 'gagnants, 7 derniers jours', table: 'shot_prizes', where: [['gte', 'created_at', ago(7)]] },
	{ app: 'petanque-game', key: 'coins7', label: 'Pièces distribuées', sub: 'concours de tir, 7 derniers jours', table: 'shot_prizes', where: [['gte', 'created_at', ago(7)]], sum: 'coins' },
];

/** A spec's filters with their dates resolved against now. */
export function dbWhere(where, now) {
	return where.map(([op, column, value]) => [op, column, value && typeof value === 'object' && 'ago' in value
		? new Date(now.getTime() - value.ago * 86_400_000).toISOString() : value]);
}

/** Every project's database figures through reader.count(table, where) and reader.sum(table, column, where);
 *  a table that fails gives null and an error line, never the whole answer. */
/** The Free plan's database limit, and the size from which the admin home says it in red. */
export const DB_LIMIT_BYTES = 500 * 1024 * 1024;
export const DB_WARN_BYTES = 350 * 1024 * 1024;

export async function dbFigures(reader, now) {
	const errors = [];
	// The database's size, from db_size_bytes() (migration 20261211120000); null before it exists or when it fails.
	let size = null;
	if (reader.size) {
		try {
			const bytes = num(await reader.size());
			size = { bytes, limit: DB_LIMIT_BYTES, warn: bytes >= DB_WARN_BYTES };
		} catch (e) {
			errors.push(`Taille de la base : ${String(e?.message ?? e).slice(0, 120)}`);
		}
	}
	const read = await Promise.all(DB_FIGURES.map(async (f) => {
		const where = dbWhere(f.where, now);
		try {
			const tables = Array.isArray(f.table) ? f.table : [f.table];
			const values = await Promise.all(tables.map((t) => (f.sum ? reader.sum(t, f.sum, where) : reader.count(t, where))));
			return { f, value: values.reduce((a, b) => a + num(b), 0) };
		} catch (e) {
			errors.push(`${f.label} : ${String(e?.message ?? e).slice(0, 120)}`);
			return { f, value: null };
		}
	}));
	const apps = [];
	for (const { f, value } of read) {
		let app = apps.find((a) => a.app === f.app);
		if (!app) apps.push(app = { app: f.app, figures: [] });
		app.figures.push({ key: f.key, label: f.label, sub: f.sub, value, warn: !!f.warn && (value ?? 0) > 0 });
	}
	const gameDays = await dbGameDays(reader, now, errors);
	return { generatedAt: now.toISOString(), apps, gameDays, size, errors };
}

const LAST_KEYS = {
	overview: CACHE_KEY, purchases: PURCHASES_KEY, campaigns: CAMPAIGNS_KEY, revenue: REVENUE_KEY, orders: ORDERS_KEY, appstore: APPSTORE_KEY,
	rates: RATES_KEY, reviews: REVIEWS_KEY, ranks: RANKS_KEY, db: DB_KEY,
};
/** Where an action keeps its last answer, null when it keeps none. Not the live count: an old one is false. */
function lastKey({ action, site, days }) {
	if (Object.hasOwn(LAST_KEYS, action ?? '')) return LAST_KEYS[action];
	if (typeof site !== 'string' || !/^[0-9a-f-]{36}$/i.test(site)) return null;
	const id = site.toLowerCase();
	if (action === 'project') return `${PROJECT_KEY}${id}`;
	if (action === 'retention') return `${RETENTION_KEY}${id}`;
	if (action === 'leagues' && LEAGUE_PERIODS.includes(days)) return `${LEAGUES_KEY}${id}:${days}`;
	return action === 'versions' && VERSION_DAYS.includes(days) ? `${VERSIONS_KEY}${id}:${days}` : null;
}

const ACTIONS = new Set([...Object.keys(LAST_KEYS), 'live', 'project', 'versions', 'retention', 'leagues', 'board', 'quotas', 'month', 'installs-probe']);
const PARTIAL = 'partial reading';
/** A failure in one word for the log, from the function's own error text: which kind, never what was asked. `source-504`: the
 *  service answered that; `source`: it did not answer, or not in its usual shape. */
export function failureCause(error, detail) {
	const e = String(error ?? '');
	if (/^busy/.test(e)) return 'late';
	if (/^auth/.test(e)) return 'sign-in';
	if (/not configured/.test(e)) return 'config';
	if (/not readable/.test(e)) return 'database';
	if (e === PARTIAL) return 'partial';
	if (e === 'unexpected') return 'unexpected';
	const status = /: ([45]\d\d)\b/.exec(String(detail ?? ''))?.[1];
	return status ? `source-${status}` : 'source';
}

/**
 * The function's request handler. deps:
 * - env: UMAMI_URL, UMAMI_USER, UMAMI_PASSWORD, PROMO_ADMIN_USER_ID or PROMO_ADMIN_EMAIL, LEVELPLAY_SECRET_KEY, LEVELPLAY_REFRESH_TOKEN,
 *   PLAY_REPORTS_KEY, PLAY_REPORTS_BUCKET;
 * - isAdmin(req): true for Raphaël's account only (the same check as promo-admin);
 * - cache: { get(key) → { body, fetchedAt } | null, put(key, body) };
 * - board: { list() → studio_board rows } for /admin/versions/;
 * - presence: { counts() → [{ app, online }] } for the live action;
 * - tables: { count(table, where), sum(table, column, where) } for the db action (read only);
 * - totals(from, to) → { rows: [{ day, what, n }], since: { what: day } } from day_totals, or nothing before that table exists;
 * - ranks: { save(rows), since(day) → rows } on store_ranks, the ranks action's history;
 * - defer(promise): keeps work running after the answer (EdgeRuntime.waitUntil), for the overview's late apps;
 *   overviewBudgetMs for the tests;
 * - log(line): each overview part's time, and each failure's cause (console.log in the function);
 * - fetch, now() for the tests.
 */
export function statsHandler({ env, isAdmin, cache: store, board, presence, tables, totals, ranks, fetch: fetchFn = fetch, now = () => new Date(), ranksOptions, defer, overviewBudgetMs, log }) {
	const cache = {
		get: (key) => store.get(cacheSlot(key)),
		claim: (key, ms) => store.claim(cacheSlot(key), ms),
		free: (key, mine) => store.free(cacheSlot(key), mine),
		put: async (key, body) => {
			try {
				await store.put(cacheSlot(key), body);
			} catch (e) {
				log?.(`stats-admin cache write failed (${cacheSlot(key)}): ${String(e?.message ?? e).slice(0, 160)}`);
				throw e;
			}
		},
	};
	// The cached copy while it is younger than its time; « Actualiser » skips it, but not within a minute of the last
	// reading, so a burst of clicks never reaches a source.
	// The failure behind an answer served from the last copy: counted like a refusal, or fewer refusals would hide it.
	const behind = new WeakMap();
	// A read that failed serves the last good copy whatever its age, dated: no page drops to nothing (16-12-2026).
	const lastGood = async (key, failed) => {
		const hit = await Promise.resolve().then(() => cache.get(key)).catch(() => null);
		if (!hit?.body) return failed;
		const why = await failed.clone().json().catch(() => ({}));
		const answer = json({ ...hit.body, cached: true, stale: hit.fetchedAt, staleWhy: String(why.error ?? 'read failed') });
		behind.set(answer, failureCause(why.error, why.detail));
		return answer;
	};
	/** One line per failure: the action, its cause, how long it took, what was answered. Never an id, an address or a figure. */
	const failure = (action, cause, from, answered) => log?.(`stats-admin failure ${action} ${cause} ${Date.now() - from} ms ${answered}`);
	/** True when the last copy holds more than this reading: fewer questions refused, and not yet too old. */
	const poorer = async (key, data, at) => {
		if (!data?.errors?.length) return false;
		const hit = await Promise.resolve().then(() => cache.get(key)).catch(() => null);
		return Array.isArray(hit?.body?.errors) && hit.body.errors.length < data.errors.length && at.getTime() - new Date(hit.fetchedAt).getTime() < OLD_COPY_HOURS * 3_600_000;
	};
	const kept = async (key, minutes, at, refresh) => {
		const hit = await Promise.resolve().then(() => cache.get(key)).catch(() => null);
		if (!hit) return null;
		const age = at.getTime() - new Date(hit.fetchedAt).getTime();
		return age < (refresh ? REFRESH_MIN_MINUTES : minutes) * 60_000 ? hit.body : null;
	};
	const MONTH_READING = 'month-reading', MONTH_STOP = 'month-stop';
	/** A month that is over (months.mjs): its kept figures, and the reading goes on for a while when it is not whole. One
	 *  reading at a time, whoever asks. `peek`, and the page's question after a cut: what is kept, nothing read. `stop`: no more
	 *  question after the one being answered, and none for anybody until `go`. */
	const monthOf = async (body, at) => {
		const r = monthRange(body.month);
		if (!r || r.month < MONTHS_FROM) return json({ error: 'bad month' }, 400);
		const copyOf = (key) => cache.get({ reviews: REVIEWS_KEY, quotas: QUOTAS_KEY, rates: RATES_KEY }[key]).then((hit) => (key === 'quotas' && hit ? { ...hit, body: readQuotas(hit.body) } : hit));
		const ending = endingMonth(at);
		// No source keeps the ratings nor the limits: the last look of a month's last two days is the month's.
		if (ending) await Promise.resolve().then(async () => {
			// A copy that cannot be read throws: nothing is written over it.
			const old = await cache.get(`${MONTH_END_KEY}${ending}`), near = mergeNear(await nearEnd(copyOf), old?.body);
			if (near) await cache.put(`${MONTH_END_KEY}${ending}`, near);
		}).catch(() => undefined);
		const prev = monthBefore(r.month), key = `${MONTH_KEY}${r.month}`;
		let hit, before, givenRow, givenBefore;
		try {
			// A month that could not be read is not a month never read: it would be written over.
			[hit, before, givenRow, givenBefore] = await Promise.all([key, `${MONTH_KEY}${prev}`, `${MONTH_GIVEN_KEY}${r.month}`, `${MONTH_GIVEN_KEY}${prev}`].map((k) => cache.get(k)));
		} catch {
			return json({ error: 'months not readable' }, 502);
		}
		let m = monthState(r.month, at, hit?.body ?? null);
		const days = totals ? await Promise.resolve().then(() => totals(monthRange(prev).first, r.last)).catch(() => null) : null;
		const say = (more = {}) => json({
			...monthAnswer({ state: m.state, given: readGiven(givenRow?.body), givenBefore: readGiven(givenBefore?.body), before: before?.body ?? null, now: at, websiteId: SITE_WEBSITE_ID, ...more }),
			totals: days,
		});
		if (!m.over) return json({ error: 'month not over' }, 400);
		if (m.state.complete) return say();
		if (body.peek === true || body.last === true) return say({ pending: true });
		if (!(env.UMAMI_URL && env.UMAMI_USER && env.UMAMI_PASSWORD)) return json({ error: 'not configured' }, 503);
		const isStopped = async () => (await cache.get(MONTH_STOP))?.body?.on === true;
		try {
			if (body.stop === true) await cache.put(MONTH_STOP, { on: true });
			else if (body.go === true) await cache.put(MONTH_STOP, { on: false });
			if (await isStopped()) return say({ pending: true, stopped: true });
		} catch {
			return json({ error: 'months not readable' }, 502);
		}
		// Time for a question to end before the worker does; else the next call, on another worker.
		if (wallLeft() < QUESTION_MS + 10_000) return say({ pending: true, reading: true });
		let mine;
		try {
			mine = await cache.claim(MONTH_READING, WALL_MS);
		} catch {
			return json({ error: 'months not readable' }, 502);
		}
		if (!mine) return say({ pending: true, reading: true });
		let out;
		try {
			// Read again now that nobody else writes: another call may have gone on, or ended it, since.
			m = monthState(r.month, at, (await cache.get(key))?.body ?? null);
			if (m.state.complete) return say();
			m.state.near = mergeNear(m.state.near, (await cache.get(`${MONTH_END_KEY}${r.month}`))?.body, nearEnough(r.month, at) ? await nearEnd(copyOf) : null);
			const until = Date.now() + 45_000;
			// A question out of time is hung up, or it would hold the next one's place.
			let given = QUESTION_MS;
			const timed = (url, init) => fetchFn(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(given) });
			const { u, sites } = await umamiSites(env, timed, { strict: true });
			out = await readMonth({
				state: m.state, range: r, detail: m.detail, sites, websiteId: SITE_WEBSITE_ID, apiOf: (s) => monthApi(u, s), reader: tables,
				save: (state) => cache.put(key, state), now: at, until,
				left: wallLeft, allow: (ms) => { given = ms; }, stopped: isStopped,
			});
		} catch (e) {
			out = { pending: true, error: String(e?.message ?? e).slice(0, 200) };
		} finally {
			await Promise.resolve().then(() => cache.free(MONTH_READING, mine)).catch(() => undefined);
		}
		const res = say({ pending: out.pending, error: out.error, stopped: !!out.stopped });
		if (out.error) behind.set(res, failureCause('Umami did not answer', out.error));
		return res;
	};
	const running = new Set();
	// `ask.action` and `ask.key` (its copy) are known once the account is: a request out of time before that gets no figure.
	const answerTo = async (req, ask) => {
		if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
		if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
		if (!env.PROMO_ADMIN_USER_ID && !env.PROMO_ADMIN_EMAIL) return json({ error: 'not configured' }, 503);
		try {
			if (!(await isAdmin(req))) return json({ error: 'not allowed' }, 403);
		} catch (e) {
			if (e?.status === 401) return json({ error: 'session expired' }, 401);
			if (e?.status === 502) return json({ error: 'auth not reachable' }, 502);
			return json({ error: 'not allowed' }, 403);
		}
		let body;
		try {
			body = await req.json();
		} catch {
			return json({ error: 'invalid JSON body' }, 400);
		}
		if (ACTIONS.has(body?.action)) ask.action = body.action;
		ask.key = lastKey(body ?? {}) ?? (body?.action === 'live' ? LIVE_KEY : null);
		if (body?.action === 'month') return monthOf(body, now());
		// The platform cut the reading (a worker out of memory or time): the page asks for the last copy, whatever its age.
		if (body?.last === true) {
			const key = lastKey(body);
			const hit = key ? await Promise.resolve().then(() => cache.get(key)).catch(() => null) : null;
			return hit?.body ? json({ ...hit.body, cached: true, stale: hit.fetchedAt, staleWhy: 'the reading was cut' }) : json({ error: 'no copy yet' }, 404);
		}
		if (body?.action === 'board') {
			if (!board) return json({ error: 'not configured' }, 503);
			try {
				return json(readBoard(await board.list(), now()));
			} catch {
				return json({ error: 'board not readable' }, 502);
			}
		}
		if (body?.action === 'quotas') {
			// Written by the night (ops limits/), only read here: its age is the page's to say.
			try {
				const q = readQuotas((await cache.get(QUOTAS_KEY))?.body);
				return q ? json(q) : json({ error: 'no reading yet' }, 404);
			} catch {
				return json({ error: 'quotas not readable' }, 502);
			}
		}
		if (body?.action === 'appstore' || body?.action === 'rates') {
			const apple = body.action === 'appstore';
			if (apple && (!env.ASC_ISSUER_ID || !env.ASC_KEY_ID || !env.ASC_PRIVATE_KEY || !env.ASC_VENDOR_NUMBER)) return json({ error: 'appstore not configured' }, 503);
			const [key, minutes] = apple ? [APPSTORE_KEY, APPSTORE_CACHE_MINUTES] : [RATES_KEY, RATES_CACHE_MINUTES];
			const at = now();
			const hit = await kept(key, minutes, at, body.refresh === true);
			if (hit) return json({ ...hit, cached: true });
			let data;
			try {
				data = apple ? await appStoreSales(env, fetchFn, at) : await ecbRates(fetchFn, at);
			} catch (e) {
				return lastGood(key, json({ error: apple ? 'App Store Connect did not answer' : 'ECB did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502));
			}
			await Promise.resolve().then(() => cache.put(key, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		if (body?.action === 'ranks') {
			// The stores are read every two hours at most, and « Actualiser » reads again only after half an hour: Play's
			// search page is read the way a browser does, never in bursts.
			const at = now();
			const hit = await Promise.resolve().then(() => cache.get(RANKS_KEY)).catch(() => null);
			const age = hit ? at.getTime() - new Date(hit.fetchedAt).getTime() : Infinity;
			// The home tile only peeks: it never starts a reading of a minute.
			if (body.peek === true) return hit ? json({ ...hit.body, cached: true }) : json({ error: 'no reading yet' }, 404);
			if (age < (body.refresh === true ? RANKS_REFRESH_MIN_MINUTES : RANKS_CACHE_MINUTES) * 60_000) return json({ ...hit.body, cached: true });
			let data;
			try {
				data = await storeRanks(fetchFn, at, ranksOptions);
			} catch (e) {
				return json({ error: 'the stores did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502);
			}
			if (ranks) {
				try {
					await ranks.save(historyRows(data));
					data.history = await ranks.since(new Date(at.getTime() - RANKS_HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10));
				} catch (e) {
					data.errors.push(`Historique : ${String(e?.message ?? e).slice(0, 80)}`);
				}
			}
			await Promise.resolve().then(() => cache.put(RANKS_KEY, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		if (body?.action === 'reviews') {
			// The App Store's part needs no key, so the action always answers; Google Play's says why it is missing.
			const at = now();
			const hit = await kept(REVIEWS_KEY, REVIEWS_CACHE_MINUTES, at, body.refresh === true);
			if (hit) return json({ ...hit, cached: true });
			let data;
			try {
				data = await storeReviews(env, fetchFn, at);
			} catch (e) {
				return lastGood(REVIEWS_KEY, json({ error: 'the stores did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502));
			}
			if (await poorer(REVIEWS_KEY, data, at)) return lastGood(REVIEWS_KEY, json({ error: PARTIAL }, 502));
			await Promise.resolve().then(() => cache.put(REVIEWS_KEY, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		if (body?.action === 'orders') {
			if (!env.PLAY_REPORTS_KEY || !env.PLAY_REPORTS_BUCKET) return json({ error: 'orders not configured' }, 503);
			const at = now();
			const hit = await kept(ORDERS_KEY, ORDERS_CACHE_MINUTES, at, body.refresh === true);
			if (hit) return json({ ...hit, cached: true });
			let data;
			try {
				data = await playOrders(env, fetchFn, at);
			} catch (e) {
				return lastGood(ORDERS_KEY, json({ error: 'Google Play did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502));
			}
			await Promise.resolve().then(() => cache.put(ORDERS_KEY, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		// Read-only: can the Play reports' service account see the install reports? Never cached.
		if (body?.action === 'installs-probe') {
			if (!env.PLAY_REPORTS_KEY || !env.PLAY_REPORTS_BUCKET) return json({ error: 'orders not configured' }, 503);
			try {
				return json(await probeInstalls(env, fetchFn, now()));
			} catch (e) {
				return json({ error: 'Google Play did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502);
			}
		}
		if (body?.action === 'revenue') {
			if (!env.LEVELPLAY_SECRET_KEY || !env.LEVELPLAY_REFRESH_TOKEN) return json({ error: 'revenue not configured' }, 503);
			const at = now();
			const hit = await kept(REVENUE_KEY, REVENUE_CACHE_MINUTES, at, body.refresh === true);
			if (hit) return json({ ...hit, cached: true });
			let data;
			try {
				data = await revenueWithHistory(env, fetchFn, at, cache);
			} catch (e) {
				return lastGood(REVENUE_KEY, json({ error: 'LevelPlay did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502));
			}
			await Promise.resolve().then(() => cache.put(REVENUE_KEY, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		if (body?.action === 'db') {
			if (!tables) return json({ error: 'not configured' }, 503);
			const at = now();
			const hit = await kept(DB_KEY, DB_CACHE_MINUTES, at, body.refresh === true);
			if (hit) return json({ ...hit, cached: true });
			const data = await dbFigures(tables, at);
			await Promise.resolve().then(() => cache.put(DB_KEY, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		if (body?.action === 'retention') {
			const site = typeof body.site === 'string' && /^[0-9a-f-]{36}$/i.test(body.site) ? body.site.toLowerCase() : null;
			if (!site) return json({ error: 'bad site' }, 400);
			if (!(env.UMAMI_URL && env.UMAMI_USER && env.UMAMI_PASSWORD)) return json({ error: 'not configured' }, 503);
			const at = now();
			const key = `${RETENTION_KEY}${site}`;
			const hit = await kept(key, RETENTION_CACHE_MINUTES, at, body.refresh === true);
			if (hit) return json({ ...hit, cached: true });
			const month = (m) => `${RETENTION_MONTH_KEY}${site}:${m}`;
			const months = { get: async (m) => (await cache.get(month(m)))?.body ?? null, put: (m, days) => cache.put(month(m), days) };
			let data;
			try {
				data = await retentionFigures(env, fetchFn, at, site, months, { until: Date.now() + Math.max(5_000, Math.min(45_000, wallLeft() - 20_000)) });
			} catch (e) {
				return lastGood(key, json({ error: 'Umami did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502));
			}
			if (!data) return json({ error: 'unknown site' }, 404);
			// Days still to read, or one that failed: the next call reads them.
			if (!data.pending && !data.errors.length) await Promise.resolve().then(() => cache.put(key, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		if (body?.action === 'leagues') {
			const site = typeof body.site === 'string' && /^[0-9a-f-]{36}$/i.test(body.site) ? body.site.toLowerCase() : null;
			const days = LEAGUE_PERIODS.includes(body.days) ? body.days : null;
			if (!site || days === null) return json({ error: 'bad site or days' }, 400);
			if (!(env.UMAMI_URL && env.UMAMI_USER && env.UMAMI_PASSWORD)) return json({ error: 'not configured' }, 503);
			const at = now();
			const key = `${LEAGUES_KEY}${site}:${days}`;
			const hit = await kept(key, LEAGUES_CACHE_MINUTES, at, body.refresh === true);
			if (hit) return json({ ...hit, cached: true });
			let data;
			try {
				data = await leaguesOf(env, fetchFn, at, site, days, { until: Date.now() + Math.max(5_000, Math.min(45_000, wallLeft() - 20_000)) });
			} catch (e) {
				return lastGood(key, json({ error: 'Umami did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502));
			}
			if (!data) return json({ error: 'unknown site' }, 404);
			if (!data.errors.length) await Promise.resolve().then(() => cache.put(key, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		}
		const appsCache = {
			// A past day is not read again on refresh: it no longer changes.
			fromCache: (key, minutes, fixed) => kept(key, minutes ?? CACHE_MINUTES, now(), !fixed && body?.refresh === true),
			save: (key, data) => cache.put(key, data),
			defer,
			budgetMs: Math.max(3_000, Math.min(overviewBudgetMs ?? OVERVIEW_BUDGET_MS, dueIn() - 2_000)),
			log,
		};
		const site = typeof body?.site === 'string' && /^[0-9a-f-]{36}$/i.test(body.site) ? body.site.toLowerCase() : null;
		if (body?.action === 'project' && !site) return json({ error: 'bad site' }, 400);
		if (body?.action === 'versions' && !(site && VERSION_DAYS.includes(body.days))) return json({ error: 'bad site or days' }, 400);
		const read = body?.action === 'overview' ? { key: CACHE_KEY, load: (e, f, t) => overview(e, f, t, appsCache), minutes: CACHE_MINUTES }
			: body?.action === 'purchases' ? { key: PURCHASES_KEY, load: (e, f, t) => purchasesWithHistory(e, f, t, cache), minutes: PURCHASES_CACHE_MINUTES }
			: body?.action === 'campaigns' ? { key: CAMPAIGNS_KEY, load: (e, f, t) => campaignStats(e, f, t, cache), minutes: CAMPAIGNS_CACHE_MINUTES }
			: body?.action === 'live' ? { key: LIVE_KEY, load: (e, f, t) => liveCounts(e, f, presence, t), minutes: LIVE_CACHE_MINUTES }
			: body?.action === 'project' ? { key: ask.key, load: (e, f, t) => projectFigures(e, f, t, site, cache), minutes: PROJECT_CACHE_MINUTES, whole: true }
			: body?.action === 'versions' ? { key: ask.key, load: (e, f, t) => versionFigures(e, f, t, site, body.days), minutes: PROJECT_CACHE_MINUTES, whole: true }
			: null;
		if (!read) return json({ error: 'unknown action' }, 400);
		// The live count still gives app-presence's phones without Umami's secrets.
		const umamiSet = !!(env.UMAMI_URL && env.UMAMI_USER && env.UMAMI_PASSWORD);
		if (!umamiSet && !(body.action === 'live' && presence)) return json({ error: 'not configured' }, 503);
		const at = now();
		const hit = await kept(read.key, read.minutes, at, body.refresh === true);
		if (hit) return json({ ...hit, cached: true });
		const readNow = async () => {
			let data;
			const BUSY = Symbol('busy');
			try {
				data = await Promise.race([read.load(env, fetchFn, at), sleep(dueIn()).then(() => BUSY)]);
			} catch (e) {
				return lastGood(read.key, json({ error: 'Umami did not answer', detail: String(e?.message ?? e).slice(0, 200) }, 502));
			}
			// Out of time on this worker: the last good copy, else a quick refusal the page retries, rather than a 546.
			if (data === BUSY) return lastGood(read.key, json({ error: 'busy, try again' }, 503));
			if (!data) return json({ error: 'unknown site' }, 404);
			// Questions refused by Umami leave holes: they never replace a copy that has fewer.
			if (read.whole && await poorer(read.key, data, at)) return lastGood(read.key, json({ error: PARTIAL }, 502));
			// Every app failed: nothing read is not « no purchase ».
			if (read.key === PURCHASES_KEY && data.errors?.length && !data.purchases?.length) return lastGood(read.key, json({ error: 'Umami did not answer', detail: data.errors.join(' | ').slice(0, 200) }, 502));
			// An overview with apps still running is not the whole picture: only its apps are kept, each on its own.
			if (!data?.pending?.length && !data?.apps?.some?.((a) => a.reading)) await Promise.resolve().then(() => cache.put(read.key, data)).catch(() => undefined);
			return json({ ...data, cached: false });
		};
		if (!defer || read.key === LIVE_KEY) return readNow();
		const quiet = (work) => Promise.resolve().then(work).catch(() => null);
		const last = await quiet(() => cache.get(read.key));
		if (!last?.body || at.getTime() - new Date(last.fetchedAt).getTime() > OLD_COPY_HOURS * 3_600_000) return readNow();
		const mark = `${READING_KEY}${read.key}`;
		const going = await quiet(() => cache.get(mark));
		const since = going ? at.getTime() - new Date(going.fetchedAt).getTime() : Infinity;
		if (going?.body?.failed && since < READING_RETRY_MINUTES * 60_000) return json({ ...last.body, cached: true, stale: last.fetchedAt, staleWhy: going.body.failed });
		const cut = going?.body?.late || (going?.body?.on && since > WALL_MS);
		const tries = cut && read.key !== CACHE_KEY ? going.body.tries ?? 1 : 0;
		if (tries >= LATE_TRIES && since < LATE_WAIT_MINUTES * 60_000) return json({ ...last.body, cached: true, stale: last.fetchedAt, staleWhy: 'busy, try again' });
		if (!going?.body?.on || since > WALL_MS) {
			const nth = (tries >= LATE_TRIES ? 0 : tries) + 1;
			await quiet(() => cache.put(mark, { on: true, tries: nth }));
			const behindIt = { action: `${ask.action}-behind` }, from = Date.now();
			running.add(behindIt);
			defer((async () => {
				const res = await readNow().catch((e) => json({ error: 'unexpected', detail: String(e?.message ?? e).slice(0, 160) }, 500));
				const cause = await causeOf(res);
				const answer = await res.json();
				if (cause) failure(behindIt.action, cause, from, 'copy');
				running.delete(behindIt);
				const why = answer.error ?? answer.staleWhy;
				// A worker at its end is no failure: the next call starts on another.
				const failed = why && !/^busy/.test(why) ? why : null;
				// Apps still being read go on after this: the mark stays until the worker's end, so nobody starts them over.
				if (!answer.pending?.length) await quiet(() => cache.put(mark, failed ? { failed } : why ? { on: false, late: true, tries: nth } : { on: false }));
			})());
		}
		return json({ ...last.body, cached: true, reading: true });
	};
	const causeOf = async (res) => {
		if (behind.has(res)) return behind.get(res);
		if (res.status < 500) return null;
		const { error, detail } = await res.clone().json().catch(() => ({}));
		return failureCause(error, detail);
	};
	/** Every request ends before its worker does: out of time, the last copy, dated, else a refusal the page can explain. */
	const handle = async (req) => {
		const ask = { action: 'unknown', key: null }, from = Date.now();
		running.add(ask);
		let timer;
		const late = new Promise((resolve) => { timer = setTimeout(() => resolve(null), dueIn()); });
		const work = answerTo(req, ask).catch((e) => json({ error: 'unexpected', detail: String(e?.message ?? e).slice(0, 160) }, 500));
		try {
			let res = await Promise.race([work, late]);
			if (!res) res = json({ error: 'busy, try again' }, 503);
			// A missing setting is said, not hidden behind old figures.
			let cause = await causeOf(res);
			if (ask.key && cause && cause !== 'config' && res.status >= 500) {
				res = await lastGood(ask.key, res);
				cause = await causeOf(res);
			}
			if (cause) failure(ask.action, cause, from, res.status < 500 ? 'copy' : String(res.status));
			return res;
		} finally {
			clearTimeout(timer);
			running.delete(ask);
		}
	};
	/** The actions not answered yet, for the line a worker writes when it is stopped. */
	handle.running = () => [...running].map((r) => r.action);
	return handle;
}
