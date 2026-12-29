import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { purchases } from './statsAdmin';

vi.mock('./meetupAuth', () => ({ currentSession: async () => ({ access_token: 'token', user: { id: 'u' } }), accountLabel: () => 'x@example.com' }));

const LIST = { generatedAt: '2026-12-27T06:00:00Z', from: '2026-11-27', purchases: [{ at: '2026-12-26T10:00:00Z', app: 'Pétanque Game' }], counted: 1, buyers: 1, errors: [] };
let kept: Map<string, string>;
let answer: () => Promise<Response>;

beforeEach(() => {
	kept = new Map();
	vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
	vi.stubGlobal('fetch', () => answer());
	answer = async () => Response.json(LIST);
});
afterEach(() => void vi.unstubAllGlobals());

it('shows the last good list of purchases, said stale, when the server fails', async () => {
	await purchases();
	answer = async () => Response.json({ error: 'Umami did not answer' }, { status: 502 });
	expect(await purchases()).toMatchObject({ counted: 1, stale: 'Umami did not answer' });
	answer = async () => { throw new TypeError('network'); };
	expect(await purchases()).toMatchObject({ counted: 1, stale: 'network error' });
});

it('never shows that list to another account on the same computer, and drops it (27-12-2026)', async () => {
	await purchases();
	answer = async () => Response.json({ error: 'not allowed' }, { status: 403 });
	await expect(purchases()).rejects.toMatchObject({ status: 403 });
	expect([...kept.keys()]).toEqual([]);

	answer = async () => Response.json(LIST);
	await purchases();
	let asked = 0;
	answer = async () => (++asked < 3 ? new Response('<html>', { status: 504 }) : Response.json({ error: 'not allowed' }, { status: 403 }));
	await expect(purchases()).rejects.toMatchObject({ status: 403 });
	expect([asked, ...kept.keys()]).toEqual([3]);
});

it('asks to sign in again when the session is over, without that list', async () => {
	await purchases();
	answer = async () => Response.json({ error: 'session expired' }, { status: 401 });
	await expect(purchases()).rejects.toMatchObject({ status: 401 });
});
