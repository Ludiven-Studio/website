// /admin/avis/: the stores' ratings of each app (App Store from Apple's public lookup, Google Play from the Play
// Console's exports), then both stores' written reviews with our reply, and the links to the games' Play community
// posts, through stats-admin.
import { useEffect, useState } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { STATS_LOCAL, StatsError, reviews, signInDown, statsMessage, type ApplePage, type Review, type Reviews, type StoreRating } from '../../lib/statsAdmin';
import { STORE_NAMES, byRatings, playProblem, starLabel, studioAverage, unanswered } from '../../lib/reviews';
import { useAdminSession } from './useAdminSession';
import { AppName, Fresh, Help, Loading, Pill, Refresh, Tile, guarded } from './AdminParts';
import { shownAppName } from '../../lib/appColors';

const int = new Intl.NumberFormat('fr-FR');
const one = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const day = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const COUNTRY = new Intl.DisplayNames(['fr'], { type: 'region' });
const LANG = new Intl.DisplayNames(['fr'], { type: 'language' });

function reviewsMessage(e: unknown): string {
	if (signInDown(e)) return statsMessage(e);
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « reviews » : elle attend son redéploiement.";
	if (e instanceof StatsError && e.status === 502) return "Les stores n'ont pas répondu.";
	return statsMessage(e);
}

export function Rating({ r }: { r: StoreRating | undefined }) {
	const label = starLabel(r);
	if (!r?.live) return <span className="as-muted">{label}</span>;
	const title = r.countries.length ? r.countries.map((c) => `${COUNTRY.of(c.country.toUpperCase())} : ${one.format(c.average)} (${c.count})`).join('\n') : undefined;
	return r.url ? <a href={r.url} target="_blank" rel="noopener" title={title}>{label}</a> : <span title={title}>{label}</span>;
}

function Stars({ n }: { n: number }) {
	return <span className="av-stars" role="img" aria-label={`${n} étoile${n > 1 ? 's' : ''} sur 5`}>{'★'.repeat(n)}<span aria-hidden="true">{'★'.repeat(5 - n)}</span></span>;
}

const country = (c: string | undefined): string => (c ? (COUNTRY.of(c.toUpperCase()) ?? c) : '');

export function ReviewItem({ r, name }: { r: Review; name: string }) {
	const lang = r.lang ? (LANG.of(r.lang) ?? r.lang) : '';
	const where = r.store === 'appstore' ? `${STORE_NAMES.appstore} ${country(r.country)}`.trim() : STORE_NAMES[r.store];
	return (
		<li className={`av-review${r.stars <= 2 ? ' av-low' : ''}`}>
			<header>
				<Stars n={r.stars} />
				<AppName name={name} of={r.app} />
				<span className="as-muted">
					{[day(r.at), where, r.version && `version ${r.version}`, lang].filter(Boolean).join(' · ')}
					{r.source && <> · <a href={r.source} target="_blank" rel="noopener">page lue</a></>}
				</span>
			</header>
			{r.title && <strong>{r.title}</strong>}
			{r.text ? <p>{r.text}</p> : <p className="as-muted">Note sans texte.</p>}
			{r.reply ? (
				<blockquote className="av-reply"><span>Notre réponse{r.replyAt ? `, le ${day(r.replyAt)}` : ''} :</span> {r.reply}</blockquote>
			) : r.text && r.link ? (
				<a className="av-answer" href={r.link} target="_blank" rel="noopener">{r.store === 'appstore' ? 'Répondre dans App Store Connect' : 'Répondre dans la Play Console'}</a>
			) : null}
		</li>
	);
}

/** What the App Store part of the list holds: how many written reviews, from which pages, from when. */
export function appleReach(reviews: Review[], pages: ApplePage[] | undefined): string {
	if (!pages?.length) return "App Store : aucune page d'avis lue (aucune note dans les pays lus, ou la page n'a pas répondu).";
	const mine = reviews.filter((r) => r.store === 'appstore');
	const lands = [...new Set(pages.map((p) => country(p.country)))].join(', ');
	const span = mine.length ? `, du ${day(mine[mine.length - 1].at)} au ${day(mine[0].at)}` : '';
	return `App Store : ${mine.length} avis écrit${mine.length > 1 ? 's' : ''}${span}, lu${mine.length > 1 ? 's' : ''} sur la page publique de l'appli (${lands}). Apple n'y montre qu'une dizaine d'avis par pays, choisis par lui : les plus anciens peuvent manquer.`;
}

