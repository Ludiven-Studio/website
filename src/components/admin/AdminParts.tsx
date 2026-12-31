// The admin pages' small visual pieces: key-figure tiles, labelled bars, a stacked bar per day, state pills.
import { Component, useEffect, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { freshLine, type CachedSource } from '../../lib/freshness';
import { appColor, shownAppName } from '../../lib/appColors';
import { umamiPage } from '../../lib/adminProject';

/** The style that gives an element its app's colour as --app. */
export const appStyle = (...names: (string | null | undefined)[]) => ({ '--app': appColor(...names) }) as CSSProperties;

export function AppName({ name, of }: { name: string; of?: string }) {
	return <span className="ak-app" style={appStyle(of ?? name, name)}><i aria-hidden="true" />{shownAppName(name)}</span>;
}

export function Help({ children, label = 'Comment lire' }: { children: ReactNode; label?: string }) {
	return (
		<details className="ak-help">
			<summary>{label}</summary>
			<div>{children}</div>
		</details>
	);
}

class Guard extends Component<{ children: ReactNode }, { problem: string | null }> {
	state = { problem: null };
	static getDerivedStateFromError(e: unknown) {
		return { problem: e instanceof Error ? e.message : String(e) };
	}
	render() {
		if (this.state.problem === null) return this.props.children;
		return (
			<div className="as-root">
				<p className="pa-card as-error">
					Cette page n'a pas pu s'afficher ({this.state.problem}). Recharge-la dans un moment ; si ça revient, envoie cette
					phrase à la session du site.
				</p>
			</div>
		);
	}
}
/** An admin page that says why when an answer it cannot read breaks its drawing, instead of going empty. */
export const guarded = <P extends object>(Page: ComponentType<P>) => function Guarded(props: P) {
	return <Guard><Page {...props} /></Guard>;
};

/** A turning ring: something is being read. With a label it is said to a screen reader; without, the words are beside it. */
export function Spin({ label }: { label?: string }) {
	return <span className="as-spin" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />;
}

/** The ring and what is being read, where the figures will come; `card` for a whole section. */
export function Loading({ children = 'Chargement…', card = false }: { children?: ReactNode; card?: boolean }) {
	return <p className={`as-muted as-loading${card ? ' pa-card' : ''}`} role="status"><Spin />{children}</p>;
}

/** Beside « Relevé à … »: the figures shown are the last copy, the new ones are being read. */
export function Again({ on }: { on?: boolean }) {
	return on ? <span className="as-muted as-loading" role="status"><Spin />Relecture en cours, les chiffres changeront tout seuls</span> : null;
}

/** « Actualiser », its ring turning while the figures are read again. */
export function Refresh({ busy, onClick }: { busy: boolean; onClick: () => void }) {
	return <button type="button" className="pa-btn as-refresh" disabled={busy} onClick={onClick}>{busy && <Spin />}Actualiser</button>;
}

/** An app's own page in Umami, in a new tab. */
export function UmamiLink({ id, name }: { id: string; name: string }) {
	return <a className="as-out" href={umamiPage(id)} target="_blank" rel="noopener" aria-label={`${name} dans Umami (nouvel onglet)`}>Umami <span aria-hidden="true">↗</span></a>;
}

/** A row of choices, one pressed. */
export function Toggle<T extends string | number | null>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void }) {
	return (
		<span className="ah-toggle" role="group" aria-label={label}>
			{options.map(([v, text]) => <button key={text} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}
		</span>
	);
}

export type Tone = 'ok' | 'warn' | 'bad' | 'mixed' | 'plain';
const ICON: Record<Tone, string> = { ok: '✓', warn: '!', bad: '✕', mixed: '?', plain: '·' };

export function Pill({ tone, children, title }: { tone: Tone; children: ReactNode; title?: string }) {
	return (
		<span className={`ak-pill ak-${tone}`} title={title}>
			<i aria-hidden="true">{ICON[tone]}</i>
			{children}
		</span>
	);
}

/** « 186,50 $US » with a plain space before its unit: on a narrow phone tile the unit goes under the figure instead of
 *  running out of the tile. The no-break spaces inside the number stay. */
export const breakableUnit = (s: string): string => s.replace(/[\u00a0\u202f](?=[^\s\d\u00a0\u202f]+$)/u, ' ');

export function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
	return (
		<div className="ak-tile">
			<span>{label}</span>
			<strong>{typeof value === 'string' ? breakableUnit(value) : value}</strong>
			{sub && <small>{sub}</small>}
		</div>
	);
}

/** A share of a bar: ok keeps the bar's colour, fail is red, mixed (failed or cancelled) grey-red, cancel orange, muted grey. */
export interface BarPart { value: number; tone: 'ok' | 'fail' | 'mixed' | 'cancel' | 'muted' }
export interface Bar { key: string; label: string; value: number; color: string; parts?: BarPart[]; note?: string }

/** One labelled horizontal bar per row, longest first, the value written at the end. */
export function Bars({ rows, format, empty = 'rien' }: { rows: Bar[]; format: (n: number) => string; empty?: string }) {
	const shown = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
	if (!shown.length) return <p className="as-muted">{empty}</p>;
	const max = shown[0].value;
	return (
		<ul className="ak-bars">
			{shown.map((r) => (
				<li key={r.key} title={`${shownAppName(r.label)} : ${format(r.value)}${r.note ? ` (${r.note})` : ''}`}>
					<span className="ak-bar-label">{shownAppName(r.label)}</span>
					<span className="ak-bar-track">
						{r.parts ? (
							<span className="ak-bar ak-bar--parts" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}>
								{r.parts.filter((x) => x.value > 0).map((x) => (
									<span key={x.tone} className={`ak-part ak-part--${x.tone}`} style={{ flexGrow: x.value, background: x.tone === 'ok' ? r.color : undefined }} />
								))}
							</span>
						) : <span className="ak-bar" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color }} />}
					</span>
					<strong>{format(r.value)}</strong>
					{r.note && <small className="ak-bar-note">{r.note}</small>}
				</li>
			))}
		</ul>
	);
}

