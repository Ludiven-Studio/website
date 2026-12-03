// app-save's handler (index.ts serves it), apart so its tests run on a fake database. See index.ts for the actions.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { MOST_STAR_CHESTS, mergeStars } from './stars.ts';
import { isDevice, landed, mergeWrites, parisDay, priceGrants } from './grants.ts';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const bad = (reason: string, status = 400): Response => json({ error: reason }, status);

// Nino Rush keeps no score anyone else sees: its copy is stored as sent.
export const APPS = new Set(['dragonsgems', 'ninorush']);
// The apps with a purchase ledger and per-phone write numbers.
const LEDGER = new Set(['dragonsgems']);
const MAX_BYTES = 64 * 1024;

type Deps = {
	db: SupabaseClient;
	authUid: (req: Request) => Promise<string | null>;
	deleteAccount: (uid: string, body: Record<string, unknown>) => Promise<unknown>;
	now?: () => number;
};

/**
 * Dragon's Gems: an impossible copy is brought back within reach instead of refused, so a phone that hit a
 * bound does not retry forever. Fields it does not know are left as sent.
 */
async function boundDragonsGems(db: SupabaseClient, data: Record<string, unknown>, stored: unknown, now: number): Promise<Record<string, unknown>> {
	const int = (v: unknown, lo: number, hi: number): number =>
		Math.min(hi, Math.max(lo, typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : lo));
	const out = { ...data };
	const clamp = (key: string, lo: number, hi: number): void => {
		if (key in out) out[key] = int(out[key], lo, hi);
	};
	const before = stored && typeof stored === 'object' ? stored as Record<string, unknown> : {};
	// Each level keeps its best of the copy this put replaces and the one sent (_shared/stars.ts).
	if ('Stars' in out || before.Stars !== undefined) out.Stars = mergeStars(before.Stars, out.Stars);
	// The ledger's coins already in the balance: a version that does not know the field keeps the stored one.
	if (!('Granted' in out) && 'Granted' in before) out.Granted = before.Granted;
	clamp('Granted', 0, 10_000_000);
	clamp('Hoard', 0, 10_000_000);
	clamp('Played', 0, 1_000_000);
	const { data: games } = await db.from('games').select('id, max_score').in('id', ['eclats-inf', 'eclats-sommet']);
	const ceiling = (id: string): number => games?.find((g) => g.id === id)?.max_score ?? 10_000_000;
	clamp('EndlessBest', 0, ceiling('eclats-inf'));
	clamp('SummitBest', 0, ceiling('eclats-sommet'));
	for (const key of ['Cave', 'PerleCave']) clamp(key, 0, 23); // 20 treasures and 3 wonders
	for (const key of ['CaveFound', 'PerleCaveFound']) clamp(key, 0, 100);
	clamp('StarChests', 0, MOST_STAR_CHESTS);
	clamp('GiftStreak', 0, 7);
	clamp('GiftDay', 0, Math.floor(now / 86_400_000) + 1);
	if ('DailyPlayed' in out) {
		const d = out.DailyPlayed;
		out.DailyPlayed = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= parisDay(now, 1) ? d : '';
	}
	return out;
}

async function read(db: SupabaseClient, uid: string, app: string) {
	const { data: row, error } = await db.from('app_saves').select('data, version, writes')
		.eq('user_id', uid).eq('app', app).maybeSingle();
	if (error) throw error;
	return { data: (row?.data ?? null) as unknown, version: (row?.version ?? 0) as number, writes: (row?.writes ?? {}) as unknown };
}

/** The ledger's answer for this account: app_grant with no rows only reads the totals. */
async function ledger(db: SupabaseClient, uid: string, app: string, device: string | null, rows: unknown[]) {
	const { data, error } = await db.rpc('app_grant', { p_user: uid, p_app: app, p_device: device, p_rows: rows });
	if (error) throw error;
	const r = (data ?? {}) as Record<string, unknown>;
	return {
		taken: [...((r.added ?? []) as string[]), ...((r.known ?? []) as string[])],
		refused: (r.refused ?? []) as string[],
		coins: Number(r.coins ?? 0),
		hearts: r.hearts === true,
	};
}

