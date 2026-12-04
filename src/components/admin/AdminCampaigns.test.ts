import { describe, expect, it } from 'vitest';
import { campaignTile } from './AdminCampaigns';
import type { CampaignStats } from '../../lib/statsAdmin';

const day = (d: string, play: number, appstore: number, players: { android: number; ios: number } | null) => ({
	day: d, visits: { android: 20, ios: 5, other: 0 }, taps: { play, appstore }, tapsByAd: {}, spend: 5, read: true, players,
});
const campaign = (over: Partial<CampaignStats>): CampaignStats => ({
	id: 'meta-1024', name: 'Meta • Pétanque Game', campaign: '1024', start: '2026-12-04', end: '2026-12-18', dailySpend: 5, budget: 75,
	currency: 'EUR', ads: ['android', 'ios'], days: [], playersBefore: null, ...over,
} as unknown as CampaignStats);
const plain = (lines: string[]) => lines.map((l) => l.replace(/\s/g, ' '));

describe('the campaigns tile of the admin home', () => {
	it("shows the latest campaign's taps and key figures", () => {
		const t = campaignTile([
			campaign({ id: 'old', start: '2026-10-01', end: '2026-10-02', days: [day('2026-10-01', 1, 0, null)] as never }),
			campaign({ days: [day('2026-12-04', 10, 3, { android: 6, ios: 2 }), day('2026-12-05', 2, 0, { android: 4, ios: 0 })] as never, playersBefore: { android: 3, ios: 1.5 } }),
		])!;
		expect([t.taps, t.figure]).toEqual([15, '15']);
		expect(plain(t.lines)).toEqual([
			'appuis sur un store',
			'50 visites de la pub, 30 % ont appuyé',
			'0,67 € par appui · 10 € sur 75 €',
			'nouveaux joueurs : 6 par jour, contre 4,5 avant',
			'Meta • Pétanque Game, jour 2 sur 15',
		]);
	});

	it('says nothing before a campaign starts', () => {
		expect(campaignTile([campaign({})])).toBeNull();
	});
});
