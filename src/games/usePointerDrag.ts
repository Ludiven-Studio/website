// Unified drag / aim / swipe for mouse, touch AND pen via Pointer Events only.
// Fixes iOS Safari, where mixing touch events with pointer handlers made drags do nothing.
// No setPointerCapture (that breaks iOS); a document-level pointermove/up tracks the drag
// after the finger leaves the element. The element MUST have `touch-action: none` so the
// page doesn't scroll during a drag.
//
//   const { onPointerDown } = usePointerDrag(start, move, end);
//   <canvas onPointerDown={onPointerDown} /> // with touch-action:none in CSS
//
// start/move/end all receive (clientX, clientY); callbacks that don't need the args ignore them.

import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

type Point = (clientX: number, clientY: number) => void;

/** The drag itself: one finger at a time. A palm or a second finger elsewhere on the page neither moves nor ends it; pressed on
 *  the same element, a new finger takes over. */
export function followPointer(
	doc: Pick<Document, 'addEventListener' | 'removeEventListener'>,
	on: { start: Point; move: Point; end: Point },
): { down: (ev: Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>) => void; stop: () => void } {
	let id: number | null = null;
	const onMove = (ev: PointerEvent): void => { if (ev.pointerId === id) on.move(ev.clientX, ev.clientY); };
	const onUp = (ev: PointerEvent): void => {
		if (ev.pointerId !== id) return;
		id = null;
		on.end(ev.clientX, ev.clientY);
	};
	doc.addEventListener('pointermove', onMove);
	doc.addEventListener('pointerup', onUp);
	doc.addEventListener('pointercancel', onUp);
	return {
		down: (ev) => {
			id = ev.pointerId;
			on.start(ev.clientX, ev.clientY);
		},
		stop: () => {
			doc.removeEventListener('pointermove', onMove);
			doc.removeEventListener('pointerup', onUp);
			doc.removeEventListener('pointercancel', onUp);
		},
	};
}

export function usePointerDrag(
	start: Point,
	move: Point,
	end: Point,
): { onPointerDown: (e: ReactPointerEvent) => void } {
	const s = useRef(start); s.current = start;
	const m = useRef(move); m.current = move;
	const e = useRef(end); e.current = end;
	const drag = useRef<ReturnType<typeof followPointer> | null>(null);

	useEffect(() => {
		const d = followPointer(document, {
			start: (x, y) => s.current(x, y),
			move: (x, y) => m.current(x, y),
			end: (x, y) => e.current(x, y),
		});
		drag.current = d;
		return () => { d.stop(); drag.current = null; };
	}, []);

	return { onPointerDown: (ev: ReactPointerEvent): void => drag.current?.down(ev) };
}
