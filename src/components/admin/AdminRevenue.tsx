// /admin/revenus/: the studio's income in euros first (ads, Google Play and App Store in-app sales, net and paid),
// then the in-app sales from paid to net (AdminInApp), then the ad revenue per app from the LevelPlay Reporting API (every mediated network), through stats-admin: this
// month, the last 30 days and each of those days, with Unity Ads' own share; then a card for each app that sells
// without ads (Nino Rush): its in-app sales and the house videos it showed, which earn nothing.
import { formatLabel, formatRows, startsLine } from '../../lib/adFormats';
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { APP_NAMES, appColor, appKey, shownAppName, type AppKey } from '../../lib/appColors';
import { dailyByNetwork, networkColor, networkLabel, networkSplit, settledRevenue } from '../../lib/adNetworks';
import {
	STATS_LOCAL, StatsError, appStore, follow, overview, playOrders, purchases, rates, revenue, signInDown, statsMessage,
	type AppStoreSales, type Overview, type PlayOrders, type Purchases, type Rates, type Revenue, type RevenueApp, type RevenueDay, type RevenueNetwork,
} from '../../lib/statsAdmin';
import { SOURCES, approx, income, periodLine, since, withToday, type IncomeApp, type Source } from '../../lib/income';
import { inAppLines, storeCuts, type Cuts, type Lines } from '../../lib/inAppChain';
import { compareMonth } from '../../lib/revenueCompare';
import { inAppMonths } from '../../lib/inAppMonths';
import { readParts } from '../../lib/readParts';
import { RecentBuys } from './AdminRecentBuys';
import { InAppSales } from './AdminInApp';
import { useAdminSession } from './useAdminSession';
import { useTurn } from './useTurn';
import { Again, AppName, Bars, DayStack, Fresh, Help, Loading, Pill, Refresh, Tile, appStyle, type DaySeries, guarded } from './AdminParts';

