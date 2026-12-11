// The browser side of storeCampaign.ts: keep the visit's utm_* for the visit, put them in the studio apps' store
// links, count each click on one. Links added later (React islands) are fixed when clicked.
import { cleanUtm, clickData, deviceOs, dlKey, readUtm, storeOf, visitData, visitSource, withCampaign, type Utm } from './storeCampaign';
import { trackEvent } from './analytics';
import type { EarlyStore } from './storeCampaignEarly';

const KEY = 'ludiven-utm';

/** This page's utm_*, else the ones the visit arrived with (sessionStorage: gone when the tab closes). */
export function visitUtm(): Utm {
	const fresh = readUtm(location.search);
	try {
		if (Object.keys(fresh).length) {
			sessionStorage.setItem(KEY, JSON.stringify(fresh));
			return fresh;
		}
		return cleanUtm(JSON.parse(sessionStorage.getItem(KEY) ?? '{}'));
	} catch {
		return fresh;
	}
}

/** Umami's script loads deferred like this one: wait for it a few seconds at most. */
function trackSoon(name: string, data: Record<string, string>, tries = 20): void {
	if ((window as unknown as { umami?: unknown }).umami) trackEvent(name, data);
	else if (tries > 0) setTimeout(() => trackSoon(name, data, tries - 1), 250);
}

export function startStoreCampaign(): void {
	const utm = visitUtm();
	const fresh = readUtm(location.search);
	const os = deviceOs(navigator.userAgent, navigator.maxTouchPoints);
	const lang = document.documentElement.lang.slice(0, 2) || 'fr';
	if (Object.keys(fresh).length) trackSoon('campaign_visit', visitData(fresh, lang, location.pathname, os));
	// An app's download page counts each of its visits with where it came from (an ad, a tagged post, Facebook…).
	const dlApp = document.querySelector<HTMLElement>('[data-dl-app]')?.dataset.dlApp;
	const src = visitSource(utm, document.referrer, location.hostname);
	if (dlApp) trackSoon('dl_visit', { app: dlApp, page: location.pathname, lang, os, src, dl: dlKey(dlApp, src, os) });
	const fix = (a: HTMLAnchorElement) => {
		const next = withCampaign(a.href, utm);
		if (next !== a.href) a.href = next;
	};
	document.querySelectorAll<HTMLAnchorElement>('a[href*="play.google.com"], a[href*="apps.apple.com"]').forEach(fix);
	// One tap counted per page load, so taps over visits is a share of visits. Umami may still be loading: trackSoon.
	let counted = false;
	const count = (href: string) => {
		const s = storeOf(href);
		if (!s || counted) return;
		counted = true;
		const data = clickData(s, utm, lang, location.pathname, os);
		if (dlApp === s.app) Object.assign(data, { src, dl: dlKey(dlApp, src, os) });
		trackSoon('store_click', data);
	};
	// A tap made before this module ran: the head's inline script tagged the link and kept it (storeCampaignEarly.ts).
	const w = window as unknown as { __ludivenStore?: EarlyStore };
	const early = (w.__ludivenStore ??= {});
	early.ready = true;
	if (early.tap) count(early.tap);
	const onClick = (e: MouseEvent) => {
		const a = (e.target as Element | null)?.closest?.('a');
		if (!a || !storeOf(a.href)) return;
		fix(a);
		count(a.href);
	};
	document.addEventListener('click', onClick, true);
	document.addEventListener('auxclick', onClick, true);
}
