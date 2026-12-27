// Pétanque Meet's server when its database refuses one step: the player must read an error, never « done » (a game said
// cancelled that players still come to, a game with players deleted because nobody could be counted), and a sign-in service
// that does not answer is no lost session. functions/meetups/index.ts as it is, Supabase played here.
//   deno run -A --no-lock --node-modules-dir=none supabase/tests/meetups_refused.ts
const ME = '11111111-1111-4111-8111-111111111111', GAME = '22222222-2222-4222-8222-222222222222', KEY = 'admin-key-of-the-test';
for (const [k, v] of Object.entries({ SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'test', MEETUPS_ADMIN_KEY: KEY, MEETUPS_IP_PEPPER: 'p' })) Deno.env.set(k, v);
let refuse = '', auth = 200, signups = 0;
let done: string[] = [];
const START = new Date(Date.now() + 86_400_000).toISOString();
const ROWS: Record<string, Record<string, unknown>> = {
	meetup_events: { id: GAME, organizer_id: ME, organizer_ip: null, players_needed: 4, organizer_seats: 1, starts_at: START },
	meetup_tournaments: { id: GAME, organizer_id: ME, organizer_ip: null, poster_path: 'a/b.jpg', poster_status: 'pending', starts_at: START, last_starts_at: START, contests: null, format: 'doublette', category: 'open', status: 'open', hidden: false },
};
globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
	const url = new URL(input instanceof Request ? input.url : String(input)), method = init?.method ?? (input instanceof Request ? input.method : 'GET');
	const say = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
		new Response(method === 'HEAD' || status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
	if (url.pathname === '/auth/v1/user') return auth === 200 ? say({ id: ME, aud: 'authenticated' }) : say({ code: auth, msg: 'no' }, auth);
	if (url.pathname.startsWith('/storage/')) { done.push(`${method} storage`); return say([]); }
	const table = url.pathname.split('/').pop()!, step = `${method} ${table}`;
	if (step === refuse) return say({ message: 'canceling statement due to statement timeout', code: '57014' }, 500);
	done.push(step);
	if (method === 'HEAD') return say(null, 200, { 'Content-Range': `*/${table === 'meetup_signups' ? signups : 0}` });
	const row = ROWS[table];
	const one = (new Headers(init?.headers).get('accept') ?? '').includes('pgrst.object');
	if (method === 'GET') return say(one ? row ?? null : row ? [row] : [], 200, { 'Content-Range': '0-0/1' });
	return say(one ? row : row ? [row] : [], 200);
}) as typeof fetch;
let handler!: (r: Request) => Promise<Response>;
(Deno as { serve: unknown }).serve = (h: typeof handler) => { handler = h; };
const from = Deno.env.get('FUNCTIONS');
await import(from ? `file:///${from}/meetups/index.ts` : '../functions/meetups/index.ts');
console.error = () => {};
const hmac = async (text: string) => {
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
};
const call = async (body: Record<string, unknown>) => {
	done = [];
	const r = await handler(new Request('http://x/', { method: 'POST', headers: { Authorization: 'Bearer a.b.c' }, body: JSON.stringify(body) }));
	return { status: r.status, body: await r.json() };
};
let failed = 0;
const is = (what: string, got: unknown, want: unknown) => {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(ok ? `ok   ${what}` : `FAIL ${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
};
const eToken = await hmac(`mod:${GAME}`), tToken = await hmac(`mod:t:${GAME}`);
const E = (action: string, more = {}) => ({ action, eventId: GAME, ...more }), T = (action: string, more = {}) => ({ action, tournamentId: GAME, ...more });
const steps: [string, Record<string, unknown>, string][] = [
	['a game cancelled', E('cancel_event'), 'PATCH meetup_events'],
	['a game deleted, its players not counted', E('delete_event'), 'HEAD meetup_signups'],
	['fewer players, those signed up not read', E('update_event', { playersNeeded: 2 }), 'GET meetup_signups'],
	['a contest cancelled', T('cancel_tournament'), 'PATCH meetup_tournaments'],
	['a contest cancelled, its searches and numbers kept', T('cancel_tournament'), 'DELETE meetup_partner_searches'],
	['a poster removed', T('remove_poster'), 'PATCH meetup_tournaments'],
	['the moderator removes a game', E('moderate', { token: eToken, do: 'remove' }), 'PATCH meetup_events'],
	['the moderator bans', E('moderate', { token: eToken, do: 'ban_organizer' }), 'POST meetup_bans'],
	['the moderator puts a game back', E('moderate', { token: eToken, do: 'restore' }), 'DELETE meetup_reports'],
	['the moderator removes a contest', T('moderate_tournament', { token: tToken, do: 'remove' }), 'PATCH meetup_tournaments'],
	['the moderator bans from a contest', T('moderate_tournament', { token: tToken, do: 'ban_organizer' }), 'POST meetup_bans'],
	['the owner of a game not read', E('cancel_event'), 'GET meetup_events'],
];
for (const [what, body, step] of steps) {
	refuse = '';
	is(`${what}: done`, (await call(body)).status, 200);
	refuse = step;
	const r = await call(body);
	is(`${what}: refused by the database, said`, r.status, 500);
	if (what.startsWith('a game deleted')) is('and the game stays', done.includes('DELETE meetup_events'), false);
	if (what === 'a poster removed') is('and its image stays', done.includes('DELETE storage'), false);
}
refuse = '';
signups = 2;
is('a game with players is not deleted', (await call(E('delete_event'))).status, 409);
auth = 401;
is('a session refused: sign in', (await call(T('cancel_tournament'))).status, 401);
for (const s of [429, 500, 503]) {
	auth = s;
	is(`the sign-in service answers ${s}: an error, not a lost session`, (await call(T('cancel_tournament'))).status, 500);
}
is('a contest is still read then', (await call(T('get_tournament'))).status, 200);
console.log(failed ? `meetups_refused: ${failed} FAILED` : 'meetups_refused: ok');
Deno.exit(failed ? 1 : 0);
