// The « Versions en usage » card of /admin/projet/: the store builds' launches per app version over a period picked
// on the card (30, 14, 7, 3 days or 24 h), all platforms then Android and iPhone, from stats-admin (app_open.app_version).
// The overview's 28 days show until the period is read, and stay when stats-admin has no « versions » action yet.
import { useEffect, useState, type CSSProperties } from 'react';
import { StatsError, statsMessage, versionsInUse, type AppVersions, type Count } from '../../lib/statsAdmin';
import { pctLabel, shares } from '../../lib/versionShares';
import { Loading } from './AdminParts';

const int = new Intl.NumberFormat('fr-FR');
const NAMES: Record<string, string> = { android: 'Android', ios: 'iPhone' };
export const PERIODS = [30, 14, 7, 3, 1] as const;
const periodLabel = (days: number): string => (days === 1 ? '24 h' : `${days} j`);
const periodTitle = (days: number): string => (days === 1 ? '24 heures' : `${days} jours`);

function Row({ label, list }: { label: string; list: Count[] }) {
	const s = shares(list);
	const n = list.reduce((t, c) => t + c.count, 0);
	return (
		<div className="vu-row">
			<span className="vu-label">{label} <small>{int.format(n)} lancements</small></span>
			<span className="vu-bar" role="img" aria-label={s.map((x) => `${x.key} ${pctLabel(x.pct)}`).join(', ')}>
				{s.map((x, i) => (
					<i key={x.key} title={`${x.key} : ${int.format(x.count)} lancements, ${pctLabel(x.pct)}`}
						style={{ width: `${x.pct}%`, '--vu-step': `${Math.min(i, 4) * 18}%` } as CSSProperties} />
				))}
			</span>
			<span className="vu-legend">
				{s.map((x, i) => (
					<span key={x.key}><i style={{ '--vu-step': `${Math.min(i, 4) * 18}%` } as CSSProperties} />{x.key} <b>{pctLabel(x.pct)}</b></span>
				))}
			</span>
		</div>
	);
}

export default function VersionsInUse({ v, site, color }: { v: AppVersions; site?: string | null; color?: string }) {
	const [days, setDays] = useState<number>(PERIODS[0]);
	// Per period: the versions read (null: no launch in it), or the reason it could not be read.
	const [read, setRead] = useState<Record<number, AppVersions | null>>({});
	const [problem, setProblem] = useState<string | null>(null);
	const [old, setOld] = useState(false);
	useEffect(() => {
		if (!site || old || days in read) return;
		let live = true;
		setProblem(null);
		versionsInUse(site, days).then((r) => {
			if (live) setRead((m) => ({ ...m, [days]: r.versions }));
		}).catch((e: unknown) => {
			if (!live) return;
			if (e instanceof StatsError && e.status === 400) setOld(true);
			else setProblem(statsMessage(e));
		});
		return () => {
			live = false;
		};
	}, [site, days, old, read]);
	const has = days in read;
	const shown = old || !site ? v : has ? read[days] : null;
	const loading = !old && !!site && !has && !problem;
	return (
		<section className="pa-card ak-card vu-card" style={color ? ({ '--app': color } as CSSProperties) : undefined}>
			<header>
				<h2>Versions en usage <small>lancements des builds des stores, {periodTitle(old || !site ? v.days : days)}</small></h2>
			</header>
			{site && !old && (
				<span className="ah-toggle vu-periods" role="group" aria-label="Période">
					{PERIODS.map((d) => (
						<button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{periodLabel(d)}</button>
					))}
				</span>
			)}
			{loading && <Loading />}
			{problem && <p className="as-muted">Pas lu : {problem}</p>}
			{shown ? (
				<>
					<Row label="Tous" list={shown.total} />
					{shown.platforms?.map((p) => <Row key={p.platform} label={NAMES[p.platform] ?? p.platform} list={p.versions} />)}
				</>
			) : has && <p className="as-muted">Aucun lancement d'un build des stores sur cette période.</p>}
			<p className="ak-foot">
				{shown?.allBuilds ? 'Umami ne filtre pas les builds : les versions de test sont comptées. ' : ''}
				{old ? 'Le choix de la période attend le redéploiement de stats-admin (action « versions »). ' : ''}
				Un lancement par ouverture de l'appli : un joueur qui l'ouvre souvent pèse plus.
			</p>
		</section>
	);
}
