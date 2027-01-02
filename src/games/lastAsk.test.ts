import { describe, expect, it } from 'vitest';
import { LastAsk } from './lastAsk';

const room = () => {
	const r = { left: 0, leave: () => void r.left++ };
	return r;
};

describe('the last thing asked wins', () => {
	it('gives the answer when nothing else was asked, a refusal included', async () => {
		const a = new LastAsk(), r = room();
		expect(await a.wait(Promise.resolve(r))).toBe(r);
		expect(r.left).toBe(0);
		expect(await a.wait(Promise.resolve(null))).toBeNull();
	});
	it('drops a room that comes once the player moved on, and leaves it', async () => {
		const a = new LastAsk(), r = room();
		const late = a.wait(Promise.resolve(r));
		a.drop();
		expect(await late).toBeUndefined();
		expect(r.left).toBe(1);
	});
	it('a second ask drops the first only', async () => {
		const a = new LastAsk(), first = room(), second = room();
		const got = await Promise.all([a.wait(Promise.resolve(first)), a.wait(Promise.resolve(second))]);
		expect(got).toEqual([undefined, second]);
		expect([first.left, second.left]).toEqual([1, 0]);
	});
});
