import { useEffect, useRef } from 'react';

/** Each call starts a turn and ends the one before; the page going away ends the last. Gives « is it still this turn? ». */
export function useTurn(): () => () => boolean {
	const n = useRef(0);
	useEffect(() => () => { n.current++; }, []);
	return () => {
		const mine = ++n.current;
		return () => n.current === mine;
	};
}
