/**
 * PETANQUE — the rule book. Pure functions, no physics and no UI: the game settles the boules with
 * the engine, then hands the resting positions here. Every entry point returns a NEW state, so it
 * unit-tests trivially and doubles as the reducer for the online match.
 *
 * The rule that shapes the whole game: after every boule, the side that does NOT hold the point
 * plays again. That is what lets a player throw three in a row, and it is why the AI has to
 * choose between pointing and shooting rather than just alternating.
 */

import { PITCH_L, PITCH_W, inPitch } from './terrain';
import { BOULE_R, JACK_R } from './engine';

export type Side = 0 | 1;
export type Phase = 'throw-jack' | 'place-jack' | 'play' | 'end-done' | 'match-done';

/* The official rules (FIPJP 2027, art. 6 and 7): the jack 6 to 10 m from the circle's inner edge and 50 cm at
   least from any obstacle, the boards included, and the circle's rim 50 cm from them too. */
export const MIN_JACK = 6; // m from the circle's inner edge
export const MAX_JACK = 10;
export const CIRCLE_R = 0.25; // m, the circle's inner radius: the official one is 50 cm across
/** The window measured from the circle's middle, where the game draws and aims it. */
export const JACK_LO = MIN_JACK + CIRCLE_R;
export const JACK_HI = MAX_JACK + CIRCLE_R;
export const EDGE = 0.5; // m the jack must keep from the boards
export const CIRCLE_EDGE = EDGE + CIRCLE_R; // m from the boards to the circle's middle
export const BOULES_PER_SIDE = 3;
const TIE_EPS = 0.001; // 1 mm — below this the umpire calls it equal

/** Anything with a position and an owner. `Boule` from the engine fits as-is. */
export interface Played {
	x: number;
	y: number;
	side: number; // 0 | 1, -1 for the jack
	live: boolean;
	r?: number; // its radius when it is not the standard boule's
}

export interface Match13 {
	scores: [number, number];
	target: number; // 13, or 7 for a short game
	phase: Phase;
	turn: Side;
	jackThrower: Side; // throws the jack and plays the first boule of the end
	circle: { x: number; y: number };
	dir: 1 | -1; // ends alternate direction, otherwise the circle walks off the pitch
	left: [number, number]; // boules still in hand
	lastJack: { x: number; y: number } | null; // where the jack last lay in play, a dead one before it went out
	// the point was null after the last boule, tied or no boule left in play after one had lain there (FIPJP
	// art. 15 and 28): a null point that holds makes the sides take turns
	tied: boolean;
	pointSeen?: boolean; // a boule has lain in play this end
	endNo: number;
	winner: Side | null;
	lastEvent: MatchEvent | null;
}

/** What the umpire just called. Data, not words: the UI says it in the player's language and from
 *  the player's own seat, which online is not always side 0. */
export type MatchEvent =
	| { k: 'jack-short' | 'jack-long' | 'jack-out' | 'jack-edge'; by: Side; place: boolean } // `by` throws it again, or places it
	| { k: 'jack-dead'; side: Side | null; points: number }
	| { k: 'match-won'; side: Side; points: number }
	| { k: 'end'; side: Side | null; points: number };

export const other = (s: Side): Side => (s === 0 ? 1 : 0);

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => {
	const dx = a.x - b.x, dy = a.y - b.y;
	return Math.sqrt(dx * dx + dy * dy);
};

/** The umpire measures to the boule's edge: a bigger boule reaches closer. The plain distance for
 *  the standard size, so only the gap between two makes shows. */
const gap = (b: Played, jack: Played): number => dist(b, jack) - ((b.r ?? BOULE_R) - BOULE_R);

/** What the players read: the gap between the boule and the jack, edge to edge, as Pétanque Game says it. */
export const edgeGap = (b: Played, jack: Played): number => Math.max(0, gap(b, jack) - BOULE_R - (jack.r ?? JACK_R));
/** Below half a millimetre the boule touches the jack, and is said so. */
export const TOUCH_GAP = 0.0005;

/**
 * Keep the circle 50 cm from the boards and where a legal throw still fits on the pitch. Real
 * play moves it back too. The margin matters: clamping to exactly JACK_LO leaves a single legal
 * distance, so a hand placed jack would have nowhere to go.
 */
const ROOM = 1.5;
export function nextCircle(jackY: number, dir: 1 | -1): number {
	const lo = dir === 1 ? CIRCLE_EDGE : EDGE + JACK_LO + ROOM;
	const hi = dir === 1 ? PITCH_L - EDGE - JACK_LO - ROOM : PITCH_L - CIRCLE_EDGE;
	return jackY < lo ? lo : jackY > hi ? hi : jackY;
}

