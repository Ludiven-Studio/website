// A drag followed on the window belongs to the finger that began it: a palm or a second finger neither moves nor ends it.

type Point = (clientX: number, clientY: number) => void;
type Finger = Pick<Touch, 'identifier' | 'clientX' | 'clientY'>;

const find = (list: ArrayLike<Finger>, id: number): Finger | undefined => Array.from(list).find((t) => t.identifier === id);

/** Native touch events (iOS drops pointer events mid-touch). `id` when the drag began on a touchstart; else the first finger seen. */
export function followTouch(win: Pick<Window, 'addEventListener' | 'removeEventListener'>, on: { move: Point; end: Point }, id: number | null = null): () => void {
	let mine = id;
	// A drag begun on pointerdown gets its touchstart right after it.
	const start = (e: TouchEvent): void => { if (mine === null && e.touches.length === 1) mine = e.touches[0].identifier; };
	const move = (e: TouchEvent): void => {
		e.preventDefault();
		if (mine === null) mine = e.touches[0]?.identifier ?? null;
		const t = mine === null ? undefined : find(e.touches, mine);
		if (t) on.move(t.clientX, t.clientY);
	};
	const end = (e: TouchEvent): void => {
		const t = mine === null ? e.changedTouches[0] : find(e.changedTouches, mine);
		if (t) on.end(t.clientX, t.clientY);
	};
	win.addEventListener('touchstart', start, { passive: true });
	win.addEventListener('touchmove', move, { passive: false });
	win.addEventListener('touchend', end, { passive: false });
	win.addEventListener('touchcancel', end, { passive: false });
	return () => {
		win.removeEventListener('touchstart', start);
		win.removeEventListener('touchmove', move);
		win.removeEventListener('touchend', end);
		win.removeEventListener('touchcancel', end);
	};
}

/** Two thumbs on a left / right surface: the last one pressed steers; lifted, the other one takes over. Null: no finger left. */
export const lastFinger = (touches: ArrayLike<Finger>): Finger | null => touches[touches.length - 1] ?? null;