export function appSaveHandler({ db, authUid, deleteAccount, now = Date.now }: Deps) {
	return async (req: Request): Promise<Response> => {
		if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
		if (req.method !== 'POST') return bad('method not allowed', 405);

		let body: Record<string, unknown>;
		try { body = await req.json(); } catch { return bad('invalid JSON body'); }
		if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('invalid JSON body');

		const uid = await authUid(req);
		if (!uid) return bad('sign in first', 401);
		const action = String(body.action ?? '');
		const app = String(body.app ?? '');
		if (action !== 'delete_account' && !APPS.has(app)) return bad('unknown app');
		const ledgerApp = LEDGER.has(app);

		try {
			switch (action) {
				case 'get': {
					const { data, version, writes } = await read(db, uid, app);
					if (!ledgerApp) return json({ data, version });
					// `landed`: whether a write whose answer was lost reached the server (the phone sends its device and seq).
					const { coins, hearts } = await ledger(db, uid, app, null, []);
					return json({ data, version, coins, hearts, landed: landed(writes, body.device, body.seq) });
				}

				case 'put': {
					const data = body.data;
					const base = body.base;
					if (typeof data !== 'object' || data === null || Array.isArray(data)) return bad('data must be an object');
					if (!Number.isInteger(base) || (base as number) < 0) return bad('base must be a version');
					if (new TextEncoder().encode(JSON.stringify(data)).length > MAX_BYTES) return bad('data too large', 413);
					// The copy this put replaces: a put over another version gets 409 below anyway.
					const stored = app === 'dragonsgems' && base !== 0 ? await read(db, uid, app) : null;
					const at = stored && stored.version === base ? stored : null;
					const copy = app === 'dragonsgems'
						? await boundDragonsGems(db, data as Record<string, unknown>, at?.data ?? null, now())
						: data;
					const version = (base as number) + 1;
					const updated_at = new Date(now()).toISOString();
					// Written in the same guarded statement as the copy: two phones never race on it.
					const extra = ledgerApp ? { writes: mergeWrites(at?.writes, body.device, body.seq, now()) } : {};
					if (base === 0) {
						const { error } = await db.from('app_saves').insert({ user_id: uid, app, data: copy, version, updated_at, ...extra });
						if (!error) return json({ version });
						// 23505: another phone saved first.
						if (error.code !== '23505') throw error;
					} else {
						const { data: rows, error } = await db.from('app_saves').update({ data: copy, version, updated_at, ...extra })
							.eq('user_id', uid).eq('app', app).eq('version', base).select('version');
						if (error) throw error;
						if (rows?.length) return json({ version });
					}
					const cloud = await read(db, uid, app);
					if (!ledgerApp) return json({ data: cloud.data, version: cloud.version }, 409);
					const { coins, hearts } = await ledger(db, uid, app, null, []);
					return json({ data: cloud.data, version: cloud.version, coins, hearts }, 409);
				}

				case 'grant': {
					if (!ledgerApp) return bad(`unknown action '${action}'`);
					const priced = priceGrants(body.grants, now());
					if (!priced) return bad('grants must be a list of 50 at most');
					const device = isDevice(body.device) ? body.device : null;
					const r = await ledger(db, uid, app, device, priced.rows);
					return json({ taken: r.taken, refused: [...r.refused, ...priced.refused], coins: r.coins, hearts: r.hearts });
				}

				case 'delete_account':
					return json({ ok: true, apple: await deleteAccount(uid, body) });

				default:
					return bad(`unknown action '${action}'`);
			}
		} catch (e) {
			console.error(action, e);
			return bad('server error', 500);
		}
	};
}
