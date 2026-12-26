// async-game's rules, apart so they are tested without a database (asyncGames_test.ts). Pétanque Game's games over
// days: each player has a turn of 1 or 3 days (owner's call, 2026-12-02), a turn not played in time loses the game.

export const MODES = { daily1: 1, daily3: 3 } as const;
export type Mode = keyof typeof MODES;

/** Games open or under way a player may hold at once. */
export const MAX_ACTIVE = 10;

/** A move, a ruling or a state bigger than this is refused: a real one is a few kilobytes. */
export const MAX_JSON = 64_000;

/** A request bigger than this is refused before it is parsed: a move and its ruling at their largest, and some room. */
export const MAX_BODY = 160_000;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

export const isMode = (m: unknown): m is Mode => typeof m === 'string' && m in MODES;
export const isPoints = (p: unknown): p is 7 | 13 => p === 7 || p === 13;
export const isProto = (p: unknown): p is string => typeof p === 'string' && /^\d{1,4}$/.test(p);
export const isId = (s: unknown): s is string =>
	typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** A friend's code, six letters and digits that cannot be misread (no I, O, 0, 1). */
export function newCode(random: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n): string {
	let s = '';
	for (let i = 0; i < 6; i++) s += CODE_CHARS[random(CODE_CHARS.length)];
	return s;
}

/** The toss before a game (owner's call, 03/12): the side that throws the first jack, from the game's seed, as the
 * phones read it (Pétanque Game's Rules13.Toss). */
export const tossOf = (seed: number): 0 | 1 => ((seed >>> 8) & 1) as 0 | 1;

/** Who throws the first jack: the toss's winner from protocol 16, the host before it, as those phones lay their board
 * (Codex's review, 04/12: two phones of protocol 15 would each wait for the other). */
export const firstTurn = (seed: number, proto: unknown): 0 | 1 => (Number(proto) >= 16 ? tossOf(seed) : 0);

/** The ground a friend's game's creator chose (owner's call, 03/12): a surface 0-3 and a roughness 1-100, each null when
 * left to chance or not a valid one, so the phones draw it from the seed as before. */
export function parseGround(b: Record<string, unknown>): { surface: number | null; pitch: number | null } {
	const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
	return { surface: int(b.surface, 0, 3), pitch: int(b.pitch, 1, 100) };
}

/** The end of a turn that starts at `now`. */
export const deadline = (mode: Mode, now: number): string => new Date(now + MODES[mode] * 86_400_000).toISOString();

/** The side a player plays in a game: 0 the host, 1 the guest, null for a stranger. */
export function sideOf(game: { host: string; guest: string | null }, player: string): 0 | 1 | null {
	if (game.host === player) return 0;
	if (game.guest === player) return 1;
	return null;
}

/** A player's name and look as their phone says them, trimmed to what the game shows. Null when it is not one. */
export function parseKit(k: unknown): Record<string, string | number> | null {
	if (!k || typeof k !== 'object') return null;
	const o = k as Record<string, unknown>;
	const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
	const rating = typeof o.Rating === 'number' && Number.isFinite(o.Rating) ? Math.max(0, Math.min(5000, Math.round(o.Rating))) : 0;
	return { Boule: str(o.Boule, 40), Avatar: str(o.Avatar, 60), Nick: str(o.Nick, 30), Outfit: str(o.Outfit, 40), Rating: rating };
}

/** A JSON value the phone sends as it is (a move, a ruling, a state): an object, not too big. */
export function jsonOk(v: unknown): boolean {
	return !!v && typeof v === 'object' && JSON.stringify(v).length <= MAX_JSON;
}

export interface MoveCall {
	n: number;
	next: 0 | 1;
	score: [number, number];
	over: boolean;
	winner: 0 | 1 | null;
}

