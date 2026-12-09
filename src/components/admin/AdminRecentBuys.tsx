// MOCKUP for /admin/revenus/: the last in-app purchases first, one line each, paid then net to the studio, and the
// months per game, gross then net. Built on inAppChain's lines; the months past the 30 days are mock data until the
// stores' monthly reports are read.
import { useState } from 'react';
import { sumChain, type ChainLine, type Lines } from '../../lib/inAppChain';
import { STORES } from '../../lib/statsAdmin';
import { AppName, Pill } from './AdminParts';

const eurFmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const eur = (n: number) => eurFmt.format(n);
const COUNTRY = new Intl.DisplayNames(['fr'], { type: 'region' });
const SHOWN = 8;

const when = (l: ChainLine) => (l.at
	? new Date(l.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
	: new Date(`${l.date}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }));
const land = (c: string | null) => (c ? (COUNTRY.of(c.toUpperCase()) ?? c) : '–');

/** App Store: Apple's own proceeds (exact but for the exchange rate); Google Play: price before tax less the rate. */
const exact = (l: ChainLine) => l.commissionFrom === 'report';

export interface MonthRow { key: string; name: string; months: Record<string, { ttc: number; net: number }> }

export function RecentBuys({ sold, months, monthKeys }: { sold: Lines; months: MonthRow[]; monthKeys: string[] }) {
	const [all, setAll] = useState(false);
	const lines = sold.lines;
	const shown = all ? lines : lines.slice(0, SHOWN);
	const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric', timeZone: 'UTC' });
	const total = (m: string) => months.reduce((n, r) => ({ ttc: n.ttc + (r.months[m]?.ttc ?? 0), net: n.net + (r.months[m]?.net ?? 0) }), { ttc: 0, net: 0 });
	const week = sumChain(lines.filter((l) => Date.parse(l.date) >= Date.parse(lines[0]?.date ?? '') - 6 * 86_400_000));
	return (
		<section className="rb-root">
			<header className="ak-section"><h2>Derniers achats <small>dans les jeux, du plus récent, en euros</small></h2></header>
			<div className="pa-card ak-card">
				<p className="rb-sum">7 derniers jours : <strong>{week.units} achat{week.units > 1 ? 's' : ''}</strong>, {eur(week.ttc)} payés, <strong>{eur(week.net)} nets</strong> au studio</p>
				<ul className="rb-list">
					<li className="rb-head" aria-hidden="true"><span>Date</span><span>Jeu</span><span>Article</span><span>Store · pays</span><span>Payé</span><span>Net studio</span></li>
					{shown.map((l, i) => (
						<li key={`${l.at ?? l.date}-${l.app.key}-${i}`} className="rb-line">
							<span className="rb-when">{when(l)}</span>
							<span className="rb-app"><AppName name={l.app.name} of={l.app.key} /></span>
							<span className="rb-what">{l.units > 1 ? `${l.product} × ${l.units}` : l.product}</span>
							<span className="rb-where as-muted">{STORES[l.store]} · {land(l.country)}</span>
							<span className="rb-paid">{eur(l.ttc)}</span>
							<span className="rb-net"><strong>{eur(l.net)}</strong> <small className={exact(l) ? 'rb-exact' : 'rb-est'}>{exact(l) ? 'Apple' : 'estimé'}</small></span>
						</li>
					))}
				</ul>
				{lines.length > SHOWN && <button type="button" className="pa-btn rb-more" onClick={() => setAll(!all)}>{all ? 'Moins' : `Voir les ${lines.length} achats des 30 jours`}</button>}
				<p className="as-muted rb-note">
					Net studio = payé − TVA du pays − commission du store. <strong>Apple</strong> : la part reversée lue dans son relevé
					(« Developer Proceeds »), exacte au taux de change près. <strong>estimé</strong> : Google Play, prix HT de son relevé moins
					15 % ; le chiffre exact arrive avec le relevé de gains du mois, début du mois suivant.
				</p>
			</div>
			<header className="ak-section"><h2>Par mois <small>payé puis net, par jeu</small></h2><Pill tone="warn" title="Maquette">maquette</Pill></header>
			<div className="pa-card ak-card">
				<div className="as-scroll">
					<table className="ak-table ak-num rb-months">
						<thead><tr><th scope="col">Jeu</th>{monthKeys.map((m) => <th scope="col" key={m}>{monthName(m)}</th>)}</tr></thead>
						<tbody>
							{months.map((r) => (
								<tr key={r.key}>
									<th scope="row"><AppName name={r.name} of={r.key} /></th>
									{monthKeys.map((m) => <td key={m}>{r.months[m] ? <><span className="as-muted">{eur(r.months[m].ttc)}</span><br /><strong>{eur(r.months[m].net)}</strong></> : '–'}</td>)}
								</tr>
							))}
							<tr className="ak-total">
								<th scope="row">Total</th>
								{monthKeys.map((m) => <td key={m}><span className="as-muted">{eur(total(m).ttc)}</span><br /><strong>{eur(total(m).net)}</strong></td>)}
							</tr>
						</tbody>
					</table>
				</div>
				<p className="as-muted rb-note">En gris ce que les joueurs ont payé, en gras le net au studio. Le mois en cours est partiel ; les mois clos passent au chiffre exact des relevés de gains (Google) et financiers (Apple).</p>
			</div>
		</section>
	);
}
