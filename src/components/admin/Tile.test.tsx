import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Tile, breakableUnit } from './AdminParts';

const usd = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'USD' });
const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

describe('tile figures on a narrow phone (17-12-2026)', () => {
	it('lets the unit go under the figure, never splits the number', () => {
		// fr-FR joins « 186,50 » and « $US » with a no-break space: the figure ran out of its phone tile.
		expect(/\s\$US$/.test(usd(186.5)) && !usd(186.5).endsWith(' $US')).toBe(true);
		expect(breakableUnit(usd(186.5))).toBe('186,50 $US');
		expect(breakableUnit(usd(1234.56))).toBe(`1${String.fromCharCode(0x202f)}234,56 $US`);
		expect(breakableUnit(eur(246.06))).toBe('246,06 €');
		expect(breakableUnit(`≈${String.fromCharCode(0xa0)}189 $US`.replace(' ', String.fromCharCode(0x202f)))).toBe(`≈${String.fromCharCode(0xa0)}189 $US`);
		// No unit: a count keeps its no-break thousands space.
		expect(breakableUnit((264598).toLocaleString('fr-FR'))).toBe((264598).toLocaleString('fr-FR'));
	});

	it('applies it to a string figure only', () => {
		expect(renderToStaticMarkup(<Tile label="30 derniers jours" value={usd(186.5)} />)).toContain('<strong>186,50 $US</strong>');
		expect(renderToStaticMarkup(<Tile label="Versions" value={<span>3</span>} />)).toContain('<strong><span>3</span></strong>');
	});
});
