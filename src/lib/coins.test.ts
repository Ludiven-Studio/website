import { describe, expect, it } from 'vitest';
import { bandRows, offered } from './coins';

describe('coins', () => {
	it('orders the bands by their first number and gives their share', () => {
		const rows = bandRows([{ key: '5000+', count: 1 }, { key: '0-99', count: 2 }, { key: '500-1999', count: 1 }, { key: '100-499', count: 0 }]);
		expect(rows.map((r) => r.band)).toEqual(['0-99', '500-1999', '5000+']);
		expect(rows[0].share).toBe(0.5);
		expect(bandRows(null)).toEqual([]);
	});
	it('counts the moments an ad offered the missing coins', () => {
		expect(offered([{ key: 'yes', count: 3 }, { key: 'no', count: 5 }])).toEqual({ yes: 3, all: 8 });
		expect(offered(undefined)).toEqual({ yes: 0, all: 0 });
	});
});
