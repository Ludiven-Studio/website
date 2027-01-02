import { beforeEach, describe, expect, it, vi } from 'vitest';
import { letKeysGo } from './keysLetGo';

class Key extends Event {
	code: string;
	key: string;
	constructor(type: string, o: { code?: string; key: string }) {
		super(type);
		this.code = o.code ?? '';
		this.key = o.key;
	}
}
let win: EventTarget, down: Set<string>;
const press = (code: string, key: string) => win.dispatchEvent(new Key('keydown', { code, key }));
const lift = (code: string, key: string) => win.dispatchEvent(new Key('keyup', { code, key }));

beforeEach(() => {
	vi.stubGlobal('KeyboardEvent', Key);
	win = new EventTarget();
	down = new Set();
	letKeysGo(win as unknown as Window);
	win.addEventListener('keydown', (e) => down.add((e as Key).key));
	win.addEventListener('keyup', (e) => down.delete((e as Key).key));
});

describe('a game never keeps a key the player let go', () => {
	it('when the window loses the focus', () => {
		press('ArrowLeft', 'ArrowLeft');
		press('KeyQ', 'q');
		win.dispatchEvent(new Event('blur'));
		expect([...down]).toEqual([]);
	});
	it('when Shift came in between', () => {
		press('KeyD', 'd');
		press('ShiftLeft', 'Shift');
		lift('KeyD', 'D');
		expect([...down]).toEqual(['Shift']);
	});
	it('when ⌘ swallowed the keyup', () => {
		press('MetaLeft', 'Meta');
		press('ArrowUp', 'ArrowUp');
		lift('MetaLeft', 'Meta');
		expect([...down]).toEqual([]);
	});
	it('and a key let go the usual way is sent once', () => {
		const ups: string[] = [];
		win.addEventListener('keyup', (e) => ups.push((e as Key).key));
		press('KeyA', 'a');
		lift('KeyA', 'a');
		win.dispatchEvent(new Event('blur'));
		expect(ups).toEqual(['a']);
	});
});
