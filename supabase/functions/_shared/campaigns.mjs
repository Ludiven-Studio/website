// The studio's paid campaigns for /admin/campagnes/: per Paris day, the visits that came from each ad
// (campaign_visit) and the taps on the store buttons after them (store_click), read from the website's Umami, beside
// the spend set here. The site sends both events with `ad` = « source|campaign|content » (src/lib/storeCampaign.ts).

export const CAMPAIGNS_KEY = 'campaigns';
export const CAMPAIGNS_CACHE_MINUTES = 10;

/** The website's Umami id (src/data/site.ts, UMAMI_WEBSITE_ID). */
export const SITE_WEBSITE_ID = '371c514d-01e2-4a14-bd13-b87702bf8f8b';

/** One entry per campaign, the spend as Raphaël set it in the ad's console: a daily budget, from start to end (Paris
 *  days, both included). `ads` are its utm_content values, one per ad. */
export const CAMPAIGNS = [
	{
		id: 'meta-1024',
		name: 'Meta · Pétanque Game',
		app: 'petanque-game',
		source: 'meta',
		campaign: '1024',
		ads: ['android', 'ios'],
		start: '2026-12-04',
		end: '2026-12-18',
		dailySpend: 5,
		currency: 'EUR',
	},
];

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

/** Every campaign's days. `values(event, property, startAt, endAt)` → [{ key, count }] or null (refused). */
export async function readCampaigns(values, now, campaigns = CAMPAIGNS) {
	const errors = [];
	const out = [];
	for (const c of campaigns) {
		const days = campaignDays(c, now);
		const rows = await Promise.all(days.map(async (day) => {
			const startAt = parisMidnight(day);
			// The next day's midnight: 26 h later is always on the next day, even across a 23 h or 25 h day.
			const endAt = Math.min(parisMidnight(parisDay(startAt + 26 * 3_600_000)), now) - 1;
			const read = async (event, property) => {
				try {
					return await values(event, property, startAt, endAt);
				} catch (e) {
					errors.push(`${event}.${property} ${day}: ${String(e?.message ?? e).slice(0, 160)}`);
					return null;
				}
			};
			const [visits, taps] = await Promise.all([read('campaign_visit', 'ad'), read('store_click', 'tap')]);
			return { ...campaignDay(c, day, visits, taps), read: visits !== null && taps !== null };
		}));
		const { id, name, app, source, campaign, ads, start, end, dailySpend, currency } = c;
		out.push({ id, name, app, source, campaign, ads, start, end, dailySpend, currency, budget: dailySpend * campaignDays(c, Date.parse(`${end}T12:00:00Z`)).length, days: rows });
	}
	return { generatedAt: new Date(now).toISOString(), campaigns: out, errors };
}

/** The campaigns read through an Umami client (statsAdmin.mjs's umami() and readCounts). */
export function umamiValues(u, readCounts, websiteId = SITE_WEBSITE_ID) {
	const id = encodeURIComponent(websiteId);
	return async (event, property, startAt, endAt) =>
		readCounts(await u.get(`/websites/${id}/event-data/values?${query({ startAt, endAt, event, eventName: event, propertyName: property })}`));
}
