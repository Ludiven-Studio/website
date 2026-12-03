// deno test supabase/functions/_shared/grants_test.ts
import { assertEquals } from 'jsr:@std/assert@1';
import { landed, MAX_DEVICES, mergeWrites, priceGrants } from './grants.ts';

const NOW = Date.parse('2026-12-03T10:00:00Z');
const one = (g: unknown) => priceGrants([g], NOW)!;

Deno.test('a store order is priced from the product, never from the coins the phone sends', () => {
	const r = one({ id: 'iap:google:GPA.1234-5678', product: 'com.ludivenstudio.dragonsgems.coins3', coins: 1_000_000 });
	assertEquals(r.rows, [{ grant_id: 'iap:google:GPA.1234-5678', kind: 'purchase', product: 'com.ludivenstudio.dragonsgems.coins3', coins: 15000, hearts: false }]);
	// The unlimited hearts stay out of the ledger.
	assertEquals(one({ id: 'iap:apple:2000000123', product: 'com.ludivenstudio.dragonsgems.hearts' }).refused, ['iap:apple:2000000123']);
});

Deno.test('an unknown or inherited product is refused', () => {
	assertEquals(one({ id: 'iap:google:x', product: 'com.ludivenstudio.dragonsgems.coins9' }).refused, ['iap:google:x']);
	assertEquals(one({ id: 'iap:google:x', product: 'constructor' }).refused, ['iap:google:x']);
	assertEquals(one({ id: 'iap:google:x' }).refused, ['iap:google:x']);
});

Deno.test('a gift is capped at 400, a goal is 150, a chest 300, a mystery chest 25', () => {
	assertEquals(one({ id: 'gift:2026-12-03', coins: 1_000_000 }).rows[0].coins, 400);
	assertEquals(one({ id: 'gift:2026-12-03', coins: 75 }).rows[0].coins, 75);
	assertEquals(one({ id: 'gift:2026-12-03', coins: -5 }).rows[0].coins, 0);
	assertEquals(one({ id: 'goal:2026-12-03', coins: 9999 }).rows[0].coins, 150);
	assertEquals(one({ id: 'chest:150' }).rows[0].coins, 300);
	assertEquals(one({ id: 'mystery:1499-3' }).rows[0].coins, 25);
});

Deno.test('a day after Paris tomorrow, a date that does not exist, chest 0 or a level 0 is refused', () => {
	assertEquals(one({ id: 'gift:2026-12-04', coins: 50 }).rows.length, 1); // tomorrow in Paris
	assertEquals(one({ id: 'gift:2026-12-05', coins: 50 }).refused, ['gift:2026-12-05']);
	assertEquals(one({ id: 'goal:2026-02-30' }).refused, ['goal:2026-02-30']);
	assertEquals(one({ id: 'chest:0' }).refused, ['chest:0']);
	assertEquals(one({ id: 'chest:1001' }).refused, ['chest:1001']);
	assertEquals(one({ id: 'mystery:0-1' }).refused, ['mystery:0-1']);
	assertEquals(one({ id: 'mystery:12-4' }).refused, ['mystery:12-4']);
	assertEquals(one({ id: 'bonus:1' }).refused, ['bonus:1']);
});

Deno.test('more than 50 grants, or not a list, is a bad call; a repeated id counts once', () => {
	assertEquals(priceGrants(Array.from({ length: 51 }, (_, i) => ({ id: `chest:${i + 1}` })), NOW), null);
	assertEquals(priceGrants('chest:1', NOW), null);
	assertEquals(priceGrants([{ id: 'chest:1' }, { id: 'chest:1' }], NOW)!.rows.length, 1);
});

Deno.test('writes keep the larger number and the 10 most recent phones', () => {
	let w = mergeWrites({}, 'phone-aaaa', 5, 1);
	w = mergeWrites(w, 'phone-aaaa', 3, 2);
	assertEquals(w['phone-aaaa'], { seq: 5, at: 2 });
	for (let i = 0; i < 12; i++) w = mergeWrites(w, `phone-${String(i).padStart(4, '0')}`, 1, 10 + i);
	assertEquals(Object.keys(w).length, MAX_DEVICES);
	assertEquals('phone-aaaa' in w, false);
	assertEquals(mergeWrites({ 'bad id!': { seq: 1, at: 1 }, x: 3 }, 'short', 1, 1), {});
});

Deno.test('landed says whether that write reached the server', () => {
	const w = mergeWrites({}, 'phone-aaaa', 7, 1);
	assertEquals(landed(w, 'phone-aaaa', 7), true);
	assertEquals(landed(w, 'phone-aaaa', 6), true);
	assertEquals(landed(w, 'phone-aaaa', 8), false);
	assertEquals(landed(w, 'phone-bbbb', 1), false);
	assertEquals(landed(w, undefined, 7), false);
});
