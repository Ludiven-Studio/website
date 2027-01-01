// The studio's paid campaigns for /admin/campagnes/: per Paris day, the visits that came from each ad
// (campaign_visit) and the taps on the store buttons after them (store_click), read from the website's Umami, beside
// the spend set here. The site sends both events with `ad` = « source|campaign|content » (src/lib/storeCampaign.ts).
// Beside them, the advertised app's new players per day and platform (app_open first=yes, its own Umami website):
// all of them, ad or not, so a correlation only; the days before the campaign give the usual level.

export const CAMPAIGNS_KEY = 'campaigns';
export const CAMPAIGNS_CACHE_MINUTES = 25;

/** The website's Umami id (src/data/site.ts, UMAMI_WEBSITE_ID). */
export const SITE_WEBSITE_ID = '371c514d-01e2-4a14-bd13-b87702bf8f8b';

/** One entry per campaign, the spend as Raphaël set it in the ad's console: a daily budget, from start to end (Paris
 *  days, both included). `ads` are its utm_content values, one per ad. */
export const CAMPAIGNS = [
	{
		id: 'meta-1024',
		name: 'Meta · Pétanque Game',
		app: 'petanque-game',
		// The app's Umami website (its domain is the store bundle id), for its new players.
		appDomain: 'com.ludivenstudio.petanquegame',
		source: 'meta',
		campaign: '1024',
		ads: ['android', 'ios'],
		start: '2026-12-04',
		end: '2026-12-18',
		dailySpend: 5,
		currency: 'EUR',
	},
];

/** The apps' pages read by source (each visit's `dl_visit` and `store_click` carry `dl` = « app#src#os »,
 *  src/lib/storeCampaign.ts); since the product page and the download URLs became one page, dl_visit counts both.
 *  `start`: the first day shown. `newPage`: the day a new version of the page went live, the marker between before
 *  and after. `paths`: the download page in each language, for the page views of the days before dl_visit existed. */
export const LANDINGS = [
	{
		app: 'petanque-game',
		name: 'Pétanque Game',
		paths: [
			'/petanque-game/telecharger/',
			'/en/petanque-game/download/',
			'/es/petanque-game/descargar/',
			'/de/petanque-game/herunterladen/',
			'/it/petanque-game/scarica/',
		],
		start: '2026-12-04',
		newPage: '2026-12-09',
	},
	{
		app: 'dragon-gems',
		name: "Dragon's Gems",
		paths: [
			'/dragons-gems/telecharger/',
			'/en/dragons-gems/download/',
			'/es/dragons-gems/descargar/',
			'/de/dragons-gems/herunterladen/',
			'/it/dragons-gems/scarica/',
		],
		start: '2026-12-09',
	},
];

/** The sources a download page tells apart, in the order shown. A tagged link that is not a campaign of CAMPAIGNS
 *  counts as its own source, « tag:source|campaign ». */
export const SOURCES = ['ad', 'facebook', 'instagram', 'social', 'search', 'site', 'other', 'direct'];
export const DEVICE_OS = ['android', 'ios', 'other'];

/** The source group of a visit's `src`: the paid ad when its utm match a campaign, else the tagged link, else the
 *  referrer's kind. */
export function sourceGroup(src, campaigns = CAMPAIGNS) {
	if (src.startsWith('utm:')) {
		const [source = '', campaign = ''] = src.slice(4).split('|');
		return campaigns.some((c) => c.source === source && c.campaign === campaign) ? 'ad' : `tag:${source}|${campaign}`;
	}
	return SOURCES.includes(src) ? src : 'other';
}

const emptyCell = () => ({ visits: 0, taps: 0, os: Object.fromEntries(DEVICE_OS.map((o) => [o, { visits: 0, taps: 0 }])) });

/** One day of a download page. With dl_visit counts: every source with its visits and taps, per system. Without
 *  (the days before the site sent it): the ad from the campaign's own events, and the rest as « rest », the page's
 *  views and store taps minus the ad's. */
