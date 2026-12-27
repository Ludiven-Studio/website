// Screenshots of the admin pages on mock data: a fake stats-admin on its own port, the dev server pointed at it
// (PUBLIC_STATS_ADMIN_URL, no sign-in), then desk and phone shots in both themes.
// node scripts/snap-admin.mjs --out shots/admin [--path /admin/stats/] [--port 4398]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';
import { revenueSummary } from '../supabase/functions/_shared/statsAdmin.mjs';
import { lastParisDays } from '../supabase/functions/_shared/gameDays.mjs';
import { CUPS, LEAGUE_PERIODS, leagueFigures } from '../supabase/functions/_shared/leagues.mjs';
import { projectStats } from '../supabase/functions/_shared/projectStats.mjs';
import { ordersByMonth } from '../supabase/functions/_shared/playSales.mjs';
import { CHART_COUNTRIES, GENRE_NAMES, RANK_APPS, RANK_WORDS } from '../supabase/functions/_shared/storeRanks.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 ? args[i + 1] : def;
};
const out = opt('out', 'shots/admin');
const port = Number(opt('port', 4398));
const paths = args.flatMap((a, i) => (a === '--path' ? [args[i + 1]] : []));
if (!paths.length) paths.push('/admin/stats/');
const views = opt('views', 'desk,desk-dark,phone,phone-dark').split(',');

const NOW = Date.parse('2026-11-23T10:00:00Z');
const ago = (h) => new Date(NOW - h * 3600_000).toISOString();
/** 28 Paris days of games; perGame: Umami's starts per game (the mock gives starts). */
// A world of `n` levels: winners fall a little each level, more at `dropAt`; `hardAt` loses 70 % of its tries.
const world = (mode, n, first, { dropAt = 0, hardAt = 0 } = {}) => {
	let won = first;
	const levels = Array.from({ length: n }, (_, i) => {
		const level = i + 1;
		if (i > 0) won = Math.round(won * (level === dropAt + 1 ? 0.55 : 0.965));
		const lost = Math.round(won * (level === hardAt ? 2.3 : 0.18 + ((level * 7) % 5) / 100));
		return { level, starts: won + lost + Math.round(won * 0.08), won, lost };
	});
	return { mode, starts: levels.reduce((t, l) => t + l.starts, 0), partial: false, ends: true, levels };
};
const gameDays = (f, perGame = 1) => lastParisDays(new Date(NOW)).map((d, i) => ({ day: d.day, games: f(i) / perGame, ...(perGame > 1 ? { starts: f(i) } : {}) }));
const stats = (visitors, visits) => ({ visitors, visits, pageviews: 0 });
const counts = (o) => Object.entries(o).map(([key, count]) => ({ key, count }));

function app(id, name, domain, [d1, d7, d28], extra) {
	return {
		id, name, domain,
		periods: { d1: stats(d1, Math.round(d1 * 1.6)), d7: stats(d7, Math.round(d7 * 2.1)), d28: stats(d28, Math.round(d28 * 2.6)), prev7: stats(Math.round(d7 * 0.88), Math.round(d7 * 1.9)) },
		events: counts(extra.events ?? {}), hosts: extra.hosts ?? null,
		purchases: { items: counts(extra.items ?? {}), results: counts(extra.results ?? {}), outcomes: extra.buyOut ?? null },
		signIn: { providers: counts(extra.providers ?? {}), results: counts(extra.signins ?? {}), outcomes: extra.signOut ?? null },
		ads: extra.ads ?? [],
		adStarts: extra.adStarts ?? null,
		coins: extra.coins ?? null,
		online: extra.online ?? null,
		gameDays: extra.gameDays ?? null,
		levels: extra.levels ?? null,
		versions: extra.versions ?? null,
		...(extra.paths ? { paths: extra.paths } : {}),
		consent: extra.consent ?? { answers: [], opens: [], platforms: null },
		errors: extra.errors ?? [],
	};
}
const ad = (id, show, tap) => ({ ad: id, show, tap, rate: show ? tap / show : null });
const oc = (key, ok, fail = 0, cancel = 0, later = 0, mixed = 0, again = 0) => ({ key, ok, fail, mixed, cancel, later, other: 0, again });
const outcomes = (split, failures = [], cancels = []) => ({ split, failures, cancels, read: 0, total: 0, partial: false });
const fail = (key, reason, platform, build, count, version = '1.0.16', outcome = 'fail') => ({ key, outcome, reason, platform, build, version, count });
const split = (platform, visitors, answers, opens = {}) => ({ platform, visitors, answers: counts(answers), opens: counts(opens) });
const consent = (platforms, all) => ({
	answers: counts(all ?? platforms.reduce((o, p) => { for (const c of p.answers) o[c.key] = (o[c.key] ?? 0) + c.count; return o; }, {})),
	opens: counts(platforms.reduce((o, p) => { for (const c of p.opens) o[c.key] = (o[c.key] ?? 0) + c.count; return o; }, {})),
	platforms: all ? null : platforms,
});

