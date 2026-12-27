// /admin/stats/: each app's figures from Umami through stats-admin, with each house ad's weights from the
// catalogue online next to its shows and taps, Google Play's orders (sales reports) and the purchases the apps saw.
import { useEffect, useState, type CSSProperties } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { COUNTED_KINDS, KINDS, PRODUCTS, STATS_LOCAL, STORES, StatsError, dbFigures, follow, overview, playOrders, purchases, signInDown, statsMessage, type AppStats, type Coins, type Count, type DbFigures, type OnlineMatches, type Outcomes, type Overview, type PlayOrders, type Purchases } from '../../lib/statsAdmin';
import { bandRows, offered } from '../../lib/coins';
import { appColor, shownAppName } from '../../lib/appColors';
import { gameRows, type GameRow } from '../../lib/gameDays';
import { consentTable, type ConsentRow, type LaunchRow } from '../../lib/adConsent';
import { baseAppId, shares } from '../../lib/promoShares';
import type { Catalog } from '../../../supabase/functions/_shared/promoRules.mjs';
import { useAdminSession } from './useAdminSession';
import { useTurn } from './useTurn';
import { RetentionTable } from './AdminRetention';
import { Again, AppName, Bars, DayStack, Fresh, Help, Loading, Pill, Refresh, Spin, Tile, UmamiLink, type Bar, type DaySeries, type Tone, ShortTable } from './AdminParts';

const int = new Intl.NumberFormat('fr-FR');
const pct = (x: number | null | undefined): string => (x == null ? '–' : `${(x * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`);
const short = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const RESULT_NAMES: Record<string, string> = { ok: 'réussis', success: 'réussis', fail: 'échoués', failed: 'échoués', error: 'échoués', cancel: 'annulés', cancelled: 'annulés', canceled: 'annulés', later: 'remis à plus tard' };
const RESULT_TONE: Record<string, Tone> = { réussis: 'ok', annulés: 'warn', échoués: 'bad' };
const PROVIDERS: Record<string, string> = { google: 'Google', apple: 'Apple' };
const ORDER_STATUS: Record<string, [string, Tone]> = {
	charged: ['payée', 'ok'], refund: ['remboursée', 'warn'], refunded: ['remboursée', 'warn'], 'partial refund': ['remboursée en partie', 'warn'], cancelled: ['annulée', 'bad'], canceled: ['annulée', 'bad'],
};
const productName = (item: string) => (Object.hasOwn(PRODUCTS, item) ? PRODUCTS[item].name : item);

function priceIn(currency: string, n: number): string {
	try {
		return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(n);
	} catch {
		return `${n.toLocaleString('fr-FR')} ${currency}`;
	}
}
const euros = (n: number) => priceIn('EUR', n);

function merge(rows: Count[] | null, names?: Record<string, string>): [string, number][] {
	// Apps word the same outcome differently ("fail", "failed"): one line per shown name.
	const merged = new Map<string, number>();
	for (const r of rows ?? []) {
		const name = names?.[r.key] ?? r.key;
		merged.set(name, (merged.get(name) ?? 0) + r.count);
	}
	return [...merged].sort((a, b) => b[1] - a[1]);
}

function Outcomes({ rows }: { rows: Count[] | null }) {
	const merged = merge(rows, RESULT_NAMES);
	if (!merged.length) return null;
	return <p className="ak-pills">{merged.map(([name, n]) => <Pill key={name} tone={RESULT_TONE[name] ?? 'plain'}>{`${int.format(n)} ${name}`}</Pill>)}</p>;
}

const plural = (n: number, word: string): string => `${int.format(n)} ${word}${n > 1 ? 's' : ''}`;

/** One bar per item or provider, split by outcome; null when the outcomes are missing or cut by the page limit. */
/** The outcomes read event by event, when they cover every event: else the page keeps Umami's totals. */
const usable = (o: Outcomes | null | undefined): o is Outcomes => !!o && !o.partial && o.split.length > 0;

function outcomeBars(o: Outcomes | null | undefined, color: string, label: (key: string) => string): Bar[] | null {
	if (!usable(o)) return null;
	return o.split.map((s) => {
		const mixed = s.mixed ?? 0;
		const failed = [s.fail && plural(s.fail, 'échoué'), mixed && `${int.format(mixed)} échoué${mixed > 1 ? 's' : ''} ou annulé${mixed > 1 ? 's' : ''}`]
			.filter(Boolean).join(' · ');
		const note = [
			failed && (s.again ? `${failed} (dont ${int.format(s.again)} après « Réessayer »)` : failed),
			s.cancel && plural(s.cancel, 'annulé'),
			s.later && `${int.format(s.later)} à plus tard`,
			s.other && plural(s.other, 'autre'),
		].filter(Boolean).join(' · ');
		return {
			key: s.key, label: label(s.key), value: s.ok + s.fail + mixed + s.cancel + s.later + s.other, color, note: note || undefined,
			parts: [
				{ value: s.ok, tone: 'ok' }, { value: s.fail, tone: 'fail' }, { value: mixed, tone: 'mixed' },
				{ value: s.cancel, tone: 'cancel' }, { value: s.later + s.other, tone: 'muted' },
			],
		};
	});
}