/** The most one end can give: three boules each, a game over days being played one against one. */
const END_MAX = 3;
/** The most a side can stand at: 12, then such an end (24/12: 13 refused for ever the last boule of a match to 13 won 14 or
 *  15, four in ten). */
const MAX_SCORE = 12 + END_MAX;

/** A move's call checked: its number, the side playing next, the score, the end. Null when it is not one. */
export function parseMove(b: Record<string, unknown>): MoveCall | null {
	const n = b.n, next = b.next, score = b.score, over = b.over === true, winner = b.winner;
	if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 10_000) return null;
	if (next !== 0 && next !== 1) return null;
	if (!Array.isArray(score) || score.length !== 2 || !score.every((s) => Number.isInteger(s) && s >= 0 && s <= MAX_SCORE)) return null;
	if (over && winner !== 0 && winner !== 1) return null;
	if (!jsonOk(b.move)) return null;
	if (b.ruling !== undefined && b.ruling !== null && !jsonOk(b.ruling)) return null;
	return { n, next, score: [score[0], score[1]], over, winner: over ? (winner as 0 | 1) : null };
}

/** Whether a move may be played: the game under way, its turn not over, the side to play, the next number. */
export function mayMove(
	game: { status: string; turn: number; moves: number; deadline?: string | null },
	side: 0 | 1,
	n: number,
	now = Date.now(),
): string | null {
	if (game.status !== 'playing') return 'not under way';
	if (game.deadline && Date.parse(game.deadline) <= now) return 'too late';
	if (game.turn !== side) return 'not your turn';
	if (game.moves !== n) return 'out of order';
	return null;
}

/** A JSON value with its object keys sorted, so two copies compare equal whatever order jsonb gave them back in. */
function canon(v: unknown): unknown {
	if (Array.isArray(v)) return v.map(canon);
	if (v && typeof v === 'object') {
		return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])]));
	}
	return v;
}

/** Whether a move sent again is the one already kept: its reply was lost, so the phone resends it; it gets OK, not
 * « out of order ». The same number, side and throw. */
export function isReplay(kept: { side: number; move: unknown } | null, side: 0 | 1, move: unknown): boolean {
	return !!kept && kept.side === side && JSON.stringify(canon(kept.move)) === JSON.stringify(canon(move));
}

/** Whether a move's score and end hold together: no score goes down, one side at most scores, no more than an end gives, a
 * game ends when a side reaches its points, that side winning it, and a side may declare itself the winner only with those
 * points (the other side may win by this side's timeouts). */
export function mayScore(points: number, before: [number, number], side: 0 | 1, call: MoveCall): string | null {
	const won = [call.score[0] - before[0], call.score[1] - before[1]];
	if (won[0] < 0 || won[1] < 0 || won[0] > END_MAX || won[1] > END_MAX || (won[0] > 0 && won[1] > 0)) return 'bad score';
	const reached = call.score[0] >= points || call.score[1] >= points;
	if (reached && !call.over) return 'bad score';
	if (reached && call.score[call.winner as 0 | 1] < points) return 'bad score';
	if (call.over && call.winner === side && call.score[side] < points) return 'bad score';
	return null;
}

/** The body of a request as an object, null when it is not JSON, 'too big' past MAX_BODY bytes, read no further. */
export async function readBody(req: Request, max = MAX_BODY): Promise<Record<string, unknown> | null | 'too big'> {
	const declared = Number(req.headers.get('content-length') ?? NaN);
	if (declared > max) return 'too big';
	if (!req.body) return null;
	const reader = req.body.getReader();
	const parts: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.length;
		if (size > max) {
			await reader.cancel();
			return 'too big';
		}
		parts.push(value);
	}
	const all = new Uint8Array(size);
	let at = 0;
	for (const p of parts) {
		all.set(p, at);
		at += p.length;
	}
	try {
		const v = JSON.parse(new TextDecoder().decode(all));
		return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
	} catch {
		return null;
	}
}

