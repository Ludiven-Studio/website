import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { status: number; body?: unknown; afterMs?: number } | 'cut';

/** The page's module on a played function: each answer in turn, and the payloads it got. */
async function page(answers: Answer[]) {
	vi.resetModules();
	vi.stubEnv('PUBLIC_STATS_ADMIN_URL', 'http://stats.test/');
	const asked: Record<string, unknown>[] = [];
	vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
		asked.push(JSON.parse(String(init.body)));
		const a = answers.shift();
		if (!a) throw new Error('asked once too often');
		if (a === 'cut') throw new TypeError('Failed to fetch');
		if (a.afterMs) await new Promise((r) => setTimeout(r, a.afterMs));
		return new Response(a.body === undefined ? '<html>' : JSON.stringify(a.body), { status: a.status });
	});
	return { ...(await import('./statsAdmin')), asked };
}
const settled = async <T,>(p: Promise<T>): Promise<T> => {
	p.catch(() => undefined);
	await vi.runAllTimersAsync();
	return p;
};

describe('a call the platform cut', () => {
	beforeEach(() => { vi.useFakeTimers(); });
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
	});

	it('is asked once more', async () => {
		for (const first of [{ status: 503, body: { code: 'BOOT_ERROR', message: 'x' } }, { status: 504 }, 'cut'] as Answer[]) {
			const p = await page([first, { status: 200, body: { apps: [1] } }]);
			expect(await settled(p.overview(true))).toEqual({ apps: [1] });
			expect(p.asked).toEqual([{ action: 'overview', refresh: true }, { action: 'overview', refresh: true }]);
		}
	});

	it('then gives the last copy', async () => {
		const p = await page([{ status: 546, body: { code: 'WORKER_LIMIT' } }, { status: 546 }, { status: 200, body: { apps: [], stale: 'yesterday' } }]);
		expect(await settled(p.projectStats('w1', true))).toEqual({ apps: [], stale: 'yesterday' });
		expect(p.asked[2]).toEqual({ action: 'project', site: 'w1', last: true });
	});

	it('goes straight to the last copy after a long wait', async () => {
		const p = await page([{ status: 504, afterMs: 150_000 }, { status: 200, body: { stale: 'x' } }]);
		expect(await settled(p.overview())).toEqual({ stale: 'x' });
		expect(p.asked.map((b) => b.last)).toEqual([undefined, true]);
	});

	it('says the first failure when there is no copy', async () => {
		const p = await page([{ status: 546, body: { code: 'WORKER_LIMIT' } }, 'cut', { status: 404, body: { error: 'no copy yet' } }]);
		await expect(settled(p.overview())).rejects.toMatchObject({ status: 546 });
		expect(p.asked).toHaveLength(3);
		for (const status of [500, 503, 504, 546]) expect(p.statsMessage(new p.StatsError(status, `HTTP ${status}`))).toMatch(/lecture a été coupée/);
		expect(p.statsMessage(new p.StatsError(503, 'busy, try again'))).toMatch(/occupé/);
		expect(p.statsMessage(new p.StatsError(503, 'not configured'))).toMatch(/pas encore installé/);
		expect(p.statsMessage(new p.StatsError(503, 'appstore not configured'))).toBe("La clé de l'App Store n'est pas posée sur le serveur.");
		const silent = 'App Store Connect did not answer';
		expect(p.statsMessage(new p.StatsError(502, silent, '', 'App Store Connect: 401'))).toMatch(/Apple a refusé la clé.*401/);
		expect(p.statsMessage(new p.StatsError(502, silent))).toMatch(/pas répondu/);
	});

	it('ends on a refusal of the account or the session, even on the last copy', async () => {
		for (const [status, error] of [[403, 'not allowed'], [401, 'session expired']] as const) {
			const p = await page(['cut', { status: 546 }, { status, body: { error } }]);
			await expect(settled(p.overview())).rejects.toMatchObject({ status, message: error });
		}
	});

	it('is not one the function answered itself', async () => {
		for (const [status, error] of [[502, 'Umami did not answer'], [503, 'not configured'], [403, 'not allowed'], [401, 'session expired'], [400, 'unknown action'], [404, 'no reading yet']] as const) {
			const p = await page([{ status, body: { error } }]);
			await expect(settled(p.overview())).rejects.toMatchObject({ status, message: error });
			expect(p.asked).toHaveLength(1);
		}
	});

	it('covers a sign-in check that failed for a moment, and a worker at its end', async () => {
		for (const [status, error] of [[502, 'auth not reachable'], [503, 'busy, try again']] as const) {
			const p = await page([{ status, body: { error } }, { status: 200, body: { ok: 1 } }]);
			expect(await settled(p.board())).toEqual({ ok: 1 });
		}
	});
});

describe('a refused account', () => {
	afterEach(() => {
		vi.doUnmock('./meetupAuth');
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
	});

	it('is named with its id, which an account made again must give', async () => {
		vi.resetModules();
		vi.stubEnv('PUBLIC_STATS_ADMIN_URL', '');
		const session = { access_token: 't', user: { id: 'new-id', email: 'x@example.com' } };
		vi.doMock('./meetupAuth', () => ({ currentSession: async () => session, accountLabel: (s: typeof session) => s.user.email }));
		const answers = [Response.json({ error: 'not allowed' }, { status: 403 }), Response.json({ error: 'session expired' }, { status: 401 })];
		vi.stubGlobal('fetch', async () => answers.shift());
		const { board, statsMessage } = await import('./statsAdmin');
		const said = async () => statsMessage(await board().catch((e: unknown) => e));
		expect(await said()).toMatch(/^Ce compte n'a pas accès au tableau de bord \(x@example\.com, identifiant new-id\)\. .*recréé/);
		expect(await said()).not.toContain('new-id');
		expect(statsMessage(new Error('x'))).not.toContain('identifiant');
	});
});
