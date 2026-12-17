import { describe, expect, it } from 'vitest';
import { N, PUSH_LEAST, PUSH_SCATTER, createGame, play, pushAll, pushStep, type EclatsCfg, type State } from './engine';

// The push rule (?glisse=pousse): the held gem moves along its line to the edge, cell by cell, pushing the gems ahead
// round the line as a ring; on release bursts resolve and the moved line's empty cells fill.
const board = (rows: string[], chestEvery = 0): State => {
	const cfg: EclatsCfg = { seed: 7, fifth: 0, goal: 1, chests: 0, locked: 0, chestEvery, rocks: 0, ice: 0, fill: 0, layout: rows.join('') };
	return createGame(cfg);
};
const code = (b: State['cells'][number]): string => (b ? (b.kind === 'rock' ? 'R' : b.kind === 'chest' ? (b.lock ? 'L' : 'C') : String(b.color)) : '.');
const row = (s: State, r: number): string => s.cells.slice(r * N, r * N + N).map(code).join('');
const col = (s: State, c: number): string => Array.from({ length: N }, (_, r) => code(s.cells[r * N + c])).join('');
const EMPTY = '.......';
const CHEST = 'C......';
const ids = (s: State, r: number): number[] => s.cells.slice(r * N, r * N + N).map((b) => b?.id ?? 0);

