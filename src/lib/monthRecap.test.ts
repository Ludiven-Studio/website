// The recap's sums on the made-up December of the admin mock: what is compared, what is provisional, what has no figure.
import { describe, expect, it } from 'vitest';
import { RECAP_NOW, MONTH, recapAnswer } from '../../scripts/admin-mock-month.mjs';
import { incompleteLine, bestDay, change, dayName, daysOf, finishedMonths, monthFrom, monthMoney, monthReviews, monthTile, ofMonth, otherGiven, recapApps, recapTotals, shiftMonth, totalLines } from './monthRecap';
import type { MonthFigures, Reviews } from './statsAdmin';

const NOW = new Date(RECAP_NOW), F = MONTH() as MonthFigures, REV = recapAnswer('reviews') as Reviews;
const sources = () => structuredClone({ revenue: recapAnswer('revenue'), orders: recapAnswer('orders'), apple: recapAnswer('appstore'), rates: recapAnswer('rates') }) as Parameters<typeof monthMoney>[1];
const apps = (figures: MonthFigures | null = F) => recapApps({ month: '2026-12', figures, money: monthMoney('2026-12', sources(), NOW), reviews: REV, ratings: REV.apps });
const of = (key: string, list = apps()) => list.find((a) => a.key === key)!;

describe('the months', () => {
	it('offers the months over, from November 2026, on the Paris clock', () => {
		expect(finishedMonths(NOW)).toEqual(['2026-12', '2026-11']);
		expect(finishedMonths(new Date('2026-12-31T22:59:00Z'))).toEqual(['2026-11']);
		expect(finishedMonths(new Date('2026-12-31T23:01:00Z'))[0]).toBe('2026-12');
		expect(finishedMonths(new Date('2027-09-02T10:00:00Z'))).toHaveLength(5);
		expect(finishedMonths(new Date('2026-11-23T10:00:00Z'))).toEqual([]);
	});
	it('takes a month from the address only when it is one of them', () => {
		expect(monthFrom('?mois=2026-11', NOW)).toBe('2026-11');
		for (const q of ['', '?mois=2027-01', '?mois=<b>']) expect(monthFrom(q, NOW)).toBe('2026-12');
	});
	it('writes them in French', () => {
		expect([ofMonth('2026-12'), ofMonth('2027-04', false), ofMonth('2027-08', false), dayName('2026-12-01'), dayName('2026-12-11')]).toEqual(['de décembre 2026', "d'avril", "d'août", '1er déc.', '11 déc.']);
		expect([daysOf('2027-02').length, shiftMonth('2027-01', -1)]).toEqual([28, '2026-12']);
	});
});

describe('the money', () => {
	it('adds the ads and the purchases, the month before at the same rates', () => {
		const m = monthMoney('2026-12', sources(), NOW);
		expect(m.now.total).toBeCloseTo(m.now.ads! + m.now.buys!, 2);
		expect(m.now.total).toBeCloseTo([...m.now.apps.values()].reduce((n, a) => n + a.ads + a.buys, 0), 1);
		expect(m.now.total!).toBeGreaterThan(m.before!.total!);
		expect([...m.now.adsByDay.get('petanque-game')!.keys()].sort()).toEqual(daysOf('2026-12'));
		expect(m.missing).toEqual([]);
	});
	it('stays provisional until the stores have closed the month', () => {
		expect(monthMoney('2026-12', sources(), NOW).provisional).toHaveLength(2);
		const s = sources();
		s.orders!.earnings = s.orders!.months!.map((x) => ({ ...s.orders!.earnings![0], month: x.month, app: x.app, package: x.package }));
		expect(monthMoney('2026-12', s, new Date('2027-01-20T10:00:00Z')).provisional).toEqual([]);
	});
	it('gives no amount for a source that did not answer, never 0', () => {
		const m = monthMoney('2026-12', { ...sources(), revenue: null }, NOW);
		expect(m.now.ads).toBeNull();
		expect(m).toMatchObject({ missing: ['la publicité'], partial: true });
		const list = recapApps({ month: '2026-12', figures: F, money: m, reviews: REV, ratings: null });
		expect(of('petanque-game', list).money!.before).toBeNull();
		expect(monthMoney('2026-12', { ...sources(), revenue: null, orders: null, apple: null }, NOW).now.total).toBeNull();
	});
	it('names the days the App Store did not give, and keeps the others', () => {
		const s = sources(), whole = monthMoney('2026-12', s, NOW);
		s.apple!.errors = ['2026-12-31 : 500', '2026-11 : 500', '2026-09-02 : 500'];
		const m = monthMoney('2026-12', s, NOW);
		expect([m.missing, m.partial, m.now.total]).toEqual([["l'App Store (novembre, 31 déc.)"], true, whole.now.total]);
		s.apple!.errors = ['2026-09-02 : 500'];
		expect(monthMoney('2026-12', s, NOW).partial).toBe(false);
	});
	it('says a currency without a rate, and since when the ads are kept', () => {
		const s = sources();
		s.rates = null;
		expect(monthMoney('2026-12', s, NOW).now.ads).toBeNull();
		const late = sources();
		late.revenue!.historyFrom = '2026-11-10';
		expect(monthMoney('2026-12', late, NOW)).toMatchObject({ now: { adsFrom: null }, before: { adsFrom: '2026-11-10' } });
	});
	it('names what the sums lack: a source, or a currency without a rate', () => {
		expect(incompleteLine({ missing: ['la publicité', "l'App Store"], unconverted: [] })).toBe("pas lu : la publicité, l'App Store");
		expect(incompleteLine({ missing: [], unconverted: ['DZD'] })).toBe('sans taux de change : DZD');
	});
	it('compares November 2026 with nothing', () => expect(monthMoney('2026-11', sources(), NOW).before).toBeNull());
});

