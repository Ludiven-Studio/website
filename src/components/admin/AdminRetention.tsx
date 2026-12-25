// The retention cards of /admin/projet/ and the table of /admin/stats/: how many new players come back, by day, by week
// of arrival, before and after a version, on Android and on iPhone, and the phones per day. From stats-admin's
// « retention » action (the apps' `active` event); the sums are in src/lib/retention.ts.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { StatsError, retention, statsMessage, type AppStats, type RetentionDays, type RetentionPlatform } from '../../lib/statsAdmin';
import {
	MIN_PLAYERS, STEPS, actives, addDays, beforeAfter, byPlatform, cellOf, cohorts, coverage, curve, measuredFrom, received, sendsRetention, versionChanges, weeks,
	type Cell, type Duel, type Rate, type VersionChange,
} from '../../lib/retention';
import { appKey } from '../../lib/appColors';
import { AppName, DayStack, Help, Pill, Tile } from './AdminParts';

const int = new Intl.NumberFormat('fr-FR');
const one = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NBSP = String.fromCharCode(160);
const pct = (x: number): string => `${one.format(x * 100)}${NBSP}%`;
const points = (x: number): string => `${one.format(Math.abs(x))}${NBSP}pt`;
const signed = (x: number): string => `${x < 0 ? '−' : '+'}${points(x)}`;
const noon = (day: string): Date => new Date(`${day}T12:00:00Z`);
const date = (day: string): string => noon(day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDate = (day: string): string => noon(day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** « 4–10 janv. », « 28 déc. – 3 janv. ». */
const span = (a: string, b: string): string => (a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))}–${date(b)}` : `${date(a)} – ${date(b)}`);
const plural = (n: number, word: string): string => `${int.format(n)} ${word}${n > 1 ? 's' : ''}`;

const RETRY_MS = 4_000;
const RETRIES = 12;

interface Read { data: RetentionDays | null; problem: string | null; old: boolean }

/** One app's retention figures; read again while days are left to read, and when `stamp` (the page's reading) changes. */
function useRetention(site: string | null, stamp?: string): Read {
	const [read, setRead] = useState<Read>({ data: null, problem: null, old: false });
	const seen = useRef<string | undefined>(undefined);
	useEffect(() => {
		if (!site) return;
		let live = true, timer = 0;
		// The page read again (« Actualiser »): these figures too, not their 10-minute copy.
		const refresh = seen.current !== undefined && seen.current !== stamp;
		seen.current = stamp;
		const load = (left: number, fresh: boolean) => {
			retention(site, fresh).then((data) => {
				if (!live) return;
				setRead({ data, problem: null, old: false });
				if (data.pending > 0 && left > 0) timer = window.setTimeout(() => load(left - 1, false), RETRY_MS);
			}).catch((e: unknown) => {
				if (live) setRead((r) => ({ ...r, problem: statsMessage(e), old: e instanceof StatsError && e.status === 400 }));
			});
		};
		load(RETRIES, refresh);
		return () => {
			live = false;
			window.clearTimeout(timer);
		};
	}, [site, stamp]);
	return read;
}

function Toggle<T extends string | number | null>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void }) {
	return (
		<span className="ah-toggle" role="group" aria-label={label}>
			{options.map(([v, text]) => <button key={text} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}
		</span>
	);
}

type Point = Rate & { step: number };
const CURVE_H = 210, LEFT = 38, RIGHT = 12, TOP = 10, BOTTOM = 24;

/** Day 1 to 30 as a line with its margin; the day under the finger or the mouse is written below. */
function Curve({ rows }: { rows: Point[] }) {
	const box = useRef<HTMLDivElement>(null);
	const [w, setW] = useState(480);
	const [pick, setPick] = useState<number | null>(null);
	useEffect(() => {
		if (!box.current) return;
		const watch = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
		watch.observe(box.current);
		return () => watch.disconnect();
	}, []);
	const top = Math.max(0.1, Math.ceil(Math.max(...rows.map((r) => r.hi)) * 10) / 10);
	const x = (d: number) => LEFT + ((d - 1) / 29) * (w - LEFT - RIGHT);
	const y = (v: number) => TOP + (1 - v / top) * (CURVE_H - TOP - BOTTOM);
	const ticks = top > 0.5 ? [0, top / 2, top] : Array.from({ length: Math.round(top * 10) + 1 }, (_, i) => i / 10);
	// Neighbouring days only: a day not read leaves a gap in the line.
	const runs = rows.reduce<Point[][]>((out, r) => {
		const last = out[out.length - 1];
		if (last && last[last.length - 1].step === r.step - 1) last.push(r);
		else out.push([r]);
		return out;
	}, []);
	const at = rows.find((r) => r.step === pick) ?? [...rows].reverse().find((r) => r.step <= 7) ?? rows[0];
	const move = (clientX: number) => {
		const r = box.current?.getBoundingClientRect();
		if (!r) return;
		const day = 1 + ((clientX - r.left - LEFT) / (w - LEFT - RIGHT)) * 29;
		setPick(rows.reduce((a, b) => (Math.abs(b.step - day) < Math.abs(a.step - day) ? b : a)).step);
	};
	return (
		<div className="rt-chart" ref={box}>
			<svg viewBox={`0 0 ${w} ${CURVE_H}`} height={CURVE_H} role="img" aria-label={`Part des nouveaux joueurs revenus, du jour 1 au jour ${rows[rows.length - 1].step}`}
				onMouseMove={(e) => move(e.clientX)} onClick={(e) => move(e.clientX)} onMouseLeave={() => setPick(null)}>
				{ticks.map((v) => (
					<g key={v}>
						<line x1={LEFT} x2={w - RIGHT} y1={y(v)} y2={y(v)} className="rt-grid" />
						<text x={LEFT - 6} y={y(v) + 4} textAnchor="end">{Math.round(v * 100)} %</text>
					</g>
				))}
				<line x1={x(at.step)} x2={x(at.step)} y1={TOP} y2={CURVE_H - BOTTOM} className="rt-cursor" />
				{runs.map((run) => (
					<g key={run[0].step}>
						<path className="rt-band" d={`M${run.map((r) => `${x(r.step)} ${y(r.hi)}`).join('L')}L${[...run].reverse().map((r) => `${x(r.step)} ${y(r.lo)}`).join('L')}Z`} />
						<path className="rt-line" d={`M${run.map((r) => `${x(r.step)} ${y(r.p)}`).join('L')}`} />
					</g>
				))}
				{rows.filter((r) => r.step === at.step || (STEPS as readonly number[]).includes(r.step)).map((r) => <circle key={r.step} cx={x(r.step)} cy={y(r.p)} r="4.5" className="rt-dot" />)}
				{STEPS.map((d) => <text key={d} x={x(d)} y={CURVE_H - 7} textAnchor={d === 30 ? 'end' : 'middle'}>J{d}</text>)}
			</svg>
			<p className="ak-pick" aria-live="polite"><strong>J{at.step} : {pct(at.p)}</strong> · {int.format(at.back)} revenus sur {int.format(at.n)}, arrivés {at.from === at.to ? `le ${date(at.to)}` : `du ${date(at.from)} au ${date(at.to)}`}</p>
		</div>
	);
}

/** Why a figure is not shown, in two words. */
const missing = (c: Cell): string => (c.state === 'wait' ? `le ${date(c.ready)}` : c.state === 'few' ? 'trop peu' : '–');

/** How far the figures can be trusted, said without unfolding the help. */
const RELIABLE = "Fiable : chaque téléphone dit lui-même, une fois par jour, depuis combien de jours il a l'appli, et recommence si l'envoi échoue. Deux écarts restent : une journée entière sans réseau n'est pas comptée, et une réinstallation compte comme un nouveau joueur.";

function CurveCard({ d, os, last }: { d: RetentionDays; os: RetentionPlatform | null; last: number }) {
	const list = cohorts(d, os), rows = curve(d, os, last);
	return (
		<section className="pa-card ak-card rt-card">
			<header><h2>Combien reviennent <small>nouveaux joueurs</small></h2></header>
			{rows.length > 0 ? <Curve rows={rows} /> : <p className="as-muted">La courbe commence quand {MIN_PLAYERS} nouveaux joueurs ont passé leur jour 1.</p>}
			<div className="rt-cells">
				{STEPS.map((step) => {
					const c = cellOf(d, list, step, last);
					return (
						<div key={step}>
							<span>J{step}</span>
							{c.state === 'ok' ? <><strong>{pct(c.rate.p)}</strong><small>± {points((c.rate.hi - c.rate.lo) * 50)}</small></> : <em>{missing(c)}</em>}
							{(c.state === 'ok' || c.state === 'few') && <small>{plural(c.rate.n, 'joueur')}</small>}
						</div>
					);
				})}
			</div>
			<p className="ak-foot rt-foot">{RELIABLE}</p>
			<Help>
				<p>
					Sur 100 personnes qui ouvrent l'appli pour la première fois, combien la rouvrent le lendemain (J1), le septième jour
					(J7)… C'est ce jour-là exactement, pas « dans les 7 jours ». Chaque point prend les derniers jours d'arrivée assez
					anciens pour lui : J1 et J30 ne parlent donc pas tout à fait des mêmes joueurs.
				</p>
				<p>
					La bande claire et le « ± » disent la marge due au hasard. Sous {MIN_PLAYERS} nouveaux joueurs, rien ne s'affiche. Aucun
					identifiant : seulement des totaux par jour (heure de Paris).
				</p>
			</Help>
		</section>
	);
}

const WEEKS_SHOWN = 8;

function WeeksCard({ d, os }: { d: RetentionDays; os: RetentionPlatform | null }) {
	const [all, setAll] = useState(false);
	const rows = weeks(d, os);
	return (
		<section className="pa-card ak-card rt-card">
			<header><h2>Par semaine d'arrivée</h2></header>
			<div className="as-scroll">
				<table className="ak-table rt-table">
					<thead><tr><th scope="col">Arrivés</th><th scope="col">Nouv.</th>{STEPS.map((s) => <th key={s} scope="col">J{s}</th>)}</tr></thead>
					<tbody>
						{rows.slice(0, all ? rows.length : WEEKS_SHOWN).map((w) => (
							<tr key={w.from}>
								<th scope="row">
									{span(w.from, w.to)}
									{w.running ? <small>en cours</small> : w.days < 7 ? <small>{plural(w.days, 'jour')}</small> : null}
									{w.versions.map((v) => <span key={v} className="rt-chip">{v}</span>)}
								</th>
								<td>{int.format(w.n)}</td>
								{w.cells.map(({ step, cell }) => (cell.state === 'ok'
									? <td key={step} title={`${int.format(cell.rate.back)} revenus sur ${int.format(cell.rate.n)}`}><b style={{ '--rt-tint': `${Math.round(62 * Math.sqrt(Math.min(1, cell.rate.p / 0.3)))}%` } as CSSProperties}>{one.format(cell.rate.p * 100)}<span>{NBSP}%</span></b></td>
									: <td key={step} className="rt-wait">{cell.state === 'wait' ? date(cell.ready) : missing(cell)}</td>))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{rows.length > WEEKS_SHOWN && <button type="button" className="ak-more" onClick={() => setAll(!all)}>{all ? 'Moins' : `Les ${rows.length} semaines`}</button>}
			<p className="ak-foot rt-foot">Une date : le jour où la case sera lisible.</p>
		</section>
	);
}

interface Side { name: string; color: string }

/** The two figures of one step on one scale, each with its margin. */
function Track({ duel, sides, top }: { duel: Duel; sides: [Side, Side]; top: number }) {
	const at = (v: number) => `${Math.min(100, (v / top) * 100)}%`;
	return (
		<span className="rt-track" aria-hidden="true">
			{[duel.a, duel.b].map((c, i) => c.state === 'ok' && (
				<span key={sides[i].name} style={{ '--side': sides[i].color } as CSSProperties}>
					<i className="rt-range" style={{ left: at(c.rate.lo), width: `calc(${at(c.rate.hi)} - ${at(c.rate.lo)})` }} />
					<i className="rt-point" style={{ left: at(c.rate.p) }} />
				</span>
			))}
		</span>
	);
}

interface Verdict { text: string; tone: 'ok' | 'bad' | 'info' }

function Duels({ duels, sides, verdict, why }: { duels: Duel[]; sides: [Side, Side]; verdict: (diff: number) => Verdict; why: (d: Duel) => string }) {
	const highs = duels.flatMap((d) => (d.diff === null ? [] : [d.a, d.b])).map((c) => (c.state === 'ok' ? c.rate.hi : 0));
	const top = Math.max(0.1, Math.ceil(Math.max(0, ...highs) * 10) / 10);
	return (
		<>
			<span className="ak-legend rt-legend">{sides.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</span>
			<div className="rt-duels">
				{highs.length > 0 && <div className="rt-duel rt-axis" aria-hidden="true"><b /><span><i>0 %</i><i>{Math.round(top * 50)} %</i><i>{Math.round(top * 100)} %</i></span><span /></div>}
				{duels.map((d) => {
					if (d.diff === null) return <div key={d.step} className="rt-duel"><b>J{d.step}</b><span className="rt-why">{why(d)}</span></div>;
					const v = verdict(d.diff);
					return (
						<div key={d.step} className="rt-duel">
							<b>J{d.step}</b>
							<Track duel={d} sides={sides} top={top} />
							<span className="rt-vals">
								{[d.a, d.b].map((c, i) => c.state === 'ok' && (
									<span key={sides[i].name} title={`${sides[i].name} : ${plural(c.rate.n, 'joueur')}`}><i style={{ background: sides[i].color }} />{pct(c.rate.p)} <small>{int.format(c.rate.n)} j.</small></span>
								))}
							</span>
							<span className={d.sure ? `rt-verdict rt-${v.tone}` : 'rt-verdict'}>
								{d.sure ? <Pill tone={v.tone === 'bad' ? 'bad' : 'ok'}>Écart net : {v.text}</Pill> : <Pill tone="plain">Trop proche pour conclure ({signed(d.diff)})</Pill>}
							</span>
						</div>
					);
				})}
			</div>
		</>
	);
}

const fewText = (d: Duel, names: [string, string]): string | null => {
	const few = [d.a, d.b].flatMap((c, i) => (c.state === 'few' ? [`${names[i]} : ${plural(c.rate.n, 'joueur')}`] : []));
	return few.length ? `Trop peu de joueurs (${few.join(', ')})` : null;
};

const APP = 'var(--app)', TWO = 'var(--rt-two)';

function VersionCard({ d, os }: { d: RetentionDays; os: RetentionPlatform | null }) {
	const changes = versionChanges(d, os);
	const [picked, setPicked] = useState<string | null>(null);
	const change = changes.find((c) => c.version === picked) ?? changes[0];
	const start = measuredFrom(d, os);
	const why = (c: VersionChange) => (x: Duel): string => {
		if (x.a.state === 'none' || x.a.state === 'wait') return `Avant : personne n'a fini son jour ${x.step} avant la ${c.version}`;
		if (x.b.state === 'wait') return `Après : lisible le ${date(x.b.ready)}`;
		return fewText(x, ['avant', 'après']) ?? 'Jours pas encore lus';
	};
	return (
		<section className="pa-card ak-card rt-card">
			<header>
				<h2>Avant et après une version</h2>
				{change && (
					<select className="rt-select" aria-label="Version" value={change.version} onChange={(e) => setPicked(e.target.value)}>
						{changes.map((c) => <option key={c.version} value={c.version}>{c.version} · {date(c.from)}</option>)}
					</select>
				)}
			</header>
			{change ? (
				<>
					<Duels duels={beforeAfter(d, change, os)} why={why(change)} sides={[{ name: 'Arrivés avant', color: TWO }, { name: `Arrivés avec la ${change.version} ou après`, color: APP }]}
						verdict={(x) => ({ text: `${signed(x)} après`, tone: x > 0 ? 'ok' : 'bad' })} />
					<p className="ak-foot rt-foot">28 jours d'arrivées au plus de chaque côté. Un écart net n'est pas une cause : des vacances ou une pub changent aussi les joueurs.</p>
				</>
			) : <p className="as-muted">Pas encore de version à comparer : la mesure commence{start ? ` le ${date(start)}` : ''}, il faut une version sortie après.</p>}
			<Help>
				Les joueurs sont rangés selon leur jour d'arrivée. La version prend la suite le jour où 90 % des nouveaux arrivent avec
				elle ou une plus récente ; les jours de bascule sont laissés de côté. « Avant » ne garde que les joueurs dont le jour
				compté est passé avant la sortie, pour que la nouvelle version n'y soit pour rien.
			</Help>
		</section>
	);
}

