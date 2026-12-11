// The first second of a page: storeCampaignClient.ts is a deferred module and starts only after the page's other
// modules (on a mid-range Android, 1 to 1.5 s after the store button shows). A tap before that opened the store
// without the campaign and was never counted. This inline script, in the head, tags a store link with the visit's
// campaign as it is tapped and keeps the first tap for the module to count; once the module runs, it steps aside.
// Same rules as readUtm, cleanUtm, storeOf and withCampaign in storeCampaign.ts: storeCampaignEarly.test.ts holds
// the two to the same answers.
import { APPLE_PROVIDER_ID, STORE_APPS } from './storeCampaign';

/** What the early script leaves on `window.__ludivenStore`: the module sets `ready`, the script sets `tap`. */
export interface EarlyStore {
	ready?: boolean;
	tap?: string;
}

/** The inline script's source, with the studio's store ids and Apple provider id baked in. */
export function earlyStoreScript(apps: Record<string, string> = STORE_APPS, provider: string = APPLE_PROVIDER_ID): string {
	return `(function () {
var APPS = ${JSON.stringify(apps)}, PT = ${JSON.stringify(provider)};
var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'], NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;
function clean(o) {
	var r = {};
	if (o && typeof o === 'object') KEYS.forEach(function (k) { var v = typeof o[k] === 'string' ? o[k].trim() : ''; if (NAME.test(v)) r[k] = v; });
	return r;
}
function utm() {
	var q = new URLSearchParams(location.search), f = {};
	KEYS.forEach(function (k) { f[k] = q.get(k); });
	f = clean(f);
	try {
		if (Object.keys(f).length) { sessionStorage.setItem('ludiven-utm', JSON.stringify(f)); return f; }
		return clean(JSON.parse(sessionStorage.getItem('ludiven-utm') || '{}'));
	} catch (e) { return f; }
}
function store(h) {
	var u;
	try { u = new URL(h); } catch (e) { return null; }
	if (u.hostname === 'play.google.com' && u.pathname === '/store/apps/details') return APPS[u.searchParams.get('id') || ''] ? 'play' : null;
	if (u.hostname === 'apps.apple.com') { var m = /\\/id(\\d+)/.exec(u.pathname); return APPS[m ? m[1] : ''] ? 'appstore' : null; }
	return null;
}
function tag(h, t) {
	var s = store(h);
	if (!s) return h;
	var u = new URL(h);
	if (s === 'play') {
		if (u.searchParams.has('referrer')) return h;
		var r = new URLSearchParams();
		r.set('utm_source', t.utm_source || 'site');
		['utm_medium', 'utm_campaign', 'utm_content'].forEach(function (k) { if (t[k]) r.set(k, t[k]); });
		u.searchParams.set('referrer', r.toString());
	} else if (PT && (t.utm_campaign || t.utm_source) && !u.searchParams.has('pt') && !u.searchParams.has('ct')) {
		u.searchParams.set('pt', PT);
		u.searchParams.set('ct', [t.utm_source, t.utm_campaign, t.utm_content].filter(Boolean).join('-').slice(0, 40));
		u.searchParams.set('mt', '8');
	}
	return u.toString();
}
function on(e) {
	var s = window.__ludivenStore || (window.__ludivenStore = {});
	if (s.ready) return;
	var a = e.target && e.target.closest ? e.target.closest('a') : null;
	if (!a || !store(a.href)) return;
	var n = tag(a.href, utm());
	if (n !== a.href) a.href = n;
	if (!s.tap) s.tap = a.href;
}
document.addEventListener('click', on, true);
document.addEventListener('auxclick', on, true);
})();`;
}
