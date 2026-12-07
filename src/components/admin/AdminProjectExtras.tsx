// The extra cards of /admin/projet/: visits and new players per day, the most seen screens, the rewarded videos.
import { Bars, DayStack, Help, Tile } from './AdminParts';
import { duration, rewardedSteps, visitSeries } from '../../lib/projectExtras';
import type { ProjectStats } from '../../lib/statsAdmin';

const int = new Intl.NumberFormat('fr-FR');
const pct = (x: number | null): string => (x == null ? '–' : `${Math.round(x * 100)} %`);
const plural = (n: number, word: string) => `${int.format(Math.round(n))} ${word}${Math.round(n) > 1 ? 's' : ''}`;

export function VisitsCard({ p, color }: { p: ProjectStats; color: string }) {
	const v = visitSeries(p);
	if (!v.days.length) return null;
	return (
		<section className="pa-card ak-card gd-card">
			<header><h2>Visites et nouveaux joueurs <small>{p.days} j, aujourd'hui jusqu'à maintenant</small></h2></header>
			<div className="ak-tiles">
				<Tile label={`Visites · ${p.days} j`} value={p.visits ? int.format(v.totalVisits) : '–'} sub={v.unread ? `${v.unread} j non lus` : 'toutes les visites'} />
				{p.newPlayers && <Tile label={`Nouveaux joueurs · ${p.days} j`} value={int.format(v.totalPlayers)} sub="premiers lancements" />}
				{p.visitTime && <Tile label="Durée moyenne d'une visite" value={<span style={{ whiteSpace: 'nowrap' }}>{duration(p.visitTime.seconds)}</span>} sub={`sur ${plural(p.visitTime.visits, 'visite')} avec écrans`} />}
			</div>
			{p.visits && (
				<div className="gd-row">
					<h3>Visites par jour</h3>
					<DayStack days={v.days} series={[{ key: 'visits', label: 'Visites', color, byDay: v.visits }]} unit={(n) => plural(n, 'visite')} partial />
				</div>
			)}
			{p.newPlayers && (
				<div className="gd-row">
					<h3>Nouveaux joueurs par jour</h3>
					<DayStack days={v.days} series={[{ key: 'players', label: 'Nouveaux joueurs', color, byDay: v.players }]} unit={(n) => (Math.round(n) > 1 ? `${int.format(Math.round(n))} nouveaux joueurs` : `${Math.round(n)} nouveau joueur`)} partial />
				</div>
			)}
			<Help>
				Visites : les visites d'Umami, jour par jour (heure de Paris) ; une visite finit après 30 minutes sans rien envoyer.
				Nouveaux joueurs : les lancements marqués « premier lancement » (app_open, first = yes), absents pour une appli qui
				ne l'envoie pas. Une réinstallation compte comme un nouveau joueur. Durée moyenne : Umami ne mesure que les visites
				qui ont montré au moins un écran, du premier au dernier envoi ; elle manque pour une appli qui n'envoie pas ses écrans.
			</Help>
		</section>
	);
}

export function ScreensCard({ p, color }: { p: ProjectStats; color: string }) {
	if (!p.screens) return null;
	return (
		<section className="pa-card ak-card">
			<header><h2>Écrans les plus vus <small>{p.days} j, en visiteurs</small></h2></header>
			<Bars rows={p.screens.map((s) => ({ key: s.key, label: s.key, value: s.count, color }))} format={(n) => int.format(n)} />
			<Help>Les {p.screens.length} écrans vus par le plus de visiteurs sur {p.days} jours : un visiteur qui revient dix fois sur un écran compte une fois.</Help>
		</section>
	);
}

export function RewardedCard({ p, color }: { p: ProjectStats; color: string }) {
	if (!p.rewarded) return null;
	const steps = rewardedSteps(p.rewarded);
	return (
		<section className="pa-card ak-card">
			<header><h2>Vidéos récompensées <small>{p.days} j</small></h2></header>
			<Bars rows={steps.map((s) => ({ key: s.key, label: s.label, value: s.value, color, note: s.rate == null || s.key === 'offered' ? undefined : `${pct(s.rate)} des ${s.key === 'started' && !p.rewarded!.offered ? 'lancées' : 'propositions'}` }))}
				format={(n) => int.format(n)} empty="aucune vidéo" />
			<Help>
				Proposées : un bouton de vidéo à l'écran (ad_offer). Lancées : une vidéo récompensée qui démarre, d'une régie ou
				la nôtre (ad_start, format rewarded). Récompensées : une vidéo vue jusqu'au bout (ad_rewarded, watched). Sur {int.format(p.rewarded.taps)} taps
				sur le bouton, les autres ont été passées ou n'avaient pas de vidéo à montrer.
			</Help>
		</section>
	);
}
