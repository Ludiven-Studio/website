import { useCallback, useRef } from 'react';

/** The same async action, one run at a time: a double tap on « Jouer » must not join a room twice. */
export function useSingleFlight<A extends unknown[]>(action: (...args: A) => Promise<void>): (...args: A) => Promise<void> {
	const busy = useRef(false);
	const latest = useRef(action);
	latest.current = action;
	return useCallback(async (...args: A) => {
		if (busy.current) return;
		busy.current = true;
		try {
			await latest.current(...args);
		} finally {
			busy.current = false;
		}
	}, []);
}
