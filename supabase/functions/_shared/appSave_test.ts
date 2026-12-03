// deno test supabase/functions/_shared/appSave_test.ts
// app-save's handler on an in-memory database. app_grant() is played by fakeGrant, which follows the SQL function of
// migrations/20261203120000_app_grants.sql (that SQL itself is not run here).
import { assertEquals } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { appSaveHandler } from './appSave.ts';

type Row = { user_id: string; app: string; data: unknown; version: number; updated_at: string; writes?: unknown };
type Grant = { user_id: string; app: string; grant_id: string; kind: string; coins: number; hearts: boolean };

function fakeDb() {
	const saves: Row[] = [];
	const grants: Grant[] = [];
	const find = (f: Record<string, unknown>) => saves.filter((r) => Object.entries(f).every(([k, v]) => (r as Record<string, unknown>)[k] === v));
	const db = {
		from(table: string) {
			if (table === 'games') return { select: () => ({ in: () => Promise.resolve({ data: [] }) }) };
			const f: Record<string, unknown> = {};
			let patch: Record<string, unknown> | null = null;
			const chain = {
				select: () => chain,
				eq: (k: string, v: unknown) => (f[k] = v, chain),
				maybeSingle: () => Promise.resolve({ data: find(f)[0] ?? null, error: null }),
				insert: (row: Row) => {
					if (find({ user_id: row.user_id, app: row.app }).length) return Promise.resolve({ error: { code: '23505' } });
					saves.push({ ...row });
					return Promise.resolve({ error: null });
				},
				update: (p: Record<string, unknown>) => (patch = p, chain),
				then: (ok: (v: unknown) => unknown) => {
					const hit = find(f);
					for (const r of hit) Object.assign(r, patch);
					return Promise.resolve({ data: hit.map((r) => ({ version: r.version })), error: null }).then(ok);
				},
			};
			return chain;
		},
		rpc(name: string, a: { p_user: string; p_app: string; p_rows: { grant_id: string; kind: string; coins: number; hearts: boolean }[] }) {
			if (name !== 'app_grant') throw new Error(name);
			const added: string[] = [], known: string[] = [], refused: string[] = [];
			for (const r of a.p_rows) {
				const mine = grants.some((g) => g.user_id === a.p_user && g.app === a.p_app && g.grant_id === r.grant_id);
				const other = r.kind === 'purchase' && grants.some((g) => g.app === a.p_app && g.grant_id === r.grant_id && g.kind === 'purchase');
				if (mine) known.push(r.grant_id);
				else if (other) refused.push(r.grant_id);
				else (grants.push({ user_id: a.p_user, app: a.p_app, ...r }), added.push(r.grant_id));
			}
			const own = grants.filter((g) => g.user_id === a.p_user && g.app === a.p_app);
			return Promise.resolve({
				data: { added, known, refused, coins: own.reduce((n, g) => n + g.coins, 0), hearts: own.some((g) => g.hearts) },
				error: null,
			});
		},
	};
	return { db: db as unknown as SupabaseClient, saves, grants };
}

function setup() {
	const f = fakeDb();
	let who = 'user-a';
	const handler = appSaveHandler({
		db: f.db,
		authUid: () => Promise.resolve(who),
		deleteAccount: () => Promise.resolve(null),
		now: () => Date.parse('2026-12-03T10:00:00Z'),
	});
	const call = async (body: unknown) => {
		const res = await handler(new Request('http://x/', { method: 'POST', body: JSON.stringify(body) }));
		return { status: res.status, body: await res.json() };
	};
	return { ...f, call, as: (u: string) => (who = u) };
}

Deno.test('Nino Rush: put and get answer as before, its copy stored as sent, no ledger', async () => {
	const t = setup();
	const data = { Stars: Array.from({ length: 2000 }, () => 9), Coins: 12 };
	assertEquals(await t.call({ action: 'put', app: 'ninorush', data, base: 0, device: 'phone-aaaa', seq: 1 }), { status: 200, body: { version: 1 } });
	assertEquals(await t.call({ action: 'get', app: 'ninorush', device: 'phone-aaaa', seq: 1 }), { status: 200, body: { data, version: 1 } });
	assertEquals(t.saves[0].writes, undefined);
	assertEquals((await t.call({ action: 'grant', app: 'ninorush', grants: [{ id: 'chest:1' }] })).status, 400);
	const stale = await t.call({ action: 'put', app: 'ninorush', data, base: 0 });
	assertEquals(stale, { status: 409, body: { data, version: 1 } });
});