export function initMatch13(target = 13, firstThrower: Side = 0): Match13 {
	return {
		scores: [0, 0],
		target,
		phase: 'throw-jack',
		turn: firstThrower,
		jackThrower: firstThrower,
		circle: { x: PITCH_W / 2, y: CIRCLE_EDGE },
		dir: 1,
		left: [BOULES_PER_SIDE, BOULES_PER_SIDE],
		lastJack: null,
		tied: false,
		endNo: 1,
		winner: null,
		lastEvent: null,
	};
}

export type JackVerdict = 'ok' | 'short' | 'long' | 'out' | 'edge';

export function jackCheck(circle: { x: number; y: number }, jack: { x: number; y: number }): JackVerdict {
	if (!inPitch(jack.x, jack.y)) return 'out';
	// All four boards: the side ones were missed, and a jack against a side plank was accepted.
	if (jack.x < EDGE || jack.x > PITCH_W - EDGE || jack.y < EDGE || jack.y > PITCH_L - EDGE) return 'edge';
	const d = dist(circle, jack);
	if (d < JACK_LO) return 'short';
	if (d > JACK_HI) return 'long';
	return 'ok';
}

/** Who holds the point. `null` = nothing on the ground, `'tie'` = equal to the millimetre. */
export function pointHolder(bs: Played[], jack: Played): Side | null | 'tie' {
	const best: [number, number] = [Infinity, Infinity];
	for (const b of bs) {
		if (!b.live || (b.side !== 0 && b.side !== 1)) continue;
		const d = gap(b, jack);
		if (d < best[b.side]) best[b.side] = d;
	}
	if (best[0] === Infinity && best[1] === Infinity) return null;
	if (Math.abs(best[0] - best[1]) < TIE_EPS) return 'tie';
	return best[0] < best[1] ? 0 : 1;
}

/** Points for the end: 1 per boule closer than the opponent's best. `side: null` = null end. */
export function endScore(bs: Played[], jack: Played): { side: Side | null; points: number } {
	const ds: [number[], number[]] = [[], []];
	for (const b of bs) {
		if (!b.live || (b.side !== 0 && b.side !== 1)) continue;
		ds[b.side].push(gap(b, jack));
	}
	ds[0].sort((a, b) => a - b);
	ds[1].sort((a, b) => a - b);
	const b0 = ds[0][0] ?? Infinity, b1 = ds[1][0] ?? Infinity;
	if (b0 === Infinity && b1 === Infinity) return { side: null, points: 0 };
	if (Math.abs(b0 - b1) < TIE_EPS) return { side: null, points: 0 };
	const side: Side = b0 < b1 ? 0 : 1;
	const rival = side === 0 ? b1 : b0;
	// The same millimetre as the point: a boule that close to the rival's best is level with it.
	return { side, points: ds[side].filter((d) => d < rival - TIE_EPS).length };
}

/**
 * Who plays next, `state.turn` being the side that just played. The side without the point, if it
 * still has boules; otherwise the other side plays out its hand; `null` once both are empty. On a
 * tie the side that just played replays, then, while the tie holds, the sides take turns (FIPJP
 * art. 28): `state.tied` says it was null before this boule. A shot or a point that leaves no boule in
 * play once one has lain there is a null point too (art. 15): the side that threw has not taken the
 * point and replays. While no boule has lain in play yet this end, the other side plays (art. 15).
 */
export function whoPlays(state: Match13, bs: Played[], jack: Played): Side | null {
	const h = pointHolder(bs, jack);
	const seen = state.pointSeen === true;
	const nul = h === 'tie' || (h === null && seen);
	const want: Side = h === null && !seen ? other(state.turn)
		: nul ? (state.tied ? other(state.turn) : state.turn) : other(h as Side);
	if (state.left[want] > 0) return want;
	const o = other(want);
	return state.left[o] > 0 ? o : null;
}

/**
 * The points the side to play scores by counting now, its boules left unplayed: it alone has boules,
 * holds the point, and those points win it the match. Null otherwise, so mid-match the boules are
 * played out. Nothing in the FIPJP's rules obliges a team to play its boules out (Pétanque Game,
 * Rules13.CountNow).
 */
