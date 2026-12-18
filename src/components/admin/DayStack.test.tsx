import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DayStack } from './AdminParts';

const heights = (html: string) => [...html.matchAll(/<rect [^>]*?y="([-\d.e]+)"[^>]*?height="([-\d.e]+)"[^>]*?fill="(#[0-9a-f]+)"/g)].map((m) => ({ y: Number(m[1]), h: Number(m[2]), fill: m[3] }));

describe('DayStack bars (17-12-2026)', () => {
	it('keeps a small part visible, and a part below zero never pushes a bar past the top', () => {
		const html = renderToStaticMarkup(
			<DayStack days={['2026-12-15', '2026-12-16']} unit={(n) => `${n}`} series={[
				{ key: 'a', label: 'AdMob', color: '#3f7fd0', byDay: new Map([['2026-12-15', 10], ['2026-12-16', 8]]) },
				{ key: 'u', label: 'Unity Ads', color: '#8a8f99', byDay: new Map([['2026-12-15', 0.2], ['2026-12-16', -2]]) },
			]} />,
		);
		const bars = heights(html);
		// 10.2 is the tallest stack: the 0.2 part on top of it keeps some height.
		const small = bars.find((b) => b.fill === '#8a8f99');
		expect(small && small.h).toBeGreaterThan(0);
		expect(bars.filter((b) => b.fill === '#8a8f99')).toHaveLength(1);
		expect(bars.every((b) => b.y >= 0 && b.h >= 0)).toBe(true);
	});
});
