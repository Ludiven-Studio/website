// Client for the `courses` Edge Function (grocery lists). All reads/writes go
// through the function (service_role); the space uuid in the URL is the shared
// secret. Live sync between the two devices is handled separately in
// src/games/courses/net.ts (Supabase Realtime broadcast).

import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../data/site';
import { fetchOrSay } from './netFetch';

export interface CourseItem {
	id: string;
	label: string;
	qty: string | null;
	checked: boolean;
	sort: number;
	category_id: string | null; // null = the "Sans catégorie" bucket
	created_at: string;
}

/** A store aisle. Belongs to the space, not the list, so the walking order
 *  survives "new list". `sort` IS that walking order. */
export interface Category {
	id: string;
	name: string;
	sort: number;
}

export interface HistoryEntry {
	id: string;
	title: string;
	created_at: string;
	archived_at: string;
	count: number;
}

export interface Snapshot {
	spaceId: string;
	categories: Category[];
	active: { id: string; title: string; items: CourseItem[] };
	history: HistoryEntry[];
}

export const coursesEnabled = (): boolean => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
	const res = await fetchOrSay(`${SUPABASE_URL}/functions/v1/courses`, {
		method: 'POST',
		headers: {
			apikey: SUPABASE_ANON_KEY,
			Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({ action, ...payload }),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
	return data as T;
}

export const createSpace = (): Promise<Snapshot> => call('create_space');
export const getSpace = (spaceId: string): Promise<Snapshot> => call('get_space', { spaceId });
export const getList = (spaceId: string, listId: string): Promise<{ id: string; title: string; created_at: string; items: CourseItem[] }> =>
	call('get_list', { spaceId, listId });
/** Leave `categoryId` undefined to let the space file the item where that label
 *  went last time; pass null to force "Sans catégorie". JSON.stringify drops an
 *  undefined value, so the key is absent from the body and the server takes the
 *  remembered-category branch — passing null would instead ERASE that memory. */
export const addItem = (spaceId: string, label: string, qty?: string, categoryId?: string | null): Promise<{ item: CourseItem }> =>
	call('add_item', { spaceId, label, qty, categoryId });
export const updateItem = (spaceId: string, itemId: string, patch: { checked?: boolean; label?: string; qty?: string; categoryId?: string | null }): Promise<{ item: CourseItem }> =>
	call('update_item', { spaceId, itemId, ...patch });

/** Commit a drag: `orderedIds` is the target aisle's full new order. Also moves
 *  items into `categoryId` when they came from another aisle. */
export const reorderItems = (spaceId: string, categoryId: string | null, orderedIds: string[]): Promise<{ ok: true }> =>
	call('reorder_items', { spaceId, categoryId, orderedIds });

export const addCategory = (spaceId: string, name: string): Promise<{ category: Category }> =>
	call('add_category', { spaceId, name });
export const renameCategory = (spaceId: string, categoryId: string, name: string): Promise<{ ok: true }> =>
	call('rename_category', { spaceId, categoryId, name });
export const deleteCategory = (spaceId: string, categoryId: string): Promise<{ ok: true }> =>
	call('delete_category', { spaceId, categoryId });
export const reorderCategories = (spaceId: string, orderedIds: string[]): Promise<{ ok: true }> =>
	call('reorder_categories', { spaceId, orderedIds });
export const deleteItem = (spaceId: string, itemId: string): Promise<{ ok: true }> =>
	call('delete_item', { spaceId, itemId });
export const clearChecked = (spaceId: string, listId: string): Promise<{ ok: true }> =>
	call('clear_checked', { spaceId, listId });
export const renameList = (spaceId: string, listId: string, title: string): Promise<{ ok: true }> =>
	call('rename_list', { spaceId, listId, title });
export const newList = (spaceId: string, title = ''): Promise<Snapshot> =>
	call('new_list', { spaceId, title });
export const reuseList = (spaceId: string, sourceListId: string, title = ''): Promise<Snapshot> =>
	call('reuse_list', { spaceId, sourceListId, title });

// ---- Email recovery ----
// Not a login: an email is a channel to get the space links mailed back when a
// device's localStorage recents are gone. link_spaces attaches spaces the caller
// already holds; request_lists mails whatever is linked (always neutral).

/** `sent` is false when the throttle swallowed the mail — the link is saved
 *  either way, so the UI must not promise an email that is not coming. */
export const linkSpaces = (email: string, spaceIds: string[]): Promise<{ ok: true; sent: boolean }> =>
	call('link_spaces', { email, spaceIds });
export const requestLists = (email: string): Promise<{ ok: true }> =>
	call('request_lists', { email });

// ---- Admin dashboard ----

/** One row of the operator view: a space and how busy its active list is. */
export interface AdminSpace {
	id: string;
	title: string;
	activeListId: string | null;
	items: number;
	checked: number;
	archived: number;
	created_at: string;
	lastActivity: string;
}

/** The key is never stored in the bundle: it is typed (or carried in ?k=) and
 *  only ever checked inside the Edge Function. */
export const adminList = (adminKey: string): Promise<{ spaces: AdminSpace[] }> =>
	call('admin_list', { adminKey });
export const adminDeleteSpace = (adminKey: string, targetSpaceId: string): Promise<{ ok: true }> =>
	call('admin_delete_space', { adminKey, targetSpaceId });

// ---- Recent spaces (so a returning device finds its list without the SMS) ----

const RECENT_KEY = 'ludiven-courses-spaces';

export interface RecentSpace { id: string; title: string; savedAt: number; }

export function recentSpaces(): RecentSpace[] {
	try {
		const raw = localStorage.getItem(RECENT_KEY);
		const v: unknown = JSON.parse(raw || '[]');
		return Array.isArray(v) ? v.filter((s): s is RecentSpace => typeof s?.id === 'string') : [];
	} catch {
		return [];
	}
}

export function rememberSpace(id: string, title = ''): void {
	try {
		const list = recentSpaces().filter((s) => s.id !== id);
		list.unshift({ id, title, savedAt: Date.now() });
		localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
	} catch {
		/* storage unavailable — ignore */
	}
}

export function forgetSpace(id: string): void {
	try {
		localStorage.setItem(RECENT_KEY, JSON.stringify(recentSpaces().filter((s) => s.id !== id)));
	} catch {
		/* ignore */
	}
}
