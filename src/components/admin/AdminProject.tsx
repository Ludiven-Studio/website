// /admin/projet/?app=<key>: everything the admin pages know about one project on one page: who is in it now, its
// versions and what waits, its database figures, its Umami statistics, its money and its store reviews. Without
// ?app=, the list of projects. The cards are the other pages' own, fed with this project's part of each source.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import GoogleSignIn from './GoogleSignIn';
import {
	COUNTED_KINDS, STATS_LOCAL, StatsError, appStore, board, dbFigures, follow, live, oldCopyLine, overview, playOrders, projectStats, purchases, rates, revenue, reviews, statsMessage,
	type AppStoreSales, type Board, type DbFigures, type Live, type Overview, type PlayOrders, type ProjectStats, type Purchases, type Rates, type Revenue, type Reviews,
} from '../../lib/statsAdmin';
import { PROJECTS, projectData, projectFrom, projectHref, projectLine, type Project, type ProjectData } from '../../lib/adminProject';
import { LIVE_RELOAD_MS } from '../../lib/adminHome';
import { income } from '../../lib/income';
import { settledRevenue } from '../../lib/adNetworks';
import { startsLine } from '../../lib/adFormats';
import { appColor } from '../../lib/appColors';
import { STORE_NAMES } from '../../lib/reviews';
import type { Catalog } from '../../../supabase/functions/_shared/promoRules.mjs';
import { useAdminSession } from './useAdminSession';
import { useTurn } from './useTurn';
import { Again, Bars, Help, Loading, Pill, Refresh, Spin, Tile, UmamiLink, guarded } from './AdminParts';
import { sendsRetention } from '../../lib/retention';
import { siteSections } from '../../lib/siteSections';
import { AppCard as StatsCard, GameDaysCard, PlayOrdersCard, RecentPurchases } from './AdminStats';
import { gameRows, projectGameCard } from '../../lib/gameDays';
import { RewardedCard, ScreensCard, VisitsCard } from './AdminProjectExtras';
import { AppCard as RevenueCard, InAppCard } from './AdminRevenue';
import { AppCard as BoardCard } from './AdminVersions';
import VersionsInUse from './AdminVersionsInUse';
import Leagues from './AdminLeagues';
import Progression from './AdminProgression';
import { RetentionSection } from './AdminRetention';
import { Rating, ReviewItem } from './AdminReviews';

const int = new Intl.NumberFormat('fr-FR');
const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const usd = (currency: string) => {
	const f = new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 2 });
	return (n: number) => f.format(n);
};
const when = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const REVIEWS_SHOWN = 5;
// The apps with no ad network: their in-app card says « sans publicité ». An app with ads but no LevelPlay
// figures yet only shows its money in the tiles.
const NO_ADS: readonly string[] = ['nino-rush'];
// The sources whose failure would otherwise only hide a card.
const SOURCE_NAMES: Record<string, string> = {
	board: 'versions', revenue: 'publicité', orders: 'commandes Google Play', apple: 'ventes App Store', purchases: 'achats',
	reviews: 'avis', rates: 'taux de change', extra: 'visites, parties solo, écrans et vidéos',
};

interface Loaded {
	board: Board | null; live: Live | null; overview: Overview | null; revenue: Revenue | null; purchases: Purchases | null;
	orders: PlayOrders | null; apple: AppStoreSales | null; rates: Rates | null; reviews: Reviews | null; db: DbFigures | null;
	/** The project's own extras (projectStats), read once the overview names its Umami website. */
	extra: ProjectStats | null;
}
const NOTHING: Loaded = { board: null, live: null, overview: null, revenue: null, purchases: null, orders: null, apple: null, rates: null, reviews: null, db: null, extra: null };

function dbMessage(e: unknown): string {
	if (e instanceof StatsError && e.status === 400) return "attend le redéploiement de stats-admin (action « db »)";
	return statsMessage(e);
}

function extraMessage(e: unknown): string {
	if (e instanceof StatsError && e.status === 400) return "attend le redéploiement de stats-admin (action « project »)";
	return statsMessage(e);
}

