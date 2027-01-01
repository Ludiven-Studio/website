// stats-admin — the studio dashboard's figures (/admin/stats/ and the tiles of /admin/), for Raphaël's account
// only: each app's visitors, purchases, sign-ins, house ads and retention (retention.mjs: the `active` event), Pétanque Game's league levels (leagues.mjs: bounds, counts only), read from the self-hosted Umami with a
// view-only user, cached 10 minutes in admin_stats_cache; and the studio board of /admin/versions/ (studio_board,
// written by the studio's board.py); and the ad revenue of /admin/revenus/, read from the LevelPlay Reporting API
// and cached 4 minutes in admin_stats_cache (the admin home asks every 5); and the Google Play orders of /admin/stats/, read from the Play Console's
// sales reports in Cloud Storage and cached an hour; and the stores' ratings and reviews of /admin/avis/ (the
// public iTunes lookup, and the Play Console's exports in the same bucket), cached an hour; and the apps' ranks in
// the App Store's charts and both stores' searches of /admin/classements/ (_shared/storeRanks.mjs), read every two
// hours at most, each day's last reading kept in store_ranks. « Actualiser » skips a cache at least a minute old. The logic is in
// _shared/statsAdmin.mjs, _shared/playSales.mjs and _shared/storeReviews.mjs.
//
// Optional: TOTALS_URL (https://stats.ludiven-studio.fr/fn/umami-totals) and TOTALS_KEY, the stats server's daily totals
// (ops umami-totals): without them every question goes to Umami.
// Secrets: UMAMI_URL (https://stats.ludiven-studio.fr), UMAMI_USER and UMAMI_PASSWORD (the view-only
// « dashboard » user), PROMO_ADMIN_USER_ID (Raphaël's Supabase user id, the same as promo-admin)
// and PROMO_ADMIN_EMAIL (his Google address, which still lets him in once his account was deleted and made again),
// LEVELPLAY_SECRET_KEY and LEVELPLAY_REFRESH_TOKEN (LevelPlay, My Account), PLAY_REPORTS_KEY (the JSON key, or
// its base64, of a service account with only « View financial data » in the Play Console) and PLAY_REPORTS_BUCKET
// (pubsite_prod_…, Play Console → Download reports → Financial → Copy Cloud Storage URI); ASC_ISSUER_ID, ASC_KEY_ID,
// ASC_PRIVATE_KEY (the .p8's text) and ASC_VENDOR_NUMBER, an App Store Connect team key with the Sales role, for the
// App Store's in-app sales of /admin/revenus/ (_shared/appStoreSales.mjs, with the ECB's euro rates).
// The « live » action also reads app_presence (read only), counted as app-presence does: heard in the last 6 minutes,
// from the second beat. The « db » action counts rows of the apps' own tables (read only, never a row's content):
// cloud saves, Pétanque Meet's games (also per day, gameDays.mjs), contests and partner searches, Pétanque Game's shooting prizes; _shared's DB_FIGURES lists them.
// The « month » action (months.mjs, /admin/mois/): a month that is over, read once from Umami and kept in admin_stats_cache.
// Deploy: supabase functions deploy stats-admin --project-ref mzrdfahmzllgbpudpsdi

import { createClient } from 'jsr:@supabase/supabase-js@2.117.0';
// @deno-types="../_shared/statsAdmin.d.mts"
import { PRESENCE_APPS, authStatus, adminJwtLook, isAdminUser, statsHandler, tableCache } from '../_shared/statsAdmin.mjs';
import type { BoardRow, DbFilter } from '../_shared/statsAdmin.d.mts';
import type { RankRow } from '../_shared/storeRanks.d.mts';

const env = Deno.env.toObject();
const db = createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function isAdmin(req: Request): Promise<boolean> {
	const admin = { id: env.PROMO_ADMIN_USER_ID, email: env.PROMO_ADMIN_EMAIL };
	const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
	if (!jwt) return false;
	const look = adminJwtLook(jwt, admin, Date.now());
	if (look === 'other') return false;
	if (look === 'expired') throw Object.assign(new Error('session expired'), { status: 401 });
	const fail = (status: number) => Object.assign(new Error(status === 401 ? 'session expired' : 'auth not reachable'), { status });
	let answer;
	try {
		answer = await createClient(env.SUPABASE_URL!, env.SUPABASE_ANON_KEY!).auth.getUser(jwt);
	} catch {
		throw fail(502);
	}
	if (answer.error) throw fail(authStatus(answer.error));
	if (!answer.data?.user) throw fail(401);
	return isAdminUser(answer.data.user, admin);
}

const cache = tableCache(db);

