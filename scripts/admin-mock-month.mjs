// Made-up answers for /admin/mois/, in January 2027: no real figure in here. December's are drawn from formulas.
import { revenueSummary } from '../supabase/functions/_shared/statsAdmin.mjs';
import { monthAnswer, monthRange } from '../supabase/functions/_shared/months.mjs';
import { SITE_WEBSITE_ID } from '../supabase/functions/_shared/campaigns.mjs';

export const RECAP_NOW = Date.parse('2027-01-04T10:00:00Z');
const ago = (h) => new Date(RECAP_NOW - h * 3_600_000).toISOString();
const r = monthRange('2026-12');
const days = (month, n) => Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
const DEC = days('2026-12', 31), NOV = days('2026-11', 30);
const over = (list, f) => Object.fromEntries(list.map((d, i) => [d, Math.round(f(i))]).filter(([, n]) => n > 0));
const wave = (base, grow = 0) => (i) => base * (1 + grow * i) * (0.75 + ((i * 7) % 9) / 16);
const site = (name, domain, done) => ({ name, domain, done: { events: [], ...done } });
const apps = (k) => ({
	pg: site('Pétanque Game', 'com.ludivenstudio.petanquegame', {
		visits: { visitors: 1480, visits: 5210 }, visits28: { visitors: Math.round(1390 * k), visits: 4900 },
		first: { ...over(NOV.slice(1), wave(14)), ...over(DEC, wave(22, 0.03)) },
		'solo match_end free': over(DEC, wave(160 * k, 0.02)), 'duel online': over(DEC, wave(48 * k, 0.03)), 'duel duel_wifi': over(DEC, wave(4)),
		versions: [{ key: '1.0.38', count: 900 }, { key: '1.0.39', count: 2100 }, { key: '1.0.40', count: 3400 }], versions1: [{ key: '1.0.37', count: 40 }, { key: '1.0.38', count: 150 }],
	}),
	dg: site("Dragon's Gems", 'com.ludivenstudio.dragonsgems', {
		visits: { visitors: 310, visits: 900 }, visits28: { visitors: Math.round(290 * k), visits: 820 },
		first: { ...over(NOV.slice(10), wave(5)), ...over(DEC, wave(6)) }, 'solo level_end': over(DEC, wave(70 * k)),
		versions: [{ key: '1.5.0', count: 800 }], versions1: [{ key: '1.5.0', count: 30 }],
	}),
	meet: site('Pétanque Meet', 'com.ludivenstudio.petanquemeet', { visits: { visitors: 96, visits: 260 }, visits28: { visitors: 88, visits: 240 }, first: over(DEC, wave(2)) }),
	scan: site('Pétanque Scan', 'com.raphbenpro.petanquear', { visits: { visitors: 74, visits: 180 }, visits28: { visitors: 70, visits: 160 }, first: { ...over(NOV, wave(2)), ...over(DEC, wave(2)) }, scans: over(DEC, wave(9)) }),
	[SITE_WEBSITE_ID]: site('Ludiven Studio', 'www.ludiven-studio.fr', { visits: { visitors: 820, visits: 1300 }, visits28: { visitors: 760, visits: 1190 }, views: 4870 }),
});
const rated = (app, name, play, apple) => ({ app, name, stores: [{ app, store: 'appstore', live: true, average: apple[0], count: apple[1] }, { app, store: 'play', live: true, average: play[0], count: play[1] }] });
const RATED = [rated('petanque-game', 'Pétanque Game', [4.3, 61], [4.6, 9]), rated('dragon-gems', "Dragon's Gems", [4.5, 12], [5, 2]), rated('petanque-meet', 'Pétanque Meet', [4, 10], [null, 0]), rated('petanque-scan', 'Pétanque Scan', [4.6, 14], [5, 1])];
const perEur = { EUR: 1, USD: 1.05, CHF: 0.94, CAD: 1.47 };
const q = (key, group, label, value, limit, unit, more = {}) => ({ key, group, source: 'auto', label, stops: '', value, limit, unit, date: '2026-12-31', perDay: null, usedPct: (value / limit) * 100, fullBy: null, ...more });
const QUOTAS = { takenAt: '2026-12-31T02:40:00Z', counters: [
	q('server.disk_used_gb', 'server', 'Server disk used', 27, 32, 'GB', { perDay: 0.2, fullBy: '2027-01-26' }), q('server.mem_used_mb', 'server', 'Server memory used', 1900, 3800, 'MB'),
	q('supabase.db_mb', 'supabase', 'Supabase database', 80, 500, 'MB'), q('resend.emails_month', 'other', 'Resend emails', 240, 3000, ''),
] };
const state = {
	month: '2026-12', startedAt: ago(1), readAt: ago(0.9), complete: true, apps: apps(1), db: { 'petanque-meet': { count: 42, before: 35 } },
	near: { ratings: { at: '2026-12-31T19:10:00Z', apps: RATED }, quotas: { at: '2026-12-31T19:10:00Z', body: QUOTAS }, rates: { at: '2026-12-31T19:10:00Z', perEur } },
};
const totals = {
	rows: DEC.flatMap((day, i) => [{ day, what: 'accounts_new', n: 4 + (i % 5) }, ...(i >= 15 ? [{ day, what: 'rated_won', n: 20 + (i % 7) }] : []), ...(i >= 17 ? [{ day, what: 'accounts_deleted', n: i % 9 === 0 ? 1 : 0 }] : [])]),
	since: { accounts_new: '2026-11-05', rated_won: '2026-12-16', accounts_deleted: '2026-12-18' },
};
const given = [
	{ app: 'petanque-game', key: 'visitors28', label: 'visiteurs, 28 jours', value: 1120, from: '2026-11-03', to: '2026-11-30', source: 'Umami, lu sur le serveur', readAt: '2027-01-04' },
	{ app: null, key: 'searches', label: "Recherches d'adversaire", value: 2310, from: '2026-12-01', to: '2026-12-31', source: 'base du jeu en ligne', readAt: '2027-01-04' },
];
/** A whole December; `cut`: the reading stopped after its first app. */
export const MONTH = (cut = false) => ({
	...monthAnswer({
		state: cut ? { ...state, complete: false, apps: { pg: state.apps.pg } } : state, given: given.slice(1), givenBefore: given.slice(0, 1), before: null,
		now: new Date(RECAP_NOW), websiteId: SITE_WEBSITE_ID, pending: cut, error: cut ? "Dragon's Gems, visits: Umami refused (504)" : null,
	}),
	totals,
});

