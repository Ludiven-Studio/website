import { afterEach, expect, it, vi } from 'vitest';
import { hasSecret, rememberSecret } from './meetups';

afterEach(() => vi.unstubAllGlobals());

it.each(['null', '[]', '3', '{'])('organizer secrets broken in storage (%s) read as none, and the next is kept', (raw) => {
	const kept = new Map([['ludiven-meetup-secrets', raw]]);
	vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
	expect(hasSecret('e1')).toBe(false);
	rememberSecret('e1', 's');
	expect(hasSecret('e1')).toBe(true);
});
