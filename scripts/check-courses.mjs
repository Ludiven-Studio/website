// The shared grocery list against a fake server: what is typed survives a lost network, a phone that wakes up or finds the
// network again reads the list again, a slow old answer never hides a newer one, a failed opening or reuse says so.
// Nothing leaves this machine.
// Usage: node scripts/check-courses.mjs   (needs `npm run build` first)
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const PORT = 4795, BASE = `http://localhost:${PORT}`;
const SPACE = '11111111-2222-4333-8444-555555555555', OLD = '99999999-2222-4333-8444-555555555555';
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const item = (label, i) => ({ id: `i-${label}`, label, qty: null, checked: false, sort: i, category_id: null, created_at: '2027-01-01T10:00:00Z' });

const server = await startServer(PORT);
const browser = await chromium.launch();
try {
	const db = { items: ['Lait'], down: false, delays: [] };
	const snapshot = () => ({
		spaceId: SPACE, categories: [{ id: 'c1', name: 'Frais', sort: 1 }],
		active: { id: 'l1', title: 'Courses', items: db.items.map(item) },
		history: [{ id: OLD, title: 'Ancienne', created_at: '2026-12-01T10:00:00Z', archived_at: '2026-12-02T10:00:00Z', count: 1 }],
	});
	const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 800 } });
	await ctx.route((url) => url.hostname !== 'localhost', (r) => r.abort());
	await ctx.route('**/functions/v1/courses', async (route) => {
		if (db.down) return route.abort();
		const b = route.request().postDataJSON();
		let answer = { ok: true };
		if (b.action === 'get_space') {
			answer = snapshot(); // as the list is when the question arrives
			const wait = db.delays.shift() ?? 0;
			if (wait) await new Promise((r) => setTimeout(r, wait));
		} else if (b.action === 'add_item') { db.items.push(b.label); answer = { item: item(b.label, 9) }; }
		else if (b.action === 'get_list') answer = { id: OLD, title: 'Ancienne', created_at: '', items: [item('Pain', 1)] };
		return route.fulfill({ json: answer, headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
	});
	const page = await ctx.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	const labels = () => page.locator('.co-row .co-label').allInnerTexts();
	const shows = (text) => page.locator('.co-row .co-label', { hasText: text }).first().waitFor({ timeout: 2500 }).then(() => true, () => false);
	const field = page.locator('.co-in-label');

	await page.goto(`${BASE}/courses/?l=${SPACE}`);
	check('the list opens', await shows('Lait'));

	await field.fill('Farine');
	await page.locator('.co-in-qty').fill('2 kg');
	db.down = true;
	await field.press('Enter');
	await page.locator('.co-error').waitFor({ timeout: 3000 });
	check('an item that could not be sent stays in its field', await field.inputValue() === 'Farine' && await page.locator('.co-in-qty').inputValue() === '2 kg', await field.inputValue());
	db.down = false;
	await field.fill('Farine');
	await field.press('Enter');
	check('and goes at the next try, once', await shows('Farine') && db.items.filter((l) => l === 'Farine').length === 1);

	db.items.push('Beurre');
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	check('a phone that wakes up reads the list again', await shows('Beurre'));
	db.items.push('Sucre');
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	check('so does one that finds the network again', await shows('Sucre'));

	db.delays = [900, 0];
	await page.locator('button[aria-label="Rafraîchir"]').click();
	await page.waitForTimeout(150);
	db.items.push('Miel');
	await page.locator('button[aria-label="Rafraîchir"]').click();
	await shows('Miel');
	await page.waitForTimeout(1100);
	check('a slow old answer does not hide a newer one', (await labels()).includes('Miel'), (await labels()).join(', '));

	await page.getByRole('button', { name: 'Historique' }).click();
	db.down = true;
	await page.locator('.co-hrow').click();
	check('an old list that cannot open says so', await page.locator('.co-error').waitFor({ timeout: 2500 }).then(() => true, () => false));
	db.down = false;
	await page.locator('.co-hrow').click();
	await page.getByRole('button', { name: 'Réutiliser cette liste' }).waitFor();
	db.down = true;
	await page.getByRole('button', { name: 'Réutiliser cette liste' }).click();
	await page.waitForTimeout(600);
	check('a reuse that failed stays on that list', await page.getByRole('button', { name: 'Réutiliser cette liste' }).isVisible());
	check('no page error', !errors.length, errors.join(' | '));
} finally {
	await browser.close();
	server.stop();
}
console.log(failed ? `${failed} failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
