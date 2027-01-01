// /admin/: one tile per admin page. Once signed in, the tiles show each page's key figure: the visitors from
// stats-admin with the in-app sales of the last 7 days, the month's revenue in euros (ads and in-app purchases, the
// same count as /admin/revenus/), what waits on the studio board, the stores' ratings, and the house ads from the
// catalogue online. Two or three short lines under each figure, the rest folded under « Détails » (Raphaël,
// 18-12-2026: « les infos importantes condensées et un bouton détails si on veut plus d'infos »).
// « En ce moment » counts who is in each app now and reloads every 2 minutes; the other cards every 30 in a visible
// tab (the ad revenue every 5), keep their figures while they do, and badge what moved.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { accountLabel, signOut } from '../../lib/meetupAuth';
import GoogleSignIn from './GoogleSignIn';
import { STATS_LOCAL, StatsError, appStore, board, campaigns, follow, forgetFigures, live, monthFigures, overview, playOrders, purchases, dbFigures, quotas, rates, ranks, ranksPeek, revenue, reviews, statsMessage, totals, type DbFigures, type Quotas, type Ranks, type Reviews } from '../../lib/statsAdmin';
import { reviewTile } from '../../lib/reviews';
import { ranksTile } from '../../lib/ranks';
import { isDue } from '../../lib/freshness';
import { homeIncome, latestAds, revenueTile, weekLine, weekShort, type HomeMoney } from '../../lib/homeRevenue';
import { readHomeMoney } from '../../lib/homeMoney';
import { copyNote, ADS_RELOAD_MS, LIVE_RELOAD_MS, NO_TRACK, dbSizeLine, deltaLabel, dueReload, houseAdLines, liveShort, liveTile, statsShort, testLines, track, trendLine, waitLines, type Track } from '../../lib/adminHome';
import { readBetaBuild } from '../../lib/betaBuild';
import { TEST_APPS } from '../../data/testBuilds';
import { readTesterCode } from '../../lib/testerCode';
import type { Live, MonthFigures, Overview } from '../../lib/statsAdmin';
import pgVersion from '../../../public/jeux/petanque/version.json';
import type { Catalog } from '../../../supabase/functions/_shared/promoRules.mjs';
import { useAdminSession } from './useAdminSession';
import { campaignTile } from './AdminCampaigns';
import { AppName, Fresh, Help, Loading, Spin, guarded } from './AdminParts';
import { shownAppName } from '../../lib/appColors';
import { quotaTile } from '../../lib/quotas';
import { FIRST_READ, finishedMonths, monthTile } from '../../lib/monthRecap';
import { projectHref, projectKey, topProjects, type TopBy, type TopRow as Ranked } from '../../lib/adminProject';

const int = new Intl.NumberFormat('fr-FR');
const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
// The studio's apps in the order of their colours.
const APPS = ['Pétanque Game', 'Dragon Gems', 'Pétanque Meet', 'Nino Rush', 'Pétanque Scan'];
// With « presence »: « lobby », Pétanque Game 1.0.26 on counts in Unity's sessions and no longer beats app-presence.
const LOBBY = (pgVersion as { presence?: string }).presence === 'lobby' ? ['Pétanque Game'] : [];

const PLAY_INTERNAL = TEST_APPS.filter((a) => a.playInternal);

/** `lines`: two or three short ones under the figure; `more`: the rest, folded under « Détails »; `wait`: not answered yet. */
interface Tile { href: string; title: string; text: string; figure?: ReactNode; delta?: string; up?: boolean; lines?: (string | undefined)[]; more?: (string | undefined)[]; fresh?: ReactNode; top?: boolean; wait?: boolean; links?: { label: string; href: string }[] }
type Build = { name: string; version: string; date: Date | null };
type Money = HomeMoney & { why: string };
const TICK_MS = 60_000;
// The Projets tile's ranks shown; the others are under « Détails ».
const TOP_SHOWN = 3;
/** Why the purchases did not come: the stats not set up, the function not redeployed, or no answer. */
export function whyMissing(e: unknown): string {
	if (e instanceof StatsError && e.status === 503) return 'statistiques non branchées';
	if (e instanceof StatsError && e.status === 400) return 'attend le redéploiement';
	return "n'ont pas répondu";
}

