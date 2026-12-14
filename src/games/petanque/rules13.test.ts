import { describe, it, expect } from 'vitest';
import {
	initMatch13, applyJack, applyPlacedJack, applySettled, finishEnd,
	jackCheck, pointHolder, endScore, whoPlays, nextCircle, other, countNow, edgeGap, TOUCH_GAP,
	MIN_JACK, JACK_LO, JACK_HI, EDGE, CIRCLE_EDGE, BOULES_PER_SIDE, type Match13, type Played, type Side,
} from './rules13';
import { PITCH_L, PITCH_W } from './terrain';

const at = (x: number, y: number, side: number): Played => ({ x, y, side, live: true });
const jackAt = (x: number, y: number): Played => ({ x, y, side: -1, live: true });

describe('the jack', () => {
	const circle = { x: 2, y: 1 };

	it('must land between 6 and 10 m and off the limits', () => {
		expect(jackCheck(circle, { x: 2, y: 1 + MIN_JACK + 1 })).toBe('ok');
		expect(jackCheck(circle, { x: 2, y: 1 + MIN_JACK - 0.2 })).toBe('short');
		expect(jackCheck(circle, { x: 2, y: 1 + JACK_HI + 0.2 })).toBe('long');
		expect(jackCheck(circle, { x: 2, y: PITCH_L + 1 })).toBe('out');
		expect(jackCheck(circle, { x: 2, y: PITCH_L - EDGE / 2 })).toBe('edge'); // inside, but hugging the board
		// The side boards too: an AI jack was accepted against the side plank.
		expect(jackCheck(circle, { x: EDGE / 2, y: 1 + MIN_JACK + 1 })).toBe('edge');
		expect(jackCheck(circle, { x: PITCH_W - EDGE / 2, y: 1 + MIN_JACK + 1 })).toBe('edge');
		expect(jackCheck(circle, { x: EDGE + 0.05, y: 1 + MIN_JACK + 1 })).toBe('ok');
	});

	it('keeps the 2027 rules’ 50 cm from the boards and measures from the circle’s inner edge', () => {
		expect(EDGE).toBe(0.5);
		expect(CIRCLE_EDGE).toBe(0.75); // the circle's rim 50 cm from the board too
		expect(jackCheck(circle, { x: 0.4, y: 1 + MIN_JACK + 1 })).toBe('edge');
		// 60 cm from the side board: refused under the rules before 2027, good now.
		expect(jackCheck(circle, { x: 0.6, y: 1 + MIN_JACK + 1 })).toBe('ok');
		expect(jackCheck(circle, { x: 2, y: PITCH_L - 0.6 })).toBe('long');
		expect(jackCheck({ x: 2, y: PITCH_L - 9 }, { x: PITCH_W - 0.6, y: PITCH_L - 0.6 })).toBe('ok');
		// 6.1 m from the middle is 5.85 m from the inner edge: short.
		expect(jackCheck(circle, { x: 2, y: 1 + MIN_JACK + 0.1 })).toBe('short');
		expect(jackCheck(circle, { x: 2, y: 1 + JACK_LO + 0.01 })).toBe('ok');
		expect(jackCheck(circle, { x: 2, y: 1 + JACK_HI - 0.01 })).toBe('ok');
		expect(initMatch13().circle.y).toBe(CIRCLE_EDGE);
	});

	it('an invalid jack is thrown again by the opponent, then placed by the first side (FIPJP 2027, art. 8)', () => {
		const m = initMatch13(13, 0);
		const bad = applyJack(m, { x: 2, y: 2 });
		expect(bad.phase).toBe('throw-jack');
		expect(bad.turn).toBe(1); // the opponent throws it, from the same circle
		expect(bad.circle).toEqual(m.circle);
		expect(bad.lastEvent).toEqual({ k: 'jack-short', by: 1, place: false });
		// A good second throw: the side that won the jack still plays the first boule.
		const good = applyJack(bad, { x: 2, y: m.circle.y + JACK_LO + 1 });
		expect(good.phase).toBe('play');
		expect(good.turn).toBe(0);
		// Missed again: the first side places it by hand.
		const again = applyJack(bad, { x: 2, y: PITCH_L + 1 });
		expect(again.phase).toBe('place-jack');
		expect(again.turn).toBe(0);
		expect(again.lastEvent).toEqual({ k: 'jack-out', by: 0, place: true });
		expect(applyPlacedJack(again, { x: 2, y: 8 }).turn).toBe(0);
		expect(applyPlacedJack(again, { x: 2, y: 8 }).phase).toBe('play');
		expect(applyPlacedJack(again, { x: 2, y: 8 }).lastJack).toEqual({ x: 2, y: 8 });
	});
});

