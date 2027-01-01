// The dashboard's call to stats-admin (supabase/functions/stats-admin), signed in like /admin/pubs/.
// PUBLIC_STATS_ADMIN_URL, set in dev only, points at a local mock, with a fixed token and no sign-in.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../data/site';
import { accountLabel, currentSession } from './meetupAuth';
import type { Board, DbFigures, Live, Overview, PurchaseKind, Purchases, Revenue, VersionFigures } from '../../supabase/functions/_shared/statsAdmin.mjs';
import type { InstallsProbe, PlayOrders } from '../../supabase/functions/_shared/playSales.mjs';
import type { AppStoreSales, Rates } from '../../supabase/functions/_shared/appStoreSales.mjs';
import type { Reviews } from '../../supabase/functions/_shared/storeReviews.mjs';
import type { Quotas } from '../../supabase/functions/_shared/quotas.mjs';
import type { Ranks } from '../../supabase/functions/_shared/storeRanks.mjs';
import type { Campaigns } from '../../supabase/functions/_shared/campaigns.mjs';
import type { ProjectStats } from '../../supabase/functions/_shared/projectStats.mjs';
import type { LeagueFigures } from '../../supabase/functions/_shared/leagues.mjs';
import type { MonthFigures } from '../../supabase/functions/_shared/months.mjs';
import type { RetentionDays } from '../../supabase/functions/_shared/retention.mjs';
export type { GivenTotal, MonthApp, MonthFigures } from '../../supabase/functions/_shared/months.mjs';
export type { LeagueFigures, LeagueFormat, LeagueLadder } from '../../supabase/functions/_shared/leagues.mjs';
export type { RetentionDays, RetentionPlatform } from '../../supabase/functions/_shared/retention.mjs';
export type { ProjectStats, RewardedFunnel } from '../../supabase/functions/_shared/projectStats.mjs';
export type { CampaignDay, CampaignStats, Campaigns, LandingDay, LandingStats, PostRow, Posts, SourceCell } from '../../supabase/functions/_shared/campaigns.mjs';

export type { InstallsProbe, PlayEarning, PlayMonth, PlayOrder, PlayOrders, PlayTotal } from '../../supabase/functions/_shared/playSales.mjs';
export type { AppStoreMonth, AppStoreSale, AppStoreSales, Rates } from '../../supabase/functions/_shared/appStoreSales.mjs';
export type { StoreCut } from '../../supabase/functions/_shared/storeCut.mjs';
export type { QuotaCounter, Quotas } from '../../supabase/functions/_shared/quotas.mjs';
export type { RankChart, RankRow, RankSearch, Ranks } from '../../supabase/functions/_shared/storeRanks.mjs';
export type { ApplePage, CountryRating, Review, ReviewApp, ReviewStore, Reviews, StoreRating } from '../../supabase/functions/_shared/storeReviews.mjs';
export type { AppStats, AppVersions, Board, BoardApp, Coins, DbApp, DbFigure, DbFigures, Consent, ConsentPlatform, ConsentSplit, Count, Failure, FunnelLevel, FunnelWorld, GameDay, GameDays, LevelFunnel, ReachLand, Live, LiveApp, OnlineMatches, Outcome, OutcomeSplit, Outcomes, Overview, Purchase, PurchaseKind, Purchases, Revenue, RevenueApp, RevenueDay, RevenueFormat, RevenueNetwork, VersionFigures } from '../../supabase/functions/_shared/statsAdmin.mjs';

const LOCAL = import.meta.env.PUBLIC_STATS_ADMIN_URL as string | undefined;
// Supabase's stats-admin until the stats server runs its own (ops hetzner-c stats-admin/, not installed on 2026-12-18);
// then `${UMAMI_HOST}/fn/stats-admin` (hetzner-c 68c44277).
export const STATS_URL = LOCAL || `${SUPABASE_URL}/functions/v1/stats-admin`;
export const STATS_LOCAL = !!LOCAL;

