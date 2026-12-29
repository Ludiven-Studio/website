// /admin/versions/: each app's store, testers' and main versions and what waits for Raphaël, from the studio
// board (studio_board, written by the studio's board.py after each send) through stats-admin, with each store's
// rating beside its live version (/admin/avis/).
import { useEffect, useState } from 'react';
import GoogleSignIn from './GoogleSignIn';
import { STATS_LOCAL, StatsError, board, follow, installsProbe, overview, reviews, signInDown, statsMessage, type Board, type BoardApp, type InstallsProbe, type Overview, type Reviews, type ReviewStore } from '../../lib/statsAdmin';
import { projectKey } from '../../lib/adminProject';
import { usageLine } from '../../lib/versionShares';
import { ratingOf, starLabel } from '../../lib/reviews';
import { useAdminSession } from './useAdminSession';
import { useTurn } from './useTurn';
import { AppName, Loading, Pill, Refresh, Spin, Tile, appStyle, type Tone, guarded } from './AdminParts';
import { shownAppName } from '../../lib/appColors';
import { linksOf, readTesterCode } from '../../lib/testerCode';
import { liveVersion, readVersionJson, versionFile, versionGaps, type VersionJson } from '../../lib/versionBoard';

/** An app's version.json: read, unreadable, or on its way. */
type Vj = VersionJson | 'error' | 'loading';

const HOUR = 3600_000;
// A board line older than this has likely missed a send.
const STALE_HOURS = 48;

/** The rows that show a store's rating. */
const RATED: Partial<Record<keyof BoardApp, ReviewStore>> = { play_prod: 'play', ios: 'appstore' };

const ROWS: [keyof BoardApp, string][] = [
	['play_prod', 'Google Play'],
	['play_test', 'Play, autres pistes'],
	['ios', 'App Store'],
	['beta', 'Testeurs'],
	['main', 'main'],
];

function ago(iso: string, now: number): string {
	const h = Math.max(0, (now - Date.parse(iso)) / HOUR);
	if (h < 1) return "à l'instant";
	if (h < 48) return `il y a ${Math.round(h)} h`;
	return `il y a ${Math.round(h / 24)} j`;
}

/** A store line's state, read from board.py's words: live, under review, refused; anything else is plain. */
function tone(text: string): Tone {
	if (/refus|rejet|rejected|erreur|bloqu/i.test(text)) return 'bad';
	if (/examen|review|attente|en cours/i.test(text)) return 'warn';
	if (/en ligne|live|publi/i.test(text)) return 'ok';
	return 'plain';
}

/** The version.json row: its values, the gaps with the stores in orange, an empty min in grey. */
function VersionRow({ app, vj }: { app: BoardApp; vj: Vj }) {
	if (vj === 'loading') return <Spin label="en lecture" />;
	if (vj === 'error') return <Pill tone="warn">illisible</Pill>;
	const g = versionGaps(vj, app.play_prod, app.ios);
	const val = (k: keyof VersionJson, text: string) => (g.flagged.has(k) ? <Pill tone="warn">{text}</Pill> : text);
	const pair = (a: keyof VersionJson, i: keyof VersionJson, both: string, android: string, ios: string) => {
		const [x, y] = [vj[a], vj[i]];
		if (x === y || !x || !y) return val(g.flagged.has(i) ? i : a, `${both} ${x || y}`);
		return <>{val(a, `${android} ${x}`)} · {val(i, `${ios} ${y}`)}</>;
	};
	const parts = [
		pair('latest_android', 'latest_ios', 'dernière', 'Android', 'iPhone'),
		vj.min ? val('min', `min ${vj.min}`) : <span className="as-muted">aucun minimum</span>,
	];
	if (vj.online_min_android || vj.online_min_ios) parts.push(pair('online_min_android', 'online_min_ios', 'en ligne dès', 'en ligne Android dès', 'iPhone dès'));
	return (
		<>
			{parts.flatMap((x, i) => (i ? [' · ', <span key={i}>{x}</span>] : [<span key={i}>{x}</span>]))}
			{!g.onStores && <> <Pill tone="plain">pas encore sur les stores</Pill></>}
			{g.lines.map((l) => <small key={l} className="av-gap">{l}</small>)}
		</>
	);
}

