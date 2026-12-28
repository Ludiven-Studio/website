// Who an admin function lets in, shared by stats-admin and promo-admin: Raphaël's account only.

const mail = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/** Raphaël's account, once Supabase vouched for it: its id, or the Google address Google itself verified, which an account
 *  deleted and made again keeps. Never user_metadata nor the account's own address: anybody writes those. */
export function isAdminUser(user, { id, email }) {
	if (!user) return false;
	if (id?.trim() && user.id === id) return true;
	const own = mail(email);
	return !!own && Array.isArray(user.identities)
		&& user.identities.some((i) => i?.provider === 'google' && i.identity_data?.email_verified === true && mail(i.identity_data.email) === own);
}

/** A cheap look at the session token before asking Supabase: off Supabase's gateway, anyone can reach the function,
 *  and each token sent to auth is one call. 'check' only for a well-formed JWT with the admin's id or address, not expired; isAdminUser then decides. */
export function adminJwtLook(jwt, { id, email }, nowMs) {
	const parts = String(jwt ?? '').split('.');
	if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return 'other';
	let claims;
	try {
		claims = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
	} catch {
		return 'other';
	}
	if (!(id && claims?.sub === id) && !(mail(email) && mail(claims?.email) === mail(email))) return 'other';
	return typeof claims.exp === 'number' && claims.exp * 1000 > nowMs ? 'check' : 'expired';
}

/** What a failed getUser means: 401 for a token Supabase refused (400, 401, 403), so the page asks to sign in
 *  again; 502 for anything else (a 429, a 5xx, no status): the server did not answer. */
export function authStatus(error) {
	const s = Number(error?.status);
	return s === 400 || s === 401 || s === 403 ? 401 : 502;
}
