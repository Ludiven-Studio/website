// /admin/mois/: a month that is over on one page. Visitors, new players, games and versions come from stats-admin's « month »
// action: Umami read once, a little at a time, then kept for good. Without it (an older function) the income and the reviews
// still show. A figure not read says so; it is never 0.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { useAdminSession } from './useAdminSession';
import { useTurn } from './useTurn';
import { AppName, DayStack, Help, Loading, Pill, Tile, appStyle, guarded, type DaySeries } from './AdminParts';
import { STATS_LOCAL, StatsError, appStore, monthFigures, playOrders, quotas, rates, revenue, reviews, statsMessage, tabShown, type MonthFigures, type Quotas, type Reviews } from '../../lib/statsAdmin';
import { appColor } from '../../lib/appColors';
import { projectHref } from '../../lib/adminProject';
import { STORE_NAMES, starLabel } from '../../lib/reviews';
import { quotaFull, quotaName, quotaSummary, quotaValue } from '../../lib/quotas';
import {
	FIRST_READ, bestDay, change, dayName, daysOf, finishedMonths, incompleteLine, monthFrom, monthMoney, monthName, monthReviews, ofMonth, otherGiven, recapApps, recapTotals, shiftMonth, totalLines, withoutFigures,
	type Money, type MoneySources, type RecapApp,
} from '../../lib/monthRecap';

const int = new Intl.NumberFormat('fr-FR');
const one = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const s = (n: number) => (n > 1 ? 's' : '');
const on = (iso: string) => dayName(new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }));
/** Between two calls of a reading that goes on; a call lasts a minute at most. */
const PAUSE_MS = 4_000;
/** Ends a reading that never would: some seventy questions, several a call. */
const CALLS_MAX = 40;
/** While another page reads the month: its place frees itself 2 min 30 after a cut, so ten minutes of asking is enough. */
const OTHER_MS = 15_000, OTHER_MAX = 40;

/** The sources read beside the month, each on its own: one that fails is asked again after these waits, then by its button. */
const SOURCES = {
	revenue: { name: 'la publicité', ask: () => revenue() }, orders: { name: 'Google Play', ask: () => playOrders() }, apple: { name: "l'App Store", ask: () => appStore() },
	rates: { name: 'les taux de change', ask: () => rates() }, reviews: { name: 'les avis', ask: () => reviews() },
};
type SourceKey = keyof typeof SOURCES;
const SOURCE_KEYS = Object.keys(SOURCES) as SourceKey[], MONEY_KEYS: SourceKey[] = ['revenue', 'orders', 'apple', 'rates'];
const SOURCE_AGAIN_MS = [20_000, 60_000, 180_000];
/** first: never answered yet; asking, later: failed, being asked again or soon; failed: waits for its button. */
interface Source { state: 'first' | 'ok' | 'asking' | 'later' | 'failed'; why: string }
const ALL_FIRST = Object.fromEntries(SOURCE_KEYS.map((k) => [k, { state: 'first', why: '' }])) as Record<SourceKey, Source>;
/** A refusal that asking again would not change. */
const isFinal = (e: unknown) => e instanceof StatsError && ((e.status >= 400 && e.status < 500) || (e.status === 503 && !/^busy/.test(e.message)));

interface Reading { data: MonthFigures | null; busy: boolean; problem: string | null; /** The function online has no « month » yet. */ absent: boolean }
const NOTHING: Reading = { data: null, busy: true, problem: null, absent: false };

/** « novembre : 1 234 · +12 % ». */
function Before({ month, value, text, than, least }: { month: string; value: number | null | undefined; text: string; than: number | null | undefined; least?: number }) {
	if (value == null) return null;
	const c = change(than, value, least);
	return <>{monthName(shiftMonth(month, -1), false)} : {text}{c && <> · <b>{c}</b></>}</>;
}

