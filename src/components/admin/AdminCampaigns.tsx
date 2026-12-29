// /admin/campagnes/: each paid campaign per day — the visits from each ad, the taps on the store buttons after
// them, the spend set in supabase/functions/_shared/campaigns.mjs, and the app's new players beside them (a
// correlation) — through stats-admin.
import { useEffect, useState } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { STATS_LOCAL, StatsError, campaigns, follow, statsMessage, type CampaignStats, type Campaigns } from '../../lib/statsAdmin';
import { useAdminSession } from './useAdminSession';
import { useTurn } from './useTurn';
import { Again, Help, Loading, Refresh, Tile, guarded } from './AdminParts';
import { shownAppName } from '../../lib/appColors';
import AdminLanding from './AdminLanding';
import AdminPosts from './AdminPosts';

const int = new Intl.NumberFormat('fr-FR');
const euro = (n: number, currency = 'EUR') => new Intl.NumberFormat('fr-FR', { style: 'currency', currency, minimumFractionDigits: n < 10 && !Number.isInteger(n) ? 2 : 0, maximumFractionDigits: n < 10 ? 2 : 0 }).format(n);
const when = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const dayLabel = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const AD_NAMES: Record<string, string> = { android: 'Android', ios: 'iPhone' };
const adName = (ad: string) => AD_NAMES[ad] ?? ad;
const PLATFORMS = ['android', 'ios'] as const;
const dec = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const dec2 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const count = (n: number) => (n >= 10 ? int.format(Math.round(n)) : dec.format(n));
const shortDay = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
// A visit can tap several times: taps per visit, not a share of visitors.
const tapsPerVisit = (taps: number, visits: number) => {
	const r = taps / visits;
	return `${dec2.format(r)} appui${r >= 2 ? 's' : ''} par visite`;
};
// PLAYERS_BEFORE_DAYS in supabase/functions/_shared/campaigns.mjs.
const PLAYERS_BEFORE_DAYS = 7;

function campaignsMessage(e: unknown): string {
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « campaigns » : elle attend son déploiement.";
	return statsMessage(e);
}

/** The campaign's totals so far. */
export function campaignTotals(c: CampaignStats) {
	const visits = c.days.reduce((n, d) => n + Object.values(d.visits).reduce((a, b) => a + b, 0), 0);
	const byAd = Object.fromEntries(c.ads.map((ad) => [ad, c.days.reduce((n, d) => n + (d.visits[ad] ?? 0), 0)]));
	const play = c.days.reduce((n, d) => n + d.taps.play, 0);
	const appstore = c.days.reduce((n, d) => n + d.taps.appstore, 0);
	const spent = c.days.reduce((n, d) => n + d.spend, 0);
	// New players: the days read only, so an unread day does not count as 0.
	const read = c.days.filter((d) => d.players);
	const players = read.length
		? (Object.fromEntries(PLATFORMS.map((p) => [p, read.reduce((n, d) => n + (d.players?.[p] ?? 0), 0)])) as Record<(typeof PLATFORMS)[number], number>)
		: null;
	return { visits, byAd, play, appstore, taps: play + appstore, spent, perTap: play + appstore ? spent / (play + appstore) : null, players, playerDays: read.length };
}

