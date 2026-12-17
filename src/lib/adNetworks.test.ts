import { describe, expect, it } from 'vitest';
import { dailyByNetwork, extraAdDay, isUnityAds, networkColor, networkGroup, networkLabel, networkSplit, settledRevenue, unityShare } from './adNetworks';
import { revenueSummary } from '../../supabase/functions/_shared/statsAdmin.mjs';

const net = (network: string, month: number, last30 = month) => ({ network, name: network, month, last30 });

describe('Unity Ads in the revenue report', () => {
	it.each(['unityAds', 'UnityAds', 'Unity Ads', 'unity', 'Unity Ads Bidding', 'unity_ads', 'UNITY-ADS', 'Unity Ads - rewarded'])('counts « %s » as Unity Ads', (spelling) => {
		expect(isUnityAds(net(spelling, 1))).toBe(true);
	});

	it.each(['ironSource', 'ironSourceExchange', 'meta', 'googleAdMob', '?'])('leaves « %s » out', (spelling) => {
		expect(isUnityAds(net(spelling, 1))).toBe(false);
	});

	it('adds up every Unity spelling, per period, and has no share without a split', () => {
		const networks = [net('unityAds', 1.2, 1.3), net('Unity Ads Bidding', 0.65, 0.7), net('ironSource', 0.1)];
		expect(unityShare(networks, 'month')).toBe(1.85);
		expect(unityShare(networks, 'last30')).toBe(2);
		expect(unityShare(undefined, 'month')).toBeNull();
	});

	it('finds Unity whatever field LevelPlay names the network in', () => {
		const now = new Date('2026-11-23T15:00:00Z');
		for (const field of ['networkName', 'adNetwork', 'network', 'adSource', 'adSourceName', 'providerName', 'instanceName']) {
			const r = revenueSummary([{ date: '2026-11-20', appName: 'Pétanque Game', [field]: 'Unity Ads', revenue: 1.5 }], now);
			expect(unityShare(r.total.networks, 'month')).toBe(1.5);
		}
	});

	it('names the report fields, so a network field under another name shows', () => {
		const r = revenueSummary([{ date: '2026-11-20', appName: 'Nino Rush', mediationNetwork: 'unityAds', revenue: 1 }], new Date('2026-11-23T15:00:00Z'));
		expect(r.fields).toEqual(['appName', 'date', 'mediationNetwork', 'revenue']);
		expect(r.total.networks).toEqual([{ network: '?', name: '?', month: 1, last30: 1 }]);
	});

	it('splits a period per network, spellings merged, largest first, with percents (16-12-2026)', () => {
		const networks = [net('unityAds', 60, 62), net('UnityAds Bidding', 2, 2), net('googleAdMob', 30, 31), net('ironSource', 8, 0), net('?', 0, 5)];
		expect(networkSplit(networks, 'month')).toEqual([
			{ name: 'Unity Ads', amount: 62, percent: 62 }, { name: 'AdMob', amount: 30, percent: 30 }, { name: 'ironSource', amount: 8, percent: 8 },
		]);
		expect(networkSplit(networks, 'last30')?.map((p) => p.name)).toEqual(['Unity Ads', 'AdMob', 'autre']);
		expect(networkSplit(undefined, 'month')).toBeNull();
		expect(networkSplit([net('unityAds', 0)], 'month')).toEqual([]);
	});

	it('labels a network with its raw LevelPlay spelling', () => {
		expect(networkLabel({ network: 'unityAds' })).toBe('unityAds');
		expect(networkLabel({ network: 'Unity Ads Bidding' })).toBe('Unity Ads Bidding');
		expect(networkLabel({ network: '?' })).toBe('sans régie dans le relevé');
	});
});

describe('ad revenue per day and network', () => {
	const NOW = new Date('2026-12-17T10:00:00Z');
	const rows = [
		{ date: '2026-12-16', appName: 'Dragon Gems (Android)', adNetwork: 'AdMob', revenue: 1.2, impressions: 10 },
		{ date: '2026-12-16', appName: 'Dragon Gems (iOS)', adNetwork: 'unityAds', revenue: 0.5, impressions: 5 },
		{ date: '2026-12-16', appName: 'Dragon Gems (iOS)', adNetwork: 'UnityAds Bidding', revenue: 0.25, impressions: 2 },
		{ date: '2026-12-15', appName: 'Dragon Gems (Android)', revenue: 0.4, impressions: 3 },
	];

	it('keeps each day split by network key, and leaves empty days bare', () => {
		const app = revenueSummary(rows, NOW).apps[0];
		expect(app.days.find((d) => d.date === '2026-12-16')).toEqual({ date: '2026-12-16', revenue: 1.95, networks: { AdMob: 1.2, unityAds: 0.5, 'UnityAds Bidding': 0.25 } });
		expect(app.days.find((d) => d.date === '2026-12-15')?.networks).toEqual({ '?': 0.4 });
		expect(app.days.find((d) => d.date === '2026-12-14')).toEqual({ date: '2026-12-14', revenue: 0 });
	});

	it('groups the spellings per day, largest first', () => {
		const split = dailyByNetwork(revenueSummary(rows, NOW).apps[0].days)!;
		expect(split.map((g) => g.name)).toEqual(['AdMob', 'Unity Ads', 'autre']);
		expect(split[1].byDay.get('2026-12-16')).toBe(0.75);
		expect(split[2].byDay.get('2026-12-15')).toBe(0.4);
		expect(networkGroup('ironSourceExchange')).toBe('ironSource Ads');
	});

	it('gives null for a report cached before the split', () => {
		expect(dailyByNetwork([{ date: '2026-12-16' }])).toBeNull();
	});
});