function Line({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
	return <div><dt>{label}</dt><dd><strong>{value}</strong>{children && <small>{children}</small>}</dd></div>;
}

function AppCard({ a, month, ratedAt }: { a: RecapApp; month: string; ratedAt: string | null }) {
	const unit = a.games?.unit === 'scan' ? 'Scans' : 'Parties';
	const versions = a.stats?.versions;
	return (
		<section className="pa-card ak-appcard mo-app" style={appStyle(a.name)}>
			<header><h2><AppName name={a.name} /></h2><a className="as-out" href={projectHref(a.key)}>Sa page</a></header>
			<dl>
				{a.money && <Line label="Revenus nets" value={eur(a.money.now)}><Before month={month} value={a.money.before} than={a.money.now} text={eur(a.money.before ?? 0)} /></Line>}
				{a.visitors && (
					<Line label="Visiteurs (Umami)" value={int.format(a.visitors.value)}>
						{a.visitors.given && <>{a.visitors.given.source}, le {dayName(a.visitors.given.readAt)}<br /></>}
						{a.visitors28 ? <>28 derniers jours : {int.format(a.visitors28.value)} ; <Before month={month} value={a.visitors28.before} than={a.visitors28.value} least={Infinity} text={int.format(a.visitors28.before)} /></> : null}
						{a.key === 'petanque-game' && <><br /><b>Sous-compté</b> : Umami confond une partie des appareils.</>}
					</Line>
				)}
				{a.stats?.views != null && <Line label="Pages vues" value={int.format(a.stats.views)} />}
				{a.fresh && (
					<Line label="Nouveaux joueurs" value={int.format(a.fresh.total)}>
						{one.format(a.fresh.perDay)} par jour{a.fresh.before && <> ; <Before month={month} value={a.fresh.before.perDay} than={a.fresh.perDay} least={a.fresh.before.total < 20 ? Infinity : 0} text={`${one.format(a.fresh.before.perDay)} par jour`} />{!a.fresh.before.from.endsWith('-01') && ` (depuis le ${dayName(a.fresh.before.from)})`}</>}
					</Line>
				)}
				{a.games && (
					<Line label={unit} value={int.format(a.games.total)}>
						{a.games.parts.length > 1 && a.games.parts.map((p) => `${p.label} : ${int.format(p.count)}`).join(' · ')}
						{a.games.parts.length > 1 && a.games.before !== null && <br />}
						<Before month={month} value={a.games.before} than={a.games.total} text={int.format(a.games.before ?? 0)} />
					</Line>
				)}
				{a.reviews && (
					<Line label="Avis écrits" value={`${a.reviews.cut ? 'au moins ' : ''}${int.format(a.reviews.count)}`}>
						{a.reviews.average !== null && <>★ {one.format(a.reviews.average)} en moyenne{a.reviews.low > 0 && `, dont ${a.reviews.low} avis de 1 ou 2 étoiles`}</>}
					</Line>
				)}
				{a.ratings.length > 0 && <Line label="Notes des stores" value={a.ratings.map((r) => starLabel(r)).join(' · ')}>{a.ratings.map((r) => STORE_NAMES[r.store]).join(' · ')}{ratedAt && `, relevé le ${on(ratedAt)}`}</Line>}
				{versions && <Line label="Nouvelles versions" value={versions.length ? versions.map((v) => v.version).join(', ') : 'aucune'}>{versions.length > 0 && 'vues sur les téléphones des joueurs'}</Line>}
			</dl>
		</section>
	);
}

function Chart({ title, note, month, series, unit }: { title: string; note?: string; month: string; series: DaySeries[]; unit: (n: number) => string }) {
	if (!series.length) return null;
	return (
		<section className="pa-card ak-card mo-chart">
			<header><h2>{title} {note && <small>{note}</small>}</h2></header>
			<DayStack days={daysOf(month)} series={series} unit={unit} />
		</section>
	);
}
const seriesOf = (apps: RecapApp[], of: (a: RecapApp) => Record<string, number> | undefined): DaySeries[] =>
	apps.flatMap((a) => (of(a) ? [{ key: a.key, label: a.name, color: appColor(a.name), byDay: new Map(Object.entries(of(a)!)) }] : []));

function MoneyCard({ m, month }: { m: Money; month: string }) {
	// Sums without one of their sources, or from two spans that differ, are no growth.
	const fair = !m.partial && !m.before?.adsFrom && !m.now.adsFrom;
	const rows: [string, number | null, number | null][] = [['Publicité', m.now.ads, m.before?.ads ?? null], ['Achats dans les applis', m.now.buys, m.before?.buys ?? null], ['Total net', m.now.total, m.before?.total ?? null]];
	const prev = shiftMonth(month, -1);
	return (
		<section className="pa-card ak-card">
			<header><h2>Revenus <small>nets, en euros</small></h2>{m.partial ? <Pill tone="bad">Incomplet</Pill> : m.provisional.length > 0 ? <Pill tone="warn">Provisoire</Pill> : <Pill tone="ok">Définitif</Pill>}</header>
			<table className="ak-table mo-money">
				<thead><tr><th scope="col"><span className="qu-sr">Source</span></th>{m.before && <th scope="col">{monthName(prev, false)}</th>}<th scope="col">{monthName(month, false)}</th></tr></thead>
				<tbody>
					{rows.map(([label, now, before], i) => (
						<tr key={label} className={i === 2 ? 'ak-total' : undefined}>
							<th scope="row">{label}</th>
							{m.before && <td>{before === null ? 'pas lu' : eur(before)}</td>}
							<td>{now === null ? 'pas lu' : eur(now)}{fair && change(now, before) && <small>{change(now, before)}</small>}</td>
						</tr>
					))}
				</tbody>
			</table>
			{m.provisional.length > 0 && <ul className="mo-list">{m.provisional.map((p) => <li key={p}>{p}</li>)}</ul>}
			{[m.before, m.now].map((x) => x?.adsFrom && <p key={x.month} className="ak-note">Publicité {ofMonth(x.month, false)} : comptée depuis le {dayName(x.adsFrom)}.</p>)}
			{m.missing.length > 0 && <p className="ak-note">Pas lu : {m.missing.join(', ')}. Les sommes sont celles du reste.</p>}
			{m.unconverted.length > 0 && <p className="ak-note">Monnaies sans taux, laissées de côté : {m.unconverted.join(', ')}.</p>}
		</section>
	);
}

function Unread({ sources, skip, again }: { sources: Record<SourceKey, Source>; skip: (k: SourceKey) => boolean; again: (k: SourceKey) => void }) {
	const list = SOURCE_KEYS.filter((k) => !skip(k) && ['asking', 'later', 'failed'].includes(sources[k].state));
	if (list.length === 0) return null;
	return (
		<section className="pa-card ak-card mo-state" role="status">
			<header><h2>Pas encore lu</h2></header>
			{list.map((k) => {
				const { name } = SOURCES[k], { state, why } = sources[k];
				return (
					<div key={k}>
						<p><strong>{name[0].toUpperCase() + name.slice(1)}</strong> : {why}{state === 'later' && ' Nouvel essai tout seul dans un moment.'}</p>
						{state === 'asking' ? <Loading>Nouvelle lecture…</Loading> : <button type="button" className="pa-btn" aria-label={`Relire cette source : ${name}`} onClick={() => again(k)}>Relire cette source</button>}
					</div>
				);
			})}
		</section>
	);
}

function Limits({ q, at, kept }: { q: Quotas; at: Date; kept: boolean }) {
	const sum = quotaSummary(q, at);
	return (
		<section className="pa-card ak-card">
			<header><h2>Limites des services <small>{kept ? 'relevé gardé' : 'relevé'} du {on(at.toISOString())}</small></h2><a className="as-out" href="/admin/quotas/">Toutes</a></header>
			{sum.watch.length === 0 ? <p className="as-muted">Rien à surveiller, sur {sum.limits} limites.</p> : (
				<ul className="mo-list">{sum.watch.map((c) => <li key={c.key}><strong>{quotaName(c)}</strong> : {quotaValue(c)}{quotaFull(c, at) && `, ${quotaFull(c, at)}`}</li>)}</ul>
			)}
		</section>
	);
}

function State({ r, month, again, stop }: { r: Reading; month: string; again: () => void; stop: () => void }) {
	if (month < FIRST_READ) return <p className="pa-card ak-note">{monthName(month)[0].toUpperCase() + monthName(month).slice(1)} : les revenus et les avis seulement. Le détail des visiteurs et des parties n'existe plus.</p>;
	if (r.absent) return <p className="pa-card ak-note">Les visiteurs, les joueurs et les parties attendent le redéploiement de stats-admin. Les revenus et les avis sont là.</p>;
	const d = r.data;
	const until = d && !d.complete && !d.late ? <> À finir avant le <strong>{dayName(d.readUntil)} au soir</strong> : ensuite Umami efface les jours du mois, un par un.</> : null;
	if (r.busy) return <div className="pa-card mo-state" role="status"><Loading>{d?.reading ? 'Une autre lecture est en cours…' : `Lecture ${ofMonth(month)}, une question à la fois : quelques minutes.`}</Loading>{d && d.apps.length > 0 && <p>{d.apps.length} appli{s(d.apps.length)} déjà lue{s(d.apps.length)} ; les chiffres arrivent au fur et à mesure.</p>}{until && <p>{until}</p>}<button type="button" className="pa-btn" onClick={stop}>Arrêter la lecture</button></div>;
	if (d?.stopped) return <div className="pa-card mo-state" role="status"><p><strong>Lecture arrêtée.</strong> La question en cours finit, puis plus rien n'est demandé au serveur. Ce qui est lu est gardé.{until}</p><button type="button" className="pa-btn" onClick={again}>Reprendre la lecture</button></div>;
	if (r.problem) return <div className="pa-card as-error mo-state" role="alert"><p><strong>La lecture {ofMonth(month)} n'est pas finie.</strong> {r.problem} Ce qui est lu est gardé.{until}</p><button type="button" className="pa-btn" onClick={again}>Reprendre la lecture</button></div>;
	if (d?.late) return <p className="pa-card ak-note">Lu trop tard pour Umami : il manque des visiteurs et des parties, effacés avant la lecture.</p>;
	return null;
}

function Recap({ month, r, money, moneyDone, rev, revDone, sources, readAgain, limits, now, again, stop }: { month: string; sources: Record<SourceKey, Source>; readAgain: (k: SourceKey) => void; r: Reading; money: MoneySources | null; moneyDone: boolean; rev: Reviews | null; revDone: boolean; limits: Quotas | null; now: Date; again: () => void; stop: () => void }) {
	const f = r.data, near = f?.near ?? null;
	const keptRates = near?.rates;
	const m = useMemo(() => (money && (money.revenue || money.orders || money.apple) ? monthMoney(month, { ...money, rates: keptRates ?? money.rates }, now) : null), [money, keptRates, month, now]);
	// Today's ratings say nothing of a month long over: shown with their date, and only while none were kept.
	const ratings = near?.ratings?.apps ?? rev?.apps ?? null, ratedAt = near?.ratings?.at ?? rev?.generatedAt ?? null;
	const apps = recapApps({ month, figures: f, money: m, reviews: rev, ratings });
	const none = withoutFigures(apps), whole = !!f?.complete && !f.late && !!m && !m.partial && !!rev;
	const t = recapTotals(apps), all = rev ? monthReviews(rev, month) : null;
	const q = (near?.quotas?.body as Quotas | undefined) ?? limits;
	const fresh = bestDay(apps.map((a) => a.stats?.fresh?.byDay)), games = bestDay(apps.map((a) => (a.games?.unit === 'game' ? a.stats?.games?.byDay : undefined)));
	const top = apps.find((a) => (a.money?.now ?? 0) > 0), share = top && m?.now.total ? Math.round((top.money!.now / m.now.total) * 100) : 0;
	// Some apps are still to read: their sum is not the month's.
	const part = !!f && !f.complete;
	const brief = [
		top && share > 0 && share <= 100 ? <><AppName name={top.name} /> fait {share} % des revenus.</> : null,
		!part && fresh && <>Meilleur jour pour les nouveaux joueurs : le {dayName(fresh.day)} ({int.format(fresh.count)}).</>,
		!part && games && <>Le jour où l'on a le plus joué : le {dayName(games.day)} ({int.format(games.count)} parties).</>,
	].filter(Boolean);
	const unread = month < FIRST_READ ? 'plus disponible' : r.absent ? 'attend le déploiement' : r.busy ? 'en lecture' : 'pas lu';
	const lines = f ? totalLines(f) : [], given = f ? otherGiven(f) : [];
	const adsSeries: DaySeries[] = m ? [...m.now.adsByDay].map(([key, byDay]) => ({ key, label: m.now.apps.get(key)?.name ?? key, color: appColor(m.now.apps.get(key)?.name ?? key), byDay })) : [];
	return (
		<>
			<State r={r} month={month} again={again} stop={stop} />
			<div className="ak-tiles">
				<Tile label="Revenus nets" value={m?.now.total != null ? eur(m.now.total) : moneyDone ? '–' : '…'} sub={m ? m.partial ? incompleteLine(m) : <>{m.provisional.length > 0 && <>provisoire<br /></>}<Before month={month} value={m.before?.total} than={m.now.total} text={eur(m.before?.total ?? 0)} /></> : moneyDone ? 'pas lu' : 'en lecture'} />
				<Tile label="Nouveaux joueurs" value={t.fresh !== null ? int.format(t.fresh) : '–'} sub={t.fresh === null ? unread : part ? 'pas encore complet' : <>{one.format(t.fresh / daysOf(month).length)} par jour{t.freshPerDay && <><br />{t.freshPerDay.all ? '' : 'à applis égales, '}{monthName(shiftMonth(month, -1), false)} : {one.format(t.freshPerDay.before)} par jour{change(t.freshPerDay.now, t.freshPerDay.before, 1) && <> · <b>{change(t.freshPerDay.now, t.freshPerDay.before, 1)}</b></>}</>}</>} />
				<Tile label="Parties" value={t.games !== null ? int.format(t.games) : '–'} sub={t.games === null ? unread : part ? 'pas encore complet' : t.gamesBefore !== null ? <Before month={month} value={t.gamesBefore} than={t.games} text={int.format(t.gamesBefore)} /> : `pas de chiffre pour ${monthName(shiftMonth(month, -1), false)}`} />
				<Tile label="Avis écrits" value={all ? `${all.cut ? '≥ ' : ''}${int.format(all.count)}` : revDone ? '–' : '…'} sub={all ? all.average !== null && `★ ${one.format(all.average)} en moyenne` : revDone ? 'pas lu' : 'en lecture'} />
			</div>
			<Unread sources={sources} skip={(k) => k === 'rates' && !!keptRates} again={readAgain} />
			{brief.length > 0 && <section className="pa-card ak-card"><header><h2>En bref</h2></header><ul className="mo-list">{brief.map((b, i) => <li key={i}>{b}</li>)}</ul></section>}
			{m ? <MoneyCard m={m} month={month} /> : !moneyDone && <Loading card>Lecture des revenus…</Loading>}
			{apps.length > 0 && <h2 className="mo-h2">Par projet</h2>}
			<div className="mo-apps">{apps.map((a) => <AppCard key={a.key} a={a} month={month} ratedAt={ratedAt} />)}</div>
			{none.length > 0 && apps.length > 0 && <p className="ak-note">{whole ? 'Aucun chiffre ce mois-ci' : 'Rien de lu pour le moment'} : {none.join(', ')}.</p>}
			<Chart title="Nouveaux joueurs par jour" month={month} unit={(n) => int.format(n)} series={seriesOf(apps, (a) => a.stats?.fresh?.byDay)} />
			<Chart title="Parties par jour" month={month} unit={(n) => int.format(n)} series={seriesOf(apps, (a) => (a.games?.unit === 'game' ? a.stats?.games?.byDay : undefined))} />
			<Chart title="Publicité par jour" note="en euros, jours UTC" month={month} unit={eur} series={adsSeries} />
			{(lines.length > 0 || given.length > 0) && (
				<section className="pa-card ak-card">
					<header><h2>Comptes et jeu en ligne</h2></header>
					<dl className="mo-lines">
						{lines.map((l) => <Line key={l.what} label={l.label} value={int.format(l.now)}>{l.from && `depuis le ${dayName(l.from)} · `}{l.before !== null ? <Before month={month} value={l.before} than={l.now} text={int.format(l.before)} /> : `${monthName(shiftMonth(month, -1), false)} : pas de chiffre complet`}</Line>)}
						{given.map((g) => <Line key={`${g.app} ${g.key} ${g.from}`} label={g.label || g.key} value={int.format(g.value)}>du {dayName(g.from)} au {dayName(g.to)}, {g.source}, lu le {dayName(g.readAt)}</Line>)}
					</dl>
				</section>
			)}
			{q && <Limits q={q} at={new Date(near?.quotas?.at ?? q.takenAt ?? now)} kept={!!near?.quotas} />}
			<Help label="D'où viennent ces chiffres">
				<p><strong>Visiteurs, nouveaux joueurs, parties, versions</strong> : Umami, lu une seule fois puis gardé pour de bon. Un visiteur n'est pas une personne : le même joueur compte deux fois s'il change de réseau, et beaucoup d'appareils dont le pays n'arrive pas sont comptés comme un seul. Le nombre de visiteurs est donc trop bas, surtout pour Pétanque Game. Les nouveaux joueurs et les parties se comptent un par un : ce défaut ne les touche pas. Un nouveau joueur est un premier lancement de l'appli ; il revient si l'appli est réinstallée.</p>
				<p><strong>Comparer les visiteurs</strong> : toujours 28 jours contre 28 jours, sans pourcentage, car ils sont mal comptés. Les nouveaux joueurs se comparent par jour, car les mois n'ont pas la même longueur.</p>
				<p><strong>Publicité</strong> : LevelPlay, gardée jour par jour depuis le 1er novembre 2026. <strong>Achats</strong> : les relevés de Google et d'Apple, relus sur les derniers mois.</p>
				<p><strong>Taux de change</strong> : {keptRates ? `ceux du ${on(keptRates.at)}, gardés avec le mois` : "ceux d'aujourd'hui"}, les mêmes pour les deux mois.</p>
				<p><strong>Notes des stores et limites</strong> : aucun service n'en garde l'historique. La page garde le dernier relevé fait pendant les deux derniers jours du mois si l'admin est ouvert ces jours-là, sinon celui du jour de la première lecture.</p>
				{f && f.month === month && <p>Relevé du {new Date(f.generatedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}{f.complete ? ', complet.' : ', pas encore complet.'}</p>}
			</Help>
		</>
	);
}

/** Another account starts afresh: nothing read by the one before stays on the page. */
function AdminMonth() {
	const signIn = useAdminSession(STATS_LOCAL);
	return <Months key={signIn.session?.user.id ?? ''} {...signIn} />;
}

function Months({ session, ready, error }: ReturnType<typeof useAdminSession>) {
	const [now] = useState(() => new Date());
	const months = finishedMonths(now);
	const [month, setMonth] = useState<string | undefined>(() => monthFrom(location.search, now));
	const [r, setR] = useState<Reading>(NOTHING);
	const [kept, setKept] = useState<MoneySources & { reviews: Reviews | null }>({ revenue: null, orders: null, apple: null, rates: null, reviews: null });
	const [sources, setSources] = useState(ALL_FIRST);
	const asked = useRef<Partial<Record<SourceKey, symbol>>>({});
	const moneyDone = MONEY_KEYS.every((k) => sources[k].state !== 'first'), money = moneyDone ? kept : null;
	const rev = kept.reviews, revDone = sources.reviews.state !== 'first';
	const [limits, setLimits] = useState<Quotas | null>(null);
	/** out: the function does not know this account as the admin's, so no figure stays. */
	const [refused, setRefused] = useState<{ text: string; out: boolean } | null>(null);
	const [signInError, setSignInError] = useState<string | null>(null);
	const turn = useTurn();
	const signedIn = STATS_LOCAL || !!session;

	/** One call after the other until the month is whole; two refusals in a row stop it, and the button goes on. */
	async function read(m: string, go = false) {
		const alive = turn();
		if (m < FIRST_READ) return setR({ ...NOTHING, busy: false });
		setR((old) => ({ ...NOTHING, data: old.data?.month === m ? old.data : null }));
		let refusals = 0, problem: string | null = null, others = 0;
		for (let i = 0; i < CALLS_MAX; i++) {
			let pause = PAUSE_MS;
			try {
				const data = await monthFigures(m, go ? 'go' : undefined);
				go = false;
				if (!alive()) return;
				refusals = data.error ? refusals + 1 : 0;
				problem = data.error ? `Umami n'a pas répondu (${data.error}).` : null;
				setR({ data, busy: data.pending && !data.stopped, problem: null, absent: false });
				if (!data.pending || data.stopped) return;
				if (data.reading && others < OTHER_MAX) {
					others++;
					i--;
					pause = OTHER_MS;
				}
			} catch (e) {
				if (!alive()) return;
				if (e instanceof StatsError && e.status === 400) return setR({ ...NOTHING, busy: false, absent: true });
				if (e instanceof StatsError && (e.status === 401 || e.status === 403)) {
					setRefused({ text: statsMessage(e), out: true });
					return setR({ ...NOTHING, busy: false });
				}
				refusals++;
				problem = statsMessage(e);
			}
			if (refusals > 1) break;
			await new Promise((go) => setTimeout(go, pause));
			await tabShown();
			if (!alive()) return;
		}
		setR((old) => ({ ...old, busy: false, problem: problem ?? 'Elle dure plus longtemps que prévu.' }));
	}

	/** Ends this page's calls, and the function's questions after the one being answered. */
	async function stop(m: string) {
		const alive = turn();
		try {
			const data = await monthFigures(m, 'stop');
			// The last copy, when the call was cut on its way: nothing was stopped.
			if (alive()) setR({ data, busy: false, problem: data.stopped || data.complete ? null : "L'arrêt n'a pas été enregistré.", absent: false });
		} catch (e) {
			if (alive()) setR((old) => ({ ...old, busy: false, problem: `L'arrêt n'a pas été enregistré (${statsMessage(e)}).` }));
		}
	}

	useEffect(() => {
		if (signedIn && month) void read(month);
	}, [signedIn, month]);

	/** One source, asked again by itself while it fails; a click starts afresh. */
	async function readSource(k: SourceKey) {
		const mine = Symbol(k);
		asked.current[k] = mine;
		const alive = () => asked.current[k] === mine;
		const say = (state: Source['state'], why = '') => setSources((old) => ({ ...old, [k]: { state, why: why || old[k].why } }));
		setSources((old) => (old[k].state === 'first' ? old : { ...old, [k]: { ...old[k], state: 'asking' } }));
		for (let i = 0; ; i++) {
			try {
				const data = await SOURCES[k].ask();
				if (!alive()) return;
				setKept((old) => ({ ...old, [k]: data }));
				setRefused((old) => (old?.out ? old : null));
				return say('ok');
			} catch (e) {
				if (!alive()) return;
				if (e instanceof StatsError && (e.status === 401 || e.status === 403 || e.status === 0 || /auth/.test(e.message))) setRefused((old) => (old?.out ? old : { text: statsMessage(e), out: e.status === 401 || e.status === 403 }));
				const last = isFinal(e) || i >= SOURCE_AGAIN_MS.length;
				say(last ? 'failed' : 'later', statsMessage(e));
				if (last) return;
			}
			await new Promise((go) => setTimeout(go, SOURCE_AGAIN_MS[i]));
			await tabShown();
			if (!alive()) return;
			say('asking');
		}
	}

	useEffect(() => {
		if (!signedIn || !months.length) return;
		let here = true;
		for (const k of SOURCE_KEYS) void readSource(k);
		void quotas().catch(() => null).then((v) => { if (here) setLimits(v); });
		return () => { here = false; asked.current = {}; };
	}, [signedIn]);

	if (!ready) return <Loading />;
	if (!signedIn)
		return (
			<div className="pa-card as-signin">
				<p>Le récap du mois est réservé à l'administration du studio.</p>
				<GoogleSignIn onError={setSignInError} />
				{(signInError || error) && <p className="as-error">{signInError ?? error}</p>}
			</div>
		);
	if (!month) return <div className="as-root"><p className="pa-card">Le premier récap viendra à la fin du mois.</p></div>;
	function pick(m: string) {
		setMonth(m);
		history.replaceState(null, '', `${location.pathname}?mois=${m}`);
	}
	return (
		<div className="as-root">
			<div className="pa-bar">
				<label className="mo-pick">Mois <select className="rt-select" value={month} onChange={(e) => pick(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
			</div>
			{refused && <p className="pa-card as-error" role="alert">{refused.text}</p>}
			{(!refused || (!refused.out && (r.data || money?.revenue))) && <Recap month={month} r={r} money={money} moneyDone={moneyDone} rev={rev} revDone={revDone} sources={sources} readAgain={(k) => void readSource(k)} limits={limits} now={now} again={() => void read(month, true)} stop={() => void stop(month)} />}
		</div>
	);
}

export default guarded(AdminMonth);