export interface DaySeries { key: string; label: string; color: string; byDay: Map<string, number> }

/** A bar per day, stacked by series, with its legend. Days are YYYY-MM-DD, oldest first; partial lightens the
 *  last day, still running. */
export function DayStack({ days, series, unit, partial = false, partialNote = 'journée en cours' }: { days: string[]; series: DaySeries[]; unit: (n: number) => string; partial?: boolean; partialNote?: string }) {
	const [big, setBig] = useState(false);
	// The day tapped or hovered: its values show under the chart, since a phone shows no tooltip.
	const [pick, setPick] = useState<number | null>(null);
	const totals = days.map((d) => series.reduce((s, x) => s + (x.byDay.get(d) ?? 0), 0));
	const top = Math.max(0, ...totals);
	// Bars stack the positive parts only: a correction below zero shows in the figures, never as a bar past the top.
	const max = Math.max(0, ...days.map((d) => series.reduce((s, x) => s + Math.max(0, x.byDay.get(d) ?? 0), 0))) || 1;
	const last = days.length - 1;
	const W = 6, GAP = 5, H = 48;
	const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
	return (
		<figure className={big ? 'ak-days is-big' : 'ak-days'}>
			<button type="button" className="ak-grow" aria-pressed={big} onClick={() => setBig(!big)}>{big ? 'Réduire' : 'Agrandir'}</button>
			<svg onMouseLeave={() => setPick(null)} viewBox={`0 0 ${days.length * (W + GAP)} ${H}`} preserveAspectRatio="none" role="img" aria-label="Par jour">
				<line x1="0" x2={days.length * (W + GAP)} y1={H - 0.5} y2={H - 0.5} className="ak-base" />
				{days.map((d, i) => {
					let y = H;
					return (
						<g key={d} className={[partial && i === last ? 'ak-partial' : '', pick === i ? 'is-pick' : ''].join(' ').trim() || undefined}
							onClick={() => setPick(i)} onMouseEnter={() => setPick(i)}>
							<title>{`${day(d)} : ${unit(totals[i])}${partial && i === last ? ` (${partialNote})` : ''}${series.filter((s) => s.byDay.get(d)).map((s) => `\n${shownAppName(s.label)} : ${unit(s.byDay.get(d) ?? 0)}`).join('')}`}</title>
							<rect x={i * (W + GAP)} y="0" width={W + GAP} height={H} fill="transparent" />
							{series.map((s) => {
								const v = s.byDay.get(d) ?? 0;
								if (v <= 0) return null;
								const h = (v / max) * (H - 4);
								y -= h;
								// The 1-unit gap between parts only when the part is tall enough to keep some colour.
								return <rect key={s.key} x={i * (W + GAP)} y={y} width={W} height={h > 2 ? h - 1 : h} rx="1.5" fill={s.color} />;
							})}
						</g>
					);
				})}
			</svg>
			{pick !== null && days[pick] && (
				<p className="ak-pick" aria-live="polite">
					<strong>{day(days[pick])} : {unit(totals[pick])}</strong>{partial && pick === last ? ` (${partialNote})` : ''}
					{series.length > 1 && series.filter((s) => s.byDay.get(days[pick])).map((s) => (
						<span key={s.key}> · <i style={{ background: s.color } as CSSProperties} />{shownAppName(s.label)} {unit(s.byDay.get(days[pick]) ?? 0)}</span>
					))}
				</p>
			)}
			<figcaption>
				<span>{day(days[0])}</span>
				{series.length > 1 ? (
					<span className="ak-legend">
						{series.map((s) => (
							<span key={s.key}><i style={{ background: s.color } as CSSProperties} />{shownAppName(s.label)}</span>
						))}
					</span>
				) : <span>au plus {unit(top)} / jour</span>}
				<span>{day(days[last])}</span>
			</figcaption>
		</figure>
	);
}

const SHOWN_MAX = 50;
const SHOWN_FIRST = 6;

/** A table showing its first rows, the rest one tap away. */
export function ShortTable({ head, rows, more }: { head: string[]; rows: { key: string; muted?: boolean; cells: ReactNode[] }[]; more: (n: number) => string }) {
	const [open, setOpen] = useState(false);
	const shown = rows.slice(0, open ? SHOWN_MAX : SHOWN_FIRST);
	return (
		<>
			<div className="as-scroll">
				<table className="ak-table ak-list">
					<thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
					<tbody>
						{shown.map((r) => (
							<tr key={r.key} className={r.muted ? 'as-not-real' : undefined}>
								{r.cells.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i}>{c}</td>))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{rows.length > SHOWN_FIRST && (
				<button type="button" className="ak-more" onClick={() => setOpen(!open)}>
					{open ? 'Moins' : more(Math.min(rows.length, SHOWN_MAX))}
				</button>
			)}
		</>
	);
}

/** When a cached figure was read and when the next reading comes, kept current every minute; `note` follows it. */
export function Fresh({ at, source, label, className = 'as-fresh', brief = false, note }: { at: string | null | undefined; source: CachedSource; label?: string; className?: string; brief?: boolean; note?: (now: Date) => string | null }) {
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		const id = window.setInterval(() => setNow(new Date()), 60_000);
		return () => window.clearInterval(id);
	}, []);
	const line = freshLine(at, source, now, label, brief);
	const more = note?.(now);
	return line ? <small className={className}>{line}{more && ` · ${more}`}</small> : null;
}
