import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let sent: [string, unknown][];
const umami = { track: (n: string, d?: unknown) => void sent.push([n, d]) };
let win: { umami?: typeof umami };
let lib: typeof import('./analytics');

beforeEach(async () => {
	vi.useFakeTimers();
	vi.resetModules();
	sent = [];
	win = {};
	vi.stubGlobal('window', win);
	lib = await import('./analytics');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('events sent before the statistics script is there', () => {
	it('go in their order once it is, each once', () => {
		lib.trackGame('mine', 'game_started', { mode: 'daily' });
		lib.trackEvent('defi:share', { game: 'mine' });
		vi.advanceTimersByTime(600);
		win.umami = umami;
		vi.advanceTimersByTime(250);
		lib.trackEvent('after');
		vi.advanceTimersByTime(60_000);
		expect(sent.map(([n]) => n)).toEqual(['mine:daily:game_started', 'defi:share', 'after']);
	});
	it('an event of after its arrival goes behind them', () => {
		lib.trackEvent('first');
		win.umami = umami;
		lib.trackEvent('second');
		vi.advanceTimersByTime(60_000);
		expect(sent.map(([n]) => n)).toEqual(['first', 'second']);
	});
	it('are let go when it never comes, and no timer stays', () => {
		for (let i = 0; i < 100; i++) lib.trackEvent(`e${i}`);
		vi.advanceTimersByTime(60_000);
		expect(vi.getTimerCount()).toBe(0);
		lib.trackEvent('late');
		expect(vi.getTimerCount()).toBe(0);
		win.umami = umami;
		lib.trackEvent('back');
		expect(sent.map(([n]) => n)).toEqual(['back']);
	});
});
