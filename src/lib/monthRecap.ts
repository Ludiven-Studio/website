// /admin/mois/: a month that is over, in figures. Players and games come from stats-admin's « month » reading (kept for
// good), the money from the same answers as /admin/revenus/, the reviews from /admin/avis/'s. What was not read is null and
// said so; a count that started during a month carries its first day.
import { PROJECTS, projectKey } from './adminProject';
import { toEur, storeCuts } from './inAppChain';
import { inAppMonths } from './inAppMonths';
import type { AppStoreSales, GivenTotal, MonthApp, MonthFigures, PlayOrders, Rates, Revenue, Reviews, StoreRating } from './statsAdmin';

/** The first month with any figure: the income starts in November 2026, the rest in December. */
export const FIRST_MONTH = '2026-11', FIRST_READ = '2026-12';
/** The stores' reports are read six months back. */
const MONTHS_SHOWN = 5;
/** Google publishes a month's earnings some days after it, Apple its monthly report too. */
const SETTLED_AFTER_DAYS = 10;
const NBSP = String.fromCharCode(0xa0);
const round = (n: number) => Math.round(n * 100) / 100;
const parisDay = (t: Date): string => t.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
export const shiftMonth = (month: string, n: number): string => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);

/** The months that are over, newest first. */
export function finishedMonths(now: Date): string[] {
	const out: string[] = [];
	for (let m = shiftMonth(parisDay(now).slice(0, 7), -1); m >= FIRST_MONTH && out.length < MONTHS_SHOWN; m = shiftMonth(m, -1)) out.push(m);
	return out;
}
/** The month the address asks for (?mois=2026-12), else the last one over. */
export function monthFrom(search: string, now: Date): string {
	const all = finishedMonths(now), asked = new URLSearchParams(search).get('mois');
	return asked && all.includes(asked) ? asked : all[0];
}
/** « décembre 2026 », « décembre ». */
export const monthName = (month: string, year = true): string =>
	new Date(`${month}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
/** « de décembre », « d'avril », « d'octobre ». */
export const ofMonth = (month: string, year = true): string => {
	const n = monthName(month, year);
	return /^[aeiouyâéèêîôû]/i.test(n) ? `d'${n}` : `de ${n}`;
};
export const dayName = (day: string): string => {
	const text = new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	return text.replace(/^1 /, '1er ');
};
export function daysOf(month: string): string[] {
	const n = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
	return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** « +12 % », « −3 % », « pareil »; null without a base worth a percentage. */
export function change(now: number | null | undefined, before: number | null | undefined, least = 20): string | null {
	if (now == null || before == null || before < least) return null;
	const p = Math.round((now / before - 1) * 100);
	return p === 0 ? 'pareil' : `${p > 0 ? '+' : '−'}${Math.abs(p).toLocaleString('fr-FR')}${NBSP}%`;
}

export interface MoneySources { revenue: Revenue | null; orders: PlayOrders | null; apple: AppStoreSales | null; rates: Pick<Rates, 'perEur'> | null }
export interface MoneyMonth { month: string; ads: number | null; /** The ads' first kept day when the month began before it. */ adsFrom: string | null; buys: number | null; paid: number; total: number | null; apps: Map<string, { name: string; ads: number; buys: number }>; adsByDay: Map<string, Map<string, number>> }
export interface Money { now: MoneyMonth; before: MoneyMonth | null; /** A source is missing: the sums are of the others, and compare with nothing. */ partial: boolean; /** Why the total may still move. */ provisional: string[]; missing: string[]; unconverted: string[] }

/** The month's net income in euros and the month before's, both at the same rates, so a dollar that moves is no growth. */
export function monthMoney(month: string, s: MoneySources, now: Date): Money {
	const cuts = storeCuts(s.orders, s.apple).cuts;
	const sold = inAppMonths({ orders: s.orders, apple: s.apple, rates: s.rates, cuts, now });
	const unconverted = new Set(sold.unconverted);
	const of = (m: string): MoneyMonth => {
		const apps: MoneyMonth['apps'] = new Map(), adsByDay: MoneyMonth['adsByDay'] = new Map();
		const app = (key: string, name: string) => apps.get(key) ?? apps.set(key, { name, ads: 0, buys: 0 }).get(key)!;
		let ads: number | null = null, adsFrom: string | null = null;
		if (s.revenue) {
			const kept = s.revenue.historyFrom ?? s.revenue.from;
			const lines = [...s.revenue.apps.flatMap((a) => a.days.map((d) => ({ name: a.name, date: d.date, revenue: d.revenue }))), ...(s.revenue.older ?? [])].filter((d) => d.date.startsWith(m) && d.revenue);
			if (kept <= `${m}-31`) {
				ads = 0;
				if (kept > `${m}-01`) adsFrom = kept;
				for (const l of lines) {
					const e = toEur(l.revenue, s.revenue.currency, s.rates);
					if (e === null) {
						unconverted.add(s.revenue.currency);
						ads = null;
						break;
					}
					const key = projectKey(l.name) ?? l.name;
					ads += e;
					app(key, l.name).ads += e;
					const days = adsByDay.get(key) ?? adsByDay.set(key, new Map()).get(key)!;
					days.set(l.date, (days.get(l.date) ?? 0) + e);
				}
				if (ads !== null) ads = round(ads);
			}
		}
		const cell = sold.totals[m];
		const buys = s.orders || s.apple ? cell?.net ?? 0 : null;
		for (const r of sold.rows) if (r.months[m]) app(projectKey(r.key, r.name) ?? r.key, r.name).buys += r.months[m].net;
		for (const a of apps.values()) Object.assign(a, { ads: round(a.ads), buys: round(a.buys) });
		return { month: m, ads, adsFrom, buys, paid: cell?.ttc ?? 0, total: ads === null && buys === null ? null : round((ads ?? 0) + (buys ?? 0)), apps, adsByDay };
	};
	const end = Date.parse(`${shiftMonth(month, 1)}-01T00:00:00Z`);
	const provisional = [
		now.getTime() < end + 2 * 86_400_000 ? "les derniers jours de pub ne sont pas encore définitifs" : '',
		sold.totals[month] && !sold.totals[month].exact ? "Google n'a pas encore publié ses revenus du mois : le net de ses ventes est estimé" : '',
		s.apple && now.getTime() < end + SETTLED_AFTER_DAYS * 86_400_000 ? "Apple publie son relevé du mois quelques jours après" : '',
	].filter(Boolean);
	const prev = shiftMonth(month, -1);
	const own = of(month), old = prev >= FIRST_MONTH ? of(prev) : null;
	const holes = appleHoles(s.apple, old ? [prev, month] : [month]);
	const missing = [!s.revenue && 'la publicité', !s.orders && 'Google Play', !s.apple && "l'App Store", holes, !s.rates && 'les taux de change'].filter((x): x is string => !!x);
	return {
		now: own, before: old, provisional, missing, partial: missing.length > 0 || unconverted.size > 0,
		unconverted: [...unconverted].sort(),
	};
}

/** The days or the month's report the App Store did not give (« 2026-12-31 : 500 »), or nothing. */
function appleHoles(apple: AppStoreSales | null, months: string[]): string {
	const lost = [...new Set((apple?.errors ?? []).map((e) => e.split(' : ')[0]))].filter((d) => months.includes(d.slice(0, 7))).sort();
	if (!lost.length) return '';
	return `l'App Store (${lost.length > 3 ? `${lost.length} relevés` : lost.map((d) => (d.length > 7 ? dayName(d) : monthName(d, false))).join(', ')})`;
}

/** What the sums lack, by name: a source not read, or a currency the ECB gives no rate for. */
export const incompleteLine = (m: Pick<Money, 'missing' | 'unconverted'>): string => [
	m.missing.length > 0 && `pas lu : ${m.missing.join(', ')}`,
	m.unconverted.length > 0 && `sans taux de change : ${m.unconverted.join(', ')}`,
].filter(Boolean).join(' ; ');

export interface ReviewMonth { count: number; average: number | null; low: number; /** The list stops before the month's start: there may be more. */ cut: boolean }
/** The reviews players wrote during the month (Paris days), for one app or all. */
export function monthReviews(r: Reviews, month: string, key: string | null = null): ReviewMonth {
	const list = r.reviews.filter((x) => parisDay(new Date(x.at)).startsWith(month) && (key === null || projectKey(x.app) === key));
	const oldest = r.reviews.reduce((d, x) => (x.at < d ? x.at : d), '9');
	return {
		count: list.length, average: list.length ? round(list.reduce((n, x) => n + x.stars, 0) / list.length) : null, low: list.filter((x) => x.stars <= 2).length,
		cut: r.reviews.length >= 300 && oldest.slice(0, 10) > `${month}-01`,
	};
}

export type Rated = Pick<StoreRating, 'store' | 'average' | 'count' | 'live'>;
export interface RecapApp {
	key: string; name: string;
	stats: MonthApp | null;
	visitors: { value: number; given: GivenTotal | null } | null;
	/** The month's last 28 days beside the month before's. */
	visitors28: { value: number; before: number } | null;
	fresh: { total: number; before: { perDay: number; total: number; from: string } | null; perDay: number } | null;
	games: { total: number; before: number | null; unit: 'game' | 'scan'; parts: { label: string; count: number }[] } | null;
	money: { now: number; before: number | null } | null;
	reviews: ReviewMonth | null;
	ratings: Rated[];
}

const hasFigures = (a: RecapApp) => !!(a.visitors || a.fresh || a.games || a.money || a.reviews?.count);
/** The projects with nothing to show, by name. */
export const withoutFigures = (apps: RecapApp[]): string[] => PROJECTS.filter((p) => !apps.some((a) => a.key === p.key)).map((p) => p.name);

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;
const lastDay = (month: string) => daysOf(month).at(-1)!;

/** Everything known of each project over the month, the most earning first, then the most visited. */
export function recapApps({ month, figures, money, reviews, ratings }: { month: string; figures: MonthFigures | null; money: Money | null; reviews: Reviews | null; ratings: { app: string; name: string; stores: Rated[] }[] | null }): RecapApp[] {
	const prev = shiftMonth(month, -1), days = daysOf(month).length;
	return PROJECTS.map(({ key, name }): RecapApp => {
		const stats = figures?.apps.find((a) => (a.website ? 'site' : projectKey(a.name, a.domain)) === key) ?? null;
		const given = (what: string, m: string) => figures?.given.find((g) => g.app === key && g.key === what && g.to === lastDay(m)) ?? null;
		const whole = given('visitors', month);
		const now28 = stats?.visitors28 ?? given('visitors28', month)?.value, before28 = stats?.before?.visitors28 ?? given('visitors28', prev)?.value;
		const db = figures?.db.find((d) => d.app === key);
		const fresh = stats?.fresh, old = fresh?.before;
		const mine = money?.now.apps.get(key), was = money?.before?.apps.get(key);
		const earned = (m: { ads: number; buys: number } | undefined) => (m ? round(m.ads + m.buys) : 0);
		return {
			key, name, stats,
			visitors: stats?.visitors != null ? { value: stats.visitors, given: null } : whole ? { value: whole.value, given: whole } : null,
			visitors28: now28 != null && before28 != null ? { value: now28, before: before28 } : null,
			fresh: fresh ? { total: fresh.total, perDay: fresh.total / days, before: old ? { total: old.total, from: old.from, perDay: old.total / daysBetween(old.from, lastDay(prev)) } : null } : null,
			games: stats?.games ? { total: stats.games.total, unit: stats.games.unit, parts: stats.games.parts, before: stats.before?.games ?? null }
				: db && (db.count || db.before) ? { total: db.count, unit: 'game', parts: [], before: db.before } : null,
			money: mine || was ? { now: earned(mine), before: money?.before && !money.partial && !money.before.adsFrom ? earned(was) : null } : null,
			reviews: reviews && key !== 'site' ? monthReviews(reviews, month, key) : null,
			ratings: ratings?.find((r) => projectKey(r.app, r.name) === key)?.stores.filter((s) => s.live) ?? [],
		};
	}).filter((a) => hasFigures(a))
		.sort((a, b) => (b.money?.now ?? 0) - (a.money?.now ?? 0) || (b.visitors?.value ?? 0) - (a.visitors?.value ?? 0) || a.name.localeCompare(b.name));
}

const sum = (list: (number | null | undefined)[]) => list.reduce<number>((n, x) => n + (x ?? 0), 0);
export interface RecapTotals { fresh: number | null; freshPerDay: { now: number; before: number; /** Every app has both months. */ all: boolean } | null; games: number | null; gamesBefore: number | null }
/** The studio's sums. The comparisons add only the apps that have both months, or an app that started counting would read as growth. */
export function recapTotals(apps: RecapApp[]): RecapTotals {
	const fresh = apps.filter((a) => a.fresh), both = fresh.filter((a) => a.fresh!.before);
	const games = apps.filter((a) => a.games?.unit === 'game'), known = games.filter((a) => a.games!.before !== null);
	return {
		fresh: fresh.length ? sum(fresh.map((a) => a.fresh!.total)) : null,
		freshPerDay: both.length ? { now: sum(both.map((a) => a.fresh!.perDay)), before: sum(both.map((a) => a.fresh!.before!.perDay)), all: both.length === fresh.length } : null,
		games: games.length ? sum(games.map((a) => a.games!.total)) : null,
		gamesBefore: known.length && known.length === games.length ? sum(known.map((a) => a.games!.before)) : null,
	};
}

/** The day with the most of a count, over several apps. */
export function bestDay(lists: (Record<string, number> | undefined)[]): { day: string; count: number } | null {
	const all = new Map<string, number>();
	for (const l of lists) for (const [d, n] of Object.entries(l ?? {})) all.set(d, (all.get(d) ?? 0) + n);
	const top = [...all].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
	return top && top[1] > 0 ? { day: top[0], count: top[1] } : null;
}

export const TOTAL_LABELS: [string, string][] = [
	['accounts_new', 'Comptes créés, toutes applis ensemble, sans ceux supprimés depuis'], ['accounts_deleted', 'Comptes supprimés, toutes applis ensemble'],
	['rated_won', 'Parties classées finies'], ['rated_void', 'Parties classées sans vainqueur'],
	['async_begun', 'Parties en différé commencées'], ['async_done', 'Parties en différé finies'],
];
export interface TotalLine { what: string; label: string; now: number; /** The count began during the month. */ from: string | null; before: number | null }
/** The database's daily totals over the month. Before its first day a count has no figure, which is not 0. */
export function totalLines(f: MonthFigures): TotalLine[] {
	const t = f.totals;
	if (!t) return [];
	const over = (what: string, m: string) => t.rows.filter((r) => r.what === what && r.day.startsWith(m)).reduce((n, r) => n + r.n, 0);
	const prev = shiftMonth(f.month, -1);
	return TOTAL_LABELS.flatMap(([what, label]) => {
		const since = t.since[what];
		if (!since || since > f.to) return [];
		return [{ what, label, now: over(what, f.month), from: since > f.from ? since : null, before: since <= `${prev}-01` ? over(what, prev) : null }];
	});
}
/** The hand-written totals with no place of their own on the page. */
export const otherGiven = (f: MonthFigures): GivenTotal[] => f.given.filter((g) => g.to.startsWith(f.month) && !(g.app && /^visitors(28)?$/.test(g.key)));

export interface MonthTile { figure: string; lines: string[] }
/** The home's tile: what the last month over brought, or what its reading waits for. */
export function monthTile(month: string, f: MonthFigures | null, now: Date): MonthTile {
	const int = new Intl.NumberFormat('fr-FR');
	const name = monthName(month, false), figure = name[0].toUpperCase() + name.slice(1);
	if (!f) return { figure, lines: ['revenus et avis du mois'] };
	const t = recapTotals(recapApps({ month, figures: f, money: null, reviews: null, ratings: null }));
	const left = !f.complete && !f.late ? daysBetween(parisDay(now), f.readUntil) : 0;
	return { figure, lines: [
		t.fresh !== null ? `${int.format(t.fresh)} nouveaux joueurs` : '',
		t.games !== null ? `${int.format(t.games)} parties` : '',
		f.complete ? '' : f.late ? 'lu trop tard : sans les visiteurs' : `à ouvrir avant le ${dayName(f.readUntil)} au soir${left <= 1 ? ' : dernier jour' : ''}`,
	].filter(Boolean) };
}
