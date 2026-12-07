// /admin/revenus/'s in-app block: per app, product and week, from what the buyer paid to what the studio gets (paid
// incl. VAT, less VAT, = before tax, less the store's commission, = net), the ads beside them already net, and the
// commission per store as a setting kept in this browser.
import { useEffect, useState } from 'react';
import { CUT_CHOICES, DEFAULT_CUTS, byApp, sumChain, weekOf, weeks, type Chain, type ChainLine, type Cuts, type Lines, type Store } from '../../lib/inAppChain';
import type { IncomeApp } from '../../lib/income';
import { STORES } from '../../lib/statsAdmin';
import { AppName, Help, Pill, ShortTable } from './AdminParts';

const CUTS_KEY = 'ludiven-admin-store-cuts';
const int = new Intl.NumberFormat('fr-FR');
const eurFmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const eur = (n: number) => eurFmt.format(n);
const minus = (n: number) => (n ? `−${eur(n)}` : eur(0));
const pct = (n: number) => `${Math.round(n * 100)} %`;
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const short = (l: ChainLine) => (l.at
	? new Date(l.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
	: dayLabel(l.date));

/** The commission per store this browser was told, else 15 % each. */
export function useCuts(): [Cuts, (store: Store, cut: number) => void] {
	const [cuts, setCuts] = useState<Cuts>(DEFAULT_CUTS);
	useEffect(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(CUTS_KEY) ?? 'null') as Partial<Cuts> | null;
			const ok = (v: unknown): v is number => CUT_CHOICES.includes(v as (typeof CUT_CHOICES)[number]);
			if (saved) setCuts({ play: ok(saved.play) ? saved.play : DEFAULT_CUTS.play, appstore: ok(saved.appstore) ? saved.appstore : DEFAULT_CUTS.appstore });
		} catch { /* a broken value: the defaults */ }
	}, []);
	const set = (store: Store, cut: number) => setCuts((c) => {
		const next = { ...c, [store]: cut };
		try { localStorage.setItem(CUTS_KEY, JSON.stringify(next)); } catch { /* private mode: for this visit only */ }
		return next;
	});
	return [cuts, set];
}

const CHAIN_HEAD = ['Payé TTC', 'TVA', 'HT', 'Commission', 'Net'];
const chainCells = (c: Chain) => (c.units
	? [eur(c.ttc), minus(c.vat), eur(c.ht), minus(c.commission), <strong key="n">{eur(c.net)}</strong>]
	: ['–', '–', '–', '–', '–']);

/** `adsTotal`: the ads' net over the 30 days from LevelPlay's own total, as « Tout compris » shows it (the apps' days,
 *  rounded to the cent, drift a few cents from it). */