describe('the point', () => {
	const j = jackAt(2, 8);

	it('goes to the closest live boule', () => {
		expect(pointHolder([at(2, 8.3, 0), at(2, 8.6, 1)], j)).toBe(0);
		expect(pointHolder([at(2, 8.9, 0), at(2, 8.2, 1)], j)).toBe(1);
		expect(pointHolder([], j)).toBe(null);
	});

	it('ignores a boule that left the pitch', () => {
		const dead = { ...at(2, 8.1, 1), live: false };
		expect(pointHolder([at(2, 8.5, 0), dead], j)).toBe(0);
	});

	it('calls equal distances a tie', () => {
		expect(pointHolder([at(2, 8.4, 0), at(2, 7.6, 1)], j)).toBe('tie');
	});
});

describe('who plays next — the rule that makes the game', () => {
	const j = jackAt(2, 8);
	const state = (turn: Side, left: [number, number]): Match13 =>
		({ ...initMatch13(13, 0), phase: 'play', turn, left });

	it('the side WITHOUT the point plays', () => {
		expect(whoPlays(state(0, [2, 3]), [at(2, 8.2, 0)], j)).toBe(1);
		expect(whoPlays(state(1, [3, 2]), [at(2, 8.2, 1)], j)).toBe(0);
	});

	it('lets one side throw three in a row while it keeps losing the point', () => {
		let m: Match13 = { ...initMatch13(13, 0), phase: 'play', turn: 0, left: [3, 3] };
		const bs: Played[] = [];
		// 0 points first and holds it, so 1 must keep coming back.
		bs.push(at(2, 8.1, 0));
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1);
		for (const y of [8.7, 8.5, 8.3]) {
			bs.push(at(2, y, 1));
			m = applySettled(m, bs, j);
		}
		expect(m.left).toEqual([2, 0]); // side 1 emptied its hand without ever taking the point
		expect(m.turn).toBe(0); // now side 0 plays out the rest
	});

	it('falls back to the other side when the one without the point is empty', () => {
		expect(whoPlays(state(0, [2, 0]), [at(2, 8.2, 0)], j)).toBe(0);
		expect(whoPlays(state(0, [0, 0]), [at(2, 8.2, 0)], j)).toBe(null);
	});

	it('on a tie the side that just played replays', () => {
		expect(whoPlays(state(1, [3, 3]), [at(2, 8.4, 0), at(2, 7.6, 1)], j)).toBe(1);
	});

	it('while the tie holds, the sides then take turns (FIPJP art. 28)', () => {
		let m: Match13 = { ...initMatch13(13, 0), phase: 'play', turn: 0, left: [3, 3] };
		const bs: Played[] = [at(2, 8.4, 0)];
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1);
		bs.push(at(2, 7.6, 1)); // 1 levels it: 1 replays
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1);
		expect(m.tied).toBe(true);
		bs.push(at(2, 9.5, 1)); // still level: now 0
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(0);
		bs.push(at(2, 9.6, 0)); // still level: back to 1
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1);
		bs.push(at(2, 8.1, 1)); // 1 takes the point: the side without it, 0, plays
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(0);
		expect(m.tied).toBe(false);
	});

	it('a shot that leaves no boule in play is played again by the shooter (FIPJP art. 15 and 28)', () => {
		let m: Match13 = { ...initMatch13(13, 0), phase: 'play', turn: 0, left: [3, 3] };
		const bs: Played[] = [at(2, 8.3, 0)];
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1);
		bs[0] = { ...bs[0], live: false }; // 1 shoots: both boules go out
		bs.push({ ...at(2, 8.3, 1), live: false });
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1); // 1 has not taken the point
		expect(m.tied).toBe(true);
		bs.push({ ...at(2, 30, 1), live: false }); // still none in play: now 0
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(0);
		bs.push(at(2, 8.5, 0)); // 0 holds the point again: 1 plays
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1);
		expect(m.tied).toBe(false);
	});

	it('a first boule that goes out hands the turn to the other side', () => {
		const dead = { ...at(2, 8.2, 0), live: false };
		expect(whoPlays(state(0, [2, 3]), [dead], j)).toBe(1);
		expect(whoPlays({ ...state(1, [3, 2]), jackThrower: 1 }, [{ ...dead, side: 1 }], j)).toBe(0);
	});

	it('when both sides have gone out, the turn keeps alternating', () => {
		let m: Match13 = { ...initMatch13(13, 0), phase: 'play', turn: 0, left: [3, 3] };
		const bs: Played[] = [{ ...at(2, 8.2, 0), live: false }];
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(1);
		bs.push({ ...at(2, 8.3, 1), live: false });
		m = applySettled(m, bs, j);
		expect(m.turn).toBe(0);
	});
});