function Page({ data }: { data: Reviews }) {
	const [app, setApp] = useState('');
	const [stars, setStars] = useState(0);
	const [open, setOpen] = useState(false);
	const [store, setStore] = useState('');
	const all = studioAverage(data);
	const names = new Map(data.apps.map((a) => [a.app, a.name]));
	const apple = data.apps.flatMap((a) => a.stores).filter((s) => s.store === 'appstore');
	const play = data.apps.flatMap((a) => a.stores).filter((s) => s.store === 'play');
	const sum = (list: StoreRating[]) => ({ count: list.reduce((n, s) => n + s.count, 0), apps: list.filter((s) => s.live).length });
	const problem = playProblem(data.play);
	const listed = data.reviews.filter((r) => (!app || r.app === app) && (!store || r.store === store) && (!stars || r.stars === stars) && (!open || unanswered(r)));
	const month = data.reviews.filter((r) => r.store === 'play' && Date.parse(r.at) >= Date.parse(data.generatedAt) - 30 * 86_400_000);
	const posts = data.apps.filter((a) => a.posts);
	const monthAvg = month.length ? month.reduce((n, r) => n + r.stars, 0) / month.length : null;
	return (
		<>
			{problem && <p className="ak-note"><strong>Google Play</strong> : {problem}. Les notes de l'App Store sont là quand même.</p>}
			<div className="ak-tiles">
				<Tile label="Note moyenne" value={all.average === null ? '–' : `★ ${one.format(all.average)}`} sub={`${int.format(all.count)} notes, tous stores`} />
				<Tile label="App Store" value={int.format(sum(apple).count)} sub={`notes, ${sum(apple).apps} appli${sum(apple).apps > 1 ? 's' : ''} en ligne`} />
				<Tile label="Google Play" value={data.play === 'ok' ? int.format(sum(play).count) : '–'} sub={data.play === 'ok' ? `notes, ${sum(play).apps} appli${sum(play).apps > 1 ? 's' : ''}` : 'pas encore lu'} />
				<Tile label="Google · 30 derniers jours" value={monthAvg === null ? '–' : `★ ${one.format(monthAvg)}`} sub={data.play === 'ok' ? `${month.length} note${month.length > 1 ? 's' : ''}` : 'pas encore lu'} />
			</div>
			<section className="pa-card ak-card">
				<header><h2>Par appli</h2></header>
				<div className="as-scroll">
					<table className="ak-table">
						<thead><tr><th scope="col">Appli</th><th scope="col">App Store</th><th scope="col">Google Play</th><th scope="col" className="ak-wide">Google, 30 derniers jours</th></tr></thead>
						<tbody>
							{byRatings(data.apps).map((a) => (
								<tr key={a.app}>
									<th scope="row"><AppName name={a.name} of={a.app} /></th>
									<td><Rating r={a.stores.find((s) => s.store === 'appstore')} /></td>
									<td>{data.play === 'ok' ? <Rating r={a.stores.find((s) => s.store === 'play')} /> : <span className="as-muted">–</span>}</td>
									<td className="ak-wide">{a.last30.count ? starLabel(a.last30) : <span className="as-muted">–</span>}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>
			<section className="pa-card ak-card">
				<header><h2>Derniers avis <small>Google Play et App Store, du plus récent</small></h2></header>
				{data.play !== 'ok' && <p className="as-muted">Google Play : ses avis arrivent dès que l'accès aux rapports est ouvert.</p>}
				{data.reviews.length > 0 || data.play === 'ok' ? (
					<>
						<div className="av-filters">
							<label>Appli{' '}
								<select value={app} onChange={(e) => setApp(e.target.value)}>
									<option value="">toutes</option>
									{data.apps.map((a) => <option key={a.app} value={a.app}>{shownAppName(a.name)}</option>)}
								</select>
							</label>
							<label>Store{' '}
								<select value={store} onChange={(e) => setStore(e.target.value)}>
									<option value="">les deux</option>
									<option value="play">{STORE_NAMES.play}</option>
									<option value="appstore">{STORE_NAMES.appstore}</option>
								</select>
							</label>
							<label>Étoiles{' '}
								<select value={stars} onChange={(e) => setStars(Number(e.target.value))}>
									<option value={0}>toutes</option>
									{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}
								</select>
							</label>
							<label className="as-check"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /> sans réponse</label>
						</div>
						{listed.length ? (
							<ul className="av-list">{listed.map((r) => <ReviewItem key={`${r.store}-${r.app}-${r.at}-${r.stars}-${r.text.slice(0, 20)}`} r={r} name={names.get(r.app) ?? r.app} />)}</ul>
						) : <p className="as-muted">Aucun avis {data.reviews.length ? 'avec ces filtres' : 'pour le moment'}.</p>}
					</>
				) : null}
				<p className="as-muted av-reach">{appleReach(data.reviews, data.applePages)}</p>
			</section>
			{posts.length > 0 && (
				<section className="pa-card ak-card">
					<header><h2>Posts de la communauté <small>Google Play, jeux seulement</small></h2></header>
					<p className="as-muted">
						Sur la fiche d'un jeu, Google Play laisse les joueurs poser des questions et signaler des bugs, et vous
						pouvez y répondre depuis l'appli Play Store. Google ne les donne ni par une API ni dans les exports : ils se
						lisent seulement sur la fiche.
					</p>
					<ul className="av-posts">
						{posts.map((a) => (
							<li key={a.app}><AppName name={a.name} of={a.app} /> <a href={a.posts} target="_blank" rel="noopener">Ouvrir la fiche Google Play</a></li>
						))}
					</ul>
				</section>
			)}
			{data.errors.length > 0 && (
				<Help label={`Non lu (${data.errors.length})`}><ul className="as-errors">{data.errors.map((e) => <li key={e}>{e}</li>)}</ul></Help>
			)}
			<Help>
				<p>
					App Store : la note moyenne et le nombre de notes que montre Apple dans chaque pays lu (France, Belgique,
					Suisse, Luxembourg, Canada, États-Unis, Royaume-Uni, Irlande, Australie, Allemagne, Autriche, Espagne, Italie,
					Portugal, Pays-Bas), réunis par leur nombre ; le détail par pays en survolant la note. Les avis écrits viennent
					de la page publique de l'appli, dans chaque pays où elle a des notes : Apple n'y montre qu'une dizaine d'avis
					par pays, de son choix, et le flux RSS d'avis d'Apple ne renvoie plus rien. Pour les avoir tous, il faudrait une
					clé App Store Connect « Customer Support ».
				</p>
				<p>
					Google Play : la note moyenne de Google, et chaque note avec son texte et notre réponse, d'après les exports
					de la Play Console (mis à jour une fois par jour). Le nombre est celui des notes de ces exports, et les
					30 derniers jours ne comptent que Google, le seul store dont on lit toutes les notes. Les avis sont relus
					toutes les heures ; « Actualiser » les relit tout de suite (au plus une fois par minute).
				</p>
			</Help>
		</>
	);
}

function AdminReviews() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Reviews | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	async function load(refresh = false) {
		setBusy(true);
		setMessage(null);
		try {
			setData(await reviews(refresh));
		} catch (e) {
			setMessage(reviewsMessage(e));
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
				<p>Les avis sont réservés à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	return (
		<div className="as-root">
			<div className="pa-bar">
				<span className="as-muted">
					{busy && data ? 'Lecture des stores…' : data ? <Fresh at={data.generatedAt} source="reviews" /> : ''}
				</span>
				{data?.play === 'closed' && <Pill tone="warn">Google Play : accès pas encore ouvert</Pill>}
				<Refresh busy={busy} onClick={() => void load(true)} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			{busy && !data && <Loading card>Lecture des stores…</Loading>}
			{data && <Page data={data} />}
		</div>
	);
}

export default guarded(AdminReviews);