/** The home tile: the latest campaign's taps, and its key figures in a few lines. */
export function campaignTile(list: CampaignStats[]): { taps: number; figure: string; lines: string[]; more: string[] } | null {
	const c = list.filter((x) => x.days.length).sort((a, b) => b.start.localeCompare(a.start))[0];
	if (!c) return null;
	const t = campaignTotals(c);
	const length = Math.round((Date.parse(c.end) - Date.parse(c.start)) / 86_400_000) + 1;
	const s = (n: number) => (n > 1 ? 's' : '');
	const perDay = t.players && t.playerDays ? (t.players.android + t.players.ios) / t.playerDays : null;
	const before = c.playersBefore ? c.playersBefore.android + c.playersBefore.ios : null;
	const since = shortDay(c.start);
	return {
		taps: t.taps,
		figure: int.format(t.taps),
		lines: [
			`appui${s(t.taps)} sur un store · depuis le ${since}`,
			`~${euro(t.spent, c.currency)} dépensés${t.perTap === null ? '' : ` · ~${euro(t.perTap, c.currency)} par appui`}`,
			`${c.name}, ${c.days.length < length ? `jour ${c.days.length} sur ${length}` : 'terminée'}`,
		],
		more: [
			`${int.format(t.visits)} visite${s(t.visits)} de la pub${t.visits ? ` · ${tapsPerVisit(t.taps, t.visits)}` : ''}`,
			`~${euro(t.spent, c.currency)} : budget ${euro(c.dailySpend, c.currency)}/j × ${c.days.length} j sur ${euro(c.budget, c.currency)}, pas la facture Meta`,
			...(perDay === null ? [] : [`premières ouvertures de l'appli : ${count(perDay)} par jour depuis le ${since}${before === null ? '' : `, contre ${count(before)} les ${PLAYERS_BEFORE_DAYS} jours d'avant`} (pub ou non)`]),
		],
	};
}

function Campaign({ c }: { c: CampaignStats }) {
	const t = campaignTotals(c);
	const unread = c.days.filter((d) => !d.read).length;
	const before = c.playersBefore;
	const perDay = t.players && t.playerDays ? (t.players.android + t.players.ios) / t.playerDays : null;
	return (
		<section className="pa-card ak-card">
			<header>
				<h2>{shownAppName(c.name)} <small>campagne {c.campaign}, du {dayLabel(c.start)} au {dayLabel(c.end)}, {euro(c.dailySpend, c.currency)} par jour</small></h2>
			</header>
			<div className="ak-tiles">
				<Tile label="Visites venues de la pub" value={int.format(t.visits)} sub={c.ads.map((ad) => `${adName(ad)} ${int.format(t.byAd[ad])}`).join(' · ')} />
				<Tile label="Appuis sur un store" value={int.format(t.taps)} sub={`Google Play ${int.format(t.play)} · App Store ${int.format(t.appstore)}`} />
				<Tile label="Budget écoulé" value={`~${euro(t.spent, c.currency)}`} sub={`${euro(c.dailySpend, c.currency)}/j × ${c.days.length} j sur ${euro(c.budget, c.currency)} prévus, pas la facture Meta`} />
				<Tile label="Coût par appui" value={t.perTap === null ? '–' : `~${euro(t.perTap, c.currency)}`} sub={t.visits ? tapsPerVisit(t.taps, t.visits) : 'pas encore de visite'} />
				<Tile
					label="Premières ouvertures de l'appli"
					value={t.players ? int.format(t.players.android + t.players.ios) : '–'}
					sub={t.players ? `${count(perDay ?? 0)} par jour${before ? `, contre ${count(before.android + before.ios)} les ${PLAYERS_BEFORE_DAYS} jours d'avant` : ''} (pub ou non)` : 'pas lues'}
				/>
			</div>
			{unread > 0 && <p className="ak-note">{unread} jour{unread > 1 ? 's' : ''} pas lu{unread > 1 ? 's' : ''} : Umami n'a pas répondu (détail en bas de page).</p>}
			<div className="as-scroll">
				<table className="ak-table ak-num">
					<thead>
						<tr>
							<th scope="col">Jour</th>
							{c.ads.map((ad) => <th scope="col" key={ad}>Visites {adName(ad)}</th>)}
							<th scope="col">Google Play</th>
							<th scope="col">App Store</th>
							<th scope="col">Budget du jour</th>
							<th scope="col">Par appui</th>
							<th scope="col">Premières ouvertures<br /><small>Android · iPhone</small></th>
						</tr>
					</thead>
					<tbody>
						{[...c.days].reverse().map((d) => {
							const taps = d.taps.play + d.taps.appstore;
							return (
								<tr key={d.day}>
									<th scope="row">{dayLabel(d.day).replace(/ /g, '\u00a0')}</th>
									{c.ads.map((ad) => <td key={ad}>{d.read ? int.format(d.visits[ad] ?? 0) : '?'}</td>)}
									<td>{d.read ? int.format(d.taps.play) : '?'}</td>
									<td>{d.read ? int.format(d.taps.appstore) : '?'}</td>
									<td>{euro(d.spend, c.currency)}</td>
									<td>{d.read && taps ? euro(d.spend / taps, c.currency) : '–'}</td>
									<td>{d.players ? PLATFORMS.map((p) => int.format(d.players![p])).join(' · ') : '?'}</td>
								</tr>
							);
						})}
						<tr className="ak-total">
							<th scope="row">Total</th>
							{c.ads.map((ad) => <td key={ad}>{int.format(t.byAd[ad])}</td>)}
							<td>{int.format(t.play)}</td>
							<td>{int.format(t.appstore)}</td>
							<td>{euro(t.spent, c.currency)}</td>
							<td>{t.perTap === null ? '–' : euro(t.perTap, c.currency)}</td>
							<td>{t.players ? PLATFORMS.map((p) => int.format(t.players![p])).join(' · ') : '?'}</td>
						</tr>
						{before && (
							<tr className="ak-before">
								<th scope="row">Moyenne 7&nbsp;j avant</th>
								<td colSpan={c.ads.length + 4} />
								<td>{PLATFORMS.map((p) => dec.format(before[p])).join(' · ')}</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>
		</section>
	);
}

function AdminCampaigns() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Campaigns | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	const turn = useTurn();

	async function load(refresh = false) {
		const alive = turn();
		setBusy(true);
		setMessage(null);
		try {
			await follow(campaigns, setData, alive, refresh);
		} catch (e) {
			setMessage(campaignsMessage(e));
		} finally {
			setBusy(false);
		}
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
				<p>Les campagnes sont réservées à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	return (
		<div className="as-root">
			<div className="pa-bar">
				<span className="as-muted">
					{busy && data ? "Lecture d'Umami…" : data ? `Chiffres du ${when(data.generatedAt)}${data.stale ? ', la dernière lecture a échoué' : data.cached ? ' (gardés 10 min)' : ''}` : ''}
				</span>
				<Again on={data?.reading} />
				<Refresh busy={busy || !!data?.reading} onClick={() => void load(true)} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			<Help>
				Une visite : une page du site ouverte depuis le lien d'une pub (ses utm_*), comptée par le site lui-même, car Umami
				ne voit jamais les paramètres des adresses. Un appui : un toucher sur un bouton Google Play ou App Store après
				cette visite, dans le même onglet. Les deux ne sont comptés que depuis la mise à jour du site du 4 décembre 2026 :
				les visites d'avant ne sont pas connues. Les jours sont ceux de Paris. La dépense est le budget quotidien de la campagne, compté en entier pour le jour en cours, pas le montant facturé par Meta (lu dans le gestionnaire de publicités). Un appui n'est pas une personne : une visite peut appuyer plusieurs fois, d'où des appuis par visite et non un pourcentage. Les
				installations se lisent dans la Play Console (acquisition, campagnes UTM) et dans App Store Connect (App
				Analytics, campagnes), qui reçoivent la campagne avec le lien.
				<br />
				Premières ouvertures : les téléphones qui ont ouvert l'appli pour la première fois ce jour-là (Pétanque Game 1.0.14 et
				suivantes), lus dans les statistiques de l'appli, par système. Ce sont tous les nouveaux joueurs, venus de la pub
				ou non : rien ne relie une visite du site à un téléphone, la colonne montre une corrélation, pas une attribution.
				La ligne grise donne la moyenne par jour des 7 jours d'avant la campagne, pour comparer. Une réinstallation compte
				comme une première ouverture, comme un téléphone qui passe d'une version d'avant la 1.0.14.
			</Help>
			{busy && !data && <Loading card>Lecture d'Umami…</Loading>}
			{data?.posts && <AdminPosts posts={data.posts} readAt={data.generatedAt} />}
			{data?.campaigns.map((c) => <Campaign key={c.id} c={c} />)}
			{data?.landings?.map((l) => <AdminLanding key={l.app} l={l} />)}
			{data && data.campaigns.length === 0 && <p className="pa-card as-muted">Aucune campagne.</p>}
			{data && data.errors.length > 0 && (
				<p className="ak-note"><strong>Non lus</strong> : {data.errors.slice(0, 5).join(' · ')}{data.errors.length > 5 ? ` · et ${data.errors.length - 5} autres` : ''}</p>
			)}
		</div>
	);
}

export default guarded(AdminCampaigns);
