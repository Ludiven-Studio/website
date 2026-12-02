// The browser side of storeCampaign.ts: keep the visit's utm_* for the visit, put them in the studio apps' store
// links, count each click on one. Links added later (React islands) are fixed when clicked.
import { cleanUtm, clickData, readUtm, storeOf, withCampaign, type Utm } from './storeCampaign';
import { trackEvent } from './analytics';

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

export function startStoreCampaign(): void {
	const utm = visitUtm();
	const fix = (a: HTMLAnchorElement) => {
		const next = withCampaign(a.href, utm);
		if (next !== a.href) a.href = next;
	};
	document.querySelectorAll<HTMLAnchorElement>('a[href*="play.google.com"], a[href*="apps.apple.com"]').forEach(fix);
	const onClick = (e: MouseEvent) => {
		const a = (e.target as Element | null)?.closest?.('a');
		if (!a) return;
		const s = storeOf(a.href);
		if (!s) return;
		fix(a);
		trackEvent('store_click', clickData(s, utm, document.documentElement.lang, location.pathname));
	};
	document.addEventListener('click', onClick, true);
	document.addEventListener('auxclick', onClick, true);
}