export class StatsError extends Error {
	/** `who`: the account signed in, address and id; `detail`: the source's own refusal. */
	constructor(public status: number, message: string, public who = '', public detail = '') {
		super(message);
	}
}

export function overview(refresh = false): Promise<Overview> {
	return call<Overview>({ action: 'overview', refresh });
}

// Six minutes in seven questions, further and further apart: each one costs the function a run.
const AGAIN_S = [15, 30, 60, 60, 60, 60, 75];
/** Resolves at once in a visible tab, else when the tab comes back. */
export function tabShown(): Promise<void> {
	if (typeof document === 'undefined' || document.visibilityState !== 'hidden') return Promise.resolve();
	return new Promise((resolve) => {
		const look = () => {
			if (document.visibilityState === 'hidden') return;
			document.removeEventListener('visibilitychange', look);
			resolve();
		};
		document.addEventListener('visibilitychange', look);
	});
}
/** Asks, and while the answer is the last copy being read again (« reading »), asks again for six minutes, never from a
 *  hidden tab: `got` receives each answer, until `alive` says the page wants no more. Resolves once the first one is in. */
export async function follow<T extends { reading?: boolean }>(ask: (refresh?: boolean) => Promise<T>, got: (v: T) => void, alive: () => boolean, refresh = false): Promise<void> {
	let last = await ask(refresh);
	if (!alive()) return;
	got(last);
	void (async () => {
		for (let i = 0; last.reading && i < AGAIN_S.length; i++) {
			await new Promise((r) => setTimeout(r, AGAIN_S[i] * 1000));
			await tabShown();
			if (!alive()) return;
			try {
				last = await ask();
			} catch {
				continue; // the copy on screen stays
			}
			if (!alive()) return;
			got(last);
		}
		if (last.reading) got({ ...last, reading: false });
	})();
}

