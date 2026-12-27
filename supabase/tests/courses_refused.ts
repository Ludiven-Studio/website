// The shared grocery list when its database refuses one step: the page must read an error, never an empty list, a list that is
// not there, aisles made twice or a list emptied that is not (Codex's method of 27/12, on the other functions).
// functions/courses/index.ts as it is, Supabase played here.
//   deno run -A --no-lock --node-modules-dir=none supabase/tests/courses_refused.ts
const SPACE = '11111111-1111-4111-8111-111111111111', LIST = '22222222-2222-4222-8222-222222222222', ITEM = '33333333-3333-4333-8333-333333333333', AISLE = '44444444-4444-4444-8444-444444444444';
Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:9');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test');
let refuse = '', history = true, done: string[] = [];
const ROWS: Record<string, Record<string, unknown>> = {
	courses_spaces: { id: SPACE }, courses_lists: { id: LIST, space_id: SPACE, title: 'Samedi', archived_at: null, created_at: '2026-12-26' },
	courses_items: { id: ITEM, label: 'Lait', qty: null, checked: true, sort: 1, category_id: AISLE, created_at: '2026-12-26' }, courses_categories: { id: AISLE, name: 'Frais', sort: 1 },
};
globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
	const url = new URL(input instanceof Request ? input.url : String(input)), method = init?.method ?? 'GET';
	const table = url.pathname.split('/').pop()!, step = `${method} ${table}`;
	const say = (body: unknown, status = 200) => new Response(method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Content-Range': '0-0/1' } });
	if (step === refuse || (!history && url.searchParams.get('archived_at') === 'not.is.null')) return say({ message: 'canceling statement due to statement timeout', code: '57014' }, 500);
	done.push(step);
	const row = ROWS[table], one = (new Headers(init?.headers).get('accept') ?? '').includes('pgrst.object');
	return say(one ? row ?? null : row ? [row] : []);
}) as typeof fetch;
let handler!: (r: Request) => Promise<Response>;
(Deno as { serve: unknown }).serve = (h: typeof handler) => { handler = h; };
await import('../functions/courses/index.ts');
console.error = () => {};
let failed = 0;
const is = (what: string, got: unknown, want: unknown) => {
	const ok = JSON.stringify(got) === JSON.stringify(want);
	if (!ok) failed++;
	console.log(ok ? `ok   ${what}` : `FAIL ${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
};
const call = async (body: Record<string, unknown>) => {
	done = [];
	return (await handler(new Request('http://x/', { method: 'POST', body: JSON.stringify({ spaceId: SPACE, ...body }) }))).status;
};
for (const [what, body, step] of [
	['the list opened, the space not read', { action: 'get_space' }, 'GET courses_spaces'],
	['the list opened, its items not read', { action: 'get_space' }, 'GET courses_items'],
	['the list opened, its aisles not read', { action: 'get_space' }, 'GET courses_categories'],
	['an item deleted', { action: 'delete_item', itemId: ITEM }, 'DELETE courses_items'],
	['the bought items cleared', { action: 'clear_checked', listId: LIST }, 'DELETE courses_items'],
	['a list renamed', { action: 'rename_list', listId: LIST, title: 'Dimanche' }, 'PATCH courses_lists'],
	['an aisle renamed', { action: 'rename_category', categoryId: AISLE, name: 'Bio' }, 'PATCH courses_categories'],
	['items put in order', { action: 'reorder_items', orderedIds: [ITEM], categoryId: AISLE }, 'PATCH courses_items'],
	['an old list taken again, its items not read', { action: 'reuse_list', sourceListId: LIST }, 'GET courses_items'],
	['an old list taken again, its items not copied', { action: 'reuse_list', sourceListId: LIST }, 'POST courses_items'],
	['a new list, the last one not put away', { action: 'new_list' }, 'PATCH courses_lists'],
] as [string, Record<string, unknown>, string][]) {
	refuse = '';
	is(`${what}: done`, await call(body), 200);
	refuse = step;
	is(`${what}: refused by the database, said`, await call(body), 500);
	if (step === 'GET courses_categories') is('and no aisle is made again', done.includes('POST courses_categories'), false);
	if (body.action === 'reuse_list') is('and the list under way is not put away', done.includes('PATCH courses_lists'), false);
}
// The old lists are read last, for the bottom of the page: the list under way never waits on them.
refuse = '', history = false;
is('the old lists not read: the list opens', await call({ action: 'get_space' }), 200);
is('and a new list is made once', [await call({ action: 'new_list' }), done.filter((s) => s === 'POST courses_lists').length], [200, 1]);
history = true;
refuse = 'POST courses_item_memory';
is('an aisle not remembered never costs the item', await call({ action: 'add_item', label: 'Lait', categoryId: AISLE }), 200);
console.log(failed ? `courses_refused: ${failed} FAILED` : 'courses_refused: ok');
Deno.exit(failed ? 1 : 0);
