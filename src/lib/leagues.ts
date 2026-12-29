// The « Ligues » card of Pétanque Game's project page: each level's bounds as rows, from stats-admin's `leagues`
// action (leagues.mjs), which says how the bounds are found.
import type { LeagueFigures, LeagueFormat, LeagueLadder } from '../../supabase/functions/_shared/leagues.mjs';

/** The gates' cups, as in leagues.mjs: who won the last cup of a level is at the next one. */
const GATES = [3, 7, 11, 15, 19, 23, 27];
/** The game's own names (Grades, AppLocalization FR), Débutant left out: everyone starts there. */
export const LEVELS = ['Amateur', 'Club', 'Départemental', 'Régional', 'National', 'Professionnel'] as const;
export const FORMATS: readonly (readonly [LeagueFormat, string])[] = [[1, 'Tête-à-tête'], [2, 'Doublette'], [3, 'Triplette']];
/** A share of wins on fewer wins than this is noise. */
export const MIN_WINS = 20;

const int = new Intl.NumberFormat('fr-FR');
const NBSP = '\u00a0';

export interface LeagueRow {
	key: string;
	label: string;
	/** The last row is a cup won, not a level reached. */
	last: boolean;
	least: number;
	most: number;
	/** Both bounds over the new phones; null on a part of the time, or without them. */
	share: [number, number] | null;
	/** How many passed this gate, wins and skips, over the gate before's; null for the first one or on too few wins. */
	step: number | null;
}

export function leagueRows(d: LeagueFigures, ladder: LeagueLadder): LeagueRow[] {
	const base = d.all && d.phones ? d.phones : null;
	const passed = ladder.passed ?? ladder.wins;
	return GATES.map((gate, g) => {
		const last = g === GATES.length - 1;
		const before = g ? passed[GATES[g - 1]] : 0;
		return {
			key: String(gate),
			label: last ? 'Dernière coupe gagnée' : LEVELS[g],
			last,
			least: ladder.least[g],
			most: ladder.most[g],
			share: base ? [Math.min(1, ladder.least[g] / base), Math.min(1, ladder.most[g] / base)] : null,
			step: before >= MIN_WINS ? passed[gate] / before : null,
		};
	});
}

/** « entre 12 et 41 », « 5 au plus », « aucun ». Never one exact number: the bounds are all that is known. */
export function rangeText(least: number, most: number): string {
	if (!most) return 'aucun';
	return least > 0 && least < most ? `entre ${int.format(least)} et ${int.format(most)}` : `${int.format(most)} au plus`;
}

const oneDigit = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const points = (r: number): string => (r > 0 && r < 0.001 ? 'moins de 0,1' : r < 0.1 ? oneDigit.format(r * 100) : String(Math.round(r * 100)));

/** « 0,3 à 1,1 % », one figure when both round to it. */
export function shareText([a, b]: [number, number]): string {
	if (!b) return `0${NBSP}%`;
	const low = points(a), high = points(b);
	return low === high || a === 0 ? `${low === high ? '' : `jusqu'à${NBSP}`}${high}${NBSP}%` : `${low} à ${high}${NBSP}%`;
}

/** Cups can be won again for the coins, so more wins at a gate than at the one before can happen. */
export function stepText(step: number | null): string {
	if (step === null) return '–';
	return step > 1 ? `plus de 100${NBSP}%` : `${Math.round(step * 100)}${NBSP}%`;
}