const OVERVIEW = {
	generatedAt: ago(0.1), cached: true,
	apps: [
		app('site', 'Ludiven Studio', 'www.ludiven-studio.fr', [410, 2380, 8120], {
			paths: counts({
				'/jeux/sudoku/': 640, '/jeux/': 520, '/jeux/2048/': 410, '/jeux/petanque/': 380, '/en/jeux/': 0, '/jeux/defi/': 260,
				'/petanque-game/telecharger/': 590, '/petanque-game/': 240, '/petanque/': 120, '/de/petanque-scanner/': 45, '/rencontres/': 160,
				'/': 450, '/about/': 60, '/mentions-legales/': 12,
				'/prestations/': 85, '/services/': 70, '/en/services/': 30, '/contact/': 40,
				'/work/': 55, '/work/petanque-meet/': 38, '/en/work/axon/': 9, '/prefab-fusion/': 22,
			}),
		}),
		app('pg', 'Pétanque Game', 'com.ludivenstudio.petanquegame', [182, 640, 1204], {
			online: { versions: counts({ '1.0.24': 46, '1.0.23': 118, '1.0.21': 64, '1.0.18': 12 }), total: 262 },
			gameDays: { source: 'umami', modes: [{ mode: 'online', startsPerGame: 2 }], days: gameDays((i) => 2 * (3 + ((i * 7) % 9) + (i > 19 ? 5 : 0)), 2) },
			versions: {
				days: 28, allBuilds: false,
				total: counts({ '1.0.24': 2140, '1.0.23': 610, '1.0.21': 180, '1.0.18': 64, '1.0.14': 22, '1.0.9': 9 }),
				platforms: [
					{ platform: 'android', versions: counts({ '1.0.24': 1610, '1.0.23': 520, '1.0.21': 150, '1.0.18': 50, '1.0.14': 22, '1.0.9': 9 }) },
					{ platform: 'ios', versions: counts({ '1.0.24': 530, '1.0.23': 90, '1.0.21': 30, '1.0.18': 14 }) },
				],
			},
			adStarts: { formats: counts({ rewarded: 1860, interstitial: 420, banner: 310 }), sources: counts({ network: 2410, house: 180 }) },
			coins: {
				balance: counts({ '0-99': 210, '100-499': 340, '500-1999': 180, '2000-4999': 60, '5000+': 25 }),
				matchEnd: counts({ '0-99': 120, '100-299': 260, '300-999': 410, '1000-2999': 150, '3000+': 40 }),
				short: { items: counts({ coins_m: 34, wardrobe: 21, full: 9 }), offer: counts({ yes: 41, no: 23 }) },
				challenges: { total: 18600, n: 124 },
				prizes: { total: 10500, n: 70 },
			},
			hosts: [{ host: 'com.ludivenstudio.petanquegame', visitors: 1180, test: false }, { host: 'com.ludivenstudio.petanquegame.dev', visitors: 24, test: true }],
			items: { coins2: 14, no_ads: 9, coins1: 6, coins3: 3 }, results: { ok: 21, cancel: 9, fail: 2 },
			providers: { google: 1290, apple: 48 }, signins: { ok: 597, cancel: 7, fail: 729, later: 5 },
			signOut: outcomes([oc('google', 571, 21, 2, 5, 691, 4), oc('apple', 26, 3, 5, 0, 14)], [
				fail('google', '', 'android', 'store', 663, '1.0.14', 'mixed'), fail('apple', '', 'ios', 'store', 14, '1.0.8', 'mixed'),
				fail('google', '', 'android', 'beta', 28, '1.0.14', 'mixed'), fail('google', 'native:12500', 'android', 'store', 12),
				fail('google', 'no_token', 'android', 'beta', 9, '1.0.17'), fail('apple', 'no_session', 'ios', 'store', 3),
			]),
			buyOut: outcomes([oc('coins2', 12, 0, 2), oc('no_ads', 5, 0, 3, 0, 1), oc('coins1', 3, 1, 2), oc('coins3', 1, 0, 2)], [fail('no_ads', '', 'android', 'store', 1, '1.0.14', 'mixed'), fail('coins1', 'pending', 'ios', 'store', 1, '1.0.18')], [
				fail('coins2', 'store_sheet', 'android', 'store', 1, '1.0.18', 'cancel'), fail('no_ads', 'usercancelled', 'android', 'store', 2, '1.0.17', 'cancel'),
				fail('coins1', 'our_wait', 'ios', 'store', 2, '1.0.18', 'cancel'), fail('coins3', '', 'android', 'store', 2, '1.0.14', 'cancel'),
				fail('no_ads', 'store_sheet', 'ios', 'store', 1, '1.0.18', 'cancel'), fail('coins2', 'store_sheet', 'android', 'beta', 1, '1.0.18', 'cancel'),
			]),
			ads: [ad('dragon-gems', 4120, 61), ad('nino-rush', 3890, 44), ad('petanque-meet', 2210, 52)], events: { active: 9000 },
			consent: consent([split('android', 905, { yes: 212, no: 61 }, { yes: 2480, no: 690, unasked: 410 }), split('ios', 299, { yes: 48, no: 37 }, { yes: 610, no: 420, unasked: 95 })]),
		}),
		app('dg', "Dragon's Gems", 'com.ludivenstudio.dragonsgems', [64, 251, 530], {
			items: { hearts: 4, coins_m: 3 }, results: { ok: 6, cancel: 3 },
			ads: [ad('petanque-game', 1830, 37), ad('nino-rush', 1505, 18)], events: { active: 1800 },
			consent: consent([split('android', 402, { yes: 118, no: 30 }), split('ios', 128, { yes: 26, no: 19 })]),
			levels: { days: 28, worlds: [world('map', 64, 420, { dropAt: 12, hardAt: 18 }), world('night', 14, 46)], reach: [{ mode: 'map', opens: 0, partial: false, levels: Array.from({ length: 70 }, (_, l) => ({ level: l, count: Math.round(l === 0 ? 60 : 40 * Math.exp(-l / 18) + (l === 12 ? 25 : 0)) })) }, { mode: 'night', opens: 0, partial: false, levels: Array.from({ length: 15 }, (_, l) => ({ level: l + 1, count: 16 - l })) }], visits: Array.from({ length: 30 }, (_, i) => ({ levels: i + 1, count: Math.round(180 * Math.exp(-i / 4)) })) },
		}),
		app('nino', 'Nino Rush', 'com.ludivenstudio.ninorush', [41, 170, 388], {
			items: { full: 2, wardrobe: 1 }, results: { ok: 3, fail: 1 },
			ads: [ad('dragon-gems', 990, 9), ad('petanque-game', 940, 14)],
			errors: ['hosts : Umami a mis plus de 10 s à répondre'],
		}),
		app('meet', 'Pétanque Meet', 'com.ludivenstudio.petanquemeet', [23, 118, 301], {
			providers: { google: 41, apple: 9 }, signins: { ok: 47, cancel: 3 }, events: { active: 90 },
			consent: consent([split('android', 230, { yes: 61, no: 24 }, { yes: 540, no: 160, unasked: 88 }), split('ios', 71, { yes: 14, no: 9 }, { yes: 120, no: 61, unasked: 30 })]),
		}),
		app('scan', 'Pétanque Scan', 'com.ludivenstudio.petanquescan', [12, 66, 175], {
			items: { premium: 3 }, results: { ok: 3, cancel: 2 },
			consent: consent([], { yes: 41, no: 22 }),
		}),
	],
};

