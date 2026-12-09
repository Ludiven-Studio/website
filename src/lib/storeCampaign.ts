// Ad campaign → visit → store click → install. The visit's utm_* ride into the studio apps' store links (Google
// Play's install referrer, Apple's campaign tokens), and each click on one counts as a `store_click` Umami event.
// Client apps' store links are left as they are.

/** Apple's provider id of the studio (App Store Connect › Apps › an app › App Analytics › Campaigns, the `pt=`
 *  of a generated link). Empty: no Apple tokens, the links stay plain. Not a secret. */
export const APPLE_PROVIDER_ID = '127296298';

/** The studio's apps by store id: Google Play package, App Store numeric id. */
export const STORE_APPS: Record<string, string> = {
	'com.ludivenstudio.petanquegame': 'petanque-game',
	'6827514133': 'petanque-game',
	'com.ludivenstudio.petanquemeet': 'petanque-meet',
	'6823583416': 'petanque-meet',
	'com.raphbenpro.petanquear': 'petanque-scan',
	'6670211733': 'petanque-scan',
	'com.ludivenstudio.dragonsgems': 'dragon-gems',
	'6829283627': 'dragon-gems',
	'com.ludivenstudio.ninorush': 'nino-rush',
	'6833866936': 'nino-rush',
};

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const;
export type Utm = Partial<Record<(typeof UTM_KEYS)[number], string>>;

// A campaign name is letters, digits, dots, dashes and underscores: anything else (an e-mail address pasted in an
// ad's URL, spaces, accents) is dropped, so nothing that could identify someone reaches Umami or the stores.
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;
const clean = (v: unknown): string | undefined => {
	const s = typeof v === 'string' ? v.trim() : '';
	return NAME.test(s) ? s : undefined;
};

/** The utm_* of a page address; empty when it has none. */
export function readUtm(search: string): Utm {
	const q = new URLSearchParams(search);
	return cleanUtm(Object.fromEntries(UTM_KEYS.map((k) => [k, q.get(k)])));
}

/** Only the utm_* keys, each a plain campaign name: for an address or for what the visit stored. */
export function cleanUtm(raw: unknown): Utm {
	const out: Utm = {};
	if (!raw || typeof raw !== 'object') return out;
	for (const k of UTM_KEYS) {
		const v = clean((raw as Record<string, unknown>)[k]);
		if (v) out[k] = v;
	}
	return out;
}

/** A store link of a studio app: which store, which app. Null for anything else. */
export function storeOf(href: string): { store: 'play' | 'appstore'; app: string } | null {
	let u: URL;
	try {
		u = new URL(href);
	} catch {
		return null;
	}
	if (u.hostname === 'play.google.com' && u.pathname === '/store/apps/details') {
		const app = STORE_APPS[u.searchParams.get('id') ?? ''];
		return app ? { store: 'play', app } : null;
	}
	if (u.hostname === 'apps.apple.com') {
		const app = STORE_APPS[/\/id(\d+)/.exec(u.pathname)?.[1] ?? ''];
		return app ? { store: 'appstore', app } : null;
	}
	return null;
}

/** The link with the visit's campaign: Google Play's `referrer` (utm_source=site when the visit has none), Apple's
 *  `pt` and `ct` when the provider id is set and the visit has a campaign. Any other link comes back unchanged. */
export function withCampaign(href: string, utm: Utm, provider = APPLE_PROVIDER_ID): string {
	const s = storeOf(href);
	if (!s) return href;
	const u = new URL(href);
	// A link that already names its campaign keeps it.
	if (s.store === 'play') {
		if (u.searchParams.has('referrer')) return href;
		const ref = new URLSearchParams();
		ref.set('utm_source', utm.utm_source ?? 'site');
		if (utm.utm_medium) ref.set('utm_medium', utm.utm_medium);
		if (utm.utm_campaign) ref.set('utm_campaign', utm.utm_campaign);
		if (utm.utm_content) ref.set('utm_content', utm.utm_content);
		u.searchParams.set('referrer', ref.toString());
	} else if (provider && (utm.utm_campaign || utm.utm_source) && !u.searchParams.has('pt') && !u.searchParams.has('ct')) {
		u.searchParams.set('pt', provider);
		// Source, campaign and ad: « meta-1024-ios ». Apple keeps 40 characters.
		u.searchParams.set('ct', [utm.utm_source, utm.utm_campaign, utm.utm_content].filter(Boolean).join('-').slice(0, 40));
		u.searchParams.set('mt', '8');
	}
	return u.toString();
}

