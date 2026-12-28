/** PROMO_ADMIN_USER_ID and PROMO_ADMIN_EMAIL: either is enough. */
export interface Admin { id?: string; email?: string }
export function isAdminUser(user: unknown, admin: Admin): boolean;
export function adminJwtLook(jwt: string | null | undefined, admin: Admin, nowMs: number): 'check' | 'expired' | 'other';
export function authStatus(error: unknown): 401 | 502;
