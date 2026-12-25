import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOrSay } from './netFetch';

const page = (lang: string): void => { vi.stubGlobal('document', { documentElement: { lang } }); };

describe('fetchOrSay', () => {
	afterEach(() => vi.unstubAllGlobals());

	it("says a lost connection in the page's language, never the browser's words", async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
		page('fr');
		await expect(fetchOrSay('/x')).rejects.toThrow('Pas de connexion');
		page('en-GB');
		await expect(fetchOrSay('/x')).rejects.toThrow('No connection');
	});

	it('hands an answer back untouched, a refusal included', async () => {
		const answer = new Response('{}', { status: 409 });
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer));
		await expect(fetchOrSay('/x')).resolves.toBe(answer);
	});
});
