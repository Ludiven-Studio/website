import { describe, expect, it } from 'vitest';
import { holdButton } from './useHoldButton';

const made = () => {
	const el = new EventTarget(), log: string[] = [];
	const detach = holdButton(el as unknown as HTMLElement, () => log.push('down'), () => log.push('up'));
	return { el, log, detach };
};

describe('a press-and-hold button', () => {
	it('is let go when it leaves the screen under the finger', () => {
		const { el, log, detach } = made();
		el.dispatchEvent(new Event('touchstart', { cancelable: true }));
		detach();
		el.dispatchEvent(new Event('touchend'));
		expect(log).toEqual(['down', 'up']);
	});
	it('says nothing more when it leaves the screen untouched', () => {
		const { el, log, detach } = made();
		el.dispatchEvent(new Event('mousedown'));
		el.dispatchEvent(new Event('mouseup'));
		detach();
		expect(log).toEqual(['down', 'up']);
	});
});