/** The chips under the gauges from the outcomes read event by event, else from Umami's totals. */
function OutcomeChips({ o, rows }: { o: Outcomes | null | undefined; rows: Count[] | null }) {
	if (!usable(o)) return <Outcomes rows={rows} />;
	const total = (k: 'ok' | 'fail' | 'mixed' | 'cancel' | 'later' | 'other') => o.split.reduce((s, x) => s + (x[k] ?? 0), 0);
	const chips: [string, string, number, Tone][] = [
		['réussi', 'réussis', total('ok'), 'ok'], ['échoué', 'échoués', total('fail'), 'bad'],
		['échoué ou annulé', 'échoués ou annulés', total('mixed'), 'mixed'], ['annulé', 'annulés', total('cancel'), 'warn'],
		['remis à plus tard', 'remis à plus tard', total('later'), 'plain'], ['autre', 'autres', total('other'), 'plain'],
	];
	return (
		<p className="ak-pills">
			{chips.filter(([, , n]) => n > 0).sort((a, b) => b[2] - a[2]).map(([one, many, n, tone]) => (
				<Pill key={many} tone={tone} title={tone === 'mixed' ? 'Versions qui envoyaient une fenêtre fermée comme un échec' : undefined}>{`${int.format(n)} ${n > 1 ? many : one}`}</Pill>
			))}
		</p>
	);
}

const PLATFORM_NAMES: Record<string, string> = { android: 'Android', ios: 'iOS', other: 'autre', '?': '?' };
const BUILD_NAMES: Record<string, string> = { store: 'store', dev: 'dev', beta: 'bêta', '?': '?' };

