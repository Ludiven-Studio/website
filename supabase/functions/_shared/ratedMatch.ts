// Pétanque Game's rated matches ruled by the server (docs/classement-serveur.md in the game's repo; Raphaël, 15/12): a
// player who leaves a match they are losing takes the loss even if they never open the game again.

/** As the game's Core/Rating.cs. */
export const START = 1000, PROVISIONAL = 10, K_NEW = 40, K_SETTLED = 20, FLOOR = 100;
/** One side's word alone counts once the other has said nothing for this long (Raphaël, 18/12: 10 min was long); a match
 *  nobody ended is dropped. */
export const ALONE_MS = 5 * 60_000, STALE_MS = 24 * 3600_000;
/** The wait for the other's word when both phones' last score reports agree and the silent side could not have won in the
 *  end being played: long enough for an honest second verdict (the 30 s wait, up to 15 s of proof, the network). */
export const CLEAR_MS = 2 * 60_000;
/** Neither phone said how it ended: the last agreed score rules this long after it came (Raphaël, 18/12). */
export const BOTH_SILENT_MS = 30 * 60_000;
/** The points one end can give a side in a tête-à-tête: its three boules. */
export const HAND = 3;
/** Each mode's target. */
export const TARGET: Record<'short' | 'classic', number> = { short: 7, classic: 13 };
export const MAX_ENDS = 99;
/** A win said this long before the other word stands against it (Pétanque Game's docs/classement-fins.md, 17/12): a phone
 *  that dropped says its word only once back, and its win then came of the other's leave; the side that stayed says its
 *  own at its verdict, some 30 to 55 s after the drop, so the dropped phone's word is never this far ahead of it. */
export const AHEAD_MS = 60_000;