const AD_APPS = [['Pétanque Game', 1.4], ["Dragon's Gems", 0.5], ['Pétanque Meet', 0.15]];
const adRows = (list, k) => list.flatMap((date, i) => AD_APPS.map(([appName, base], j) => ({ date, appName, platform: 'Android', networkName: 'AdMob', adFormat: 'Interstitial', revenue: Math.round(k * base * (0.7 + ((i * 5 + j) % 8) / 10) * 100) / 100, impressions: 90 })));
const from30 = revenueSummary([], new Date(RECAP_NOW)).from;
const recent = adRows(DEC, 1.5);
const REVENUE = {
	...revenueSummary([...recent.filter((x) => x.date >= from30), ...adRows(days('2027-01', 3), 1.5)], new Date(RECAP_NOW)), cached: true, historyFrom: '2026-11-01',
	older: [...recent.filter((x) => x.date < from30), ...adRows(NOV, 0.9)].map((x) => ({ date: x.date, name: x.appName, revenue: x.revenue })),
};
const PACKAGE = { 'Pétanque Game': 'com.ludivenstudio.petanquegame', "Dragon's Gems": 'com.ludivenstudio.dragonsgems', 'Pétanque Scan': 'com.raphbenpro.petanquear' };
const sold = (month, app, orders, charged) => ({ month, app, package: PACKAGE[app], currency: 'EUR', orders, price: Math.round((charged / 1.2) * 100) / 100, charged });
const paid = (m) => ({ month: m.month, package: m.package, app: m.app, currency: 'EUR', charges: m.orders, charge: m.charged, tax: Math.round((m.price - m.charged) * 100) / 100, fee: -Math.round(m.price * 15) / 100, net: Math.round(m.price * 85) / 100 });
const PLAY = [sold('2026-11', 'Pétanque Game', 8, 31.92), sold('2026-11', "Dragon's Gems", 2, 9.48), sold('2026-12', 'Pétanque Game', 14, 62.86), sold('2026-12', 'Pétanque Scan', 1, 9.99)];
const ORDERS = { generatedAt: ago(3), from: ago(720), orders: [], totals: [], errors: [], monthsFrom: '2026-08', months: PLAY, earnings: PLAY.filter((m) => m.month === '2026-11').map(paid), earningsStatus: 'ok', cut: { rate: 0.15, samples: 29 } };
const apple = (month, app, units, gross) => ({ month, app, units, proceeds: Math.round((gross / 1.2) * 85) / 100, currency: 'EUR', gross, grossCurrency: 'EUR' });
const APPSTORE = { generatedAt: ago(0.5), from: '2026-12-06', to: '2027-01-03', errors: [], cached: true, sales: [], monthsFrom: '2026-08', cut: { rate: 0.15, samples: 11 }, months: [apple('2026-11', 'Pétanque Game', 2, 7.98), apple('2026-12', 'Pétanque Game', 4, 19.96), apple('2026-12', "Dragon's Gems", 1, 6.99)] };
const review = (app, at, stars) => ({ app, store: 'play', stars, at: `${at}T15:00:00Z`, title: '', text: 'Avis inventé', lang: 'fr', version: '', reply: null, replyAt: null, link: 'https://play.google.com/' });
const REVIEWS = { generatedAt: ago(1), play: 'ok', cached: true, errors: [], applePages: [], apps: RATED.map((a) => ({ ...a, last30: { average: null, count: 0 } })),
	reviews: [review('petanque-game', '2026-12-28', 5), review('petanque-game', '2026-12-20', 2), review('dragon-gems', '2026-12-15', 4), review('petanque-game', '2026-12-09', 5), review('petanque-scan', '2026-12-03', 5), review('petanque-game', '2026-11-20', 3)] };

const ANSWERS = { month: MONTH(), revenue: REVENUE, orders: ORDERS, appstore: APPSTORE, rates: { generatedAt: ago(2), date: '2027-01-02', perEur, cached: true }, reviews: REVIEWS, quotas: { ...QUOTAS, takenAt: ago(7) } };
/** The page's answers; SNAP_OLD_FUNCTION: a function that does not know the months; SNAP_MONTH_CUT: a reading that stopped. */
export const recapAnswer = (action) => (action === 'month' && process.env.SNAP_OLD_FUNCTION ? undefined : action === 'month' && process.env.SNAP_MONTH_CUT ? MONTH(true) : ANSWERS[action]);
