export function adminJwtLook(jwt: string | null | undefined, adminId: string | undefined, nowMs: number): 'check' | 'expired' | 'other';
export function authStatus(error: unknown): 401 | 502;