const PLATFORMS: Record<string, string> = { android: 'Android', ios: 'iOS' };
const int = new Intl.NumberFormat('fr-FR');
const at = (d: string) => new Date(`${d}T12:00:00Z`);
const dayLabel = (d: string): string => at(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const firstLabel = (d: string): string => (d.endsWith('-01') ? `1er ${at(d).toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' })}` : dayLabel(d));
// LevelPlay takes AdMob's revenue a few times a day and settles it the next day; its report gives no time of its own.
const PARTIAL_DAY = 'Le dernier jour reste partiel : AdMob arrive par paliers, définitif le lendemain';
/** « Depuis le 1er novembre ». */
const Since = (monthStart: string): string => since(monthStart).replace(/^d/, 'D');

/** « 1–23 nov. », or « 25 oct.–23 nov. » across two months. */
function range(from: string, to: string): string {
	return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${dayLabel(to)}` : `${dayLabel(from)}–${dayLabel(to)}`;
}

function money(currency: string) {
	const f = new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 2 });
	return (n: number) => f.format(n);
}

function revenueMessage(e: unknown): string {
	if (signInDown(e)) return statsMessage(e);
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « revenue » : elle attend son redéploiement.";
	if (e instanceof StatsError && e.status === 503 && e.message === 'revenue not configured')
		return 'Les clés LevelPlay ne sont pas encore enregistrées (secrets LEVELPLAY_SECRET_KEY et LEVELPLAY_REFRESH_TOKEN de stats-admin).';
	if (e instanceof StatsError && e.status === 502) return "LevelPlay n'a pas répondu ou a refusé les clés (Secret Key et Refresh Token de My Account).";
	return statsMessage(e);
}

/** « Unity Ads 92,34 $US (62 %) · AdMob 45,10 $US (30 %) · … »; nothing for a report cached before the split. */
function unityPart(networks: RevenueNetwork[] | undefined, period: 'month' | 'last30', fmt: (n: number) => string): string | undefined {
	const parts = networkSplit(networks, period);
	return parts?.length ? parts.map((p) => `${p.name} ${fmt(p.amount)} (${p.percent} %)`).join(' · ') : undefined;
}

/** The networks' split stops at yesterday: said when the figure above it adds today. */
const byNetworkTo = (split: string | undefined, today: string | undefined): string | undefined => (split && today ? `jusqu'à hier : ${split}` : split);

const byDay = (days: RevenueDay[]) => new Map(days.map((d) => [d.date, d.revenue]));

/** One bar part per ad network when the report splits each day, else the app's single series. */
function appSeries(app: RevenueApp): DaySeries[] {
	const split = dailyByNetwork(app.days);
	if (!split?.length) return [{ key: app.name, label: app.name, color: appColor(app.name), byDay: byDay(app.days) }];
	return split.map((g) => ({ key: g.name, label: g.name, color: networkColor(g.name), byDay: g.byDay }));
}

const SOURCE_NAMES: Record<Source, string> = { ads: 'Publicité', play: 'Google Play', appstore: 'App Store' };
const SOURCE_COLORS: Record<Source, string> = { ads: 'var(--src-ads)', play: 'var(--src-play)', appstore: 'var(--src-appstore)' };
const eur = money('EUR');

/** What a source loaded, or why not. */
type Loaded<T> = { data: T | null; problem: string | null };

function sourceProblem(e: unknown, notSet: string): string {
	if (signInDown(e)) return statsMessage(e);
	if (e instanceof StatsError && e.status === 503 && /not configured$/.test(e.message)) return notSet;
	if (e instanceof StatsError && e.status === 400) return 'attend le redéploiement de stats-admin';
	if (e instanceof StatsError && e.status === 502) return "n'a pas répondu";
	return statsMessage(e);
}

/** « chiffres du … » when a source's copy is an old one, its read having failed. */
const staleOf = (...xs: unknown[]): string | null => {
	const at = xs.map((x) => (x as { stale?: string } | null)?.stale).find(Boolean);
	return at ? `chiffres du ${clock(at)}, lecture échouée` : null;
};
const clock = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

const PARTS = {
	revenue: 'la publicité (LevelPlay)', orders: 'Google Play', apple: "l'App Store", rates: 'les taux de la BCE',
	seen: 'les achats vus par les applis (Umami)', stats: 'les statistiques des applis (Umami)',
};
type Part = keyof typeof PARTS;
const NO_PLAY_KEY = 'clé Google Play non posée', NO_APPLE_KEY = 'clé App Store non posée';
/** Past this the page no longer waits: « Actualiser » is free again. The function itself may take over two minutes. */
const WAIT_MS = 60_000;

/** The studio's income in euros: each source this month and over 30 days, a bar per day, then per app. */
function Income({ left, ads, orders, apple, seen, seenFailed, fx, cuts }: { left: readonly Part[]; ads: Revenue | null; orders: Loaded<PlayOrders>; apple: Loaded<AppStoreSales>; seen: Purchases | null; seenFailed: boolean; fx: Loaded<Rates>; cuts: Cuts }) {
	const r = income({ revenue: ads, orders: orders.data, apple: apple.data, seen, rates: fx.data, now: new Date(), cuts });
	const total = (period: 'month' | 'last30') => SOURCES.reduce((n, s) => n + r[period][s].net, 0);
	const month = periodLine(r, 'month'), last30 = periodLine(r, 'last30');
	// A store without its report counts the purchases its apps saw: said, not a fault. Nothing at all is one.
	const waits = { ads: !ads && left.includes('revenue'), play: !orders.data && left.includes('orders'), appstore: !apple.data && left.includes('apple') };
	const partial = waits.ads || waits.play || waits.appstore || (!seen && left.includes('seen'));
	const status = (s: Source): ReactNode => {
		if (waits[s]) return <Pill tone="plain">lecture en cours</Pill>;
		if (s === 'ads') return ads ? null : <Pill tone="warn">pas lu</Pill>;
		const from = r.inAppFrom[s], problem = s === 'play' ? orders.problem : apple.problem;
		if (from === 'apps' && seen?.stale) return <Pill tone="warn" title={`Lecture : ${seen.stale}`}>achats vus par les applis, liste du {clock(seen.generatedAt)} : lecture échouée, Actualiser</Pill>;
		if (from === 'apps') return <Pill tone="plain" title={problem ? `Relevé du store : ${problem}` : undefined}>achats vus par les applis, pas le relevé</Pill>;
		if (from) return null;
		return <Pill tone="warn">{seenFailed ? 'lecture échouée, Actualiser' : problem ?? 'pas lu'}</Pill>;
	};
	const paid30 = (s: Source): string => (s === 'ads' ? (r.adsPaid ? money(r.adsPaid.currency)(r.adsPaid.last30) : '–') : eur(r.last30[s].gross));
	const adsMonth = withToday(r.month.ads.net, r.adsToday, 'EUR');
	const first = r.days[0];
	const last = r.days[r.days.length - 1];
	return (
		<section className="ak-income">
			<header className="ak-section"><h2>Tout compris <small>en euros, net</small></h2>{partial && <Pill tone="warn">total incomplet : lecture en cours</Pill>}{(seenFailed || seen?.stale) && <Pill tone="warn">total incomplet : achats des applis non relus</Pill>}{staleOf(ads, orders.data, apple.data) && <Pill tone="warn">{staleOf(ads, orders.data, apple.data)}</Pill>}</header>
			<div className="ak-tiles">
				<Tile label={`${Since(r.monthStart)} · ${range(r.monthStart, last)}`} value={month.estimate ? approx(month.estimate.total) : eur(month.total)}
					sub={<>{month.estimate && <>estimatif, aujourd'hui inclus<br />{month.estimate.split}<br /></>}{month.sum}{month.paid.map((l) => <Fragment key={l}><br />{l}</Fragment>)}</>} />
				<Tile label={`30 derniers jours · ${range(first, last)}`} value={eur(last30.total)} sub={<>{last30.sum}{last30.paid.map((l) => <Fragment key={l}><br />{l}</Fragment>)}</>} />
				<Tile label={`Publicité · ${since(r.monthStart)}`} value={adsMonth.value} sub={<>LevelPlay, toutes régies{adsMonth.split && <><br />{adsMonth.split}</>}<br />{PARTIAL_DAY}</>} />
				<Tile label={`Achats intégrés · ${since(r.monthStart)}`} value={eur(r.month.play.net + r.month.appstore.net)} sub={`Google Play ${eur(r.month.play.net)} · App Store ${eur(r.month.appstore.net)}`} />
			</div>
			{month.net && <p className="ak-note">{month.net.replace(/^n/, 'N')}.</p>}
			<div className="pa-card ak-card">
				<div className="as-scroll">
					<table className="ak-table ak-num ak-sources">
						<thead><tr><th scope="col">Source</th><th scope="col">{Since(r.monthStart)}</th><th scope="col">30 derniers jours</th><th scope="col" className="ak-wide">Payé, 30 derniers jours</th></tr></thead>
						<tbody>
							{SOURCES.map((s) => (
								<tr key={s}>
									<th scope="row"><span className="ak-app" style={{ '--app': SOURCE_COLORS[s] } as CSSProperties}><i aria-hidden="true" />{SOURCE_NAMES[s]}</span>{status(s)}</th>
									<td>{eur(r.month[s].net)}</td>
									<td>{eur(r.last30[s].net)}</td>
									<td className="ak-wide">{paid30(s)}</td>
								</tr>
							))}
							<tr className="ak-total">
								<th scope="row">Total</th><td>{eur(total('month'))}</td><td>{eur(total('last30'))}</td><td className="ak-wide" />
							</tr>
						</tbody>
					</table>
				</div>
				<DayStack days={r.days} unit={eur} partial series={SOURCES.map((s) => ({ key: s, label: SOURCE_NAMES[s], color: SOURCE_COLORS[s], byDay: r.byDay[s] }))} />
				{r.apps.length > 0 && (
					<div className="as-scroll">
						<table className="ak-table ak-num">
							<thead><tr><th scope="col">Par appli · 30 derniers jours</th><th scope="col" className="ak-wide">Publicité</th><th scope="col" className="ak-wide">Google Play</th><th scope="col" className="ak-wide">App Store</th><th scope="col">Total</th></tr></thead>
							<tbody>
								{r.apps.map((a) => (
									<tr key={a.key}>
										<th scope="row"><AppName name={a.name} /></th>
										<td className="ak-wide">{a.ads ? eur(a.ads) : '–'}</td>
										<td className="ak-wide">{a.play ? eur(a.play) : '–'}</td>
										<td className="ak-wide">{a.appstore ? eur(a.appstore) : '–'}</td>
										<td>{eur(a.total)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
				<Help>
					<p>
						Net : ce qui revient au studio. Publicité : ce que les régies annoncent à LevelPlay, entre entreprises, sans TVA ;
						Unity verse la part d'Unity Ads et d'ironSource, Google celle d'AdMob, et chacune peut la corriger en fin de mois.
						« Payé » la donne en dollars, avant conversion. App Store : les « Developer Proceeds » d'Apple, après sa part et la TVA. Google Play :
						une estimation, le prix hors taxes moins les {Math.round(cuts.play * 100)} % de Google. Payé : ce que les acheteurs ont
						payé. Sans le relevé d'un store, ses achats sont ceux que les applis ont vus, pas ceux du relevé de Google ou
						d'Apple (réels seulement, au prix du catalogue en France ; net = payé − TVA (20 %) − commission du store, au taux choisi plus bas,
						une estimation : la TVA dépend du pays de l'acheteur) ; c'est le même compte que l'accueil de l'admin.
					</p>
					<p>
						{fx.data
							? `Converti au taux BCE du ${dayLabel(fx.data.date)} : 1 € = ${(fx.data.perEur.USD ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 4 })} $US.`
							: `Taux BCE ${fx.problem ?? 'pas lu'} : seuls les montants en euros comptent.`}
						{r.unconverted.length > 0 && ` Sans taux, donc laissés de côté : ${r.unconverted.join(', ')}.`}
						{' '}L'App Store compte en jours du Pacifique et s'arrête à hier ; les autres en jours UTC, jusqu'à aujourd'hui.
					</p>
				</Help>
			</div>
		</section>
	);
}

/** `app` stops at yesterday (settledRevenue); `to` is LevelPlay's today, added to the month as an estimate. */
export function AppCard({ app, fmt, currency, to, monthStart, starts, title = shownAppName(app.name) }: { app: RevenueApp; fmt: (n: number) => string; currency: string; to: string; monthStart: string; starts: string | null; title?: string }) {
	const month = withToday(app.month, app.days.find((d) => d.date === to)?.revenue ?? 0, currency);
	const split = byNetworkTo(unityPart(app.networks, 'month', fmt), month.split);
	return (
		<article className="pa-card ak-appcard" style={appStyle(app.name)}>
			<header>
				<h2><i aria-hidden="true" />{title}</h2>
				{app.platforms.length > 1 && (
					<small>{app.platforms.map((p) => `${PLATFORMS[p.platform] ?? p.platform} ${fmt(p.month)}`).join(' · ')} {since(monthStart)}</small>
				)}
			</header>
			<div className="ak-nums">
				<div><span>{Since(monthStart)}</span><strong>{month.value}</strong><small>{month.split}{month.split && split && <br />}{split}</small></div>
				<div><span>30 derniers jours</span><strong>{fmt(app.last30)}</strong><small>{unityPart(app.networks, 'last30', fmt)}</small></div>
				<div><span>Affichages</span><strong>{int.format(app.impressions30)}</strong><small>sur les 30 derniers jours</small></div>
			</div>
			<DayStack days={app.days.map((d) => d.date)} series={appSeries(app)} unit={fmt} partial partialNote="chiffres partiels LevelPlay" />
			{!!app.formats?.length && (
				<div className="as-scroll">
					<table className="ak-table ak-num ak-formats">
						<caption>Par format et régie, 30 derniers jours, en dollars US</caption>
						<thead><tr><th scope="col">Format</th><th scope="col">Régie</th><th scope="col">Vues</th><th scope="col">Revenu</th></tr></thead>
						<tbody>
							{formatRows(app.formats).map((f) => (
								<tr key={`${f.format}|${f.network}`}>
									<th scope="row">{f.first ? formatLabel(f.format) : ''}</th>
									<td className="ak-name">{f.name}</td>
									<td>{int.format(f.impressions)}</td>
									<td>{f.revenue.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
			{starts && <p className="as-muted">Selon l'appli, 28 derniers jours : {starts}.</p>}
		</article>
	);
}

/** The apps with no ad network: they always get a card, sales or not. */
const NO_ADS: readonly AppKey[] = ['nino-rush'];

/** The house videos an app showed over Umami's 28 days (house_ad_show), null when unread. */
function houseShows(o: Overview | null, key: string): number | null {
	const site = o?.apps.find((a) => appKey(a.name, a.domain) === key);
	return site?.ads ? site.ads.reduce((n, r) => n + r.show, 0) : null;
}

/** An app that sells without ads: its in-app sales in euros, net, and the house videos it showed. */
export function InAppCard({ name, app, days, monthStart, shows }: { name: string; app: IncomeApp | undefined; days: string[]; monthStart: string; shows: number | null }) {
	const a = app?.inApp;
	return (
		<article className="pa-card ak-appcard" style={appStyle(name)}>
			<header>
				<h2><i aria-hidden="true" />{shownAppName(name)}</h2>
				<small>sans publicité · achats en euros, net</small>
			</header>
			<div className="ak-nums">
				<div><span>{Since(monthStart)}</span><strong>{eur(a?.month ?? 0)}</strong><small>achats intégrés</small></div>
				<div><span>30 derniers jours</span><strong>{eur(a?.last30 ?? 0)}</strong><small>{eur(a?.paid30 ?? 0)} payés</small></div>
				<div><span>Vidéos maison</span><strong>{shows === null ? '–' : int.format(shows)}</strong><small>{shows === null ? 'pas lues' : 'sur 28 jours, sans revenu'}</small></div>
			</div>
			<DayStack days={days} series={[{ key: name, label: name, color: appColor(name), byDay: a?.days ?? new Map() }]} unit={eur} partial />
		</article>
	);
}

/** This month up to yesterday, one line per dashboard that shows the same thing. */
function CompareTable({ ads, sold, fx }: { ads: Revenue | null; sold: Lines; fx: Loaded<Rates> }) {
	const { from, to, rows } = compareMonth({ revenue: ads, sold, rates: fx.data, now: new Date() });
	if (!rows.length) return null;
	const usd = money('USD');
	return (
		<section className="pa-card ak-card ak-compare">
			<header><h2>Comparer <small>{range(from, to)}, sans aujourd'hui</small></h2></header>
			<div className="as-scroll">
				<table className="ak-table ak-num">
					<thead><tr><th scope="col">Sur cette page</th><th scope="col">Dollars</th><th scope="col">Euros</th><th scope="col" className="ak-wide ak-where">Fiabilité</th><th scope="col" className="ak-wide ak-where">Où le comparer</th></tr></thead>
					<tbody>
						{rows.map((r) => (
							<tr key={r.key} className={r.total ? 'ak-total' : undefined}>
								<th scope="row">{r.label}<small className="ak-under">{r.status} · {r.where}</small></th>
								<td>{r.usd === null ? '–' : usd(r.usd)}</td>
								<td>{r.eur === null ? '–' : eur(r.eur)}</td>
								<td className="ak-wide ak-where">{r.status}</td>
								<td className="ak-wide ak-where">{r.where}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<Help>
				<p>
					Chaque tableau de bord ne montre que sa part : Unity Ads, ironSource et AdMob s'additionnent pour faire « Toutes les
					pubs ». C'est cette ligne-là qui doit égaler LevelPlay.
				</p>
				<p>
					« Estimation » : la source peut encore corriger ce chiffre, par exemple quand Google retire les clics non valables en fin de
					mois. « Relevé du store » : les ventes lues chez Google ou Apple. « Vu par les applis » : le relevé manque. Un chiffre n'est
					définitif qu'une fois le mois clos : voir « Par mois » dans les achats intégrés.
				</p>
				<p>
					De petits écarts sont normaux : LevelPlay compte en jours UTC, AdMob dans le fuseau de ton compte, l'App Store à l'heure du
					Pacifique, et cette page convertit tout au taux BCE du jour.
				</p>
			</Help>
		</section>
	);
}

function Studio({ data, fmt }: { data: Revenue; fmt: (n: number) => string }) {
	// The sums stop at yesterday, like the summary above: LevelPlay's today is only the chart's partial bar.
	const settled = settledRevenue(data);
	const { total, apps } = settled;
	const days = total.days.map((d) => d.date);
	const yesterday = total.days[total.days.length - 2];
	const until = yesterday?.date ?? data.to;
	const week = total.days.slice(-8, -1);
	const month = withToday(total.month, total.days.find((d) => d.date === data.to)?.revenue ?? 0, data.currency);
	const end = month.split ? data.to : until;
	const split = byNetworkTo(unityPart(total.networks, 'month', fmt), month.split);
	const shows = apps.reduce((n, a) => n + a.impressions30, 0);
	// The report starts on the month's first day when nothing came in before it: both totals are then the same.
	const before = total.days.filter((d) => d.date < data.monthStart);
	const nothingBefore = before.length > 0 && before.every((d) => d.revenue === 0) && total.last30 > 0;
	return (
		<>
			<div className="ak-tiles">
				<Tile label={`${Since(data.monthStart)}${end >= data.monthStart ? ` · ${range(data.monthStart, end)}` : ''}`} value={month.value}
					sub={month.split ? <>{month.split}{split && <><br />{split}</>}</> : split} />
				<Tile label={`30 derniers jours · ${range(settled.from, until)}`} value={fmt(total.last30)} sub={unityPart(total.networks, 'last30', fmt)} />
				{yesterday && <Tile label={`Hier · ${dayLabel(yesterday.date)}`} value={fmt(yesterday.revenue)} sub={`${fmt(week.reduce((s, d) => s + d.revenue, 0) / Math.max(1, week.length))} par jour sur 7 jours`} />}
				<Tile label="Affichages · 30 derniers jours" value={int.format(shows)} sub={`${apps.length} ${apps.length > 1 ? 'applis' : 'appli'}`} />
			</div>
			{nothingBefore && (
				<p className="ak-note">
					LevelPlay ne compte aucun revenu avant le {firstLabel(data.monthStart)} : les chiffres {since(data.monthStart)} et des 30 derniers jours sont donc égaux, et ce
					que Unity compte en octobre a été gagné hors LevelPlay.
				</p>
			)}
			<section className="pa-card ak-card">
				<header><h2>Par jour <small>en dollars US, jours UTC</small></h2></header>
				<DayStack days={days} unit={fmt} partial partialNote="chiffres partiels LevelPlay"
					series={apps.map((a) => ({ key: a.name, label: a.name, color: appColor(a.name), byDay: byDay(a.days) }))} />
				{apps.length > 0 && (
					<Help label="Jour par jour">
						<div className="as-scroll">
							<table className="ak-table ak-num">
								<thead><tr><th scope="col">Jour</th>{apps.map((a) => <th scope="col" key={a.name}><AppName name={a.name} /></th>)}<th scope="col">Total</th></tr></thead>
								<tbody>
									{[...total.days].reverse().map((d) => (
										<tr key={d.date}>
											<th scope="row">{dayLabel(d.date)}</th>
											{apps.map((a) => <td key={a.name}>{fmt(a.days.find((x) => x.date === d.date)?.revenue ?? 0)}</td>)}
											<td>{fmt(d.revenue)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</Help>
				)}
			</section>
			<div className="pa-card ak-pair">
				<section>
					<h2>Par appli <small>30 derniers jours</small></h2>
					<Bars format={fmt} empty="aucun revenu" rows={apps.map((a) => ({ key: a.name, label: a.name, value: a.last30, color: appColor(a.name) }))} />
				</section>
				<section className="ak-netbars">
					<h2>Par régie <small>30 derniers jours, noms de LevelPlay</small></h2>
					{total.networks ? (
						<Bars format={fmt} empty="aucun revenu" rows={total.networks.map((n) => ({ key: n.network, label: networkLabel(n), value: n.last30, color: 'var(--sc-muted)' }))} />
					) : <p className="as-muted">Relevé d'avant le détail par régie : « Actualiser » le relit.</p>}
				</section>
			</div>
			<Help>
				<p>
					Les revenus publicitaires gagnés selon LevelPlay, toutes régies comprises (ironSource Ads, Unity Ads…), en dollars
					US, par jour UTC ; le dernier jour, plus clair, est en cours. « Dont Unity Ads » est le chiffre à comparer au tableau
					de bord Unity, qui ne compte que sa régie.
				</p>
				<p>Le solde disponible au versement (« available balance » de Unity) n'est dans aucune API : il reste à lire dans le tableau de bord.</p>
				{!!data.fields?.length && <p>Champs reçus de LevelPlay : {data.fields.join(', ')}.</p>}
			</Help>
		</>
	);
}

function AdminRevenue() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Revenue | null>(null);
	const [orders, setOrders] = useState<Loaded<PlayOrders>>({ data: null, problem: null });
	const [apple, setApple] = useState<Loaded<AppStoreSales>>({ data: null, problem: null });
	const [fx, setFx] = useState<Loaded<Rates>>({ data: null, problem: null });
	const [seen, setSeen] = useState<Purchases | null>(null);
	const [seenFailed, setSeenFailed] = useState(false);
	const [stats, setStats] = useState<Overview | null>(null);
	const [left, setLeft] = useState<readonly Part[]>([]);
	const [late, setLate] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	const turn = useTurn();

	async function load(refresh = false) {
		const alive = turn();
		setMessage(null);
		const settle = <T,>(p: Promise<T>, set: (l: Loaded<T>) => void, notSet: string) =>
			p.then((d) => { if (alive()) set({ data: d, problem: null }); }).catch((e: unknown) => { if (alive()) set({ data: null, problem: sourceProblem(e, notSet) }); });
		await readParts<Part>({
			revenue: () => revenue(refresh).then((d) => { if (alive()) setData(d); }).catch((e: unknown) => { if (alive()) setMessage(revenueMessage(e)); }),
			orders: () => settle(playOrders(refresh), setOrders, NO_PLAY_KEY),
			apple: () => settle(appStore(refresh), setApple, NO_APPLE_KEY),
			rates: () => settle(rates(), setFx, 'pas lu'),
			seen: () => follow(purchases, (p) => { setSeen(p); setSeenFailed(false); }, alive, refresh).catch(() => { if (alive()) { setSeen(null); setSeenFailed(true); } }),
			stats: () => follow(overview, setStats, alive, refresh).catch(() => { if (alive()) setStats(null); }),
		}, (still, tooLong) => {
			if (!alive()) return;
			setLeft(still);
			setLate(tooLong);
		}, WAIT_MS);
	}

	useEffect(() => {
		if (signedIn) void load();
		// Once signed in: load only starts a reading, a new render's copy changes nothing.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [signedIn]);

	if (!ready) return <Loading />;
	if (!signedIn)
		return (
			<div className="pa-card as-signin">
				<p>Les revenus sont réservés à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	const waiting = left.length > 0, busy = waiting && !late;
	const names = new Intl.ListFormat('fr').format(left.map((k) => PARTS[k]));
	// Without the day's rates every amount in dollars would be left out: the euros wait for them, no longer than the page does.
	const inEuros = !!fx.data || !left.includes('rates') || late;
	const sales = inEuros && !!(orders.data || apple.data || seen);
	const fmt = money(data?.currency ?? 'USD');
	const { cuts, read } = storeCuts(orders.data, apple.data);
	const now = new Date();
	const r = income({ revenue: data, orders: orders.data, apple: apple.data, seen, rates: fx.data, now, cuts });
	const sold = inAppLines({ orders: orders.data, apple: apple.data, seen, rates: fx.data, cuts, now });
	// An app with ads but no LevelPlay revenue yet is not « sans publicité »: only the apps with no ad network get a card.
	const withAds = new Set((data?.apps ?? []).map((a) => appKey(a.name) ?? a.name));
	// Nor before a sale was read: « 0,00 € » would stand for figures nobody has.
	const noAds = sales && (stats || late || !left.includes('stats')) && (data || late || !left.includes('revenue')) ? NO_ADS.filter((k) => !withAds.has(k)) : [];
	return (
		<div className="as-root">
			<div className="pa-bar">
				<span className="as-muted">
					{data && <Fresh at={data.generatedAt} source="revenue" label="Pubs relevées" />}
					{orders.data && <Fresh at={orders.data.generatedAt} source="orders" label="Google Play relevé" />}
					{apple.data && <Fresh at={apple.data.generatedAt} source="appstore" label="App Store relevé" />}
				</span>
				<Again on={seen?.reading} />
				<Refresh busy={busy} onClick={() => void load(true)} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			{orders.problem === NO_PLAY_KEY && <p className="pa-card as-error">La clé de Google Play n'est pas posée sur le serveur : ses ventes ne peuvent pas être lues.</p>}
			{apple.problem === NO_APPLE_KEY && <p className="pa-card as-error">La clé de l'App Store n'est pas posée sur le serveur : ses ventes ne peuvent pas être lues.</p>}
			{busy && <Loading card>Encore en lecture : {names}. Le reste s'affiche au fur et à mesure.</Loading>}
			{waiting && late && <p className="pa-card as-muted" role="status">Pas de réponse en une minute : {names}. Ces chiffres s'afficheront s'ils arrivent ; sinon, « Actualiser » les redemande.</p>}
			{sales && (
				<RecentBuys sold={sold} months={inAppMonths({ orders: orders.data, apple: apple.data, rates: fx.data, cuts, now })} cuts={cuts} read={read} />
			)}
			{inEuros && (data || orders.data || apple.data || seen) && <Income left={left} ads={data} orders={orders} apple={apple} seen={seen} seenFailed={seenFailed} fx={fx} cuts={cuts} />}
			{inEuros && <CompareTable ads={data} sold={sold} fx={fx} />}
			{sales && (
				<InAppSales sold={sold} days={r.days} apps={r.apps} adsTotal={r.last30.ads.net} />
			)}
			{data && <header className="ak-section"><h2>Publicité <small>LevelPlay, en dollars US</small></h2></header>}
			{data && <Studio data={data} fmt={fmt} />}
			{data && !data.apps.length && <p className="pa-card as-muted">LevelPlay ne donne aucun revenu sur ces 30 jours.</p>}
			{((data && data.apps.length > 0) || noAds.length > 0) && (
				<div className="ak-apps">
					{data && settledRevenue(data).apps.map((a) => <AppCard key={a.name} app={a} fmt={fmt} currency={data.currency} to={data.to} monthStart={data.monthStart} starts={startsLine(appKey(a.name) ? stats?.apps.find((s) => appKey(s.name, s.domain) === appKey(a.name))?.adStarts : null)} />)}
					{noAds.map((k) => {
						const app = r.apps.find((a) => a.key === k);
						return <InAppCard key={k} name={app?.name ?? APP_NAMES[k as AppKey] ?? k} app={app} days={r.days} monthStart={r.monthStart} shows={houseShows(stats, k)} />;
					})}
				</div>
			)}
		</div>
	);
}

export default guarded(AdminRevenue);
