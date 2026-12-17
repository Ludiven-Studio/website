// Pétanque Game's rated matches ruled by the server (docs/classement-serveur.md in the game's repo; Raphaël, 15/12): a
// player who leaves a match they are losing takes the loss even if they never open the game again.

/** As the game's Core/Rating.cs. */
export const START = 1000, PROVISIONAL = 10, K_NEW = 40, K_SETTLED = 20, FLOOR = 100;
/** One side's word alone counts once the other has said nothing for this long; a match nobody ended is dropped. */
export const ALONE_MS = 10 * 60_000, STALE_MS = 24 * 3600_000;
/** A win said this long before the other word stands against it (Pétanque Game's docs/classement-fins.md, 17/12): a phone
 *  that dropped says its word only once back, and its win then came of the other's leave; the side that stayed says its
 *  own at its verdict, some 30 to 55 s after the drop, so the dropped phone's word is never this far ahead of it. */
export const AHEAD_MS = 60_000;
/** A ruled match's ranking lines are written again this long after, over the figure each phone wrote at its end. */
export const AGAIN_MS = 3 * 60_000;
export const MAX_RATING = 5000, MAX_GAMES = 100_000;
/** A player's first rating on the server, taken once from their phone, is at least START - SEED_SPAN (Raphaël's B2, 16/12);
 *  no ceiling since 17/12 (Raphaël: the 1300 cap cut a player's rating by 202, the phone and the ranking disagreeing). */
export const SEED_SPAN = 300;
/** Fair play (Raphaël, 16/12): abandons counted over a rolling week; the one left behind is paid COMP_COINS, at most
 *  COMP_PER_DAY times a UTC day. */
export const ABANDON_WINDOW_MS = 7 * 24 * 3600_000, COMP_COINS = 100, COMP_PER_DAY = 3;
/** The matches a phone asks `mine` the ruling of at most: those it showed « à confirmer » (docs/classement-fins.md M27). */
export const MAX_ASKED = 10;

export type Mode = 'short' | 'classic';
export type Word = 'won' | 'lost' | 'void';
/** How the match ended as this phone saw it: played out; this player left (« Quitter quand même ») or closed the app
 *  (said at the next launch); this phone's own connection failed; the other left or vanished. */
export type How = 'played' | 'left' | 'closed' | 'cut' | 'gone';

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
	/** Null when the phone did not say (before fair play). */
	how?: How | null;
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
export const isHow = (v: unknown): v is How => v === 'played' || v === 'left' || v === 'closed' || v === 'cut' || v === 'gone';
export const isSession = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(v);
export const isPlayer = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(v);
/** A deleted account's place in the matches kept (rated_forget): never a valid player id, never given a rating or a line. */
export const isGone = (player: string): boolean => player.startsWith('gone:');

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

/** A word a void cannot overrule: a result played to its end, or a loss its loser said itself (Pétanque Game's
 *  docs/classement-fins.md, M05, M22; 17/12). A void says only that its phone could not tell who won. */
const stands = (s: Side): boolean => s.word === 'lost' || s.word === 'won' && s.how === 'played';

/** A win said AHEAD_MS or more before the other word, which does not stand on its own: the side that stayed. */
const ahead = (s: Side, o: Side): boolean =>
	s.word === 'won' && !stands(o) && s.wordAt !== null && o.wordAt !== null && o.wordAt - s.wordAt >= AHEAD_MS;

/** A word said alone ALONE_MS or more before the other: a pass at that time would have ruled on it alone. */
const aloneFirst = (s: Side, o: Side): boolean => s.wordAt !== null && o.wordAt !== null && o.wordAt - s.wordAt >= ALONE_MS;

/** Both phones' words, as one winner: the same winner, a void against a word that stands, or a win said well ahead of
 *  the other word; still in doubt, the word said alone ALONE_MS before the other, so the ruling does not hang on when a
 *  pass ran (Pétanque Game's docs/classement-fins.md M37; Raphaël, 17/12); else undefined. */
function agreed(one: Side, two: Side): string | null | undefined {
	const a = winnerBy(one, two.player), b = winnerBy(two, one.player);
	if (a === b) return a;
	if (one.word === 'void' && stands(two)) return b;
	if (two.word === 'void' && stands(one)) return a;
	if (ahead(one, two)) return a;
	if (ahead(two, one)) return b;
	if (aloneFirst(one, two)) return a;
	if (aloneFirst(two, one)) return b;
	return undefined;
}

/** Both phones said, and no one winner comes of it: counted for nobody, and counted against both (the rated_disputes view). */
export function disputed(m: Match): boolean {
	const { one, two } = m;
	return !!two && !!one.word && !!two.word && agreed(one, two) === undefined;
}

/** A first rating as the server takes it from a phone: at least START - SEED_SPAN, its counts and best kept (B2, 17/12). */
export function seeded(t: Tally): Tally {
	const rating = Math.max(START - SEED_SPAN, t.rating);
	return { ...t, rating, best: Math.max(rating, t.best) };
}

/**
 * What the match comes to at `now`: undefined while it waits, else the winner's Unity id, or null for nobody.
 * Both phones agreeing settle it, and so does a void against a result played out or a loss said by its loser, or a win
 * said AHEAD_MS before the other word; any other disagreement counts for nobody; one word alone counts once the other has been silent
 * ALONE_MS (an app killed while losing). A match only one phone said it started (an older version on the other side)
 * counts for nobody (Raphaël's B1, 16/12), once the other's start has had ALONE_MS to come; nothing said in STALE_MS,
 * nobody.
 */
