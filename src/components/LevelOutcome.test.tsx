import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import LevelOutcome from './LevelOutcome';

vi.mock('./Celebration', () => ({ default: () => null, useOutcomeHold: () => 'card' }));

const buttons = (props: { level?: number; won: boolean; stars: number }) =>
	[...renderToStaticMarkup(<LevelOutcome level={1} lastLevel={100} onNext={() => {}} onReplay={() => {}} onMenu={() => {}} {...props} />)
		.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<!-- -->/g, ''));

describe('level card: Replay until the 3 stars (Raphaël, 19-12-2026)', () => {
	it('offers Replay next to Next under 3 stars', () => {
		expect(buttons({ won: true, stars: 2 })).toEqual(['🗺 Carte', '↻ Rejouer', 'Niveau 2 →']);
		expect(buttons({ won: true, stars: 1 })).toEqual(['🗺 Carte', '↻ Rejouer', 'Niveau 2 →']);
	});

	it('keeps Map and Next only at 3 stars', () => {
		expect(buttons({ won: true, stars: 3 })).toEqual(['🗺 Carte', 'Niveau 2 →']);
	});

	it('offers Replay alone after a loss or the last level', () => {
		expect(buttons({ won: false, stars: 0 })).toEqual(['🗺 Carte', '↻ Rejouer']);
		expect(buttons({ level: 100, won: true, stars: 3 })).toEqual(['🗺 Carte', '↻ Rejouer']);
	});
});

describe('every game hands the card a replay of the same level', () => {
	const games = join(process.cwd(), 'src/games');
	const files = readdirSync(games, { recursive: true, encoding: 'utf8' })
		.filter((f) => f.endsWith('.tsx'))
		.map((f) => ({ f, src: readFileSync(join(games, f), 'utf8') }))
		.filter(({ src }) => src.includes('<LevelOutcome'));

	it('finds the games', () => {
		expect(files.length).toBeGreaterThanOrEqual(55);
	});

	it.each(files.map(({ f, src }) => [f, src] as const))('%s', (_f, src) => {
		for (const block of src.split('<LevelOutcome').slice(1).map((b) => b.slice(0, b.indexOf('/>')))) {
			const next = /onNext=\{\(\) => (\w+)\((.+?) \+ 1\)\}/.exec(block);
			const replay = /onReplay=\{\(\) => (\w+)\((.+?)\)\}/.exec(block);
			expect(next, 'onNext starts level + 1').not.toBeNull();
			expect(replay?.slice(1), 'onReplay starts the same level with the same call').toEqual(next!.slice(1));
		}
	});
});