/** The failures by outcome, reason, platform and version, folded under the gauges. */
function Failures({ what, o, label }: { what: string; o: Outcomes | null | undefined; label: (key: string) => string }) {
	if (!o?.failures.length) return null;
	const fails = o.split.reduce((s, x) => s + x.fail + (x.mixed ?? 0), 0);
	return (
		<details className="ak-fails">
			<summary>{`Échecs ${what} : ${int.format(fails)}, par raison et version`}</summary>
			<div className="as-scroll">
				<table className="ak-table ak-list">
					<thead><tr><th scope="col">Quoi</th><th scope="col">Issue</th><th scope="col">Raison</th><th scope="col">Système</th><th scope="col">Version</th><th scope="col">Nombre</th></tr></thead>
					<tbody>
						{o.failures.map((f) => (
							<tr key={`${f.key}|${f.outcome}|${f.reason}|${f.platform}|${f.build}|${f.version}`}>
								<th scope="row">{label(f.key)}</th>
								<td>{f.outcome === 'mixed' ? <Pill tone="mixed">échoué ou annulé</Pill> : <Pill tone="bad">échoué</Pill>}</td>
								<td><code>{f.reason || 'non dite'}</code></td>
								<td>{PLATFORM_NAMES[f.platform] ?? f.platform}</td>
								<td>{`${f.version ?? '?'} · ${BUILD_NAMES[f.build] ?? f.build}`}</td>
								<td>{int.format(f.count)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{o.partial && <p className="as-muted">{`Compté sur les ${int.format(o.read)} plus récents sur ${int.format(o.total)}.`}</p>}
			<Help>
				« Échoué ou annulé » : une version qui envoyait aussi une fenêtre Google ou Apple fermée, ou un achat annulé, comme un
				échec (Pétanque Game : connexions jusqu'à la 1.0.14, achats jusqu'à la 1.0.17). Version : le numéro de l'appli, puis
				store (installée depuis Google Play ou l'App Store), dev ou bêta (nos versions de test). Système et store viennent de la
				liste des événements d'Umami ; « ? » quand elle ne les donne pas.
			</Help>
		</details>
	);
}

// The cancel reasons the apps send (LudivenTools' template), and the store's own.
const CANCEL_NAMES: Record<string, string> = {
	store_sheet: 'fenêtre du store fermée', our_wait: 'attente abandonnée', usercancelled: 'fenêtre du store fermée', user_cancelled: 'fenêtre du store fermée',
};

/** The cancels by reason, platform and version, folded under the failures; only once some carry a reason. */
function Cancels({ what, o, label }: { what: string; o: Outcomes | null | undefined; label: (key: string) => string }) {
	const rows = o?.cancels ?? [];
	if (!rows.some((c) => c.reason)) return null;
	const n = o!.split.reduce((s, x) => s + x.cancel, 0);
	return (
		<details className="ak-fails ak-cancels">
			<summary>{`Annulations ${what} : ${int.format(n)}, par raison`}</summary>
			<div className="as-scroll">
				<table className="ak-table ak-list">
					<thead><tr><th scope="col">Quoi</th><th scope="col">Raison</th><th scope="col">Système</th><th scope="col">Version</th><th scope="col">Nombre</th></tr></thead>
					<tbody>
						{rows.map((c) => (
							<tr key={`${c.key}|${c.reason}|${c.platform}|${c.build}|${c.version}`}>
								<th scope="row">{label(c.key)}</th>
								<td>{CANCEL_NAMES[c.reason] ? <>{CANCEL_NAMES[c.reason]} <code>{c.reason}</code></> : <code>{c.reason || 'non dite'}</code>}</td>
								<td>{PLATFORM_NAMES[c.platform] ?? c.platform}</td>
								<td>{`${c.version ?? '?'} · ${BUILD_NAMES[c.build] ?? c.build}`}</td>
								<td>{int.format(c.count)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<Help>
				store_sheet : le joueur a fermé la fenêtre de Google Play ou de l'App Store ; our_wait : il a quitté notre écran d'attente.
				UserCancelled (anciennes versions de Pétanque Game, envoyé comme un échec) : compté ici comme une annulation. « Non dite » :
				une version qui n'envoyait pas encore la raison.
			</Help>
		</details>
	);
}

function Unread({ errors }: { errors: string[] }) {
	if (!errors.length) return null;
	return (
		<details className="ak-unread">
			<summary><Pill tone="warn">{errors.length > 1 ? `${errors.length} chiffres non lus` : '1 chiffre non lu'}</Pill></summary>
			<p className="as-muted as-errors">{errors.join(' ; ')}</p>
		</details>
	);
}

function ordersMessage(e: unknown): string {
	if (signInDown(e)) return statsMessage(e);
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « orders » : elle attend son redéploiement.";
	if (e instanceof StatsError && e.status === 503 && e.message === 'orders not configured')
		return "Le rapport de ventes Google Play n'est pas encore branché (secrets PLAY_REPORTS_KEY et PLAY_REPORTS_BUCKET de stats-admin).";
	if (e instanceof StatsError && e.status === 502)
		return "Google n'a pas donné le rapport de ventes (clé du compte de service, droit « Voir les données financières » dans la Play Console, ou nom du bucket).";
	return statsMessage(e);
}

function purchasesMessage(e: unknown): string {
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « purchases » : elle attend son redéploiement.";
	return statsMessage(e);
}

const paid = (status: string) => /^charged/.test(status);

/** The last 30 days, oldest first, as YYYY-MM-DD. */
function lastDays(endIso: string, n = 30): string[] {
	const end = new Date(endIso);
	return Array.from({ length: n }, (_, i) => new Date(end.getTime() - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

/** The figures that matter first, over every app. */
/** `wait`: the sources still being read, whose tiles turn instead of showing « – ». */
function KeyFigures({ data, orders, bought, wait }: { data: Overview | null; orders: PlayOrders | null; bought: Purchases | null; wait: { data: boolean; orders: boolean; bought: boolean } }) {
	const none = (waiting: boolean) => (waiting ? <Spin label="en lecture" /> : '–');
	const eur = orders?.totals.find((t) => t.currency === 'EUR');
	const others = orders?.totals.filter((t) => t.currency !== 'EUR') ?? [];
	let d1 = 0, d28 = 0, shows = 0, taps = 0;
	for (const a of data?.apps ?? []) {
		d1 += a.periods.d1?.visitors ?? 0;
		d28 += a.periods.d28?.visitors ?? 0;
		for (const r of a.ads ?? []) {
			shows += r.show;
			taps += r.tap;
		}
	}
	return (
		<div className="ak-tiles">
			<Tile label="Ventes Google Play · 30 j" value={orders ? euros(eur?.charged ?? 0) : none(wait.orders)}
				sub={orders && `${int.format(orders.totals.reduce((s, t) => s + t.orders, 0))} commandes${others.length ? ` · + ${others.map((t) => priceIn(t.currency, t.charged)).join(', ')}` : ''}`} />
			<Tile label="Achats réels · 30 j" value={bought ? int.format(bought.counted ?? 0) : none(wait.bought)} sub={bought && `${int.format(bought.buyers ?? 0)} acheteurs`} />
			<Tile label="Visiteurs · 28 j" value={data ? int.format(d28) : none(wait.data)} sub={data && `${int.format(d1)} sur le dernier jour`} />
			<Tile label="Pubs maison · 28 j" value={data ? pct(shows ? taps / shows : null) : none(wait.data)} sub={data && `de taps sur ${int.format(shows)} affichages`} />
		</div>
	);
}

/** Every app side by side: its visitors, and what it sold on Google Play. */
function ByApp({ data, orders }: { data: Overview; orders: PlayOrders | null }) {
	const sold = new Map<string, number>();
	for (const o of orders?.orders ?? []) if (paid(o.status) && o.currency === 'EUR') sold.set(o.app, (sold.get(o.app) ?? 0) + o.charged);
	return (
		<section className="pa-card ak-pair">
			<div>
				<h2>Visiteurs par appli <small>28 j</small></h2>
				<Bars format={(n) => int.format(n)} rows={data.apps.map((a) => ({ key: a.id, label: a.name, value: a.periods.d28?.visitors ?? 0, color: appColor(a.name, a.domain) }))} />
			</div>
			<div>
				<h2>Ventes Play par appli <small>30 j, en euros</small></h2>
				<Bars format={euros} empty={orders ? 'aucune vente' : 'rapport pas encore lu'} rows={[...sold].map(([app, v]) => ({ key: app, label: app, value: Math.round(v * 100) / 100, color: appColor(app) }))} />
			</div>
		</section>
	);
}

/** Games between players per day, one chart per app, each on its own scale. */
export function GameDaysCard({ rows }: { rows: GameRow[] }) {
	const n = (x: number) => `${int.format(Math.round(x))} partie${Math.round(x) > 1 ? 's' : ''}`;
	return (
		<section className="pa-card ak-card gd-card">
			<header><h2>Parties par jour <small>28 j, aujourd'hui jusqu'à maintenant</small></h2></header>
			{rows.map((r) => (
				<div key={r.key} className="gd-row">
					<h3>{r.label ?? <AppName name={r.name} />} <small>{n(r.total)} en 28 j{r.unread ? ` · ${r.unread} j non lus` : ''}</small></h3>
					<DayStack days={r.days} series={[{ key: r.key, label: r.name, color: r.color, byDay: r.byDay }]} unit={n} partial />
				</div>
			))}
			{rows.map((r) => <p key={r.key} className="gd-note">{r.note}</p>)}
		</section>
	);
}

/** Each app's answers to its ad consent window, per platform: the share that accepted or refused, and how many
 *  have not answered yet. */
function ConsentCard({ data }: { data: Overview }) {
	const t = consentTable(data.apps);
	const PLATFORM: Record<string, string> = { android: 'Android', ios: 'iPhone' };
	const platform = (r: ConsentRow | LaunchRow) => (r.platform ? PLATFORM[r.platform] : 'Android + iPhone');
	const none = (r: ConsentRow) => {
		if (!r.none) return '–';
		if (r.none.kind === 'fixing') return <span className="as-muted" title="L'appli l'envoie avant la réponse du joueur : à corriger dans l'appli">en correction</span>;
		return r.none.kind !== 'estimate'
			? <span title={`${int.format(r.none.launches)} lancements sur 28 j`}>{pct(r.none.rate)}<small className="as-muted ak-wide"> des lancements</small></span>
			: <span title={`Sur ${int.format(r.none.visitors)} visiteurs en 28 j`}>≈ {pct(r.none.rate)}<small className="as-muted ak-wide"> estimé</small></span>;
	};
	return (
		<section className="pa-card ak-card">
			<header><h2>Consentement pubs <small>28 j</small></h2></header>
			{t.rows.length === 0 && <p className="as-muted">Aucune réponse à la fenêtre de consentement sur 28 jours.</p>}
			{t.rows.length > 0 && (
				<div className="as-scroll">
					<table className="ak-table ak-num ak-consent">
						<thead><tr><th scope="col">Appli</th><th scope="col" className="ak-wide">Plateforme</th><th scope="col" className="ak-wide">Réponses</th><th scope="col">Accepter</th><th scope="col">Refuser</th><th scope="col">Sans réponse</th></tr></thead>
						<tbody>
							{t.rows.map((r) => (
								<tr key={r.key} style={{ '--app': appColor(r.app, r.domain) } as CSSProperties}>
									<th scope="row"><AppName name={r.app} /><small className="ak-consent-plat">{platform(r)}</small></th>
									<td className="ak-wide">{platform(r)}</td>
									<td className="ak-wide">{int.format(r.yes + r.no)}</td>
									<td>
										<span className="ak-consent-cell" title={`${int.format(r.yes)} ont accepté`}>
											<span className="ak-bar-track ak-wide"><span className="ak-bar" style={{ width: `${(r.accept ?? 0) * 100}%` }} /></span>
											<strong>{pct(r.accept)}</strong>
										</span>
									</td>
									<td title={`${int.format(r.no)} ont refusé`}>{pct(r.refuse)}</td>
									<td>{none(r)}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
			{t.launches.length > 0 && (
				<>
					<h3>Pubs, à chaque lancement</h3>
					<div className="as-scroll">
						<table className="ak-table ak-num ak-consent">
							<thead><tr><th scope="col">Appli</th><th scope="col" className="ak-wide">Plateforme</th><th scope="col" className="ak-wide">Lancements</th><th scope="col">Permises</th><th scope="col">Refusées</th><th scope="col">En attente</th><th scope="col" className="ak-wide">Pas su</th></tr></thead>
							<tbody>
								{t.launches.map((r) => (
									<tr key={r.key} style={{ '--app': appColor(r.app, r.domain) } as CSSProperties}>
										<th scope="row"><AppName name={r.app} /><small className="ak-consent-since">{r.old ? `avant la ${r.since} : ancienne mesure` : `dès la ${r.since}`}</small><small className="ak-consent-plat">{platform(r)}</small></th>
										<td className="ak-wide">{platform(r)}</td>
										<td className="ak-wide">{int.format(r.launches)}</td>
										<td><strong>{pct(r.allowed)}</strong></td><td>{pct(r.refused)}</td><td>{pct(r.waiting)}</td><td className="ak-wide">{r.old ? '–' : pct(r.unknown)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</>
			)}
			{t.silent.length > 0 && <p className="as-muted">Sans événement de consentement sur 28 j : {t.silent.join(', ')}.</p>}
			{t.unread.length > 0 && <p className="as-muted">Non lu : {t.unread.join(', ')} (Actualiser, ou stats-admin pas encore redéployée).</p>}
			<Help>
				Accepter et Refuser : les réponses à la fenêtre de consentement des pubs sur 28 jours (événement ad_consent), en part des réponses.
				Un joueur à qui l'appli redemande (après 6 mois, ou depuis les options) compte une fois de plus.
				Sans réponse « des lancements » : la part des lancements où le joueur n'avait pas encore répondu. « En correction » : l'appli l'envoie
				avant la réponse, et ne voit pas un oui donné dans le formulaire de Google ; le chiffre reviendra avec sa prochaine version.
				À chaque lancement : ce que l'appli savait en s'ouvrant, notre fenêtre et le formulaire de Google ensemble. En attente : la question est posée, le joueur n'a pas répondu.
				Pas su : pas de réseau, une erreur, ou le pays pas encore connu. L'ancienne mesure reste sur sa ligne : elle ne se compare pas à la nouvelle.
				Sans réponse « estimé » (≈) : les visiteurs de la période sans réponse dans la période, approximatif (un joueur qui a répondu avant les 28 jours y compte).
				Android et iPhone d'après le système qu'Umami lit dans chaque appel ; une ligne « Android + iPhone » quand il n'a pas pu les séparer.
			</Help>
		</section>
	);
}

/** Google Play's own orders: the real price, its currency and the buyer's country; nothing else about the buyer. */
export function PlayOrdersCard({ data, message }: { data: PlayOrders | null; message: string | null }) {
	const charged = data?.orders.filter((o) => paid(o.status)) ?? [];
	const apps = [...new Set(charged.map((o) => o.app))];
	const series: DaySeries[] = apps.map((app) => {
		const byDay = new Map<string, number>();
		for (const o of charged) if (o.app === app) byDay.set(o.at.slice(0, 10), (byDay.get(o.at.slice(0, 10)) ?? 0) + 1);
		return { key: app, label: app, color: appColor(app), byDay };
	});
	return (
		<section className="pa-card ak-card">
			<header>
				<h2>Commandes Google Play <small>30 j</small></h2>
				{data && <Unread errors={data.errors} />}
			</header>
			{message && <p className="as-error">{message}</p>}
			{data && charged.length > 0 && <DayStack days={lastDays(data.generatedAt)} series={series} unit={(n) => `${int.format(n)} commande${n > 1 ? 's' : ''}`} />}
			{data && data.orders.length === 0 && <p className="as-muted">Aucune commande sur 30 jours.</p>}
			{data && data.orders.length > 0 && (
				<ShortTable
					head={['Date', 'Appli', 'Produit', 'Statut', 'Pays', 'Payé']}
					more={(n) => `Voir les ${int.format(n)} commandes`}
					rows={data.orders.map((o, i) => {
						const [label, tone] = ORDER_STATUS[o.status] ?? [o.status || '–', 'plain' as Tone];
						return {
							key: `${o.at}-${i}`,
							muted: !paid(o.status),
							cells: [short(o.at), <AppName name={o.app} />, productName(o.product) || '–', <Pill tone={tone}>{label}</Pill>, o.country || '–', o.currency ? priceIn(o.currency, o.charged) : '–'],
						};
					})}
				/>
			)}
			<Help>
				Le rapport de ventes de la Play Console, mis à jour une fois par jour : les vraies commandes, sans celles des testeurs, au prix payé taxes comprises dans la monnaie de l'acheteur.
				Rien sur l'acheteur que son pays. L'App Store n'y est pas. Le graphique compte les commandes payées par jour.
			</Help>
		</section>
	);
}

/** Purchases only: the time, the app, the product, the store. Never a session, an account or an event id.
 *  Real ones by default; testers', promo codes and simulated (dev and beta builds) on request. */
export function RecentPurchases({ data, message }: { data: Purchases | null; message: string | null }) {
	const [all, setAll] = useState(false);
	const listed = data?.purchases.filter((p) => all || COUNTED_KINDS.includes(p.kind)) ?? [];
	const others = (data?.purchases.length ?? 0) - (data?.counted ?? 0);
	return (
		<section className="pa-card ak-card">
			<header>
				<h2>Derniers achats <small>30 j, vus par les applis</small></h2>
				{data && <Unread errors={data.errors} />}
			</header>
			{message && <p className="as-error">{message}</p>}
			{data && others > 0 && (
				<label className="as-check">
					<input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
					{` Voir aussi testeurs, promos et simulés (${int.format(others)})`}
				</label>
			)}
			{data && listed.length === 0 && <p className="as-muted">Aucun achat réel sur ces 30 jours.</p>}
			{listed.length > 0 && (
				<ShortTable
					key={String(all)}
					head={['Date', 'Appli', 'Article', 'Store', 'Type', 'Acheteur', 'Prix']}
					more={(n) => `Voir les ${int.format(n)} achats`}
					rows={listed.map((p, i) => ({
						key: `${p.at}-${i}`,
						muted: !COUNTED_KINDS.includes(p.kind),
						cells: [
							<>{short(p.at)}{p.later && <small className="as-muted" title="Le store l'a rendu plus tard (après une relance, ou un paiement validé ensuite)."> · plus tard</small>}</>,
							<AppName name={p.app} />, productName(p.item), STORES[p.store] ?? (p.store || '–'), KINDS[p.kind] ?? p.kind,
							p.buyer ? `n° ${p.buyer}` : '–', Object.hasOwn(PRODUCTS, p.item) ? PRODUCTS[p.item].price : '–',
						],
					}))}
				/>
			)}
			<Help>
				D'après l'événement iap_result des applis, achats réussis seulement. Réel : payé sur Google Play (reçu lu) ; réel (non vérifié) : l'App Store, dont le reçu ne dit pas s'il s'agit d'un test.
				Testeur : carte de test Play ; simulé : build de dev, ou de bêta (« beta » dans la version) ; ni les uns ni les autres ne sont comptés.
				Le prix est celui du catalogue en France ; un achat remboursé ensuite reste dans la liste.
				Acheteur : même appareil ce mois-ci, approximatif (Umami reconnaît un appareil à son adresse IP et à son modèle, et repart de zéro chaque mois).
			</Help>
		</section>
	);
}

/** The coins: who holds how many at launch and after a match, when they lack some, what challenges and prizes gave. */
/** Each phone sends its own match_start, so a game between two phones is two starts. */
const games = (starts: number): string => `≈ ${int.format(Math.round(starts / 2))}`;

function OnlineSection({ online, color }: { online: OnlineMatches; color: string }) {
	const dated = online.versions.reduce((s, c) => s + c.count, 0);
	const older = online.total === null ? 0 : online.total - dated;
	const max = Math.max(1, ...online.versions.map((c) => c.count));
	return (
		<section>
			<h3>Parties en ligne par version <small>28 j, une partie pour deux téléphones</small></h3>
			{/* Newest version first, not the largest: Bars would sort by count. */}
			<ul className="ak-bars">
				{online.versions.map((c) => (
					<li key={c.key} title={`${c.key} : ${int.format(c.count)} débuts de partie`}>
						<span className="ak-bar-label">{c.key}</span>
						<span className="ak-bar-track"><span className="ak-bar" style={{ width: `${Math.max(2, (c.count / max) * 100)}%`, background: color }} /></span>
						<strong>{games(c.count)}</strong>
					</li>
				))}
			</ul>
			{online.total !== null && (
				<p className="as-muted">
					En tout : {games(online.total)} parties en ligne
					{older > 0 ? `, dont ${games(older)} sur une version d'avant la 1.0.15, qui n'envoyait pas l'écran du match` : ''}.
				</p>
			)}
		</section>
	);
}

function CoinsSection({ coins, color }: { coins: Coins; color: string }) {
	const share = (n: number) => `${Math.round(n * 100)}\u00a0%`;
	const band = (bands: Count[] | null, label: string) => {
		const rows = bandRows(bands);
		return rows.length > 0 && (
			<div>
				<h4>{label}</h4>
				<ul className="ak-bars">
					{rows.map((r) => (
						<li key={r.band} title={`${r.band} pièces : ${int.format(r.count)} (${share(r.share)})`}>
							<span className="ak-bar-label">{r.band}</span>
							<span className="ak-bar-track"><span className="ak-bar" style={{ width: `${Math.max(2, r.share * 100)}%`, background: color }} /></span>
							<strong>{share(r.share)}</strong>
						</li>
					))}
				</ul>
			</div>
		);
	};
	const o = offered(coins.short?.offer);
	const shortItems = merge(coins.short?.items ?? null);
	return (
		<section className="ak-coins">
			<h3>Pièces <small>28 j</small></h3>
			<div className="ak-split">
				{band(coins.balance, 'Solde au lancement')}
				{band(coins.matchEnd, 'Solde en fin de partie')}
			</div>
			{coins.short && (
				<div>
					<h4>Pas assez de pièces <small>{int.format(o.all)} fois{o.all ? `, dont ${int.format(o.yes)} avec une pub pour compléter` : ''}</small></h4>
					<Bars format={(n) => int.format(n)} empty="jamais" rows={shortItems.map(([key, n]) => ({ key, label: productName(key), value: n, color }))} />
				</div>
			)}
			{(coins.challenges || coins.prizes) && (
				<p className="as-muted">
					Gagnées : {[
						coins.challenges && `${int.format(coins.challenges.total)} par ${int.format(coins.challenges.n)} défis`,
						coins.prizes && `${int.format(coins.prizes.total)} par ${int.format(coins.prizes.n)} lots du concours de tir`,
					].filter(Boolean).join(' · ')}.
				</p>
			)}
		</section>
	);
}

export function AppCard({ app, catalog, title = shownAppName(app.name) }: { app: AppStats; catalog: Catalog | null; title?: string }) {
	// The store build's id: its hostname, else the website's domain.
	const id = baseAppId(app.hosts?.find((h) => !h.test)?.host ?? app.domain);
	const adTitle = (ad: string): string => catalog?.entries.find((e) => e.id === ad)?.title.fr ?? ad;
	const share = (ad: string, platform: 'android' | 'ios'): string => {
		if (!catalog || !id) return '–';
		const row = shares(catalog, id, { platform, spot: 'banner' }).rows.find((r) => r.id === ad);
		return row ? (row.state === 'shown' ? pct(row.share) : row.state === 'self' ? 'sa pub' : '0 %') : 'hors catalogue';
	};
	const p = app.periods;
	const color = appColor(app.name, app.domain);
	const items = merge(app.purchases.items);
	const providers = merge(app.signIn.providers, PROVIDERS);
	const provider = (key: string): string => PROVIDERS[key] ?? key;
	const buyBars = outcomeBars(app.purchases.outcomes, color, productName);
	const signBars = outcomeBars(app.signIn.outcomes, color, provider);
	const test = app.hosts?.filter((h) => h.test) ?? [];
	return (
		<article className="pa-card ak-appcard" style={{ '--app': color } as CSSProperties}>
			<header>
				<h2><i aria-hidden="true" />{title}</h2>
				<Unread errors={app.errors} />
				<UmamiLink id={app.id} name={shownAppName(app.name)} />
			</header>
			<section>
				<h3>Visiteurs {p.d28?.until && <small>7 et 28 jours : jusqu'à hier soir</small>}</h3>
				<div className="ak-nums">
					{([['1 jour', p.d1], ['7 jours', p.d7], ['28 jours', p.d28]] as const).map(([label, s]) => (
						<div key={label}>
							<strong>{s ? int.format(s.visitors) : '–'}</strong>
							<span>{label}</span>
							{s && <small>{int.format(s.visits)} sessions</small>}
						</div>
					))}
				</div>
			</section>
			<div className="ak-split">
				<section>
					<h3>Achats <small>28 j, toutes issues</small></h3>
					{app.purchases.items === null ? <p className="as-muted">indisponible</p> : (
						<Bars format={(n) => int.format(n)} empty="aucun" rows={buyBars ?? items.map(([key, n]) => ({ key, label: productName(key), value: n, color }))} />
					)}
					<OutcomeChips o={app.purchases.outcomes} rows={app.purchases.results} />
					{app.reading?.includes('purchases') && <p className="as-muted">Détail des issues encore en lecture&nbsp;: Actualiser dans une minute.</p>}
				</section>
				<section>
					<h3>Connexions <small>28 j</small></h3>
					{app.signIn.providers === null ? <p className="as-muted">indisponible</p> : (
						<Bars format={(n) => int.format(n)} empty="aucune" rows={signBars ?? providers.map(([key, n]) => ({ key, label: key, value: n, color }))} />
					)}
					<OutcomeChips o={app.signIn.outcomes} rows={app.signIn.results} />
					{app.reading?.includes('signIn') && <p className="as-muted">Détail des issues encore en lecture&nbsp;: Actualiser dans une minute.</p>}
				</section>
			</div>
			{app.coins && <CoinsSection coins={app.coins} color={color} />}
			{app.online && <OnlineSection online={app.online} color={color} />}
			<Failures what="des achats" o={app.purchases.outcomes} label={productName} />
			<Cancels what="des achats" o={app.purchases.outcomes} label={productName} />
			<Failures what="des connexions" o={app.signIn.outcomes} label={provider} />
			<Cancels what="des connexions" o={app.signIn.outcomes} label={provider} />
			{app.ads !== null && app.ads.length > 0 && (
				<section>
					<h3>Pubs maison montrées ici <small>28 j</small></h3>
					<div className="as-scroll">
						<table className="ak-table ak-num">
							<thead><tr><th scope="col">Pub</th><th scope="col">Affichages</th><th scope="col" className="ak-wide">Taps</th><th scope="col">Taux</th><th scope="col" className="ak-wide" title="Part des tirages en bannière aujourd'hui, d'après le catalogue en ligne">Part Android</th><th scope="col" className="ak-wide" title="Part des tirages en bannière aujourd'hui, d'après le catalogue en ligne">Part iOS</th></tr></thead>
							<tbody>
								{app.ads.map((r) => (
									<tr key={r.ad}>
										<th scope="row"><AppName name={adTitle(r.ad)} /></th>
										<td>{int.format(r.show)}</td>
										<td className="ak-wide">{int.format(r.tap)}</td>
										<td><strong>{pct(r.rate)}</strong></td>
										<td className="ak-wide">{share(r.ad, 'android')}</td>
										<td className="ak-wide">{share(r.ad, 'ios')}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</section>
			)}
			{app.ads === null && <p className="as-muted">Pubs maison : indisponible</p>}
			<small className="ak-foot">
				{app.domain}{test.length > 0 && ` · builds de test : ${test.map((h) => int.format(h.visitors)).join(', ')} visiteurs`}
			</small>
		</article>
	);
}

export default function AdminStats() {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Overview | null>(null);
	const [catalog, setCatalog] = useState<Catalog | null>(null);
	const [bought, setBought] = useState<Purchases | null>(null);
	const [boughtMessage, setBoughtMessage] = useState<string | null>(null);
	const [orders, setOrders] = useState<PlayOrders | null>(null);
	const [db, setDb] = useState<DbFigures | null>(null);
	const [ordersError, setOrdersError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	const turn = useTurn();

	async function load(refresh = false) {
		const alive = turn();
		setBusy(true);
		setMessage(null);
		setBoughtMessage(null);
		setOrdersError(null);
		const recent = follow(purchases, setBought, alive, refresh).catch((e) => setBoughtMessage(purchasesMessage(e)));
		const sold = playOrders(refresh).then(setOrders).catch((e) => setOrdersError(ordersMessage(e)));
		// For Pétanque Meet's games per day; the card goes without it when the db action fails.
		const tables = dbFigures(refresh).then(setDb).catch(() => setDb(null));
		try {
			await follow(overview, setData, alive, refresh);
		} catch (e) {
			setMessage(statsMessage(e));
		} finally {
			await Promise.all([recent, sold, tables]);
			setBusy(false);
		}
	}

	useEffect(() => {
		if (!signedIn) return;
		void load();
		fetch('/promo/v1/catalog.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then(setCatalog).catch(() => setCatalog(null));
		// Once signed in: load only starts a reading, a new render's copy changes nothing.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [signedIn]);

	if (!ready) return <Loading />;
	if (!signedIn)
		return (
			<div className="pa-card as-signin">
				<p>Le tableau de bord est réservé à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	const gameDayRows = gameRows(data?.apps, db);
	const again = !!(data?.reading || bought?.reading);
	const wait = { data: busy && !data && !message, orders: busy && !orders && !ordersError, bought: busy && !bought && !boughtMessage };
	return (
		<div className="as-root">
			<div className="pa-bar">
				<span className="as-muted">
					{data && <Fresh at={data.generatedAt} source="overview" label="Chiffres relevés" />}
				</span>
				<Again on={again} />
				<Refresh busy={busy || again} onClick={() => void load(true)} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			{data?.pending?.length ? (
				<p className="pa-card as-muted">
					Encore en lecture : {data.pending.map((p) => p.name).join(', ')}. Les totaux ci-dessous ne les comptent pas encore&nbsp;: Actualiser dans une minute.
				</p>
			) : null}
			<KeyFigures data={data} orders={orders} bought={bought} wait={wait} />
			{wait.data && <Loading card>Lecture d'Umami…</Loading>}
			{data && <ByApp data={data} orders={orders} />}
			{data && <RetentionTable apps={data.apps} />}
			{gameDayRows.length > 0 && <GameDaysCard rows={gameDayRows} />}
			{data && <ConsentCard data={data} />}
			{wait.orders && <Loading card>Lecture des ventes Google Play…</Loading>}
			{(orders || ordersError) && <PlayOrdersCard data={orders} message={ordersError} />}
			{wait.bought && <Loading card>Lecture des achats…</Loading>}
			{(bought || boughtMessage) && <RecentPurchases data={bought} message={boughtMessage} />}
			<div className="ak-apps">
				{data?.apps.map((a) => <AppCard key={a.id} app={a} catalog={catalog} />)}
			</div>
		</div>
	);
}
