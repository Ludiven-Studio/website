import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { DIFFS as REINES, generateReines } from './reines/engine';
import { DIFFS as SUGURU, generateSuguru } from './suguru/engine';
import { mulberry32 } from './prng';

// The day's board comes from its seed: a faster generator must still draw the same one, or a daily
// under way changes under the player's fingers.
const print = (boards: unknown[]): string => createHash('sha256').update(JSON.stringify(boards)).digest('hex').slice(0, 16);
const seeds = [1, 20261225, 1390846561, 4294967295];

it('Suguru draws the same boards as on 2026-12-24', () => {
	expect(Object.keys(SUGURU).map((k) => print(seeds.map((s) => generateSuguru(SUGURU[k], mulberry32(s)))))).toEqual(['c6c184fd50bddbfc', '8c64904123717dfc', '01051282295cc2b5', '675f61ba88e2760c']);
}, 120000);

it('Reines draws the same boards as on 2026-12-24', () => {
	expect(Object.keys(REINES).map((k) => print(seeds.map((s) => generateReines(REINES[k], mulberry32(s)))))).toEqual(['be707530ecf21dcf', '9face3894c832e3f', '3859fb98982d6975', '3859fb98982d6975']);
}, 120000);