describe('ad revenue edge cases (17-12-2026)', () => {
	it('keeps a paid day without its split in the bars, under « autre »', () => {
		const split = dailyByNetwork([{ date: '2026-12-15', revenue: 5 }, { date: '2026-12-16', revenue: 3, networks: { AdMob: 3 } }])!;
		expect(split.map((g) => [g.name, Object.fromEntries(g.byDay)])).toEqual([['autre', { '2026-12-15': 5 }], ['AdMob', { '2026-12-16': 3 }]]);
	});

	it('gives a network the same colour on every card, whatever its rank', () => {
		expect(networkColor('AdMob')).toBe('#3f7fd0');
		const a = ['Meta', 'AppLovin', 'Mintegral', 'Pangle'].map(networkColor);
		const b = ['Pangle', 'Mintegral', 'AppLovin', 'Meta'].map(networkColor).reverse();
		expect(a).toEqual(b);
	});

	it('stops the ad totals at yesterday, network split included, and keeps the days for the chart', () => {
		const NOW = new Date('2026-12-17T10:00:00Z');
		const rows = [
			{ date: '2026-12-16', appName: 'Nino Rush', adNetwork: 'unityAds', revenue: 10 },
			{ date: '2026-12-17', appName: 'Nino Rush', adNetwork: 'AdMob', revenue: 3 },
			{ date: '2026-12-16', appName: 'Dragon Gems', adNetwork: 'AdMob', revenue: 2 },
		];
		const r = settledRevenue(revenueSummary(rows, NOW));
		expect([r.total.month, r.total.last30]).toEqual([12, 12]);
		expect(r.total.networks?.map((n) => [n.network, n.month, n.last30])).toEqual([['unityAds', 10, 10], ['AdMob', 2, 2]]);
		const nino = r.apps.find((a) => a.name === 'Nino Rush')!;
		expect([nino.month, nino.last30]).toEqual([10, 10]);
		expect(networkSplit(nino.networks, 'last30')).toEqual([{ name: 'Unity Ads', amount: 10, percent: 100 }]);
		expect(nino.days.at(-1)).toMatchObject({ date: '2026-12-17', revenue: 3 });
		// An app with nothing today is left as it is.
		expect(r.apps.find((a) => a.name === 'Dragon Gems')?.last30).toBe(2);
	});

	it('makes the 30 days whole: the kept day before the report comes in, today goes out', () => {
		const NOW = new Date('2026-12-17T10:00:00Z');
		const rows = [
			{ date: '2026-11-18', appName: 'Nino Rush', adNetwork: 'unityAds', revenue: 1 },
			{ date: '2026-12-16', appName: 'Nino Rush', adNetwork: 'unityAds', revenue: 10 },
			{ date: '2026-12-17', appName: 'Nino Rush', adNetwork: 'unityAds', revenue: 3 },
		];
		const rev = { ...revenueSummary(rows, NOW), older: [{ date: '2026-11-17', name: 'Nino Rush', revenue: 2, networks: { AdMob: 2 } }], historyFrom: '2026-11-01' };
		expect(extraAdDay(rev)).toBe('2026-11-17');
		const r = settledRevenue(rev);
		expect(r.from).toBe('2026-11-17');
		expect([r.total.last30, r.apps[0].last30, r.total.month]).toEqual([13, 13, 10]);
		expect(r.total.networks?.map((n) => [n.network, n.last30])).toEqual([['unityAds', 11], ['AdMob', 2]]);
		// Kept days that do not reach that far: 29 whole days, and `from` says so.
		const short = settledRevenue({ ...rev, historyFrom: '2026-11-18' });
		expect([short.from, short.total.last30]).toEqual(['2026-11-18', 11]);
		// A kept day written « NinoRush » is the same app as « Nino Rush » (the server merges names this way).
		const renamed = settledRevenue({ ...rev, older: [{ ...rev.older[0], name: 'NinoRush' }] });
		expect(renamed.apps[0].last30).toBe(13);
	});

	it('shows no network split when today was paid without one (a copy cached before the split)', () => {
		const NOW = new Date('2026-12-17T10:00:00Z');
		const rev = revenueSummary([{ date: '2026-12-17', appName: 'Nino Rush', adNetwork: 'AdMob', revenue: 4 }, { date: '2026-12-16', appName: 'Nino Rush', adNetwork: 'AdMob', revenue: 6 }], NOW);
		const old = { ...rev, total: { ...rev.total, days: rev.total.days.map(({ networks: _n, ...d }) => d) } };
		expect(settledRevenue(old).total.networks).toBeUndefined();
		// Even when today's net is nothing (+5 one network, -5 another): the old copy's split is still today's too.
		const zero = { ...old, total: { ...old.total, days: old.total.days.map((d) => (d.date === '2026-12-17' ? { ...d, revenue: 0 } : d)) } };
		expect(settledRevenue(zero).total.networks).toBeUndefined();
		expect(settledRevenue(old).total.last30).toBe(6);
	});
});
