import { describe, expect, it } from 'vitest';
import { parisMidnight, postRows, readPosts } from '../../supabase/functions/_shared/campaigns.mjs';
import { statsHandler } from '../../supabase/functions/_shared/statsAdmin.mjs';
import { postDays, postName, postTotals, postsEmpty } from './campaignPosts';
import { clickData, visitData } from './storeCampaign';

const post = { utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'pg-2026-12-chiffres' };
const VISIT = visitData(post, 'fr', '/petanque-game/').ad;
const TAP = clickData({ store: 'play', app: 'petanque-game' }, post, 'fr', '/petanque-game/').tap;

describe("the posts' clicks", () => {
	it('counts the tagged links of the networks, never the paid ad nor another site', () => {
		const visits = [{ key: VISIT, count: 9 }, { key: 'facebook|pg-2026-12-1040|', count: 5 }, { key: 'fb|pg-2026-12-1040|b', count: 2 }, { key: 'meta|1024|ios', count: 400 }, { key: 'newsletter|x|', count: 7 }];
		const taps = [{ key: TAP, count: 3 }, { key: 'appstore|facebook|pg-2026-12-1040|', count: 1 }, { key: 'play|meta|1024|ios', count: 50 }];
		const day = { visits: [{ key: VISIT, count: 1 }], taps: [] };
		expect(postRows({ all: { visits, taps }, week: { visits, taps }, today: day })).toEqual([
			{ network: 'linkedin', campaign: 'pg-2026-12-chiffres', all: { visits: 9, play: 3, appstore: 0 }, week: { visits: 9, play: 3, appstore: 0 }, today: { visits: 1, play: 0, appstore: 0 } },
			{ network: 'facebook', campaign: 'pg-2026-12-1040', all: { visits: 7, play: 0, appstore: 1 }, week: { visits: 7, play: 0, appstore: 1 }, today: { visits: 0, play: 0, appstore: 0 } },
		]);
	});

	it('leaves out a paid campaign bought on a network, once it is listed', () => {
		const paid = [{ source: 'facebook', campaign: 'pg-ads' }] as never;
		const all = { visits: [{ key: 'facebook|pg-ads|video', count: 90 }, { key: 'facebook|pg-page|', count: 1 }], taps: [] };
		expect(postRows({ all, week: all, today: all }, paid).map((r) => r.campaign)).toEqual(['pg-page']);
	});

	it('puts the names nobody of ours wrote in one line, whatever a link says', () => {
		const all = { visits: [{ key: 'facebook|pg-page|', count: 1 }, { key: 'facebook|ring 06 12 34 56 78|', count: 2 }, { key: 'facebook|jean.dupont@mail.fr|', count: 3 }, { key: 'facebook||', count: 4 }], taps: [{ key: `play|facebook|${'x'.repeat(200)}|`, count: 5 }] };
		expect(postRows({ all, week: all, today: all }).map((r) => [r.campaign, r.all])).toEqual([['', { visits: 9, play: 5, appstore: 0 }], ['pg-page', { visits: 1, play: 0, appstore: 0 }]]);
	});

	it('reads the whole time, 7 Paris days and today, and says which one Umami refused', async () => {
		const calls: [string, number, number][] = [];
		const now = Date.parse('2026-12-28T10:00:00Z');
		const r = await readPosts(async (event: string, property: string, startAt: number, endAt: number) => {
			calls.push([`${event}.${property}`, startAt, endAt]);
			if (event === 'store_click' && startAt === parisMidnight('2026-12-28')) throw new Error('500');
			return event === 'campaign_visit' ? [{ key: VISIT!, count: 2 }] : [];
		}, now);
		expect(calls.filter(([e]) => e === 'campaign_visit.ad').map(([, s, e]) => [s, e])).toEqual(['2026-12-04', '2026-12-22', '2026-12-28'].map((d) => [parisMidnight(d), now - 1]));
		expect(calls.filter(([e]) => e === 'store_click.tap')).toHaveLength(3);
		expect(r).toMatchObject({ since: '2026-12-04', unread: ['today'], errors: ['posts, store_click today: 500'] });
		expect(r.rows).toEqual([{ network: 'linkedin', campaign: 'pg-2026-12-chiffres', all: { visits: 2, play: 0, appstore: 0 }, week: { visits: 2, play: 0, appstore: 0 }, today: null }]);
	});

	it('comes with the campaigns through stats-admin', async () => {
		const fetchFn = (async (url: string) => {
			const u = String(url);
			const body = u.endsWith('/auth/login') ? { token: 't' } : u.includes('/websites?') ? [] : u.includes('event=campaign_visit') ? [{ value: VISIT, total: 4 }] : u.includes('propertyName=tap') ? [{ value: TAP, total: 1 }] : [];
			return new Response(JSON.stringify(body), { status: 200 });
		}) as typeof fetch;
		const handler = statsHandler({
			env: { UMAMI_URL: 'https://stats.example', UMAMI_USER: 'u', UMAMI_PASSWORD: 'p', PROMO_ADMIN_USER_ID: 'x' }, isAdmin: async () => true,
			cache: { get: () => null, put: () => undefined }, fetch: fetchFn, now: () => new Date('2026-12-28T10:00:00Z'),
		} as never);
		const body = await (await handler(new Request('http://x/', { method: 'POST', body: JSON.stringify({ action: 'campaigns' }) }))).json();
		expect(body.posts).toEqual({ since: '2026-12-04', unread: [], rows: [{ network: 'linkedin', campaign: 'pg-2026-12-chiffres', all: { visits: 4, play: 1, appstore: 0 }, week: { visits: 4, play: 1, appstore: 0 }, today: { visits: 4, play: 1, appstore: 0 } }] });
		expect(body.campaigns).toHaveLength(1);
	});

	it('names a post from its link', () => {
		expect(postName('pg-2026-12-chiffres')).toEqual({ name: 'Pétanque Game, chiffres', when: 'déc. 2026' });
		expect(postName('pg-2026-12-chiffres-en')).toEqual({ name: 'Pétanque Game, chiffres (anglais)', when: 'déc. 2026' });
		expect(postName('nino-2027-01-1026')).toEqual({ name: 'Nino Rush, version 1.0.26', when: 'janv. 2027' });
		expect(postName('1028')).toEqual({ name: 'Version 1.0.28', when: '' });
		expect(postName('pg-groupes-petanque')).toEqual({ name: 'Groupes Facebook de pétanque', when: '' });
		expect(postName('un-autre')).toEqual({ name: 'un-autre', when: '' });
		expect(postName('pg-2026-13-x')).toEqual({ name: 'pg-2026-13-x', when: '' });
		for (const odd of ['__proto__', 'constructor', 'toString', 'constructor-2026-12-x']) expect(postName(odd)).toEqual({ name: odd, when: '' });
		expect(postName('')).toEqual({ name: 'Liens sans nom de post connu', when: '' });
	});

	it('always shows LinkedIn and Facebook, another network once it brought a click', () => {
		const n = (visits: number, play = 0) => ({ visits, play, appstore: 0 });
		const rows = [{ network: 'linkedin', campaign: 'a', all: n(5, 1), week: n(2), today: n(0) }, { network: 'linkedin', campaign: 'b', all: n(3, 1), week: n(3), today: n(1) }, { network: 'tiktok', campaign: 'c', all: n(1), week: null, today: n(0) }];
		expect(postTotals(rows)).toEqual([{ network: 'linkedin', clicks: 8, week: 5, taps: 2 }, { network: 'facebook', clicks: 0, week: 0, taps: 0 }, { network: 'tiktok', clicks: 1, week: null, taps: 0 }]);
	});

	it('says unknown, never zero, for a span nobody could read', async () => {
		const none = await readPosts(async () => { throw new Error('500'); }, Date.parse('2026-12-28T10:00:00Z'));
		expect(none).toMatchObject({ rows: [], unread: ['all', 'week', 'today'] });
		expect(postTotals(none.rows, none.unread)).toEqual(['linkedin', 'facebook'].map((network) => ({ network, clicks: null, week: null, taps: null })));
		expect(postTotals([], ['all'])[1]).toEqual({ network: 'facebook', clicks: null, week: 0, taps: null });
	});

	it('tells no click from no answer, a copy from before the page knew the difference included', () => {
		expect([postsEmpty({ since: '2026-12-04', rows: [], unread: [] }), postsEmpty({ since: '2026-12-04', rows: [] } as never)]).toEqual(["Aucun clic compté pour l'instant.", "Aucun clic compté pour l'instant."]);
		expect(postsEmpty({ since: '2026-12-04', rows: [], unread: ['all'] })).toMatch(/réessaie/);
	});

	it('names its days from the day of the reading, an old copy included', () => {
		const now = new Date('2026-12-28T23:30:00Z');
		expect(postDays('2026-12-28T23:05:00Z', now)).toEqual({ today: "Aujourd'hui", week: 'ces 7 jours' });
		expect(postDays('2026-12-28T22:50:00Z', now)).toEqual({ today: 'Le 28 déc.', week: "les 7 jours jusqu'au 28 déc." });
	});
});