/** The turn's end after a move: kept while the same side plays on, a new one when the other side's turn comes. */
export function nextDeadline(mode: Mode, was: string | null, sideBefore: number, next: number, now: number): string {
	return next === sideBefore && was ? was : deadline(mode, now);
}

/** What « Mes parties » shows of a game, from the asking player's side; -1 for no winner (the game's JSON reader has no null). */
/** The phone plays the FIPJP's 2027 rules: a 1.0.29 says « rules: "2027" » as it creates, joins or seeks (Raphaël, 15/12). */
export const says2027 = (b: Record<string, unknown>): boolean => b.rules === '2027';

/** The game's rules, frozen as it starts: the 2027 ones only when both phones play them, so a game with a 1.0.28 in it,
 * or one opened before them, keeps the rules before 2027 on both boards. */
export const rules2027At = (hostSaid: unknown, guestSays: boolean): boolean => hostSaid === true && guestSays;

/** The aim levels a phone may name, in the game's order (OnlineRules.AimWords). */
export const AIM_WORDS = ['debutant', 'amateur', 'club', 'departemental', 'regional', 'national', 'professionnel'];

/** The aim level the phone plays at, as a 1.0.36 says it (« aim: "regional" », the site's word); null for an older one. */
export const aimSaid = (b: Record<string, unknown>): string | null =>
	typeof b.aim === 'string' && AIM_WORDS.includes(b.aim) ? b.aim : null;

/** The game's aim level, frozen as it starts: the host's word when both phones name one, else none, which every phone
 * plays as Club's (Raphaël, 21/12: « réglable »). */
export const aimAt = (hostSaid: unknown, guestSaid: string | null): string | null =>
	typeof hostSaid === 'string' && AIM_WORDS.includes(hostSaid) && guestSaid !== null ? hostSaid : null;

/** A resigned game's score: the winner reaches the game's points, the side that resigned keeps its own (Raphaël, 21/12:
 * « 13 contre score atteint »). */
export function resignScore(g: Record<string, unknown>, resigning: 0 | 1): { score0: number; score1: number } {
	const target = Number(g.points) || 13;
	const own = Number(resigning === 0 ? g.score0 : g.score1) || 0;
	return resigning === 0 ? { score0: own, score1: target } : { score0: target, score1: own };
}

/** A move as `get` gives it. The first jack missed under the 2027 rules is thrown again by the other side: its ruling holds no
 *  body, and Pétanque Game's versions 1.0.29 to 1.0.39 drop such a ruling, so the player to throw waits for ever and loses on
 *  time (24/12). One number in place of none: every version takes the ruling, and no version lays a body from it. */
export function oneForNone<T extends { ruling?: unknown }>(row: T): T {
	const r = row.ruling as { Bodies?: unknown; Match?: unknown } | null | undefined;
	if (!r || !Array.isArray(r.Bodies) || r.Bodies.length > 0 || !Array.isArray(r.Match) || r.Match.length === 0) return row;
	return { ...row, ruling: { ...r, Bodies: [0] } };
}

export function view(g: Record<string, unknown>, me: 0 | 1) {
	const them = me === 0 ? g.guest_kit : g.host_kit;
	return {
		id: g.id, mode: g.mode, points: g.points, status: g.status, public: g.public,
		code: g.status === 'open' && me === 0 ? g.code : null,
		side: me, turn: g.turn, deadline: g.deadline, moves: g.moves,
		score: [g.score0, g.score1], winner: g.winner ?? -1, reason: g.reason, seed: g.seed, proto: g.proto,
		surface: g.surface ?? -1, pitch: g.pitch ?? -1, rules2027: g.rules2027 === true,
		aim: typeof g.aim === 'string' ? g.aim : '',
		seen: me === 0 ? g.seen0 : g.seen1,
		mine: me === 0 ? g.host_kit : g.guest_kit, them: them ?? null,
		updated: g.updated_at,
	};
}
