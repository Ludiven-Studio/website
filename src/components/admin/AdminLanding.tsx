// /admin/campagnes/: a download page's visits by where they came from — the paid ad, a tagged post, Facebook,
// search… — with the store taps after them, per day and before / after the page's new version, and the tagged
// links to put in posts so they count apart.
import { useState } from 'react';
import type { LandingDay, LandingStats, SourceCell } from '../../lib/statsAdmin';

const int = new Intl.NumberFormat('fr-FR');
const dayLabel = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const pct = (taps: number, visits: number) => (visits ? `${int.format(Math.round((100 * taps) / visits))} %` : '–');
const OS_NAMES: Record<string, string> = { android: 'Android', ios: 'iPhone', other: 'Autre' };

const SOURCE_NAMES: Record<string, string> = {
	ad: 'Pub payante',
	facebook: 'Facebook, sans lien tagué',
	instagram: 'Instagram',
	social: 'Autres réseaux',
	search: 'Recherche',
	site: 'Une autre page du site',
	other: 'Un autre site',
	direct: 'Direct ou inconnu',
	rest: 'Autres, pas encore détaillés',
};
const ORDER = ['ad', 'facebook', 'instagram', 'social', 'search', 'site', 'other', 'direct', 'rest'];

/** The links to share, each counted as its own source and never as the paid ad (its source and campaign are not a
 *  campaign of campaigns.mjs). */
export const TAGGED_LINKS = [
	{ label: 'Groupes Facebook de pétanque', utm: 'utm_source=facebook&utm_medium=groupes&utm_campaign=pg-groupes-petanque' },
	{ label: 'Groupes Facebook de jeux indé', utm: 'utm_source=facebook&utm_medium=groupes&utm_campaign=pg-groupes-indie' },
	{ label: 'Page Facebook Ludiven', utm: 'utm_source=facebook&utm_medium=page&utm_campaign=pg-page' },
	{ label: 'Instagram', utm: 'utm_source=instagram&utm_medium=social&utm_campaign=pg-instagram' },
	{ label: 'TikTok', utm: 'utm_source=tiktok&utm_medium=social&utm_campaign=pg-tiktok' },
];
const TAG_NAMES = Object.fromEntries(TAGGED_LINKS.map((l) => [new URLSearchParams(l.utm).get('utm_campaign'), l.label]));

export function sourceName(key: string): string {
	if (key.startsWith('tag:')) {
		const [source, campaign] = key.slice(4).split('|');
		return `Lien tagué : ${TAG_NAMES[campaign] ?? `${source} · ${campaign || 'sans campagne'}`}`;
	}
	return SOURCE_NAMES[key] ?? key;
}

const rank = (key: string) => (key.startsWith('tag:') ? 0.5 : ORDER.indexOf(key));
const sorted = (keys: string[]) => [...keys].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

function sum(days: LandingDay[], pick: (s: string) => boolean) {
	let visits = 0;
	let taps = 0;
	for (const d of days) {
		for (const [k, c] of Object.entries(d.sources)) {
			if (!pick(k)) continue;
			visits += c.visits;
			taps += c.taps;
		}
	}
	return { visits, taps };
}

/** Before and after the new page: the ad's and the other visits' totals and tap rates. */
export function landingTotals(l: LandingStats) {
	const read = l.days.filter((d) => d.read);
	const before = read.filter((d) => !l.newPage || d.day < l.newPage);
	const after = l.newPage ? read.filter((d) => d.day >= l.newPage!) : [];
	const isAd = (k: string) => k === 'ad';
	const notAd = (k: string) => k !== 'ad';
	return {
		before: { ad: sum(before, isAd), rest: sum(before, notAd), days: before.length },
		after: { ad: sum(after, isAd), rest: sum(after, notAd), days: after.length },
	};
}