function PlatformCard({ d, last }: { d: RetentionDays; last: number }) {
	const why = (x: Duel): string => {
		const wait = [x.a, x.b].flatMap((c) => (c.state === 'wait' ? [c.ready] : [])).sort().pop();
		return wait ? `Lisible le ${date(wait)}` : fewText(x, ['Android', 'iPhone']) ?? 'Pas de nouveaux joueurs des deux côtés';
	};
	return (
		<section className="pa-card ak-card rt-card">
			<header><h2>Android et iPhone</h2></header>
			<Duels duels={byPlatform(d, last)} why={why} sides={[{ name: 'Android', color: APP }, { name: 'iPhone', color: TWO }]}
				verdict={(x) => ({ text: `${x > 0 ? 'iPhone' : 'Android'} +${points(x)}`, tone: 'info' })} />
			<p className="ak-foot rt-foot">Le trait autour du point : la marge, selon le nombre de joueurs.</p>
		</section>
	);
}

function ActivesCard({ d, os }: { d: RetentionDays; os: RetentionPlatform | null }) {
	const a = actives(d, os), yesterday = addDays(d.today, -1);
	const fresh = a.fresh.get(yesterday), back = a.back.get(yesterday);
	const sum = fresh === undefined || back === undefined ? null : fresh + back;
	const seen = coverage(d, os);
	if (!a.days.length) return null;
	return (
		<section className="pa-card ak-card gd-card rt-card">
			<header><h2>Joueurs actifs par jour <small>{plural(a.days.length, 'jour')}, aujourd'hui jusqu'à maintenant</small></h2></header>
			{seen !== null && seen < 0.9 && (
				<p className="ak-note">Les joueurs de retour manquent encore en partie : {Math.round(seen * 100)} % des lancements viennent d'une version qui mesure. Le total monte à mesure que les téléphones se mettent à jour.</p>
			)}
			<div className="ak-tiles rt-tiles">
				<Tile label="Actifs hier" value={sum === null ? '–' : int.format(sum)} sub="téléphones" />
				<Tile label="Nouveaux" value={fresh === undefined ? '–' : int.format(fresh)} sub="premier jour" />
				<Tile label="De retour" value={sum ? `${Math.round(((back ?? 0) / sum) * 100)}${NBSP}%` : '–'} sub="des actifs" />
			</div>
			{/* The first days: bars of the usual width, not two slabs across the card. */}
			<div style={{ maxWidth: `max(20rem, ${a.days.length * 4}rem)` }}>
				<DayStack days={a.days} partial unit={(n) => plural(Math.round(n), 'joueur')}
					series={[{ key: 'fresh', label: 'Nouveaux (premier jour)', color: TWO, byDay: a.fresh }, { key: 'back', label: 'De retour', color: APP, byDay: a.back }]} />
			</div>
			<Help>
				Un téléphone compte une fois par jour où l'appli est ouverte, même dix fois : c'est plus juste que les visiteurs d'Umami,
				qui recomptent un joueur quand son adresse change. Une journée entière hors ligne n'est pas comptée.
			</Help>
		</section>
	);
}

