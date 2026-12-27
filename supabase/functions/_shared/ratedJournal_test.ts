// The rated matches' journal (Raphaël, 18/12): the scores kept for the rulings, the matches a silence may rule, 72 hours
// kept, a deleted account's events gone, the facts a phone may add.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { factsOf, Journal, KEEP_MS } from './ratedJournal.ts';
import { ALONE_MS, CLEAR_MS, decide, type Match, type Tally } from './ratedMatch.ts';

const H = 'hosthost', G = 'guestgst';
const T: Tally = { rating: 1000, games: 20, wins: 0, losses: 0, best: 1000 };

function fresh(): Journal {
	return new Journal(':memory:');
}

function score(j: Journal, session: string, player: string, end: number, me: number, them: number, at: number): void {
	j.add({ at, session, player, kind: 'score', data: { end, me, them } });
}

Deno.test('each side keeps its latest end as first reported; a late or older report changes nothing', () => {
	const j = fresh();
	score(j, 's1', H, 3, 2, 4, 1000);
	score(j, 's1', H, 4, 3, 4, 2000);
	score(j, 's1', H, 4, 9, 9, 3000); // the same end again: the first report stands
	score(j, 's1', H, 2, 1, 1, 4000); // an older end coming late
	j.add({ at: 5000, session: 's1', player: H, kind: 'score late', data: { end: 9, me: 7, them: 4 } });
	score(j, 's1', G, 4, 4, 3, 2500);
	score(j, 's2', H, 8, 6, 6, 2000);
	const s = j.scores('s1');
	assertEquals(s.get(H), { end: 4, me: 3, them: 4, at: 2000 });
	assertEquals(s.get(G), { end: 4, me: 4, them: 3, at: 2500 });
	assertEquals(s.size, 2);
});

Deno.test('a silent match is one both phones reported alike, with no word nor ruling since', () => {
	const j = fresh();
	score(j, 'agreed', H, 5, 3, 6, 1000);
	score(j, 'agreed', G, 5, 6, 3, 1100);
	score(j, 'differ', H, 5, 3, 6, 1000);
	score(j, 'differ', G, 5, 5, 3, 1100);
	score(j, 'onlyone', H, 5, 3, 6, 1000);
	score(j, 'said', H, 5, 3, 6, 1000);
	score(j, 'said', G, 5, 6, 3, 1000);
	j.add({ at: 1200, session: 'said', player: G, kind: 'end', data: { word: 'void', how: 'unsure' } });
	score(j, 'ruled', H, 5, 3, 6, 1000);
	score(j, 'ruled', G, 5, 6, 3, 1000);
	j.add({ at: 1300, session: 'ruled', player: null, kind: 'ruling', data: { winner: 'two', by: 'silence' } });
	score(j, 'recent', H, 5, 3, 6, 1000);
	score(j, 'recent', G, 5, 6, 3, 9000);
	assertEquals(j.silent(5000, 20), ['agreed']);
	assertEquals(j.silent(10_000, 20), ['agreed', 'recent']);
	assertEquals(j.silent(10_000, 1), ['agreed']);
});

Deno.test('the journal keeps 72 hours, then deletes', () => {
	const j = fresh();
	score(j, 'old', H, 1, 1, 0, 0);
	score(j, 'new', H, 1, 1, 0, KEEP_MS);
	assertEquals(j.purge(KEEP_MS + 1), 1);
	assertEquals(j.session('old'), []);
	assertEquals(j.session('new').length, 1);
});

Deno.test("a deleted account: every event of it goes, found by its id as the event's player only", () => {
	const j = fresh();
	j.add({ at: 1, session: 's1', player: H, kind: 'start', data: { mode: 'short', side: 'one' } });
	j.add({ at: 2, session: 's1', player: G, kind: 'start', data: { mode: 'short', side: 'two' } });
	j.add({ at: 3, session: 's1', player: H, kind: 'ruling', data: { winner: 'two', by: 'alone, out of reach', abandon: true } });
	j.add({ at: 4, session: 's1', player: null, kind: 'ruling', data: { by: H } }); // never written so; an event of nobody
	assertEquals(j.forget(H), 2);
	assertEquals(j.session('s1').map((e) => e.player), [G, null]);
});

Deno.test('the agreed score: the latest end both reported alike, each by its first report, whatever one phone says alone after', () => {
	const j = fresh();
	score(j, 's1', H, 8, 3, 5, 800);
	score(j, 's1', G, 8, 5, 3, 850);
	score(j, 's1', H, 9, 3, 6, 1000);
	score(j, 's1', G, 9, 6, 3, 1100);
	assertEquals(j.agreed('s1', H, G), { end: 9, one: 3, two: 6, at: 1100 });
	score(j, 's1', H, 99, 7, 6, 2000); // a lone report, far ahead (Codex, 18/12)
	score(j, 's1', G, 10, 7, 3, 2100); // the next end, told apart
	score(j, 's1', H, 10, 3, 7, 2200);
	assertEquals(j.agreed('s1', H, G), { end: 10, one: 3, two: 7, at: 2200 });
	score(j, 's1', G, 11, 7, 4, 2300);
	score(j, 's1', H, 11, 9, 9, 2400); // told apart: end 10 stands
	score(j, 's1', H, 11, 4, 7, 2500); // the same end again: its first report stands
	assertEquals(j.agreed('s1', H, G), { end: 10, one: 3, two: 7, at: 2200 });
	assertEquals(j.agreed('s1', G, H), { end: 10, one: 7, two: 3, at: 2200 }, 'from the other side');
	assertEquals(j.agreed('s2', H, G), null);
});

