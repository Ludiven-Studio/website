// stats-admin — the studio dashboard's figures (/admin/stats/ and the tiles of /admin/), for Raphaël's account
// only: each app's visitors, purchases, sign-ins, house ads and retention, read from the self-hosted Umami with a
// view-only user, cached 10 minutes in admin_stats_cache; and the studio board of /admin/versions/ (studio_board,
// written by the studio's board.py); and the ad revenue of /admin/revenus/, read from the LevelPlay Reporting API
// and cached an hour in admin_stats_cache; and the Google Play orders of /admin/stats/, read from the Play Console's
// sales reports in Cloud Storage and cached an hour; and the stores' ratings and reviews of /admin/avis/ (the
// public iTunes lookup, and the Play Console's exports in the same bucket), cached 6 hours. The logic is in
// _shared/statsAdmin.mjs, _shared/playSales.mjs and _shared/storeReviews.mjs.
//
// Secrets: UMAMI_URL (https://stats.ludiven-studio.fr), UMAMI_USER and UMAMI_PASSWORD (the view-only
// « dashboard » user), PROMO_ADMIN_USER_ID (Raphaël's Supabase user id, the same as promo-admin),
// LEVELPLAY_SECRET_KEY and LEVELPLAY_REFRESH_TOKEN (LevelPlay, My Account), PLAY_REPORTS_KEY (the JSON key, or
// its base64, of a service account with only « View financial data » in the Play Console) and PLAY_REPORTS_BUCKET
// (pubsite_prod_…, Play Console → Download reports → Financial → Copy Cloud Storage URI); ASC_ISSUER_ID, ASC_KEY_ID,
// ASC_PRIVATE_KEY (the .p8's text) and ASC_VENDOR_NUMBER, an App Store Connect team key with the Sales role, for the
// App Store's in-app sales of /admin/revenus/ (_shared/appStoreSales.mjs, with the ECB's euro rates).
// The « live » action also reads app_presence (read only), counted as app-presence does: heard in the last 6 minutes,
// from the second beat. The « db » action counts rows of the apps' own tables (read only, never a row's content):
// cloud saves, Pétanque Meet's games (also per day, gameDays.mjs), contests and partner searches, Pétanque Game's shooting prizes; _shared's DB_FIGURES lists them.
// Deploy: supabase functions deploy stats-admin --project-ref mzrdfahmzllgbpudpsdi

import { createClient } from 'jsr:@supabase/supabase-js@2.117.0';
// @deno-types="../_shared/statsAdmin.d.mts"
import { PRESENCE_APPS, authStatus, adminJwtLook, statsHandler } from '../_shared/statsAdmin.mjs';
import type { BoardRow, DbFilter } from '../_shared/statsAdmin.d.mts';

const env = Deno.env.toObject();
const db = createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function isAdmin(req: Request): Promise<boolean> {
	const admin = env.PROMO_ADMIN_USER_ID;
	const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
	if (!admin || !jwt) return false;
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
	return answer.data.user.id === admin;
}

const cache = {
	async get(key: string) {
		const { data, error } = await db.from('admin_stats_cache').select('body, fetched_at').eq('key', key).maybeSingle();
		if (error || !data) return null;
		return { body: data.body as unknown, fetchedAt: data.fetched_at as string };
	},
	async put(key: string, body: unknown) {
		await db.from('admin_stats_cache').upsert({ key, body, fetched_at: new Date().toISOString() });
	},
};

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
};

Deno.serve(statsHandler({ env, isAdmin, cache, board, presence, tables }));