export function InAppSales({ sold, days, apps, adsTotal, cuts, setCut }: {
	sold: Lines; days: string[]; apps: IncomeApp[]; adsTotal: number; cuts: Cuts; setCut: (store: Store, cut: number) => void;
}) {
	const in30 = new Set(days);
	const rows = byApp(sold.lines, in30);
	const recent = sold.lines.filter((l) => in30.has(l.date));
	const total = sumChain(rows);
	// Every app with ads or sales, the ads already net: what each brings in all.
	const keys = [...new Set([...rows.map((r) => r.key), ...apps.filter((a) => a.ads).map((a) => a.key)])];
	const perApp = keys.map((k) => {
		const r = rows.find((x) => x.key === k);
		const ads = apps.find((a) => a.key === k)?.ads ?? 0;
		return { key: k, name: r?.name ?? apps.find((a) => a.key === k)?.name ?? k, chain: r ?? sumChain([]), ads, total: Math.round(((r?.net ?? 0) + ads) * 100) / 100 };
	}).sort((x, y) => y.total - x.total || x.name.localeCompare(y.name));
	const ads = adsTotal;
	const weekList = weeks(days);
	const sellers = rows.map((r) => ({ key: r.key, name: r.name }));
	const week = (w: string, key?: string) => sumChain(recent.filter((l) => weekOf(l.date) === w && (!key || l.app.key === key)));
	const estimated = recent.some((l) => l.vatFrom === 'estimate' || l.from === 'apps') || !recent.length;
	const where = (s: Store) => (sold.from[s] === 'report' ? 'son relevé' : sold.from[s] === 'apps' ? 'les achats vus par les applis' : 'non lu');

	return (
		<section className="ak-inapp">
			<header className="ak-section">
				<h2>Achats intégrés <small>du payé au net, 30 derniers jours, en euros</small></h2>
				{estimated && <Pill tone="warn" title="Tant que les relevés des stores ne sont pas branchés, la TVA et la commission sont estimées.">estimation</Pill>}
			</header>
			<div className="pa-card ak-card">
				<div className="ak-cuts">
					{(['play', 'appstore'] as const).map((s) => (
						<label key={s}>
							Commission {STORES[s]}{' '}
							<select value={cuts[s]} onChange={(e) => setCut(s, Number(e.target.value))}>
								{CUT_CHOICES.map((c) => <option key={c} value={c}>{pct(c)}</option>)}
							</select>
							<small className="as-muted"> · {where(s)}</small>
						</label>
					))}
				</div>
				<p className="ak-note">
					15 % sous les programmes des petits développeurs, 30 % sinon : Raphaël doit confirmer qu'il est inscrit au Small
					Business Program d'Apple et que le taux de 15 % de Google s'applique au compte. Le choix est gardé dans ce navigateur.
				</p>
				<div className="as-scroll">
					<table className="ak-table ak-num ak-chain">
						<thead>
							<tr>
								<th scope="col">Par appli</th><th scope="col">Achats</th>
								{CHAIN_HEAD.map((h) => <th scope="col" key={h} className={h === 'Net' ? undefined : 'ak-wide'}>{h === 'Net' ? 'Net achats' : h}</th>)}
								<th scope="col">Pubs, net</th><th scope="col">Total net</th>
							</tr>
						</thead>
						<tbody>
							{perApp.map((a) => (
								<tr key={a.key}>
									<th scope="row"><AppName name={a.name} /></th>
									<td>{a.chain.units ? int.format(a.chain.units) : '–'}</td>
									{chainCells(a.chain).map((c, i) => <td key={i} className={i === 4 ? undefined : 'ak-wide'}>{c}</td>)}
									<td>{a.ads ? eur(a.ads) : '–'}</td>
									<td><strong>{eur(a.total)}</strong></td>
								</tr>
							))}
							<tr className="ak-total">
								<th scope="row">Total</th><td>{int.format(total.units)}</td>
								{chainCells(total).map((c, i) => <td key={i} className={i === 4 ? undefined : 'ak-wide'}>{c}</td>)}
								<td>{eur(ads)}</td><td><strong>{eur(Math.round((total.net + ads) * 100) / 100)}</strong></td>
							</tr>
						</tbody>
					</table>
				</div>
				{rows.length > 0 && (
					<div className="as-scroll">
						<table className="ak-table ak-num ak-chain">
							<thead>
								<tr><th scope="col">Par article</th><th scope="col">Article</th><th scope="col">Store</th><th scope="col">Nombre</th>{CHAIN_HEAD.map((h) => <th scope="col" key={h}>{h}</th>)}</tr>
							</thead>
							<tbody>
								{rows.flatMap((a) => a.products.map((p, i) => (
									<tr key={`${a.key}|${p.key}`}>
										<th scope="row">{i === 0 ? <AppName name={a.name} /> : ''}</th>
										<td className="ak-name">{p.product}</td>
										<td className="ak-name">{STORES[p.store]}</td>
										<td>{int.format(p.units)}</td>
										{chainCells(p).map((c, i) => <td key={i}>{c}</td>)}
									</tr>
								)))}
							</tbody>
						</table>
					</div>
				)}
				{rows.length > 0 && (
					<div className="as-scroll">
						<table className="ak-table ak-num">
							<thead>
								<tr><th scope="col">Par semaine</th>{sellers.map((s) => <th scope="col" key={s.key}><AppName name={s.name} /></th>)}<th scope="col">Total net</th></tr>
							</thead>
							<tbody>
								{[...weekList].reverse().map((w) => {
									const all = week(w);
									return (
										<tr key={w}>
											<th scope="row">{w < days[0] ? `depuis le ${dayLabel(days[0])}` : `sem. du ${dayLabel(w)}`}</th>
											{sellers.map((s) => {
												const c = week(w, s.key);
												return <td key={s.key}>{c.units ? `${int.format(c.units)} · ${eur(c.net)}` : '–'}</td>;
											})}
											<td>{eur(all.net)}</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
				{recent.length > 0 ? (
					<ShortTable
						head={['Date', 'Appli', 'Article', 'Store', 'TVA de', ...CHAIN_HEAD]}
						more={(n) => `Voir les ${int.format(n)} lignes`}
						rows={recent.map((l, i) => ({
							key: `${l.at ?? l.date}-${l.app.key}-${i}`,
							cells: [
								short(l), <AppName key="a" name={l.app.name} />, l.units > 1 ? `${l.product} × ${l.units}` : l.product, STORES[l.store],
								l.vatFrom === 'country' ? (l.country ?? '?') : 'estimée 20 %', ...chainCells(l),
							],
						}))}
					/>
				) : <p className="as-muted">Aucun achat réel sur ces 30 jours.</p>}
				{(sold.unpriced > 0 || sold.unconverted.length > 0) && (
					<p className="as-muted">
						{sold.unpriced > 0 && `${int.format(sold.unpriced)} achat${sold.unpriced > 1 ? 's' : ''} d'un article sans prix au catalogue, laissé${sold.unpriced > 1 ? 's' : ''} de côté. `}
						{sold.unconverted.length > 0 && `Sans taux de change, laissés de côté : ${sold.unconverted.join(', ')}.`}
					</p>
				)}
				<Help>
					<p>
						Payé TTC : ce que l'acheteur a payé. TVA : celle du pays de l'acheteur dans le relevé de Google ; sinon estimée à
						20 % (la TVA française), car ni les applis ni le relevé d'Apple ne disent le pays. HT = payé − TVA. Commission : la
						part du store sur le prix HT, au taux choisi ci-dessus ; pour l'App Store avec son relevé, ce qu'il reste entre le
						HT estimé et ce qu'Apple reverse. Net = HT − commission : ce qui revient au studio.
					</p>
					<p>
						Sans le relevé d'un store, ses achats sont ceux que les applis ont vus (iap_result, réels seulement, comme « Derniers
						achats » des statistiques), au prix du catalogue en France. Ces chiffres restent des estimations tant que les
						relevés des stores ne sont pas branchés. Les pubs sont déjà nettes : ce que LevelPlay verse, entre entreprises,
						sans TVA ni commission. Le total « Tout compris » plus haut compte ces mêmes lignes.
					</p>
				</Help>
			</div>
		</section>
	);
}