/** What the Play reports' account may do with the install reports (stats/installs/). */
export function probeLine(p: InstallsProbe | string): string {
	if (typeof p === 'string') return `pas de réponse (${p})`;
	if (p.list !== 200) return `refusés (${p.list}) : il manque le droit « Afficher les informations de l'application et télécharger les rapports groupés » au compte de service`;
	if (!p.versionFiles.length) return `liste lisible (${p.files} fichiers), aucun rapport par version`;
	if (p.read !== 200) return `liste lisible, fichiers refusés (${p.read})`;
	return `lisibles : ${p.versionFiles.length} rapports par version, le dernier ${p.versionFiles[0]}`;
}

function boardMessage(e: unknown): string {
	if (signInDown(e)) return statsMessage(e);
	if (e instanceof StatsError && e.status === 400) return "stats-admin n'a pas encore l'action « board » : elle attend son redéploiement.";
	if (e instanceof StatsError && e.status === 502) return "La table studio_board n'est pas lisible : la migration attend d'être appliquée.";
	return statsMessage(e);
}

export function AppCard({ app, now, rated, title = shownAppName(app.name), vj, usage, tests = [] }: { app: BoardApp; now: number; rated: Reviews | null; title?: string; vj?: Vj; usage?: string | null; tests?: { label: string; href: string }[] }) {
	const stale = !!app.updatedAt && now - Date.parse(app.updatedAt) > STALE_HOURS * HOUR;
	return (
		<article className="pa-card ak-appcard" id={`app-${app.app}`} style={appStyle(app.name, app.app)}>
			<header>
				<h2><i aria-hidden="true" />{title}</h2>
				{app.waits.length > 0 && <Pill tone="warn">{`${app.waits.length} t'attend${app.waits.length > 1 ? 'ent' : ''}`}</Pill>}
			</header>
			<dl className="ak-rows">
				{ROWS.map(([key, label]) => {
					const text = (app[key] as string) || '';
					const t = key === 'main' ? 'plain' : tone(text);
					const store = RATED[key];
					const r = store ? ratingOf(rated, store, app.app, app.name) : undefined;
					return (
						<div key={key}>
							<dt>{label}</dt>
							<dd>
								{!text ? <span className="as-muted">–</span> : t === 'plain' ? text : <Pill tone={t}>{text}</Pill>}
								{key === 'beta' && tests.map((l) => <a key={l.href} className="av-test" href={l.href}>{l.label}</a>)}
								{text && r?.live && <a className="av-star" href="/admin/avis/" title={`Note ${store === 'play' ? 'Google Play' : 'App Store'}`}>{starLabel(r)}</a>}
							</dd>
						</div>
					);
				})}
				{usage && (
					<div>
						<dt>Lancements</dt>
						<dd>{usage}</dd>
					</div>
				)}
				{vj && (
					<div>
						<dt><a href={versionFile(app.app, app.name)}>version.json</a></dt>
						<dd><VersionRow app={app} vj={vj} /></dd>
					</div>
				)}
			</dl>
			{app.updatedAt && (
				<p className="ak-foot">{stale ? <Pill tone="warn">{`relevé ${ago(app.updatedAt, now)}`}</Pill> : `relevé ${ago(app.updatedAt, now)}`}</p>
			)}
		</article>
	);
}