Deno.test('Dragon\'s Gems: a 1.2.3 phone writing 750 stars over 1500 keeps the 1500, and Granted is kept', async () => {
	const t = setup();
	await t.call({ action: 'put', app: 'dragonsgems', data: { Stars: Array(1500).fill(3), Granted: 2000, StarChests: 150 }, base: 0 });
	await t.call({ action: 'put', app: 'dragonsgems', data: { Stars: Array(750).fill(1), StarChests: 75 }, base: 1 });
	const got = (await t.call({ action: 'get', app: 'dragonsgems' })).body;
	assertEquals(got.data.Stars.length, 1500);
	assertEquals(got.data.Stars.every((v: number) => v === 3), true);
	assertEquals(got.data.Granted, 2000);
	assertEquals(got.data.StarChests, 75);
});

Deno.test('Dragon\'s Gems: landed says whether a lost write reached the server', async () => {
	const t = setup();
	await t.call({ action: 'put', app: 'dragonsgems', data: {}, base: 0, device: 'phone-aaaa', seq: 4 });
	assertEquals((await t.call({ action: 'get', app: 'dragonsgems', device: 'phone-aaaa', seq: 4 })).body.landed, true);
	assertEquals((await t.call({ action: 'get', app: 'dragonsgems', device: 'phone-aaaa', seq: 5 })).body.landed, false);
	// A put that loses the race leaves the writes as they were.
	await t.call({ action: 'put', app: 'dragonsgems', data: {}, base: 0, device: 'phone-aaaa', seq: 9 });
	assertEquals((await t.call({ action: 'get', app: 'dragonsgems', device: 'phone-aaaa', seq: 9 })).body.landed, false);
});

Deno.test('grant: the same id twice counts once, and get and a 409 give the total', async () => {
	const t = setup();
	const g = { id: 'iap:google:GPA.1', product: 'com.ludivenstudio.dragonsgems.coins1' };
	assertEquals((await t.call({ action: 'grant', app: 'dragonsgems', grants: [g, { id: 'gift:2026-12-03', coins: 75 }] })).body,
		{ taken: ['iap:google:GPA.1', 'gift:2026-12-03'], refused: [], coins: 2075, hearts: false });
	assertEquals((await t.call({ action: 'grant', app: 'dragonsgems', grants: [g] })).body,
		{ taken: ['iap:google:GPA.1'], refused: [], coins: 2075, hearts: false });
	await t.call({ action: 'put', app: 'dragonsgems', data: {}, base: 0 });
	assertEquals((await t.call({ action: 'get', app: 'dragonsgems' })).body.coins, 2075);
	const lost = await t.call({ action: 'put', app: 'dragonsgems', data: {}, base: 0 });
	assertEquals([lost.status, lost.body.coins], [409, 2075]);
});

Deno.test('grant: a store order another account holds is refused, a reward is not', async () => {
	const t = setup();
	const g = { id: 'iap:apple:2000000999', product: 'com.ludivenstudio.dragonsgems.coins2' };
	await t.call({ action: 'grant', app: 'dragonsgems', grants: [g, { id: 'chest:1' }] });
	t.as('user-b');
	assertEquals((await t.call({ action: 'grant', app: 'dragonsgems', grants: [g, { id: 'chest:1' }, { id: 'chest:0' }] })).body,
		{ taken: ['chest:1'], refused: ['iap:apple:2000000999', 'chest:0'], coins: 300, hearts: false });
	t.as('user-a');
	assertEquals((await t.call({ action: 'get', app: 'dragonsgems' })).body.coins, 6300);
});

Deno.test('grant: more than 50 ids is a bad call', async () => {
	const t = setup();
	const grants = Array.from({ length: 51 }, (_, i) => ({ id: `chest:${i + 1}` }));
	assertEquals((await t.call({ action: 'grant', app: 'dragonsgems', grants })).status, 400);
	assertEquals(t.grants.length, 0);
});
