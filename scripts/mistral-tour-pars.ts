// « Tour complet » (test): the 20 classique levels with their par proven under the roll rule (engine.ts solveTour).
// Run: node node_modules/esbuild/bin/esbuild scripts/mistral-tour-pars.ts --bundle --platform=node --format=esm
//      --outfile=<tmp>/tour.mjs && node <tmp>/tour.mjs
import { writeFileSync } from 'node:fs';
import { greedyTour, parseRows, solveTour } from '../src/games/mistral/engine';
import { SETS } from '../src/games/mistral/levels';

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
