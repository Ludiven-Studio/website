import { describe, expect, it } from 'vitest';
import { N, createGame, lineReach, play, slide, type EclatsCfg, type State } from './engine';

// The line rule (?glisse=ligne): one row or column moves, as far as the finger goes, its gems stacking at the wall.
const board = (rows: string[]): State => {
	const cfg: EclatsCfg = { seed: 7, fifth: 0, goal: 1, chests: 0, locked: 0, chestEvery: 0, rocks: 0, ice: 0, fill: 0, layout: rows.join('') };
	return createGame(cfg);
};
const row = (s: State, r: number): string => s.cells.slice(r * N, r * N + N).map((b) => (b ? (b.kind === 'rock' ? 'R' : String(b.color)) : '.')).join('');
const EMPTY = '.......';

describe('line move', () => {
	it('moves one row only as far as asked, then stacks at the wall', () => {
		const s = board(['1..23..', '1..23..', EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(slide(s, 'left', { line: 0, steps: 1 })).toBe(true);
		expect(row(s, 0)).toBe('1.23...');
		expect(row(s, 1)).toBe('1..23..');
		slide(s, 'left', { line: 0, steps: 5 });
		expect(row(s, 0)).toBe('123....');
	});

	it('a rock splits the line', () => {
		const s = board(['..R.12.', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(lineReach(s, 'left', 0)).toBe(1);
		slide(s, 'left', { line: 0, steps: 3 });
		expect(row(s, 0)).toBe('..R12..');
		expect(lineReach(s, 'left', 0)).toBe(0);
	});

	it('the reach is the longest way a block can go', () => {
		const s = board(['1....2.', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(lineReach(s, 'left', 0)).toBe(4);
		expect(lineReach(s, 'right', 0)).toBe(5);
		expect(lineReach(s, 'left', 1)).toBe(0);
	});

	it('a column moves the same way', () => {
		const s = board(['.1.....', EMPTY, '.2.....', EMPTY, EMPTY, EMPTY, 'C......']);
		slide(s, 'down', { line: 1, steps: 2 });
		expect(s.cells[2 * N + 1]?.color).toBe(1);
		expect(s.cells[4 * N + 1]?.color).toBe(2);
		expect(s.cells[1]).toBeNull();
	});

	it('refills only the moved line, from its far end', () => {
		const s = board(['12121..', EMPTY, '2......', EMPTY, EMPTY, EMPTY, 'C......']);
		const before = s.cells.map((b) => b?.id ?? 0);
		expect(play(s, 'right', { line: 0, steps: 2 })).not.toBeNull();
		for (let r = 1; r < N; r++) for (let c = 0; c < N; c++) {
			const i = r * N + c;
			if (i === 24) continue; // the centre gem
			expect(s.cells[i]?.id ?? 0).toBe(before[i]);
		}
		expect(row(s, 0).startsWith('..')).toBe(false);
	});

	it('a move that changes nothing is no move', () => {
		const s = board(['12.....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(play(s, 'left', { line: 0, steps: 3 })).toBeNull();
		expect(s.moves).toBe(0);
	});

	it('a full row turns, what leaves one end coming back at the other', () => {
		const s = board(['1231231', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(lineReach(s, 'left', 0, true)).toBe(6);
		expect(lineReach(s, 'left', 0)).toBe(0);
		slide(s, 'left', { line: 0, steps: 2, turn: true });
		expect(row(s, 0)).toBe('3123112');
		slide(s, 'right', { line: 0, steps: 2, turn: true });
		expect(row(s, 0)).toBe('1231231');
	});

	it('a rock stays while the rest turns around it', () => {
		const s = board(['12R3...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		slide(s, 'right', { line: 0, steps: 1, turn: true });
		expect(row(s, 0)).toBe('.1R23..');
	});

	it('a full board whose lines turn is not lost', () => {
		const rows = ['1231231', '2312312', '3123123', '1231231', '2312312', '3123123', 'C231231'];
		const s = board(rows);
		const steps = play(s, 'left', { line: 0, steps: 1, turn: true, fill: 'centre' });
		expect(steps).not.toBeNull();
		expect(s.status).toBe('playing');
	});

	it('centre fill leaves the moved line\'s holes empty', () => {
		const s = board(['1212...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		play(s, 'right', { line: 0, steps: 1, turn: true, fill: 'centre' });
		expect(row(s, 0)).toBe('.1212..');
	});
});
