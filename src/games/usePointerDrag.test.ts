import { describe, expect, it } from 'vitest';
import { followPointer } from './usePointerDrag';

const setup = () => {
	const doc = new EventTarget(), log: string[] = [];
	const say = (what: string) => (x: number, y: number) => void log.push(`${what} ${x},${y}`);
	const drag = followPointer(doc as unknown as Document, { start: say('start'), move: say('move'), end: say('end') });
	const fire = (type: string, pointerId: number, clientX = 0, clientY = 0) =>
		doc.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY }));
	return { drag, fire, log, down: (pointerId: number, clientX = 0, clientY = 0) => drag.down({ pointerId, clientX, clientY }) };
};

describe('one finger drags', () => {
	it('another finger on the page neither moves nor ends the drag', () => {
		const { down, fire, log } = setup();
		down(1, 5, 5);
		fire('pointermove', 2, 300, 300);
		fire('pointerup', 2, 300, 300);
		fire('pointercancel', 3, 9, 9);
		fire('pointermove', 1, 6, 7);
		fire('pointerup', 1, 8, 8);
		expect(log).toEqual(['start 5,5', 'move 6,7', 'end 8,8']);
	});
	it('a new finger on the same element takes over, so a lost release never blocks it', () => {
		const { down, fire, log } = setup();
		down(1, 1, 1);
		down(2, 2, 2);
		fire('pointerup', 1, 1, 1);
		fire('pointermove', 2, 3, 3);
		fire('pointercancel', 2, 4, 4);
		expect(log).toEqual(['start 1,1', 'start 2,2', 'move 3,3', 'end 4,4']);
	});
	it('nothing is heard before a press, after a release or once stopped', () => {
		const { down, drag, fire, log } = setup();
		fire('pointermove', 1);
		down(0, 1, 1);
		fire('pointerup', 0, 1, 1);
		fire('pointerup', 0, 1, 1);
		down(1, 2, 2);
		drag.stop();
		fire('pointerup', 1);
		expect(log).toEqual(['start 1,1', 'end 1,1', 'start 2,2']);
	});
});
