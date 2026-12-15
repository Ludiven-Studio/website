import { describe, expect, it } from 'vitest';
import type { ChainLine } from '../../lib/inAppChain';
import { netByDay } from './AdminRecentBuys';

const line = (date: string, key: string, net: number) => ({ date, net, app: { key, name: key } }) as unknown as ChainLine;

describe('netByDay', () => {
	it('sums the net per day and game over 30 days, older lines left out', () => {
		const now = Date.parse('2026-12-15T22:00:00Z');
		const { days, series } = netByDay([
			line('2026-12-15', 'pg', 3.5), line('2026-12-15', 'pg', 2), line('2026-12-14', 'scan', 7),
			line('2026-11-16', 'pg', 1), line('2026-11-15', 'pg', 99),
		], now);
		expect(days).toHaveLength(30);
		expect([days[0], days[29]]).toEqual(['2026-11-16', '2026-12-15']);
		const pg = series.find((s) => s.key === 'pg')!;
		expect(pg.byDay.get('2026-12-15')).toBe(5.5);
		expect(pg.byDay.get('2026-11-16')).toBe(1);
		expect(pg.byDay.has('2026-11-15')).toBe(false);
		expect(series.find((s) => s.key === 'scan')!.byDay.get('2026-12-14')).toBe(7);
	});
});
