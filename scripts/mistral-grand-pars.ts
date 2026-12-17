// Finds a short solution for each big picture of Le Mistral's test mode, under each rule, and writes
// src/games/mistral/big-pars.json. The breadth-first proof of levels.ts does not reach these boards (2 304 cubes, 7 or 8
// colours): a beam search keeps the WIDTH best positions of each depth, so its par is the best found, proven only when
// it meets the floor (classique: one move clears at most one colour).
// Run: node node_modules/esbuild/bin/esbuild scripts/mistral-grand-pars.ts --bundle --platform=node --format=esm
//      --outfile=<tmp>/pars.mjs && node <tmp>/pars.mjs [width]
import { readFileSync, writeFileSync } from 'node:fs';
import { colorsPresent, count, greedy, groups, parseRows, play, type Dir, type Rule } from '../src/games/mistral/engine';
import { PICTURES, parKey, raster, type Found } from '../src/games/mistral/big';

const WIDTH = Number(process.argv[2]) || 400;
const RULES: Rule[] = ['classique', 'roule', 'rassemble'];

interface Node { g: Int8Array; path: [number, Dir][]; chain: number }

function beam(rows: string[], rule: Rule, width: number): Node | null {
	const b = parseRows(rows);
	const nc = b.chars.length;
	const key = (g: Int8Array) => String.fromCharCode(...Array.from(g, (v) => v + 2));
	// Classique: fewer colours first (each one left costs a move), then fewer cubes. Other rules: fewer cubes.
	const score = (g: Int8Array) => (rule === 'classique' ? colorsPresent(g, nc).filter(Boolean).length * 100_000 : 0) + count(g);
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

// --all: try every picture under every rule and write nothing (to pick pictures); --rows <file>: dump the rasters.
const ALL = process.argv.includes('--all');
const rowsAt = process.argv.indexOf('--rows');
const ONLY = process.argv.find((a) => a.startsWith('--rule='))?.slice(7);
if (rowsAt > 0) writeFileSync(process.argv[rowsAt + 1], JSON.stringify(Object.fromEntries(PICTURES.map((p) => [`${p.key}-${p.rules.join('+')}`, raster(p)]))));
/** The greedy player's own moves (engine.greedy's choices): the beam keeps them when it finds nothing shorter. */
function greedyPath(rows: string[], rule: Rule): Node {
	const b = parseRows(rows);
	const g = b.cells.slice();
	const path: [number, Dir][] = [];
	let chain = 0;
	while (count(g) > 0 && path.length < 200) {
		let best: { h: Int8Array; c: number; d: Dir; chain: number } | null = null;
		let bestGone = -1;
		for (let c = 0; c < b.chars.length; c++)
			for (const d of [-1, 1] as Dir[]) {
				const h = g.slice();
				const st = play(h, b.W, b.H, c, d, undefined, rule);
				if (st && st.gone > bestGone) {
					bestGone = st.gone;
					best = { h, c, d, chain: st.chain };
				}
			}
		if (!best) break;
		g.set(best.h);
		path.push([best.c, best.d]);
		chain += best.chain;
	}
	return { g, path, chain };
}

// --from <rows.json> --out <pars.json>: rate converted pictures (scripts/mistral-pictures.py) under classique instead.
const fromAt = process.argv.indexOf('--from');
if (fromAt > 0) {
	const pics: Record<string, string[]> = JSON.parse(readFileSync(process.argv[fromAt + 1], 'utf8'));
	const rated: Record<string, Found> = {};
	for (const [key, rows] of Object.entries(pics)) {
		const b = parseRows(rows);
		const found = beam(rows, 'classique', WIDTH);
		const naive = greedyPath(rows, 'classique');
		const best = found && found.path.length <= naive.path.length ? found : naive;
		const f: Found = { par: best.path.length, greedy: naive.path.length, chain: 0, sol: best.path.map(([c, d]) => `${b.chars[c]}${d < 0 ? '<' : '>'}`).join(''), bound: b.chars.length };
		rated[key] = f;
		console.log(`${key.padEnd(14)} par ${String(f.par).padStart(2)} floor ${f.bound} greedy ${String(f.greedy).padStart(2)} gap ${String(f.greedy - f.par).padStart(2)} | ${b.chars.length} colours`);
	}
	writeFileSync(process.argv[process.argv.indexOf('--out') + 1], JSON.stringify(rated, null, '\t'));
	process.exit(0);
}
const out: Record<string, Found> = {};
for (const p of PICTURES) {
	const rows = raster(p);
	const b = parseRows(rows);
	for (const rule of (ALL ? RULES : p.rules).filter((r) => !ONLY || r === ONLY)) {
		const t0 = Date.now();
		const found = beam(rows, rule, WIDTH);
		const naive = greedyPath(rows, rule);
		const best = found && found.path.length <= naive.path.length ? found : naive;
		const bound = rule === 'classique' ? b.chars.length : 1;
		const sol = best.path.map(([c, d]) => `${b.chars[c]}${d < 0 ? '<' : '>'}`).join('');
		const f: Found = { par: best.path.length, greedy: greedy(b, rule), chain: best.chain, sol, bound };
		out[parKey(p, rule)] = f;
		const clumps = groups(b.cells, b.W, b.H).length;
		console.log(`${parKey(p, rule).padEnd(24)} par ${String(f.par).padStart(2)} floor ${bound} greedy ${String(f.greedy).padStart(2)} gap ${String(f.greedy - f.par).padStart(2)} | ${b.chars.length} colours, ${count(b.cells)} cubes, ${clumps} cubes in clumps of 3+, ${Date.now() - t0} ms`);
	}
}
if (!ALL) writeFileSync('src/games/mistral/big-pars.json', `${JSON.stringify(out, null, '\t')}\n`);
