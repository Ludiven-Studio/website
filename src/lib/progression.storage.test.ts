import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getProgression, starsGained, submitLevel, unlockedUpTo } from './progression';

class MemStorage {
	private m = new Map<string, string>();
	getItem(k: string): string | null { return this.m.has(k) ? this.m.get(k)! : null; }
	setItem(k: string, v: string): void { this.m.set(k, v); }
	removeItem(k: string): void { this.m.delete(k); }
	clear(): void { this.m.clear(); }
	get length(): number { return this.m.size; }
	key(i: number): string | null { return [...this.m.keys()][i] ?? null; }
}

// What an old version, a full disk or a hand edit can leave in storage. The network is stubbed to fail,
// so only the local copy is read and written.
const KEY = 'ludiven-progress-sudoku';
const stored = () => JSON.parse(localStorage.getItem(KEY)!);

beforeEach(() => {
	vi.stubGlobal('localStorage', new MemStorage());
	vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false }) as Response));
});
afterEach(() => vi.unstubAllGlobals());

describe('a broken progression in storage', () => {
	it.each(['{', 'null', '[]', '"x"', '{"stars":"1","best":{}}', '{"stars":[3,3,3],"best":[1,2,3]}'])(
		'%j still records the next win',
		async (raw) => {
			localStorage.setItem(KEY, raw);
			await submitLevel({ gameId: 'sudoku', level: 1, stars: 3, score: 100, metricIsTime: true });
			expect(stored()).toEqual({ stars: { 1: 3 }, best: { 1: 100 } });
		},
	);

	it('keeps the valid levels and drops the rest', async () => {
		localStorage.setItem(KEY, JSON.stringify({
			stars: { 1: 3, 2: 9, 3: '2', 4: 0, '-1': 3, '1.5': 2, abc: 1, 5: 2 },
			best: { 1: 40, 2: null, 5: 'fast', 6: 12 },
		}));
		const p = await getProgression('sudoku', true);
		expect(p.stars).toEqual({ 1: 3, 5: 2 });
		expect(p.best).toEqual({ 1: 40, 6: 12 });
	});

	it('a forged star count cannot unlock the whole ladder', async () => {
		localStorage.setItem(KEY, JSON.stringify({ stars: { 99: 999 }, best: {} }));
		const p = await getProgression('sudoku', true);
		expect(unlockedUpTo({ ...p, count: 100 })).toBe(1);
	});
});

describe('hostile results', () => {
	it.each([NaN, Infinity])('a score of %s keeps the level cleared and the stored file readable', async (score) => {
		await submitLevel({ gameId: 'sudoku', level: 2, stars: 2, score, metricIsTime: true });
		const p = await getProgression('sudoku', true);
		expect(p.stars[2]).toBe(2);
		expect(() => stored()).not.toThrow();
	});
});

describe('a win and the network', () => {
	const win = (level: number, stars: 1 | 2 | 3 = 3, score = 100) => submitLevel({ gameId: 'sudoku', level, stars, score, metricIsTime: true });
	const wire = (answer: (body: { level: number; stars: number; player_id: string }) => Response | Promise<Response>) => {
		const sent: { level: number; stars: number; player_id: string }[] = [], ids: string[] = [];
		vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
			const body = JSON.parse(String(init.body));
			if (String(url).includes('get_progress')) { ids.push(body.p_player); return new Response('[]'); }
			sent.push(body);
			return answer(body);
		}));
		return { sent, ids };
	};
	const open = async () => { await getProgression('sudoku', true); await new Promise((r) => setTimeout(r, 5)); };

	it('won without a network, it is sent at the next visit, once', async () => {
		wire(() => { throw new TypeError('offline'); });
		await win(4);
		await win(5);
		const { sent } = wire(() => new Response('{}'));
		await open();
		expect(sent.map((s) => [s.level, s.stars])).toEqual([[4, 3], [5, 3]]);
		await open();
		expect(sent).toHaveLength(2);
	});
	it('keeps the best of two runs while it waits, and what a server down could not take', async () => {
		wire(() => new Response('', { status: 503 }));
		await win(4, 3);
		await win(4, 1);
		const { sent } = wire(() => new Response('{}'));
		await open();
		expect(sent.map((s) => [s.level, s.stars])).toEqual([[4, 3]]);
	});
	it('a run refused for good is not sent again', async () => {
		const { sent } = wire(() => new Response('{}', { status: 400 }));
		await win(4);
		await open();
		expect(sent).toHaveLength(1);
	});
	it.each(['{', '[]', 'null', '{"game_id":"z","level":4}', '{"game_id":"sudoku","level":4,"stars":99,"score":1}'])(
		'a broken waiting win %j is never sent and hides no real one',
		async (raw) => {
			localStorage.setItem('ludiven-level-waiting:sudoku:4', raw);
			const { sent } = wire(() => new Response('{}'));
			await open();
			expect(sent).toEqual([]);
			localStorage.setItem('ludiven-level-waiting:sudoku:4', raw);
			await win(4);
			expect(sent.map((s) => s.stars)).toEqual([3]);
		},
	);
	it('a win refused for now does not hold back the others', async () => {
		wire(() => { throw new TypeError('offline'); });
		await win(4);
		await win(5);
		const { sent } = wire((b) => new Response('{}', { status: b.level === 4 ? 403 : 200 }));
		await open();
		await open();
		expect(sent.map((s) => s.level)).toEqual([4, 5, 4]);
	});
	it('a win another tab adds while one is sent stays', async () => {
		const other = JSON.stringify({ game_id: 'sudoku', level: 9, stars: 2, score: 5, raw_data: null });
		wire(() => { localStorage.setItem('ludiven-level-waiting:sudoku:9', other); return new Response('{}'); });
		await win(4);
		expect(localStorage.getItem('ludiven-level-waiting:sudoku:9')).toBe(other);
		expect(localStorage.getItem('ludiven-level-waiting:sudoku:4')).toBeNull();
	});
	it('sixty wins without a network all arrive, ten a visit', async () => {
		wire(() => { throw new TypeError('offline'); });
		for (let l = 1; l <= 60; l++) await win(l);
		const { sent } = wire(() => new Response('{}'));
		await open();
		expect(sent).toHaveLength(10);
		for (let v = 0; v < 6; v++) await open();
		expect(new Set(sent.map((s) => s.level)).size).toBe(60);
	});
	it('stars another tab has just won are not new', async () => {
		wire(() => new Response('{}'));
		expect(starsGained('sudoku', 7, 3, 0)).toBe(3);
		await win(7, 2);
		expect(starsGained('sudoku', 7, 3, 0)).toBe(1);
		expect(starsGained('sudoku', 7, 1, 0)).toBe(0);
	});
	it('a browser that refuses to keep anything still plays as one player', async () => {
		vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} });
		const { sent, ids } = wire(() => new Response('{}'));
		await win(4);
		await open();
		expect(sent).toHaveLength(1);
		expect(ids).toEqual([sent[0].player_id]);
	});
});
