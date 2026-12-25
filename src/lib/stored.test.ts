import { afterEach, expect, it, vi } from 'vitest';
import { store, storedIds, storedNumber } from './stored';

const holds = (raw: string | null): void => { vi.stubGlobal('localStorage', { getItem: () => raw }); };

afterEach(() => vi.unstubAllGlobals());

it('reads a list of ids', () => {
	holds('["sudoku","tubes"]');
	expect(storedIds('k')).toEqual(['sudoku', 'tubes']);
});

it('gives an empty list for anything else, so a page never dies on it', () => {
	for (const raw of [null, '', 'null', '{}', '5', '"sudoku"', '["sudoku"', 'NaN', 'true']) {
		holds(raw);
		expect(storedIds('k')).toEqual([]);
	}
	holds('["sudoku",null,5,{}]');
	expect(storedIds('k')).toEqual(['sudoku']);
});

it('gives an empty list when storage is blocked', () => {
	vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
	expect(storedIds('k')).toEqual([]);
});

it('reads a number, or null for anything that is not one', () => {
	holds('5230');
	expect(storedNumber('k')).toBe(5230);
	for (const raw of [null, '', 'null', 'NaN', '1e999', 'x', '{}']) {
		holds(raw);
		expect(storedNumber('k')).toBeNull();
	}
});

it('a full storage never throws into the game', () => {
	vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('quota'); } });
	expect(() => store('k', 12)).not.toThrow();
});
