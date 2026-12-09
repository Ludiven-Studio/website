// /admin/campagnes/: each paid campaign per day — the visits from each ad, the taps on the store buttons after
// them, the spend set in supabase/functions/_shared/campaigns.mjs, and the app's new players beside them (a
// correlation) — through stats-admin.
import { useEffect, useState } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { STATS_LOCAL, StatsError, campaigns, statsMessage, type CampaignStats, type Campaigns } from '../../lib/statsAdmin';
import { useAdminSession } from './useAdminSession';
import { Help, Tile } from './AdminParts';
import AdminLanding from './AdminLanding';

const int = new Intl.NumberFormat('fr-FR');
const euro = (n: number, currency = 'EUR') => new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: n < 10 ? 2 : 0 }).format(n);
const when = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const dayLabel = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const AD_NAMES: Record<string, string> = { android: 'Android', ios: 'iPhone' };
const adName = (ad: string) => AD_NAMES[ad] ?? ad;
const PLATFORMS = ['android', 'ios'] as const;
const dec = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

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
export function campaignTile(list: CampaignStats[]): { taps: number; figure: string; lines: string[] } | null {
	const c = list.filter((x) => x.days.length).sort((a, b) => b.start.localeCompare(a.start))[0];
	if (!c) return null;
	const t = campaignTotals(c);
	const length = Math.round((Date.parse(c.end) - Date.parse(c.start)) / 86_400_000) + 1;
	const s = (n: number) => (n > 1 ? 's' : '');
	const perDay = t.players && t.playerDays ? (t.players.android + t.players.ios) / t.playerDays : null;
	const before = c.playersBefore ? c.playersBefore.android + c.playersBefore.ios : null;
	return {
		taps: t.taps,
		figure: int.format(t.taps),
		lines: [
			`appui${s(t.taps)} sur un store`,
			`${int.format(t.visits)} visite${s(t.visits)} de la pub${t.visits ? `, ${int.format(Math.round((100 * t.taps) / t.visits))} % ont appuyé` : ''}`,
			`${t.perTap === null ? '' : `${euro(t.perTap, c.currency)} par appui · `}${euro(t.spent, c.currency)} sur ${euro(c.budget, c.currency)}`,
			...(perDay === null ? [] : [`nouveaux joueurs : ${dec.format(perDay)} par jour${before === null ? '' : `, contre ${dec.format(before)} avant`}`]),
			`${c.name}, ${c.days.length < length ? `jour ${c.days.length} sur ${length}` : 'terminée'}`,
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
				<h2>{c.name} <small>campagne {c.campaign}, du {dayLabel(c.start)} au {dayLabel(c.end)}, {euro(c.dailySpend, c.currency)} par jour</small></h2>
			</header>
			<div className="ak-tiles">
				<Tile label="Visites venues de la pub" value={int.format(t.visits)} sub={c.ads.map((ad) => `${adName(ad)} ${int.format(t.byAd[ad])}`).join(' · ')} />
				<Tile label="Appuis sur un store" value={int.format(t.taps)} sub={`Google Play ${int.format(t.play)} · App Store ${int.format(t.appstore)}`} />
				<Tile label="Dépensé" value={euro(t.spent, c.currency)} sub={`sur ${euro(c.budget, c.currency)} prévus`} />
				<Tile label="Coût par appui" value={t.perTap === null ? '–' : euro(t.perTap, c.currency)} sub={t.visits ? `${int.format(Math.round((100 * t.taps) / t.visits))} % des visites` : 'pas encore de visite'} />
				<Tile
					label="Nouveaux joueurs de l'appli"
					value={t.players ? int.format(t.players.android + t.players.ios) : '–'}
					sub={t.players ? `${dec.format(perDay ?? 0)} par jour${before ? `, contre ${dec.format(before.android + before.ios)} avant` : ''}` : 'pas lus'}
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
							<th scope="col">Dépense</th>
							<th scope="col">Par appui</th>
							<th scope="col">Nouveaux joueurs<br /><small>Android · iPhone</small></th>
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

export default function AdminCampaigns() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Campaigns | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	async function load(refresh = false) {
		setBusy(true);
		setMessage(null);
		try {
			setData(await campaigns(refresh));
		} catch (e) {
			setMessage(campaignsMessage(e));
		} finally {
			setBusy(false);
		}
	}

	useEffect(() => {
		if (signedIn) void load();
	}, [signedIn]);

	if (!ready) return <p className="as-muted">Chargement…</p>;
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
					{busy ? "Lecture d'Umami…" : data ? `Chiffres du ${when(data.generatedAt)}${data.cached ? ' (gardés 10 min)' : ''}` : ''}
				</span>
				<button type="button" className="pa-btn" disabled={busy} onClick={() => void load(true)}>Actualiser</button>
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			<Help>
				Une visite : une page du site ouverte depuis le lien d'une pub (ses utm_*), comptée par le site lui-même, car Umami
				ne voit jamais les paramètres des adresses. Un appui : un toucher sur un bouton Google Play ou App Store après
				cette visite, dans le même onglet. Les deux ne sont comptés que depuis la mise à jour du site du 4 décembre 2026 :
				les visites d'avant ne sont pas connues. Les jours sont ceux de Paris. La dépense est le budget quotidien de la campagne, pas le montant facturé par Meta. Les
				installations se lisent dans la Play Console (acquisition, campagnes UTM) et dans App Store Connect (App
				Analytics, campagnes), qui reçoivent la campagne avec le lien.
				<br />
				Nouveaux joueurs : les téléphones qui ont ouvert l'appli pour la première fois ce jour-là (Pétanque Game 1.0.14 et
				suivantes), lus dans les statistiques de l'appli, par système. Ce sont tous les nouveaux joueurs, venus de la pub
				ou non : rien ne relie une visite du site à un téléphone, la colonne montre une corrélation, pas une attribution.
				La ligne grise donne la moyenne par jour des 7 jours d'avant la campagne, pour comparer. Une réinstallation compte
				comme un nouveau joueur, comme un téléphone qui passe d'une version d'avant la 1.0.14.
			</Help>
			{data?.campaigns.map((c) => <Campaign key={c.id} c={c} />)}
			{data?.landings?.map((l) => <AdminLanding key={l.app} l={l} />)}
			{data && data.campaigns.length === 0 && <p className="pa-card as-muted">Aucune campagne.</p>}
			{data && data.errors.length > 0 && (
				<p className="ak-note"><strong>Non lus</strong> : {data.errors.slice(0, 5).join(' · ')}{data.errors.length > 5 ? ` · et ${data.errors.length - 5} autres` : ''}</p>
			)}
		</div>
	);
}