/** Said beside figures from an old copy, once the new reading failed; null for a reading that went well. */
export function oldCopyLine(v: { generatedAt: string; stale?: string } | null | undefined): string | null {
	if (!v?.stale) return null;
	const at = new Date(v.generatedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
	return `Relevé du ${at} : la dernière lecture n'a pas abouti.`;
}

/** The purchases that went through over the last 30 days, newest first (Umami's iap_result events). */
export async function purchases(refresh = false): Promise<Purchases> {
	try {
		const p = await call<Purchases>({ action: 'purchases', refresh });
		try {
			localStorage.setItem(PURCHASES_KEPT, JSON.stringify(p));
		} catch { /* full or private */ }
		return p;
	} catch (e) {
		// Another account on this computer, or no session: not the studio's figures (they stayed on screen until 27-12-2026).
		if (e instanceof StatsError && e.status === 403) forgetFigures();
		if (e instanceof StatsError && (e.status === 401 || e.status === 403)) throw e;
		// A failed read keeps the last good list, said stale, rather than counting the apps' purchases as nothing.
		let kept: Purchases | null = null;
		try {
			kept = JSON.parse(localStorage.getItem(PURCHASES_KEPT) ?? 'null') as Purchases | null;
		} catch { /* unreadable */ }
		if (!kept?.purchases) throw e;
		return { ...kept, stale: e instanceof Error ? e.message : String(e) };
	}
}
const PURCHASES_KEPT = 'stats-admin-purchases';

/** Drops the figures kept in this browser: at sign-out, or once another account asks. */
export function forgetFigures(): void {
	try {
		localStorage.removeItem(PURCHASES_KEPT);
	} catch { /* private mode: nothing was kept */ }
}

/** The apps' paid products by the short id their iap_result events carry, with the catalogue price in France
 *  (the apps' Shop catalogues and docs/store.md), not what the buyer paid in their own currency. */
export const PRODUCTS: Record<string, { name: string; price: string }> = {
	hearts: { name: 'Cœurs illimités', price: '6,99 €' },
	coins1: { name: '2 000 pièces', price: '1,99 €' },
	coins2: { name: '6 000 pièces', price: '4,99 €' },
	coins3: { name: '15 000 pièces', price: '9,99 €' },
	coins_s: { name: '1 000 pièces', price: '0,99 €' },
	coins_m: { name: '3 000 pièces', price: '2,49 €' },
	coins_l: { name: '8 000 pièces', price: '4,99 €' },
	no_ads: { name: 'Sans publicité', price: '2,99 €' },
	full: { name: "L'aventure complète", price: '4,99 € (3,99 € au lancement)' },
	wardrobe: { name: 'Le grand dressing', price: '1,99 €' },
	premium: { name: 'Premium (Pétanque Scan)', price: '9,99 €' },
};

// Google's sales report gives the product's id in the store, its game's prefix included: the names that differ from
// the short ids above. coins500 gives 1 000 coins: the packs were doubled, their ids could not change.
const PLAY_IDS: Record<string, string> = { coins500: 'coins_s', coins1500: 'coins_m', coins4000: 'coins_l', noads: 'no_ads', premium_lifetime: 'premium' };

/** A product's name, from its short id or its id in Google Play; an unknown one keeps its id, without the prefix. */
export function productName(item: string): string {
	const id = item.replace(/^com\.ludivenstudio\.[a-z]+\./, '');
	const short = Object.hasOwn(PLAY_IDS, id) ? PLAY_IDS[id] : id;
	return Object.hasOwn(PRODUCTS, short) ? PRODUCTS[short].name : id;
}

export const STORES: Record<string, string> = { play: 'Google Play', appstore: 'App Store' };

export const KINDS: Record<PurchaseKind, string> = {
	real: 'réel', unchecked: 'réel (non vérifié)', tester: 'testeur', promo: 'promo', dev: 'simulé', beta: 'simulé (bêta)',
};
/** The kinds the page counts and shows by default. */
export const COUNTED_KINDS: readonly PurchaseKind[] = ['real', 'unchecked'];

/** Google Play's orders of the last 30 days with their real price (the Play Console's sales reports). */
export function playOrders(refresh = false): Promise<PlayOrders> {
	return call<PlayOrders>({ action: 'orders', refresh });
}

/** Who is in each app right now (app-presence for the apps that beat it, else Umami's active visitors), cached a minute. */
export function live(refresh = false): Promise<Live> {
	return call<Live>({ action: 'live', refresh });
}

/** The studio board of /admin/versions/. */
/** Read-only: may the Play reports' service account list and read the install reports? */
export function installsProbe(): Promise<InstallsProbe> {
	return call<InstallsProbe>({ action: 'installs-probe' });
}

/** The studio's limits, from the night's reading (404 before the first one). */
export function quotas(): Promise<Quotas> {
	return call<Quotas>({ action: 'quotas' });
}

export function board(): Promise<Board> {
	return call<Board>({ action: 'board' });
}

/** The ad revenue of /admin/revenus/ (LevelPlay), cached 10 minutes unless refresh. */
export function revenue(refresh = false): Promise<Revenue> {
	return call<Revenue>({ action: 'revenue', refresh });
}

/** The App Store's in-app sales of the last 30 days and this month (App Store Connect's Sales reports). */
export function appStore(refresh = false): Promise<AppStoreSales> {
	return call<AppStoreSales>({ action: 'appstore', refresh });
}

/** The stores' ratings and reviews of the studio's apps (iTunes lookup and the Play Console's exports), cached an hour. */
/** The paid campaigns per day: visits from each ad, store taps, spend (/admin/campagnes/). */
export function campaigns(refresh = false): Promise<Campaigns> {
	return call<Campaigns>({ action: 'campaigns', refresh });
}

export function reviews(refresh = false): Promise<Reviews> {
	return call<Reviews>({ action: 'reviews', refresh });
}

/** The apps in the App Store's charts and both stores' searches, read every two hours at most, with their history. */
export function ranks(refresh = false): Promise<Ranks> {
	return call<Ranks>({ action: 'ranks', refresh });
}

/** The last reading of the ranks, whatever its age, without reading the stores (404 before the first one). */
export function ranksPeek(): Promise<Ranks> {
	return call<Ranks>({ action: 'ranks', peek: true });
}

/** One app's extra figures for /admin/projet/ (its Umami website id), cached 10 minutes unless refresh. */
export function projectStats(site: string, refresh = false): Promise<ProjectStats> {
	return call<ProjectStats>({ action: 'project', site, refresh });
}

/** One app's store builds per version over the last `days` (VERSION_DAYS), cached 10 minutes unless refresh. */
export function versionsInUse(site: string, days: number, refresh = false): Promise<VersionFigures> {
	return call<VersionFigures>({ action: 'versions', site, days, refresh });
}

/** One app's `active` events per day and platform (its Umami website id), cached 10 minutes unless refresh. */
export function retention(site: string, refresh = false): Promise<RetentionDays> {
	return call<RetentionDays>({ action: 'retention', site, refresh });
}

/** A month that is over (YYYY-MM), read once and kept (/admin/mois/). `peek`: what is kept so far, without reading anything;
 *  `stop`: the reading ends after its question, until `go`. */
export function monthFigures(month: string, how?: 'peek' | 'stop' | 'go'): Promise<MonthFigures> {
	return call<MonthFigures>({ action: 'month', month, ...(how && { [how]: true }) });
}

/** Pétanque Game's league levels over `days` (LEAGUE_PERIODS, 0: everything), cached an hour unless refresh. */
export function leagues(site: string, days: number, refresh = false): Promise<LeagueFigures> {
	return call<LeagueFigures>({ action: 'leagues', site, days, refresh });
}

/** Each project's figures from the database (counts only), cached 5 minutes unless refresh. */
export function dbFigures(refresh = false): Promise<DbFigures> {
	return call<DbFigures>({ action: 'db', refresh });
}

/** The ECB's euro reference rates of the day. */
export function rates(): Promise<Rates> {
	return call<Rates>({ action: 'rates' });
}

const AGAIN_AFTER_MS = 1_500;
/** Past this wait, a cut call is not tried again: the last copy comes at once. */
const LONG_WAIT_MS = 20_000;

/** A call the platform cut is asked once more, then the function's last copy is taken; without one, the first failure stands. */
async function call<T>(payload: Record<string, unknown>): Promise<T> {
	const from = Date.now();
	try {
		return await ask<T>(payload);
	} catch (first) {
		if (!wasCut(first)) throw first;
		if (Date.now() - from < LONG_WAIT_MS) {
			await new Promise((r) => setTimeout(r, AGAIN_AFTER_MS));
			try {
				return await ask<T>(payload);
			} catch (second) {
				if (!wasCut(second)) throw second;
			}
		}
		const same = { ...payload, last: true };
		delete (same as { refresh?: unknown }).refresh;
		// Another account or a session past its time stays refused: `purchases` then shows nothing it kept.
		return ask<T>(same).catch((last) => { throw last instanceof StatsError && (last.status === 401 || last.status === 403) ? last : first; });
	}
}

/** Cut on its way: the platform's own 5xx, which carry no `error` of the function's (or no CORS header, seen as a
 *  network error), a sign-in check that did not answer, a worker at its end. The function's own refusals are final. */
function wasCut(e: unknown): boolean {
	if (!(e instanceof StatsError)) return false;
	return e.status === 0 || (e.status >= 500 && /^(HTTP \d+$|auth not reachable|busy)/.test(e.message));
}

/** A function's worker ends at 150 s: past that, nothing will come on this line. */
const NO_ANSWER_MS = 170_000;

async function ask<T>(payload: Record<string, unknown>): Promise<T> {
	const session = STATS_LOCAL ? null : await currentSession();
	const token = STATS_LOCAL ? 'local-dev' : session?.access_token;
	if (!token) throw new StatsError(401, 'not signed in');
	let res: Response, body;
	const line = new AbortController(), timer = setTimeout(() => line.abort(), NO_ANSWER_MS);
	try {
		res = await fetch(STATS_URL, {
			method: 'POST',
			signal: line.signal,
			headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
			body: JSON.stringify(payload),
		});
		body = await res.json().catch((e) => {
			if (line.signal.aborted) throw e;
			return {};
		});
	} catch {
		throw new StatsError(0, 'network error');
	} finally {
		clearTimeout(timer);
	}
	if (!res.ok) throw new StatsError(res.status, body.error ?? `HTTP ${res.status}`, session ? `${accountLabel(session)}, identifiant ${session.user.id}` : '', String(body.detail ?? ''));
	return body as T;
}

/** A 502 that is the sign-in's: the source the page asked for was never reached. */
export const signInDown = (e: unknown): boolean => e instanceof StatsError && e.status === 502 && /auth/i.test(e.message);

/** Which service a 502 is about, from the function's own error text. */
export function unanswered(message: string): string {
	if (/umami/i.test(message)) return "Umami n'a pas répondu (serveur de statistiques ou identifiants du compte « dashboard »).";
	if (/levelplay/i.test(message)) return "LevelPlay n'a pas répondu ou a refusé les clés.";
	if (/google play/i.test(message)) return "Google Play n'a pas répondu.";
	if (/app store/i.test(message)) return "App Store Connect n'a pas répondu.";
	if (/ecb/i.test(message)) return "La BCE n'a pas donné ses taux de change.";
	if (/stores/i.test(message)) return "Les stores n'ont pas répondu.";
	if (/auth/i.test(message)) return "La connexion n'a pas pu être vérifiée : réessaie dans un moment.";
	if (/quotas/i.test(message)) return "Le relevé des quotas n'est pas lisible.";
	if (/board/i.test(message)) return "Le tableau des versions n'est pas lisible.";
	return "Un service n'a pas répondu : réessaie dans un moment.";
}

/** A studio account deleted from an app comes back under a new id, which the admin does not know. */
export const REMADE = "Compte supprimé puis recréé ? Donne ce nouvel identifiant à la session du site : elle te rend l'accès.";

const KEY_NAMES = [['appstore', "de l'App Store"], ['orders', 'de Google Play'], ['revenue', 'de LevelPlay']];
/** The error in French for the page. */
export function statsMessage(e: unknown): string {
	const err = e instanceof StatsError ? e : new StatsError(0, String(e));
	if (err.status === 401) return 'Ta session a expiré : déconnecte-toi puis reconnecte-toi.';
	if (err.status === 403) return `Ce compte n'a pas accès au tableau de bord${err.who ? ` (${err.who})` : ''}.${err.who ? ` ${REMADE}` : ''}`;
	if (err.status >= 500 && /^HTTP \d+$/.test(err.message)) return 'La lecture a été coupée par le serveur : réessaie dans un moment.';
	if (/^busy/.test(err.message)) return 'Le serveur est occupé : réessaie dans un moment.';
	const unset = err.status === 503 && KEY_NAMES.find(([k]) => err.message === `${k} not configured`);
	if (unset) return `La clé ${unset[1]} n'est pas posée sur le serveur.`;
	if (err.status === 503) return "Le tableau de bord n'est pas encore installé (fonction stats-admin ou ses secrets).";
	const refusedKey = /^App Store Connect: (40[13])\b/.exec(err.detail)?.[1];
	if (err.status === 502 && refusedKey) return `Apple a refusé la clé de l'App Store (${refusedKey}).`;
	if (err.status === 502) return unanswered(err.message);
	if (err.status === 404) return "La fonction stats-admin n'est pas encore déployée.";
	if (err.status === 0) return 'Le serveur ne répond pas.';
	return `Refusé : ${err.message}`;
}

/** Totals over every app, for the tiles of /admin/. */
export function totals(o: Overview): { visitors7: number; apps: number; taps28: number; shows28: number } {
	let visitors7 = 0, taps28 = 0, shows28 = 0;
	for (const a of o.apps) {
		visitors7 += a.periods.d7?.visitors ?? 0;
		for (const r of a.ads ?? []) {
			taps28 += r.tap;
			shows28 += r.show;
		}
	}
	return { visitors7, apps: o.apps.length, taps28, shows28 };
}