export function countNow(state: Match13, bs: Played[], jack: Played): number | null {
	if (state.phase !== 'play' || !jack.live) return null;
	const side = state.turn;
	if (state.left[side] === 0 || state.left[other(side)] > 0) return null;
	const { side: holder, points } = endScore(bs, jack);
	return holder === side && points > 0 && state.scores[side] + points >= state.target ? points : null;
}

/** The jack has landed (FIPJP 2027, art. 8). Valid → play. Invalid: the other side throws it once, from the same
 * circle; invalid again, the side that threw first places it by hand. That side plays the first boule either way. */
export function applyJack(state: Match13, jack: { x: number; y: number }): Match13 {
	const v = jackCheck(state.circle, jack);
	if (v === 'ok') {
		return { ...state, phase: 'play', turn: state.jackThrower, lastJack: { x: jack.x, y: jack.y }, tied: false, lastEvent: null };
	}
	const again = state.turn === state.jackThrower;
	const by = again ? other(state.jackThrower) : state.jackThrower;
	return {
		...state,
		phase: again ? 'throw-jack' : 'place-jack',
		turn: by,
		lastEvent: { k: v === 'short' ? 'jack-short' : v === 'long' ? 'jack-long' : v === 'edge' ? 'jack-edge' : 'jack-out', by, place: !again },
	};
}

/** The jack has been placed by hand, at `jack`. The side that threw it first plays the first boule. */
export const applyPlacedJack = (state: Match13, jack: { x: number; y: number }): Match13 =>
	({ ...state, phase: 'play', turn: state.jackThrower, lastJack: { x: jack.x, y: jack.y }, tied: false, lastEvent: null });

/**
 * A dead jack. Null if both sides still hold boules, or neither does; otherwise the only side still
 * holding boules scores one point per boule left in hand.
 */
export function deadJackScore(left: readonly [number, number]): { side: Side | null; points: number } {
	if (left[0] > 0 && left[1] === 0) return { side: 0, points: left[0] };
	if (left[1] > 0 && left[0] === 0) return { side: 1, points: left[1] };
	return { side: null, points: 0 };
}

/** One boule has come to rest. Decides who plays next, or closes the end. */
export function applySettled(state: Match13, bs: Played[], jack: Played): Match13 {
	const left: [number, number] = [state.left[0], state.left[1]];
	left[state.turn] = Math.max(0, left[state.turn] - 1);
	const next: Match13 = { ...state, left, lastEvent: null };

	if (!jack.live) {
		const d = deadJackScore(left);
		return {
			...next, phase: 'end-done',
			lastEvent: { k: 'jack-dead', side: d.side, points: d.points },
		};
	}

	const t = whoPlays(next, bs, jack);
	const h = pointHolder(bs, jack);
	const after: Match13 = {
		...next,
		lastJack: { x: jack.x, y: jack.y },
		tied: h === 'tie' || (h === null && state.pointSeen === true),
		pointSeen: state.pointSeen === true || h !== null,
	};
	if (t === null) return { ...after, phase: 'end-done' };
	return { ...after, turn: t };
}

/** Close the end: award the points, set up the next one, or end the match. */
export function finishEnd(state: Match13, bs: Played[], jack: Played): Match13 {
	const res = jack.live ? endScore(bs, jack) : deadJackScore(state.left);
	const scores: [number, number] = [state.scores[0], state.scores[1]];
	if (res.side !== null) scores[res.side] += res.points;

	if (res.side !== null && scores[res.side] >= state.target) {
		return {
			...state, scores, phase: 'match-done', winner: res.side,
			lastEvent: { k: 'match-won', side: res.side, points: res.points },
		};
	}

	/* The next end is thrown from where the jack lay (FIPJP art. 7), a dead one from its last place
	   in play, by the winner, or after a null end by the same side; the circle 50 cm from the
	   boards. The ends go back and forth, otherwise the circle walks off the pitch. */
	const won = res.side;
	const thrower: Side = won === null ? state.jackThrower : won;
	const dir: 1 | -1 = state.dir === 1 ? -1 : 1;
	const at = jack.live ? jack : state.lastJack ?? state.circle;
	const circle = { x: Math.max(CIRCLE_EDGE, Math.min(PITCH_W - CIRCLE_EDGE, at.x)), y: nextCircle(at.y, dir) };

	return {
		...state,
		scores,
		phase: 'throw-jack',
		turn: thrower,
		jackThrower: thrower,
		circle,
		dir,
		left: [BOULES_PER_SIDE, BOULES_PER_SIDE],
		lastJack: null,
		tied: false,
		pointSeen: false,
		endNo: state.endNo + 1,
		lastEvent: { k: 'end', side: won, points: res.points },
	};
}
