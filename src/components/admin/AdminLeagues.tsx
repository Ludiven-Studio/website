// The « Ligues » card of Pétanque Game's project page: between how many and how many players got to each level, per
// format and period (stats-admin's `leagues`, bounds found in leagues.mjs).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { StatsError, leagues, statsMessage, type LeagueFigures, type LeagueFormat } from '../../lib/statsAdmin';
import { FORMATS, leagueRows, rangeText, shareText, stepText, type LeagueRow } from '../../lib/leagues';
import { Help, Loading, Toggle } from './AdminParts';

const int = new Intl.NumberFormat('fr-FR');
const PERIODS = [[0, 'Tout'], [28, '28 j'], [7, '7 j']] as const;
const plural = (n: number, one: string): string => `${int.format(n)} ${one}${n > 1 ? 's' : ''}`;

/** The level's players: what is sure in full colour, up to what is possible lighter. */
function Players({ r, top }: { r: LeagueRow; top: number }) {
	const width = (n: number): CSSProperties => ({ width: `${top ? (n / top) * 100 : 0}%` });
	return (
		<>
			<strong>{rangeText(r.least, r.most)}</strong>
			<span className="lg-track" aria-hidden="true"><i style={width(r.most)} /><b style={width(r.least)} /></span>
		</>
	);
}

export default function Leagues({ site, color, stamp }: { site: string; color: string; stamp?: string }) {
	const [players, setPlayers] = useState<LeagueFormat>(1);
	const [days, setDays] = useState<number>(0);
	const [read, setRead] = useState<Record<number, LeagueFigures>>({});
	const [problem, setProblem] = useState<string | null>(null);
	const [old, setOld] = useState(false);
	// The page's reading each period was asked with: another one (« Actualiser ») reads it afresh.
	const asked = useRef<Record<number, string | undefined>>({});
	useEffect(() => {
		let live = true;
		const again = days in asked.current;
		if (again && asked.current[days] === stamp) return;
		setProblem(null);
		leagues(site, days, again).then((d) => {
			asked.current[days] = stamp;
			if (!live) return;
			setOld(false);
			setRead((m) => ({ ...m, [days]: d }));
		}).catch((e: unknown) => {
			if (!live) return;
			setOld(e instanceof StatsError && e.status === 400);
			setProblem(statsMessage(e));
		});
		return () => {
			live = false;
		};
	}, [site, days, stamp]);

	const d = read[days];
	const ladder = d?.formats.find((f) => f.players === players);
	const rows = d && ladder ? leagueRows(d, ladder) : null;
	const top = rows ? Math.max(...rows.map((r) => r.most)) : 0;
	const pro = rows?.[rows.length - 2];
	const format = FORMATS.find(([f]) => f === players)?.[1].toLowerCase();
	return (
		<section className="pa-card ak-card lg-card" style={{ '--app': color } as CSSProperties}>
			<div className="rt-head">
				<h2>Ligues <small>joueurs arrivés à chaque niveau</small></h2>
				<div className="rt-filters">
					<Toggle label="Format" options={FORMATS} value={players} onPick={setPlayers} />
					<Toggle label="Période" options={PERIODS} value={days} onPick={setDays} />
				</div>
			</div>
			{old ? <p className="as-muted">Attend le redéploiement de stats-admin (action « leagues »).</p>
				: problem ? <p className="as-muted">{d ? 'Pas relu' : 'Pas lu'} : {problem}</p>
				: !d && <Loading>Lecture…</Loading>}
			{d && d.errors.length > 0 && <p className="ak-note">Lu en partie : {d.errors[0]}</p>}
			{rows && pro && (
				<>
					<p className="lg-lead">
						Professionnel en {format} : <strong>{rangeText(pro.least, pro.most)}{pro.most > 0 && ' joueurs'}</strong>
						{pro.share && pro.most > 0 && <>, soit <strong>{shareText(pro.share)}</strong> des nouveaux téléphones</>}.
					</p>
					<table className="ak-table lg-table">
						<thead>
							<tr>
								<th scope="col">Niveau</th>
								<th scope="col">Joueurs</th>
								{d.all && <th scope="col">Part <small>des nouveaux téléphones</small></th>}
								<th scope="col">Passage <small>depuis le niveau d'avant</small></th>
							</tr>
						</thead>
						<tbody>
							<tr>
								<th scope="row">Débutant</th>
								<td className="as-muted">niveau de départ</td>
								{d.all && <td className="as-muted">{d.phones ? plural(d.phones, 'téléphone') : '–'}</td>}
								<td className="lg-none" />
							</tr>
							{rows.map((r) => (
								<tr key={r.key} className={r.last ? 'lg-last' : undefined}>
									<th scope="row">{r.label}{r.last && <small>Professionnel platine</small>}</th>
									<td><Players r={r} top={top} /></td>
									{d.all && <td data-label="Part">{r.share ? shareText(r.share) : '–'}</td>}
									<td data-label="Passage">{stepText(r.step)}</td>
								</tr>
							))}
						</tbody>
					</table>
					<p className="ak-foot">
						Umami ne reconnaît pas un joueur d'une partie à l'autre, le vrai nombre est donc entre les deux.
						{d.all
							? " Coupes comptées depuis la 1.0.8 (11 novembre), nouveaux téléphones depuis la 1.0.14 (fin novembre), donc les joueurs d'avant rendent les parts un peu trop hautes."
							: ' Sur une période, ce sont les joueurs qui y ont gagné une coupe de ce niveau ou plus haut, nouveaux ou anciens, donc sans part.'}
					</p>
				</>
			)}
			<Help>
				<p>
					Une coupe s'ouvre en gagnant celle d'avant : arriver à un niveau, c'est gagner la dernière coupe du niveau
					précédent ou, depuis la 1.0.41, dire oui au passage direct proposé après une coupe gagnée nettement. Chaque format a sa propre échelle ; un joueur peut être dans les trois, ils ne s'additionnent donc pas.
				</p>
				<p>
					Au moins : les téléphones différents (modèle et version d'Android ou d'iOS) parmi ces victoires et ces passages directs ; deux
					joueurs avec le même téléphone n'en font qu'un. Au plus : les victoires de la coupe la moins
					gagnée sur le chemin, avec les passages directs par-dessus elle ; un joueur qui
					rejoue ses coupes compte plusieurs fois.
				</p>
				<p>
					Passage : les victoires de la dernière coupe avant ce niveau et les passages directs vers lui, sur le même compte
					pour le niveau précédent.
					Il ne dépend pas des nouveaux arrivés ; « – » sous 20 victoires. Une coupe gagnée sans réseau n'est pas comptée. Builds
					des stores seulement, sans Dev ni bêta ; relu toutes les heures.
				</p>
			</Help>
		</section>
	);
}
