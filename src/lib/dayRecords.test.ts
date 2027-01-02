import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchDailyTops } from './leaderboard';
import { fetchDailyTopsSecure } from './scores';

afterEach(() => vi.unstubAllGlobals());

/** The API as it is: 1000 rows at most, whatever the limit asks. */
const api = (rows: unknown[]) => vi.fn(async (url: string) => {
	const q = new URL(url).searchParams, from = Number(q.get('offset') ?? 0);
	return new Response(JSON.stringify(rows.slice(from, from + Math.min(1000, Number(q.get('limit'))))));
});

describe('the records of a day with more than 1000 rows', () => {
	it('count every player and find the best, old table and new', async () => {
		const n = 1500;
		vi.stubGlobal('fetch', api(Array.from({ length: n }, (_, i) => ({ game: 'x', name: `p${i}`, value: i, metric: 'score' }))));
		expect(await fetchDailyTops('2027-01-01')).toEqual({ x: { name: 'p1499', value: 1499, players: n } });
		const secure = api(Array.from({ length: n }, (_, i) => ({ game_id: 'x', player_name: `p${i}`, score: i })));
		vi.stubGlobal('fetch', secure);
		expect(await fetchDailyTopsSecure('2027-01-01')).toEqual({ x: { name: 'p1499', value: 1499, players: n } });
		expect(secure).toHaveBeenCalledTimes(2);
	});
	it('a usual day takes one request', async () => {
		const few = api([{ game_id: 'x', player_name: 'a', score: 3 }]);
		vi.stubGlobal('fetch', few);
		await fetchDailyTopsSecure('2027-01-01');
		expect(few).toHaveBeenCalledTimes(1);
	});
});
