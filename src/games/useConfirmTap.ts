import { useCallback, useRef, useState } from 'react';

/** Under this, two taps are one double tap, not a yes to the question the first one asked. */
export const DOUBLE_TAP_MS = 500;

/** An action asked twice: the first tap arms it, a second one does it, unless it comes with the first. */
export function useConfirmTap(action: () => void): { armed: boolean; ask: () => void; disarm: () => void } {
	const [armed, setArmed] = useState(false);
	const armedAt = useRef(0);
	const latest = useRef(action);
	latest.current = action;
	const disarm = useCallback(() => setArmed(false), []);
	const ask = useCallback(() => {
		if (!armed) {
			armedAt.current = performance.now();
			setArmed(true);
		} else if (performance.now() - armedAt.current >= DOUBLE_TAP_MS) {
			setArmed(false);
			latest.current();
		}
	}, [armed]);
	return { armed, ask, disarm };
}
