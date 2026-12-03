// The purchase ledger's rules for Dragon's Gems: what each id is worth, set here and never by the phone, and each
// phone's last write. The amounts are the game's own (Shop.cs, Core/Daily.cs, Core/Bonus.cs); change them together.

import { MOST_LEVELS, MOST_STAR_CHESTS } from './stars.ts';

export const MAX_GRANTS = 50;
export const MAX_DEVICES = 10;

/** The coin packs by their store id. The unlimited hearts stay out of the ledger (Raphaël, 2026-12-03): the store
 *  restores them, and an order for them is refused here. */
export const PRODUCTS: Record<string, { coins: number; hearts: boolean }> = {
	'com.ludivenstudio.dragonsgems.coins1': { coins: 2000, hearts: false },
	'com.ludivenstudio.dragonsgems.coins2': { coins: 6000, hearts: false },
	'com.ludivenstudio.dragonsgems.coins3': { coins: 15000, hearts: false },
};

/** The gift of the day pays its step in a run (50, 75, 100, 150, 200, 250, 400): the phone says which, capped here. */
export const MOST_GIFT_COINS = 400;
export const GOAL_COINS = 150;
export const STAR_CHEST_COINS = 300;
export const MYSTERY_COINS = 25;

export type GrantRow = { grant_id: string; kind: 'purchase' | 'reward'; product: string | null; coins: number; hearts: boolean };

const ID = /^(iap:(google|apple):[A-Za-z0-9._:-]{1,150}|(gift|goal):\d{4}-\d{2}-\d{2}|chest:\d{1,4}|mystery:\d{1,5}-[1-3])$/;
const DEVICE = /^[A-Za-z0-9-]{8,64}$/;

export const isDevice = (v: unknown): v is string => typeof v === 'string' && DEVICE.test(v);

/** The Paris day `offset` days from `now`, as YYYY-MM-DD. */
export const parisDay = (now: number, offset = 0): string =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
		.format(new Date(now + offset * 86_400_000));

/** One id the phone sent, priced, or null when it is refused. */
function price(g: unknown, now: number): GrantRow | null {
	const o = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
	const id = o.id;
	if (typeof id !== 'string' || !ID.test(id)) return null;
	const kind = id.slice(0, id.indexOf(':'));
	const rest = id.slice(id.indexOf(':') + 1);
	if (kind === 'iap') {
		const product = o.product;
		if (typeof product !== 'string' || !Object.hasOwn(PRODUCTS, product)) return null;
		return { grant_id: id, kind: 'purchase', product, coins: PRODUCTS[product].coins, hearts: PRODUCTS[product].hearts };
	}
	const reward = (coins: number): GrantRow => ({ grant_id: id, kind: 'reward', product: null, coins, hearts: false });
	if (kind === 'gift' || kind === 'goal') {
		const day = new Date(`${rest}T12:00:00Z`);
		if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== rest || rest > parisDay(now, 1)) return null;
		if (kind === 'goal') return reward(GOAL_COINS);
		const c = typeof o.coins === 'number' && Number.isFinite(o.coins) ? Math.round(o.coins) : 0;
		return reward(Math.min(MOST_GIFT_COINS, Math.max(0, c)));
	}
	if (kind === 'chest') {
		const n = Number(rest);
		return n >= 1 && n <= MOST_STAR_CHESTS ? reward(STAR_CHEST_COINS) : null;
	}
	const level = Number(rest.split('-')[0]);
	return level >= 1 && level <= MOST_LEVELS ? reward(MYSTERY_COINS) : null;
}

/** The grants a call sent, priced: the rows for app_grant, and the ids refused before the database. null when the
 *  call itself is wrong (not a list, or more than MAX_GRANTS). */
export function priceGrants(list: unknown, now: number): { rows: GrantRow[]; refused: string[] } | null {
	if (!Array.isArray(list) || list.length > MAX_GRANTS) return null;
	const rows: GrantRow[] = [];
	const refused: string[] = [];
	for (const g of list) {
		const r = price(g, now);
		if (!r) {
			const id = (g as Record<string, unknown> | null)?.id;
			if (typeof id === 'string' && id.length <= 200) refused.push(id);
		} else if (!rows.some((x) => x.grant_id === r.grant_id)) rows.push(r);
	}
	return { rows, refused };
}

export type Writes = Record<string, { seq: number; at: number }>;

/** The writes column after a put from `device` numbered `seq`: never a smaller number, the MAX_DEVICES most recent
 *  phones. A put without both keeps it as stored, cleaned. */
export function mergeWrites(stored: unknown, device: unknown, seq: unknown, now: number): Writes {
	const out: Writes = {};
	if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
		for (const [d, w] of Object.entries(stored as Record<string, unknown>)) {
			const o = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
			if (isDevice(d) && Number.isSafeInteger(o.seq) && Number.isFinite(o.at)) out[d] = { seq: o.seq as number, at: o.at as number };
		}
	}
	if (isDevice(device) && Number.isSafeInteger(seq) && (seq as number) >= 0) {
		out[device] = { seq: Math.max(seq as number, out[device]?.seq ?? 0), at: now };
	}
	return Object.fromEntries(Object.entries(out).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_DEVICES));
}

/** Whether the write `seq` of `device` reached the server: the phone asks only while that write's answer is lost. */
export function landed(stored: unknown, device: unknown, seq: unknown): boolean {
	if (!isDevice(device) || !Number.isSafeInteger(seq)) return false;
	const w = mergeWrites(stored, null, null, 0)[device];
	return !!w && w.seq >= (seq as number);
}
