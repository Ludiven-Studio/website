// /admin/quotas/: every limit that could stop a game or a service, from the night's reading (ops limits/, through
// stats-admin's « quotas » action): how full, when it would be full, when it was read, and Unity's weekly screenshot.
import { useEffect, useState } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { STATS_LOCAL, StatsError, quotas, signInDown, statsMessage, type QuotaCounter, type Quotas } from '../../lib/statsAdmin';
import { CAPTURE_DAYS, QUOTA_GROUPS, isCopy, quotaFull, quotaMark, quotaName, quotaPct, quotaRead, quotaSummary, quotaTone, quotaValue, quotaWarning } from '../../lib/quotas';
import { useAdminSession } from './useAdminSession';
import { Help, Loading, Refresh, Tile, guarded } from './AdminParts';

const when = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const shortDay = (iso: string): string => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

function quotasMessage(e: unknown): string {
	if (signInDown(e)) return statsMessage(e);
	if (e instanceof StatsError && e.status === 404) return 'Pas encore de relevé : la nuit écrit le premier.';
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « quotas » : elle attend son redéploiement.";
	return statsMessage(e);
}

function Row({ c, now, group }: { c: QuotaCounter; now: Date; group?: string }) {
	const tone = quotaTone(c), mark = quotaMark(c), read = quotaRead(c, now), warning = quotaWarning(c), share = quotaPct(c);
	const pct = share !== null && !isCopy(c) ? Math.max(0, Math.round(share)) : null;
	return (
		<li className={`qu-row qu-${tone}`}>
			<span className="qu-name">
				<i className="qu-icon" aria-hidden="true">{mark.icon}</i>
				<span>
					<strong>{quotaName(c)}</strong>{group && <small> {group}</small>}
					<span className="qu-sr"> : {mark.word}</span>
					{warning && (tone === 'warn' || tone === 'bad') && <small className="qu-stops">{warning}</small>}
				</span>
			</span>
			<span className="qu-bar">
				{pct !== null && (
					<>
						<span className="qu-track" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} /></span>
						<b>{pct}{'\u00a0'}%</b>
					</>
				)}
			</span>
			<span className="qu-value">{quotaValue(c)}</span>
			<span className="qu-full">{quotaFull(c, now)}</span>
			<small className={`qu-read${read.late ? ' qu-late' : ''}`}>{read.text}</small>
		</li>
	);
}

function Page({ data }: { data: Quotas }) {
	const now = new Date();
	const s = quotaSummary(data, now);
	const groupName = (key: string) => QUOTA_GROUPS.find(([g]) => g === key)?.[1];
	const watched = new Set(s.watch.map((c) => c.key));
	const known = new Set(QUOTA_GROUPS.map(([g]) => g));
	const groups = QUOTA_GROUPS.map(([key, title]) => ({ key, title, rows: data.counters.filter((c) => (c.group === key || (key === 'other' && !known.has(c.group))) && !watched.has(c.key)) })).filter((g) => g.rows.length);
	return (
		<>
			<div className="ak-tiles">
				<Tile label="À surveiller" value={s.watch.length ? <span className="ak-warn-text">{s.watch.length}</span> : '0'} sub={`sur ${s.limits} limites`} />
				<Tile label="La prochaine pleine" value={s.next ? (s.next.fullBy === 'passed' ? 'Déjà' : shortDay(s.next.fullBy!)) : '–'} sub={s.next ? quotaName(s.next) : 'aucune date à moins d’un an'} />
				<Tile label="Relevé de la nuit" value={s.missed.length ? <span className="ak-warn-text">En retard</span> : data.takenAt ? 'Fait' : '–'} sub={data.takenAt ? when.format(new Date(data.takenAt)) : 'pas encore'} />
				<Tile label="Capture Unity" value={s.captureDue ? <span className="ak-warn-text">À faire</span> : 'À jour'} sub={s.lastCapture ? `la dernière : ${shortDay(s.lastCapture)}` : 'jamais faite'} />
			</div>
			{s.captureDue && (
				<p className="pa-card ak-note">
					<strong>Capture à faire.</strong> Unity ne donne pas sa consommation toute seule. Ouvre <a href="https://cloud.unity.com/" target="_blank" rel="noopener">Unity Cloud <span aria-hidden="true">↗</span></a>, page
					de l'usage du mois, et envoie la capture à la session Infra. Une fois tous les {CAPTURE_DAYS} jours.
				</p>
			)}
			{s.watch.length > 0 && (
				<section className="pa-card ak-card qu-card">
					<header><h2>À surveiller</h2></header>
					<ul>{s.watch.map((c) => <Row key={c.key} c={c} now={now} group={groupName(c.group)} />)}</ul>
				</section>
			)}
			{groups.map((g) => (
				<section key={g.key} className="pa-card ak-card qu-card">
					<header><h2>{g.title}</h2></header>
					<ul>{g.rows.map((c) => <Row key={c.key} c={c} now={now} />)}</ul>
				</section>
			))}
			<Help>
				Orange à partir de 70 %, rouge à partir de 85 %. « Plein vers le » suppose que ça continue au rythme des derniers
				relevés. Pour un compte par jour, le pourcentage est celui du mois entier à ce rythme. Une copie passe en rouge
				quand elle a plus de 30 h. Le disque du serveur Hetzner compte comme plein quand il reste 6 Go. Les limites de Supabase et d'Unity sont celles de leurs formules gratuites ; la sortie
				de données de Supabase est une estimation. Unity facture ce qui dépasse sa part gratuite, sans rien arrêter ; le prix
				par jour est calculé avec son tarif public.
			</Help>
		</>
	);
}

function AdminQuotas() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Quotas | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	async function load() {
		setBusy(true);
		setMessage(null);
		try {
			setData(await quotas());
		} catch (e) {
			setMessage(quotasMessage(e));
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
				<p>Les quotas sont réservés à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	return (
		<div className="as-root">
			<div className="pa-bar">
				<span className="as-muted">Relevé une fois par nuit</span>
				<Refresh busy={busy} onClick={() => void load()} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			{busy && !data && <Loading card>Lecture du relevé…</Loading>}
			{data && <Page data={data} />}
		</div>
	);
}

export default guarded(AdminQuotas);
