import { expect, it } from 'vitest';
import { UMAMI_AT_ONCE, umami } from '../../supabase/functions/_shared/statsAdmin.mjs';

const settle = () => new Promise((r) => setTimeout(r, 0));

it('asks Umami a few questions at a time about an app, and a slow app never holds another (30-12-2026)', async () => {
	const open: { path: string; end: (ok: boolean) => void }[] = [];
	const fetchFn = ((url: string) => new Promise<Response>((resolve) => {
		const path = new URL(url).pathname;
		open.push({ path, end: (ok) => resolve(ok ? Response.json({ path }) : new Response('', { status: 500 })) });
	})) as unknown as typeof fetch;
	const u = umami('https://stats.example', fetchFn);
	const slow = Array.from({ length: 6 }, (_, i) => u.get(`/websites/pg/${i}?a=1`).catch(() => 'failed'));
	const other = u.get('/websites/meet/0');
	await settle();
	expect(open.map((o) => o.path)).toEqual(['/api/websites/pg/0', '/api/websites/pg/1', '/api/websites/meet/0']);
	open[2].end(true);
	expect(await other).toEqual({ path: '/api/websites/meet/0' });
	// A question that fails gives its place too, and each one is asked once, in its order.
	open[0].end(false);
	open[1].end(true);
	for (let i = 3; i < 7; i++) {
		await settle();
		expect(open.length).toBeLessThanOrEqual(i + UMAMI_AT_ONCE);
		open[i].end(true);
	}
	expect(await Promise.all(slow)).toEqual(['failed', ...[1, 2, 3, 4, 5].map((i) => ({ path: `/api/websites/pg/${i}` }))]);
	expect(open).toHaveLength(7);
});
