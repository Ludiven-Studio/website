import { useRef } from 'react';

/** What the player asked last wins: an answer that comes after they moved on is dropped, and a room it holds is left. */
export class LastAsk {
	private turn = 0;
	/** The player moved on: nothing still on its way may come back. */
	drop(): void {
		this.turn++;
	}
	/** The answer, or undefined when the player moved on meanwhile. */
	async wait<T>(asked: Promise<T>): Promise<T | undefined> {
		const mine = ++this.turn;
		const got = await asked;
		if (mine === this.turn) return got;
		(got as { leave?: () => void } | null)?.leave?.();
		return undefined;
	}
}

export function useLastAsk(): LastAsk {
	const ref = useRef<LastAsk | null>(null);
	return (ref.current ??= new LastAsk());
}
