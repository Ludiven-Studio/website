// Builds Le Mistral's classique boards with a proven par: the 100 levels (src/games/mistral/niveaux.json) and the daily
// pools by weekday tier (src/games/mistral/defis.json). Random settled boards, solved by the exact BFS of engine.ts; a
// board is kept when its par and its gap to the greedy player fall in its band. Seeded: a rerun gives the same files.
// The proof stops at 9×7 with 6 colours (measured 17-12-2026: 12/12 proven, ≤ 8 s; 10×8 only 5/12, ~1 min each).
// Run: node node_modules/esbuild/bin/esbuild scripts/mistral-levels.ts --bundle --platform=node --format=esm
//      --outfile=<tmp>/levels.mjs && node <tmp>/levels.mjs <job>   (job: levels | daily0 | daily1 | daily2 | merge)
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { greedy, parseRows, solve } from '../src/games/mistral/engine';
import { SETS, type Level } from '../src/games/mistral/levels';

interface Band { W: number; H: number; colours: number; par: [number, number]; gap: number; count: number }

const LETTERS = 'tygbwkr';
const PART = (job: string) => join(tmpdir(), `mistral-${job}.json`);

function rng(seed: number) {
	let s = seed >>> 0;
	return () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
}

/** A settled board: columns of random heights, colours in vertical runs so it reads like a little building. */
function board(r: () => number, W: number, H: number, nc: number): string[] {
	for (;;) {
		const cols: string[][] = [];
		for (let x = 0; x < W; x++) {
			const h = Math.max(1, Math.round(H * (0.5 + 0.5 * r())));
			const col: string[] = [];
			let c = LETTERS[Math.floor(r() * nc)];
			for (let y = 0; y < h; y++) {
				if (r() < 0.55) c = LETTERS[Math.floor(r() * nc)];
				col.push(c);
			}
			cols.push(col);
		}
		const rows = Array.from({ length: H }, (_, y) => cols.map((c) => c[H - 1 - y] ?? '.').join(''));
		if (new Set(rows.join('').replace(/\./g, '')).size === nc && !rows[0].split('').every((c) => c === '.')) return rows;
	}
}

function fill(band: Band, seed: number, seen: Set<string>, label: string): Level[] {
	const r = rng(seed);
	const out: Level[] = [];
	let tries = 0;
	while (out.length < band.count) {
		tries++;
		const rows = board(r, band.W, band.H, band.colours);
		const key = rows.join('/');
		if (seen.has(key)) continue;
		const b = parseRows(rows);
		const s = solve(b, 2_000_000);
		if (!s || s.par < band.par[0] || s.par > band.par[1]) continue;
		const g = greedy(b);
		if (g - s.par < band.gap) continue;
		seen.add(key);
		const sol = s.path.map(([c, d]) => `${b.chars[c]}${d < 0 ? '<' : '>'}`).join('');
		out.push({ title: '', rows, par: s.par, greedy: g, chain: 0, sol });
		if (out.length % 10 === 0) console.log(`${label}: ${out.length}/${band.count} after ${tries} boards`);
	}
	return out;
}

// Levels 4-100 mix the 17 hand-kept levels with 80 new ones, ordered by par then gap; 1-3 stay the teaching levels.
const LEVEL_BANDS: Band[] = [
	{ W: 7, H: 5, colours: 4, par: [5, 8], gap: 1, count: 15 },
	{ W: 8, H: 6, colours: 5, par: [8, 11], gap: 2, count: 25 },
	{ W: 9, H: 7, colours: 5, par: [10, 13], gap: 3, count: 20 },
	{ W: 9, H: 7, colours: 6, par: [12, 15], gap: 4, count: 20 },
];
// Daily tiers (Mon/Tue, Wed-Fri, Sat/Sun): a year of each, walked by dailyTierOrdinal.
const DAILY_BANDS: Band[] = [
	{ W: 8, H: 6, colours: 5, par: [8, 11], gap: 2, count: 106 },
	{ W: 9, H: 7, colours: 5, par: [10, 13], gap: 3, count: 158 },
	{ W: 9, H: 7, colours: 6, par: [12, 15], gap: 4, count: 106 },
];

