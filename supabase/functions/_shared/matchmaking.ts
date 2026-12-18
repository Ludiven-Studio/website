// Pétanque Game's matchmaker (functions/matchmaker): what a search sends, who may meet whom, what the others see.
// The meeting itself is made in the database (migration 20261214200000_mm_tickets.sql, mm_match); fits() here is its
// mm_fits, and the game's Core/MatchRules.cs the same again, all three checked against matchmaking.json.


/** A ticket as the table holds it (the fields the rules read). */
export interface Ticket {
	id: string;
	player: string;
	nick: string;
	proto: string;
	format: number;
	points: number;
	rated: boolean;
	account: boolean;
	tier: number;
	blocked: string[];
	widened: boolean;
	session: string | null;
	entered_at: string;
	seen_at: string;
	guest: string | null;
	host: string | null;
	/** Set while it joins the game it was given, its host gone or not. */
	given_at: string | null;
	/** The games it failed to join in this search: never given again. */
	tried: string[];
}

/** What a search sends: its criteria and who it never wants to meet. */
export interface Seek {
	nick: string;
	proto: string;
	format: 1 | 2 | 3;
	points: 7 | 13;
	rated: boolean;
	account: boolean;
	tier: number;
	blocked: string[];
}

/** A ticket silent this long leaves the queue (mm_expire). */
export const SILENT_S = 10;
export const MAX_BLOCKED = 300;
export const MAX_NICK = 24;
/** The most searches shown in « Qui cherche en ce moment ». */
export const MAX_LIST = 40;

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** The game's protocol, as async-game's, or a test lane's (« 19-test »), which meets only its own. */
const PROTO_RE = /^\d{1,4}(-test)?$/;
const SESSION_RE = /^[A-Za-z0-9_-]{4,80}$/;
const TICKET_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isProto = (p: unknown): p is string => typeof p === 'string' && PROTO_RE.test(p);
export const isSession = (s: unknown): s is string => typeof s === 'string' && SESSION_RE.test(s);
export const isTicket = (s: unknown): s is string => typeof s === 'string' && TICKET_RE.test(s);

/** A name as shown to the others: no control characters, at most MAX_NICK characters. */
export function cleanNick(n: unknown): string {
	if (typeof n !== 'string') return '';
	// deno-lint-ignore no-control-regex
	return [...n.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim()].slice(0, MAX_NICK).join(''); // eslint-disable-line no-control-regex
}

/** A search's body, else null. A rated search needs an account and a tête-à-tête, as the game rates only those. */
export function parseSeek(b: Record<string, unknown>): Seek | null {
	const { format, points, tier } = b;
	if (!isProto(b.proto) || (format !== 1 && format !== 2 && format !== 3) || (points !== 7 && points !== 13)) return null;
	if (typeof b.rated !== 'boolean' || typeof b.account !== 'boolean') return null;
	if (typeof tier !== 'number' || !Number.isInteger(tier) || tier < 0 || tier > 9) return null;
	const blocked = b.blocked ?? [];
	if (!Array.isArray(blocked) || blocked.length > MAX_BLOCKED || !blocked.every((x) => typeof x === 'string' && ID_RE.test(x))) return null;
	return {
		nick: cleanNick(b.nick), proto: b.proto, format, points, tier,
		rated: b.rated && b.account && format === 1, account: b.account, blocked: blocked as string[],
	};
}

/** Whether seeker `s` may be given host `h`'s waiting game; `pick`: asked for by name, at the host's terms. As mm_fits. */
export function fits(s: Ticket, h: Ticket, pick: boolean): boolean {
	return s.player !== h.player &&
		s.proto === h.proto &&
		s.format === h.format &&
		!h.blocked.includes(s.player) &&
		!s.blocked.includes(h.player) &&
		(!h.rated || s.account) &&
		(pick || s.widened || (s.points === h.points && s.rated === h.rated));
}

/** Whether `me` sees `t` among the players searching: another player of its version, still searching, alive, and
 *  neither having blocked the other. */
export function visible(me: Ticket, t: Ticket, now: number): boolean {
	return t.player !== me.player &&
		t.proto === me.proto &&
		t.host === null && t.guest === null && t.given_at === null &&
		now - Date.parse(t.seen_at) < SILENT_S * 1000 &&
		!t.blocked.includes(me.player) &&
		!me.blocked.includes(t.player);
}

/** « Qui cherche en ce moment »: the longest waiting first, each with what it plays and whether a tap may join it. No
 *  Unity player id leaves the server: a line is named by its ticket; `game`, its public Unity game, which Unity's own
 *  list shows anyone, lets the phone leave that game out of the older versions' lines. */
export function listFor(me: Ticket, rows: Ticket[], now: number) {
	return rows.filter((t) => visible(me, t, now))
		.sort((a, c) => a.entered_at.localeCompare(c.entered_at))
		.slice(0, MAX_LIST)
		.map((t) => ({
			id: t.id, nick: t.nick, format: t.format, points: t.points, rated: t.rated, tier: t.tier, game: t.session,
			waited: Math.max(0, Math.floor((now - Date.parse(t.entered_at)) / 1000)),
			joinable: t.session !== null && fits(me, t, true),
		}));
}

/** « Qui cherche » for a player not searching yet (mm_look's rows, already filtered): a tap on a line starts a search
 *  at that line's terms, so it may join any game that has opened, but a rated one only with an account. */
export function lookFor(account: boolean, rows: Ticket[], now: number) {
	return rows.slice(0, MAX_LIST).map((t) => ({
		id: t.id, nick: t.nick, format: t.format, points: t.points, rated: t.rated, tier: t.tier, game: t.session,
		waited: Math.max(0, Math.floor((now - Date.parse(t.entered_at)) / 1000)),
		joinable: t.session !== null && (!t.rated || account),
	}));
}

/** The game given, as the guest's phone needs it: the Unity session to join, what it will play, and the host's ticket
 *  to name in « taken ». */
export function hostView(h: Partial<Ticket> | null | undefined) {
	if (!h || !h.session) return null;
	return { id: h.id, session: h.session, nick: h.nick ?? '', format: h.format, points: h.points, rated: h.rated, tier: h.tier };
}
