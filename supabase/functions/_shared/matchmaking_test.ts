import { assert, assertEquals } from 'jsr:@std/assert@1';
import { cleanNick, fits, hostView, isSession, listFor, lookFor, MAX_LIST, MAX_NICK, parseSeek, type Ticket } from './matchmaking.ts';
import cases from './matchmaking.json' with { type: 'json' };

const now = Date.parse('2026-12-15T10:00:00Z');
const at = (s: number) => new Date(now - s * 1000).toISOString();

/** A ticket of the case file's shape, with the fields the list reads. */
function ticket(t: Record<string, unknown>): Ticket {
	return {
		id: String(t.id ?? t.player), nick: '', tier: 0, session: 's-' + t.player, entered_at: at(30), seen_at: at(1), guest: null, host: null, given_at: null, tried: [],
		...cases.defaults, ...t,
	} as unknown as Ticket;
}

Deno.test('who meets whom: every case of the shared file', () => {
	for (const c of cases.cases) {
		assertEquals(fits(ticket(c.seeker), ticket(c.host), c.pick), c.fits, c.name);
	}
});

Deno.test('a search is read strictly; a rated one needs an account and a tête-à-tête', () => {
	const ok = { proto: '19', format: 1, points: 7, rated: true, account: true, tier: 2, nick: 'Bébert', blocked: ['abc_1'] };
	assertEquals(parseSeek(ok), { ...ok, format: 1, points: 7 });
	assertEquals(parseSeek({ ...ok, account: false })?.rated, false);
	assertEquals(parseSeek({ ...ok, format: 2 })?.rated, false);
	assertEquals(parseSeek({ ...ok, blocked: undefined })?.blocked, []);
	assertEquals(parseSeek({ ...ok, proto: '19-test' })?.proto, '19-test', 'the test lane');
	for (const bad of [{ points: 9 }, { format: 4 }, { proto: 'x' }, { proto: '19-prod' }, { proto: 'test' }, { tier: 10 }, { tier: 1.5 }, { rated: 'yes' }, { blocked: ['a b'] }, { blocked: 'h' }]) {
		assertEquals(parseSeek({ ...ok, ...bad }), null, JSON.stringify(bad));
	}
	assertEquals(parseSeek({ ...ok, blocked: Array.from({ length: 301 }, (_, i) => 'p' + i) }), null, 'at most 300 blocked');
});

Deno.test('a name shown to the others: no control characters, cut to its length', () => {
	assertEquals(cleanNick(' Jo\u0000si\u0007ane '), 'Josiane');
	assertEquals([...cleanNick('é'.repeat(40))].length, MAX_NICK);
	assertEquals(cleanNick(42), '');
});

Deno.test('a Unity session id is all it takes to join, and nothing else passes', () => {
	assert(isSession('aB3_x-9KqLmN'));
	assert(!isSession('a b'), 'no space');
	assert(!isSession('abc'), 'too short');
	assert(!isSession(null));
});

Deno.test('« Qui cherche »: the others still searching, the longest first, the blocked never, no Unity id', () => {
	const me = ticket({ player: 'me', blocked: ['rude'], session: null });
	const rows = [
		me,
		ticket({ player: 'late', entered_at: at(5) }),
		ticket({ player: 'early', entered_at: at(90), points: 13 }),
		ticket({ player: 'rude' }),
		ticket({ player: 'blocker', blocked: ['me'] }),
		ticket({ player: 'old', proto: '18' }),
		ticket({ player: 'gone', seen_at: at(11) }),
		ticket({ player: 'met', host: 'x' }),
		ticket({ player: 'taken', guest: 'y' }),
		ticket({ player: 'joining', given_at: at(3), session: null }),
		ticket({ player: 'opening', session: null, entered_at: at(1) }),
		ticket({ player: 'ranked', rated: true }),
	];
	const list = listFor({ ...me, account: false }, rows, now);
	assertEquals(list.map((l) => l.id), ['early', 'ranked', 'late', 'opening']);
	assertEquals(list[0], { id: 'early', nick: '', format: 1, points: 13, rated: false, tier: 0, game: 's-early', waited: 90, joinable: true });
	assertEquals(list.find((l) => l.id === 'opening')?.joinable, false, 'no game opened yet');
	assertEquals(list.find((l) => l.id === 'ranked')?.joinable, false, 'a rated game without an account');
	assert(!JSON.stringify(list).includes('"player"'));
	assertEquals(listFor(me, Array.from({ length: 60 }, (_, i) => ticket({ player: 'p' + i })), now).length, MAX_LIST);
});

Deno.test('« Qui cherche » before a search: any game opened may be joined at its terms, a rated one with an account', () => {
	const rows = [
		ticket({ player: 'pair', format: 2, entered_at: at(70) }),
		ticket({ player: 'ranked', rated: true, points: 13 }),
		ticket({ player: 'opening', session: null }),
	];
	const guest = lookFor(false, rows, now);
	assertEquals(guest.map((l) => [l.id, l.joinable]), [['pair', true], ['ranked', false], ['opening', false]]);
	assertEquals(guest[0], { id: 'pair', nick: '', format: 2, points: 7, rated: false, tier: 0, game: 's-pair', waited: 70, joinable: true });
	assertEquals(guest[2].game, null, 'no game opened yet');
	assertEquals(lookFor(true, rows, now)[1].joinable, true);
	assert(!JSON.stringify(guest).includes('"player"'));
	assertEquals(lookFor(true, Array.from({ length: 60 }, (_, i) => ticket({ player: 'p' + i })), now).length, MAX_LIST);
});

Deno.test('the game given: its session, its terms and the host\'s ticket only', () => {
	assertEquals(hostView({ ...ticket({ player: 'h', blocked: ['secret'] }), nick: 'Josiane', tier: 2 }),
		{ id: 'h', session: 's-h', nick: 'Josiane', format: 1, points: 7, rated: false, tier: 2 });
	assertEquals(hostView({ ...ticket({ player: 'h' }), session: null }), null);
	assertEquals(hostView(null), null);
});
