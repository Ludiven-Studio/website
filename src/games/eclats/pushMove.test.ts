import { describe, expect, it } from 'vitest';
import { N, createGame, play, push, pushKind, type EclatsCfg, type State } from './engine';

// The push rule (?glisse=pousse): the touched gem and the blocks ahead of it move one cell into the gap ahead,
// or against the wall its line turns.
const board = (rows: string[]): State => {
	const cfg: EclatsCfg = { seed: 7, fifth: 0, goal: 1, chests: 0, locked: 0, chestEvery: 0, rocks: 0, ice: 0, fill: 0, layout: rows.join('') };
	return createGame(cfg);
};
const row = (s: State, r: number): string => s.cells.slice(r * N, r * N + N).map((b) => (b ? (b.kind === 'rock' ? 'R' : b.kind === 'chest' ? 'C' : String(b.color)) : '.')).join('');
const col = (s: State, c: number): string => Array.from({ length: N }, (_, r) => s.cells[r * N + c]).map((b) => (b ? String(b.color) : '.')).join('');
const EMPTY = '.......';
const ids = (s: State, r: number): number[] => s.cells.slice(r * N, r * N + N).map((b) => b?.id ?? 0);

describe('push move', () => {
	it('the touched gem and the blocks ahead close the first gap, the rest stays', () => {
		const s = board(['1.230.4', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		const [a, , b, c] = ids(s, 0);
		expect(pushKind(s, 'left', { cell: 3 })).toBe('shift');
		push(s, 'left', { cell: 3 });
		expect(row(s, 0)).toBe('123.0.4');
		expect(ids(s, 0).slice(0, 3)).toEqual([a, b, c]);
	});

	it('only the chain ahead moves, not what lies behind the touched gem', () => {
		const s = board(['..12.34', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		push(s, 'left', { cell: 5 });
		expect(row(s, 0)).toBe('..123.4');
	});

	it('the freed cell gets a gem from the stream', () => {
		const s = board(['..12...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		const done = push(s, 'left', { cell: 3, freed: true })!;
		expect(done.kind).toBe('shift');
		expect(done.ids).toHaveLength(1);
		expect(s.cells[3]?.id).toBe(done.ids[0]);
		expect(row(s, 0)[1]).toBe('1');
		expect(row(s, 0)[2]).toBe('2');
		expect(s.arrivals).toBe(1);
	});

	it('against the wall, the line fills its gaps from the stream, then turns one cell', () => {
		const s = board(['12.3...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		const [g1, g2] = ids(s, 0);
		expect(pushKind(s, 'left', { cell: 1, fillLine: true })).toBe('turn');
		const done = push(s, 'left', { cell: 1, fillLine: true })!;
		expect(done.kind).toBe('turn');
		expect(done.ids).toHaveLength(4);
		expect(s.cells.slice(0, N).every((b) => b)).toBe(true);
		expect(s.cells[0]?.id).toBe(g2);
		expect(s.cells[N - 1]?.id).toBe(g1);
	});

	it('a full line turns without the fill', () => {
		const s = board(['1234012', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		push(s, 'right', { cell: 6 });
		expect(row(s, 0)).toBe('2123401');
	});

	it('without the fill, a line with a gap does not turn', () => {
		const s = board(['12.3...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(pushKind(s, 'left', { cell: 1 })).toBeNull();
		expect(push(s, 'left', { cell: 1 })).toBeNull();
		expect(row(s, 0)).toBe('12.3...');
	});

	it('a rock stops the chain like a wall, and its line never turns', () => {
		const s = board(['.R12...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(pushKind(s, 'left', { cell: 3, fillLine: true })).toBeNull();
		const t = board(['12R....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(pushKind(t, 'left', { cell: 1, fillLine: true })).toBeNull();
	});

	it('a padlocked chest stops it too, a plain chest is pushed', () => {
		const s = board(['.L1....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		expect(pushKind(s, 'left', { cell: 2 })).toBeNull();
		const t = board(['.C1....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'L......']);
		push(t, 'left', { cell: 2 });
		expect(row(t, 0)).toBe('C1.....');
	});

	it('a column pushes the same way', () => {
		const s = board(['.1.....', '.2.....', EMPTY, '.3.....', EMPTY, EMPTY, 'C......']);
		push(s, 'up', { cell: 3 * N + 1 });
		expect(col(s, 1)).toBe('123....');
	});

	it('play counts one move, and a full board is no loss', () => {
		const s = board(['1234012', '3401234', '0123401', '2340123', '4012340', '1234012', '3401234']);
		s.cfg.goal = 0;
		const steps = play(s, 'right', { cell: 3, centre: 0 });
		expect(steps).not.toBeNull();
		expect(s.moves).toBe(1);
		expect(s.status).toBe('playing');
	});

	it('the same push on the same seed brings the same gems', () => {
		const a = board(['..12...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		const b = board(['..12...', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'C......']);
		play(a, 'left', { cell: 3, freed: true, centre: 1 });
		play(b, 'left', { cell: 3, freed: true, centre: 1 });
		expect(a.cells.map((x) => x?.color ?? -1)).toEqual(b.cells.map((x) => x?.color ?? -1));
	});
});