/** Every detailed day's sources together, with their systems. */
export function sourceTable(days: LandingDay[]): [string, SourceCell][] {
	const all: Record<string, SourceCell> = {};
	for (const d of days.filter((x) => x.detailed && x.read)) {
		for (const [k, c] of Object.entries(d.sources)) {
			const t = (all[k] ??= { visits: 0, taps: 0, os: {} });
			t.visits += c.visits;
			t.taps += c.taps;
			for (const [o, v] of Object.entries(c.os)) {
				const x = (t.os[o] ??= { visits: 0, taps: 0 });
				x.visits += v.visits;
				x.taps += v.taps;
			}
		}
	}
	return sorted(Object.keys(all)).map((k) => [k, all[k]]);
}

function TaggedLinks({ page }: { page: string }) {
	const [copied, setCopied] = useState<string | null>(null);
	const copy = async (url: string) => {
		try {
			await navigator.clipboard.writeText(url);
			setCopied(url);
		} catch {
			setCopied(null);
		}
	};
	return (
		<details className="ak-links">
			<summary>Liens tagués à mettre dans tes publications</summary>
			<p className="ak-note">
				Chaque lien compte à part, sous son nom, et jamais comme la pub payante. Un même lien pour tous les groupes d'un
				même genre suffit : le tableau ne dit pas quel groupe, seulement quel genre de groupe.
			</p>
			<ul>
				{TAGGED_LINKS.map((l) => {
					const url = `https://www.ludiven-studio.fr${page}?${l.utm}`;
					return (
						<li key={l.utm}>
							<span>{l.label}</span>
							<code>{url}</code>
							<button type="button" className="pa-btn" onClick={() => void copy(url)}>{copied === url ? 'Copié' : 'Copier'}</button>
						</li>
					);
				})}
			</ul>
		</details>
	);
}