function AdminHome({ testers }: { testers?: string }) {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [ov, setOv] = useState<Overview | null>(null);
	// undefined until the db action answers: no line rather than a false « pas lue ».
	const [dbSize, setDbSize] = useState<DbFigures['size'] | undefined>(undefined);
	const [waitList, setWaitList] = useState<string[]>([]);
	const [waitMore, setWaitMore] = useState<string[]>([]);
	const [builds, setBuilds] = useState<Build[]>([]);
	const [moved, setMoved] = useState<Track>(NO_TRACK);
	const lastAt = useRef(0);
	const liveAt = useRef(0);
	const adsAt = useRef(0);
	const [now, setNow] = useState<Live | null>(null);
	const [liveError, setLiveError] = useState<string | null>(null);
	const lastMoney = useRef<Money | null>(null);
	const [statsError, setStatsError] = useState<string | null>(null);
	const [ads, setAds] = useState<number | null>(null);
	const [ad, setAd] = useState<ReturnType<typeof campaignTile>>(null);
	const [adCopy, setAdCopy] = useState<{ generatedAt: string; reading?: boolean } | null>(null);
	const [waits, setWaits] = useState<number | null>(null);
	const [rated, setRated] = useState<Reviews | null>(null);
	const [ranked, setRanked] = useState<Ranks | null>(null);
	const [limits, setLimits] = useState<Quotas | null>(null);
	const [recap, setRecap] = useState<MonthFigures | null>(null);
	const [signInError, setSignInError] = useState<string | null>(null);
	// Every money source at once, so a figure never switches source as the answers come in.
	const [money, setMoney] = useState<Money | null>(null);
	const [topBy, setTopBy] = useState<TopBy>('visitors');
	// The sources that answered once, well or not: a tile without its figure turns until then.
	const [read, setRead] = useState<ReadonlySet<string>>(new Set());
	const signedIn = STATS_LOCAL || !!session;

	useEffect(() => {
		if (!signedIn) return;
		const done = (key: string) => () => setRead((s) => (s.has(key) ? s : new Set(s).add(key)));
		const note = (key: string, value: number) => setMoved((t) => track(t, key, value));
		// A failed reload keeps the figures already shown: only an answer replaces them.
		let on = true;
		const show = (next: Money) => {
			lastMoney.current = next;
			setMoney(next);
			const counted = homeIncome(next);
			const total = revenueTile(counted).total;
			// Keyed by the month: a new month's first reading starts afresh instead of showing a big minus.
			if (total !== undefined) note(`revenue:${counted.monthStart}`, total);
		};
		// Between two reloads, the ads alone: the purchases' reading is a long one for the statistics server.
		const readAds = () => revenue().then((ad) => {
			const m = lastMoney.current;
			if (on && m) show({ ...m, money: latestAds(ad, m.money), now: new Date() });
		}).catch(() => undefined);
		const readMoney = (current: () => boolean) => readHomeMoney({ revenue, orders: playOrders, apple: appStore, purchases, rates }, () => lastMoney.current,
			(next, noBuys) => show({ ...next, why: noBuys && !next.seen ? whyMissing(noBuys) : '' }), current);
		// A reload ends the questions of the one before: a tab hidden for long would come back with both.
		let round = 0;
		const load = () => {
			const mine = ++round;
			const alive = () => on && round === mine;
			follow(overview, (o) => {
				setOv(o);
				setStatsError(null);
				// Apps still being read would show as a drop.
				if (!o.pending?.length) note('visitors', totals(o).visitors7);
			}, alive).catch((e) => setStatsError(statsMessage(e))).finally(done('overview'));
			void readMoney(alive).finally(done('money'));
			reviews().then((r) => {
				setRated(r);
				note('reviews', r.reviews.length);
			}).catch(() => undefined).finally(done('reviews'));
			// The home starts the ranks' reading itself once the last one is past its 2 h: no schedule reads them.
			const readRanks = () => ranks().then(setRanked).catch(() => undefined);
			dbFigures().then((d) => setDbSize(d.size ?? null)).catch(() => undefined);
			ranksPeek().then((r) => {
				setRanked(r);
				if (isDue(r.generatedAt, 'ranks', new Date())) void readRanks();
			}).catch((e) => {
				return e instanceof StatsError && e.status === 404 ? readRanks() : undefined;
			}).finally(done('ranks'));
			follow(campaigns, (r) => {
				const tile = campaignTile(r.campaigns);
				setAd(tile);
				setAdCopy(r);
				if (tile) note('taps', tile.taps);
			}, alive).catch(() => undefined).finally(done('campaigns'));
			// The month's reading is the recap page's: the home only looks at what is kept.
			const [last] = finishedMonths(new Date());
			(last >= FIRST_READ ? monthFigures(last, 'peek').then(setRecap) : Promise.resolve()).catch(() => undefined).finally(done('month'));
			quotas().then(setLimits).catch(() => undefined).finally(done('quotas'));
			board().then((b) => {
				const n = b.apps.reduce((k, a) => k + a.waits.length, 0);
				setWaits(n);
				setWaitList(waitLines(b, 1));
				setWaitMore(waitLines(b, Infinity).slice(1));
				note('waits', n);
			}).catch(() => undefined).finally(done('board'));
			// The testers' manifests the /tests/ page reads: public, one small file per app.
			void Promise.all(TEST_APPS.filter((a) => a.latest).map((a) => fetch(`${a.latest}?t=${Date.now()}`, { cache: 'no-store' })
				.then((r) => (r.ok ? r.json() : null))
				.then((j) => {
					const b = j ? readBetaBuild(j) : null;
					return b ? { name: a.name, version: b.version, date: b.date } : null;
				})
				.catch(() => null)))
				.then((all) => setBuilds((old) => {
					const fresh = all.filter((b) => b !== null);
					return [...fresh, ...old.filter((b) => !fresh.some((f) => f.name === b.name))];
				})).finally(done('tests'));
			fetch('/promo/v1/catalog.json', { cache: 'no-cache' })
				.then((r) => (r.ok ? r.json() : null))
				.then((c: Catalog | null) => {
					if (!c) return;
					const n = c.entries.filter((e) => (e.weight ?? 1) > 0).length;
					setAds(n);
					note('ads', n);
				})
				.catch(() => undefined)
				.finally(done('ads'));
		};
		const loadLive = () => {
			live().then((l) => {
				setNow(l);
				setLiveError(null);
			}).catch((e) => setLiveError(e instanceof StatsError && e.status === 400 ? 'attend le redéploiement de stats-admin' : statsMessage(e))).finally(done('live'));
		};
		const tick = () => {
			if (dueReload(document.visibilityState, liveAt.current, Date.now(), LIVE_RELOAD_MS)) {
				liveAt.current = Date.now();
				loadLive();
			}
			if (dueReload(document.visibilityState, lastAt.current, Date.now())) {
				lastAt.current = adsAt.current = Date.now();
				load();
			} else if (dueReload(document.visibilityState, adsAt.current, Date.now(), ADS_RELOAD_MS)) {
				adsAt.current = Date.now();
				void readAds();
			}
		};
		tick();
		const id = window.setInterval(tick, TICK_MS);
		document.addEventListener('visibilitychange', tick);
		return () => {
			on = false;
			window.clearInterval(id);
			document.removeEventListener('visibilitychange', tick);
		};
	}, [signedIn]);

	const counted = money ? homeIncome(money) : null;
	const month = counted ? revenueTile(counted) : { lines: [], more: [] };
	const stats = ov ? totals(ov) : null;
	const tests = testLines(builds);
	const stars = rated ? reviewTile(rated, new Date()) : null;
	const charts = ranked ? ranksTile(ranked) : null;
	const [overMonth] = finishedMonths(new Date());
	const monthOver = overMonth ? monthTile(overMonth, recap, new Date()) : null;
	const quota = limits ? quotaTile(limits, new Date()) : null;
	const badge = (key: string, unit?: string): Pick<Tile, 'delta' | 'up'> => {
		const d = moved.delta[key];
		return d ? { delta: deltaLabel(d, unit), up: d > 0 } : {};
	};
	const present = now ? liveTile(now, LOBBY) : null;
	const wait = (key: string) => signedIn && !read.has(key);
	const top = topProjects(ov, counted?.apps ?? null, topBy);
	const tiles: Tile[] = [
		{
			href: '/admin/stats/', title: 'En ce moment', text: 'Les personnes dans chaque appli, à deux minutes près.', wait: wait('live'),
			figure: present ? int.format(present.total) : undefined,
			lines: present && now ? [`personne${present.total > 1 ? 's' : ''} en ce moment`, ...liveShort(now, LOBBY)] : [liveError ?? undefined],
			more: present?.lines,
		},
		{ href: '/admin/projet/', title: 'Projets', text: 'Chaque projet sur une page : versions, base de données, statistiques, revenus et avis.', top: true, wait: wait('overview') || wait('money') },
		{
			href: '/admin/stats/', title: 'Statistiques', text: 'Visiteurs, achats, connexions et pubs maison, appli par appli.', wait: wait('overview'),
			figure: stats ? int.format(stats.visitors7) : undefined, ...badge('visitors'),
			lines: [
				...(ov ? statsShort(ov) : [statsError ?? undefined]),
				ov?.pending?.length ? `encore en lecture : ${ov.pending.map((p) => p.name).join(', ')}` : undefined,
				counted && money ? weekShort(counted, money.why) : undefined,
				// A base nearly full shows on the tile itself.
				dbSize?.warn ? dbSizeLine(dbSize) : undefined,
			],
			more: [
				ov ? trendLine(ov) ?? undefined : undefined,
				stats ? `${stats.apps} applis comptées` : undefined,
				counted && money ? weekLine(counted, money.why) : undefined,
				dbSize === undefined || dbSize?.warn ? undefined : dbSizeLine(dbSize),
			],
			fresh: ov && <Fresh at={ov.generatedAt} source="overview" brief note={(t) => copyNote(ov, t)} />,
		},
		{
			href: '/admin/revenus/', title: 'Revenus', text: 'La publicité et les achats intégrés, en euros.', wait: wait('money'),
			figure: month.figure, ...(counted ? badge(`revenue:${counted.monthStart}`, '€') : {}), lines: month.lines, more: month.more,
			fresh: money?.money && <Fresh at={money.money.generatedAt} source="revenue" brief />,
		},
		{
			href: '/admin/mois/', title: 'Récap du mois', text: 'Le mois terminé sur une page : joueurs, parties, revenus, avis et versions.', wait: wait('month'),
			figure: monthOver?.figure, lines: monthOver?.lines ?? [],
		},
		{
			href: '/admin/campagnes/', title: 'Campagnes', text: 'Les pubs payantes, jour par jour : visites, appuis sur les stores, dépense.', wait: wait('campaigns'),
			figure: ad?.figure, ...badge('taps'), lines: ad?.lines ?? [], more: ad?.more,
			fresh: ad && <Fresh at={adCopy?.generatedAt} source="campaigns" brief note={(t) => copyNote(adCopy, t)} />,
		},
		{
			href: '/admin/versions/', title: 'Versions', text: 'Chaque appli sur les stores, chez les testeurs et sur main.', wait: wait('board'),
			figure: waits === null ? undefined : <span className={waits ? 'ak-warn-text' : undefined}>{waits}</span>, ...badge('waits'),
			lines: [waits === null ? undefined : waits ? `chose${waits > 1 ? 's' : ''} t'attend${waits > 1 ? 'ent' : ''}` : "rien ne t'attend", ...waitList],
			more: waitMore,
		},
		{
			href: '/admin/avis/', title: 'Avis', text: 'Les notes et les avis des stores, appli par appli.', wait: wait('reviews'),
			figure: stars?.figure, ...badge('reviews'), lines: stars?.lines ?? [],
			fresh: rated && <Fresh at={rated.generatedAt} source="reviews" brief />,
		},
		{
			href: '/admin/classements/', title: 'Classements', text: "Les applis dans les tops de l'App Store et dans les recherches des deux stores, relevées toutes les 2 h tant que l'admin est ouvert.", wait: wait('ranks'),
			figure: charts?.figure, lines: charts?.lines ?? [],
			fresh: ranked && <Fresh at={ranked.generatedAt} source="ranks" brief />,
		},
		{
			href: '/admin/quotas/', title: 'Quotas', text: 'Les limites qui pourraient arrêter un jeu ou un service, relevées chaque nuit.', wait: wait('quotas'),
			figure: quota ? <span className={quota.watch ? 'ak-warn-text' : undefined}>{quota.watch}</span> : undefined, lines: quota?.lines ?? [], more: quota?.more,
			fresh: quota && <small className="as-fresh">{quota.read}</small>,
		},
		{
			href: '/admin/pubs/', title: 'Pubs maison', text: 'Le catalogue des applis et leurs poids.', wait: wait('ads'),
			figure: ads === null ? undefined : ads, ...badge('ads'),
			lines: [ads === null ? undefined : `pub${ads > 1 ? 's' : ''} active${ads > 1 ? 's' : ''}`, ...(ov ? houseAdLines(ov) : [])],
		},
		{
			href: '/tests/', title: 'Versions de test', text: 'Les APK de test des applis et les prototypes, au même endroit.', wait: wait('tests'), lines: tests.length ? ['Les plus récentes :', ...tests] : [],
			links: [
				...readTesterCode(testers).flatMap((a) => (a.beta ? [{ label: `Bêta · ${a.name}`, href: a.beta }] : [])),
				...PLAY_INTERNAL.map((a) => ({ label: `Test interne Google Play · ${shownAppName(a.name)}`, href: a.playInternal! })),
			],
		},
	];

	return (
		<div className="as-root">
			<div className="pa-bar">
				{!ready ? <Loading /> : signedIn ? (
					<>
						<span className="pa-note">{STATS_LOCAL ? 'Essai local' : session ? `Connecté : ${accountLabel(session)}` : ''}</span>
						{!STATS_LOCAL && <button type="button" className="pa-btn" onClick={() => { forgetFigures(); void signOut(); }}>Se déconnecter</button>}
					</>
				) : (
					<>
						<span className="pa-note">Connecte-toi pour voir les chiffres.</span>
						<GoogleSignIn onError={setSignInError} />
					</>
				)}
			</div>
			{(error || signInError) && <p className="pa-card as-error">{error ?? signInError}</p>}
			<ul className="ah-tiles">
				{tiles.map((t) => t.top ? (
					<li key={t.title}>
						<div className="ak-tile ah-tile ah-top">
							<span>{t.title}</span>
							{top.length > 0 && (
								<>
									<span className="ah-toggle" role="group" aria-label="Classer par visiteurs sur 7 jours ou revenus sur 30 jours">
										{(['visitors', 'revenue'] as const).map((by) => (
											<button key={by} type="button" aria-pressed={topBy === by} onClick={() => setTopBy(by)}>{by === 'visitors' ? 'Visiteurs' : 'Revenus'}</button>
										))}
									</span>
									<ol>{top.slice(0, TOP_SHOWN).map((r) => <TopRow key={r.key} r={r} by={topBy} />)}</ol>
								</>
							)}
							{t.wait && <Spin label="en lecture" />}
							<a className="ah-all" href={t.href}>{top.length ? 'Tous les projets' : t.text}</a>
							{top.length > TOP_SHOWN && (
								<More>
									<ol start={TOP_SHOWN + 1}>{top.slice(TOP_SHOWN).map((r) => <TopRow key={r.key} r={r} by={topBy} />)}</ol>
								</More>
							)}
						</div>
					</li>
				) : t.links?.length ? (
					<li key={t.title}>
						<div className="ak-tile ah-tile ah-links">
							<a className="ah-head" href={t.href}>{t.title}</a>
							{t.lines?.length ? t.lines.filter(Boolean).map((l) => <small key={l}>{l}</small>) : t.wait ? <Spin label="en lecture" /> : <em>{t.text}</em>}
							<More>{t.links.map((l) => <a key={l.href} className="ah-all" href={l.href} rel="noopener">{l.label}</a>)}</More>
						</div>
					</li>
				) : (
					<li key={t.title}>
						<div className="ak-tile ah-tile">
							<a className="ah-main" href={t.href}>
								<span>{t.title}</span>
								{t.figure !== undefined ? (
									<span className={`ah-figure${typeof t.figure === 'string' && t.figure.length > 7 ? ' ah-figure--long' : ''}`}>
										<strong>{t.figure}</strong>
										{t.delta && <b className={`ah-delta${t.up ? ' ah-delta--up' : ''}`} title="Écart avec la lecture d'avant">{t.delta}</b>}
									</span>
								) : t.wait ? <span className="ah-figure"><strong><Spin label="en lecture" /></strong></span> : <em>{t.text}</em>}
								{t.lines?.filter(Boolean).map((l) => <small key={l}>{l}</small>)}
								{t.fresh}
							</a>
							{!!t.more?.some(Boolean) && <More>{t.more.filter(Boolean).map((l) => <small key={l}>{l}</small>)}</More>}
						</div>
					</li>
				))}
			</ul>
			{present && now?.apps.some((a) => a.source === 'presence' && a.umami != null) && (
				<Help>
					En ce moment : « actifs », d'après Umami, les joueurs de toutes les versions qui ont fait une action dans les 5 dernières minutes ;
					« en jeu », les téléphones avec le jeu à l'écran dans les 6 dernières minutes (le jeu se signale toutes les 5 minutes).
					{LOBBY.length > 0 && ' Depuis la 1.0.26, le jeu se signale à Unity, que cette page ne lit pas : « en jeu » ne compte plus que les versions d\'avant, et le total prend le plus grand des deux chiffres.'}
					{' '}Un joueur dans une longue partie peut être « en jeu » sans être « actif ».
				</Help>
			)}
			<p className="ak-legend ah-apps" aria-label="La couleur de chaque appli, la même sur toutes les pages">
				{APPS.map((a) => <a key={a} href={projectHref(projectKey(a) ?? '')}><AppName name={a} /></a>)}
			</p>
		</div>
	);
}

/** One project of the Projets tile: its name, then its visitors and revenue, the one it is ranked by in bold. */
function TopRow({ r, by }: { r: Ranked; by: TopBy }) {
	return (
		<li>
			<a href={projectHref(r.key)}><AppName name={r.name} of={r.key} /></a>
			<small title="Visiteurs sur 7 jours · revenus nets sur 30 jours">
				{[
					r.visitors !== null && <span key="v" className={by === 'visitors' ? 'ah-key' : undefined}>{int.format(r.visitors)} visit.</span>,
					r.revenue !== null && <span key="r" className={by === 'revenue' ? 'ah-key' : undefined}>{eur.format(r.revenue)}</span>,
				].filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x]))}
			</small>
		</li>
	);
}

/** A tile's « Détails », folded until tapped, outside the tile's link. */
function More({ children }: { children: ReactNode }) {
	return (
		<details className="ah-more">
			<summary>Détails</summary>
			<div>{children}</div>
		</details>
	);
}

export default guarded(AdminHome);