const ORDER_PLAN = [
	['coins2', 4.99, 'FR'], ['no_ads', 2.99, 'FR'], ['coins1', 1.99, 'BE'], ['coins2', 4.99, 'FR'], ['hearts', 6.99, 'FR'],
	['coins3', 9.99, 'CH'], ['no_ads', 2.99, 'FR'], ['coins2', 4.99, 'FR'], ['premium', 9.99, 'FR'], ['coins1', 1.99, 'FR'],
	['coins_m', 2.49, 'FR'], ['no_ads', 2.99, 'CA'], ['coins2', 4.99, 'FR'], ['coins1', 1.99, 'FR'], ['full', 3.99, 'FR'],
];
const APP_OF = { coins1: 'Pétanque Game', coins2: 'Pétanque Game', coins3: 'Pétanque Game', no_ads: 'Pétanque Game', hearts: "Dragon's Gems", coins_m: "Dragon's Gems", premium: 'Pétanque Scan', full: 'Nino Rush' };
const CURRENCY = { CH: 'CHF', CA: 'CAD' };
const PACKAGE = { 'Pétanque Game': 'com.ludivenstudio.petanquegame', "Dragon's Gems": 'com.ludivenstudio.dragonsgems', 'Pétanque Scan': 'com.raphbenpro.petanquear', 'Nino Rush': 'com.ludivenstudio.ninorush' };
// Google's item price is before tax, the charged amount with the buyer's country's VAT.
const VAT = { FR: 0.2, BE: 0.21, CH: 0.081, CA: 0.05 };
const orders = ORDER_PLAN.map(([product, price, country], i) => ({
	at: ago(6 + i * 41), app: APP_OF[product], package: PACKAGE[APP_OF[product]], product, country,
	status: i === 4 ? 'refund' : i === 9 ? 'cancelled' : 'charged',
	currency: CURRENCY[country] ?? 'EUR', price: Math.round((price / (1 + VAT[country])) * 100) / 100, charged: price,
}));
const totals = Object.values(orders.filter((o) => o.status === 'charged').reduce((m, o) => {
	const t = (m[o.currency] ??= { currency: o.currency, orders: 0, charged: 0 });
	t.orders++;
	t.charged = Math.round((t.charged + o.charged) * 100) / 100;
	return m;
}, {}));
const playMonth = (month, app, orders, charged) => ({ month, app, package: PACKAGE[app], currency: 'EUR', orders, price: Math.round((charged / 1.2) * 100) / 100, charged });
const PLAY_MONTHS = [
	playMonth('2026-07', 'Pétanque Game', 3, 11.97), playMonth('2026-08', 'Pétanque Game', 5, 18.95), playMonth('2026-08', 'Pétanque Scan', 1, 9.99),
	playMonth('2026-09', 'Pétanque Game', 9, 31.91), playMonth('2026-09', "Dragon's Gems", 2, 9.48), playMonth('2026-10', 'Pétanque Game', 7, 24.93),
	playMonth('2026-10', 'Pétanque Scan', 1, 9.99), playMonth('2026-10', 'Nino Rush', 1, 3.99),
];
// Google's earnings of the closed months: what it pays, after VAT and its 15 %.
const earned = (m) => ({ month: m.month, package: m.package, app: m.app, currency: 'EUR', charges: m.orders, charge: m.charged, tax: Math.round((m.price - m.charged) * 100) / 100, fee: -Math.round(m.price * 0.15 * 100) / 100, net: Math.round(m.price * 0.85 * 100) / 100 });
const ORDERS = {
	generatedAt: ago(3), from: ago(720), orders, totals, errors: [],
	monthsFrom: '2026-06', months: [...PLAY_MONTHS, ...ordersByMonth(orders).filter((m) => m.month === '2026-11')],
	earnings: PLAY_MONTHS.map(earned), earningsStatus: 'ok', cut: { rate: 0.15, samples: 29 },
};

const KIND_PLAN = ['real', 'real', 'real', 'tester', 'real', 'unchecked', 'real', 'beta', 'real', 'real', 'dev', 'real', 'promo', 'real'];
const ITEM_PLAN = ['coins2', 'no_ads', 'coins1', 'coins2', 'hearts', 'coins3', 'premium', 'coins2', 'coins_m', 'no_ads', 'full', 'coins1', 'wardrobe', 'coins2'];
const bought = KIND_PLAN.map((kind, i) => ({
	at: ago(4 + i * 37), app: APP_OF[ITEM_PLAN[i]] ?? 'Nino Rush', item: ITEM_PLAN[i], store: kind === 'unchecked' ? 'appstore' : 'play',
	later: i === 2, kind, buyer: ['real', 'unchecked'].includes(kind) ? [1, 2, 3, 2, 4, 5, 6, 7, 8][i % 9] : null,
}));
const PURCHASES = { generatedAt: ago(0.1), from: ago(720), purchases: bought, counted: bought.filter((p) => ['real', 'unchecked'].includes(p.kind)).length, buyers: 8, errors: [] };

// LevelPlay rows from 1 November only, as the live report: « Ce mois » then equals the 30 days.
const REV_APPS = [['Pétanque Game', 0.052], ["Dragon's Gems", 0.021], ['Pétanque Meet', 0.012]];
// SNAP_ADS_X=<n>: every ad figure n times larger, to see the ads weigh as they do live (17-12-2026: 16 $US by the evening).
const ADS_X = Number(process.env.SNAP_ADS_X) || 1;
const revRows = [];
for (let d = 0; d < 23; d++) {
	const date = `2026-11-${String(d + 1).padStart(2, '0')}`;
	REV_APPS.forEach(([appName, base], i) => {
		const day = ADS_X * base * (0.6 + ((d * 7 + i * 3) % 9) / 10) * (d === 22 ? 0.35 : 1);
		revRows.push({ date, appName, platform: 'Android', networkName: 'unityAds', adFormat: 'Rewarded Video', revenue: Math.round(day * (0.4 + ((d * 5 + i) % 7) / 20) * 1000) / 1000, impressions: Math.round(day * 900) });
		revRows.push({ date, appName, platform: 'Android', networkName: 'AdMob', adFormat: 'Interstitial', revenue: Math.round(day * (0.45 - ((d * 5 + i) % 7) / 20) * 1000) / 1000, impressions: Math.round(day * 300) });
		revRows.push({ date, appName, platform: 'Android', networkName: 'ironSource', adFormat: 'Banner', revenue: Math.round(day * 0.15 * 1000) / 1000, impressions: Math.round(day * 200) });
		if (i === 0 && d % 3 === 0) revRows.push({ date, appName, platform: 'iOS', networkName: 'unityAds', adFormat: 'Interstitial', revenue: 0.01, impressions: 4 });
	});
}
const REVENUE = { ...revenueSummary(revRows, new Date(NOW)), cached: true };

const board = (app, order, name, f) => ({ app, order, name, updatedAt: ago(f.h ?? 5), play_prod: '', play_test: '', ios: '', beta: '', main: '', waits: [], ...f });
const BOARD = {
	generatedAt: ago(0.1),
	apps: [
		board('petanque-game', 1, 'Pétanque Game', { play_prod: '0.1.21 (121) en ligne', play_test: '0.1.22 (122) piste interne', ios: '0.1.21 en ligne', beta: '0.1.22 beta4', main: '0.1.22 · 4e1c2aa', waits: ['Valider les notes de version 0.1.22'] }),
		board('dragon-gems', 2, "Dragon's Gems", { play_prod: '', play_test: '1.1.8 (118) test fermé', ios: '1.1.8 en examen', beta: '1.1.8 beta3', main: '1.1.8 · 925eabf', waits: ['Répondre au questionnaire Data safety', 'Publier la fiche App Store'], h: 2 }),
		board('petanque-meet', 3, 'Pétanque Meet', { play_prod: '1.0.6 (16) en ligne', play_test: '1.0.7 (17) piste interne', ios: '1.0.6 en ligne', beta: '1.0.7', main: '1.0.7 · c09a15d' }),
		board('nino-rush', 4, 'Nino Rush', { play_test: '0.3.0 (30) piste interne', beta: '0.3.0 beta1', main: '0.3.1 · 7b2d901', waits: ['Choisir le prix de lancement'], h: 30 }),
		board('petanque-scan', 5, 'Pétanque Scan', { play_prod: '2.4.0 (240) en ligne', ios: '2.4.0 en ligne', main: '2.4.1 · 51aa0c3', h: 70 }),
		board('domino', 6, 'Dominoland', { play_prod: 'aucune', ios: 'aucune', beta: '0.1.2', main: '0.1.3 · 1f0c2de' }),
	],
};