export default function AdminLanding({ l }: { l: LandingStats }) {
	const t = landingTotals(l);
	const table = sourceTable(l.days);
	const unread = l.days.filter((d) => !d.read).length;
	const rateLine = (now: { visits: number; taps: number }, was: { visits: number; taps: number }) =>
		`${pct(now.taps, now.visits)} ont appuyé${t.before.days && l.newPage ? `, contre ${pct(was.taps, was.visits)} avant` : ''}`;
	const shown = t.after.days ? t.after : t.before;
	return (
		<section className="pa-card ak-card">
			<header>
				<h2>
					Page de téléchargement · {l.name}{' '}
					<small>{l.newPage ? `nouvelle page en ligne le ${dayLabel(l.newPage)}` : `depuis le ${dayLabel(l.start)}`}</small>
				</h2>
			</header>
			<div className="ak-tiles">
				<div className="ak-tile">
					<span>Visites venues de la pub{t.after.days ? ', nouvelle page' : ''}</span>
					<strong>{int.format(shown.ad.visits)}</strong>
					<small>{rateLine(t.after.ad, t.before.ad)}</small>
				</div>
				<div className="ak-tile">
					<span>Autres visites{t.after.days ? ', nouvelle page' : ''}</span>
					<strong>{int.format(shown.rest.visits)}</strong>
					<small>{rateLine(t.after.rest, t.before.rest)}</small>
				</div>
				<div className="ak-tile">
					<span>Avant la nouvelle page</span>
					<strong>{int.format(t.before.ad.visits + t.before.rest.visits)}</strong>
					<small>
						visites en {t.before.days} jour{t.before.days > 1 ? 's' : ''} · pub {pct(t.before.ad.taps, t.before.ad.visits)} · autres {pct(t.before.rest.taps, t.before.rest.visits)}
					</small>
				</div>
			</div>
			{unread > 0 && <p className="ak-note">{unread} jour{unread > 1 ? 's' : ''} pas lu{unread > 1 ? 's' : ''} : Umami n'a pas répondu (détail en bas de page).</p>}
			<div className="as-scroll">
				<table className="ak-table ak-num">
					<thead>
						<tr>
							<th scope="col">Jour</th>
							<th scope="col">Pages vues</th>
							<th scope="col">Pub<br /><small>visites · appuis</small></th>
							<th scope="col">Pub<br /><small>taux</small></th>
							<th scope="col">Autres<br /><small>visites · appuis</small></th>
							<th scope="col">Autres<br /><small>taux</small></th>
							<th scope="col" className="ak-left">D'où viennent les autres</th>
						</tr>
					</thead>
					<tbody>
						{[...l.days].reverse().map((d) => {
							const ad = d.sources.ad ?? { visits: 0, taps: 0 };
							const rest = sum([d], (k) => k !== 'ad');
							const parts = sorted(Object.keys(d.sources).filter((k) => k !== 'ad' && k !== 'rest' && d.sources[k].visits));
							return [
								<tr key={d.day}>
									<th scope="row">{dayLabel(d.day).replace(/ /g, ' ')}</th>
									<td>{d.views === null ? '?' : int.format(d.views)}</td>
									<td>{d.read ? `${int.format(ad.visits)} · ${int.format(ad.taps)}` : '?'}</td>
									<td>{d.read ? pct(ad.taps, ad.visits) : '?'}</td>
									<td>{d.read ? `${int.format(rest.visits)} · ${int.format(rest.taps)}` : '?'}</td>
									<td>{d.read ? pct(rest.taps, rest.visits) : '?'}</td>
									<td className="ak-left ak-small">
										{d.detailed ? parts.map((k) => `${sourceName(k)} ${int.format(d.sources[k].visits)}`).join(' · ') || '–' : 'pas encore détaillé'}
									</td>
								</tr>,
								d.day === l.newPage && (
									<tr key={`${d.day}-new`} className="ak-marker">
										<td colSpan={7} className="ak-marker-cell">▲ nouvelle page en ligne le {dayLabel(d.day)} · avant : l'ancienne page ▼</td>
									</tr>
								),
							];
						})}
					</tbody>
				</table>
			</div>
			{table.length > 0 && (
				<>
					<h3 className="ak-sub">Par source, depuis que la page dit d'où vient chaque visite</h3>
					<div className="as-scroll">
						<table className="ak-table ak-num">
							<thead>
								<tr>
									<th scope="col" className="ak-left">Source</th>
									<th scope="col">Visites</th>
									<th scope="col">Appuis</th>
									<th scope="col">Taux</th>
									{['android', 'ios', 'other'].map((o) => <th scope="col" key={o}>{OS_NAMES[o]}<br /><small>visites · taux</small></th>)}
								</tr>
							</thead>
							<tbody>
								{table.map(([k, c]) => (
									<tr key={k}>
										<th scope="row" className="ak-left">{sourceName(k)}</th>
										<td>{int.format(c.visits)}</td>
										<td>{int.format(c.taps)}</td>
										<td>{pct(c.taps, c.visits)}</td>
										{['android', 'ios', 'other'].map((o) => (
											<td key={o}>{c.os[o]?.visits ? `${int.format(c.os[o].visits)} · ${pct(c.os[o].taps, c.os[o].visits)}` : '–'}</td>
										))}
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</>
			)}
			<p className="ak-note">
				Une visite : la page ouverte une fois ; un appui : le premier toucher sur un bouton Google Play ou App Store de
				cette visite. La pub se reconnaît à son lien (ses utm). Les autres visites se rangent par la page d'où elles
				viennent. « Direct ou inconnu » réunit les adresses tapées ou mises en favori, les liens ouverts depuis une appli
				qui ne dit pas d'où elle vient (souvent l'appli Facebook ou Messenger pour un lien sans tag, WhatsApp, un mail)
				et les navigateurs qui le cachent : c'est pour cela que les liens tagués ci-dessous valent mieux pour les
				publications. Les jours d'avant le détail par source montrent la pub, lue sur ses propres compteurs, et le reste
				des pages vues en « autres ».
			</p>
			<TaggedLinks page={l.paths[0]} />
		</section>
	);
}
