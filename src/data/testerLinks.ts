// The testers' builds of each app: the beta (the store build under a .beta id) and the dev build. Their pages are
// unlisted (noindex, out of the sitemap and of sw.js) and no public page leads to them (Raphaël, 2026-12-28): the admin
// does, once signed in.
import { TEST_APK as DRAGONS_GEMS_DEV } from './dragonsGems';
import { TEST_PAGE as DOMINOLAND_DEV } from './dominoland';
import type { TesterLinks } from '../lib/testerCode';

export const TESTER_LINKS: TesterLinks[] = [
	{ name: 'Pétanque Game', beta: '/petanque-game/beta-drm50otf/', dev: '/jeux/petanque/test/' },
	{ name: 'Dragon Gems', beta: '/dragons-gems/beta-h4yb1lyxzz/', dev: DRAGONS_GEMS_DEV },
	{ name: 'Pétanque Meet', beta: '/petanque-meet/beta-0gn9lbmb/', dev: '/petanque-meet/test/' },
	{ name: 'Pétanque Scan', beta: '/petanque-scanner/beta-cd53d8qv/', dev: '/petanque-scanner/test/' },
	{ name: 'Dominoland', dev: DOMINOLAND_DEV },
];

/** The list for an admin page's props, at build time: that page is public before the sign-in, so its source holds the
 *  addresses reversed, then in base64, where no crawler follows them. Read by readTesterCode. */
export const testerCode = (): string => Buffer.from([...JSON.stringify(TESTER_LINKS)].reverse().join('')).toString('base64');