const CATALOG = JSON.parse(readFileSync('public/promo/v1/catalog.json', 'utf8'));
// SNAP_MIX=1: a few house and network mix values, to see the table's set and inherited cells.
if (process.env.SNAP_MIX) CATALOG.mix = { '*': { banner: { consent: 10 } }, 'com.ludivenstudio.ninorush': { banner: { consent: 25 }, interstitial: { consent: 20 } } };
const promoFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? promoFiles(`${dir}${f.name}/`) : [{ path: `${dir}${f.name}`, size: 1 }]));
const PROMO = {
	get: { head: '8a081890000000000000000000000000000000ab', catalog: CATALOG, blob: 'b0', files: promoFiles('public/promo/v1/'), missing: [] },
	history: { versions: [
		{ sha: '692fcfb0000000000000000000000000000000aa', date: ago(26), message: '[CHANGED] House ads weights: keyed by the base app id only' },
		{ sha: '3b7921e0000000000000000000000000000000bb', date: ago(50), message: '[ADDED] House ads admin: a weights table' },
		{ sha: 'f7bb1830000000000000000000000000000000cc', date: ago(75), message: "[CHANGED] House ads catalogue: dragon-gems changed (admin page)" },
	] },
};

const TITLES = { 'Pétanque Game': ['Sans publicité', 'FR'], 'Pétanque Scan': ['Premium', 'FR'], "Dragon's Gems": ['Coffre de gemmes', 'BE'] };
const appleSale = (date, app, proceeds, currency = 'EUR', gross = proceeds / 0.7) => ({ date, app, product: TITLES[app][0], country: currency === 'USD' ? 'US' : TITLES[app][1], units: 1, proceeds, currency, gross: Math.round(gross * 100) / 100, grossCurrency: currency });
const appleMonth = (month, app, units, gross) => ({ month, app, units, proceeds: Math.round((gross / 1.2) * 0.85 * 100) / 100, currency: 'EUR', gross, grossCurrency: 'EUR' });
const APPSTORE = {
	generatedAt: ago(0.5), from: '2026-10-25', to: '2026-11-22', errors: [], cached: true,
	sales: [
		appleSale('2026-11-03', 'Pétanque Game', 3.49), appleSale('2026-11-09', 'Pétanque Scan', 6.99), appleSale('2026-11-14', "Dragon's Gems", 4.89),
		appleSale('2026-11-18', 'Pétanque Game', 2.09, 'USD', 2.99), appleSale('2026-11-21', 'Pétanque Scan', 6.99), appleSale('2026-10-29', 'Pétanque Game', 1.39),
	],
	monthsFrom: '2026-06', cut: { rate: 0.15, samples: 11 },
	months: [
		appleMonth('2026-08', 'Pétanque Scan', 1, 9.99), appleMonth('2026-09', 'Pétanque Game', 2, 5.98), appleMonth('2026-09', 'Pétanque Scan', 1, 9.99),
		appleMonth('2026-10', 'Pétanque Game', 3, 6.97), appleMonth('2026-10', "Dragon's Gems", 1, 6.99),
		appleMonth('2026-11', 'Pétanque Game', 2, 7.92), appleMonth('2026-11', 'Pétanque Scan', 2, 19.98), appleMonth('2026-11', "Dragon's Gems", 1, 6.91),
	],
};
const RATES = { generatedAt: ago(2), date: '2026-11-20', perEur: { EUR: 1, USD: 1.0512, CHF: 0.9381, CAD: 1.4702 }, cached: true };

const rating = (app, store, average, count, countries = []) => ({ app, store, live: count >= 0, average: count ? average : null, count: Math.max(0, count), countries, version: '', url: store === 'play' ? `https://play.google.com/store/apps/details?id=x.${app}` : `https://apps.apple.com/app/${app}/id1` });
const review = (app, h, stars, text, reply = null) => ({ app, store: 'play', stars, at: ago(h), title: '', text, lang: 'fr', version: '1.0.24', reply, replyAt: reply ? ago(h - 2) : null, link: 'https://play.google.com/apps/publish?account=1&reviewid=x' });
const appleReview = (app, id, country, h, stars, title, text, reply = null) => ({
	app, store: 'appstore', stars, at: ago(h), title, text, lang: '', version: '', reply, replyAt: reply ? ago(h - 20) : null,
	link: `https://appstoreconnect.apple.com/apps/${id}/distribution`, country, source: `https://apps.apple.com/${country}/app/id${id}?see-all=reviews`,
});
const APPLE_LIST = [
	appleReview('petanque-game', 6827514133, 'fr', 11, 5, 'Jeu excellent', 'Premier jeu de pétanque où je me régale vraiment ! Ce serait bien d’avoir le tir de précision à toutes les distances.'),
	appleReview('petanque-game', 6827514133, 'es', 100, 5, 'Bueno', 'Para iPhone cuando actualizan ???', 'Gracias, la nueva versión ya está disponible.'),
	appleReview('petanque-game', 6827514133, 'fr', 260, 1, 'Nul', 'On peut même pas tirer', 'Dans la nouvelle version, un tutoriel explique comment tirer.'),
];
const REVIEW_LIST = [
	review('nino-rush', 5, 5, "Ma fille de 7 ans adore, les mondes sont superbes et Nino est trop mignon. On attend la suite !"),
	review('petanque-game', 20, 2, "Le jeu se fige après la 3e mène sur mon Galaxy A14, dommage car le reste est bien fait.", 'Merci, la 1.0.20 corrige ce blocage : dites-nous si ça va mieux.'),
	review('dragon-gems', 50, 4, 'Joli et reposant, un peu trop de vidéos à mon goût.'),
	review('petanque-scan', 70, 5, ''),
	review('petanque-meet', 120, 1, "Impossible de créer une partie dans mon club, l'appli tourne dans le vide."),
	review('nino-rush', 200, 3, 'Bien mais la caméra part dans les loopings.'),
];
const REVIEWS = {
	generatedAt: ago(1), play: process.env.SNAP_PLAY_CLOSED ? 'closed' : 'ok', cached: true, errors: [],
	reviews: [...(process.env.SNAP_PLAY_CLOSED ? [] : REVIEW_LIST), ...APPLE_LIST].sort((a, b) => b.at.localeCompare(a.at)),
	applePages: [{ app: 'petanque-game', country: 'fr', count: 2 }, { app: 'petanque-game', country: 'es', count: 1 }, { app: 'nino-rush', country: 'fr', count: 0 }],
	apps: [
		{ app: 'petanque-game', name: 'Pétanque Game', stores: [rating('petanque-game', 'appstore', 1, 1, [{ country: 'fr', average: 1, count: 1 }]), rating('petanque-game', 'play', 4.21, 38)], last30: { average: 2, count: 1 } },
		{ app: 'petanque-scan', name: 'Pétanque Scan', stores: [rating('petanque-scan', 'appstore', 5, 1, [{ country: 'fr', average: 5, count: 1 }]), rating('petanque-scan', 'play', 4.6, 12)], last30: { average: 5, count: 1 } },
		{ app: 'petanque-meet', name: 'Pétanque Meet', stores: [rating('petanque-meet', 'appstore', 0, 0), rating('petanque-meet', 'play', 3.9, 9)], last30: { average: 1, count: 1 } },
		{ app: 'dragon-gems', name: "Dragon's Gems", stores: [rating('dragon-gems', 'appstore', 5, 1, [{ country: 'fr', average: 5, count: 1 }]), rating('dragon-gems', 'play', 4.4, 7)], last30: { average: 4, count: 1 } },
		{ app: 'nino-rush', name: 'Nino Rush', stores: [rating('nino-rush', 'appstore', 4.5, 6, [{ country: 'fr', average: 4.5, count: 4 }, { country: 'be', average: 4.5, count: 2 }]), rating('nino-rush', 'play', 4.25, 4)], last30: { average: 4, count: 2 } },
	].map((a) => ({ ...a, posts: ['petanque-game', 'dragon-gems', 'nino-rush'].includes(a.app) ? `https://play.google.com/store/apps/details?id=x.${a.app}` : '' })).map((a) => (process.env.SNAP_PLAY_CLOSED ? { ...a, stores: a.stores.filter((s) => s.store === 'appstore'), last30: { average: null, count: 0 } } : a)),
};