export function landingDay(l, day, { dl, dlTaps, views, pageTaps, ad }, campaigns = CAMPAIGNS) {
	const prefix = `${l.app}#`;
	const mine = (list) => (list ?? []).filter((x) => x.key.startsWith(prefix));
	const sources = {};
	const add = (list, field) => {
		for (const { key, count } of mine(list)) {
			const [, src = '', os = 'other'] = key.split('#');
			const cell = (sources[sourceGroup(src, campaigns)] ??= emptyCell());
			cell[field] += count;
			cell.os[DEVICE_OS.includes(os) ? os : 'other'][field] += count;
		}
	};
	const detailed = mine(dl).length > 0;
	if (detailed) {
		add(dl, 'visits');
		add(dlTaps, 'taps');
	} else if (ad) {
		sources.ad = { ...emptyCell(), visits: ad.visits, taps: ad.taps };
		if (views !== null && pageTaps !== null) sources.rest = { ...emptyCell(), visits: Math.max(0, views - ad.visits), taps: Math.max(0, pageTaps - ad.taps) };
	}
	return { day, detailed, views, sources, read: dl !== null && dlTaps !== null && (detailed || (views !== null && pageTaps !== null && !!ad)) };
}

/** The days before a campaign whose new players give the usual level (a daily average). */
export const PLAYERS_BEFORE_DAYS = 7;
export const PLATFORMS = ['android', 'ios'];

const DAY = 86_400_000;
const query = (o) => new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString();

/** The Paris day of an instant, as YYYY-MM-DD. */
export const parisDay = (ms) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

/** The instant a Paris day starts. */
export function parisMidnight(day) {
	const [y, m, d] = day.split('-').map(Number);
	const utc = Date.UTC(y, m - 1, d);
	// Paris is UTC+1 or UTC+2: the start is the one of these two instants that Paris calls that day at 00:00.
	for (const hours of [1, 2]) {
		const at = utc - hours * 3_600_000;
		if (parisDay(at) === day && parisDay(at - 1) !== day) return at;
	}
	return utc - 3_600_000;
}

/** The days of a campaign so far: start to the earlier of its end and today, oldest first. */
export function campaignDays(c, now) {
	const last = [c.end, parisDay(now)].sort()[0];
	const days = [];
	for (let at = parisMidnight(c.start) + DAY / 2; parisDay(at) <= last; at += DAY) days.push(parisDay(at));
	return days;
}

/** One day of a campaign from the two counts Umami gave: visits per ad (campaign_visit.ad) and taps per store and
 *  ad (store_click.tap). Rows of other campaigns are left out; an ad the campaign does not list counts as « other ». */
export function campaignDay(c, day, visits, taps) {
	const prefix = `${c.source}|${c.campaign}|`;
	const row = { day, visits: { other: 0 }, taps: { play: 0, appstore: 0 }, tapsByAd: {}, spend: day <= c.end ? c.dailySpend : 0 };
	for (const ad of c.ads) {
		row.visits[ad] = 0;
		row.tapsByAd[ad] = 0;
	}
	for (const { key, count } of visits ?? []) {
		if (!key.startsWith(prefix)) continue;
		const ad = key.slice(prefix.length);
		row.visits[c.ads.includes(ad) ? ad : 'other'] += count;
	}
	for (const { key, count } of taps ?? []) {
		const [store, ...rest] = key.split('|');
		if (!(store in row.taps) || !`${rest.join('|')}`.startsWith(prefix)) continue;
		row.taps[store] += count;
		const ad = rest.slice(2).join('|');
		if (c.ads.includes(ad)) row.tapsByAd[ad] += count;
	}
	return row;
}

/** The instant the next Paris day starts. */
const nextMidnight = (startAt) => parisMidnight(parisDay(startAt + 26 * 3_600_000));

/** The app_open first=yes events in one count. */
const firstYes = (counts) => (counts ?? []).filter((c) => c.key === 'yes').reduce((s, c) => s + c.count, 0);

/** The new players per platform between two instants: one read per OS name Umami gave the platform. */
async function playersBetween(app, startAt, endAt, fail) {
	const out = {};
	for (const p of PLATFORMS) {
		const lists = await Promise.all((app.platforms[p] ?? []).map((os) =>
			app.values('app_open', 'first', startAt, endAt, { os }).catch((e) => fail(`app_open.first ${p} ${parisDay(startAt)}`, e))));
		if (lists.includes(null)) return null;
		out[p] = lists.reduce((s, l) => s + firstYes(l), 0);
	}
	return out;
}

/** The page views of the given paths in one count list (Umami's path or url metric). */
const sumPaths = (list, paths) => (list ?? []).filter((x) => paths.includes(x.key)).reduce((n, x) => n + x.count, 0);

