// stats-admin and promo-admin called straight, without their pages: who gets in, and what promo-admin writes in the repo.
// functions/<name>/index.ts as they are; Supabase, GitHub and the stores are played here: nothing leaves this computer.
//   deno run -A --no-lock --node-modules-dir=none supabase/tests/admin_functions.ts
const ADMIN = 'a0000000-0000-4000-8000-000000000001', OTHER = 'b0000000-0000-4000-8000-000000000002';
for (const [k, v] of Object.entries({
	SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service-secret', PROMO_ADMIN_USER_ID: ADMIN, PROMO_ADMIN_EMAIL: 'boss@example.com',
	PROMO_GITHUB_TOKEN: 'github-secret', GITHUB_API: 'http://github.test', PROMO_REPO: 'studio/site',
})) Deno.env.set(k, v);

const b64url = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (sub: string, exp = Date.now() / 1000 + 3600, email = '') => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub, email, exp: Math.floor(exp), role: 'authenticated' })}.c2ln`;

// --- what is played ---
let auth: () => Response | Promise<Response> = () => new Response('{}', { status: 500 });
let asked: string[] = [];
const user = (id: string) => () => Response.json({ id, aud: 'authenticated', role: 'authenticated', email: 'x@example.com' });
/** An account with the admin's address: opened with Google, or with a password by somebody else. */
const mailed = (provider: string, email_verified: boolean) => () => Response.json({ id: OTHER, email: 'boss@example.com', user_metadata: { email_verified: true }, identities: [{ provider, identity_data: { email: 'boss@example.com', email_verified } }] });
const REMADE = jwt(OTHER, undefined, 'boss@example.com');
const CATALOG = 'public/promo/v1/catalog.json';
const git = { n: 0, main: 'c0c0c0c', commits: new Map<string, { tree: string; parent: string | null; message: string; date: string }>(), trees: new Map<string, Map<string, string>>(), blobs: new Map<string, string>(), moves: 0, refuse: null as null | [RegExp, number], beforeMove: null as null | (() => void) };
const sha = () => (++git.n).toString(16).padStart(40, '0');
const text = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
async function github(method: string, path: string, body: Record<string, unknown>): Promise<Response> {
	if (git.refuse && git.refuse[0].test(`${method} ${path}`)) return Response.json({ message: 'refused' }, { status: git.refuse[1] });
	const p = path.split('?')[0], q = new URLSearchParams(path.split('?')[1] ?? '');
	if (method === 'GET' && p === '/git/ref/heads/main') return Response.json({ object: { sha: git.main } });
	if (method === 'GET' && p.startsWith('/git/commits/')) return Response.json({ tree: { sha: git.commits.get(p.slice(13))!.tree } });
	if (method === 'GET' && p.startsWith('/contents/')) {
		const c = git.commits.get(q.get('ref') === 'main' ? git.main : q.get('ref')!);
		const blob = c && git.trees.get(c.tree)!.get(p.slice(10));
		return blob ? Response.json({ sha: blob, content: text(git.blobs.get(blob)!) }) : Response.json({}, { status: 404 });
	}
	if (method === 'GET' && p.startsWith('/git/trees/')) return Response.json({ truncated: false, tree: [...git.trees.get(p.slice(11))!].map(([path]) => ({ path, type: 'blob', size: 1 })) });
	if (method === 'GET' && p === '/commits') {
		const list = [];
		for (let c: string | null = git.main; c; c = git.commits.get(c)!.parent) {
			const at = git.commits.get(c)!, before = at.parent ? git.trees.get(git.commits.get(at.parent)!.tree)!.get(CATALOG) : null;
			if (git.trees.get(at.tree)!.get(CATALOG) !== before) list.push({ sha: c, commit: { committer: { date: at.date }, message: at.message } });
		}
		return Response.json(list);
	}
	if (method === 'POST' && p === '/git/blobs') {
		const s = sha();
		git.blobs.set(s, body.encoding === 'base64' ? atob(String(body.content)) : String(body.content));
		return Response.json({ sha: s });
	}
	if (method === 'POST' && p === '/git/trees') {
		const t = new Map(git.trees.get(String(body.base_tree))!), s = sha();
		for (const e of body.tree as { path: string; sha: string | null }[]) {
			if (e.sha === null) t.delete(e.path);
			else t.set(e.path, e.sha);
		}
		git.trees.set(s, t);
		return Response.json({ sha: s });
	}
	if (method === 'POST' && p === '/git/commits') {
		const s = sha();
		git.commits.set(s, { tree: String(body.tree), parent: (body.parents as string[])[0], message: String(body.message), date: new Date().toISOString() });
		return Response.json({ sha: s });
	}
	if (method === 'PATCH' && p === '/git/refs/heads/main') {
		git.beforeMove?.();
		git.beforeMove = null;
		if (body.force !== false) throw new Error('main was forced');
		if (git.commits.get(String(body.sha))!.parent !== git.main) return Response.json({ message: 'Update is not a fast forward' }, { status: 422 });
		git.main = String(body.sha);
		git.moves++;
		return Response.json({});
	}
	return Response.json({ message: 'unknown' }, { status: 404 });
}
const repo = JSON.parse(await Deno.readTextFile(new URL('../../public/promo/v1/catalog.json', import.meta.url)));
/** A new repo: the real catalogue, its files, and one file that is not the ads'. */
async function fresh() {
	const files = [CATALOG, 'src/pages/index.astro', 'public/promo/v1/img/left-behind.png'];
	const walk = async (dir: string) => {
		for await (const f of Deno.readDir(new URL(`../../${dir}`, import.meta.url))) {
			if (f.isDirectory) await walk(`${dir}${f.name}/`);
			else if (!files.includes(dir + f.name)) files.push(dir + f.name);
		}
	};
	await walk('public/promo/v1/');
	for (const e of repo.entries) for (const u of [e.image, ...Object.values(e.clips ?? {})] as string[]) if (u?.startsWith('/')) files.push(`public${u}`);
	Object.assign(git, { n: 0, moves: 0, refuse: null, beforeMove: null });
	git.commits.clear(); git.trees.clear(); git.blobs.clear();
	git.trees.set('t0', new Map(files.map((f) => {
		const s = sha();
		git.blobs.set(s, f === CATALOG ? JSON.stringify(repo) : 'x');
		return [f, s];
	})));
	git.commits.set('c0c0c0c', { tree: 't0', parent: null, message: 'first', date: '2026-12-01T10:00:00Z' });
	git.main = 'c0c0c0c';
}
const online = () => JSON.parse(git.blobs.get(git.trees.get(git.commits.get(git.main)!.tree)!.get(CATALOG)!)!);
const changed = (from: string) => {
	const a = git.trees.get(git.commits.get(from)!.tree)!, b = git.trees.get(git.commits.get(git.main)!.tree)!;
	return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));
};
globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
	const url = String(input instanceof Request ? input.url : input), method = init?.method ?? (input instanceof Request ? input.method : 'GET');
	asked.push(`${method} ${url.slice(0, 140)}`);
	if (url.startsWith('http://127.0.0.1:9/auth/v1/user')) return await auth();
	if (url.startsWith('http://github.test/repos/studio/site')) return await github(method, url.slice(36), JSON.parse(String(init?.body ?? '{}')));
	if (url.startsWith('https://play.google.com/')) return new Response('', { status: url.includes('com.not.there') ? 404 : 200 });
	if (url.startsWith('https://itunes.apple.com/')) return Response.json({ resultCount: 1 });
	return Response.json({ message: 'nothing here' }, { status: 503 });
}) as typeof fetch;

const handlers: Record<string, (r: Request) => Promise<Response>> = {};
for (const name of ['stats-admin', 'promo-admin']) {
	(Deno as { serve: unknown }).serve = (h: (r: Request) => Promise<Response>) => { handlers[name] = h; };
	await import(`../functions/${name}/index.ts`);
}
const said: string[] = [];
for (const k of ['log', 'error', 'warn'] as const) {
	const real = console[k];
	console[k] = (...a: unknown[]) => (String(a[0]).startsWith('ok   ') || String(a[0]).startsWith('FAIL ') || String(a[0]).startsWith('admin_functions') ? real(...a) : void said.push(a.map(String).join(' ')));
}
let failed = 0;
const is = (what: string, got: unknown, want: unknown) => {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(ok ? `ok   ${what}` : `FAIL ${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
};
const call = async (name: string, body: unknown, token: string | null = jwt(ADMIN), method = 'POST') => {
	asked = [];
	const r = await handlers[name](new Request('http://x/', { method, headers: token ? { Authorization: `Bearer ${token}` } : {}, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }));
	const t = await r.text();
	return { status: r.status, text: t, body: t ? JSON.parse(t) : null };
};