// Who is in each app now: Pétanque Game from app-presence, the others from Umami's active visitors.
const LIVE = { generatedAt: new Date(NOW).toISOString(), errors: [], apps: [
	{ name: 'Pétanque Game', live: 5, source: 'presence', minutes: 6, umami: 3 },
	{ name: "Dragon's Gems", live: 2, source: 'umami', minutes: 5 },
	{ name: 'Ludiven Studio', live: 1, source: 'umami', minutes: 5 },
	{ name: 'Nino Rush', live: 0, source: 'umami', minutes: 5 },
	{ name: 'Pétanque Meet', live: 0, source: 'umami', minutes: 5 },
] };
const fig = (key, label, sub, value, warn = false) => ({ key, label, sub, value, warn });
const DB = { generatedAt: new Date(NOW).toISOString(), errors: [], gameDays: [{ app: 'petanque-meet', source: 'db', days: gameDays((i) => [0, 1, 0, 2, 1, 3, 4][i % 7]) }], apps: [
	{ app: 'dragon-gems', figures: [fig('saves', 'Sauvegardes en ligne', 'comptes', 214), fig('saves7', 'Sauvegardes mises à jour', '7 derniers jours', 61)] },
	{ app: 'nino-rush', figures: [fig('saves', 'Sauvegardes en ligne', 'comptes', 48), fig('saves7', 'Sauvegardes mises à jour', '7 derniers jours', 12)] },
	{ app: 'petanque-meet', figures: [
		fig('events', 'Parties à venir', 'ouvertes', 9), fig('events28', 'Parties créées', '28 derniers jours', 37), fig('signups7', 'Inscriptions aux parties', '7 derniers jours', 22),
		fig('tournaments', 'Concours à venir', 'visibles', 15), fig('tournaments28', 'Concours publiés', '28 derniers jours', 11), fig('posters', 'Affiches à valider', 'en attente', 2, true),
		fig('searches', 'Recherches de partenaire', 'actives', 6), fig('contacts7', 'Contacts entre joueurs', '7 derniers jours', 4), fig('reports28', 'Signalements', 'concours et recherches, 28 jours', 0),
		fig('spots', 'Terrains', 'sur la carte', 1342),
	] },
	{ app: 'petanque-game', figures: [fig('prizes7', 'Lots du concours de tir', 'gagnants, 7 derniers jours', 70), fig('coins7', 'Pièces distribuées', 'concours de tir, 7 derniers jours', 10500)] },
] };
// /admin/campagnes/: the Meta campaign's first days (made-up counts), one day not read.
const CAMPAIGN_DAYS = [[31, 12, 4, 1], [44, 19, 6, 2], [38, 15, 3, 3], [52, 21, 7, 2]].map(([android, ios, play, appstore], i) => ({
	day: `2026-12-0${4 + i}`, visits: { android, ios, other: i === 1 ? 1 : 0 }, taps: { play, appstore }, tapsByAd: { android: play, ios: appstore },
	spend: 5, read: i !== 2, players: i === 3 ? null : { android: [9, 12, 8][i], ios: [4, 6, 5][i] },
}));
const CAMPAIGNS = {
	generatedAt: '2026-12-07T18:00:00Z',
	campaigns: [{
		id: 'meta-1024', name: 'Meta · Pétanque Game', app: 'petanque-game', source: 'meta', campaign: '1024', ads: ['android', 'ios'],
		start: '2026-12-04', end: '2026-12-18', dailySpend: 5, currency: 'EUR', budget: 75, playersBefore: { android: 5.4, ios: 2.1 }, days: CAMPAIGN_DAYS,
	}],
	errors: ['store_click.tap 2026-12-06: Umami GET /websites/…/event-data/values: 500', 'app_open.first ios 2026-12-07: Umami GET /websites/…/event-data/values: 500'],
	landings: [{
		app: 'petanque-game', name: 'Pétanque Game', paths: ['/petanque-game/telecharger/'], start: '2026-12-04', newPage: '2026-12-09',
		days: [],
	}],
};
// The download page by source (made-up counts): five days on the old page (ad and the rest only), three on the new one.
{
	const cell = (visits, taps, os = {}) => ({ visits, taps, os });
	const split = (a, ai, at, ait) => ({ android: { visits: a, taps: at }, ios: { visits: ai, taps: ait } });
	const old = [[150, 58, 40, 9], [160, 63, 35, 8], [140, 52, 30, 7], [170, 66, 42, 11], [165, 64, 38, 9]];
	const fresh = [
		{ ad: [180, 25, 82, 9], 'tag:facebook|pg-groupes-petanque': [30, 6, 12, 2], facebook: [8, 1, 3, 0], search: [6, 2, 2, 1], direct: [14, 3, 4, 1], site: [5, 1, 1, 0] },
		{ ad: [175, 27, 80, 10], 'tag:facebook|pg-groupes-indie': [12, 4, 3, 1], facebook: [6, 2, 2, 0], search: [7, 1, 3, 0], direct: [10, 2, 3, 0] },
		{ ad: [60, 9, 27, 3], 'tag:facebook|pg-groupes-petanque': [9, 1, 4, 0], direct: [4, 1, 1, 0] },
	];
	CAMPAIGNS.landings[0].days = [
		...old.map(([adV, adT, restV, restT], i) => ({
			day: `2026-12-0${4 + i}`, detailed: false, views: adV + restV, read: true,
			sources: { ad: cell(adV, adT), rest: cell(restV, restT) },
		})),
		...fresh.map((src, i) => ({
			day: `2026-12-${String(9 + i).padStart(2, '0')}`, detailed: true, views: Object.values(src).reduce((n, [a, b]) => n + a + b, 0), read: true,
			sources: Object.fromEntries(Object.entries(src).map(([k, [a, ai, at, ait]]) => [k, cell(a + ai, at + ait, split(a, ai, at, ait))])),
		})),
	];
}
// Each app's extras (action « project »), made by the real projectStats over a fake Umami.
const wave = (i, base, amp) => Math.max(0, Math.round(base + amp * Math.sin(i / 2.3) + (i % 5)));
async function extrasOf(name, domain, o) {
	const days = lastParisDays(new Date(NOW));
	const series = (f) => days.map((d, i) => ({ t: `${d.day} 00:00:00`, y: f(i) })).filter((r) => r.y > 0);
	const api = {
		series: async (event, filters) => {
			const f = o.series?.[filters.epf0 ? `${event}|${filters.epf0.split('.').pop()}` : event];
			return f ? series(f).map((r) => ({ x: event, ...r })) : [];
		},
		sessions: async (startAt) => {
			const i = days.findIndex((d) => d.start === startAt);
			return { visits: wave(i, o.visits, o.visits / 3), visitors: wave(i, o.visits * 0.8, o.visits / 4) };
		},
		stats: async () => ({ visits: o.screens ? 900 : 0, pageviews: o.screens ? 5200 : 0, totaltime: 900 * (o.seconds ?? 0) }),
		paths: async () => o.screens ?? [],
		values: async (event, property) => o.values?.[`${event}.${property}`] ?? [],
	};
	return projectStats(api, { id: o.id, name, domain }, new Date(NOW));
}
const cnt = (key, count) => ({ key, count });
const PROJECT = {
	pg: await extrasOf('Pétanque Game', 'com.ludivenstudio.petanquegame', {
		id: 'pg', visits: 60,
		series: { 'match_end|free': (i) => wave(i, 14, 6), 'match_end|cup': (i) => wave(i, 4, 3), shots_end: (i) => wave(i, 6, 4), 'app_open|yes': (i) => wave(i, 9, 5) },
		values: { 'ad_offer.placement': [cnt('match_end', 410), cnt('cup_final', 60)], 'ad_start.format': [cnt('rewarded', 260), cnt('interstitial', 120)], 'ad_rewarded.result': [cnt('watched', 221), cnt('skipped', 31), cnt('unavailable', 14)] },
	}),
	dg: await extrasOf("Dragon's Gems", 'com.ludivenstudio.dragonsgems', {
		id: 'dg', visits: 25, seconds: 312,
		series: { level_end: (i) => wave(i, 40, 15), run_end: (i) => wave(i, 8, 5), 'app_open|yes': (i) => wave(i, 5, 3) },
		screens: [cnt('/home', 480), cnt('/game', 455), cnt('/result', 410), cnt('/map', 380), cnt('/cave', 120), cnt('/shop', 96), cnt('/settings', 40), cnt('/story', 31)],
		values: { 'ad_offer.placement': [cnt('chest', 300), cnt('lives', 120)], 'ad_start.format': [cnt('rewarded', 190)], 'ad_rewarded.result': [cnt('watched', 168), cnt('skipped', 22), cnt('unavailable', 9)] },
	}),
	meet: await extrasOf('Pétanque Meet', 'com.ludivenstudio.petanquemeet', {
		id: 'meet', visits: 12, seconds: 95,
		screens: [cnt('/games', 210), cnt('/map', 160), cnt('/game', 120), cnt('/tournaments', 70), cnt('/profile', 41)],
	}),
};
// The ranks as read by hand on 2026-12-09 (PG 34th in sports games in France, 54th in Belgium, 67th grossing there),
// with 40 days of made-up history for Pétanque Game's lines.
const RANK_GENRES = { 'petanque-game': [6014, 7015, 7016], 'petanque-scan': [6004, 6002], 'petanque-meet': [6004, 6005], 'dragon-gems': [6014, 7012, 7003], 'nino-rush': [6014, 7001, 7002] };
const RANKED = { 'petanque-game|fr|free|7016': 34, 'petanque-game|be|free|7016': 54, 'petanque-game|be|grossing|7016': 67 };
const SEARCHED = {
	'appstore|fr|pétanque': { 'petanque-game': 4, 'petanque-scan': 31, 'petanque-meet': 48 }, 'appstore|fr|jeu de boules': { 'petanque-game': 48 },
	'appstore|us|petanque': { 'petanque-game': 2, 'petanque-meet': 13, 'petanque-scan': 14 }, 'appstore|us|bocce': { 'petanque-game': 12 },
	'appstore|es|petanca': { 'petanque-game': 3 }, 'play|fr|pétanque': { 'petanque-game': 1, 'petanque-scan': 24 }, 'play|fr|boules': { 'petanque-game': 11 },
};
const rankCharts = RANK_APPS.flatMap((a) => CHART_COUNTRIES.flatMap((country) => ['free', 'grossing'].flatMap((list) => RANK_GENRES[a.app].map((genre) => ({
	app: a.app, country, list, genre, genreName: GENRE_NAMES[genre], rank: RANKED[`${a.app}|${country}|${list}|${genre}`] ?? null, depth: 100,
})))));
const rankSearches = ['appstore', 'play'].flatMap((store) => RANK_WORDS.filter((w) => store === 'appstore' || w.country === 'fr').flatMap((w) => RANK_APPS
	.filter((a) => w.apps.includes(a.app) || SEARCHED[`${store}|${w.country}|${w.word}`]?.[a.app])
	.map((a) => ({ app: a.app, store, country: w.country, word: w.word, rank: SEARCHED[`${store}|${w.country}|${w.word}`]?.[a.app] ?? null, depth: store === 'play' ? 30 : 180 }))));