/** Each download page's days, from LANDINGS' start to today. The ad's visits and taps of the days before dl_visit
 *  come from the campaign rows already read. `pageViews(startAt, endAt)` → [{ key: path, count }]. */
export async function readLandings(values, pageViews, now, campaignRows, fail, landings = LANDINGS, campaigns = CAMPAIGNS) {
	const out = [];
	for (const l of landings) {
		const days = campaignDays({ start: l.start, end: '9999-12-31' }, now);
		const rows = await Promise.all(days.map(async (day) => {
			const startAt = parisMidnight(day);
			const endAt = Math.min(nextMidnight(startAt), now) - 1;
			const read = (event, property) => values(event, property, startAt, endAt).catch((e) => fail(`${event}.${property} ${day}`, e));
			const [dl, dlTaps, pages, views] = await Promise.all([
				read('dl_visit', 'dl'),
				read('store_click', 'dl'),
				read('store_click', 'page'),
				pageViews(startAt, endAt).catch((e) => fail(`page views ${day}`, e)),
			]);
			const adRows = campaignRows.filter((c) => c.app === l.app).map((c) => c.days.find((d) => d.day === day)).filter(Boolean);
			const ad = adRows.length && adRows.every((d) => d.read)
				? { visits: adRows.reduce((n, d) => n + Object.values(d.visits).reduce((a, b) => a + b, 0), 0), taps: adRows.reduce((n, d) => n + d.taps.play + d.taps.appstore, 0) }
				: campaignRows.some((c) => c.app === l.app) ? null : { visits: 0, taps: 0 };
			return landingDay(l, day, { dl, dlTaps, views: views && sumPaths(views, l.paths), pageTaps: pages && sumPaths(pages, l.paths), ad }, campaigns);
		}));
		out.push({ app: l.app, name: l.name, paths: l.paths, start: l.start, newPage: l.newPage, days: rows });
	}
	return out;
}

/** Every campaign's days. `values(event, property, startAt, endAt)` → [{ key, count }] or null (refused).
 *  `appReader(campaign)` → null (no players read) or { values(event, property, startAt, endAt, filters), platforms:
 *  { android: [os names], ios: [os names] } } on the campaign app's Umami website. */
export async function readCampaigns(values, now, campaigns = CAMPAIGNS, appReader = null, pageViews = null, landings = LANDINGS) {
	const errors = [];
	const fail = (what, e) => {
		errors.push(`${what}: ${String(e?.message ?? e).slice(0, 160)}`);
		return null;
	};
	const out = [];
	for (const c of campaigns) {
		const days = campaignDays(c, now);
		const app = c.appDomain && appReader ? await appReader(c).catch((e) => fail(`players ${c.appDomain}`, e)) : null;
		const rows = await Promise.all(days.map(async (day) => {
			const startAt = parisMidnight(day);
			// The next day's midnight: 26 h later is always on the next day, even across a 23 h or 25 h day.
			const endAt = Math.min(nextMidnight(startAt), now) - 1;
			const read = async (event, property) => {
				try {
					return await values(event, property, startAt, endAt);
				} catch (e) {
					return fail(`${event}.${property} ${day}`, e);
				}
			};
			const [visits, taps, players] = await Promise.all([
				read('campaign_visit', 'ad'),
				read('store_click', 'tap'),
				app ? playersBetween(app, startAt, endAt, fail) : null,
			]);
			return { ...campaignDay(c, day, visits, taps), players, read: visits !== null && taps !== null };
		}));
		let playersBefore = null;
		if (app) {
			const start = parisMidnight(c.start);
			const from = parisMidnight(parisDay(start - PLAYERS_BEFORE_DAYS * DAY + DAY / 2));
			const [before, all] = await Promise.all([
				playersBetween(app, from, start - 1, fail),
				app.values('app_open', 'first', from, now).catch((e) => fail('app_open.first all', e)),
			]);
			const daysBefore = Math.round((start - from) / DAY);
			playersBefore = before && Object.fromEntries(PLATFORMS.map((p) => [p, before[p] / daysBefore]));
			// An Umami that ignores the OS filter answers each platform with the app's totals: more than the whole.
			const sum = [before, ...rows.map((r) => r.players)].reduce((s, x) => s + (x ? PLATFORMS.reduce((t, p) => t + x[p], 0) : 0), 0);
			if (all && sum > firstYes(all)) {
				errors.push('players per platform: Umami did not filter by OS');
				playersBefore = null;
				for (const r of rows) r.players = null;
			}
		}
		const { id, name, app: appKey, source, campaign, ads, start, end, dailySpend, currency } = c;
		out.push({ id, name, app: appKey, source, campaign, ads, start, end, dailySpend, currency, budget: dailySpend * campaignDays(c, Date.parse(`${end}T12:00:00Z`)).length, playersBefore, days: rows });
	}
	const pages = pageViews ? await readLandings(values, pageViews, now, out, fail, landings, campaigns) : [];
	return { generatedAt: new Date(now).toISOString(), campaigns: out, landings: pages, errors };
}