// --- 1. who gets in ---
const ACTIONS: Record<string, string[]> = {
	'stats-admin': ['overview', 'purchases', 'campaigns', 'live', 'revenue', 'orders', 'appstore', 'rates', 'reviews', 'ranks', 'board', 'db', 'project', 'versions', 'retention', 'leagues', 'installs-probe', 'quotas', 'month', 'nothing'],
	'promo-admin': ['get', 'history', 'version', 'upload', 'publish', 'revert', 'nothing'],
};
await fresh();
for (const [name, actions] of Object.entries(ACTIONS)) {
	const strangers: [string, string | null, () => Response | Promise<Response>, number][] = [
		['nobody signed in', null, user(ADMIN), 403],
		['a garbage token', 'garbage', () => Response.json({ msg: 'invalid JWT' }, { status: 403 }), 403],
		['another Google account', jwt(OTHER), user(OTHER), 403],
		['a password account opened with the admin\'s address', REMADE, mailed('email', true), 403],
		['a Google account whose address is not verified', REMADE, mailed('google', false), 403],
		['a token forged with the admin\'s address', REMADE, () => Response.json({ msg: 'invalid signature' }, { status: 403 }), 401],
		['a token forged with the admin\'s id', jwt(ADMIN), () => Response.json({ msg: 'invalid signature' }, { status: 403 }), 401],
		['the admin\'s token, expired', jwt(ADMIN, 1), () => Response.json({ msg: 'expired' }, { status: 403 }), 401],
		['the sign-in service refusing everybody for a while', jwt(ADMIN), () => Response.json({ msg: 'rate limit' }, { status: 429 }), 502],
		['the sign-in service down', jwt(ADMIN), () => Response.json({ msg: 'boom' }, { status: 500 }), 502],
		['the sign-in service out of reach', jwt(ADMIN), () => { throw new TypeError('network'); }, 502],
	];
	for (const [who, token, answer, want] of strangers) {
		auth = answer;
		const got = new Set<number>(), reached = new Set<string>();
		for (const action of actions) {
			got.add((await call(name, { action, site: ADMIN, days: 30, sha: 'c0c0c0c', refresh: true, catalog: repo }, token)).status);
			for (const a of asked) if (!a.includes('/auth/v1/user')) reached.add(a);
		}
		is(`${name}, ${who}: ${want} on its ${actions.length} actions, and no source asked`, [[...got], [...reached]], [[want], []]);
	}
	auth = mailed('google', true);
	is(`${name}: the admin's account deleted and made again is let in`, (await call(name, { action: 'nothing' }, REMADE)).status, 400);
	auth = user(ADMIN);
	is(`${name}: a GET is refused`, (await call(name, null, jwt(ADMIN), 'GET')).status, 405);
	is(`${name}: a body that is not JSON is refused`, (await call(name, '{"action":')).status, 400);
	is(`${name}: an unknown action is refused`, (await call(name, { action: 'nothing' })).status, 400);
}

