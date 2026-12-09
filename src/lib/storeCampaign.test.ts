import { describe, expect, it } from 'vitest';
import { APPLE_PROVIDER_ID, cleanUtm, clickData, deviceOs, dlKey, readUtm, storeOf, visitData, visitSource, withCampaign } from './storeCampaign';

const PLAY = 'https://play.google.com/store/apps/details?id=com.ludivenstudio.petanquegame';
const APPLE = 'https://apps.apple.com/fr/app/petanque-game/id6827514133';

describe('storeCampaign', () => {
	it('reads the utm_* of an address, trimmed and capped', () => {
		expect(readUtm('?utm_source=facebook&utm_medium=paid&utm_campaign=pg-noel&x=1')).toEqual({ utm_source: 'facebook', utm_medium: 'paid', utm_campaign: 'pg-noel' });
		expect(readUtm('?utm_source=%20&fbclid=abc')).toEqual({});
		expect(readUtm(`?utm_campaign=${'a'.repeat(80)}`).utm_campaign).toBeUndefined();
	});

	it('drops a value that is not a plain campaign name, from the address or from storage', () => {
		expect(readUtm('?utm_source=facebook&utm_campaign=jean.dupont%40mail.fr')).toEqual({ utm_source: 'facebook' });
		expect(readUtm('?utm_campaign=no%C3%ABl%202026&utm_medium=%3Cscript%3E')).toEqual({});
		expect(cleanUtm({ utm_source: 'facebook', utm_campaign: 'a b', utm_term: 'x', other: 1 })).toEqual({ utm_source: 'facebook' });
		expect(cleanUtm('{"utm_source":"x"}')).toEqual({});
		expect(cleanUtm(null)).toEqual({});
	});

	it("knows the studio apps' store links only", () => {
		expect(storeOf(PLAY)).toEqual({ store: 'play', app: 'petanque-game' });
		expect(storeOf(APPLE)).toEqual({ store: 'appstore', app: 'petanque-game' });
		expect(storeOf('https://apps.apple.com/fr/app/skoolz/id6744245849')).toBeNull();
		expect(storeOf('https://play.google.com/store/apps/details?id=com.meltyn.higow')).toBeNull();
		expect(storeOf('/jeux/')).toBeNull();
	});

	it("puts the campaign in Google Play's referrer, utm_source=site without one", () => {
		const q = new URL(withCampaign(PLAY, { utm_source: 'facebook', utm_medium: 'paid', utm_campaign: 'pg-noel' })).searchParams;
		expect(q.get('id')).toBe('com.ludivenstudio.petanquegame');
		expect(q.get('referrer')).toBe('utm_source=facebook&utm_medium=paid&utm_campaign=pg-noel');
		expect(new URL(withCampaign(PLAY, {})).searchParams.get('referrer')).toBe('utm_source=site');
		expect(withCampaign(`${PLAY}&referrer=utm_source%3Dnewsletter`, { utm_source: 'facebook' })).toBe(`${PLAY}&referrer=utm_source%3Dnewsletter`);
	});

	it("adds Apple's tokens only with a provider id and a campaign", () => {
		expect(withCampaign(APPLE, { utm_campaign: 'pg-noel' }, '')).toBe(APPLE);
		expect(withCampaign(APPLE, {}, '123456')).toBe(APPLE);
		const q = new URL(withCampaign(APPLE, { utm_source: 'facebook', utm_campaign: 'pg-noel' }, '123456')).searchParams;
		expect([q.get('pt'), q.get('ct'), q.get('mt')]).toEqual(['123456', 'facebook-pg-noel', '8']);
		expect(withCampaign(`${APPLE}?pt=9&ct=press`, { utm_campaign: 'pg-noel' }, '123456')).toBe(`${APPLE}?pt=9&ct=press`);
	});

	it('leaves client apps and other links unchanged', () => {
		const higow = 'https://play.google.com/store/apps/details?id=com.meltyn.higow';
		expect(withCampaign(higow, { utm_campaign: 'x' }, '1')).toBe(higow);
	});

	it('builds the click event with the campaign only when there is one', () => {
		expect(clickData({ store: 'play', app: 'petanque-game' }, {}, 'fr-FR', '/petanque-game/')).toEqual({ store: 'play', app: 'petanque-game', lang: 'fr', page: '/petanque-game/' });
		expect(clickData({ store: 'appstore', app: 'petanque-game' }, { utm_source: 'facebook', utm_campaign: 'pg-noel', utm_medium: 'paid' }, 'en', '/en/')).toEqual({
			store: 'appstore', app: 'petanque-game', lang: 'en', page: '/en/', utm_source: 'facebook', utm_campaign: 'pg-noel',
			ad: 'facebook|pg-noel|', tap: 'appstore|facebook|pg-noel|',
		});
	});

	it("splits the Meta ads by utm_content: Play's referrer, Apple's ct, both events", () => {
		const ad = readUtm('?utm_source=meta&utm_medium=paid_social&utm_campaign=1024&utm_content=ios&fbclid=IwAR0x');
		expect(ad).toEqual({ utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: '1024', utm_content: 'ios' });
		expect(new URL(withCampaign(PLAY, ad)).searchParams.get('referrer')).toBe('utm_source=meta&utm_medium=paid_social&utm_campaign=1024&utm_content=ios');
		const q = new URL(withCampaign(APPLE, ad)).searchParams;
		expect([q.get('pt'), q.get('ct'), q.get('mt')]).toEqual(['127296298', 'meta-1024-ios', '8']);
		expect(APPLE_PROVIDER_ID).toBe('127296298');
		expect(clickData({ store: 'appstore', app: 'petanque-game' }, ad, 'fr', '/petanque-game/telecharger/')).toMatchObject({ utm_campaign: '1024', utm_content: 'ios', ad: 'meta|1024|ios', tap: 'appstore|meta|1024|ios' });
		expect(visitData(ad, 'fr-FR', '/petanque-game/telecharger/')).toEqual({ ...ad, lang: 'fr', page: '/petanque-game/telecharger/', ad: 'meta|1024|ios' });
	});

	it('tells the phone system, in-app browsers and iPads included, and puts it in both events', () => {
		expect(deviceOs('Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 [FB_IAB/FB4A;FBAV/490.0.0.50.82;]')).toBe('android');
		expect(deviceOs('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/490.0]')).toBe('ios');
		expect(deviceOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 5)).toBe('ios');
		expect(deviceOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 0)).toBe('other');
		expect(deviceOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0')).toBe('other');
		expect(clickData({ store: 'play', app: 'petanque-game' }, {}, 'fr', '/', 'android').os).toBe('android');
		expect(visitData({ utm_source: 'meta' }, 'fr', '/', 'ios').os).toBe('ios');
		expect(visitData({ utm_source: 'meta' }, 'fr', '/')).not.toHaveProperty('os');
	});

	it('names where a visit came from: utm first, then the referrer, else direct', () => {
		const host = 'www.ludiven-studio.fr';
		expect(visitSource({ utm_source: 'meta', utm_campaign: '1024', utm_content: 'ios' }, 'https://m.facebook.com/', host)).toBe('utm:meta|1024');
		expect(visitSource({ utm_source: 'facebook', utm_medium: 'groupes', utm_campaign: 'pg-groupes-petanque' }, '', host)).toBe('utm:facebook|pg-groupes-petanque');
		expect(visitSource({}, 'https://lm.facebook.com/l.php?u=x', host)).toBe('facebook');
		expect(visitSource({}, 'android-app://com.facebook.katana/', host)).toBe('facebook');
		expect(visitSource({}, 'https://l.instagram.com/', host)).toBe('instagram');
		expect(visitSource({}, 'https://www.tiktok.com/', host)).toBe('social');
		expect(visitSource({}, 'https://www.google.fr/', host)).toBe('search');
		expect(visitSource({}, 'https://www.ludiven-studio.fr/petanque-game/', host)).toBe('site');
		expect(visitSource({}, 'https://forum-boules.example/', host)).toBe('other');
		expect(visitSource({}, '', host)).toBe('direct');
		expect(dlKey('petanque-game', 'facebook', 'android')).toBe('petanque-game#facebook#android');
	});
});
