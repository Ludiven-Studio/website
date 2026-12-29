// The tournament service's pure parts (functions/tournament): what a call may carry, and how a rated match counts.

/** A rated_matches row as the service reads it. */
export interface RatedRow {
	session: string;
	one_player: string;
	two_player: string | null;
	one_word: string | null;
	two_word: string | null;
	winner: string | null;
	ruled_at: string | null;
	started_at: string;
	/** The score both phones agreed on, each side's; null when none was agreed (or before rated-match writes it). */
	one_score?: number | null;
	two_score?: number | null;
}

export const isSlot = (s: unknown): s is number => typeof s === 'number' && Number.isSafeInteger(s) && s > 0;
/** A referral code as r_code makes them: 6 of A-Z without I and O, 2-9 (up to 8 accepted); any case typed. */
export const isCode = (c: unknown): c is string => typeof c === 'string' && /^[A-HJ-NP-Za-hj-np-z2-9]{6,8}$/.test(c);

/** A ruled match's two players and winner (null: nobody), or null while it is not ruled or has one player. */
export function ratedRuling(r: RatedRow): { one: string; two: string; winner: string | null; oneScore: number | null; twoScore: number | null } | null {
	if (!r.ruled_at || !r.two_player) return null;
	const ok = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 99;
	const both = ok(r.one_score) && ok(r.two_score);
	return { one: r.one_player, two: r.two_player, winner: r.winner, oneScore: both ? r.one_score! : null, twoScore: both ? r.two_score! : null };
}

/** A phone's own score, 0 to 99, else null. */
export const scoreOf = (v: unknown): number | null => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 99 ? v : null;

/** A phone's random id for one finished match (referral). */
export const isMatchId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v);

/** A database call that failed: its message holds the call's name and Postgres's code, never Postgres's text. */
export class DbFailed extends Error {
	constructor(readonly what: string, readonly code?: string) {
		super(`${what} failed${code && /^[0-9A-Z]{5,8}$/.test(code) ? ' ' + code : ''}`);
	}
}

/** What a log may say of an error: Postgres quotes input values (a player id) in its messages and details. */
export function logText(e: unknown): string {
	if (e instanceof DbFailed) return e.message;
	const code = (e as { code?: unknown } | null)?.code;
	if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return 'db ' + code;
	if (!(e instanceof Error)) return typeof e;
	const text = e.message
		.replace(/(["'`]).*?\1|\(.*?\)|=\S+/g, '…')
		.replace(/[A-Za-z0-9_-]{12,}/g, '…');
	return (e.name + ': ' + text).slice(0, 120);
}
