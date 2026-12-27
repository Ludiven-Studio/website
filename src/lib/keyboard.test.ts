import { describe, it, expect, vi, afterEach } from 'vitest';
import { isTypingTarget } from './keyboard';

/** Stand-in for a DOM node: the helper only reads tagName and isContentEditable. */
const node = (tagName: string, editable = false) =>
	({ tagName, isContentEditable: editable }) as unknown as EventTarget;

afterEach(() => vi.unstubAllGlobals());

describe('isTypingTarget', () => {
	it('claims the fields a player types into', () => {
		// The pseudo field in Leaderboard.tsx and the bolides lobby-code field are both plain inputs.
		expect(isTypingTarget(node('INPUT'))).toBe(true);
		expect(isTypingTarget(node('TEXTAREA'))).toBe(true);
		expect(isTypingTarget(node('SELECT'))).toBe(true);
		expect(isTypingTarget(node('DIV', true))).toBe(true);
	});

	it('leaves the game its keys everywhere else', () => {
		expect(isTypingTarget(node('BODY'))).toBe(false);
		expect(isTypingTarget(node('CANVAS'))).toBe(false);
		expect(isTypingTarget(node('BUTTON'))).toBe(false);
		expect(isTypingTarget(node('DIV'))).toBe(false);
	});

	it('keeps the keys from the game behind a shared popup, or the rules on a first visit', () => {
		// GameTutorial leaves its overlay in the page, hidden once closed.
		const page = (...open: string[]) => vi.stubGlobal('document', { querySelector: (q: string) => (q.split(', ').some((s) => open.includes(s)) ? {} : null) });
		page();
		expect(isTypingTarget(node('BODY'))).toBe(false);
		page('.gm-back');
		expect(isTypingTarget(node('BODY'))).toBe(true);
		page('.tuto-overlay:not([hidden])');
		expect(isTypingTarget(node('BODY'))).toBe(true);
		page('.tuto-overlay');
		expect(isTypingTarget(node('BODY'))).toBe(false);
	});

	it('survives a target that is not an element', () => {
		// A key event can be retargeted at window or document, which have no tagName.
		expect(isTypingTarget(null)).toBe(false);
		expect(isTypingTarget({} as EventTarget)).toBe(false);
	});
});
