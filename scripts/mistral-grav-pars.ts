// « Gravité » (test): pars of the 20 classique levels (exact, BFS) and of the 32×32 pictures (beam search).
// Run: node node_modules/esbuild/bin/esbuild scripts/mistral-grav-pars.ts --bundle --platform=node --format=esm
//      --outfile=<tmp>/grav.mjs && node <tmp>/grav.mjs [--grand <part> <parts> | --merge <parts>]
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { colorsPresent, count, filterMove, gravMove, greedyFilt, greedyGrav, parseRows, solveFilt, solveGrav, squareBoard, startOf, type Board, type Dir, type Grav } from '../src/games/mistral/engine';
import { bigLevels } from '../src/games/mistral/big';
import { SETS } from '../src/games/mistral/levels';

const BEAM = Number(process.env.BEAM ?? 1000);
// RULE=filtre: the Filtre rule (filterMove), written to filt.json / filt-grand.json.
// RULE=billes: Filtre with one colour made of marbles, written to billes.json / billes-grand.json.
const BILLES = process.env.RULE === 'billes';
const FILT = BILLES || process.env.RULE === 'filtre';
const move = FILT ? filterMove : (s: Grav, c: number | null, d: Dir | 0) => gravMove(s, c, d);
const NAME = BILLES ? 'billes' : FILT ? 'filt' : 'grav';
const keyOf = (s: Grav) => `${s.W}:${s.loose}:${String.fromCharCode(...Array.from(s.g, (v) => v + 2))}`;
const colorsLeft = (g: Int8Array, nc: number) => colorsPresent(g, nc).filter(Boolean).length;

/** Fewest moves found keeping the BEAM best boards at each depth: fewest colours left, then fewest cubes. */
function beamGrav(b: Board, marb = 0): { par: number; sol: string } {
	const nc = b.chars.length;
	let layer: { s: Grav; sol: string }[] = [{ s: startOf(b, marb), sol: '' }];
	const seen = new Set<string>();
	for (let depth = 1; depth < 250; depth++) {
		const next: [number, { s: Grav; sol: string }][] = [];
		for (const n of layer) {
			const moves: [Grav | null, string][] = [];
			const pr = colorsPresent(n.s.g, nc);
			for (let c = 0; c < nc; c++) if (pr[c]) moves.push([move(n.s, c, 0), String.fromCharCode(97 + c)]);
			for (const d of [-1, 1] as Dir[]) moves.push([move(n.s, null, d), d < 0 ? '<' : '>']);
			for (const [t, m] of moves) {
				if (!t) continue;
				const sol = n.sol + m;
				if (!count(t.g)) return { par: depth, sol };
				const k = keyOf(t);
				if (seen.has(k)) continue;
				seen.add(k);
				next.push([colorsLeft(t.g, nc) * 100_000 + count(t.g), { s: t, sol }]);
			}
		}
		next.sort((x, y) => x[0] - y[0]);
		layer = next.slice(0, BEAM).map((x) => x[1]);
	}
	throw new Error('no clear within 250 moves');
}

function mostCommon(b: Board): number {
	const n = new Array<number>(b.chars.length).fill(0);
	for (const v of b.cells) if (v >= 0) n[v]++;
	return n.indexOf(Math.max(...n));
}

/** The solution in the colours' letters of the level (the engine's uses a = colour 0). */
const lettered = (sol: string, chars: string[]) => sol.replace(/[a-z]/g, (m) => chars[m.charCodeAt(0) - 97]);

