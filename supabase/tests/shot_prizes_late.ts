// The shooting challenge's day closed by a call come after midnight: its prizes must reach the public file the phones read,
// not only the table (Codex's review, 27/12). functions/shot-prizes/index.ts as it is, Supabase and Unity played here.
//   deno run -A --no-lock --node-modules-dir=none supabase/tests/shot_prizes_late.ts
const DAY = 24 * 3600_000, day = (t: number) => new Date(t).toISOString().slice(0, 10);
for (const [k, v] of Object.entries({ SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'test', SHOT_PRIZES_CRON_KEY: 'cron-test',
	UNITY_PROJECT_ID: 'project', UNITY_ENVIRONMENT_ID: 'env', UNITY_SERVICE_KEY_ID: 'k', UNITY_SERVICE_SECRET: 's' })) Deno.env.set(k, v);
let file = '', left = new Set<string>();
const deleted: string[] = [];
globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
	const url = new URL(input instanceof Request ? input.url : String(input)), method = init?.method ?? (input instanceof Request ? input.method : 'GET');
	const say = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
		new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
	if (url.pathname.endsWith('/rpc/shot_prizes_settle')) {
		const { p_board, p_period } = JSON.parse(String(init?.body));
		return say(left.delete(`${p_board}:${p_period}`) ? 1 : -1);
	}
	if (url.pathname.includes('/storage/v1/object')) {
		if (method === 'GET') return say({ message: 'not found' }, 404);
		const body = init?.body;
		file = body instanceof FormData ? await (body.get('') as Blob).text() : await new Response(body as BodyInit).text();
		return say({ Key: 'k', Id: 'i' });
	}
	if (url.pathname.endsWith('/shot_prizes') && method === 'GET') {
		return say([{ player_id: 'pA', board: 'shots_day', period: day(Date.now() - DAY), rank: 1, score: 40, coins: 500 }], 200, { 'Content-Range': '0-0/1' });
	}
	if (method === 'DELETE') deleted.push(url.pathname.split('/').pop()!);
	return say([], 201);
}) as typeof fetch;
let handler!: (r: Request) => Promise<Response>;
(Deno as { serve: unknown }).serve = (h: typeof handler) => { handler = h; };
await import('../functions/shot-prizes/index.ts');
const call = (body: unknown) => handler(new Request('http://x/', { method: 'POST', headers: { 'x-cron-key': 'cron-test' }, body: JSON.stringify(body) }));

const yesterday = day(Date.now() - DAY);
left = new Set([`shots_day:${yesterday}`]);
const r = await call({ action: 'snapshot', day: yesterday });
const said = await r.json();
if (r.status !== 409 || said.caughtUp?.[0] !== `shots_day:${yesterday}`) throw new Error('a late call closes what was left: ' + JSON.stringify(said));
if (!file.includes('"coins":500')) throw new Error('and its prizes are in the public file: ' + (file || 'nothing published'));
file = '';
await call({ action: 'snapshot', day: yesterday });
if (file) throw new Error('nothing closed, nothing published');
console.log('shot_prizes_late: ok');