const parisDayOf = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const rankHistory = [...rankCharts.map((c) => ({ ...c, store: 'appstore', scope: String(c.genre) })), ...rankSearches.map((s) => ({ ...s, list: 'search', scope: s.word }))]
	.filter((l) => l.rank != null && l.app === 'petanque-game')
	.flatMap((l) => Array.from({ length: 40 }, (_, i) => {
		const wobble = Math.round(Math.sin((i + l.rank) * 0.7) * Math.max(1, l.rank * 0.15) + (i - 40) * -0.25 * (l.rank > 20 ? 1 : 0.1));
		const rank = l.rank + wobble;
		// Out of the list some days, as a real chart line is.
		return i % 9 === 4 && l.rank > 40 ? null : { day: parisDayOf(NOW - (40 - i) * 86_400_000), app: l.app, store: l.store, list: l.list, country: l.country, scope: l.scope, rank: Math.max(1, rank) };
	}).filter(Boolean));
const RANKS = { generatedAt: ago(1.5), apps: RANK_APPS.map(({ app, name }) => ({ app, name })), charts: rankCharts, searches: rankSearches, errors: [], history: rankHistory };
// Retention (action « retention »), drawn at random with its own date: 7 weeks after Pétanque Game 1.0.36, a 1.0.37 that
// keeps more players in between. SNAP_RETENTION=<day> stops at that day instead, e.g. 2026-12-24 for the first days.
const RT_TODAY = process.env.SNAP_RETENTION || '2027-02-09';
const rtDay = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
function retentionOf(id, start, size) {
	let s = 20270209 + id.length;
	const rnd = () => {
		s = (s + 0x6d2b79f5) | 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const draw = (n, p) => Array.from({ length: n }, rnd).filter((x) => x < p).length;
	const days = {};
	for (let d = rtDay(start, -1); d <= RT_TODAY; d = rtDay(d, 1)) days[d] = Object.fromEntries(['android', 'ios'].map((os) => [os, { active: {}, versions: {}, first: 0, opens: {} }]));
	for (const day of Object.keys(days)) for (const os of ['android', 'ios']) {
		const running = day === RT_TODAY ? 0.4 : 1, release = day < start, r = days[day][os];
		const n = Math.round((os === 'ios' ? 0.27 : 0.73) * size * (day < '2027-01-04' ? 1.45 : 1) * (0.85 + rnd() * 0.3) * running);
		const fresh = day < '2027-01-19' ? 0 : day < '2027-01-21' ? 0.5 : 1, zero = release ? Math.round(n * 0.4) : n;
		r.active['0'] = zero;
		r.first = n;
		r.versions = Object.fromEntries([['1.0.36', zero - Math.round(zero * fresh)], ['1.0.37', Math.round(zero * fresh)]].filter(([, c]) => c));
		const moved = Math.min(1, (Date.parse(day) - Date.parse(start)) / (12 * 86_400_000) + 0.25);
		r.opens = { '1.0.36': Math.round(900 * moved * running), ...(moved < 1 ? { '1.0.35': Math.round(900 * (1 - moved) * running) } : {}) };
		r.active['31+'] = Math.round((os === 'ios' ? 160 : 450) * moved * running * (0.95 + rnd() * 0.1));
		for (let k = 1; k <= 30 && rtDay(day, k) <= RT_TODAY; k++) {
			const back = draw(zero, ((os === 'ios' ? 0.245 : 0.212) + (fresh === 1 ? 0.052 : 0)) * k ** (fresh === 1 ? -0.6 : -0.53) * (rtDay(day, k) === RT_TODAY ? 0.4 : 1));
			if (back) days[rtDay(day, k)][os].active[k] = (days[rtDay(day, k)][os].active[k] ?? 0) + back;
		}
	}
	return { generatedAt: ago(0.1), id, today: RT_TODAY, days, pending: 0, errors: [], cached: true };
}
const RETENTION = { pg: retentionOf('pg', '2026-12-23', 170), dg: retentionOf('dg', '2027-01-12', 60), meet: retentionOf('meet', '2027-02-01', 9) };

// Leagues (action « leagues »): the function's own counting over made-up players, on 25-12-2026. Each climbs its cups
// over the weeks, loses some and plays some again; 260 phone models, a few of them very common.
const LG_NOW = new Date('2026-12-25T10:00:00Z');
const LEAGUES = await (async () => {
	let s = 20261225;
	const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
	const wins = [], phones = 2360;
	for (const [players, share, keeps] of [[1, 0.42, 0.86], [2, 0.2, 0.84], [3, 0.11, 0.82]]) for (let i = 0; i < phones * share; i++) {
		const phone = `m${Math.floor(260 * rnd() ** 2.2)}|${11 + Math.floor(rnd() * 6)}`;
		let t = LG_NOW.getTime() - rnd() * 40 * 86_400_000;
		for (let cup = 0; cup < CUPS && rnd() < keeps + cup * 0.004 && t < LG_NOW.getTime(); cup++) for (let again = rnd() < 0.12 ? 2 : 1; again > 0; again--) {
			t += rnd() * 1.1 * 86_400_000;
			wins.push({ t, players, cup, phone });
		}
	}
	const api = {
		async values(event, property, a, b, f) {
			if (event === 'onboarding') return [{ key: 'launch', count: phones }];
			const list = wins.filter((w) => w.t >= a && w.t <= b && (property === 'won' || f.epf3 === `1.eq.players.${w.players}`));
			return property === 'won' ? [{ key: 'yes', count: list.length }] : [...new Set(list.map((w) => w.cup))].map((cup) => ({ key: String(cup), count: list.filter((w) => w.cup === cup).length }));
		},
		async events(event, a, b, f, page, size) {
			const cups = f.epf4.split('.').pop().split(',').map(Number);
			const list = wins.filter((w) => w.t >= a && w.t <= b && f.epf3 === `1.eq.players.${w.players}` && cups.includes(w.cup));
			return { count: list.length, data: list.slice((page - 1) * size, page * size).map((w) => ({ eventProperties: [{ dataKey: 'device_model', stringValue: w.phone.split('|')[0] }, { dataKey: 'os_version', stringValue: w.phone.split('|')[1] }] })) };
		},
	};
	return Object.fromEntries(await Promise.all(LEAGUE_PERIODS.map(async (days) => [days, await leagueFigures(api, { id: 'pg' }, LG_NOW, days)])));
})();

const ANSWERS = { ranks: RANKS, db: DB, live: LIVE, overview: OVERVIEW, orders: ORDERS, purchases: PURCHASES, revenue: REVENUE, board: BOARD, appstore: APPSTORE, rates: RATES, reviews: REVIEWS, campaigns: CAMPAIGNS, 'installs-probe': { list: 403, read: null, files: 0, versionFiles: [], checkedAt: ago(0) }, ...PROMO };
// SNAP_APPS=1: no store report answers, so the purchases come from what the apps saw, as live in November 2026.
if (process.env.SNAP_APPS) for (const k of ['orders', 'appstore']) delete ANSWERS[k];
// Google Play from its report, the App Store from what the apps saw: the mix the live page shows without an Apple key.
if (process.env.SNAP_NO_APPLE) delete ANSWERS.appstore;
// SNAP_RELOAD=1: the home read once, then again 10 minutes later with 15 more visitors, one wait done and $1 more
// ads this month, to see the badges.
let bumped = false;
const BUMPED = {
	overview: { ...OVERVIEW, apps: OVERVIEW.apps.map((a, i) => (i ? a : { ...a, periods: { ...a.periods, d7: { ...a.periods.d7, visitors: a.periods.d7.visitors + 15 } } })) },
	board: { ...BOARD, apps: BOARD.apps.map((a, i) => (i ? a : { ...a, waits: a.waits.slice(1) })) },
	revenue: { ...REVENUE, total: { ...REVENUE.total, month: REVENUE.total.month + 1 } },
};
// SNAP_EMPTY=1: every source answers, with nothing in it (a studio with no data yet), for the hostile shots.
const NOW_ISO = new Date(NOW).toISOString();
const EMPTY = {
	live: { generatedAt: NOW_ISO, errors: [], apps: [] }, overview: { generatedAt: NOW_ISO, apps: [] },
	purchases: { generatedAt: NOW_ISO, from: NOW_ISO, purchases: [], counted: 0, buyers: 0, errors: [] },
	orders: { generatedAt: NOW_ISO, orders: [], totals: [], errors: [] }, board: { generatedAt: NOW_ISO, apps: [] },
	revenue: { ...REVENUE, apps: [], total: { ...REVENUE.total, month: 0, last30: 0, days: REVENUE.total.days.map((d) => ({ ...d, revenue: 0 })), networks: [] } },
	reviews: { generatedAt: NOW_ISO, play: 'ok', apps: [], reviews: [], errors: [] }, db: { generatedAt: NOW_ISO, apps: [], errors: [] },
	appstore: { ...APPSTORE, sales: [] },
};
// The « Versions en usage » card's periods: Pétanque Game's 28 days scaled to the period asked, 24 h on the newest build mostly.
const versionsOf = (site, days) => {
	const v = ANSWERS.overview.apps.find((a) => a.id === site)?.versions;
	if (!v) return { generatedAt: NOW_ISO, days, versions: null, errors: [] };
	const scale = (list) => list.map((c, i) => ({ key: c.key, count: Math.round(c.count * (days / 28) * (days <= 3 ? (i === 0 ? 1.4 : 0.35) : 1)) })).filter((c) => c.count > 0);
	return { generatedAt: NOW_ISO, days, errors: [], versions: { ...v, days, total: scale(v.total), platforms: v.platforms?.map((p) => ({ ...p, versions: scale(p.versions) })) ?? null } };
};
const answerOf = (action, site, days) => (action === 'versions' ? versionsOf(site, days) : action === 'leagues' ? !process.env.SNAP_OLD_FUNCTION && LEAGUES[days] : action === 'retention' ? RETENTION[site] : action === 'project' ? PROJECT[site] : process.env.SNAP_EMPTY && Object.hasOwn(EMPTY, action) ? EMPTY[action] : (bumped && BUMPED[action]) || ANSWERS[action]);

// SNAP_WAIT=<action,action> or all: those questions stay without an answer, for the shots of a page that waits.
const WAITS = new Set((process.env.SNAP_WAIT ?? '').split(',').filter(Boolean));
const mock = createServer((req, res) => {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Headers', 'authorization, apikey, content-type');
	if (req.method === 'OPTIONS') return res.writeHead(204).end();
	let body = '';
	req.on('data', (c) => (body += c));
	req.on('end', () => {
		const { action, site, days } = JSON.parse(body || '{}');
		if (WAITS.has('all') || WAITS.has(action)) return; // never answered: the page as it waits
		const answer = answerOf(action, site, days);
		res.writeHead(answer ? 200 : 400, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify(answer ?? { error: 'unknown action' }));
	});
});
await new Promise((r) => mock.listen(port + 1, '127.0.0.1', r));
process.env.PUBLIC_STATS_ADMIN_URL = `http://localhost:${port + 1}/`;
process.env.PUBLIC_PROMO_ADMIN_URL = `http://localhost:${port + 1}/`;

mkdirSync(out, { recursive: true });
const VIEWPORTS = { desk: { width: 1366, height: 900 }, phone: { width: 390, height: 844 } };
const errors = [];
// --preview serves a build made with PUBLIC_STATS_ADMIN_URL and PUBLIC_PROMO_ADMIN_URL set to http://localhost:<port+1>/.
// --live <url> loads that site's real bundle signed in with a fake session, its function calls answered by the mocks.
const live = opt('live', '');
const server = live ? { base: live.replace(/\/$/, ''), stop() {} } : await startServer(port, { mode: args.includes('--preview') ? 'preview' : 'dev' });
const FAKE_SESSION = (() => {
	const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
	const exp = Math.floor(Date.now() / 1000) + 3600;
	const user = { id: 'raph', aud: 'authenticated', role: 'authenticated', email: 'admin@example.com', app_metadata: { provider: 'google' }, user_metadata: {}, created_at: ago(1000) };
	return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'raph', exp, role: 'authenticated', aud: 'authenticated' })}.sig`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user };
})();
async function answerFunctions(page) {
	await page.addInitScript((s) => localStorage.setItem('ludiven-meetup-auth', s), JSON.stringify(FAKE_SESSION));
	await page.route(/\/functions\/v1\/(stats-admin|promo-admin)/, (route) => {
		if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
		const { action, site, days } = JSON.parse(route.request().postData() || '{}');
		const answer = answerOf(action, site, days);
		return route.fulfill({ status: answer ? 200 : 400, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(answer ?? { error: 'unknown action' }) });
	});
}
try {
	const browser = await chromium.launch();
	for (const path of paths) {
		for (const view of views) {
			const [kind, theme] = view.split('-');
			// The page's CSP has no room for a localhost function.
			const ctx = await browser.newContext({ viewport: VIEWPORTS[kind], deviceScaleFactor: kind === 'phone' ? 2 : 1, colorScheme: theme === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce', bypassCSP: true });
			const page = await ctx.newPage();
			if (live) await answerFunctions(page);
			page.on('pageerror', (e) => errors.push(`${path} ${view}: ${e.message}`));
			page.on('console', (m) => m.type() === 'error' && !m.text().includes('fetching the script') && errors.push(`${path} ${view}: ${m.text()}`));
			const reload = !!process.env.SNAP_RELOAD && path === '/admin/';
			bumped = false;
			if (reload) await page.clock.install();
			// The mocks are read at NOW: the page's clock a few minutes later gives the « Relevé à » lines a real age.
			else await page.clock.setFixedTime(new Date(NOW + 4 * 60_000));
			await page.goto(server.base + path, { waitUntil: WAITS.size ? 'load' : 'networkidle' });
			if (reload) {
				await page.waitForSelector('.ah-tile strong');
				bumped = true;
				await page.clock.runFor('10:01');
				await page.waitForSelector('.ah-delta');
				await page.waitForLoadState('networkidle');
			}
			// A full-page shot would paint the fixed tab bar in the middle of the page.
			if (WAITS.size) await page.waitForSelector('.as-spin');
			await page.addStyleTag({ content: 'astro-dev-toolbar, nav.tb { display: none !important; }' });
			await page.waitForTimeout(800);
			// SNAP_OPEN=1: the folded failure tables open, and the home tiles' « Détails ».
			// SNAP_CLICK=<text>: the button with that text is clicked first (a period switch, a toggle).
			if (process.env.SNAP_CLICK) {
				await page.getByRole('button', { name: process.env.SNAP_CLICK, exact: true }).first().click();
				await page.waitForLoadState('networkidle');
				await page.waitForTimeout(300);
			}
			// SNAP_TAP=<selector>: that element tapped first (the next-to-last match), e.g. a day of a bar chart. A click event
			// with no mouse: a real mouse would leave the chart when the element shot scrolls, and a hover there clears the pick.
			if (process.env.SNAP_TAP) {
				await page.locator(process.env.SNAP_TAP).nth(-2).dispatchEvent('click');
				await page.waitForTimeout(300);
			}
			if (process.env.SNAP_OPEN) await page.$$eval('details.ak-fails, details.ah-more', (ds) => ds.forEach((d) => { d.open = true; }));
			// SNAP_EDIT=1: two weights changed, then the screen as it is, the save bar at its bottom over the weights table.
			const edit = !!process.env.SNAP_EDIT && (await page.locator('.pw-root:not(.pm-root) .pw-table input[type="number"]').count()) > 0;
			if (edit) {
				const inputs = page.locator('.pw-root:not(.pm-root) .pw-table input[type="number"]');
				await inputs.first().fill('3');
				await inputs.last().fill('4');
				await page.locator('.pw-root:not(.pm-root) .pw-changed').last().evaluate((el) => el.scrollIntoView({ block: 'center' }));
				await page.waitForTimeout(300);
			}
			const name = `${path.replace(/^\/|\/$/g, '').replace(/[/?=&]/g, '_')}-${view}${edit ? '-edit' : ''}.png`;
			// SNAP_ELEMENT=<selector>: only that element, not the page.
			if (process.env.SNAP_ELEMENT) await page.locator(process.env.SNAP_ELEMENT).first().screenshot({ path: `${out}/${name}` });
			else await page.screenshot({ path: `${out}/${name}`, fullPage: !edit });
			console.log(`${out}/${name}`);
			await ctx.close();
		}
	}
	await browser.close();
} finally {
	server.stop();
	mock.close();
}
console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'no console errors');