Deno.test("the sweep's matches: those with no agreed score never take its places", () => {
	const j = fresh();
	for (let i = 0; i < 30; i++) {
		score(j, 'lone' + i, H, 5, 3, 6, 100 + i);
		score(j, 'apart' + i, H, 5, 3, 6, 100 + i);
		score(j, 'apart' + i, G, 5, 5, 3, 100 + i);
	}
	score(j, 'agreed', H, 9, 3, 6, 1000);
	score(j, 'agreed', G, 9, 6, 3, 1000);
	score(j, 'agreed', H, 99, 6, 6, 1100); // a lone report after it hides nothing
	assertEquals(j.silent(5000, 1), ['agreed']);
});

Deno.test("an abandon lifted (the player's own connection failed, said late) is no deserter's", () => {
	const j = fresh();
	j.add({ at: 10, session: 's1', player: H, kind: 'ruling', data: { abandon: true } });
	j.add({ at: 20, session: 's2', player: H, kind: 'ruling', data: { abandon: true } });
	j.add({ at: 30, session: 's2', player: H, kind: 'lift', data: {} });
	assertEquals(j.deserters(0), [{ player: H, abandons: 1, last: 10 }]);
});

Deno.test('a match read before the purge shows nothing past 72 hours', () => {
	const j = fresh();
	score(j, 's1', H, 1, 1, 0, 0);
	score(j, 's1', H, 2, 2, 0, 10);
	assertEquals(j.session('s1').length, 2);
	assertEquals(j.session('s1', KEEP_MS + 5).map((e) => e.at), [10]);
});

Deno.test('the deserters: the abandons the rulings counted, most first', () => {
	const j = fresh();
	for (const [at, who] of [[10, H], [20, H], [30, G], [40, null]] as [number, string | null][]) {
		j.add({ at, session: 's' + at, player: who, kind: 'ruling', data: { abandon: who !== null } });
	}
	assertEquals(j.deserters(0), [{ player: H, abandons: 2, last: 20 }, { player: G, abandons: 1, last: 30 }]);
	assertEquals(j.deserters(25), [{ player: G, abandons: 1, last: 30 }]);
});

Deno.test('the facts a phone may add, and nothing else', () => {
	assertEquals(factsOf({ version: '1.0.34', stop: 'EndUnsure', cutS: 12, nick: 'x', ip: '1.2.3.4' }), {
		version: '1.0.34', stop: 'EndUnsure', cutS: 12,
	});
	assertEquals(factsOf({ version: 'x'.repeat(40), stop: 'a b', cutS: -1 }), {});
	assertEquals(factsOf({ version: '1.0.34-beta', cutS: 1.5 }), { version: '1.0.34-beta' });
	assertEquals(factsOf({ version: '192.168.1.1', stop: 'Raphael' }), {}, 'no free text under a technical name (Codex, 18/12)');
	assertEquals(factsOf({ version: '1.0.34 ', stop: 'endunsure' }), {});
});

Deno.test('a ruling names its rule, for the journal', () => {
	const m: Match = {
		startedAt: 0, other: G, target: 7,
		one: { player: H, tally: T, theirs: 1000, word: null, wordAt: null, how: null, score: { end: 9, me: 3, them: 6, at: 1000 } },
		two: { player: G, tally: T, theirs: 1000, word: 'void', wordAt: 2000, how: 'unsure', score: { end: 9, me: 6, them: 3, at: 1000 } },
	};
	assertEquals(decide(m, 2000 + CLEAR_MS - 1), undefined);
	assertEquals(decide(m, 2000 + CLEAR_MS), { winner: G, by: 'alone, out of reach' });
	m.one.score = { end: 9, me: 5, them: 6, at: 1000 };
	m.two!.score = { end: 9, me: 6, them: 5, at: 1000 };
	assertEquals(decide(m, 2000 + ALONE_MS), { winner: G, by: 'alone' });
	m.one.word = 'lost';
	m.one.wordAt = 2100;
	assertEquals(decide(m, 3000), { winner: G, by: 'void yields' });
	m.one.word = 'won';
	m.one.how = 'cut';
	assertEquals(decide(m, 3000), { winner: null, by: 'dispute' });
});

Deno.test('a journal file kept on disk opens again with what it held, and reads without writing', () => {
	const dir = Deno.makeTempDirSync();
	const path = dir + '/j.sqlite';
	const a = new Journal(path);
	score(a, 's1', H, 2, 1, 1, 100);
	a.close();
	const b = new Journal(path, true);
	assertEquals(b.scores('s1').get(H)?.end, 2);
	let refused = false;
	try {
		b.add({ at: 1, session: 's1', player: H, kind: 'claim', data: {} });
	} catch {
		refused = true;
	}
	assert(refused, 'read-only');
	b.close();
	Deno.removeSync(dir, { recursive: true });
});

Deno.test('a score said while another process holds the file is kept', async () => {
	const path = await Deno.makeTempFile({ suffix: '.sqlite' });
	const j = new Journal(path);
	const other = new Deno.Command(Deno.execPath(), {
		args: ['eval', `import { DatabaseSync } from 'node:sqlite'; const db = new DatabaseSync(${JSON.stringify(path)});
			db.exec('begin immediate'); console.log('held'); await new Promise((r) => setTimeout(r, 400)); db.exec('commit'); db.close();`],
		stdout: 'piped',
	}).spawn();
	const out = other.stdout.getReader();
	await out.read();
	score(j, 's1', H, 6, 7, 3, 1000);
	assertEquals(j.scores('s1').get(H), { end: 6, me: 7, them: 3, at: 1000 });
	while (!(await out.read()).done);
	await other.status;
	j.close();
	await Deno.remove(path);
});