describe('push move', () => {
	it('a push closes the first gap ahead, the rest of the line stays', () => {
		const s = board(['1.230.4', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const [a, , b, c] = ids(s, 0);
		expect(pushStep(s, 3, 'left')).toBe(2);
		expect(row(s, 0)).toBe('123.0.4');
		expect(ids(s, 0).slice(0, 3)).toEqual([a, b, c]);
	});

	it('the held gem moves alone into an empty cell', () => {
		const s = board(['..1.2..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 2, 'right')).toBe(3);
		expect(row(s, 0)).toBe('...12..');
	});

	it('a run against the edge comes back at the far end of the line', () => {
		const s = board(['..01234', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const four = s.cells[6]!.id;
		expect(pushStep(s, 2, 'right')).toBe(3);
		expect(row(s, 0)).toBe('4..0123');
		expect(s.cells[0]!.id).toBe(four);
	});

	it('a full line turns round the held gem, whose old cell takes the last of the run', () => {
		const s = board(['0123401', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 2, 'right')).toBe(3);
		expect(row(s, 0)).toBe('1012340');
	});

	it('the held gem stops at the edge and never wraps', () => {
		const s = board(['......1', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 6, 'right')).toBe(-1);
		expect(row(s, 0)).toBe('......1');
		const { held, done } = pushAll(s, { cell: 6, steps: ['right', 'right'] });
		expect(held).toBe(6);
		expect(done).toEqual([]);
	});

	it('going back the other way pushes the other way', () => {
		const s = board(['0..1...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		let { held } = pushAll(s, { cell: 3, steps: ['left', 'left', 'left'] });
		expect(held).toBe(0);
		expect(row(s, 0)).toBe('1.....0'); // the 0 pushed off the left edge came back at the right end
		({ held } = pushAll(s, { cell: held, steps: ['right', 'right', 'right', 'right', 'right', 'right'] }));
		expect(held).toBe(6);
		expect(row(s, 0)).toBe('0.....1'); // pushed back the other way, round to the left end
	});

	it('a column moves the same way', () => {
		const s = board(['1......', EMPTY, '2......', '3......', EMPTY, EMPTY, '......C']);
		expect(pushStep(s, 2 * N, 'up')).toBe(N);
		expect(col(s, 0)).toBe('12.3...');
	});

	it('a rock, a frozen gem or a padlocked chest stops the run and the held gem', () => {
		const s = board(['1.2R3..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 2, 'right')).toBe(-1);
		expect(row(s, 0)).toBe('1.2R3..');
		const t = board(['1.23L..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(t, 2, 'right')).toBe(-1);
		const u = board(['.4..R..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(u, 1, 'right')).toBe(2);
		expect(pushStep(u, 2, 'right')).toBe(3);
		expect(pushStep(u, 3, 'right')).toBe(-1);
		const w = board(['.2...34', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		w.cells[0] = null;
		w.cells[5]!.ice = true;
		expect(pushStep(w, 1, 'right')).toBe(2);
		expect(pushStep(w, 2, 'right')).toBe(3);
		expect(pushStep(w, 3, 'right')).toBe(4);
		expect(pushStep(w, 4, 'right')).toBe(-1);
	});

	it('a gem cannot be held if it is fixed', () => {
		const s = board(['..R....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 2, 'right')).toBe(-1);
	});
});

describe('push rules: stack and turn', () => {
	it('stack: the run packs against the edge, then stops, the held gem with it', () => {
		const s = board(['.0.12..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const { held, done } = pushAll(s, { cell: 1, steps: ['right', 'right', 'right', 'right', 'right'], rule: 'stack' });
		expect(row(s, 0)).toBe('....012');
		expect(held).toBe(4);
		expect(done).toEqual(['right', 'right', 'right']);
		expect(pushStep(s, 4, 'right', 'stack')).toBe(-1);
	});

	it('stack: going back leaves the stacked gems at the edge', () => {
		const s = board(['....012', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 4, 'left', 'stack')).toBe(3);
		expect(row(s, 0)).toBe('...0.12');
	});

	it('stack: a wall stops the run as it does round the ring', () => {
		const s = board(['1.2R3..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 2, 'right', 'stack')).toBe(-1);
		expect(row(s, 0)).toBe('1.2R3..');
	});

	it('turn: the whole line turns, empty cells too, and the held gem goes round', () => {
		const s = board(['..1.2..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		let held = 2;
		const seen: string[] = [];
		for (let k = 0; k < 5; k++) {
			held = pushStep(s, held, 'right', 'turn');
			seen.push(row(s, 0));
		}
		expect(seen).toEqual(['...1.2.', '....1.2', '2....1.', '.2....1', '1.2....']);
		expect(held).toBe(0);
	});

	it('turn: rocks stay put and the rest turns round them', () => {
		const s = board(['1.R2...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 0, 'right', 'turn')).toBe(1);
		expect(row(s, 0)).toBe('.1R.2..');
		expect(pushStep(s, 1, 'right', 'turn')).toBe(3);
		expect(row(s, 0)).toBe('..R1.2.');
	});

	it('turn: a whole turn changes nothing and counts nothing', () => {
		const s = board(['..1.2..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(play(s, 'left', { cell: 2, steps: Array(N).fill('left'), rule: 'turn' })).toBeNull();
		expect(s.moves).toBe(0);
	});

	it('stackTurn: stacks while the line has an empty cell', () => {
		const s = board(['.0.12..', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const { held } = pushAll(s, { cell: 1, steps: ['right', 'right', 'right', 'right'], rule: 'stackTurn' });
		expect(row(s, 0)).toBe('....012');
		expect(held).toBe(4);
	});

	it('stackTurn: a full line turns, the held gem round the edge too', () => {
		const s = board(['0123401', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(s, 2, 'right', 'stackTurn')).toBe(3);
		expect(row(s, 0)).toBe('1012340');
		expect(pushStep(s, 6, 'right', 'stackTurn')).toBe(0);
		expect(row(s, 0)).toBe('0101234');
		const t = board(['R123401', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(pushStep(t, 1, 'right', 'stackTurn')).toBe(2);
		expect(row(t, 0)).toBe('R112340');
	});

	it('turn and stack fill the moved line on release', () => {
		for (const rule of ['turn', 'stack', 'stackTurn'] as const) {
			const s = board(['0..1..2', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
			expect(play(s, 'right', { cell: 3, steps: ['right'], rule })).not.toBeNull();
			expect(row(s, 0).includes('.')).toBe(false);
		}
	});
});

describe('push on release', () => {
	it('fills exactly the empty cells of the moved line, nothing elsewhere', () => {
		const s = board(['0..1..2', EMPTY, '3.....4', EMPTY, EMPTY, EMPTY, CHEST]);
		const others = s.cells.map((b, i) => (i < N ? null : b?.id ?? 0));
		const steps = play(s, 'right', { cell: 3, steps: ['right'] })!;
		expect(steps).not.toBeNull();
		expect(s.moves).toBe(1);
		expect(row(s, 0).includes('.')).toBe(false);
		expect(s.cells.map((b, i) => (i < N ? null : b?.id ?? 0))).toEqual(others);
		const arrived = steps.flatMap((t) => (t.t === 'arrive' ? t.ids : []));
		expect(arrived.length).toBeGreaterThanOrEqual(4);
		for (const id of arrived) {
			const at = s.cells.findIndex((b) => b?.id === id);
			if (at >= 0) expect(at).toBeLessThan(N);
		}
		expect(steps.every((t) => t.t !== 'arrive' || t.centre === -1)).toBe(true);
	});

	it('a move that changes nothing counts nothing', () => {
		const s = board(['......1', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(play(s, 'right', { cell: 6, steps: ['right'] })).toBeNull();
		expect(play(s, 'right', { cell: 6, steps: [] })).toBeNull();
		const t = board(['..1....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		expect(play(t, 'left', { cell: 2, steps: ['right', 'left'] })).toBeNull();
		expect(t.moves).toBe(0);
		expect(s.moves).toBe(0);
	});

	it('bursts on release, then refills the line from the stream, chests included', () => {
		const s = board(['00.0...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST], 2);
		const steps = play(s, 'left', { cell: 3, steps: ['left'] })!;
		expect(steps.some((t) => t.t === 'burst')).toBe(true);
		expect(row(s, 0).includes('.')).toBe(false);
		expect(row(s, 0).includes('C')).toBe(true);
	});

	it('random: PUSH_SCATTER gems drop on empty cells apart from each other, the moved line keeps its gaps, nothing more after', () => {
		const s = board(['0..1..2', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const steps = play(s, 'right', { cell: 3, steps: ['right'], fill: 'random' })!;
		const arrives = steps.filter((t) => t.t === 'arrive');
		expect(arrives).toHaveLength(1);
		const a = arrives[0] as Extract<(typeof steps)[number], { t: 'arrive' }>;
		expect(a.ids).toHaveLength(PUSH_SCATTER);
		expect(a.mids).toEqual(a.ids);
		const at = a.ids.map((id) => a.cells.findIndex((b) => b?.id === id));
		for (const i of at) for (const j of at) {
			if (i !== j) expect(Math.max(Math.abs(Math.floor(i / N) - Math.floor(j / N)), Math.abs((i % N) - (j % N)))).toBeGreaterThan(1);
		}
		expect(row({ ...s, cells: a.cells }, 0).replace(/[^.]/g, '').length).toBe(4 - at.filter((i) => i < N).length);
	});

	it('random: fewer empty cells than PUSH_SCATTER take what is left, and the same seed lands them the same', () => {
		const full = ['0123401', '1230412', '2301234', '3012340', '0123401', '1230412', '230124.'];
		const s = board(full);
		s.cells[0] = null;
		const steps = play(s, 'right', { cell: 1, steps: ['left'], rule: 'stack', fill: 'random' })!;
		const a = steps.find((t) => t.t === 'arrive') as Extract<(typeof steps)[number], { t: 'arrive' }> | undefined;
		expect(steps.some((t) => t.t === 'burst')).toBe(false);
		expect(a!.ids).toHaveLength(2);
		expect(s.cells.every((b) => b)).toBe(true);
		const one = board(['0..1..2', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const two = board(['0..1..2', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		play(one, 'right', { cell: 3, steps: ['right'], fill: 'random' });
		play(two, 'right', { cell: 3, steps: ['right'], fill: 'random' });
		expect(one.cells.map(code)).toEqual(two.cells.map(code));
	});

	it('lineThenRandom: a line with one gap takes one gem, the rest up to PUSH_LEAST drop elsewhere', () => {
		const s = board(['0.12340', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const steps = play(s, 'right', { cell: 0, steps: ['right'], rule: 'stack', fill: 'lineThenRandom' })!;
		const a = steps.find((t) => t.t === 'arrive') as Extract<(typeof steps)[number], { t: 'arrive' }>;
		expect(a.ids).toHaveLength(PUSH_LEAST);
		const at = a.ids.map((id) => a.cells.findIndex((b) => b?.id === id));
		expect(at.filter((i) => i < N)).toEqual([0]);
		expect(a.mids).toEqual(a.ids.slice(1));
	});

	it('lineThenRandom: a line with PUSH_LEAST gaps or more takes them all and nothing drops elsewhere', () => {
		const s = board(['0..1..2', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const steps = play(s, 'right', { cell: 3, steps: ['right'], fill: 'lineThenRandom' })!;
		const a = steps.find((t) => t.t === 'arrive') as Extract<(typeof steps)[number], { t: 'arrive' }>;
		expect(a.ids).toHaveLength(4);
		expect(a.ids.every((id) => a.cells.findIndex((b) => b?.id === id) < N)).toBe(true);
		expect(a.centre).toBe(-1);
		expect(a.mids).toBeUndefined();
	});

	it('lineThenRandom: tops up only as far as the board has room', () => {
		const s = board(['0123401', '1230412', '2301234', '3012340', '0123401', '1230412', '230124.']);
		s.cells[0] = null;
		const steps = play(s, 'left', { cell: 1, steps: ['left'], rule: 'stack', fill: 'lineThenRandom' })!;
		const a = steps.find((t) => t.t === 'arrive') as Extract<(typeof steps)[number], { t: 'arrive' }>;
		expect(a.ids).toHaveLength(2);
		expect(s.cells.every((b) => b)).toBe(true);
	});

	it('the same seed and moves give the same board', () => {
		const a = board(['0..1..2', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		const b = board(['0..1..2', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, CHEST]);
		play(a, 'right', { cell: 3, steps: ['right', 'right'] });
		play(b, 'right', { cell: 3, steps: ['right', 'right'] });
		expect(a.cells.map(code)).toEqual(b.cells.map(code));
	});
});
