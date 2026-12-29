// /admin/campagnes/: the clicks that came from the posts on LinkedIn, Facebook and the other networks, post by post,
// with the store taps after them.
import type { PostRow, Posts } from '../../lib/statsAdmin';
import { NETWORK_NAMES, postDays, postName, postTotals } from '../../lib/campaignPosts';
import { Tile } from './AdminParts';

const int = new Intl.NumberFormat('fr-FR');
const n = (v: number | null | undefined): string => (v == null ? '?' : int.format(v));
const s = (v: number | null): string => (v !== null && v > 1 ? 's' : '');
const shortDay = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function Row({ r }: { r: PostRow }) {
	const { name, when } = postName(r.campaign);
	return (
		<tr>
			<th scope="row" className="ak-left">{name}<br /><small>{NETWORK_NAMES[r.network] ?? r.network}{when && ` · ${when}`}</small></th>
			<td><strong>{n(r.all?.visits)}</strong></td>
			<td>{n(r.week?.visits)}</td>
			<td>{n(r.today?.visits)}</td>
			<td>{n(r.all?.play)}</td>
			<td>{n(r.all?.appstore)}</td>
		</tr>
	);
}

export default function AdminPosts({ posts, readAt }: { posts: Posts; readAt: string }) {
	const since = shortDay(posts.since), days = postDays(readAt, new Date());
	return (
		<section className="pa-card ak-card">
			<header>
				<h2>Posts sur les réseaux <small>depuis le {since}</small></h2>
			</header>
			<div className="ak-tiles">
				{postTotals(posts.rows, posts.unread).map((t) => (
					<Tile key={t.network} label={`Clics depuis ${NETWORK_NAMES[t.network] ?? t.network}`} value={n(t.clicks)} sub={`${n(t.week)} ${days.week} · ${n(t.taps)} appui${s(t.taps)} sur un store`} />
				))}
			</div>
			{posts.rows.length === 0 ? <p className="ak-note">{posts.unread.length ? "Umami n'a pas donné tous les clics : réessaie dans un moment." : "Aucun clic compté pour l'instant."}</p> : (
				<div className="as-scroll">
					<table className="ak-table ak-num">
						<thead>
							<tr>
								<th scope="col" className="ak-left">Post</th>
								<th scope="col">Clics</th>
								<th scope="col">7 jours</th>
								<th scope="col">{days.today}</th>
								<th scope="col">Google Play</th>
								<th scope="col">App Store</th>
							</tr>
						</thead>
						<tbody>{posts.rows.map((r) => <Row key={`${r.network}|${r.campaign}`} r={r} />)}</tbody>
					</table>
				</div>
			)}
			<p className="ak-note">
				Un clic : une page du site ouverte depuis le lien du post ; la recharger compte encore. Google Play et App Store : les
				appuis sur leurs boutons ensuite. Seuls comptent les liens qui disent d'où ils viennent (ceux des posts préparés et
				les liens tagués plus bas). LinkedIn et Facebook peuvent afficher plus de clics : une page quittée avant de s'ouvrir,
				ou un navigateur qui bloque les statistiques, ne compte pas ici.
			</p>
		</section>
	);
}