/** How long score reports of ends the sayer's phone never reached hold a word's clock back (since). */
export const PUSH_MS = 60 * 60_000;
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
 *  (said at the next launch); this phone's own connection failed; the other left or vanished; the other left while their
 *  board may have ended the match (a guest's EndUnsure, 1.0.34: a void that is no abandon unless the score says so); one
 *  side gave the match up with « Abandonner la partie » (1.0.36), said by both phones: no abandon. The winner's word rules
 *  as « gone » does and never stronger, so a forged one wins nothing a forged « gone » could not, and pays no abandon
 *  (Pétanque Game's docs/classement-fins.md M47; Raphaël, 21/12). */
export type How = 'played' | 'left' | 'closed' | 'cut' | 'gone' | 'unsure' | 'conceded';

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
	/** The last score this side's phone reported (1.0.34: after each end, and with its end word). */
	score?: Score | null;
}

/** A score as one phone saw it after an end: the end's number, its own points and the other's, when it came (ms). */
export interface Score {
	end: number;
	me: number;
	them: number;
	at: number;
}

/** The latest end both phones reported alike: its number, each side's points, when the later of the two reports came. */
export interface Agreed {
	end: number;
	one: number;
	two: number;
	at: number;
}

export interface Match {
	startedAt: number;
	one: Side;
	two: Side | null;
	/** The other's Unity id as the first side said it. */
	other: string;
	/** The mode's target, 7 or 13; absent, no score counts. */
	target?: number;
	/** The latest end both phones reported alike, read from the journal's history; absent, from their last reports. */
	agreed?: Agreed | null;
}

export const BOARDS: Record<Mode, string> = { short: 'elo_short', classic: 'elo_classic' };
/** The board older versions read: the last rating moved. */
export const LAST_BOARD = 'elo';

export const isMode = (v: unknown): v is Mode => v === 'short' || v === 'classic';
export const isWord = (v: unknown): v is Word => v === 'won' || v === 'lost' || v === 'void';
export const isHow = (v: unknown): v is How =>
	v === 'played' || v === 'left' || v === 'closed' || v === 'cut' || v === 'gone' || v === 'unsure' || v === 'conceded';
export const isSession = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(v);
export const isPlayer = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(v);
/** A deleted account's place in the matches kept (rated_forget): never a valid player id, never given a rating or a line. */
export const isGone = (player: string): boolean => player.startsWith('gone:');

const whole = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** A score a phone sent for an end (`end`, `me`, `them` of its body), or null when it cannot be one. */
export function parseScore(b: Record<string, unknown>, endKey = 'end'): { end: number; me: number; them: number } | null {
	const end = b[endKey], me = b.me, them = b.them;
	if (!whole(end, 1, MAX_ENDS) || !whole(me, 0, TARGET.classic + HAND) || !whole(them, 0, TARGET.classic + HAND)) return null;
	return { end, me, them };
}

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

/** A word said alone gives the match to: its own word's winner, and for a void the side that said it, the one that stayed
 *  while the other went silent (Raphaël, 18/12: « celui qui reste connecté gagne »); a void its sayer left on, nobody; a
 *  win played out that the agreed score makes impossible, nobody (Codex, 18/12). A win because the other left is no
 *  claim on the score: it wins as a void said alone would (Raphaël, 19/12), and so does a win the other gave up (M47). */
function loneWinner(m: Match, said: Side, other: string): string | null {
	if (said.word === 'won') return impossible(m, said) ? null : said.player;
	if (said.word === 'lost') return other;
	return said.how === 'left' || said.how === 'closed' ? null : said.player;
}

/** The latest end both phones reported alike: each side's points then, and when the later report came. From the journal
 *  (Match.agreed) when the server has it, else both phones' last reports when they are of the same end and agree. */
export function agreedScore(m: Match): Agreed | null {
	if (m.agreed !== undefined) return m.agreed;
	const a = m.one.score, b = m.two?.score;
	if (!a || !b || a.end !== b.end || a.me !== b.them || a.them !== b.me) return null;
	return { end: a.end, one: a.me, two: b.me, at: Math.max(a.at, b.at) };
}

/** Both phones reported the same end with different scores: never used to rule, and listed for the fair-play pass. */
export function scoresDiffer(m: Match): boolean {
	const a = m.one.score, b = m.two?.score;
	return !!a && !!b && a.end === b.end && (a.me !== b.them || a.them !== b.me);
}

/** Whether `side` could not have won the match in the end being played: the agreed score leaves it more than a hand short
 *  of the target (« à 6-3, celui qui a 3 s'en va : c'est celui qui a 6 qui gagne », Raphaël, 18/12). */
export function outOfReach(m: Match, side: Side): boolean {
	const s = agreedScore(m);
	if (s === null || !m.target) return false;
	return (side === m.one ? s.one : s.two) + HAND < m.target;
}

/** How long a word said alone waits for the other side's: shorter when that side could not have won in that end. */
export const waitFor = (m: Match, silent: Side): number => outOfReach(m, silent) ? CLEAR_MS : ALONE_MS;

/** From when a word counts as said alone: its time, or the other side's last score report if that came later. A word said
 *  while the other phone still reported ends was said in a match still played (a forged early « won »: F14), and its
 *  clock starts again with each report. Reports of ends the sayer's phone never reached hold it back PUSH_MS at most:
 *  ends one phone reports alone must not hold a ruling back for ever (Codex, 18/12). */
function since(s: Side, o: Side): number {
	const at = s.wordAt ?? 0;
	if (!o.score) return at;
	const theirs = s.score && o.score.end <= s.score.end + 1 ? o.score.at : Math.min(o.score.at, at + PUSH_MS);
	return Math.max(at, theirs);
}

/** A word a void cannot overrule: a result played to its end, or a loss its loser said itself (Pétanque Game's
 *  docs/classement-fins.md, M05, M22; 17/12). A void says only that its phone could not tell who won. A win « played »
 *  the agreed score makes impossible (its sayer out of reach of the target in the next end) does not stand, nor a win
 *  the other gave up: only its winner says so (M47). */
const stands = (m: Match, s: Side): boolean => s.word === 'lost' || s.word === 'won' && s.how === 'played' && !outOfReach(m, s);

/** A win said as played out while its sayer was out of reach of the target: the score says it cannot be (Codex, 18/12). */
const impossible = (m: Match, s: Side): boolean => s.word === 'won' && s.how === 'played' && outOfReach(m, s);

/** A win said AHEAD_MS or more before the other word, which does not stand on its own: the side that stayed. Never a win
 *  played out the agreed score makes impossible (Codex, 18/12). */
const ahead = (m: Match, s: Side, o: Side): boolean =>
	s.word === 'won' && !impossible(m, s) && !stands(m, o) && s.wordAt !== null && o.wordAt !== null && o.wordAt - since(s, o) >= AHEAD_MS;

/** A word said alone for as long as a lone word waits before the other came: a pass then would have ruled on it alone. The
 *  other's score reports count only up to then: the server takes none once the match is due (rated-match keepScore). */
const aloneFirst = (m: Match, s: Side, o: Side): boolean =>
	s.wordAt !== null && o.wordAt !== null && o.wordAt - since(s, o) >= waitFor(m, o);

/** When a match nobody has said a word on is ruled on its agreed score: BOTH_SILENT_MS after the last report of either
 *  phone (a match still reported is still played); null without an agreed score. */
function silentDue(m: Match): number | null {
	const s = agreedScore(m);
	return s === null ? null : Math.max(s.at, m.one.score?.at ?? 0, m.two?.score?.at ?? 0) + BOTH_SILENT_MS;
}

/** Whether the match is ruled on its agreed score: no word came before that score's deadline. A word that comes after
 *  it changes nothing, as a pass may already have ruled. */
function bySilence(m: Match): boolean {
	const due = silentDue(m);
	return due !== null && Math.min(m.one.wordAt ?? Infinity, m.two?.wordAt ?? Infinity) >= due;
}

/** The side ahead on the agreed score, or null on a tie. */
function leader(m: Match): string | null {
	const s = agreedScore(m)!;
	return s.one > s.two ? m.one.player : s.two > s.one ? m.two!.player : null;
}

/** One side at the target on the agreed score: the match was played out to that side. */
function atTarget(m: Match): string | null {
	const s = agreedScore(m);
	if (s === null || !m.target || !m.two) return null;
	const one = s.one >= m.target, two = s.two >= m.target;
	return one === two ? null : one ? m.one.player : m.two.player;
}

/** Both phones' words, as one winner: first the word said alone long enough before the other, as a pass would have ruled
 *  it (Pétanque Game's docs/classement-fins.md M37; Raphaël, 17/12), so the ruling never hangs on when a pass ran; then
 *  the same winner, a void against a word that stands, a win said well ahead of the other word; still in doubt, the side
 *  the agreed score puts at the target; else undefined. */
function agreed(m: Match): Ruled | undefined {
	const one = m.one, two = m.two!;
	if (aloneFirst(m, one, two)) return { winner: loneWinner(m, one, two.player), by: 'alone first' };
	if (aloneFirst(m, two, one)) return { winner: loneWinner(m, two, one.player), by: 'alone first' };
	const a = winnerBy(one, two.player), b = winnerBy(two, one.player);
	if (a === b) return { winner: a, by: 'same' };
	if (one.word === 'void' && stands(m, two)) return { winner: b, by: 'void yields' };
	if (two.word === 'void' && stands(m, one)) return { winner: a, by: 'void yields' };
	if (ahead(m, one, two)) return { winner: a, by: 'ahead' };
	if (ahead(m, two, one)) return { winner: b, by: 'ahead' };
	const t = atTarget(m);
	return t === null ? undefined : { winner: t, by: 'at target' };
}

/** A ruling and the rule that gave it, for the match's journal (ratedJournal.ts). */
export interface Ruled {
	winner: string | null;
	by: string;
}

/** Both phones said, and no one winner comes of it: counted for nobody, and counted against both (the rated_disputes view,
 *  from the flag rated-match writes as it rules). */
export function disputed(m: Match): boolean {
	const { one, two } = m;
	return !!two && !!one.word && !!two.word && !bySilence(m) && agreed(m) === undefined;
}

/** A first rating as the server takes it from a phone: at least START - SEED_SPAN, its counts and best kept (B2, 17/12). */
export function seeded(t: Tally): Tally {
	const rating = Math.max(START - SEED_SPAN, t.rating);
	return { ...t, rating, best: Math.max(rating, t.best) };
}

/**
 * What the match comes to at `now`: undefined while it waits, else the winner's Unity id, or null for nobody.
 * Both phones agreeing settle it, and so does a void against a result played out or a loss said by its loser, or a win
 * said AHEAD_MS before the other word; any other disagreement counts for nobody. One word alone counts once the other
 * has been silent ALONE_MS, CLEAR_MS when the agreed score says the silent side could not have won in that end; a void
 * alone gives the match to the side that said it, the one that stayed (Raphaël, 18/12: the host's app killed on the last
 * throws, the guest unsure, counted for nobody). Neither word: the last agreed score's leader BOTH_SILENT_MS after it. A
 * match only one phone said it started (an older version on the other side) counts for nobody (Raphaël's B1, 16/12),
 * once the other's start has had ALONE_MS to come; nothing said in STALE_MS, nobody.
 */
export function ruling(m: Match, now: number): string | null | undefined {
	return decide(m, now)?.winner;
}

/** As ruling, with the rule that gave it: undefined while the match waits. */
export function decide(m: Match, now: number): Ruled | undefined {
	const { one, two } = m;
	if (!two) {
		if (one.word) return now - (one.wordAt ?? now) < ALONE_MS ? undefined : { winner: null, by: 'one start' };
		return now - m.startedAt >= STALE_MS ? { winner: null, by: 'stale' } : undefined;
	}
	// Both phones reported the match's last end: its result is known, whatever is said (Codex, 18/12).
	const done = atTarget(m);
	if (done !== null) return { winner: done, by: 'at target' };
	if (bySilence(m) || !one.word && !two.word && silentDue(m) !== null) {
		return now >= silentDue(m)! ? { winner: leader(m), by: 'silence' } : undefined;
	}
	if (one.word && two.word) return agreed(m) ?? { winner: null, by: 'dispute' };
	const said = one.word ? one : two.word ? two : null;
	if (said) {
		const silent = said === one ? two : one;
		const wait = waitFor(m, silent);
		if (now - since(said, silent) < wait) return undefined;
		return { winner: loneWinner(m, said, silent.player), by: wait === CLEAR_MS ? 'alone, out of reach' : 'alone' };
	}
	return now - m.startedAt >= STALE_MS ? { winner: null, by: 'stale' } : undefined;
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
 * counted for nobody. A host gone while its board may have ended the match (the guest's « unsure ») abandoned it only
 * when the agreed score says it could not have won that end: else it may have won and failed to say so (Codex, 18/12).
 * `by` is the rule that ruled it (decide).
 */
export function abandoner(m: Match, winner: string | null, by?: string): string | null {
	const two = m.two;
	// Ruled on the score after half an hour without a word: a word said after that tells nothing of who left (Codex, 18/12).
	if (!winner || !two || by === 'silence') return null;
	const loser = winner === m.one.player ? two : m.one;
	const stayer = loser === m.one ? two : m.one;
	if (loser.how === 'left' || loser.how === 'closed') return loser.player;
	// A loser's word said after the other's had waited its time alone counts as unsaid, as a pass at that deadline read it,
	// but for their own connection failing (abandonLifted): the abandon never hangs on when a pass ran (Codex, 18/12).
	const late = by === 'alone first' && (loser.wordAt ?? 0) > (stayer.wordAt ?? 0) && loser.how !== 'cut';
	if (loser.word && !late) return null;
	return stayer.how === 'gone' || stayer.how === 'unsure' && outOfReach(m, loser) ? loser.player : null;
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
