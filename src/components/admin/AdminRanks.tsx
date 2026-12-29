// /admin/classements/: each app in the App Store's top 100 charts and in both stores' searches, today and over 90
// days, through stats-admin's « ranks » action.
import { useEffect, useState } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { STATS_LOCAL, StatsError, ranks, signInDown, statsMessage, type Ranks } from '../../lib/statsAdmin';
import { LIST_NAMES, STORE_LABEL, appRanks, countryName, type AppRanks, type RankLine } from '../../lib/ranks';
import { useAdminSession } from './useAdminSession';
import { AppName, Fresh, Help, Loading, Refresh, Tile, guarded } from './AdminParts';
import { RANK_WORDS } from '../../../supabase/functions/_shared/storeRanks.mjs';

function ranksMessage(e: unknown): string {
	if (signInDown(e)) return statsMessage(e);
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « ranks » : elle attend son redéploiement.";
	if (e instanceof StatsError && e.status === 502) return "Les stores n'ont pas répondu.";
	return statsMessage(e);
}

const W = 180;
const H = 28;

/** The line's last 90 days, rank 1 at the top; a gap is a day out of the list or not read. */
function Spark({ trend, depth, label }: { trend: (number | null)[]; depth: number; label: string }) {
	// The line's own range, at least 10 places, so a move of a few places shows; the dotted line is its best rank.
	const seen = trend.filter((v): v is number => v != null);
	const best = Math.min(...seen, depth);
	const worst = Math.max(...seen, best + 10);
	const x = (i: number) => (i / Math.max(trend.length - 1, 1)) * (W - 4) + 2;
	const y = (v: number) => 2 + ((v - best) / (worst - best)) * (H - 4);
	const runs: string[] = [];
	let run: string[] = [];
	trend.forEach((v, i) => {
		if (v == null) {
			if (run.length) runs.push(run.join(' '));
			run = [];
		} else run.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
	});
	if (run.length) runs.push(run.join(' '));
	const last = trend.length - 1;
	const known = trend.filter((v) => v != null).length;
	return (
		<svg className="rk-spark" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${label} : ${known} jour${known > 1 ? 's' : ''} classé${known > 1 ? 's' : ''} sur ${trend.length}, meilleur rang ${best}`}>
			<line x1="2" x2={W - 2} y1={y(best)} y2={y(best)} className="rk-top" />
			{runs.map((pts) => (pts.includes(' ') ? <polyline key={pts} points={pts} /> : null))}
			{runs.map((pts) => (pts.includes(' ') ? null : <circle key={pts} cx={pts.split(',')[0]} cy={pts.split(',')[1]} r="2" />))}
			{trend[last] != null && <circle className="rk-now" cx={x(last)} cy={y(trend[last]!)} r="3" />}
		</svg>
	);
}

function Moved({ n }: { n: number | null }) {
	if (n == null) return <span className="as-muted">–</span>;
	if (n === 0) return <span className="as-muted">=</span>;
	return <span className={n > 0 ? 'rk-up' : 'rk-down'}>{n > 0 ? `▲ ${n}` : `▼ ${-n}`}</span>;
}

function Rank({ l }: { l: RankLine }) {
	if (l.rank != null) return <strong>#{l.rank}</strong>;
	return <span className="as-muted">{l.list === 'search' ? `hors des ${l.depth} premiers` : 'hors top 100'}</span>;
}

function Lines({ lines, head }: { lines: RankLine[]; head: string }) {
	return (
		<div className="as-scroll">
			<table className="ak-table rk-table">
				<thead><tr><th scope="col">{head}</th><th scope="col">Rang</th><th scope="col">7 jours</th><th scope="col" className="ak-wide">90 jours <span className="as-muted">(haut : son meilleur rang)</span></th></tr></thead>
				<tbody>
					{lines.map((l) => {
						const where = l.list === 'search'
							? <>« {l.label} » <span className="as-muted">· {STORE_LABEL[l.store]} {countryName(l.country)}</span></>
							: <>{l.label} <span className="as-muted">· {LIST_NAMES[l.list]} · {countryName(l.country)}</span></>;
						return (
							<tr key={l.key} className={l.rank == null ? 'ak-before' : undefined}>
								<th scope="row">{where}</th>
								<td><Rank l={l} /></td>
								<td><Moved n={l.moved} /></td>
								<td className="ak-wide"><Spark trend={l.trend} depth={l.rank ?? 100} label={l.label} /></td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}

function AppCard({ a }: { a: AppRanks }) {
	return (
		<section className="pa-card ak-card">
			<header><h2><AppName name={a.name} of={a.app} /></h2></header>
			<h3 className="rk-h3">Classements de l'App Store</h3>
			{a.charts.length ? <Lines lines={a.charts} head="Catégorie" /> : null}
			<p className="as-muted">
				{a.charts.length ? `Hors top 100 dans ${a.unranked} autre${a.unranked > 1 ? 's' : ''} liste${a.unranked > 1 ? 's' : ''}.` : `Hors top 100 dans les ${a.unranked} listes lues.`}
			</p>
			<h3 className="rk-h3">Recherche <small>position approchée</small></h3>
			{a.searches.length ? <Lines lines={a.searches} head="Mot cherché" /> : null}
			{a.unfound.map((u) => (
				<p key={`${u.store}${u.country}`} className="as-muted">
					Pas dans les {u.depth} premiers sur {STORE_LABEL[u.store]} {countryName(u.country)} : {u.words.map((w) => `« ${w} »`).join(', ')}.
				</p>
			))}
		</section>
	);
}

function Page({ data }: { data: Ranks }) {
	const { apps } = appRanks(data);
	const ranked = data.charts.filter((c) => c.rank != null);
	const best = ranked.length ? Math.min(...ranked.map((c) => c.rank!)) : null;
	const found = data.searches.filter((s) => s.rank != null && s.rank <= 10);
	const lands = [...new Set(data.charts.map((c) => c.country))].map(countryName).join(', ');
	return (
		<>
			<div className="ak-tiles">
				<Tile label="Meilleur rang App Store" value={best ? `#${best}` : '–'} sub={best ? 'dans un top 100 de catégorie' : 'aucune appli dans un top 100'} />
				<Tile label="Top 100 App Store" value={String(ranked.length)} sub={`liste${ranked.length > 1 ? 's' : ''} où une appli figure`} />
				<Tile label="Recherches" value={String(found.length)} sub={`mot${found.length > 1 ? 's' : ''} où une appli sort dans les 10 premiers`} />
				<Tile label="Historique" value={data.history ? String(new Set(data.history.map((r) => r.day)).size) : '–'} sub={data.history ? 'jours relevés avec un rang' : 'table pas encore créée'} />
			</div>
			{apps.map((a) => <AppCard key={a.app} a={a} />)}
			{data.errors.length > 0 && (
				<Help label={`Non lu (${data.errors.length})`}><ul className="as-errors">{data.errors.map((e) => <li key={e}>{e}</li>)}</ul></Help>
			)}
			<Help>
				<p>
					Classements : le top 100 gratuit et le top 100 des plus rentables de l'App Store, dans chaque catégorie où
					Apple range l'appli, pour ces pays : {lands}. Apple ne publie que les 100 premiers : au-delà, « hors top
					100 ». Google Play ne publie pas ses classements (ni API, ni Play Console).
				</p>
				<p>
					Recherche : la place de l'appli parmi les réponses à un mot. App Store : l'API de recherche d'Apple (200
					réponses), proche de la recherche de l'App Store sans être la même, qui varie avec chaque personne. Google
					Play : la page de recherche publique en France (une trentaine de réponses). Les deux sont des ordres de
					grandeur, à suivre dans le temps plutôt qu'au rang près.
				</p>
				<p>
					Mots suivis : {RANK_WORDS.map((w) => `« ${w.word} » (${w.country.toUpperCase()})`).join(', ')}. Ils viennent
					des mots-clés App Store de chaque appli ; pour en changer, le demander.
				</p>
				<p>
					Relevé toutes les deux heures tant que l'accueil de l'admin est ouvert ; « Actualiser » relit les stores si
					le dernier relevé a plus d'une demi-heure. La courbe garde chaque jour le dernier relevé, sur 90 jours : en haut le rang 1, un trou est un
					jour hors de la liste ; le point plein est aujourd'hui.
				</p>
			</Help>
		</>
	);
}

function AdminRanks() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Ranks | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	async function load(refresh = false) {
		setBusy(true);
		setMessage(null);
		try {
			setData(await ranks(refresh));
		} catch (e) {
			setMessage(ranksMessage(e));
		} finally {
			setBusy(false);
		}
	}

	useEffect(() => {
		if (signedIn) void load();
	}, [signedIn]);

	if (!ready) return <Loading />;
	if (!signedIn)
		return (
			<div className="pa-card as-signin">
				<p>Les classements sont réservés à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	return (
		<div className="as-root">
			<div className="pa-bar">
				<span className="as-muted">
					{busy && data ? 'Lecture des stores (une minute environ)…' : data ? <Fresh at={data.generatedAt} source="ranks" /> : ''}
				</span>
				<Refresh busy={busy} onClick={() => void load(true)} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			{busy && !data && <Loading card>Lecture des stores (une minute environ)…</Loading>}
			{data && <Page data={data} />}
		</div>
	);
}

export default guarded(AdminRanks);
