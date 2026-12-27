import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2.117.0';

/** The signed-in account, or null: no token, or one the sign-in service refuses. The anon key is a JWT too, with no user
 *  in it. Throws when the service does not answer (429, 5xx, the network): told « sign in first », the app would refresh a
 *  good session, then ask the player to sign in again. */
export async function authUid(db: SupabaseClient, req: Request): Promise<string | null> {
	const h = req.headers.get('Authorization') ?? '';
	const jwt = h.startsWith('Bearer ') ? h.slice(7) : '';
	if (!jwt) return null;
	const { data, error } = await db.auth.getUser(jwt);
	if (error && ![400, 401, 403].includes(Number(error.status))) throw error;
	return data.user?.id ?? null;
}
