/**
 * QUILLES DE HUIT — the sporting rules, seniors (F.F.B.S.Q., Comité National Quilles de Huit, Titre II, 15/12/2014).
 * A game is nine « coups » from 1 m to 20 m. At 1 m (« le rabat ») the ball alone is thrown and every skittle counts.
 * Elsewhere the thrower strikes the skittle held in the hand (« la quille joueuse ») with the ball, then throws the ball.
 */
export const COUPS = [1, 5, 5, 10, 10, 10, 15, 15, 20] as const;
export type Distance = (typeof COUPS)[number];
/** Number of the key skittle, first of the middle row. */
export const BONNE = 2;
export const MAX_SCORE = 80;

export interface CoupThrows {
	d: Distance;
	/** Skittles felled by each throw; a cancelled throw fells none. */
	byQuille: number[];
	byBoule: number[];
	/** The played skittle left the field on its way: it is not counted either. */
	quilleCancelled?: boolean;
}
export interface CoupScore { points: number; valid: boolean; dispensed: boolean }

/** Skittles the played one must fell to make « la bonne » unnecessary; null where nothing replaces it. */
export const dispenseAt = (d: Distance): number | null => (d === 10 ? 2 : d >= 15 ? 1 : null);

export function scoreCoup(c: CoupThrows): CoupScore {
	const all = new Set([...c.byQuille, ...c.byBoule]);
	if (c.d === 1) return { points: all.size, valid: true, dispensed: false };
	const need = dispenseAt(c.d);
	const dispensed = need !== null && c.byQuille.length >= need;
	const valid = all.has(BONNE) || dispensed;
	return { points: valid ? all.size + (c.quilleCancelled ? 0 : 1) : 0, valid, dispensed };
}

/** All eight down with the played skittle: nine points, and the ball is not thrown. */
export const ballNeeded = (d: Distance, byQuille: number[]): boolean => d === 1 || byQuille.length < 8;

/** What the thrower has to do, in a few words. */
export function aimText(d: Distance, byQuille: number[] | null): string {
	if (d === 1) return 'Le rabat : la boule seule, toutes les quilles comptent.';
	const need = dispenseAt(d);
	if (byQuille === null) {
		if (need === null) return 'La « bonne » doit tomber, sinon le coup vaut 0.';
		return `Fais tomber la « bonne », ou ${need === 1 ? 'une quille' : 'deux quilles'} avec la quille joueuse.`;
	}
	if (scoreCoup({ d, byQuille, byBoule: [] }).valid) return 'Le coup compte : fais tomber le plus de quilles possible.';
	return 'La « bonne » doit tomber avec la boule, sinon le coup vaut 0.';
}

export const total = (card: (number | null)[]): number => card.reduce<number>((n, p) => n + (p ?? 0), 0);
