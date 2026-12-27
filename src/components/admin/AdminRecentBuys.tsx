// /admin/revenus/'s first blocks: the last in-app purchases, one line each, what the player paid then the net to the
// studio; then the months per game, paid then net. The figures are inAppChain's lines and inAppMonths' cells.
import { useState } from 'react';
import { sumChain, type ChainLine, type Cuts, type Lines, type Store } from '../../lib/inAppChain';
import type { Months } from '../../lib/inAppMonths';
import { appColor } from '../../lib/appColors';
import { STORES, type StoreCut } from '../../lib/statsAdmin';
import { AppName, DayStack, type DaySeries } from './AdminParts';

const eurFmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const eur = (n: number) => eurFmt.format(n);
const COUNTRY = new Intl.DisplayNames(['fr'], { type: 'region' });
const SHOWN = 8;
const DAY = 86_400_000;

const when = (l: ChainLine) => (l.at
	? new Date(l.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
	: new Date(`${l.date}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }));
const land = (c: string | null) => (c ? (COUNTRY.of(c.toUpperCase()) ?? c) : '–');
/** The buyer's country from the store's report; a purchase an app saw has none, so where it comes from instead. */
export const where = (l: Pick<ChainLine, 'pending' | 'from' | 'country'>) => (l.pending ? 'en attente du relevé' : l.from === 'apps' ? "vu par l'appli" : land(l.country));
const pct = (n: number) => `${Math.round(n * 100)} %`;
const DAYS = 30;

/** The net per day and game over the last 30 UTC days, oldest first. */
export function netByDay(lines: ChainLine[], now: number): { days: string[]; series: DaySeries[] } {
	const days = Array.from({ length: DAYS }, (_, i) => new Date(now - (DAYS - 1 - i) * DAY).toISOString().slice(0, 10));
	const byApp = new Map<string, DaySeries>();
	for (const l of lines) {
		if (l.date < days[0]) continue;
		let s = byApp.get(l.app.key);
		if (!s) byApp.set(l.app.key, (s = { key: l.app.key, label: l.app.name, color: appColor(l.app.name, l.app.key), byDay: new Map() }));
		s.byDay.set(l.date, (s.byDay.get(l.date) ?? 0) + l.net);
	}
	return { days, series: [...byApp.values()] };
}

/** App Store: Apple's own proceeds; Google Play and the apps' purchases: the price before tax less the rate. */
const exact = (l: ChainLine) => l.commissionFrom === 'report';

/** « 15 % (relevé de gains) » or « 15 % par défaut, … ». */
export function cutLine(store: Store, cut: number, read: StoreCut | null): string {
	const source = store === 'play' ? 'le relevé de gains de Google' : 'les parts reversées par Apple';
	if (read?.rate != null) return `${STORES[store]} ${pct(read.rate)}, d'après ${source} (${read.samples} achat${read.samples > 1 ? 's' : ''})`;
	if (read && read.samples) return `${STORES[store]} ${pct(cut)} par défaut : ${source} ne donnent ni 15 % ni 30 %`;
	return `${STORES[store]} ${pct(cut)} par défaut, pas encore lu dans ${source}`;
}

export function RecentBuys({ sold, months, cuts, read }: { sold: Lines; months: Months; cuts: Cuts; read: Record<Store, StoreCut | null> }) {
	const [all, setAll] = useState(false);
	// The list stays on the last 30 days; the kept older days only feed the months.
	const lines = sold.lines.filter((l) => Date.parse(`${l.date}T12:00:00Z`) > Date.now() - DAYS * DAY);
	const shown = all ? lines : lines.slice(0, SHOWN);
	const newest = lines.length ? Date.parse(lines[0].date) : 0;
	const week = sumChain(lines.filter((l) => Date.parse(l.date) > newest - 7 * DAY));
	const perDay = netByDay(lines, Date.now());
	const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric', timeZone: 'UTC' });
	const current = months.keys[months.keys.length - 1];
	// Newest first: on a phone the current month shows without scrolling.
	const shownMonths = [...months.keys].reverse();
	return (
		<section className="rb-root">
			<header className="ak-section"><h2>Derniers achats <small>dans les jeux, du plus récent, en euros</small></h2></header>
			<div className="pa-card ak-card">
				{lines.length ? (
					<>
						<p className="rb-sum">7 derniers jours : <strong>{week.units} achat{week.units > 1 ? 's' : ''}</strong>, {eur(week.ttc)} payés, <strong>{eur(week.net)} nets</strong> au studio</p>
							<h3 className="rb-days-title">Net au studio par jour <small className="as-muted">30 jours, par jeu ; aujourd'hui en clair, pas fini</small></h3>
							<DayStack days={perDay.days} series={perDay.series} unit={eur} partial />
						<ul className="rb-list">
							<li className="rb-head" aria-hidden="true"><span>Date</span><span>Jeu</span><span>Article</span><span>Store · pays</span><span>Payé</span><span>Net studio</span></li>
							{shown.map((l, i) => (
								<li key={`${l.at ?? l.date}-${l.app.key}-${l.product}-${i}`} className="rb-line">
									<span className="rb-when">{when(l)}</span>
									<span className="rb-app"><AppName name={l.app.name} of={l.app.key} /></span>
									<span className="rb-what">{l.refund ? `${l.product} (remboursé)` : l.units > 1 ? `${l.product} × ${l.units}` : l.product}</span>
									<span className={`rb-where as-muted${l.pending ? ' rb-wait' : ''}`}>{STORES[l.store]} · {where(l)}</span>
									<span className="rb-paid">{eur(l.ttc)}</span>
									<span className="rb-net"><strong>{eur(l.net)}</strong> <small className={exact(l) ? 'rb-exact' : 'rb-est'}>{exact(l) ? 'Apple' : 'estimé'}</small></span>
								</li>
							))}
						</ul>
						{lines.length > SHOWN && <button type="button" className="pa-btn rb-more" onClick={() => setAll(!all)}>{all ? 'Moins' : `Voir les ${lines.length} lignes des 30 jours`}</button>}
					</>
				) : <p className="as-muted">Aucun achat sur les 30 derniers jours.</p>}
				<p className="as-muted rb-note">
					Net studio = payé − TVA du pays − commission du store. <strong>Apple</strong> : la part qu'Apple reverse, lue dans son
					relevé (« Developer Proceeds »), exacte au taux de change près ; Apple ne donne qu'une ligne par jour, article et pays,
					sans l'heure. <strong>estimé</strong> : Google Play, le prix HT de son relevé moins sa commission ; le chiffre exact
					arrive avec son relevé de gains, début du mois suivant. <strong>en attente du relevé</strong> : un achat que l'appli a vu
					et que le relevé du store n'a pas encore (Google et Apple le donnent avec un jour de retard environ) ; il est compté
					tout de suite, au prix du catalogue, et la ligne du relevé prend sa place quand elle arrive. <strong>vu par
					l'appli</strong> : le relevé du store n'a pas été lu, la ligne vient de l'appli, sans le pays. Commission : {cutLine('play', cuts.play, read.play)} ;{' '}
					{cutLine('appstore', cuts.appstore, read.appstore)}.
				</p>
			</div>
			{months.rows.length > 0 && (
				<>
					<header className="ak-section"><h2>Par mois <small>payé puis net, par jeu</small></h2></header>
					<div className="pa-card ak-card">
						<div className="as-scroll">
							<table className="ak-table ak-num rb-months">
								<thead><tr><th scope="col">Jeu</th>{shownMonths.map((m) => <th scope="col" key={m}>{monthName(m)}{m === current ? ' *' : ''}</th>)}</tr></thead>
								<tbody>
									{months.rows.map((r) => (
										<tr key={r.key}>
											<th scope="row"><AppName name={r.name} of={r.key} /></th>
											{shownMonths.map((m) => <Cell key={m} c={r.months[m]} />)}
										</tr>
									))}
									<tr className="ak-total">
										<th scope="row">Total</th>
										{shownMonths.map((m) => <Cell key={m} c={months.totals[m]} />)}
									</tr>
								</tbody>
							</table>
						</div>
						<p className="as-muted rb-note">
							En gris ce que les joueurs ont payé, en gras le net au studio ; ≈ : net estimé (Google Play avant son relevé de
							gains). * : mois en cours, partiel.
							{months.unconverted.length > 0 && ` Sans taux de change, laissés de côté : ${months.unconverted.join(', ')}.`}
						</p>
					</div>
				</>
			)}
		</section>
	);
}

function Cell({ c }: { c: Months['totals'][string] | undefined }) {
	if (!c) return <td>–</td>;
	return <td><span className="as-muted">{eur(c.ttc)}</span><br /><strong>{c.exact ? '' : '≈ '}{eur(c.net)}</strong></td>;
}
