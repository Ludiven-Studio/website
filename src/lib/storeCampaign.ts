// Ad campaign → visit → store click → install. The visit's utm_* ride into the studio apps' store links (Google
// Play's install referrer, Apple's campaign tokens), and each click on one counts as a `store_click` Umami event.
// Client apps' store links are left as they are.

/** Apple's provider id of the studio (App Store Connect › Apps › an app › App Analytics › Campaigns, the `pt=`
 *  of a generated link). Empty: no Apple tokens, the links stay plain. Not a secret. */
export const APPLE_PROVIDER_ID = '';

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

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const;
export type Utm = Partial<Record<(typeof UTM_KEYS)[number], string>>;

const clean = (v: string | null): string | undefined => {
	const s = (v ?? '').trim().slice(0, 60);
	return s || undefined;
};

/** The utm_* of a page address; empty when it has none. */
export function readUtm(search: string): Utm {
	const q = new URLSearchParams(search);
	const out: Utm = {};
	for (const k of UTM_KEYS) {
		const v = clean(q.get(k));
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
	if (s.store === 'play') {
		const ref = new URLSearchParams();
		ref.set('utm_source', utm.utm_source ?? 'site');
		if (utm.utm_medium) ref.set('utm_medium', utm.utm_medium);
		if (utm.utm_campaign) ref.set('utm_campaign', utm.utm_campaign);
		u.searchParams.set('referrer', ref.toString());
	} else if (provider && (utm.utm_campaign || utm.utm_source)) {
		u.searchParams.set('pt', provider);
		u.searchParams.set('ct', (utm.utm_campaign ?? utm.utm_source ?? '').slice(0, 40));
		u.searchParams.set('mt', '8');
	}
	return u.toString();
}

/** The `store_click` event's data: no personal data, the campaign only when the visit came with one. */
export function clickData(s: { store: string; app: string }, utm: Utm, lang: string, page: string): Record<string, string> {
	const d: Record<string, string> = { store: s.store, app: s.app, lang: lang.slice(0, 2) || 'fr', page };
	if (utm.utm_source) d.utm_source = utm.utm_source;
	if (utm.utm_campaign) d.utm_campaign = utm.utm_campaign;
	return d;
}
