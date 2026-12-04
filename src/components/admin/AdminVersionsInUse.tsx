// The « Versions en usage » card of /admin/projet/: the store builds' launches per app version over 28 days, all
// platforms then Android and iPhone, from stats-admin (app_open.app_version).
import type { CSSProperties } from 'react';
import type { AppVersions, Count } from '../../lib/statsAdmin';
import { pctLabel, shares } from '../../lib/versionShares';

const int = new Intl.NumberFormat('fr-FR');
const NAMES: Record<string, string> = { android: 'Android', ios: 'iPhone' };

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

export default function VersionsInUse({ v, color }: { v: AppVersions; color?: string }) {
	return (
		<section className="pa-card ak-card vu-card" style={color ? ({ '--app': color } as CSSProperties) : undefined}>
			<header><h2>Versions en usage <small>lancements des builds des stores, {v.days} jours</small></h2></header>
			<Row label="Tous" list={v.total} />
			{v.platforms?.map((p) => <Row key={p.platform} label={NAMES[p.platform] ?? p.platform} list={p.versions} />)}
			<p className="ak-foot">
				{v.allBuilds ? 'Umami ne filtre pas les builds : les versions de test sont comptées. ' : ''}
				Un lancement par ouverture de l'appli : un joueur qui l'ouvre souvent pèse plus.
			</p>
		</section>
	);
}