describe('scoring an end', () => {
	const j = jackAt(2, 8);

	it('counts every boule closer than the opponent’s best', () => {
		const bs = [at(2, 8.1, 0), at(2, 8.2, 0), at(2, 8.9, 0), at(2, 8.5, 1)];
		expect(endScore(bs, j)).toEqual({ side: 0, points: 2 });
	});

	it('a clean sweep is worth every boule', () => {
		const bs = [at(2, 8.1, 0), at(2, 8.2, 0), at(2, 8.3, 0)];
		expect(endScore(bs, j)).toEqual({ side: 0, points: 3 });
	});

	it('equal closest boules make a null end', () => {
		expect(endScore([at(2, 8.4, 0), at(2, 7.6, 1)], j).side).toBe(null);
	});

	it('a second boule within the millimetre of the rival’s best is level with it, not a point', () => {
		const bs = [at(2, 8.1, 0), at(2, 8.5, 0), at(2, 8.5005, 1)];
		expect(endScore(bs, j)).toEqual({ side: 0, points: 1 });
	});

	it('a jack knocked out while both sides still hold boules is a null end, thrown again by the same side from where the jack last lay', () => {
		const m: Match13 = { ...initMatch13(13, 0), phase: 'play', turn: 0, left: [2, 2], lastJack: { x: 2.4, y: 9 } };
		const dead = { ...jackAt(4.2, 9), live: false };
		const after = applySettled(m, [at(2, 8.1, 0)], dead);
		expect(after.phase).toBe('end-done');
		const next = finishEnd(after, [at(2, 8.1, 0)], dead);
		expect(next.scores).toEqual([0, 0]);
		expect(next.jackThrower).toBe(0);
		expect(next.endNo).toBe(2);
		expect(next.left).toEqual([BOULES_PER_SIDE, BOULES_PER_SIDE]);
		expect(next.dir).toBe(-1);
		expect(next.circle).toEqual({ x: 2.4, y: nextCircle(9, -1) });
		expect(next.lastJack).toBe(null);
	});

	it('a jack knocked out when only one side holds boules gives it a point per boule in hand', () => {
		// Side 0 throws its last boule and knocks the jack out; side 1 still holds two.
		const m: Match13 = { ...initMatch13(13, 0), phase: 'play', turn: 0, left: [1, 2], lastJack: { x: 2, y: 13.5 } };
		const dead = { ...jackAt(2, PITCH_L + 0.2), live: false };
		const after = applySettled(m, [at(2, 8.1, 0)], dead);
		expect(after.phase).toBe('end-done');
		expect(after.lastEvent).toEqual({ k: 'jack-dead', side: 1, points: 2 });
		const next = finishEnd(after, [at(2, 8.1, 0)], dead);
		expect(next.scores).toEqual([0, 2]);
		expect(next.jackThrower).toBe(1);
		expect(next.circle.y).toBeCloseTo(13.5, 6); // its last place in play, not past the end board
		expect(next.circle.y).toBeLessThanOrEqual(PITCH_L - CIRCLE_EDGE);
	});

	it('a jack knocked out with no boule left anywhere is a null end', () => {
		const m: Match13 = { ...initMatch13(13, 0), phase: 'play', turn: 1, left: [0, 1] };
		const dead = { ...jackAt(-0.3, 8), live: false };
		const after = applySettled(m, [], dead);
		expect(finishEnd(after, [], dead).scores).toEqual([0, 0]);
	});

	it('the next circle keeps 50 cm from the side board when the jack last lay against it', () => {
		const m: Match13 = { ...initMatch13(13, 0), phase: 'end-done', turn: 0, left: [0, 2], lastJack: { x: 0.3, y: 8 } };
		const next = finishEnd(m, [], { ...jackAt(-0.3, 8), live: false });
		expect(next.scores).toEqual([0, 2]);
		expect(next.circle.x).toBe(CIRCLE_EDGE);
	});
});

