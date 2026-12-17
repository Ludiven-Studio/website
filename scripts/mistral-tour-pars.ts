// « Tour complet » (test): the 20 classique levels with their par proven under the roll rule (engine.ts solveTour).
// Run: node node_modules/esbuild/bin/esbuild scripts/mistral-tour-pars.ts --bundle --platform=node --format=esm
//      --outfile=<tmp>/tour.mjs && node <tmp>/tour.mjs
//      --grand <part> <parts>: the 32×32 pictures, best found by beam search (too big to prove), one part of them,
//      written to <tmp>/mistral-tour-grand-<part>.json; --merge <parts> joins them into tour-grand.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { colorsPresent, count, greedyTour, parseRows, roll, solveTour, squareBoard, type Board, type Dir } from '../src/games/mistral/engine';
import { bigLevels } from '../src/games/mistral/big';
import { SETS } from '../src/games/mistral/levels';

const BEAM = Number(process.env.BEAM ?? 1000);
const keyOf = (g: Int8Array) => String.fromCharCode(...Array.from(g, (v) => v + 2));
const colorsLeft = (g: Int8Array, nc: number) => colorsPresent(g, nc).filter(Boolean).length;

/** Fewest rolls found keeping the BEAM best boards at each depth: fewest colours left, then fewest cubes. */
function beamTour(b: Board): { par: number; sol: string } {
	const nc = b.chars.length;
	let layer: { g: Int8Array; sol: string }[] = [{ g: b.cells, sol: '' }];
	const seen = new Set<string>();
	for (let depth = 1; depth < 200; depth++) {
		const next: [number, { g: Int8Array; sol: string }][] = [];
		for (const n of layer) {
			const pr = colorsPresent(n.g, nc);
			for (let c = 0; c < nc; c++) {
				if (!pr[c]) continue;
				for (const d of [-1, 1] as Dir[]) {
					const r = roll(n.g, b.W, b.H, c, d);
					const sol = `${n.sol}${b.chars[c]}${d < 0 ? '<' : '>'}`;
					if (!count(r.g)) return { par: depth, sol };
					const k = keyOf(r.g);
					if (seen.has(k)) continue;
					seen.add(k);
					next.push([colorsLeft(r.g, nc) * 100_000 + count(r.g), { g: r.g, sol }]);
				}
			}
		}
		next.sort((x, y) => x[0] - y[0]);
		layer = next.slice(0, BEAM).map((x) => x[1]);
	}
	throw new Error('no clear within 200 rolls');
}

const arg = process.argv.slice(2);
if (arg[0] === '--grand') {
	const [part, parts] = [Number(arg[1]), Number(arg[2])];
	const pics = bigLevels('classique').filter((_, i) => i % parts === part);
	const out = pics.map((lv) => {
		const b = squareBoard(parseRows(lv.rows));
		const t0 = Date.now();
		const { par, sol } = beamTour(b);
		const greedy = greedyTour(b);
		console.log(`${lv.title.padEnd(18)} tour ${String(par).padStart(3)} greedy ${String(greedy).padStart(3)} | tilt ${String(lv.par).padStart(3)} greedy ${String(lv.greedy).padStart(3)} | floor ${b.chars.length} | ${((Date.now() - t0) / 1000).toFixed(0)} s`);
		return { title: lv.title, rows: lv.rows, par, greedy, chain: 0, sol, bound: b.chars.length, tiltPar: lv.par, tiltGreedy: lv.greedy };
	});
	writeFileSync(join(tmpdir(), `mistral-tour-grand-${part}.json`), JSON.stringify(out));
	process.exit(0);
}
if (arg[0] === '--merge') {
	const all = Array.from({ length: Number(arg[1]) }, (_, i) => JSON.parse(readFileSync(join(tmpdir(), `mistral-tour-grand-${i}.json`), 'utf8'))).flat();
	all.sort((a, b) => a.greedy - a.par - (b.greedy - b.par) || a.par - b.par);
	for (const p of all) console.log(`${p.title.padEnd(18)} | ${String(p.tiltPar).padStart(3)} ${String(p.tiltGreedy).padStart(4)} | ${String(p.par).padStart(3)} ${String(p.greedy).padStart(4)} | ${p.bound}`);
	writeFileSync('src/games/mistral/tour-grand.json', `${JSON.stringify(all.map(({ tiltPar, tiltGreedy, ...p }) => (void tiltPar, void tiltGreedy, p)))}\n`);
	process.exit(0);
}

const out = SETS.classique.map((lv) => {
	const b = parseRows(lv.rows);
	const s = solveTour(b, 5_000_000);
	if (!s) throw new Error(`${lv.title}: no proof`);
	const sol = s.path.map(([c, d]) => `${b.chars[c]}${d < 0 ? '<' : '>'}`).join('');
	const greedy = greedyTour(b);
	console.log(`${lv.title.padEnd(16)} par ${String(s.par).padStart(2)} (tilt ${String(lv.par).padStart(2)}) greedy ${greedy} floor ${b.chars.length}`);
	return { title: lv.title, rows: lv.rows, par: s.par, greedy, chain: 0, sol };
});
writeFileSync('src/games/mistral/tour.json', `${JSON.stringify(out)}\n`);
