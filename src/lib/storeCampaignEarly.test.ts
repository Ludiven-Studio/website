import { describe, expect, it } from 'vitest';
import { earlyStoreScript, type EarlyStore } from './storeCampaignEarly';
import { readUtm, withCampaign } from './storeCampaign';

type Handler = (e: { target: unknown }) => void;

/** Runs the inline script against a stand-in page; returns a tap function and the shared state. */
function page(search: string, stored: string | null = null) {
	const handlers: Handler[] = [];
	const storage = new Map<string, string>(stored ? [['ludiven-utm', stored]] : []);
	const win: { __ludivenStore?: EarlyStore } = {};
	const run = new Function('window', 'document', 'location', 'sessionStorage', earlyStoreScript());
	run(
		win,
		{ addEventListener: (type: string, h: Handler) => type === 'click' && handlers.push(h) },
		{ search },
		{ getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) },
	);
	const tap = (href: string) => {
		const a = { href };
		for (const h of handlers) h({ target: { closest: () => a } });
		return a.href;
	};
	return { tap, win, storage };
}

const PLAY = 'https://play.google.com/store/apps/details?id=com.ludivenstudio.petanquegame&hl=fr';
const APPLE = 'https://apps.apple.com/fr/app/petanque-game/id6827514133';
const OTHER = 'https://play.google.com/store/apps/details?id=com.example.other';

describe('earlyStoreScript', () => {
	const cases = [
		'?utm_source=facebook&utm_medium=paid&utm_campaign=pg-1024&utm_content=video1',
		'?utm_source=meta',
		'?utm_campaign=only',
		'',
		'?utm_source=bad%20value&utm_campaign=ok',
	];
	for (const search of cases) {
		it(`tags a tapped store link like withCampaign (${search || 'no utm'})`, () => {
			const utm = readUtm(search);
			for (const href of [PLAY, APPLE, OTHER, `${PLAY}&referrer=utm_source%3Dkept`, 'https://example.com/']) {
				expect(page(search).tap(href)).toBe(withCampaign(href, utm));
			}
		});
	}

	it('uses the campaign an earlier page of the visit kept', () => {
		const p = page('', JSON.stringify({ utm_source: 'facebook', utm_campaign: 'pg' }));
		expect(p.tap(PLAY)).toBe(withCampaign(PLAY, { utm_source: 'facebook', utm_campaign: 'pg' }));
	});

	it('keeps the first store tap only, and stores the visit campaign', () => {
		const p = page('?utm_source=facebook');
		p.tap('https://example.com/');
		expect(p.win.__ludivenStore?.tap).toBeUndefined();
		const first = p.tap(PLAY);
		p.tap(APPLE);
		expect(p.win.__ludivenStore?.tap).toBe(first);
		expect(p.storage.get('ludiven-utm')).toBe(JSON.stringify({ utm_source: 'facebook' }));
	});

	it('steps aside once the module is ready', () => {
		const p = page('?utm_source=facebook');
		p.win.__ludivenStore = { ready: true };
		expect(p.tap(PLAY)).toBe(PLAY);
		expect(p.win.__ludivenStore.tap).toBeUndefined();
	});
});