function AdminVersions({ testers }: { testers?: string }) {
	const { session, ready, error } = useAdminSession(STATS_LOCAL);
	const [data, setData] = useState<Board | null>(null);
	const [rated, setRated] = useState<Reviews | null>(null);
	const [files, setFiles] = useState<Record<string, Vj>>({});
	const [stats, setStats] = useState<Overview | null>(null);
	const [probe, setProbe] = useState<InstallsProbe | string | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const signedIn = STATS_LOCAL || !!session;

	const turn = useTurn();

	async function load() {
		const alive = turn();
		setBusy(true);
		setMessage(null);
		// The ratings come on their own: the board never waits for the stores.
		reviews().then(setRated).catch(() => undefined);
		follow(overview, setStats, alive).catch(() => undefined);
		installsProbe().then(setProbe).catch((e) => setProbe(e instanceof StatsError && e.status === 400 ? null : statsMessage(e)));
		try {
			const b = await board();
			setData(b);
			// Each app's version.json, fresh, as the apps' update prompt reads it.
			for (const a of b.apps) {
				const path = versionFile(a.app, a.name);
				if (!path) continue;
				fetch(`${path}?t=${Date.now()}`, { cache: 'no-store' })
					.then((r) => (r.ok ? r.json() : null))
					.then((j): Vj => readVersionJson(j) ?? 'error')
					.catch((): Vj => 'error')
					.then((v) => setFiles((f) => ({ ...f, [a.app]: v })));
			}
		} catch (e) {
			setMessage(boardMessage(e));
		} finally {
			setBusy(false);
		}
	}

	useEffect(() => {
		if (signedIn) void load();
		// Once signed in: load only starts a reading, a new render's copy changes nothing.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [signedIn]);

	if (!ready) return <Loading />;
	if (!signedIn)
		return (
			<div className="pa-card as-signin">
				<p>L'état des versions est réservé à l'administration du studio.</p>
				<GoogleSignIn onError={setMessage} />
				{(message || error) && <p className="as-error">{message ?? error}</p>}
			</div>
		);

	const now = data ? Date.parse(data.generatedAt) : Date.now();
	const apps = data?.apps ?? [];
	const testApps = readTesterCode(testers);
	const usageOf = (a: BoardApp) => {
		const k = projectKey(a.name, a.app);
		return usageLine(stats?.apps.find((x) => k && projectKey(x.name, x.domain) === k)?.versions);
	};
	const waits = apps.flatMap((a) => a.waits.map((w) => ({ app: a, text: w })));
	return (
		<div className="as-root">
			<div className="pa-bar">
				<span className="as-muted">{data ? `Relevé ${ago(data.generatedAt, Date.now())}` : ''}</span>
				<Refresh busy={busy} onClick={() => void load()} />
			</div>
			{message && <p className="pa-card as-error">{message}</p>}
			{busy && !data && <Loading card>Lecture du tableau des versions…</Loading>}
			{data && !apps.length && <p className="pa-card as-muted">Le tableau est vide : board.py n'a encore rien écrit.</p>}
			{apps.length > 0 && (
				<div className="ak-tiles">
					<Tile label="T'attendent" value={waits.length ? <span className="ak-warn-text">{waits.length}</span> : '0'} sub={waits.length ? `dans ${new Set(waits.map((w) => w.app.app)).size} applis` : 'rien à faire'} />
					<Tile label="Sur Google Play" value={apps.filter((a) => liveVersion(a.play_prod, 'play')).length} sub={`sur ${apps.length} applis`} />
					<Tile label="Sur l'App Store" value={apps.filter((a) => liveVersion(a.ios, 'ios')).length} sub={`sur ${apps.length} applis`} />
					<Tile label="Chez les testeurs" value={apps.filter((a) => a.beta).length} sub={`sur ${apps.length} applis`} />
				</div>
			)}
			{waits.length > 0 && (
				<section className="pa-card ak-card">
					<header><h2>T'attend</h2></header>
					<ul className="ak-waits">
						{waits.map((w) => (
							<li key={`${w.app.app}-${w.text}`}>
								<a href={`#app-${w.app.app}`}><AppName name={w.app.name} of={w.app.app} /></a>
								<span>{w.text}</span>
							</li>
						))}
					</ul>
				</section>
			)}
			{apps.length > 0 && <div className="ak-apps ak-apps--narrow">{apps.map((a) => <AppCard key={a.app} app={a} now={now} rated={rated} vj={versionFile(a.app, a.name) ? files[a.app] ?? 'loading' : undefined} usage={usageOf(a)} tests={linksOf(testApps, a.name)} />)}</div>}
			{probe && <p className="ak-note">Rapports d'installation Google Play : {probeLine(probe)}</p>}
		</div>
	);
}

export default guarded(AdminVersions);
