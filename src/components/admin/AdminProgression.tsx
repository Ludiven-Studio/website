// The Progression card of a project page: starts, wins and losses per level over 28 days, per world, with the levels
// where the drop to the next level or the losses stand out.
import type { CSSProperties } from 'react';
import { Help, Pill } from './AdminParts';
import { MIN_SAMPLE, levelRows, worldName, type LevelRow } from '../../lib/levelFunnel';
import type { FunnelWorld, LevelFunnel } from '../../lib/statsAdmin';

const int = new Intl.NumberFormat('fr-FR');
const pct = (r: number | null): string => (r === null ? '–' : `${Math.round(r * 100)} %`);

/** Winners per level: how many players get through each one. */
function WinnersCurve({ rows }: { rows: LevelRow[] }) {
	const top = Math.max(1, ...rows.map((r) => r.won));
	const W = 6, GAP = 2, H = 48;
	// At least 28 slots: a world of a few levels keeps thin bars.
	const width = Math.max(28, rows.length) * (W + GAP);
	return (
		<figure className="ak-days">
			<svg viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="none" role="img" aria-label="Gagnants par niveau">
				<line x1="0" x2={width} y1={H - 0.5} y2={H - 0.5} className="ak-base" />
				{rows.map((r, i) => {
					const h = (r.won / top) * (H - 4);
					return (
						<g key={r.level}>
							<title>{`Niveau ${r.level} : ${int.format(r.won)} gagnés, ${int.format(r.starts)} débuts${r.drop === null ? '' : `, perte vers le suivant ${pct(r.drop)}`}`}</title>
							<rect x={i * (W + GAP)} y="0" width={W + GAP} height={H} fill="transparent" />
							{r.won > 0 && <rect x={i * (W + GAP)} y={H - h} width={W} height={Math.max(0, h - 1)} rx="1.5" fill={r.flags.length ? 'var(--st-warn)' : 'var(--app)'} />}
						</g>
					);
				})}
			</svg>
			<figcaption>
				<span>gagnants par niveau, du {rows[0].level} au {rows[rows.length - 1].level}</span>
				<span>au plus {int.format(top)}</span>
			</figcaption>
		</figure>
	);
}

function World({ world }: { world: FunnelWorld }) {
	const rows = levelRows(world);
	const flagged = rows.filter((r) => r.flags.length);
	return (
		<div className="lf-world">
			<h3>
				{worldName(world.mode)}
				<small>{int.format(rows.length)} niveaux joués · {int.format(world.starts)} débuts{world.partial ? ' · coupé à 100 niveaux par Umami' : ''}</small>
			</h3>
			{!world.ends && <p className="ak-note">Gagnés et perdus non lus : seuls les débuts sont là.</p>}
			{rows.length > 1 && <WinnersCurve rows={rows} />}
			{flagged.length > 0 && (
				<p className="lf-flags">
					<Pill tone="warn">à regarder</Pill>
					{flagged.map((r) => `niveau ${r.level} (${[r.flags.includes('drop') && `perte ${pct(r.drop)}`, r.flags.includes('loss') && `échecs ${pct(r.lossRate)}`].filter(Boolean).join(', ')})`).join(' · ')}
				</p>
			)}
			<div className="as-scroll lf-table">
				<table className="ak-table ak-num">
					<thead>
						<tr><th scope="col">Niveau</th><th scope="col">Débuts</th><th scope="col">Gagnés</th><th scope="col">Perdus</th><th scope="col">Abandons</th><th scope="col">Réussite</th><th scope="col">Perte vers N+1</th></tr>
					</thead>
					<tbody>
						{rows.map((r) => (
							<tr key={r.level}>
								<th scope="row">{r.level}</th>
								<td>{int.format(r.starts)}</td>
								<td>{int.format(r.won)}</td>
								<td>{int.format(r.lost)}</td>
								<td>{int.format(r.quits)}</td>
								<td className={r.flags.includes('loss') ? 'ak-warn-text' : undefined}>{pct(r.winRate)}</td>
								<td className={r.flags.includes('drop') ? 'ak-warn-text' : undefined}>{pct(r.drop)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}

export default function Progression({ levels, color }: { levels: LevelFunnel; color: string }) {
	return (
		<section className="pa-card ak-card lf-card" style={{ '--app': color } as CSSProperties}>
			<header><h2>Progression <small>par niveau, {levels.days} jours</small></h2></header>
			{levels.worlds.length ? levels.worlds.map((w) => <World key={w.mode} world={w} />) : <p className="as-muted">Aucun monde avec assez de parties sur {levels.days} jours.</p>}
			<Help>
				<p>
					D'après les débuts et fins de niveau que l'appli envoie à Umami, monde par monde, sans identifiant de joueur : un
					joueur qui rejoue un niveau compte à chaque essai. Abandons : les débuts sans fin, le joueur a quitté le niveau ou
					fermé l'appli. Réussite : gagnés sur parties finies.
				</p>
				<p>
					Perte vers N+1 : la part des gagnants du niveau N qui n'ont pas gagné le N+1 sur la même période. Elle mêle ceux qui
					sont partis et ceux qui bloquent au N+1 ; les gagnants qui rejouent un niveau pour ses étoiles la font baisser. Le
					dernier niveau joué n'en a pas. En orange : une perte ou une part d'échecs nettement au-dessus des autres niveaux du
					monde (deux fois l'écart médian au-dessus de la médiane, au moins 10 et 15 points), jugée dès {MIN_SAMPLE} parties.
				</p>
				<p>Niveau le plus haut atteint et niveaux d'affilée par visite : dès la version de l'appli qui les envoie.</p>
			</Help>
		</section>
	);
}
