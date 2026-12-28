import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TESTER_LINKS, testerCode } from '../data/testerLinks';
import { linksOf, readTesterCode } from './testerCode';

const files = (readdirSync('src', { recursive: true }) as string[]).map((f) => `src/${f.replaceAll('\\', '/')}`).filter((f) => /\.(astro|tsx?|mjs)$/.test(f) && !/\.test\.ts$/.test(f));
const paths = TESTER_LINKS.flatMap((a) => [a.beta, a.dev]).filter((p): p is string => !!p);
const own = (p: string) => [`src/pages${p.replace(/\/$/, '')}.astro`, `src/pages${p}index.astro`];

describe("the testers' pages", () => {
	it('exist, and only the admin and the unlisted hub lead to them', () => {
		for (const p of paths) expect(own(p).some((f) => existsSync(f)), p).toBe(true);
		// /rencontres/test/ is Meet's old testers' address, which sends on to the new one.
		const allowed = (f: string) => /^src\/(pages\/(admin|tests)\/|pages\/rencontres\/test\.astro$|components\/admin\/|data\/(testerLinks|testBuilds|dominoland|dragonsGems)\.ts$)/.test(f) || paths.some((p) => own(p).includes(f));
		const found = files.filter((f) => !allowed(f)).flatMap((f) => {
			const src = readFileSync(f, 'utf8');
			return [...paths, '/tests/'].filter((p) => new RegExp(`["'\`(]${p}`).test(src)).map((p) => `${f} → ${p}`);
		});
		expect(found).toEqual([]);
		expect(files.filter((f) => /TesterLinks\.astro|ludiven-testers/.test(readFileSync(f, 'utf8')))).toEqual([]);
	});

	it("reach the admin unreadable in the page's source, then as links by app and kind", () => {
		const code = testerCode();
		for (const p of paths) {
			expect(code).not.toContain(p.slice(1, 12));
			expect(Buffer.from(code, 'base64').toString()).not.toContain(p);
		}
		const apps = readTesterCode(code);
		expect(apps).toEqual(TESTER_LINKS);
		expect(linksOf(apps, "Dragon's Gems").map((l) => l.label)).toEqual(['Bêta', 'Dev']);
		expect(linksOf(apps, 'Pétanque Game')[0].href).toMatch(/^\/petanque-game\/beta-/);
		expect(linksOf(apps, 'Dominoland').map((l) => l.label)).toEqual(['Dev']);
		expect(linksOf(apps, 'Cap Étoile')).toEqual([]);
	});

	it('gives nothing, rather than breaking the admin, for a code it cannot read', () => {
		for (const bad of [undefined, '', '%%%', Buffer.from('{"a":1}').toString('base64')]) expect(readTesterCode(bad)).toEqual([]);
	});
});