const board = {
	async list(): Promise<BoardRow[]> {
		const { data, error } = await db.from('studio_board').select('app, data, updated_at');
		if (error) throw new Error(error.message);
		return (data ?? []) as BoardRow[];
	},
};

// Counted by the database (a head request returns no rows), so PostgREST's row cap never cuts a count.
const presence = {
	async counts() {
		const since = new Date(Date.now() - 6 * 60_000).toISOString();
		return await Promise.all(Object.keys(PRESENCE_APPS).map(async (app) => {
			const { count, error } = await db.from('app_presence').select('*', { count: 'exact', head: true })
				.eq('app', app).gte('seen', since).gte('beats', 2);
			if (error) throw new Error(error.message);
			if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) throw new Error('no exact count');
			return { app, online: count };
		}));
	},
};

// deno-lint-ignore no-explicit-any
const filtered = (q: any, where: DbFilter[]) => where.reduce((x, [op, column, value]) => x[op](column, value), q);

const tables = {
	async count(table: string, where: DbFilter[]) {
		const { count, error } = await filtered(db.from(table).select('*', { count: 'exact', head: true }), where);
		if (error) throw new Error(error.message);
		return count ?? 0;
	},
	async sum(table: string, column: string, where: DbFilter[]) {
		// The exact count tells whether PostgREST's row cap cut the answer: a part is never summed as the whole.
		const { data, count, error } = await filtered(db.from(table).select(column, { count: 'exact' }), where);
		if (error) throw new Error(error.message);
		const rows = (data ?? []) as Record<string, unknown>[];
		if (typeof count !== 'number' || rows.length !== count) throw new Error(`${count} rows, ${rows.length} read: not summed`);
		return rows.reduce((n, r) => n + (Number(r[column]) || 0), 0);
	},
	async size() {
		const { data, error } = await db.rpc('db_size_bytes');
		if (error) throw new Error(error.message);
		return Number(data);
	},
};

// day_totals (the night's counts a day, kept for good): two months' lines and each count's first day.
const WHATS = ['accounts_new', 'accounts_deleted', 'rated_won', 'rated_void', 'async_begun', 'async_done'];
async function totals(from: string, to: string) {
	const { data, error } = await db.from('day_totals').select('day, what, n').gte('day', from).lte('day', to);
	if (error) throw new Error(error.message);
	const firsts = await Promise.all(WHATS.map(async (what) => {
		const first = await db.from('day_totals').select('day').eq('what', what).order('day').limit(1).maybeSingle();
		if (first.error) throw new Error(first.error.message);
		return [what, first.data?.day ?? null] as const;
	}));
	return { rows: (data ?? []) as { day: string; what: string; n: number }[], since: Object.fromEntries(firsts.filter(([, d]) => d)) as Record<string, string> };
}

// The ranks' history: a reading of the day replaces that day's rows (upsert), and rows older than 400 days go.
const ranks = {
	async save(rows: RankRow[]) {
		if (!rows.length) return;
		const { error } = await db.from('store_ranks').upsert(rows, { onConflict: 'day,app,store,list,country,scope' });
		if (error) throw new Error(error.message);
		await db.from('store_ranks').delete().lt('day', new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10));
	},
	async since(day: string): Promise<RankRow[]> {
		const out: RankRow[] = [];
		// Only the ranked rows go to the page (a gap in a curve is a day out of the list); PostgREST answers 1,000
		// rows at most: read in pages.
		for (let from = 0; ; from += 1000) {
			const { data, error } = await db.from('store_ranks').select('day, app, store, list, country, scope, rank')
				.gte('day', day).not('rank', 'is', null).order('day').order('app').order('store').order('list').order('country').order('scope').range(from, from + 999);
			if (error) throw new Error(error.message);
			out.push(...((data ?? []) as RankRow[]));
			if (!data || data.length < 1000) return out;
		}
	},
};

// The overview's apps still running when it answers finish in the background, for the next call.
const runtime = (globalThis as { EdgeRuntime?: { waitUntil(work: Promise<unknown>): void } }).EdgeRuntime;
const defer = (work: Promise<unknown>) => runtime?.waitUntil(work);

const handle = statsHandler({ env, isAdmin, cache, board, presence, tables, totals, ranks, defer, log: (line: string) => console.log(line) });
// A worker the platform stops (time, processor, memory) says which actions it took with it: names only.
addEventListener('beforeunload', (e) => {
	const lost = handle.running();
	const why = String((e as CustomEvent<{ reason?: string }>).detail?.reason ?? 'unknown').replace(/[^A-Za-z_-]/g, '').slice(0, 30);
	if (lost.length) console.log(`stats-admin stopped ${why}: ${lost.join(' ')}`);
});
Deno.serve(handle);
