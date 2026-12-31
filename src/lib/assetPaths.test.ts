import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
	f.isDirectory() ? files(`${dir}/${f.name}`) : /\.(tsx?|astro|css|mjs)$/.test(f.name) && !/\.test\./.test(f.name) ? [`${dir}/${f.name}`] : []);

it('asks for no picture or sound under /assets/ that is not in public/ (31-12-2026: a 404 at each visit of Mine)', () => {
	const missing = files('src').flatMap((f) =>
		[...readFileSync(f, 'utf8').matchAll(/['"`(](\/assets\/[\w./-]+\.\w{2,5})['"`)]/g)].map((m) => m[1]).filter((p) => !existsSync(`public${p}`)).map((p) => `${f}: ${p}`));
	expect(missing).toEqual([]);
});
