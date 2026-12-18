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
			'appuis sur un store · depuis le 4 déc.',
			'~10 € dépensés · ~0,67 € par appui',
			'Meta • Pétanque Game, jour 2 sur 15',
		]);
		// Under « Détails ».
		expect(plain(t.more)).toEqual([
			'50 visites de la pub · 0,3 appui par visite',
			'~10 € : budget 5 €/j × 2 j sur 75 €, pas la facture Meta',
			"premières ouvertures de l'appli : 6 par jour depuis le 4 déc., contre 4,5 les 7 jours d'avant (pub ou non)",
		]);
	});

	it('counts taps per visit, which can pass one, and rounds large player counts', () => {
		const many = { android: 500, ios: 84 };
		const t = campaignTile([campaign({ days: [{ ...day('2026-12-04', 60, 15, many), visits: { android: 30, ios: 10, other: 0 } }] as never, playersBefore: { android: 200, ios: 38.9 } })])!;
		expect(plain(t.more)[0]).toBe('40 visites de la pub · 1,88 appui par visite');
		expect(plain(t.more)[2]).toBe("premières ouvertures de l'appli : 584 par jour depuis le 4 déc., contre 239 les 7 jours d'avant (pub ou non)");
		const t2 = campaignTile([campaign({ days: [{ ...day('2026-12-04', 90, 0, null), visits: { android: 40, ios: 0, other: 0 } }] as never })])!;
		expect(plain(t2.more)[0]).toBe('40 visites de la pub · 2,25 appuis par visite');
	});

	it('says nothing before a campaign starts', () => {
		expect(campaignTile([campaign({})])).toBeNull();
	});
});