// --- 2. what promo-admin writes ---
const P = (body: Record<string, unknown>) => call('promo-admin', body);
const blobOf = () => git.trees.get(git.commits.get(git.main)!.tree)!.get(CATALOG)!;
const draft = (change: (c: typeof repo) => void) => {
	const c = structuredClone(online());
	change(c);
	return c;
};
const weight = (w: unknown) => draft((c) => { c.entries[0].weight = w; });
await fresh();
{
	const r = await P({ action: 'publish', catalog: weight(7), blob: blobOf(), uploads: [], message: '[CHANGED] test' });
	is('a publish: done, one commit, the catalogue alone changed', [r.status, git.moves, changed('c0c0c0c'), online().entries[0].weight], [200, 1, [CATALOG], 7]);
}
await fresh();
{
	const blob = blobOf(), body = { action: 'publish', catalog: weight(7), blob, uploads: [] };
	const two = await Promise.all([handlers['promo-admin'](new Request('http://x/', { method: 'POST', headers: { Authorization: `Bearer ${jwt(ADMIN)}` }, body: JSON.stringify(body) })), handlers['promo-admin'](new Request('http://x/', { method: 'POST', headers: { Authorization: `Bearer ${jwt(ADMIN)}` }, body: JSON.stringify(body) }))]);
	is('two publishes at once: one commit, the other told', [two.map((r) => r.status).sort(), git.moves], [[200, 409], 1]);
	is('an answer lost and sent again: still one commit', [(await P(body)).status, git.moves], [409, 1]);
	is('a second tab with the older catalogue: refused, nothing overwritten', [(await P({ action: 'publish', catalog: weight(1), blob, uploads: [] })).status, online().entries[0].weight], [409, 7]);
}
await fresh();
{
	// Another session pushes a page while this publish is on its way: both stay.
	git.beforeMove = () => {
		const t = new Map(git.trees.get('t0')!), s = sha(), c = sha();
		t.set('src/pages/index.astro', 'theirs');
		git.trees.set(s, t);
		git.commits.set(c, { tree: s, parent: 'c0c0c0c', message: 'theirs', date: new Date().toISOString() });
		git.main = c;
	};
	const r = await P({ action: 'publish', catalog: weight(3), blob: blobOf(), uploads: [] });
	is('main moved meanwhile: published on top, the other push kept', [r.status, git.trees.get(git.commits.get(git.main)!.tree)!.get('src/pages/index.astro'), online().entries[0].weight], [200, 'theirs', 3]);
}
for (const [what, body] of [
	['a file outside the ads', { action: 'publish', catalog: weight(2), uploads: [{ path: 'src/pages/index.astro', sha: 'a'.repeat(40) }] }],
	['a file climbing out of its folder', { action: 'publish', catalog: weight(2), uploads: [{ path: 'public/promo/v1/img/../../../../src/x.png', sha: 'a'.repeat(40) }] }],
	['the catalogue sent as an upload', { action: 'publish', catalog: weight(2), uploads: [{ path: CATALOG, sha: 'a'.repeat(40) }] }],
	['an upload that is not one', { action: 'publish', catalog: weight(2), uploads: [null] }],
	['no catalogue', { action: 'publish', uploads: [] }],
	['an empty catalogue', { action: 'publish', catalog: { schema: 1, entries: null }, uploads: [] }],
	['a weight below zero', { action: 'publish', catalog: weight(-1), uploads: [] }],
	['a weight that is text', { action: 'publish', catalog: weight('12'), uploads: [] }],
	['a weight no phone can add up', { action: 'publish', catalog: weight(1e308), uploads: [] }],
	['a link to a page of script', { action: 'publish', catalog: draft((c) => { c.entries[0].link = { web: 'javascript:alert(1)' }; }), uploads: [] }],
	['a package not on Google Play', { action: 'publish', catalog: draft((c) => { c.entries[0].link = { android: 'com.not.there' }; }), uploads: [] }],
	['a picture that is not there', { action: 'publish', catalog: draft((c) => { c.entries[0].image = 'img/nowhere.png'; }), uploads: [] }],
	['a version that is not a commit', { action: 'revert', sha: '../../../x' }],
	['a version nobody knows', { action: 'revert', sha: 'abcdef0' }],
	['a file sent outside the ads', { action: 'upload', path: 'public/index.html', base64: 'AAAA' }],
	['a picture that is not one', { action: 'upload', path: 'public/promo/v1/img/x.png', base64: btoa('<svg onload=1>') }],
	['a file that is not base64', { action: 'upload', path: 'public/promo/v1/img/x.png', base64: '%%%' }],
] as [string, Record<string, unknown>][]) {
	await fresh();
	const r = await P({ blob: blobOf(), ...body });
	is(`${what}: refused, nothing written`, [r.status >= 400, asked.filter((a) => /^(POST|PATCH|PUT|DELETE)/.test(a))], [true, []]);
}
await fresh();
{
	const first = await P({ action: 'publish', catalog: weight(9), blob: blobOf(), uploads: [] });
	const back = await P({ action: 'revert', sha: 'c0c0c0c', date: '2026-12-01', blob: first.body.blob });
	is('back to an older version: its content, in a new commit', [back.status, online().entries[0].weight ?? null, git.moves], [200, repo.entries[0].weight ?? null, 2]);
}
for (const status of [401, 403, 409, 429, 500]) {
	await fresh();
	const blob = blobOf();
	git.refuse = [/PATCH/, status];
	const r = await P({ action: 'publish', catalog: weight(4), blob, uploads: [] });
	is(`GitHub answers ${status}: said to be GitHub's, not the account's nor the catalogue's`, [r.status, /GitHub/.test(r.body?.error ?? ''), git.moves], [502, true, 0]);
}
// --- 4. no secret out ---
{
	await fresh();
	git.refuse = [/GET/, 401];
	const out = [];
	for (const action of ACTIONS['promo-admin']) out.push((await P({ action, sha: 'c0c0c0c', catalog: repo })).text);
	for (const action of ACTIONS['stats-admin']) out.push((await call('stats-admin', { action, site: ADMIN, days: 30, refresh: true })).text);
	is('no key in an answer nor in the log', [...out, ...said].filter((t) => /service-secret|github-secret|eyJ/.test(t)).map((t) => t.slice(0, 200)), []);
}
console.log(failed ? `admin_functions: ${failed} FAILED` : 'admin_functions: ok');
Deno.exit(failed ? 1 : 0);
