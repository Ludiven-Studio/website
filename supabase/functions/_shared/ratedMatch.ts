// Pétanque Game's rated matches ruled by the server (docs/classement-serveur.md in the game's repo; Raphaël, 15/12): a
// player who leaves a match they are losing takes the loss even if they never open the game again.

/** As the game's Core/Rating.cs. */
export const START = 1000, PROVISIONAL = 10, K_NEW = 40, K_SETTLED = 20, FLOOR = 100;
/** One side's word alone counts once the other has said nothing for this long; a match nobody ended is dropped. */
export const ALONE_MS = 10 * 60_000, STALE_MS = 24 * 3600_000;
export const MAX_RATING = 5000, MAX_GAMES = 100_000;

export type Mode = 'short' | 'classic';
export type Word = 'won' | 'lost' | 'void';

export interface Tally {
	rating: number;
	games: number;
	wins: number;
	losses: number;
	best: number;
}

/** One side of a match: its player, what it said at the start, and its word on the end. */
export interface Side {
	player: string;
	tally: Tally;
	/** The other's rating as this side's phone read it from their kit. */
	theirs: number;
	word: Word | null;
	wordAt: number | null;
}

export interface Match {
	startedAt: number;
	one: Side;
	two: Side | null;
	/** The other's Unity id as the first side said it. */
	other: string;
}

export const BOARDS: Record<Mode, string> = { short: 'elo_short', classic: 'elo_classic' };
/** The board older versions read: the last rating moved. */
export const LAST_BOARD = 'elo';

export const isMode = (v: unknown): v is Mode => v === 'short' || v === 'classic';
export const isWord = (v: unknown): v is Word => v === 'won' || v === 'lost' || v === 'void';
export const isSession = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(v);
export const isPlayer = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(v);

const whole = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** A tally a phone sent, or null when it cannot be one. */
export function parseTally(v: unknown): Tally | null {
	if (!v || typeof v !== 'object') return null;
	const t = v as Record<string, unknown>;
	if (!whole(t.rating, 0, MAX_RATING) || !whole(t.games, 0, MAX_GAMES) || !whole(t.wins, 0, MAX_GAMES) ||
		!whole(t.losses, 0, MAX_GAMES) || !whole(t.best, 0, MAX_RATING)) return null;
	return { rating: t.rating, games: t.games, wins: t.wins, losses: t.losses, best: t.best };
}

export const expected = (mine: number, theirs: number): number => 1 / (1 + Math.pow(10, (theirs - mine) / 400));

/** The points a result moves, rounded half away from zero, as Rating.Delta. */
export function delta(mine: number, theirs: number, won: boolean, games: number): number {
	const k = games < PROVISIONAL ? K_NEW : K_SETTLED;
	const x = k * ((won ? 1 : 0) - expected(mine, theirs));
	return Math.sign(x) * Math.round(Math.abs(x));
}

/** The tally after a result, as Rating.Record. */
export function applied(t: Tally, theirs: number, won: boolean): Tally {
	const rating = Math.max(FLOOR, t.rating + delta(t.rating, theirs, won, t.games));
	return {
		rating,
		games: t.games + 1,
		wins: t.wins + (won ? 1 : 0),
		losses: t.losses + (won ? 0 : 1),
		best: Math.max(t.best, rating),
	};
}

/** What a side's word says of who won: that side, the other, or nobody. */
function winnerBy(side: Side, other: string): string | null {
	return side.word === 'won' ? side.player : side.word === 'lost' ? other : null;
}

/**
 * What the match comes to at `now`: undefined while it waits, else the winner's Unity id, or null for nobody.
 * Both phones agreeing settle it; a disagreement counts for nobody; one word alone counts once the other has been silent
 * ALONE_MS (an app killed while losing); a match only one phone told the server of (an older version on the other side)
 * goes by that phone's word at once; nothing said in STALE_MS, nobody.
 */
export function ruling(m: Match, now: number): string | null | undefined {
	const { one, two } = m;
	if (!two) {
		if (one.word) return winnerBy(one, m.other);
		return now - m.startedAt >= STALE_MS ? null : undefined;
	}
	if (one.word && two.word) {
		const a = winnerBy(one, two.player), b = winnerBy(two, one.player);
		return a === b ? a : null;
	}
	const said = one.word ? one : two.word ? two : null;
	if (said) {
		if (now - (said.wordAt ?? now) < ALONE_MS) return undefined;
		return winnerBy(said, said === one ? two.player : one.player);
	}
	return now - m.startedAt >= STALE_MS ? null : undefined;
}

/**
 * Each side the server knows the tally of, after the match: `held` the tallies it keeps (a player's first rated match
 * starts from what their phone said). Only the sides that told the server of the match move. Empty when nobody won.
 */
export function results(m: Match, winner: string | null, held: Map<string, Tally>): { player: string; tally: Tally }[] {
	if (winner === null) return [];
	const sides = m.two ? [m.one, m.two] : [m.one];
	const now = (s: Side): Tally => held.get(s.player) ?? s.tally;
	const out: { player: string; tally: Tally }[] = [];
	for (const s of sides) {
		const other = s === m.one ? m.two : m.one;
		const theirs = other ? now(other).rating : s.theirs;
		out.push({ player: s.player, tally: applied(now(s), theirs, winner === s.player) });
	}
	return out;
}
