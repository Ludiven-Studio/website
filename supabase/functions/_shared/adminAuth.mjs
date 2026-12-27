// Who an admin function lets in, shared by stats-admin and promo-admin: Raphaël's account only.

/** A cheap look at the session token before asking Supabase: off Supabase's gateway, anyone can reach the function,
 *  and each token sent to auth is one call. 'check' only for a well-formed JWT of the admin, not expired. */
export function adminJwtLook(jwt, adminId, nowMs) {
	const parts = String(jwt ?? '').split('.');
	if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return 'other';
	let claims;
	try {
		claims = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
	} catch {
		return 'other';
	}
	if (!adminId || claims?.sub !== adminId) return 'other';
	return typeof claims.exp === 'number' && claims.exp * 1000 > nowMs ? 'check' : 'expired';
}

/** What a failed getUser means: 401 for a token Supabase refused (400, 401, 403), so the page asks to sign in
 *  again; 502 for anything else (a 429, a 5xx, no status): the server did not answer. */
export function authStatus(error) {
	const s = Number(error?.status);
	return s === 400 || s === 401 || s === 403 ? 401 : 502;
}