export type DeviceOs = 'android' | 'ios' | 'other';

/** The phone's system from its user agent: iPadOS passes for a Mac, told apart by its touch points. Facebook's and
 *  Instagram's in-app browsers keep the system's own words. */
export function deviceOs(ua: string, touchPoints = 0): DeviceOs {
	if (/Android/i.test(ua)) return 'android';
	if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return 'ios';
	return 'other';
}

/** Where a visit came from, for the download pages' `dl_visit` and `store_click`: « utm:source|campaign » when its
 *  address (or an earlier page of the visit) carried utm_*, else what its referrer says. Meta's in-app browser often
 *  sends no referrer: a post opened in the Facebook app then counts as « direct ». stats-admin tells the paid ad
 *  from the other tagged links by its source and campaign (campaigns.mjs). */
export function visitSource(utm: Utm, referrer: string, host: string): string {
	if (utm.utm_source) return `utm:${utm.utm_source}|${utm.utm_campaign ?? ''}`.slice(0, 40);
	// Android apps name themselves: « android-app://com.facebook.katana/ ».
	if (/^android-app:\/\/com\.facebook\./.test(referrer)) return 'facebook';
	if (/^android-app:\/\/com\.instagram\./.test(referrer)) return 'instagram';
	if (/^android-app:\/\/com\.google\.android\.(googlequicksearchbox|gm)/.test(referrer)) return 'search';
	let h = '';
	try {
		h = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
	} catch {
		return 'direct';
	}
	if (!h) return 'direct';
	if (h === host.toLowerCase().replace(/^www\./, '')) return 'site';
	if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(h)) return 'facebook';
	if (/(^|\.)instagram\.com$/.test(h)) return 'instagram';
	if (/(^|\.)(tiktok\.com|t\.co|x\.com|twitter\.com|linkedin\.com|lnkd\.in|youtube\.com|youtu\.be|reddit\.com|pinterest\.[a-z.]+|whatsapp\.com|threads\.net|bsky\.app|discord\.com|snapchat\.com)$/.test(h)) return 'social';
	if (/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|qwant\.com|ecosia\.org|search\.yahoo\.com|yandex\.[a-z]+|baidu\.com|search\.brave\.com|startpage\.com)$/.test(h)) return 'search';
	return 'other';
}

/** One property for stats-admin to count a download page's visits and taps by app, source and system at once. */
export const dlKey = (app: string, src: string, os: DeviceOs): string => `${app}#${src}#${os}`;

/** The `store_click` event's data: no personal data, the campaign only when the visit came with one. */
export function clickData(s: { store: string; app: string }, utm: Utm, lang: string, page: string, os?: DeviceOs): Record<string, string> {
	const d: Record<string, string> = { store: s.store, app: s.app, lang: lang.slice(0, 2) || 'fr', page, ...(os ? { os } : {}) };
	if (utm.utm_source) d.utm_source = utm.utm_source;
	if (utm.utm_campaign) d.utm_campaign = utm.utm_campaign;
	if (utm.utm_content) d.utm_content = utm.utm_content;
	const ad = adKey(utm);
	if (ad) {
		d.ad = ad;
		d.tap = `${s.store}|${ad}`;
	}
	return d;
}

/** The `campaign_visit` event's data, sent when a page opens with utm_* in its address: Umami never sees the
 *  address's query (data-exclude-search), so the campaign's visits are counted by this event. */
export function visitData(utm: Utm, lang: string, page: string, os?: DeviceOs): Record<string, string> {
	const ad = adKey(utm);
	return { ...cleanUtm(utm), lang: lang.slice(0, 2) || 'fr', page, ...(ad ? { ad } : {}), ...(os ? { os } : {}) };
}

/** One value per campaign and ad, « meta|1024|ios », so stats-admin counts them per day with one property (the
 *  `ad` of both events, and `tap` = « play|meta|1024|ios » of store_click). Empty without a source. */
export function adKey(utm: Utm): string {
	return utm.utm_source ? `${utm.utm_source}|${utm.utm_campaign ?? ''}|${utm.utm_content ?? ''}` : '';
}