/** The retention cards of one project. sends: the overview saw the event; without it, one line says so. */
export function RetentionSection({ site, sends, stamp }: { site: string; sends: boolean; stamp?: string }) {
	const { data: d, problem, old } = useRetention(sends ? site : null, stamp);
	const [os, setOs] = useState<RetentionPlatform | null>(null);
	const [last, setLast] = useState<number>(28);
	const start = d && measuredFrom(d, os), got = d && received(d, os);
	const head = (sub: ReactNode, filters = false) => (
		<div className="rt-head">
			<h2>Rétention {sub && <small>{sub}</small>}</h2>
			{filters && (
				<div className="rt-filters">
					<Toggle label="Plateforme" options={[[null, 'Tous'], ['android', 'Android'], ['ios', 'iPhone']]} value={os} onPick={setOs} />
					<Toggle label="Jours d'arrivée" options={[[28, '28 j'], [90, '90 j'], [Infinity, 'Tout']]} value={last} onPick={setLast} />
				</div>
			)}
		</div>
	);
	const line = (text: ReactNode) => <section className="pa-card ak-card rt-card">{head(null)}<p className="as-muted">{text}</p></section>;
	if (!sends) return line("L'appli n'envoie pas encore la mesure : elle commence avec sa prochaine version qui la porte.");
	if (!d) return line(old ? 'Attend le redéploiement de stats-admin (action « retention »).' : problem ? `Pas lu : ${problem}` : 'Lecture…');
	return (
		<div className="rt-section">
			{head(start ? `mesurée depuis le ${fullDate(start)}` : null, true)}
			{problem && <p className="ak-note">Pas relu : {problem}</p>}
			{d.pending > 0 && <p className="ak-note">Encore {plural(d.pending, 'jour')} à lire : les chiffres se complètent tout seuls.</p>}
			{d.errors.length > 0 && <p className="ak-note">{d.errors.length > 1 ? `${d.errors.length} jours n'ont pas été lus et ne comptent` : "1 jour n'a pas été lu et ne compte"} nulle part ({d.errors[0]}).</p>}
			{start && got !== null && got < 0.95 && <p className="ak-note">Seulement {Math.round(got * 100)} % des premiers lancements ont envoyé leur jour 0 : les parts sont un peu trop hautes.</p>}
			{start ? (
				<>
					<div className="rt-pair"><CurveCard d={d} os={os} last={last} /><WeeksCard d={d} os={os} /></div>
					<div className="rt-pair"><VersionCard d={d} os={os} /><PlatformCard d={d} last={last} /></div>
				</>
			) : (
				<p className="pa-card as-muted">
					La mesure se met en place{got !== null ? ` : ${Math.round(got * 100)} % des premiers lancements viennent d'une version qui la porte` : ''}. Les chiffres commencent au premier jour complet, à 90 %.
				</p>
			)}
			<ActivesCard d={d} os={os} />
		</div>
	);
}

