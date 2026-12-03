// deno test supabase/functions/_shared/stars_test.ts
import { assertEquals } from 'jsr:@std/assert@1';
import { MOST_LEVELS, MOST_STAR_CHESTS, mergeStars } from './stars.ts';

Deno.test('a 750-star write over a 1500-star copy keeps the 1500', () => {
	const stored = Array.from({ length: 1500 }, () => 3);
	const incoming = Array.from({ length: 750 }, () => 2);
	const out = mergeStars(stored, incoming);
	assertEquals(out.length, 1500);
	assertEquals(out.every((v) => v === 3), true);
});

Deno.test('each level keeps its best, whichever copy holds it', () => {
	assertEquals(mergeStars([1, 3, 0], [2, 1, 0, 1]), [2, 3, 0, 1]);
});

Deno.test('levels past 750 are kept, up to the phone limit', () => {
	assertEquals(mergeStars([], Array.from({ length: 1500 }, () => 1)).length, 1500);
	assertEquals(mergeStars([], Array.from({ length: MOST_LEVELS + 5 }, () => 1)).length, MOST_LEVELS);
});

Deno.test('junk is brought back to 0..3', () => {
	assertEquals(mergeStars(null, [9, -1, 'x', 1.6, NaN]), [3, 0, 0, 2, 0]);
	assertEquals(mergeStars('nope', undefined), []);
});

Deno.test('the star chests of 1500 levels all fit (75 cut them)', () => {
	assertEquals(MOST_STAR_CHESTS >= 1500 * 3 / 30, true);
	assertEquals(Number.isInteger(MOST_STAR_CHESTS), true);
});
