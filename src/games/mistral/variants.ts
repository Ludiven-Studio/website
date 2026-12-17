// Le Mistral's test variants: which levels each rule plays, and the ?test panel's choices kept in the browser.
import { bigLevels } from './big';
import BILLES_GRAND from './billes-grand.json';
import BILLES_LEVELS from './billes.json';
import type { Rule } from './engine';
import FILT_GRAND from './filt-grand.json';
import FILT_LEVELS from './filt.json';
import GRAV_GRAND from './grav-grand.json';
import GRAV_LEVELS from './grav.json';
import { SETS, type Level } from './levels';
import TOUR_GRAND from './tour-grand.json';
import TOUR_LEVELS from './tour.json';

export const TEST_KEY = 'mistral:test';

export type AnyLevel = Level & { bound?: number; marb?: string };

export interface TestPrefs {
	regle: string;
	grand: boolean;
	billes: boolean;
	bac: boolean;
	niveau: number;
	/** The level's title: each rule's picture series has its own order, so the index alone may name another picture. */
	titre?: string;
}

/** The levels of a rule: its small set, or its pictures; Filtre with marbles has its own. */
export function levelsFor(rule: string, grand: boolean, billes: boolean): AnyLevel[] {
	if (rule === 'filtre') return billes ? (grand ? BILLES_GRAND : BILLES_LEVELS) : grand ? FILT_GRAND : FILT_LEVELS;
	if (rule === 'gravite') return grand ? GRAV_GRAND : GRAV_LEVELS;
	if (rule === 'tour') return grand ? TOUR_GRAND : TOUR_LEVELS;
	const r: Rule = rule === 'roule' || rule === 'rassemble' ? rule : 'classique';
	return grand ? bigLevels(r) : SETS[r];
}

/** The page's query for a set of choices: the same level, found by its title in the target series. */
export function testUrl(p: TestPrefs): string {
	const q = ['test', `regle=${p.regle}`];
	const billes = p.billes && p.regle === 'filtre';
	if (p.grand) q.push('grand');
	if (billes) q.push('billes');
	if (!p.bac) q.push('sansbac');
	const set = levelsFor(p.regle, p.grand, billes);
	const byTitle = p.titre === undefined ? -1 : set.findIndex((l) => l.title === p.titre);
	const n = byTitle >= 0 ? byTitle : p.niveau < set.length ? p.niveau : -1;
	if (n >= 0) q.push(`niveau=${n + 1}`);
	return `?${q.join('&')}`;
}

export function readTest(): TestPrefs | null {
	try {
		return JSON.parse(localStorage.getItem(TEST_KEY) ?? 'null') as TestPrefs | null;
	} catch {
		return null;
	}
}

export function writeTest(p: TestPrefs): void {
	try {
		localStorage.setItem(TEST_KEY, JSON.stringify(p));
	} catch {
		/* private mode */
	}
}