const arg = process.argv.slice(2);
if (arg[0] === '--grand') {
	const [part, parts] = [Number(arg[1]), Number(arg[2])];
	const out = bigLevels('classique')
		.filter((_, i) => i % parts === part)
		.map((lv) => {
			const b = squareBoard(parseRows(lv.rows));
			const t0 = Date.now();
			// Pictures: the most common colour (the background, mostly) is made of marbles; the subject stays cubes.
			const marb = BILLES ? 1 << mostCommon(b) : 0;
			const { par, sol } = beamGrav(b, marb);
			const greedy = FILT ? greedyFilt(b, marb) : greedyGrav(b);
			console.log(`${lv.title.padEnd(18)} ${NAME} ${String(par).padStart(3)} greedy ${String(greedy).padStart(3)} | tilt ${lv.par} / ${lv.greedy} | floor ${b.chars.length} | ${((Date.now() - t0) / 1000).toFixed(0)} s`);
			return { title: lv.title, rows: lv.rows, par, greedy, chain: 0, sol: lettered(sol, b.chars), bound: b.chars.length, tiltPar: lv.par, tiltGreedy: lv.greedy, ...(BILLES ? { marb: b.chars[mostCommon(b)] } : {}) };
		});
	writeFileSync(join(tmpdir(), `mistral-${NAME}-grand-${part}.json`), JSON.stringify(out));
} else if (arg[0] === '--merge') {
	const all = Array.from({ length: Number(arg[1]) }, (_, i) => JSON.parse(readFileSync(join(tmpdir(), `mistral-${NAME}-grand-${i}.json`), 'utf8'))).flat();
	all.sort((a, b) => a.greedy - a.par - (b.greedy - b.par) || a.par - b.par);
	for (const p of all) console.log(`${p.title.padEnd(24)} | ${String(p.tiltPar).padStart(3)} ${String(p.tiltGreedy).padStart(4)} | ${String(p.par).padStart(3)} ${String(p.greedy).padStart(4)} | ${p.bound}`);
	writeFileSync(`src/games/mistral/${NAME}-grand.json`, `${JSON.stringify(all.map(({ tiltPar, tiltGreedy, ...p }) => (void tiltPar, void tiltGreedy, p)))}\n`);
} else if (arg[0] === '--billes') {
	// Each colour made of marbles in turn, then all of them: exact pars on the square board (marbles roll into the
	// padding, so the square frame is not the same game as the bare picture here).
	const [part, parts] = [Number(arg[1]), Number(arg[2])];
	const base = JSON.parse(readFileSync('src/games/mistral/filt.json', 'utf8')) as { title: string; par: number; greedy: number }[];
	const out = SETS.classique
		.map((lv, i) => [lv, i] as const)
		.filter(([, i]) => i % parts === part)
		.map(([lv, i]) => {
			const b = squareBoard(parseRows(lv.rows));
			const nc = b.chars.length;
			const opts = [...Array.from({ length: nc }, (_, c) => 1 << c), (1 << nc) - 1].map((marb) => {
				const a = solveFilt(b, 8_000_000, marb);
				if (!a) throw new Error(`${lv.title} ${marb}: no proof`);
				return { marb, par: a.par, greedy: greedyFilt(b, marb), sol: a.sol };
			});
			const one = opts.slice(0, nc);
			const pick = one.reduce((x, y) => (y.greedy - y.par > x.greedy - x.par || (y.greedy - y.par === x.greedy - x.par && y.par > x.par) ? y : x));
			const cell = (o: (typeof opts)[number]) => `${String(o.par).padStart(2)}/${String(o.greedy).padStart(2)}`;
			console.log(`${lv.title.padEnd(16)} cubes ${String(base[i].par).padStart(2)}/${String(base[i].greedy).padStart(2)} | ${one.map((o, c) => `${b.chars[c]} ${cell(o)}`).join('  ')} | all ${cell(opts[nc])} | pick ${b.chars[31 - Math.clz32(pick.marb)]} | floor ${nc}`);
			return { i, title: lv.title, rows: lv.rows, par: pick.par, greedy: pick.greedy, chain: 0, sol: lettered(pick.sol, b.chars), marb: b.chars[31 - Math.clz32(pick.marb)], cubes: base[i].par, opts: opts.map((o) => [o.par, o.greedy]) };
		});
	writeFileSync(join(tmpdir(), `mistral-billes-${part}.json`), JSON.stringify(out));
} else if (arg[0] === '--billes-merge') {
	const all = Array.from({ length: Number(arg[1]) }, (_, i) => JSON.parse(readFileSync(join(tmpdir(), `mistral-billes-${i}.json`), 'utf8'))).flat();
	all.sort((a, b) => a.i - b.i);
	writeFileSync('src/games/mistral/billes.json', `${JSON.stringify(all.map(({ i, cubes, opts, ...p }) => (void i, void cubes, void opts, p)))}\n`);
	for (const p of all) console.log(`${p.title.padEnd(16)} cubes ${String(p.cubes).padStart(2)} | ${p.opts.map((o: number[]) => `${String(o[0]).padStart(2)}/${String(o[1]).padStart(2)}`).join('  ')} | pick ${p.marb} ${p.par}/${p.greedy}`);
} else {
	const out = SETS.classique.map((lv) => {
		const b = parseRows(lv.rows);
		const a = FILT ? solveFilt(b, 5_000_000) : solveGrav(b, 5_000_000);
		if (!a) throw new Error(`${lv.title}: no proof`);
		const greedy = FILT ? greedyFilt(b) : greedyGrav(b);
		const gv = FILT ? solveGrav(b, 5_000_000)?.par : null;
		console.log(`${lv.title.padEnd(16)} ${NAME} ${String(a.par).padStart(2)} greedy ${String(greedy).padStart(2)}${FILT ? ` | gravite ${gv}` : ''} | tilt ${String(lv.par).padStart(2)} | floor ${b.chars.length}`);
		return { title: lv.title, rows: lv.rows, par: a.par, greedy, chain: 0, sol: lettered(a.sol, b.chars) };
	});
	writeFileSync(`src/games/mistral/${NAME}.json`, `${JSON.stringify(out)}\n`);
}