function TableRow({ app }: { app: AppStats }) {
	const sends = sendsRetention(app);
	const { data: d, problem, old } = useRetention(sends ? app.id : null);
	const start = d && measuredFrom(d, null);
	const text = !sends ? 'attend sa version avec la mesure' : old ? 'attend le redéploiement de stats-admin' : problem && !d ? 'pas lu' : !d ? 'lecture…' : !start ? 'la mesure se met en place' : null;
	const list = d ? cohorts(d) : [];
	return (
		<tr>
			<th scope="row"><AppName name={app.name} of={app.domain} /></th>
			{text !== null || !d ? <td className="rt-wait" colSpan={3}>{text}</td> : [1, 7, 30].map((step) => {
				const c = cellOf(d, list, step, 28);
				return c.state === 'ok' ? <td key={step} title={plural(c.rate.n, 'joueur')}><strong>{pct(c.rate.p)}</strong></td> : <td key={step} className="rt-wait">{missing(c)}</td>;
			})}
		</tr>
	);
}

/** /admin/stats/: day 1, 7 and 30 of every studio app, on its last 28 arrival days old enough. */
export function RetentionTable({ apps }: { apps: AppStats[] }) {
	const known = apps.filter((a) => appKey(a.name, a.domain));
	if (!known.length) return null;
	return (
		<section className="pa-card ak-card">
			<header><h2>Rétention <small>nouveaux joueurs revenus au jour 1, 7 et 30</small></h2></header>
			<div className="as-scroll">
				<table className="ak-table rt-table rt-apps">
					<thead><tr><th scope="col">Appli</th><th scope="col">J1</th><th scope="col">J7</th><th scope="col">J30</th></tr></thead>
					<tbody>{known.map((a) => <TableRow key={a.id} app={a} />)}</tbody>
				</table>
			</div>
			<p className="ak-foot rt-foot">Les 28 derniers jours d'arrivée assez anciens. Une date : le jour où la case sera lisible. « Trop peu » : moins de {MIN_PLAYERS} nouveaux joueurs. Le détail est sur la page de chaque projet.</p>
			<p className="ak-foot rt-foot">{RELIABLE}</p>
		</section>
	);
}
