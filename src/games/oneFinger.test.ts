import { describe, expect, it } from 'vitest';
import { followTouch, lastFinger } from './oneFinger';

type F = { identifier: number; clientX: number; clientY: number };
const f = (identifier: number, clientX: number): F => ({ identifier, clientX, clientY: 0 });
const fire = (win: EventTarget, type: string, touches: F[], changedTouches: F[] = touches) =>
	win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { touches, changedTouches }));

const drag = (id: number | null = null) => {
	const win = new EventTarget(), log: string[] = [];
	const stop = followTouch(win as unknown as Window, { move: (x) => log.push(`move ${x}`), end: (x) => log.push(`end ${x}`) }, id);
	return { win, log, stop };
};

describe('a drag followed by touch', () => {
	it('a palm laid and lifted neither moves nor ends it', () => {
		const { win, log } = drag();
		fire(win, 'touchstart', [f(1, 10)]);
		fire(win, 'touchstart', [f(1, 10), f(2, 300)], [f(2, 300)]);
		fire(win, 'touchmove', [f(1, 20), f(2, 310)], [f(2, 310)]);
		fire(win, 'touchend', [f(1, 20)], [f(2, 310)]);
		fire(win, 'touchend', [], [f(1, 30)]);
		expect(log).toEqual(['move 20', 'end 30']);
	});
	it('a finger already resting elsewhere is not the one that began it', () => {
		const { win, log } = drag(2);
		fire(win, 'touchmove', [f(1, 5), f(2, 50)]);
		fire(win, 'touchend', [f(2, 50)], [f(1, 5)]);
		fire(win, 'touchend', [], [f(2, 60)]);
		expect(log).toEqual(['move 50', 'end 60']);
	});
	it('a tap without any other event still ends it', () => {
		const { win, log, stop } = drag();
		fire(win, 'touchend', [], [f(7, 12)]);
		stop();
		fire(win, 'touchend', [], [f(7, 12)]);
		expect(log).toEqual(['end 12']);
	});
});

it('of two thumbs, the last one down steers', () => {
	expect(lastFinger([f(1, 10), f(2, 300)])?.clientX).toBe(300);
	expect(lastFinger([f(1, 10)])?.clientX).toBe(10);
	expect(lastFinger([])).toBeNull();
});
