/** A key held while the window loses the focus never sends its keyup, and a letter pressed then let go with Shift sends
 *  another letter's: the car kept turning by itself. The keyup the game waits for is sent in its place. */
export function letKeysGo(win: Window): void {
	const held = new Map<string, string>(); // physical key -> what its keydown said
	const up = (code: string, key: string) => win.dispatchEvent(new KeyboardEvent('keyup', { code, key }));
	const all = () => {
		const keys = [...held];
		held.clear();
		for (const [code, key] of keys) up(code, key);
	};
	win.addEventListener('keydown', (e) => void held.set(e.code, e.key), true);
	win.addEventListener('keyup', (e) => {
		const key = held.get(e.code);
		held.delete(e.code);
		if (key !== undefined && key !== e.key) up(e.code, key);
		if (e.key === 'Meta') all(); // macOS drops the keyup of every key held with ⌘
	}, true);
	win.addEventListener('blur', all);
}