const NAMES = [
	'Le puits', 'La fontaine', 'La placette', 'Le moulin', 'La bergerie', 'Le mas', 'La bastide', 'La chapelle', 'Le campanile',
	'Les ruelles', 'Le marché', 'La treille', 'Le pressoir', 'La magnanerie', 'Le four à pain', 'Les restanques', 'La calade',
	'Le portail', 'La glacière', 'Le cloître', 'La tonnelle', 'Le belvédère', 'La poterne', 'Le bastion', 'La tour de guet',
	'Le colombier', 'La source', 'Le canal', 'L\'écluse', 'Le pont-levis', 'La grange', 'Le cellier', 'La cave', 'Le grenier',
	'La forge', 'L\'atelier', 'La boulangerie', 'L\'épicerie', 'Le café', 'La mairie', 'L\'école', 'La poste', 'Le kiosque',
	'Le jeu de boules', 'La promenade', 'Les platanes', 'Le cours', 'Le quai', 'Le port', 'La jetée', 'Le phare', 'La digue',
	'Les salins', 'La cabane', 'Le hameau', 'Le col', 'La crête', 'Le belvédère haut', 'La garrigue', 'Les oliviers',
	'Les vignes', 'Les lavandes', 'Le verger', 'La ferme', 'Le pigeonnier rond', 'Les bories', 'Le prieuré', 'L\'abbaye',
	'Le donjon', 'La courtine', 'Les mâchicoulis', 'Le chemin de ronde', 'La porte haute', 'Le vieux bourg', 'La rue basse',
	'Les toits rouges', 'La grand-rue', 'Le beffroi neuf', 'La tour carrée', 'Le sommet',
];

const job = process.argv[2];
if (job === 'levels') {
	const seen = new Set(SETS.classique.map((l) => l.rows.join('/')));
	const made = LEVEL_BANDS.flatMap((b, i) => fill(b, 1000 + i, seen, `levels band ${i}`));
	writeFileSync(PART(job), JSON.stringify(made));
} else if (job?.startsWith('daily')) {
	const t = Number(job.slice(5));
	writeFileSync(PART(job), JSON.stringify(fill(DAILY_BANDS[t], 5000 + t, new Set(), `daily tier ${t}`)));
} else if (job === 'merge') {
	const made: Level[] = JSON.parse(readFileSync(PART('levels'), 'utf8'));
	const kept = SETS.classique;
	const rest = [...kept.slice(3), ...made].sort((a, b) => a.par - b.par || a.greedy - a.par - (b.greedy - b.par));
	let n = 0;
	const levels = [...kept.slice(0, 3), ...rest].map((l) => ({ ...l, title: l.title || NAMES[n++] }));
	if (levels.length !== 100 || n > NAMES.length) throw new Error(`${levels.length} levels, ${n} names`);
	writeFileSync('src/games/mistral/niveaux.json', `${JSON.stringify(levels.map(({ title, rows, par, greedy, sol }) => ({ title, rows, par, greedy, sol })))}\n`);
	const tiers = [0, 1, 2].map((t) => (JSON.parse(readFileSync(PART(`daily${t}`), 'utf8')) as Level[]).map(({ rows, par, greedy, sol }) => ({ rows, par, greedy, sol })));
	writeFileSync('src/games/mistral/defis.json', `${JSON.stringify(tiers)}\n`);
	console.log(`levels: par ${levels.map((l) => l.par).join(' ')}`);
	console.log(`daily tiers: ${tiers.map((t) => t.length).join(' / ')}`);
} else throw new Error('job: levels | daily0 | daily1 | daily2 | merge');
