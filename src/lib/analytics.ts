// Safe wrapper around Umami's custom-event API. No-op when Umami isn't loaded
// (e.g. local dev, or domain excluded via data-domains).
import { recordDayActivity } from './streak';

type Umami = { track: (e: string, d?: unknown) => void };
const loaded = (): Umami | undefined => (window as unknown as { umami?: Umami }).umami;

const WAIT_MS = 250, WAITS = 20, EARLY_MAX = 30;
let early: [string, Record<string, unknown> | undefined][] = [];
let waits = 0;

/** Umami's script loads beside the page's own: what happens before it is there is kept a few seconds, then let go (a blocker, a
 *  server that does not answer). */
function send(name: string, data?: Record<string, unknown>): void {
	const umami = loaded();
	if (umami) {
		flush(umami);
		umami.track(name, data);
	} else if (waits < WAITS && early.length < EARLY_MAX) {
		early.push([name, data]);
		if (early.length === 1) setTimeout(wait, WAIT_MS);
	}
}
function flush(umami: Umami): void {
	const kept = early;
	early = [];
	for (const [name, data] of kept) umami.track(name, data);
}
function wait(): void {
	const umami = loaded();
	if (umami) flush(umami);
	else if (++waits < WAITS) setTimeout(wait, WAIT_MS);
	else early = [];
}

type GameEvent = 'game_started' | 'game_won' | 'game_over' | 'hint_used' | 'extra_row' | 'solution_shown' | 'daily_played' | 'daily_done' | 'daily_revealed' | 'discovery';

/** Play mode, so free / daily / levels runs can be told apart in Umami. Games may pass
 *  their own mode string (some use 'level', 'listen', …); it's folded into the event name. */
export type GameMode = 'free' | 'daily' | 'levels';

export function trackGame(
	gameId: string,
	event: GameEvent,
	data: Record<string, unknown> & { mode?: string } = {},
): void {
	if (typeof window === 'undefined') return;
	// Any game event = played today → feeds the daily-return (activity) streak. Idempotent.
	recordDayActivity();
	// The event NAME carries the game and (when provided) the mode — and for a levels
	// run the level number, e.g. "mine:level_007:game_won" — so Umami's event list is
	// readable at a glance; the properties keep game / event / mode / level separate for
	// filtering and aggregation.
	const seg = data.mode === 'levels' && typeof data.level === 'number'
		? `level_${String(data.level).padStart(3, '0')}`
		: data.mode;
	const name = seg ? `${gameId}:${seg}:${event}` : `${gameId}:${event}`;
	send(name, { game: gameId, event, ...data });
}

/** Track a non-game custom event in Umami (e.g. wallet / shop actions). No-op without Umami. */
export function trackEvent(name: string, data?: Record<string, unknown>): void {
	if (typeof window === 'undefined') return;
	send(name, data);
}
