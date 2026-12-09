// deno test supabase/functions/_shared/shotPrizes_test.ts
import { assertEquals } from 'jsr:@std/assert@1';
import { bounds, claimSince, prizeKey, prizesFile, closing, endedPeriods, LAST_READ_MS, newerThan, openPeriods, paidPlaces, prize, readable, rowsFrom, seriesTenths, tooFast } from './shotPrizes.ts';

Deno.test('the prizes are the game\'s table', () => {
	assertEquals([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((r) => prize(false, r)), [500, 300, 200, 150, 125, 100, 90, 80, 70, 60, 0]);
	assertEquals([1, 2, 3, 4, 10, 11, 20, 21, 50, 51].map((r) => prize(true, r)), [2000, 1200, 800, 400, 400, 200, 200, 100, 100, 0]);
	assertEquals(prize(false, 0), 0);
	assertEquals([paidPlaces(false), paidPlaces(true)], [10, 50]);
});

Deno.test('the cron\'s day closes the day, and the week on a Sunday', () => {
	assertEquals(closing('2026-11-18', new Date('2026-11-18T23:59:10Z')), [{ board: 'shots_day', week: false, period: '2026-11-18' }]);
	assertEquals(closing('2026-11-22', new Date('2026-11-22T23:59:40Z')), [
		{ board: 'shots_day', week: false, period: '2026-11-22' },
		{ board: 'shots_week', week: true, period: '2026-11-16' },
	]);
});

Deno.test('a call that comes past midnight closes nothing: Unity has reset the rankings', () => {
	assertEquals(closing('2026-11-18', new Date('2026-11-19T00:00:02Z')), null);
	assertEquals(closing('2026-11-18', new Date('2026-11-17T23:59:00Z')), null, 'nor a day to come');
	assertEquals(closing('18/11/2026', new Date('2026-11-18T23:59:00Z')), null, 'nor a malformed day');
});

Deno.test('only paid places with points are kept, and no name', () => {
	const lines = Array.from({ length: 12 }, (_, i) => ({ playerId: 'p' + i, rank: i, score: 46.0302 - i }));
	lines[2].score = 0; // a series of 0 wins nothing
	lines[3].playerId = ''; // no id: skipped
	const rows = rowsFrom(lines, 'shots_day', false, '2026-11-18');
	assertEquals(rows.map((r) => [r.player_id, r.rank, r.score, r.coins]), [
		['p0', 1, 46, 500], ['p1', 2, 45, 300], ['p4', 4, 42, 150], ['p5', 5, 41, 125], ['p6', 6, 40, 100],
		['p7', 7, 39, 90], ['p8', 8, 38, 80], ['p9', 9, 37, 70], ['p10', 10, 36, 60],
	]);
	assertEquals(Object.keys(rows[0]).sort(), ['board', 'coins', 'period', 'player_id', 'rank', 'score']);
});

Deno.test('a deleted account\'s line is skipped and the places below move up', () => {
	const rows = rowsFrom([
		{ playerId: 'x', rank: 0, score: 48, metadata: '{"nick":"","gone":"1"}' },
		{ playerId: 'a', rank: 1, score: 40, metadata: '{"nick":"Marcel"}' },
		{ playerId: 'b', rank: 2, score: 30 },
	], 'shots_day', false, '2026-11-18');
	assertEquals(rows.map((r) => [r.player_id, r.rank, r.coins]), [['a', 1, 500], ['b', 2, 300]]);
});

Deno.test('the last reading is 10 s before the reset, and none past it stands for the period', () => {
	const day = bounds(false, '2026-11-22');
	assertEquals([new Date(day.start).toISOString(), new Date(day.end).toISOString()], ['2026-11-22T00:00:00.000Z', '2026-11-23T00:00:00.000Z']);
	assertEquals(new Date(bounds(true, '2026-11-16').end).toISOString(), '2026-11-23T00:00:00.000Z', 'the week ends with Sunday');
	const t = (s: string) => Date.parse(s);
	assertEquals(new Date(day.end - LAST_READ_MS).toISOString(), '2026-11-22T23:59:50.000Z');
	assertEquals(readable(false, '2026-11-22', t('2026-11-22T23:59:50Z')), true);
	assertEquals(readable(true, '2026-11-16', t('2026-11-22T23:59:57.9Z')), true);
	assertEquals(readable(false, '2026-11-22', t('2026-11-22T23:59:58Z')), false, 'too near the reset');
	assertEquals(readable(false, '2026-11-22', t('2026-11-23T00:00:01Z')), false, 'after the reset');
	assertEquals(readable(false, '2026-11-22', t('2026-11-21T23:59:59Z')), false, 'before the day');
	assertEquals(readable(false, '2026-11-23', t('2026-11-23T00:03:00Z')), false, 'Unity may not have reset yet');
	assertEquals(readable(true, '2026-11-23', t('2026-11-23T00:07:00Z')), true);
});

Deno.test('the drafts read the running day and week', () => {
	const at = (s: string) => openPeriods(new Date(s)).map((p) => `${p.board}:${p.period}`);
	assertEquals(at('2026-11-19T10:07:00Z'), ['shots_day:2026-11-19', 'shots_week:2026-11-16']);
	assertEquals(at('2026-11-22T23:52:00Z'), ['shots_day:2026-11-22', 'shots_week:2026-11-16'], 'Sunday ends the week');
	assertEquals(at('2026-11-23T00:07:00Z'), ['shots_day:2026-11-23', 'shots_week:2026-11-23']);
});

Deno.test('a run catches up every period that ended in the last 8 days, each board on its own', () => {
	const ended = (s: string) => endedPeriods(new Date(s)).map((p) => `${p.board}:${p.period}`);
	// Monday 00:07 after a lost Sunday snapshot: the day and the week both come back.
	const monday = ended('2026-11-23T00:07:00Z');
	assertEquals(monday.includes('shots_day:2026-11-22') && monday.includes('shots_week:2026-11-16'), true);
	assertEquals(monday.includes('shots_day:2026-11-23') || monday.includes('shots_week:2026-11-23'), false, 'nothing still running');
	assertEquals(monday.filter((p) => p.startsWith('shots_day'))[0], 'shots_day:2026-11-17', 'nothing before the first snapshot');
	const later = ended('2026-12-10T12:00:00Z');
	assertEquals(later.filter((p) => p.startsWith('shots_day')).length, 8);
	assertEquals(later.filter((p) => p.startsWith('shots_week')), ['shots_week:2026-11-30']);
	assertEquals(ended('2026-11-17T12:00:00Z'), []);
});

Deno.test('a prize stays claimable as long as it is kept: 30 days from when it was paid', () => {
	assertEquals(claimSince(Date.parse('2026-12-20T09:00:00Z')), '2026-11-20T09:00:00.000Z');
	// A week from 16/11, paid on 23/11 at midnight, is still claimed on 20/12 (the former 15 days by period start dropped it on 02/12).
	assertEquals(claimSince(Date.parse('2026-12-20T09:00:00Z')) <= '2026-11-23T00:00:00.000Z', true);
});

Deno.test('the public prizes file names no player id, and each player finds their own rows', async () => {
	const now = Date.parse('2026-12-08T23:59:30Z');
	const rows = [
		{ player_id: 'abc', board: 'shots_week', period: '2026-12-01', rank: 4, score: 90, coins: 400 },
		{ player_id: 'abc', board: 'shots_day', period: '2026-12-08', rank: 1, score: 120, coins: 500 },
		{ player_id: 'abc', board: 'shots_day', period: '2026-12-07', rank: 2, score: 110, coins: 300 },
		{ player_id: 'xyz', board: 'shots_day', period: '2026-12-08', rank: 2, score: 100, coins: 300 },
	];
	const file = await prizesFile(rows, now);
	const text = JSON.stringify(file);
	assertEquals(text.includes('abc') || text.includes('xyz'), false);
	assertEquals([file.v, file.generatedAt, file.since], [1, '2026-12-08T23:59:30.000Z', claimSince(now)]);
	// The game's key: sha256("shot-prizes:abc"), checked against a value computed apart.
	const key = await prizeKey('abc');
	assertEquals(key, 'cf22226d47dd920de9409cd0decb85de6a4b44eeb8255cef7a0d8244296e16c8');
	assertEquals(file.prizes[key].map((p) => [p.board, p.period]), [['shots_week', '2026-12-01'], ['shots_day', '2026-12-07'], ['shots_day', '2026-12-08']]);
	assertEquals(file.prizes[await prizeKey('xyz')], [{ board: 'shots_day', period: '2026-12-08', rank: 2, score: 100, coins: 300 }]);
	assertEquals(Object.keys(file.prizes).length, 2);
});

Deno.test('a period with no prize gives a valid, empty file the game reads as « nothing to pay »', async () => {
	const file = await prizesFile([], Date.parse('2026-12-08T23:59:30Z'));
	assertEquals(file.v, 1);
	assertEquals(file.prizes, {});
	assertEquals(JSON.parse(JSON.stringify(file)).prizes, {});
});

Deno.test('extra columns never reach the file, and rows stay flat for the game\'s reader', async () => {
	const rows = [
		{ player_id: 'p"]}{[1', board: 'shots_day', period: '2026-12-08', rank: 1, score: 120, coins: 500, name: 'Alice', created_at: 'x' },
	] as unknown as Parameters<typeof prizesFile>[0];
	const file = await prizesFile(rows, Date.parse('2026-12-08T23:59:30Z'));
	const text = JSON.stringify(file);
	for (const bad of ['Alice', 'created_at', 'name', 'p\\"]}{[1', 'player_id']) assertEquals(text.includes(bad), false, bad);
	const [key] = Object.keys(file.prizes);
	assertEquals(/^[0-9a-f]{64}$/.test(key), true);
	// The game takes the first [ … ] after the key: no bracket may sit inside a row.
	const after = text.slice(text.indexOf(`"${key}":`) + key.length + 3);
	assertEquals(after.slice(1, after.indexOf(']')).includes('['), false);
	assertEquals(file.prizes[key], [{ board: 'shots_day', period: '2026-12-08', rank: 1, score: 120, coins: 500 }]);
});

Deno.test('two publishes that overlap: the one read later stands, whatever order they upload in', async () => {
	const t1 = Date.parse('2026-12-08T23:59:01Z');
	const t2 = t1 + 400;
	const later = JSON.stringify(await prizesFile([], t2));
	assertEquals(newerThan(later, t1), true); // the slower, older read must not overwrite
	assertEquals(newerThan(JSON.stringify(await prizesFile([], t1)), t2), false);
	assertEquals(newerThan(later, t2), false); // the same read may write again
	for (const odd of [null, '', '{', 'null', '{"v":1}', '{"generatedAt":"never"}']) assertEquals(newerThan(odd, t1), false, String(odd));
});

/** A value as Pétanque Game 1.0.26 sends it: the score, the fives, the threes, then 99 999 − the series' tenths. */
const timed = (score: number, fives: number, threes: number, tenths: number): number =>
	score + fives / 100 + threes / 10_000 + (99_999 - tenths) / 1e9;

Deno.test('the series time is read under the fives and the threes, none on an older value', () => {
	assertEquals(seriesTenths(timed(46, 3, 2, 412)), 412);
	assertEquals(seriesTenths(timed(100, 20, 0, 60)), 60, 'a perfect classic series');
	assertEquals(seriesTenths(timed(0, 0, 0, 0)), 0);
	assertEquals(seriesTenths(timed(46, 3, 2, 99_998)), 99_998);
	assertEquals(seriesTenths(46.0302), null, '1.0.24 and the first 1.0.26 send no time');
	assertEquals(seriesTenths(46), null);
	assertEquals(seriesTenths(48.090100000000007), null, 'a live value, read back as Unity stores it');
	assertEquals(seriesTenths(Number.NaN), null);
});

Deno.test('a series under 0.3 s a boule wins nothing: 3 s quick, 6 s classic, edges included', () => {
	assertEquals([tooFast('shots_day', timed(30, 2, 1, 29)), tooFast('shots_day', timed(30, 2, 1, 30))], [true, false]);
	assertEquals([tooFast('shots_week', timed(30, 2, 1, 29)), tooFast('shots_week', timed(30, 2, 1, 30))], [true, false]);
	assertEquals([tooFast('shots20_day', timed(60, 4, 1, 59)), tooFast('shots20_day', timed(60, 4, 1, 60))], [true, false]);
	assertEquals([tooFast('shots20_week', timed(60, 4, 1, 59)), tooFast('shots20_week', timed(60, 4, 1, 60))], [true, false]);
	assertEquals(tooFast('shots_day', timed(30, 0, 0, 0)), true, 'no time at all');
	assertEquals(tooFast('shots_day', 46.0302), false, 'an older value is never refused');
	assertEquals(tooFast('other', timed(30, 0, 0, 0)), false, 'a board with no rule');
});

Deno.test('a too fast line is skipped and the places below move up', () => {
	const rows = rowsFrom([
		{ playerId: 'cheat', rank: 0, score: timed(50, 10, 0, 12) },
		{ playerId: 'old', rank: 1, score: 48.0201 },
		{ playerId: 'fast', rank: 2, score: timed(47, 9, 0, 30) },
	], 'shots_day', false, '2026-12-20');
	assertEquals(rows.map((r) => [r.player_id, r.rank, r.score, r.coins]), [['old', 1, 48, 500], ['fast', 2, 47, 300]]);
});

Deno.test('the classic rankings (20 shots) are closed, drafted and caught up as the quick ones, from their first reset', () => {
	const names = (ps: { board: string; period: string }[] | null) => (ps ?? []).map((p) => `${p.board}:${p.period}`);
	assertEquals(names(closing('2026-12-09', new Date('2026-12-09T23:59:10Z'))), ['shots_day:2026-12-09', 'shots20_day:2026-12-09']);
	assertEquals(names(closing('2026-12-08', new Date('2026-12-08T23:59:10Z'))), ['shots_day:2026-12-08'], 'nothing before its first reset');
	assertEquals(names(closing('2026-12-13', new Date('2026-12-13T23:59:40Z'))), [
		'shots_day:2026-12-13', 'shots_week:2026-12-07', 'shots20_day:2026-12-13', 'shots20_week:2026-12-07']);
	assertEquals(names(openPeriods(new Date('2026-12-09T10:00:00Z'))), [
		'shots_day:2026-12-09', 'shots_week:2026-12-07', 'shots20_day:2026-12-09', 'shots20_week:2026-12-07']);
	const ended = names(endedPeriods(new Date('2026-12-11T00:07:00Z')));
	assertEquals(ended.filter((p) => p.startsWith('shots20')), ['shots20_day:2026-12-09', 'shots20_day:2026-12-10'], 'none missed before its first reset');
	assertEquals(prize(false, 1), 500, 'the same prizes');
});

Deno.test('Pétanque Game\'s own values (ShotChallenge.Ranked, bd289d7a) read back to its series times', () => {
	const cases: [number, string, number | null, boolean][] = [
		[46.080299274999994, 'shots_day', 724, false],
		[46.080299419, 'shots_day', 580, false],
		[46.0802, 'shots_day', null, false],
		[5.01009997, 'shots_day', 29, true],
		[5.010099969, 'shots_day', 30, false],
		[100.200099939, 'shots20_day', 60, false],
		[100.20009994, 'shots20_day', 59, true],
		[9.9586e-05, 'shots_day', 413, false],
		[30.040300001, 'shots_day', 99_998, false],
	];
	for (const [value, board, tenths, fast] of cases) {
		assertEquals(seriesTenths(value), tenths, String(value));
		assertEquals(tooFast(board, value), fast, String(value));
	}
	const day = rowsFrom([
		{ playerId: 'slow', rank: 0, score: 46.080299274999994 },
		{ playerId: 'fast', rank: 1, score: 46.080299419 },
		{ playerId: 'old', rank: 2, score: 46.0802 },
		{ playerId: 'zero', rank: 3, score: 9.9586e-05 },
	], 'shots_day', false, '2026-12-20');
	assertEquals(day.map((r) => [r.player_id, r.rank, r.score]), [['slow', 1, 46], ['fast', 2, 46], ['old', 3, 46]], 'Unity\'s order kept, a score of 0 never paid');
});