describe('the match', () => {
	it('the winner of the end throws the next jack, from where the jack lay, the other way', () => {
		const m: Match13 = { ...initMatch13(13, 0), phase: 'end-done', left: [0, 0], dir: 1 };
		const j = jackAt(2.4, 8);
		const next = finishEnd(m, [at(2, 8.1, 1), at(2, 8.6, 0)], j);
		expect(next.scores).toEqual([0, 1]);
		expect(next.jackThrower).toBe(1);
		expect(next.dir).toBe(-1);
		expect(next.circle.x).toBeCloseTo(2.4, 6);
		expect(next.phase).toBe('throw-jack');
	});

	it('keeps the circle far enough from the end board for a 6 m throw, and 50 cm from it', () => {
		expect(nextCircle(14.9, 1)).toBeLessThanOrEqual(PITCH_L - EDGE - JACK_LO);
		expect(nextCircle(0.1, -1)).toBeGreaterThanOrEqual(EDGE + JACK_LO);
		expect(nextCircle(0.1, 1)).toBe(CIRCLE_EDGE);
		expect(nextCircle(14.9, -1)).toBe(PITCH_L - CIRCLE_EDGE);
		expect(nextCircle(4, 1)).toBeCloseTo(4, 6); // already fine, left alone
	});

	it('first to the target wins and the match stops', () => {
		const m: Match13 = { ...initMatch13(13, 0), scores: [11, 5], phase: 'end-done', left: [0, 0] };
		const j = jackAt(2, 8);
		const next = finishEnd(m, [at(2, 8.1, 0), at(2, 8.2, 0), at(2, 8.9, 1)], j);
		expect(next.scores).toEqual([13, 5]);
		expect(next.phase).toBe('match-done');
		expect(next.winner).toBe(0);
	});

	it('a short game stops at 7', () => {
		const m: Match13 = { ...initMatch13(7, 0), scores: [5, 3], phase: 'end-done', left: [0, 0] };
		const next = finishEnd(m, [at(2, 8.1, 0), at(2, 8.2, 0), at(2, 8.9, 1)], jackAt(2, 8));
		expect(next.winner).toBe(0);
	});

	// One end, start to finish, checking the alternation is the official one at every boule.
	it('plays a whole end and hands out the right score', () => {
		let m = initMatch13(13, 0);
		const j = jackAt(2, 7.6);
		m = applyJack(m, j);
		expect(m.phase).toBe('play');
		expect(m.turn).toBe(0);

		// (thrower, distance) — each boule is played by whoever the rules just named.
		const plays: [Side, number][] = [];
		const bs: Played[] = [];
		const ys = [7.9, 7.7, 8.4, 7.6, 9.2, 8.1];
		for (const y of ys) {
			expect(m.phase).toBe('play');
			plays.push([m.turn, y]);
			bs.push(at(2, y, m.turn));
			m = applySettled(m, bs, j);
		}
		expect(m.phase).toBe('end-done');
		expect(m.left).toEqual([0, 0]);
		// The order is the whole point — counting 3 each would pass no matter what, since the
		// hands are what they are. Side 0 replays at step 3 (still behind), side 1 at step 5.
		expect(plays.map((p) => p[0])).toEqual([0, 1, 0, 0, 1, 1]);

		const res = endScore(bs, j);
		const final = finishEnd(m, bs, j);
		expect(res.side).not.toBe(null);
		expect(res.points).toBeGreaterThanOrEqual(1);
		expect(final.scores[res.side as Side]).toBe(res.points);
		expect(final.jackThrower).toBe(res.side);
	});
});

