// Finds a short solution for each big picture of Le Mistral's test mode, under each rule, and writes
// src/games/mistral/big-pars.json. The breadth-first proof of levels.ts does not reach these boards (2 304 cubes, 7 or 8
// colours): a beam search keeps the WIDTH best positions of each depth, so its par is the best found, proven only when
// it meets the floor (classique: one move clears at most one colour).
// Run: node node_modules/esbuild/bin/esbuild scripts/mistral-grand-pars.ts --bundle --platform=node --format=esm
//      --outfile=<tmp>/pars.mjs && node <tmp>/pars.mjs [width]
import { writeFileSync } from 'node:fs';
import { colorsPresent, count, greedy, parseRows, play, type Dir, type Rule } from '../src/games/mistral/engine';
import { PICTURES, SIZES, parKey, raster, type Found } from '../src/games/mistral/big';

const WIDTH = Number(process.argv[2]) || 400;
const RULES: Rule[] = ['classique', 'roule', 'rassemble'];

interface Node { g: Int8Array; path: [number, Dir][]; chain: number }

function beam(rows: string[], rule: Rule, width: number): Node | null {
	const b = parseRows(rows);
	const nc = b.chars.length;
	const key = (g: Int8Array) => String.fromCharCode(...Array.from(g, (v) => v + 2));
	// Fewer colours first (each one left costs a move), then fewer cubes.
	const score = (g: Int8Array) => colorsPresent(g, nc).filter(Boolean).length * 100_000 + count(g);
	let layer: Node[] = [{ g: b.cells, path: [], chain: 0 }];
	for (let depth = 0; depth < 120 && layer.length; depth++) {
		const seen = new Set<string>();
		const next: (Node & { s: number })[] = [];
		for (const n of layer) {
			const pr = colorsPresent(n.g, nc);
			for (let c = 0; c < nc; c++) {
				if (!pr[c]) continue;
				for (const d of [-1, 1] as Dir[]) {
					const g = n.g.slice();
					const st = play(g, b.W, b.H, c, d, undefined, rule);
					if (!st) continue;
					const child = { g, path: [...n.path, [c, d] as [number, Dir]], chain: n.chain + st.chain };
					if (!count(g)) return child;
					const k = key(g);
					if (seen.has(k)) continue;
					seen.add(k);
					next.push({ ...child, s: score(g) });
				}
			}
		}
		next.sort((x, y) => x.s - y.s);
		layer = next.slice(0, width);
	}
	return null;
}

const out: Record<string, Found> = {};
for (const n of SIZES)
	for (const p of PICTURES) {
		const rows = raster(p, n);
		const b = parseRows(rows);
		for (const rule of RULES) {
			const t0 = Date.now();
			const best = beam(rows, rule, WIDTH);
			if (!best) throw new Error(`${parKey(p, n, rule)}: no solution found`);
			const bound = rule === 'classique' ? b.chars.length : 1;
			const sol = best.path.map(([c, d]) => `${b.chars[c]}${d < 0 ? '<' : '>'}`).join('');
			out[parKey(p, n, rule)] = { par: best.path.length, greedy: greedy(b, rule), chain: best.chain, sol, bound };
			console.log(`${parKey(p, n, rule)}: par ${best.path.length} (floor ${bound}), greedy ${out[parKey(p, n, rule)].greedy}, chain ${best.chain}, ${b.chars.length} colours, ${count(b.cells)} cubes, ${Date.now() - t0} ms`);
		}
	}
writeFileSync('src/games/mistral/big-pars.json', `${JSON.stringify(out, null, '\t')}\n`);
