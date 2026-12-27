import { expect, it } from 'vitest';
import { AdminError, adminMessage } from './promoAdmin';

it('tells the ads editor whose refusal it is: the session, the account, the catalogue, the sign-in or GitHub', () => {
	const text = (status: number, message = '') => adminMessage(new AdminError(status, message), 'x@example.com, identifiant 1');
	expect(text(401)).toContain('session a expiré');
	expect(text(403)).toContain('(x@example.com, identifiant 1)');
	expect(text(409)).toContain('a changé entre-temps');
	expect(text(502, 'auth not reachable')).toContain("n'a pas pu être vérifiée");
	expect(text(502, 'GitHub PATCH /git/refs/heads/main: 401')).toContain('GitHub');
	expect(text(0)).toBe('Le serveur ne répond pas.');
	for (const s of [401, 409, 502, 0]) expect(text(s)).not.toContain("n'a pas accès");
});
