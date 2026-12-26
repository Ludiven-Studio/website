// Runs one of Pétanque Game's servers as it is (functions/<name>/index.ts) for the tests, with the outside world played:
// Unity's keys, rankings and Admin APIs answer here and never on the internet, and the clock can be moved on. No real
// key or address: it refuses to start with one.
//   deno run -A … game_server_host.ts <matchmaker|rated-match|async-game> <port>
// Settings as on the stats server, given by the caller; SUPABASE_URL is a local PostgREST. TEST_JWK: the public key the
// players' tokens are signed with. A GET /__test?shift=<ms>&fail=<n> moves the clock, or loses the answers of the next n
// ranking writes; it answers { calls } to Unity so far.
import { cpuUsage } from 'node:process';

const [name, port] = Deno.args;
for (const k of ['SUPABASE_URL', 'GAME_DB_HOST']) {
	const v = Deno.env.get(k);
	if (v && !/^(https?:\/\/)?(127\.0\.0\.1|localhost)(:|$)/.test(v)) throw new Error(`${k} is not a local address`);
}
if ((Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? 'test') !== 'test') throw new Error('a real key in a test');

let shift = 0, fail = 0;
const calls: string[] = [];
const RealDate = Date, now = Date.now.bind(Date);
globalThis.Date = new Proxy(RealDate, {
	construct: (D, args) => (args.length ? Reflect.construct(D, args) : new D(now() + shift)),
	get: (D, k) => (k === 'now' ? () => now() + shift : Reflect.get(D, k)),
});

// The same draws in every run: a game's code, its seed.
let seed = 20261226;
crypto.getRandomValues = (<T extends ArrayBufferView | null>(a: T): T => {
	const bytes = new Uint8Array((a as ArrayBufferView).buffer, (a as ArrayBufferView).byteOffset, (a as ArrayBufferView).byteLength);
	for (let i = 0; i < bytes.length; i++) bytes[i] = (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16;
	return a;
}) as typeof crypto.getRandomValues;

const jwk = JSON.parse(Deno.env.get('TEST_JWK') ?? '{}');
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
	const url = new URL(input instanceof Request ? input.url : String(input));
	const say = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
	if (url.pathname.endsWith('/.well-known/jwks.json')) return say({ keys: [jwk] });
	if (url.hostname.endsWith('unity.com')) {
		if (url.pathname.includes('token-exchange')) return say({ accessToken: 'test' });
		calls.push(`${init?.method ?? 'GET'} ${url.pathname} ${init?.body ?? ''}`);
		return fail-- > 0 ? say({}, 500) : say({}, init?.method === 'DELETE' ? 204 : 200);
	}
	if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') throw new Error('a test never leaves this machine: ' + url.hostname);
	// supabase-js adds its gateway's prefix, which a bare PostgREST does not have; the key is no token for it either.
	const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
	headers.delete('authorization');
	return await realFetch(url.href.replace('/rest/v1', ''), { ...init, headers });
}) as typeof fetch;

const serve = Deno.serve.bind(Deno) as (o: Deno.ServeTcpOptions, h: Deno.ServeHandler) => unknown;
(Deno as { serve: unknown }).serve = (h: Deno.ServeHandler) =>
	serve({ port: Number(port), hostname: '127.0.0.1', onListen: () => console.log('listening') }, (req, info) => {
		const u = new URL(req.url);
		if (u.pathname !== '/__test') return h(req, info as Deno.ServeHandlerInfo<Deno.NetAddr>);
		shift += Number(u.searchParams.get('shift') ?? 0);
		fail = Number(u.searchParams.get('fail') ?? 0);
		const { user, system } = cpuUsage();
		// Only the tests read them: a long load would pile them up.
		if (u.searchParams.has('usage')) calls.length = 0;
		return Response.json({ calls: calls.splice(0), usage: { cpuMs: (user + system) / 1000, rssMb: Math.round(Deno.memoryUsage().rss / 1048576), heapMb: Math.round(Deno.memoryUsage().heapUsed / 1048576) } });
	});
// FUNCTIONS: another copy of the functions, the code before a change.
const from = Deno.env.get('FUNCTIONS');
await import(from ? `file:///${from.replace(/^\//, '')}/${name}/index.ts` : `../functions/${name}/index.ts`);
