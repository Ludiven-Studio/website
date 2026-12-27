// The « Consentement pubs » card of /admin/stats/: each app's answers to its ad consent window over 28 days, per
// platform when Umami could split them, from stats-admin's consent figures.
import { appKey } from './appColors';
import type { AppStats, ConsentPlatform, Count } from './statsAdmin';

/** AdsStat's words (LudivenTools, 2026-12-27): our card's answer, then Google's form's. Any other word is a launch that
 *  could not know: unasked (region not known yet), offline, error. */
const ALLOWED = ['yes', 'google_yes'], REFUSED = ['no', 'google_no'], WAITING = ['due', 'google_due'];

/** The apps whose app_open said the answer once it was known before AdsStat too. The others sent it at the launch,
 *  before the player answered, and never saw a yes given in Google's form: all Europe reads « unasked » there. */
const SAYS_RIGHT = new Set<string>(['petanque-game']);

/** Share of the launches still without an answer, or an estimate from visitors. */
export type NoAnswer =
	/** From `since` on, the version that sends AdsStat's words. */
	| { kind: 'measured'; rate: number; launches: number; since: string }
	| { kind: 'exact'; rate: number; launches: number }
	| { kind: 'estimate'; rate: number; visitors: number }
	/** The app says it wrongly: nothing to show until its fix is out. */
	| { kind: 'fixing' };

export interface ConsentRow {
	key: string;
	app: string;
	domain: string;
	/** Null: both platforms together, Umami could not split them. */
	platform: ConsentPlatform | null;
	yes: number;
	no: number;
	accept: number | null;
	refuse: number | null;
	none: NoAnswer | null;
}

/** The launches of 28 days by what the app knew of the consent, in shares of `launches`. */
export interface LaunchRow {
	key: string;
	app: string;
	domain: string;
	platform: ConsentPlatform | null;
	/** The first version that sends AdsStat's words; `old`: the versions before it, never to be added to the others. */
	since: string;
	old: boolean;
	launches: number;
	allowed: number;
	refused: number;
	waiting: number;
	unknown: number;
}

export interface ConsentTable {
	rows: ConsentRow[];
	/** Empty until an app's first version with AdsStat's words is launched. */
	launches: LaunchRow[];
	/** Apps whose figures came back without either consent event. */
	silent: string[];
	/** Apps whose consent figures could not be read (or a cache from before them). */
	unread: string[];
}

const count = (rows: Count[] | null | undefined, ...keys: string[]): number => (rows ?? []).reduce((s, r) => (keys.includes(r.key) ? s + r.count : s), 0);
const sum = (rows: Count[] | null | undefined): number => (rows ?? []).reduce((s, r) => s + r.count, 0);

const saysRight = (app: AppStats): boolean => SAYS_RIGHT.has(appKey(app.name, app.domain) ?? '');

function launchRows(app: AppStats, platform: ConsentPlatform | null, opens: Count[] | null, measured: Count[] | undefined): LaunchRow[] {
	const since = app.consent?.since;
	const launches = sum(measured);
	if (!since || !launches) return [];
	const line = (old: boolean, n: number, allowed: number, refused: number, waiting: number): LaunchRow => ({
		key: `${app.id}-${platform ?? 'all'}-${old ? 'old' : 'new'}`, app: app.name, domain: app.domain, platform, since, old, launches: n,
		allowed: allowed / n, refused: refused / n, waiting: waiting / n, unknown: (n - allowed - refused - waiting) / n,
	});
	const lines = [line(false, launches, count(measured, ...ALLOWED), count(measured, ...REFUSED), count(measured, ...WAITING))];
	// `opens` holds every version: what is left once the new ones are out.
	const [yes, no, unasked] = ['yes', 'no', 'unasked'].map((k) => Math.max(0, count(opens, k) - count(measured, k)));
	if (saysRight(app) && yes + no + unasked > 0) lines.push(line(true, yes + no + unasked, yes, no, unasked));
	return lines;
}

function row(app: AppStats, platform: ConsentPlatform | null, answers: Count[] | null, opens: Count[] | null, visitors: number, measured?: Count[]): ConsentRow {
	const yes = count(answers, ...ALLOWED);
	const no = count(answers, ...REFUSED);
	const answered = yes + no;
	const launches = sum(opens);
	let none: NoAnswer | null = null;
	if (app.consent?.since && sum(measured)) none = { kind: 'measured', rate: count(measured, ...WAITING) / sum(measured), launches: sum(measured), since: app.consent.since };
	else if (launches > 0 && !saysRight(app)) none = { kind: 'fixing' };
	else if (launches > 0) none = { kind: 'exact', rate: count(opens, 'unasked') / launches, launches };
	else if (visitors > 0) none = { kind: 'estimate', rate: Math.max(0, visitors - answered) / visitors, visitors };
	return {
		key: `${app.id}-${platform ?? 'all'}`, app: app.name, domain: app.domain, platform, yes, no,
		accept: answered ? yes / answered : null, refuse: answered ? no / answered : null, none,
	};
}

/** One row per app and platform, apps with the most answers first. */
export function consentTable(apps: AppStats[]): ConsentTable {
	const rows: ConsentRow[][] = [];
	const launches: LaunchRow[] = [];
	const silent: string[] = [];
	const unread: string[] = [];
	for (const app of apps) {
		const c = app.consent;
		// Only the apps: the website's own Umami site has a domain, not an app id.
		const isApp = /^[a-z0-9]+(\.[a-z0-9_]+){2,}$/i.test(app.domain);
		if (!c) {
			if (isApp) unread.push(app.name);
			continue;
		}
		if (!sum(c.answers) && !sum(c.opens)) {
			if (isApp) silent.push(app.name);
			continue;
		}
		rows.push(c.platforms
			? c.platforms.map((p) => row(app, p.platform, p.answers, p.opens, p.visitors, p.launches))
			: [row(app, null, c.answers, c.opens, app.periods.d28?.visitors ?? 0, c.launches)]);
		launches.push(...(c.platforms ? c.platforms.flatMap((p) => launchRows(app, p.platform, p.opens, p.launches)) : launchRows(app, null, c.opens, c.launches)));
	}
	rows.sort((a, b) => b.reduce((s, r) => s + r.yes + r.no, 0) - a.reduce((s, r) => s + r.yes + r.no, 0));
	return { rows: rows.flat(), launches, silent, unread };
}