/** The networks whose tagged links are the studio's posts (utm_source), and the first day the site counted them. */
export const POST_NETWORKS = ['linkedin', 'facebook', 'instagram', 'tiktok', 'youtube'];
export const POSTS_SINCE = '2026-12-04';
const NETWORK_ALIASES = { fb: 'facebook', ig: 'instagram' };
/** Our links' names (pg-2026-12-1040, 1028). Anybody can write another in a link: those share one row, without a name. */
const OUR_POST = /^(\d{4}|[a-z]{2,6}(-[a-z0-9]{1,24}){1,5})$/;
const POST_SPANS = ['all', 'week', 'today'];

/** One row per post (network and utm_campaign), the most clicked first: its visits (campaign_visit.ad) and store taps
 *  (store_click.tap) in each span, null for a span Umami refused. The paid CAMPAIGNS are left out. */
export function postRows(spans, campaigns = CAMPAIGNS) {
	const posts = new Map();
	const cellOf = (parts, span) => {
		const [source = '', written = ''] = parts, campaign = OUR_POST.test(written) ? written : '';
		const network = NETWORK_ALIASES[source.toLowerCase()] ?? source.toLowerCase();
		if (!POST_NETWORKS.includes(network) || campaigns.some((c) => c.source === source && c.campaign === written)) return null;
		const id = `${network}|${campaign}`;
		if (!posts.has(id)) posts.set(id, { network, campaign, ...Object.fromEntries(POST_SPANS.map((s) => [s, spans[s] && { visits: 0, play: 0, appstore: 0 }])) });
		return posts.get(id)[span];
	};
	for (const span of POST_SPANS) {
		for (const { key, count } of spans[span]?.visits ?? []) {
			const cell = cellOf(key.split('|'), span);
			if (cell) cell.visits += count;
		}
		for (const { key, count } of spans[span]?.taps ?? []) {
			const [store, ...rest] = key.split('|');
			const cell = store === 'play' || store === 'appstore' ? cellOf(rest, span) : null;
			if (cell) cell[store] += count;
		}
	}
	const size = (r) => (r.all ?? r.week ?? r.today)?.visits ?? 0;
	return [...posts.values()].sort((a, b) => size(b) - size(a) || a.campaign.localeCompare(b.campaign));
}

/** The posts' clicks since POSTS_SINCE, over 7 Paris days and today: two counts each. */
export async function readPosts(values, now, campaigns = CAMPAIGNS) {
	const errors = [];
	const today = parisDay(now);
	const weekStart = [parisDay(parisMidnight(today) + DAY / 2 - 6 * DAY), POSTS_SINCE].sort()[1];
	const spans = Object.fromEntries(await Promise.all(Object.entries({ all: POSTS_SINCE, week: weekStart, today }).map(async ([span, from]) => {
		const read = (event, property) => values(event, property, parisMidnight(from), now - 1).catch((e) => {
			errors.push(`posts, ${event} ${span}: ${String(e?.message ?? e).slice(0, 160)}`);
			return null;
		});
		const [visits, taps] = await Promise.all([read('campaign_visit', 'ad'), read('store_click', 'tap')]);
		return [span, visits && taps ? { visits, taps } : null];
	})));
	return { since: POSTS_SINCE, rows: postRows(spans, campaigns), unread: POST_SPANS.filter((s) => !spans[s]), errors };
}

/** The campaigns read through an Umami client (statsAdmin.mjs's umami() and readCounts). */
export function umamiValues(u, readCounts, websiteId = SITE_WEBSITE_ID) {
	const id = encodeURIComponent(websiteId);
	return async (event, property, startAt, endAt, filters = {}) =>
		readCounts(await u.get(`/websites/${id}/event-data/values?${query({ startAt, endAt, event, eventName: event, propertyName: property, ...filters })}`));
}