describe('counting now', () => {
	// Side 0 to play, two boules in hand, the other side's all thrown; side 0 holds the point by one.
	const state = (score0: number, target = 13): Match13 =>
		({ ...initMatch13(target, 0), phase: 'play', turn: 0, left: [2, 0], scores: [score0, 9] });
	const j = jackAt(2, 8);
	const bs = [at(2, 8.2, 0), at(2, 8.5, 1), at(2, 8.7, 0), at(2, 8.9, 1)];

	it('is offered only when the points on the ground win the match (Pétanque Game, Rules13.CountNow)', () => {
		expect(countNow(state(12), bs, j)).toBe(1);
		expect(countNow(state(4), bs, j)).toBeNull(); // mid-match the boules are played out
		expect(countNow(state(11), bs, j)).toBeNull(); // 11 and 1 do not reach 13
		expect(countNow(state(6, 7), bs, j)).toBe(1); // a short match counts to its own target
	});

	it('needs the other side out of boules, the point held, and the jack in play', () => {
		expect(countNow({ ...state(12), left: [2, 1] }, bs, j)).toBeNull();
		expect(countNow(state(12), [at(2, 8.6, 0), at(2, 8.3, 1)], j)).toBeNull();
		expect(countNow(state(12), bs, { ...j, live: false })).toBeNull();
		expect(countNow({ ...state(12), phase: 'end-done' }, bs, j)).toBeNull();
	});

	it('closes the end with the same points finishEnd gives, so the match is won', () => {
		const done = finishEnd(state(12), bs, j);
		expect(done.phase).toBe('match-done');
		expect(done.scores[0]).toBe(13);
	});
});

describe('the gap the players read', () => {
	it('runs edge to edge, never below zero', () => {
		const j = jackAt(2, 8);
		// 10 cm centre to centre, less a 37.5 mm boule and a 15 mm jack: 47.5 mm.
		expect(edgeGap(at(2, 8.1, 0), j)).toBeCloseTo(0.0475, 6);
		expect(edgeGap(at(2, 8.05, 0), j)).toBe(0);
		expect(edgeGap(at(2, 8.0525, 0), j)).toBeLessThan(TOUCH_GAP);
	});
});

describe('purity', () => {
	it('no entry point mutates the state it is given', () => {
		const m = initMatch13(13, 0);
		const snap = JSON.stringify(m);
		const j = jackAt(2, 7.5);
		applyJack(m, j);
		applySettled({ ...m, phase: 'play' }, [at(2, 7.6, 0)], j);
		finishEnd({ ...m, phase: 'end-done' }, [at(2, 7.6, 0)], j);
		expect(JSON.stringify(m)).toBe(snap);
	});

	it('other() flips the side', () => {
		expect(other(0)).toBe(1);
		expect(other(1)).toBe(0);
	});
});
