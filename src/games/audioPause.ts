// The music games count beats on the audio clock: it stops with the picture when the page is hidden, or every note is missed meanwhile.

import { useEffect } from 'react';
import type { RefObject } from 'react';

type Clock = Pick<AudioContext, 'state' | 'suspend' | 'resume'>;
type Target = Pick<Document, 'addEventListener' | 'removeEventListener'>;

/** Returns the way to stop watching. A phone may refuse to start the sound again without a touch: the next one does it. */
export function watchAudio(doc: Target & Pick<Document, 'hidden'>, clock: () => Clock | null): () => void {
	let held = false;
	const wake = (): void => {
		const c = clock();
		if (!held || doc.hidden || !c) return;
		if (c.state === 'running') held = false;
		else void c.resume().then(() => { held = false; }, () => undefined);
	};
	const look = (): void => {
		const c = clock();
		if (!doc.hidden) return wake();
		if (!c || c.state === 'suspended' || c.state === 'closed') return; // « interrupted » by iOS counts as playing
		held = true;
		void c.suspend().catch(() => undefined);
	};
	const on = [['visibilitychange', look], ['pointerdown', wake], ['touchend', wake], ['keydown', wake]] as const;
	for (const [type, fn] of on) doc.addEventListener(type, fn);
	return () => { for (const [type, fn] of on) doc.removeEventListener(type, fn); };
}

export function useAudioPause(ref: RefObject<AudioContext | null>): void {
	useEffect(() => watchAudio(document, () => ref.current), [ref]);
}