function ProjectNav({ current }: { current: Project | null }) {
	return (
		<nav className="ap-nav" aria-label="Projets">
			<a href="/admin/projet/" aria-current={current ? undefined : 'page'}>Tous</a>
			{PROJECTS.map((p) => (
				<a key={p.key} href={projectHref(p.key)} aria-current={current?.key === p.key ? 'page' : undefined} style={{ '--app': appColor(p.name, p.key) } as CSSProperties}>
					<i aria-hidden="true" />{p.name}
				</a>
			))}
		</nav>
	);
}

function DbCard({ d, problem, waiting }: { d: ProjectData; problem: string | null; waiting: boolean }) {
	return (
		<section className="pa-card ak-card">
			<header><h2>Base de données <small>comptes seulement, gardés 5 min</small></h2></header>
			{problem && <p className="as-muted">{problem}</p>}
			{d.db ? (
				<div className="ak-tiles ap-db">
					{d.db.figures.map((f) => (
						<Tile key={f.key} label={f.label}
							value={f.value === null ? '–' : f.warn ? <span className="ak-warn-text">{int.format(f.value)}</span> : int.format(f.value)}
							sub={f.value === null ? 'non lu' : f.sub} />
					))}
				</div>
			) : waiting ? <Loading>Lecture…</Loading> : !problem && <p className="as-muted">Ce projet n'a pas de table à lui dans la base du site.</p>}
		</section>
	);
}

function ReviewsCard({ d, data }: { d: ProjectData; data: Reviews }) {
	const stores = d.rating?.stores ?? [];
	return (
		<section className="pa-card ak-card">
			<header><h2>Avis des stores</h2><a className="pa-note" href="/admin/avis/">Tous les avis</a></header>
			{stores.length ? (
				<dl className="ak-rows">
					{stores.map((s) => (
						<div key={s.store}><dt>{STORE_NAMES[s.store]}</dt><dd>{s.store === 'play' && data.play !== 'ok' ? <span className="as-muted">pas encore lu</span> : <Rating r={s} />}</dd></div>
					))}
				</dl>
			) : <p className="as-muted">Pas encore sur les stores.</p>}
			{d.reviews.length > 0 && (
				<>
					<h3>Derniers avis <small>Google Play</small></h3>
					<ul className="av-list">{d.reviews.slice(0, REVIEWS_SHOWN).map((r) => <ReviewItem key={`${r.store}-${r.at}-${r.stars}-${r.text.slice(0, 20)}`} r={r} name={d.rating?.name ?? r.app} />)}</ul>
				</>
			)}
		</section>
	);
}

/** The website's sections (mini-games, services, work, apps) by views over 7 days, with their most viewed pages. */
function SectionsCard({ paths }: { paths: { key: string; count: number }[] | null }) {
	const sections = siteSections(paths, 3);
	return (
		<section className="pa-card ak-card">
			<header><h2>Rubriques du site <small>pages vues, 7 jours</small></h2></header>
			{sections ? (
				<>
					<Bars rows={sections.map((s) => ({ key: s.key, label: s.label, value: s.views, color: 'var(--app)' }))} format={(n) => int.format(n)} empty="aucune page vue" />
					<div className="as-scroll">
						<table className="ak-table ak-num">
							<thead><tr><th scope="col">Rubrique</th><th scope="col">Pages les plus vues</th><th scope="col">Vues</th></tr></thead>
							<tbody>
								{sections.flatMap((s) => s.pages.map((pg, i) => (
									<tr key={pg.path}>
										<th scope="row">{i === 0 ? s.label : ''}</th>
										<td className="ak-name" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{pg.path}</td>
										<td>{int.format(pg.views)}</td>
									</tr>
								)))}
							</tbody>
						</table>
					</div>
				</>
			) : <p className="as-muted">Pas lu : Umami n'a pas donné les pages vues.</p>}
			<Help>
				Les pages vues sur 7 jours, rubrique par rubrique, d'après les chemins des pages (jamais leurs paramètres) ; une
				personne qui ouvre trois jeux compte trois vues. Les versions en anglais, espagnol, allemand et italien comptent avec
				leur rubrique. Mini-jeux : /jeux/, /labo/, /prototypes/. Services : services, prestations, partenariats, publicité,
				contact, tournoi. Travaux : /work/, Prefab Fusion. Applis : les pages des applis, /petanque/, la carte des
				rencontres, /tests/.
			</Help>
		</section>
	);
}

/** `waits`: whether a source is still being read, so its figures turn instead of saying there are none. */
function ProjectPage({ project, data, catalog, problems, waits }: { project: Project; data: Loaded; catalog: Catalog | null; problems: Record<string, string | null>; waits: (key: keyof Loaded) => boolean }) {
	const r = income({ revenue: data.revenue, orders: data.orders, apple: data.apple, seen: data.purchases, rates: data.rates, now: new Date() });
	// The ads card stops at yesterday as on /admin/revenus/, LevelPlay's today added to the month as an estimate.
	const d = projectData(project.key, { ...data, revenue: data.revenue && settledRevenue(data.revenue), income: r.apps });
	const bought = data.purchases && { ...data.purchases, purchases: d.purchases, counted: d.purchases.filter((p) => COUNTED_KINDS.includes(p.kind)).length };
	const sold = data.orders && { ...data.orders, orders: d.orders };
	const now = data.board ? Date.parse(data.board.generatedAt) : Date.now();
	const money = d.income;
	const houseShows = d.stats?.ads ? d.stats.ads.reduce((n, a) => n + a.show, 0) : null;
	const average = d.rating?.stores.filter((s) => s.live && s.average !== null) ?? [];
	// The website: no store, no version, no table of its own.
	const isSite = project.key === 'site';
	const color = appColor(project.name, project.key);
	const extra = data.extra && data.extra.id === d.stats?.id ? data.extra : null;
	const games = projectGameCard(gameRows(data.overview?.apps, data.db), project.key, project.name, color, extra?.soloGames);
	const extraWaits = !!d.stats && !extra && !problems.extra;
	const reading = [...(waits('overview') ? ['statistiques'] : []), ...Object.entries(SOURCE_NAMES).filter(([k]) => (k === 'extra' ? extraWaits : waits(k as keyof Loaded))).map(([, label]) => label)];
	const none = (...keys: (keyof Loaded)[]) => (keys.some(waits) ? <Spin label="en lecture" /> : '–');
	const unread = Object.entries(SOURCE_NAMES).filter(([k]) => problems[k]).map(([k, label]) => `${label} (${problems[k]})`);
	return (
		<div className="ap-page" style={{ '--app': appColor(project.name, project.key) } as CSSProperties}>
			<h2 className="ap-title"><i aria-hidden="true" />{project.name}{d.stats && <UmamiLink id={d.stats.id} name={project.name} />}</h2>
			{unread.length > 0 && <p className="ak-note">Non lu : {unread.join(' · ')}. « Actualiser » relit tout.</p>}
			{oldCopyLine(extra) && <p className="ak-note">Visites, écrans et vidéos : {oldCopyLine(extra)}</p>}
			<div className="ak-tiles">
				<Tile label="En ce moment" value={d.live?.live == null ? none('live') : int.format(d.live.live)}
					sub={d.live ? (d.live.source === 'presence' ? `téléphones en jeu (${d.live.minutes} min)` : `visiteurs (${d.live.minutes} min)`) : waits('live') ? undefined : problems.live ?? 'pas suivi'} />
				<Tile label="Visiteurs · 7 jours" value={d.stats?.periods.d7 ? int.format(d.stats.periods.d7.visitors) : none('overview')} sub={d.stats ? 'Umami' : waits('overview') ? undefined : 'pas de site Umami'} />
				<Tile label="Revenus · 30 jours" value={money ? eur.format(money.total) : none('revenue', 'orders', 'apple', 'rates')}
					sub={money ? [money.ads && `pub ${eur.format(money.ads)}`, money.play && `Play ${eur.format(money.play)}`, money.appstore && `App Store ${eur.format(money.appstore)}`].filter(Boolean).join(' · ') || 'net, en euros' : ['revenue', 'orders', 'apple', 'rates'].some((k) => waits(k as keyof Loaded)) ? undefined : 'rien sur 30 jours'} />
				<Tile label="Note" value={average.length ? average.map((s) => `★ ${s.average?.toFixed(1).replace('.', ',')}`).join(' · ') : none('reviews')}
					sub={average.length ? average.map((s) => `${STORE_NAMES[s.store]} ${int.format(s.count)}`).join(' · ') : waits('reviews') ? undefined : 'pas encore de note'} />
			</div>
			{reading.length > 0 && <Loading card>Encore en lecture : {reading.join(', ')}…</Loading>}
			{d.board ? (
				<div className="ap-pair">
					<BoardCard app={d.board} now={now} rated={data.reviews} title="Versions" />
					{d.stats?.versions && <VersionsInUse v={d.stats.versions} site={d.stats.id} color={appColor(project.name, project.key)} />}
					{d.board.waits.length > 0 && (
						<section className="pa-card ak-card">
							<header><h2>T'attend</h2></header>
							<ul className="ak-waits">{d.board.waits.map((w) => <li key={w}><Pill tone="warn">à faire</Pill><span>{w}</span></li>)}</ul>
						</section>
					)}
				</div>
			) : data.board && !isSite && <p className="pa-card as-muted">Pas encore sur le tableau des versions.</p>}
			{isSite ? d.stats && <SectionsCard paths={d.stats.paths ?? null} /> : <DbCard d={d} problem={problems.db} waiting={waits('db')} />}
			{extra && <VisitsCard p={extra} color={color} />}
			{d.stats && !isSite && <RetentionSection key={d.stats.id} site={d.stats.id} sends={sendsRetention(d.stats)} stamp={data.overview?.generatedAt} />}
			{games.length > 0 && <GameDaysCard rows={games} />}
			{d.stats ? <StatsCard app={d.stats} catalog={catalog} title="Statistiques Umami" /> : data.overview && <p className="pa-card as-muted">Aucun site Umami pour ce projet.</p>}
			{d.stats?.levels && <Progression levels={d.stats.levels} color={color} />}
			{d.stats && project.key === 'petanque-game' && <Leagues key={`leagues-${d.stats.id}`} site={d.stats.id} color={color} stamp={data.overview?.generatedAt} />}
			{extra && <ScreensCard p={extra} color={color} />}
			{extra && <RewardedCard p={extra} color={color} />}
			{d.revenue && data.revenue && (
				<RevenueCard app={d.revenue} fmt={usd(data.revenue.currency)} currency={data.revenue.currency} to={data.revenue.to} monthStart={data.revenue.monthStart} starts={startsLine(d.stats?.adStarts ?? null)} title="Publicité LevelPlay" />
			)}
			{!d.revenue && NO_ADS.includes(project.key) && money && money.inApp.last30 > 0 && (
				<InAppCard name={project.name} app={money} days={r.days} monthStart={r.monthStart} shows={houseShows} />
			)}
			{sold && d.orders.length > 0 && <PlayOrdersCard data={sold} message={null} />}
			{bought && d.purchases.length > 0 && <RecentPurchases data={bought} message={null} />}
			{data.reviews && !isSite && <ReviewsCard d={d} data={data.reviews} />}
			<Help>
				<p>
					Cette page reprend, pour ce seul projet, les cartes des autres pages de l'admin : Versions, Statistiques, Revenus et
					Avis, avec les mêmes chiffres et les mêmes délais. « En ce moment » se relit toutes les deux minutes.
				</p>
				<p>
					Base de données : des comptes de lignes des tables du projet (sauvegardes en ligne, parties, concours…), jamais leur
					contenu. Une case orange attend quelqu'un : une affiche à valider, un signalement.
				</p>
			</Help>
		</div>
	);
}

function ProjectList({ data, busy }: { data: Loaded; busy: boolean }) {
	return (
		<ul className="ah-tiles">
			{PROJECTS.map((p) => {
				const d = projectData(p.key, data);
				const line = projectLine(d);
				return (
					<li key={p.key}>
						<div className="ak-tile ah-tile" style={{ '--app': appColor(p.name, p.key) } as CSSProperties}>
							<a className="ah-main" href={projectHref(p.key)}>
								<span className="ap-name"><i aria-hidden="true" />{p.name}</span>
								{line ? <small>{line}</small> : busy ? <Spin label="en lecture" /> : <em>Versions, statistiques, revenus, avis et base de données.</em>}
							</a>
							{d.stats && <span className="ah-more"><UmamiLink id={d.stats.id} name={p.name} /></span>}
						</div>
					</li>
				);
			})}
		</ul>
	);
}

function AdminProject() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [project] = useState(() => projectFrom(window.location.search));
	const [data, setData] = useState<Loaded>(NOTHING);
	const [problems, setProblems] = useState<Record<string, string | null>>({});
	const [catalog, setCatalog] = useState<Catalog | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const liveAt = useRef(0);
	const refreshExtra = useRef(false);
	const signedIn = STATS_LOCAL || !!session;

	useEffect(() => {
		document.title = `${project ? project.name : 'Projets'} — admin | Ludiven Studio`;
	}, [project]);

	const turn = useTurn();

	async function load(refresh = false) {
		const alive = turn();
		setBusy(true);
		setMessage(null);
		refreshExtra.current = refresh;
		// An answer replaces the figures and clears that source's earlier failure.
		const put = <K extends keyof Loaded>(key: K) => (v: Loaded[K]) => {
			setData((old) => ({ ...old, [key]: v }));
			setProblems((old) => ({ ...old, [key]: null }));
		};
		const why = (key: string, text: (e: unknown) => string) => (e: unknown) => setProblems((old) => ({ ...old, [key]: text(e) }));
		await Promise.all([
			board().then(put('board')).catch(why('board', statsMessage)),
			live(refresh).then(put('live')).catch(why('live', statsMessage)),
			follow(overview, put('overview'), alive, refresh).catch((e: unknown) => setMessage(statsMessage(e))),
			revenue(refresh).then(put('revenue')).catch(why('revenue', statsMessage)),
			follow(purchases, put('purchases'), alive, refresh).catch(why('purchases', statsMessage)),
			playOrders(refresh).then(put('orders')).catch(why('orders', statsMessage)),
			appStore(refresh).then(put('apple')).catch(why('apple', statsMessage)),
			rates().then(put('rates')).catch(why('rates', statsMessage)),
			reviews(refresh).then(put('reviews')).catch(why('reviews', statsMessage)),
			dbFigures(refresh).then((v) => {
				put('db')(v);
				setProblems((old) => ({ ...old, db: null }));
			}).catch(why('db', dbMessage)),
		]);
		liveAt.current = Date.now();
		setBusy(false);
	}

	useEffect(() => {
		if (!signedIn) return;
		void load();
		fetch('/promo/v1/catalog.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then(setCatalog).catch(() => setCatalog(null));
		// « En ce moment » every two minutes while the tab is visible; the rest on « Actualiser ».
		const id = window.setInterval(() => {
			if (document.visibilityState !== 'visible' || Date.now() - liveAt.current < LIVE_RELOAD_MS) return;
			liveAt.current = Date.now();
			live().then((l) => setData((old) => ({ ...old, live: l }))).catch(() => undefined);
		}, 15_000);
		return () => window.clearInterval(id);
		// Once signed in: load only starts a reading, a new render's copy changes nothing.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [signedIn]);

	// The project's extras need its Umami website id, which the overview gives.
	const siteId = project && data.overview ? projectData(project.key, data).stats?.id ?? null : null;
	useEffect(() => {
		if (!siteId) return;
		const refresh = refreshExtra.current;
		refreshExtra.current = false;
		let on = true;
		follow((again) => projectStats(siteId, again), (v) => {
			setData((old) => ({ ...old, extra: v }));
			setProblems((old) => ({ ...old, extra: null }));
		}, () => on, refresh).catch((e: unknown) => {
			if (on) setProblems((old) => ({ ...old, extra: extraMessage(e) }));
		});
		return () => {
			on = false;
		};
	}, [siteId, data.overview]);

	if (!ready) return <Loading />;
	if (!signedIn)
		return (
			<div className="pa-card as-signin">
				<p>Les projets sont réservés à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	const again = !!(data.overview?.reading || data.purchases?.reading || data.extra?.reading);
	return (
		<div className="as-root">
			<ProjectNav current={project} />
			<div className="pa-bar">
				<span className="as-muted">{data.overview ? `Chiffres du ${when(data.overview.generatedAt)}` : ''}</span>
				<Again on={again} />
				<Refresh busy={busy || again} onClick={() => void load(true)} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			{project ? <ProjectPage project={project} data={data} catalog={catalog} problems={problems} waits={(k) => busy && data[k] === null && !problems[k]} /> : <ProjectList data={data} busy={busy} />}
		</div>
	);
}

export default guarded(AdminProject);