describe('each app', () => {
	it('compares visitors over 28 days on both sides only', () => {
		expect(of('petanque-game')).toMatchObject({ visitors: { value: 1480, given: null }, visitors28: { value: 1390, before: 1120 } });
		expect(of('dragon-gems').visitors28).toBeNull();
	});
	it('takes the visitors read elsewhere when its own reading has none, with their source', () => {
		const f = structuredClone(F);
		f.apps.find((a) => a.name === 'Pétanque Game')!.visitors = null;
		const row = { app: 'petanque-game', key: 'visitors', label: '', value: 1500, from: '2026-12-01', to: '2026-12-31', source: 'Umami', readAt: '2027-01-04' };
		f.given.push(row);
		expect(of('petanque-game', apps(f)).visitors).toEqual({ value: 1500, given: row });
	});
	it('compares new players by day, from the first day counted', () => {
		expect(of('petanque-game').fresh!.before).toMatchObject({ from: '2026-11-02' });
		expect(of('petanque-game').fresh!.before!.perDay).toBeCloseTo(of('petanque-game').fresh!.before!.total / 29);
		for (const late of ['petanque-meet', 'dragon-gems']) expect(of(late).fresh!.before).toBeNull();
	});
	it('keeps the site, and shows the money without the month’s reading', () => {
		expect(of('site').stats).toMatchObject({ website: true, views: 4870 });
		const bare = apps(null);
		expect(of('petanque-game', bare)).toMatchObject({ visitors: null, fresh: null, games: null });
		expect(of('petanque-game', bare).money!.now).toBeGreaterThan(0);
	});
	it('adds games without the scans, and compares like with like', () => {
		const t = recapTotals(apps());
		expect(t.games).toBe(['petanque-game', 'dragon-gems', 'petanque-meet'].reduce((n, k) => n + of(k).games!.total, 0));
		expect(t.gamesBefore).toBeNull();
		expect(t.freshPerDay).toMatchObject({ all: false });
		expect(recapTotals(apps(null))).toEqual({ fresh: null, freshPerDay: null, games: null, gamesBefore: null });
	});
	it('counts the reviews written in the month, and says when the list stops short', () => {
		expect(monthReviews(REV, '2026-12')).toEqual({ count: 5, average: 4.2, low: 1, cut: false });
		expect(monthReviews(REV, '2026-12', 'petanque-game')).toMatchObject({ count: 3 });
		const full = { ...REV, reviews: Array.from({ length: 300 }, () => ({ ...REV.reviews[0], at: '2026-12-20T10:00:00Z' })) };
		expect(monthReviews(full, '2026-12').cut).toBe(true);
	});
});

describe('the rest', () => {
	it('dates a count that began during the month, and leaves the month before without a figure', () => {
		const lines = totalLines(F);
		expect(lines.find((l) => l.what === 'rated_won')).toMatchObject({ from: '2026-12-16', before: null });
		expect(lines.find((l) => l.what === 'accounts_new')).toMatchObject({ from: null, before: null });
		expect(lines.some((l) => l.what === 'async_begun')).toBe(false);
		expect(totalLines({ ...F, totals: null })).toEqual([]);
		expect(otherGiven(F).map((g) => g.key)).toEqual(['searches']);
	});
	it('gives a change only on a base worth it', () => {
		expect([change(150, 100), change(97, 100), change(100, 100), change(5, 2), change(5, null)].map((x) => x?.replace(/\s/g, ' ') ?? null)).toEqual(['+50 %', '−3 %', 'pareil', null, null]);
	});
	it('finds the best day over several apps', () => {
		expect(bestDay([{ a: 2, b: 3 }, undefined, { a: 2 }])).toEqual({ day: 'a', count: 4 });
		expect(bestDay([undefined])).toBeNull();
	});
	it('warns on the home tile while the month can still be read', () => {
		expect(monthTile('2026-12', null, NOW)).toEqual({ figure: 'Décembre', lines: ['revenus et avis du mois'] });
		expect(monthTile('2026-12', { ...F, apps: [], db: [], complete: false }, NOW).lines).toEqual(['à ouvrir avant le 5 janv. au soir']);
		expect(monthTile('2026-12', F, NOW).lines.join()).toMatch(/nouveaux joueurs,.* parties$/);
	});
});