export function ruling(m: Match, now: number): string | null | undefined {
	const { one, two } = m;
	if (!two) {
		if (one.word) return now - (one.wordAt ?? now) < ALONE_MS ? undefined : null;
		return now - m.startedAt >= STALE_MS ? null : undefined;
	}
	if (one.word && two.word) return agreed(one, two) ?? null;
	const said = one.word ? one : two.word ? two : null;
	if (said) {
		if (now - (said.wordAt ?? now) < ALONE_MS) return undefined;
		return winnerBy(said, said === one ? two.player : one.player);
	}
	return now - m.startedAt >= STALE_MS ? null : undefined;
}

/**
 * The ranking lines to write again AGAIN_MS after a match is ruled (docs/classement-fins.md M28): a phone writes its own
 * figure at its end, even for a match the server counted otherwise. Each player's rating the server keeps (null: read it
 * when written), else, for a player it keeps none of in that mode, their phone's at the start, as the server would seed it.
 */
export function againLines(m: Match, held: Set<string>): { player: string; rating: number | null }[] {
	const sides = m.two ? [m.one, m.two] : [m.one];
	return sides.filter((s) => !isGone(s.player))
		.map((s) => ({ player: s.player, rating: held.has(s.player) ? null : seeded(s.tally).rating }));
}

/**
 * Both sides' tallies after the match: `held` the tallies the server keeps; a player's first rated match starts from what
 * their phone said, seeded. Empty when nobody won, or when only one phone said it started. A deleted account's side gets
 * none: the other side's moves against the rating it had. `firsts` holds a new player's tally at their first start in the
 * mode: a match ruled after a later one (its other word awaited) would seed them on a figure their phone had already moved
 * (Codex's review, 17/12).
 */
export function results(
	m: Match, winner: string | null, held: Map<string, Tally>, firsts: Map<string, Tally> = new Map(),
): { player: string; tally: Tally }[] {
	const two = m.two;
	if (winner === null || !two) return [];
	const now = (s: Side): Tally => held.get(s.player) ?? seeded(firsts.get(s.player) ?? s.tally);
	return [m.one, two].filter((s) => !isGone(s.player)).map((s) => ({
		player: s.player,
		tally: applied(now(s), now(s === m.one ? two : m.one).rating, winner === s.player),
	}));
}

/**
 * A match counted for nobody (results empty): each player the server keeps nothing of in that mode is kept as their phone
 * said at the start, seeded, so their next match starts there. Their phone had already counted it: its next start said
 * the moved figure, and the server took that for a first rating (docs/classement-fins.md M34). `firsts` as for results.
 */
export function seeds(m: Match, held: Map<string, Tally>, firsts: Map<string, Tally> = new Map()): { player: string; tally: Tally }[] {
	const sides = m.two ? [m.one, m.two] : [m.one];
	return sides.filter((s) => !isGone(s.player) && !held.has(s.player))
		.map((s) => ({ player: s.player, tally: seeded(firsts.get(s.player) ?? s.tally) }));
}

/**
 * Who abandoned a match ruled for `winner`, or null: the loser who left it or closed the app, or who never came back while
 * the other saw them go. Their own connection failing is no abandon (the match stays lost); nor is anything in a match
 * counted for nobody.
 */
export function abandoner(m: Match, winner: string | null): string | null {
	const two = m.two;
	if (!winner || !two) return null;
	const loser = winner === m.one.player ? two : m.one;
	const stayer = loser === m.one ? two : m.one;
	if (loser.how === 'left' || loser.how === 'closed') return loser.player;
	return !loser.word && stayer.how === 'gone' ? loser.player : null;
}

/**
 * Whether the abandon a ruled match keeps goes once its abandoner's own word, come late, is in `m`: it says their own
 * connection failed, which is no abandon (Pétanque Game's docs/classement-fins.md M32; Raphaël, 17/12). The match stays
 * lost, and the coins the other was owed stay theirs.
 */
export function abandonLifted(m: Match, abandonedBy: string | null): boolean {
	const s = [m.one, m.two].find((x) => x !== null && x.player === abandonedBy);
	return !!s && s.how === 'cut';
}

/** The sessions a phone asks the ruling of: those that read as sessions, each once, MAX_ASKED at most. */
export function askedSessions(v: unknown): string[] {
	return Array.isArray(v) ? [...new Set(v.filter(isSession))].slice(0, MAX_ASKED) : [];
}

/** A ruled match as one of its players sees it: won, lost, or void when it counted for nobody. */
export const resultFor = (winner: string | null, player: string): Word => winner === null ? 'void' : winner === player ? 'won' : 'lost';

/** How long rated play closes after the n-th abandon of a week: 30 min at the 3rd, 2 h at the 4th, 24 h from the 5th. */
export function closesFor(n: number): number {
	return n >= 5 ? 24 * 3600_000 : n === 4 ? 2 * 3600_000 : n === 3 ? 30 * 60_000 : 0;
}

/** A player's abandons of the last week and until when rated play stays closed (0: open), from their abandons' times. */
export function fairPlay(times: number[], now: number): { abandons: number; closedUntil: number } {
	const sorted = [...times].sort((a, b) => a - b);
	let closedUntil = 0;
	sorted.forEach((t, i) => {
		const n = sorted.slice(0, i + 1).filter((u) => u > t - ABANDON_WINDOW_MS).length;
		closedUntil = Math.max(closedUntil, t + closesFor(n));
	});
	return { abandons: sorted.filter((t) => t > now - ABANDON_WINDOW_MS).length, closedUntil: closedUntil > now ? closedUntil : 0 };
}
