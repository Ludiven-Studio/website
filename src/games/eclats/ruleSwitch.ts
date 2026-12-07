// Dragon's Gems' shape rule switch (Raphaël, 2026-12-07): one date in the app's version.json moves the app and the site
// together. Once set, the field stays: an app reading no field falls back to the old rule.
import versionFile from '../../../public/dragons-gems/version.json';
import { challengeDay } from '../../lib/day';

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** The switch's instant in ms, or null for no switch. Same format as the app: ISO 8601 with its offset. */
export function parseShapesFrom(field: unknown): number | null {
	if (typeof field !== 'string' || !ISO.test(field)) return null;
	const at = Date.parse(field);
	return Number.isFinite(at) ? at : null;
}

export const SHAPES_FROM = parseShapesFrom((versionFile as { shapes_from?: unknown }).shapes_from);

/** Free play: the rule of the moment. */
export const shapesNow = (now: number = Date.now(), from: number | null = SHAPES_FROM): boolean => from != null && now >= from;

/** A daily keeps its Paris day's rule: on when that day starts at or after the switch, so a day never mixes rules. */
export const shapesOnDay = (day: string, from: number | null = SHAPES_FROM): boolean =>
	from != null && day > challengeDay(new Date(from - 1));
