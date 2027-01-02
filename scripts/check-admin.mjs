/* The admin site's tests: every page under /admin/ on the real built bundle, its two functions called straight.
   Nothing leaves this computer: stats-admin and promo-admin are played from scripts/admin-mock.mjs (made-up figures),
   Supabase, GitHub and the stores too, the session is a fake one, every other address is cut.

     node scripts/check-admin.mjs                 all of it
     node scripts/check-admin.mjs --long          for a night: ten times more random clicks
     node scripts/check-admin.mjs --no-build      the dist already there
     node scripts/check-admin.mjs --only robot --seed 7 --path /admin/pubs/

   About 10 minutes with the build, which writes dist/: one run at a time in a folder.
   Needs: npm ci, Playwright's Chromium, Deno (the functions). A part that cannot run fails: it is never a pass.
   Parts (--only a,b):
     functions  supabase/tests/admin_functions.ts: who gets in on each action, what promo-admin may write
     access     nobody signed in, another account, a session past its time, a server that fails or is out of reach
     states     answers that come late or empty, the last copy being read again, then its new figures
     pubs       a double tap, an answer lost, two tabs, a confirmation before what cannot be undone, odd values
     screens    phone and computer, light and dark: no error, no sideways scroll, the keyboard, long names
     secrets    no key nor address in the built files, nothing personal kept in the browser or logged
     robot      random clicks and typing, from a seed: no error, no ring left turning, no write without a yes */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { EMPTY, FAKE_SESSION, NOW, answerOf, answersOf, nowOf } from './admin-mock.mjs';
import { startServer } from './preview-server.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const PARTS = ['functions', 'access', 'states', 'pubs', 'screens', 'secrets', 'robot'];
const only = opt('only', '') ? opt('only', '').split(',') : PARTS;
const LONG = args.includes('--long');
const SEED = Number(opt('seed', 1227));
const PORT = Number(opt('port', 4744));
const PAGES = ['/admin/', '/admin/stats/', '/admin/revenus/', '/admin/projet/', '/admin/projet/?app=petanque-game', '/admin/projet/?app=site', '/admin/versions/', '/admin/avis/', '/admin/classements/', '/admin/campagnes/', '/admin/quotas/', '/admin/mois/', '/admin/pubs/'];
// Git Bash turns /admin/x/ into C:/Program Files/Git/admin/x/.
const paths = opt('path', '') ? [opt('path', '').replace(/^[A-Z]:.*?\/Git(?=\/)/, '')] : PAGES;
const SESSION = 'ludiven-meetup-auth';

const fails = [];
let passed = 0;
const check = (ok, what, more = '') => {
	if (ok) passed++;
	else fails.push(`${what}${more ? ` — ${more}` : ''}`);
	if (!ok || args.includes('--verbose')) console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${!ok && more ? ` — ${more}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const has = (part) => only.includes(part);
const main = (page) => page.locator('.as-root, .pa-root, .as-signin, .pa-signin').first();
const rings = (page) => page.locator('.as-spin').count();
/** The tiles whose big figure is « 0 »: a source that failed must not read as nothing. */
const zeros = (page) => page.$$eval('.ak-tile strong', (els) => els.filter((e) => /^0([\s,.\u00a0\u202f€$%]|$)/.test(e.textContent.trim())).map((e) => (e.closest('.ak-tile')?.textContent ?? '').slice(0, 40)));
const short = (path) => path.replace('/admin/', '') || 'accueil';
const flat = (text, n = 260) => text.replace(/\s+/g, ' ').slice(0, n);

if (has('functions')) {
	const r = spawnSync('deno', ['run', '-A', '--no-lock', '--node-modules-dir=none', 'supabase/tests/admin_functions.ts'], { encoding: 'utf8' });
	const lines = (r.stdout ?? '').split('\n');
	passed += lines.filter((l) => l.startsWith('ok ')).length;
	for (const l of lines.filter((x) => x.startsWith('FAIL '))) check(false, `functions: ${l.slice(5)}`);
	check(r.status === 0, 'functions: the direct tests ran to their end', r.error ? `Deno: ${r.error.message}` : (r.stderr ?? '').slice(-200));
}

if (only.some((p) => p !== 'functions')) {
	if (!args.includes('--no-build')) {
		const b = spawnSync('npm run build', { shell: true, encoding: 'utf8', maxBuffer: 1 << 26 });
		check(b.status === 0, 'the site builds', String(b.stdout ?? '').slice(-300));
	}
	check(existsSync('dist/admin/index.html'), 'dist/admin/ is there');
	const server = await startServer(PORT);
	const browser = await chromium.launch();
	try {
		const jobs = { secrets: secretsInFiles, access, states, pubs, screens, robot };
		for (const [part, job] of Object.entries(jobs)) {
			if (!has(part) && !(part === 'screens' && has('secrets'))) continue;
			// A part that breaks is a failure, and the others still run.
			await Promise.resolve().then(() => job(browser, server.base)).catch((e) => check(false, `${part}: ran to its end`, e.stack ?? e.message));
		}
	} finally {
		await browser.close();
		server.stop();
	}
}
console.log(`\n${passed} checks passed, ${fails.length} failed (seed ${SEED})`);
for (const f of fails) console.log(`- ${f}`);
process.exit(fails.length ? 1 : 0);

/** A page of the built site. `play.answer(action, question)`: { body, status }, 'never' or 'cut'; undefined: the mock's own. */
async function open(browser, base, path, { signedIn = true, view = {}, play = {}, clock = false } = {}) {
	const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', reducedMotion: 'reduce', ...view });
	const seen = { calls: [], errors: [], logs: [], dialogs: [], play };
	if (signedIn) {
		const session = JSON.stringify({ ...FAKE_SESSION, expires_at: Math.floor(Date.now() / 1000) + 90 * 86400 });
		await ctx.addInitScript(([k, s]) => {
			if (sessionStorage.getItem('played')) return;
			localStorage.setItem(k, s);
			sessionStorage.setItem('played', '1');
		}, [SESSION, session]);
	}
	await ctx.route('**/*', async (route) => {
		const req = route.request(), url = req.url();
		if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
		const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
		if (/\/functions\/v1\/(stats-admin|promo-admin)/.test(url)) {
			if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
			const q = JSON.parse(req.postData() || '{}');
			seen.calls.push(q);
			const got = (await seen.play.answer?.(q.action, q)) ?? { body: answersOf(path)(q.action, q.site, q.days) };
			if (got === 'never') return undefined;
			if (got === 'cut') return route.abort().catch(() => undefined);
			const status = got.status ?? (got.body ? 200 : 400);
			return route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(got.body ?? { error: 'unknown action' }) }).catch(() => undefined);
		}
		if (/\/auth\/v1\/logout/.test(url)) return route.fulfill({ status: 204, headers });
		return route.abort();
	});
	const page = await ctx.newPage();
	page.on('pageerror', (e) => seen.errors.push(e.message));
	page.on('console', (m) => {
		seen.logs.push(m.text());
		if (m.type() === 'error' && !/ERR_FAILED|status of [45]\d\d|fetching the script/.test(m.text())) seen.errors.push(m.text());
	});
	page.on('dialog', (d) => {
		seen.dialogs.push(d.message());
		return ((seen.play.dialog?.(d) ?? true) ? d.accept() : d.dismiss()).catch(() => undefined);
	});
	// The recap is of the last month over: its figures go with their own day.
	if (clock || path === '/admin/mois/') await page.clock.install({ time: new Date(nowOf(path) + 4 * 60_000) });
	await page.goto(base + path, { waitUntil: 'load' });
	await page.waitForFunction(() => document.querySelector('.as-root, .pa-root, .as-signin, .pa-signin'), null, { timeout: 15000 });
	return { page, ctx, seen };
}
/** Until the answers are in: no new question for a moment. */
async function settled(page, seen, ms = 700) {
	for (let last = -1, i = 0; i < 40 && last !== seen.calls.length; i++) {
		last = seen.calls.length;
		await sleep(ms);
	}
}

async function access(browser, base) {
	const refused = (status, error) => ({ answer: () => ({ status, body: { error } }) });
	const cases = [
		['another account', refused(403, 'not allowed'), /n'a pas accès/],
		['a session past its time', refused(401, 'session expired'), /session a expiré/],
		['the sign-in service down', refused(502, 'auth not reachable'), /connexion n'a pas pu être vérifiée/],
		['a server out of reach', { answer: () => 'cut' }, /serveur ne répond pas/],
	];
	for (const path of paths) {
		{
			const { page, ctx, seen } = await open(browser, base, path, { signedIn: false });
			await sleep(800);
			const text = await main(page).innerText();
			check(/réservé|Connecte-toi/.test(text), `access ${short(path)}: nobody signed in is asked to`, flat(text));
			check(seen.calls.length === 0, `access ${short(path)}: and nothing is asked for them`, JSON.stringify(seen.calls.slice(0, 2)));
			check(!/\d[\d\s\u202f]*(€|%|visiteurs)/.test(text), `access ${short(path)}: nor any figure shown`, flat(text));
			await ctx.close();
		}
		for (const [who, play, says] of cases) {
			const { page, ctx, seen } = await open(browser, base, path, { play });
			// A cut call is asked again 1.5 s later.
			await settled(page, seen, 1900);
			const text = await main(page).innerText();
			check(says.test(text), `access ${short(path)}, ${who}: said plainly`, flat(text));
			check(await rings(page) === 0, `access ${short(path)}, ${who}: no ring left turning`, `${await rings(page)}`);
			const tight = await page.$$eval('.as-error', (els) => els.filter((e) => parseFloat(getComputedStyle(e).paddingLeft) < 8).length);
			check(tight === 0, `access ${short(path)}, ${who}: the message is clear of its red bar`, `${tight}`);
			const z = await zeros(page);
			const none = text.match(/.{0,30}(?<![\d,.])(?<!\d\s)0([,.]0+)?[\s\u00a0\u202f](€|\$US|visiteurs|parties).{0,10}/)?.[0];
			check(z.length === 0 && !none, `access ${short(path)}, ${who}: no « 0 » for what was not read`, [...z, none].filter(Boolean).join(' | '));
			check(seen.errors.length === 0, `access ${short(path)}, ${who}: no script error`, seen.errors[0]);
			await ctx.close();
		}
	}
}

async function states(browser, base) {
	for (const path of paths) {
		{
			// Late: every answer takes two seconds.
			const late = async () => { await sleep(2000); return undefined; };
			const { page, ctx, seen } = await open(browser, base, path, { play: { answer: late } });
			await sleep(600);
			check(await rings(page) > 0, `states ${short(path)}: a ring turns while the answers are late`);
			const text = await main(page).innerText();
			check(!/n'a pas de table|pas de site Umami|Pas encore sur|Aucune? |rien ne t'attend/.test(text), `states ${short(path)}: nothing is said missing before it is read`, flat(text));
			await sleep(2200);
			await settled(page, seen, 2300);
			check(await rings(page) === 0, `states ${short(path)}: and none once they are in`, await page.$$eval('.as-spin', (e) => e.map((x) => x.parentElement.textContent).join(' | ')));
			check(seen.errors.length === 0, `states ${short(path)}: no script error`, seen.errors[0]);
			await ctx.close();
		}
		{
			const { page, ctx, seen } = await open(browser, base, path, { play: { answer: (a) => (Object.hasOwn(EMPTY, a) ? { body: EMPTY[a] } : undefined) } });
			await settled(page, seen);
			const text = await main(page).innerText();
			const odd = text.match(/.{0,30}(NaN|undefined|Infinity|\[object).{0,20}/)?.[0];
			check(seen.errors.length === 0 && !odd, `states ${short(path)}: opens on empty answers`, seen.errors[0] ?? odd);
			await ctx.close();
		}
	}
	// The platform cuts the calls: asked once more, then the last copy, with the same figures as without a cut.
	const NO_COPY = ['live', 'board', 'quotas', 'installs-probe'];
	const numbers = (text) => new Set(text.match(/\d[\d\s\u00a0\u202f,.]*/g)?.map((x) => x.trim()) ?? []);
	for (const path of paths.filter((p) => p !== '/admin/pubs/')) {
		const whole = await open(browser, base, path);
		await settled(whole.page, whole.seen, 1900);
		const wanted = numbers(await main(whole.page).innerText());
		await whole.ctx.close();
		for (const [how, answers] of [['once', (n) => n > 1], ['each time', (n, q, a) => q.last || (NO_COPY.includes(a) && n > 1)]]) {
			const count = {}, cutOnes = [];
			const { page, ctx, seen } = await open(browser, base, path, { play: { answer: (a, q) => {
				const key = JSON.stringify([a, q.site, q.days]), n = count[key] = (count[key] ?? 0) + 1;
				// A question the made-up figures do not know has no copy either.
				if (answers(n, q, a) || !answersOf(path)(a, q.site, q.days)) return undefined;
				cutOnes.push(a);
				return { status: 546, body: { code: 'WORKER_LIMIT', message: 'cut' } };
			} } });
			await settled(page, seen, 1900);
			// A busy computer answers later than that: a ring still there after 20 s is one left turning.
			for (let i = 0; i < 40 && await rings(page) > 0; i++) await sleep(500);
			const text = await main(page).innerText();
			check(cutOnes.length > 0 && !/coupée|Refusé|HTTP|ne répond/.test(text) && await rings(page) === 0, `states ${short(path)}: calls cut ${how} still end with their figures`, flat(text));
			const shown = numbers(text), lost = [...wanted].filter((x) => !shown.has(x));
			check(wanted.size > 3 && lost.length <= wanted.size * 0.1, `states ${short(path)}: calls cut ${how}, the figures are all there`, `${lost.length} of ${wanted.size} missing: ${lost.slice(0, 6).join(' ; ')}`);
			check(seen.errors.length === 0, `states ${short(path)}: calls cut ${how}, no script error`, seen.errors[0]);
			await ctx.close();
		}
	}
	if (paths.includes('/admin/mois/')) {
		// A month being read: a part at each call, stopped and gone on with from the page.
		const whole = answersOf('/admin/mois/')('month'), part = { ...whole, complete: false, pending: true, apps: whole.apps.slice(0, 1) };
		let how = 'part';
		const say = { part, stopped: { ...part, stopped: true }, whole, failed: { ...part, error: "Dragon's Gems, visits: no answer in 60 s" } };
		const { page, ctx, seen } = await open(browser, base, '/admin/mois/', { play: { answer: (a, q) => {
			if (a !== 'month') return undefined;
			if (how === 'refused') return { status: 403, body: { error: 'not allowed' } };
			if (q.stop) how = 'stopped';
			if (q.go) how = 'whole';
			return { body: say[how] };
		} } });
		const text = () => main(page).innerText();
		const button = (name) => page.getByRole('button', { name, exact: true });
		const months = () => seen.calls.filter((q) => q.action === 'month').length;
		await button('Arrêter la lecture').waitFor({ timeout: 15000 });
		const seers = await main(page).locator('dt', { hasText: 'Visiteurs (Umami)' }).first().locator('xpath=following-sibling::dd').innerText();
		check(/Sous-compté/.test(seers) && !/%/.test(seers), 'states mois: visitors are said undercounted, without a growth', flat(seers));
		check((await text()).includes('pas encore complet'), 'states mois: a sum still being read says so', flat(await text()));
		await button('Arrêter la lecture').click();
		await button('Reprendre la lecture').waitFor({ timeout: 15000 }).catch(() => undefined);
		const asked = months();
		await sleep(5500);
		check(/Lecture arrêtée/.test(await text()) && months() === asked && await rings(page) === 0, 'states mois: stopped, it asks nothing more', `${asked} then ${months()}`);
		await button('Reprendre la lecture').click();
		await settled(page, seen);
		check(!/Lecture arrêtée|pas encore complet|Reprendre/.test(await text()) && seen.calls.some((q) => q.go), 'states mois: gone on with, it ends whole', flat(await text()));
		how = 'failed';
		await page.reload();
		await button('Reprendre la lecture').waitFor({ timeout: 30000 }).catch(() => undefined);
		check(/n'est pas finie/.test(await text()) && /no answer in 60 s/.test(await text()), 'states mois: two refusals in a row are said, with a way to go on', flat(await text()));
		how = 'refused';
		await page.reload();
		await settled(page, seen, 1900);
		check(/n'a pas accès/.test(await text()) && !/€/.test(await text()), 'states mois: refused on the way, no figure stays', flat(await text()));
		check(seen.errors.length === 0, 'states mois: no script error', seen.errors[0]);
		await ctx.close();
	}
	if (paths.includes('/admin/mois/')) {
		// A source that fails is named, asked again by itself, then by its button; another page's reading is waited for.
		const down = new Set(['revenue', 'appstore']), whole = answersOf('/admin/mois/')('month');
		let other = true;
		const { page, ctx, seen } = await open(browser, base, '/admin/mois/', { play: { answer: (a) => {
			if (a === 'month') return { body: other ? { ...whole, complete: false, pending: true, reading: true } : whole };
			return down.has(a) ? { status: 502, body: { error: a === 'revenue' ? 'LevelPlay did not answer' : 'App Store Connect did not answer', detail: 'App Store Connect: 401' } } : undefined;
		} } });
		const text = () => main(page).innerText(), count = (a) => seen.calls.filter((q) => q.action === a).length;
		const again = (name) => page.getByRole('button', { name: `Relire cette source : ${name}`, exact: true });
		await again('la publicité').waitFor({ timeout: 15000 }).catch(() => undefined);
		check(/pas lu : la publicité, l'App Store/i.test(await text()), 'states mois: the sources not read are named', flat(await text()));
		check(/Apple a refusé la clé de l'App Store \(401\)/.test(await text()), 'states mois: a refused key is said', flat(await text()));
		down.delete('revenue');
		await page.clock.fastForward(21_000);
		await settled(page, seen);
		check(count('revenue') === 2 && count('orders') === 1 && await again('la publicité').count() === 0 && /pas lu : l'App Store/i.test(await text()), 'states mois: a failed source is asked again by itself, and it alone', `${count('revenue')} revenue, ${count('orders')} orders`);
		for (const ms of [61_000, 181_000, 600_000]) {
			await page.clock.fastForward(ms);
			await settled(page, seen);
		}
		check(count('appstore') === 4, 'states mois: a source that keeps failing is left after four times', String(count('appstore')));
		for (let i = 0; i < 45; i++) {
			const before = count('month');
			if (i === 38) other = false;
			await page.clock.fastForward(16_000);
			for (let t = 0; t < 20 && count('month') === before && !(i > 38); t++) await sleep(50);
		}
		await settled(page, seen);
		check(/, complet\./.test(await main(page).evaluate((el) => el.textContent)) && !/Reprendre la lecture/.test(await text()), "states mois: another page's reading is waited for, then the month is whole", `${count('month')} calls`);
		down.clear();
		await again("l'App Store").click({ timeout: 5000 }).catch(() => undefined);
		await settled(page, seen);
		check(count('appstore') === 5 && !/pas lu|Pas encore lu/.test(await text()), 'states mois: its button reads it again', flat(await text()));
		check(seen.errors.length === 0, 'states mois: sources asked again, no script error', seen.errors[0]);
		await ctx.close();
	}
	if (paths.includes('/admin/revenus/')) {
		// The App Store never answers: the rest shows at once, it is named, the button comes back after a minute, a late answer still shows.
		let answer;
		const silent = new Promise((resolve) => { answer = () => resolve(undefined); });
		const { page, ctx, seen } = await open(browser, base, '/admin/revenus/', { clock: true, play: { answer: (a) => (a === 'appstore' ? silent : undefined) } });
		const text = () => main(page).innerText(), button = page.getByRole('button', { name: 'Actualiser', exact: true });
		await settled(page, seen);
		const early = await text();
		check(/Tout compris/i.test(early) && /Encore en lecture : l'App Store\./.test(early) && /total incomplet/.test(early), 'states revenus: one silent source is named and holds nothing else', flat(early));
		check(await button.isDisabled(), 'states revenus: the button turns while the page waits');
		await page.clock.fastForward(61_000);
		await sleep(500);
		check(/Pas de réponse en une minute : l'App Store\./.test(await text()) && await button.isEnabled(), 'states revenus: after a minute it says so and frees the button', flat(await text()));
		answer();
		await settled(page, seen);
		const whole = await text();
		check(/App Store relevé/.test(whole) && !/Pas de réponse en une minute|total incomplet|lecture en cours/.test(whole) && await rings(page) === 0, 'states revenus: a late answer completes the page', flat(whole));
		check(seen.errors.length === 0, 'states revenus: a silent source, no script error', seen.errors[0]);
		await ctx.close();
	}
	if (paths.includes('/admin/revenus/')) {
		// The App Store's key is not set: said at once, while another source is still awaited.
		let answer;
		const silent = new Promise((resolve) => { answer = () => resolve(undefined); });
		const { page, ctx, seen } = await open(browser, base, '/admin/revenus/', { play: { answer: (a) => (a === 'overview' ? silent : a === 'appstore' ? { status: 503, body: { error: 'appstore not configured' } } : undefined) } });
		await settled(page, seen);
		const text = flat(await main(page).innerText());
		check(/La clé de l'App Store n'est pas posée sur le serveur/.test(text) && /Encore en lecture : les statistiques des applis \(Umami\)\./.test(text), 'states revenus: a key not set is said without waiting for the rest', text);
		answer();
		await settled(page, seen);
		check(await rings(page) === 0 && seen.errors.length === 0, 'states revenus: and the page ends its reading', seen.errors[0]);
		await ctx.close();
	}
	if (paths.includes('/admin/revenus/')) {
		// A server out of time answers 503 too: no key is accused.
		const { page, ctx, seen } = await open(browser, base, '/admin/revenus/', { play: { answer: (a) => (a === 'appstore' || a === 'orders' ? { status: 503, body: { error: 'busy, try again' } } : undefined) } });
		await settled(page, seen, 1900);
		const text = await main(page).innerText();
		check(/Tout compris/i.test(text) && !/pas posée|non posée/.test(text) && await rings(page) === 0, 'states revenus: a busy server is not a key that is not set', flat(text));
		await ctx.close();
	}
	// Answers whose lists are gone (a function and a page of two different days): said, never an empty page.
	for (const path of paths) {
		const bare = (a, q) => {
			const body = answersOf(path)(a, q.site, q.days);
			return body && { body: Object.fromEntries(Object.entries(body).filter(([, v]) => v === null || typeof v !== 'object')) };
		};
		const { page, ctx, seen } = await open(browser, base, path, { play: { answer: bare } });
		await settled(page, seen);
		const text = await main(page).innerText({ timeout: 2000 }).catch(() => '');
		check(text.trim().length > 20 && await rings(page) === 0, `states ${short(path)}: an answer without its lists leaves words on the page`, flat(text));
		await ctx.close();
	}
	// The last copy, being read again, then the new figures by themselves.
	const old = answerOf('overview');
	const more = structuredClone(old);
	more.generatedAt = new Date(NOW).toISOString();
	for (const a of more.apps) for (const p of Object.values(a.periods)) if (p) p.visitors += 1000;
	for (const path of ['/admin/', '/admin/stats/', '/admin/projet/?app=petanque-game'].filter((p) => paths.includes(p))) {
		let ready = false;
		const { page, ctx, seen } = await open(browser, base, path, { clock: true, play: { answer: (a) => (a === 'overview' ? { body: ready ? more : { ...old, cached: true, reading: true } } : undefined) } });
		await page.clock.runFor(1000);
		await sleep(1200);
		const before = await main(page).innerText();
		check(/relecture en cours/i.test(before), `states ${short(path)}: says the copy is being read again`, flat(before));
		const asked = () => seen.calls.filter((c) => c.action === 'overview').length;
		const first = asked();
		ready = true;
		await page.clock.runFor(16_000);
		await sleep(1200);
		const after = await main(page).innerText();
		check(asked() === first + 1 && after !== before && !/relecture en cours/i.test(after), `states ${short(path)}: then shows the new figures by itself`, `${asked() - first} question more`);
		await page.clock.runFor(60_000);
		await sleep(500);
		check(asked() === first + 1, `states ${short(path)}: and stops asking`);
		await ctx.close();
	}
	// Pétanque Scan plays no game: its scans have their row, in scans, and « Agrandir » covers no bar.
	for (const [path, title] of [['/admin/stats/', 'Parties et scans par jour'], ['/admin/projet/?app=petanque-scan', 'Scans par jour']]) {
		if (!paths.includes(path) && !paths.includes('/admin/stats/')) continue;
		const { page, ctx, seen } = await open(browser, base, path, { clock: true });
		await settled(page, seen);
		const card = page.locator('.gd-card', { has: page.locator('h2', { hasText: title }) }).first();
		const text = await card.innerText().catch(() => '');
		check(/\d scans en 28 j/.test(text) && /Pétanque Scan : un scan compte/.test(text), `states ${short(path)}: shows Pétanque Scan's scans per day`, flat(text).slice(0, 200));
		const over = await card.locator('.ak-days').evaluateAll((figs) => figs.filter((f) => {
			const b = f.querySelector('.ak-grow').getBoundingClientRect();
			return [...f.querySelectorAll('svg rect:not([fill="transparent"])')].some((r) => { const x = r.getBoundingClientRect(); return x.right > b.left && x.left < b.right && x.top < b.bottom - 1; });
		}).length).catch(() => -1);
		check(over === 0, `states ${short(path)}: « Agrandir » covers no bar`, `${over} chart(s)`);
		await ctx.close();
	}
	// The home reads the ads again after 5 minutes, and nothing slower with them.
	if (paths.includes('/admin/')) {
		const ads = structuredClone(answerOf('revenue'));
		ads.generatedAt = new Date(NOW + 9 * 60_000).toISOString();
		for (const a of ads.apps) a.days.at(-2).revenue += 1000;
		let later = false;
		const { page, ctx, seen } = await open(browser, base, '/admin/', { clock: true, play: { answer: (a) => (a === 'revenue' && later ? { body: ads } : undefined) } });
		const asked = (action) => seen.calls.filter((c) => c.action === action).length;
		const tile = () => page.locator('.ah-tile', { hasText: 'Revenus' }).filter({ has: page.locator('a[href="/admin/revenus/"]') }).innerText();
		await settled(page, seen);
		const before = await tile(), slow = asked('purchases');
		check(asked('revenue') === 1, 'states accueil: the ads are read once at first', `${asked('revenue')}`);
		later = true;
		await page.clock.runFor(4 * 60_000);
		await sleep(500);
		check(asked('revenue') === 1, 'states accueil: and not again within 4 minutes', `${asked('revenue')}`);
		await page.clock.runFor(60_000);
		await sleep(800);
		const after = await tile();
		check(asked('revenue') === 2 && after !== before, 'states accueil: then again at 5 minutes, and the tile moves', `${asked('revenue')} | ${flat(before)} | ${flat(after)}`);
		check(asked('purchases') === slow, 'states accueil: without reading the purchases again', `${asked('purchases')} for ${slow}`);
		check(seen.errors.length === 0, 'states accueil: no script error over the reload', seen.errors[0]);
		await ctx.close();
	}
}

async function pubs(browser, base) {
	const writes = (seen) => seen.calls.filter((c) => c.action === 'publish' || c.action === 'revert');
	const start = async (play = {}) => {
		const got = await open(browser, base, '/admin/pubs/', { play });
		await weight(got.page).waitFor({ timeout: 15000 });
		await settled(got.page, got.seen, 400);
		return got;
	};
	const weight = (page) => page.locator('.pw-root:not(.pm-root) .pw-table input[type="number"]').first();
	const save = (page) => page.getByRole('button', { name: 'Tout enregistrer' });
	const done = { commit: 'abcdef0123', url: 'x', blob: 'b2', removed: [], warnings: [] };
	{
		const { page, ctx, seen } = await start({ answer: async (a) => { if (a !== 'publish') return undefined; await sleep(500); return { body: done }; } });
		await weight(page).fill('4');
		await save(page).dblclick();
		await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent === 'Publier') { b.click(); b.click(); } });
		await sleep(1500);
		check(writes(seen).length === 1, 'pubs: tapped several times, published once', `${writes(seen).length}`);
		check(/Publié \(abcdef0\)/.test(await main(page).innerText()), 'pubs: and said so');
		await ctx.close();
	}
	for (const [what, answer, says] of [
		['the answer lost', 'cut', /serveur ne répond pas/],
		['another tab published first', { status: 409, body: { error: 'the catalogue changed since it was loaded: reload it' } }, /a changé entre-temps/],
		['GitHub refusing', { status: 502, body: { error: 'GitHub PATCH /git/refs/heads/main: 401' } }, /GitHub/],
	]) {
		const { page, ctx, seen } = await start({ answer: (a) => (a === 'publish' ? answer : undefined) });
		await weight(page).fill('4');
		await save(page).click();
		await sleep(800);
		const text = await main(page).innerText();
		check(says.test(text) && !/Publié \(/.test(text), `pubs: ${what}, said`, flat(text));
		check(await weight(page).inputValue() === '4' && await save(page).isEnabled(), `pubs: ${what}, the change is still there to save`);
		check(writes(seen).length === 1, `pubs: ${what}, never sent again by itself`);
		await ctx.close();
	}
	{
		let yes = false;
		const older = { catalog: answerOf('get').catalog, blob: 'b0' };
		const { page, ctx, seen } = await start({ answer: (a) => (a === 'revert' ? { body: done } : a === 'version' ? { body: older } : undefined), dialog: () => yes });
		await page.locator('.pa-history summary').click();
		await page.locator('.pa-history').getByRole('button', { name: 'Voir' }).first().click();
		const back = page.getByRole('button', { name: 'Revenir à cette version' });
		await back.click();
		await sleep(400);
		check(seen.dialogs.length === 1 && writes(seen).length === 0, 'pubs: going back to a version asks first, and « no » does nothing');
		yes = true;
		await back.click();
		await sleep(800);
		check(writes(seen).length === 1, 'pubs: « yes » does it once');
		await ctx.close();
	}
	{
		const { page, ctx, seen } = await start({ dialog: () => false });
		await weight(page).fill('4');
		await page.getByRole('button', { name: 'Recharger' }).click();
		await sleep(600);
		check(seen.dialogs.length === 1 && await weight(page).inputValue() === '4', 'pubs: « Recharger » asks before it drops changes not saved', `${seen.dialogs.length} question, weight ${await weight(page).inputValue()}`);
		const list = page.locator('.pa-item');
		const n = await list.count();
		await page.getByRole('button', { name: /^Supprimer/ }).first().click();
		await sleep(300);
		check(await list.count() === n, 'pubs: « Supprimer » asks before it takes an ad out');
		await ctx.close();
	}
	for (const [what, value] of [['below zero', '-5'], ['past any number', '1e309'], ['too large to add up', '1e308'], ['nothing', '']]) {
		const { page, ctx, seen } = await start();
		await weight(page).evaluate((e, v) => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v);
			e.dispatchEvent(new Event('input', { bubbles: true }));
		}, value);
		await sleep(300);
		const odd = (await main(page).innerText()).match(/.{0,20}(NaN|Infinity).{0,10}/)?.[0];
		check(!odd, `pubs: a weight ${what} shows no « NaN »`, odd);
		check(seen.errors.length === 0, `pubs: a weight ${what} breaks nothing`, seen.errors[0]);
		await ctx.close();
	}
	{
		const { page, ctx, seen } = await start();
		await page.locator('.pa-editor .pa-fields input').first().fill('<img src=x onerror=window.__hurt=1>');
		await sleep(400);
		check(await page.evaluate(() => window.__hurt === undefined), 'pubs: a title written as a tag stays text');
		check(seen.errors.length === 0, 'pubs: and breaks nothing', seen.errors[0]);
		await ctx.close();
	}
}

async function screens(browser, base) {
	const views = { desk: { viewport: { width: 1366, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };
	const longNames = (a) => {
		if (a === 'orders') {
			// A product the admin has no name for yet, the last one sold.
			const body = structuredClone(answerOf('orders'));
			body.orders.unshift({ ...body.orders[0], product: `com.ludivenstudio.petanquegame.${'pack'.repeat(12)}` });
			return { body };
		}
		if (a !== 'overview') return undefined;
		const o = structuredClone(answerOf('overview'));
		o.apps.push({ ...structuredClone(o.apps[1]), id: 'long', name: `Une application au nom vraiment très long qui ne tient sur aucune ligne ${'x'.repeat(60)}`, domain: 'com.example.long' });
		return { body: o };
	};
	const personal = /[\w.+-]+@(?!example\.com|ludiven-studio\.fr)[\w-]+\.[a-z]{2,}/i;
	for (const path of paths) for (const [name, view] of Object.entries(views)) for (const theme of ['light', 'dark']) {
		if (!has('screens') && (name !== 'desk' || theme !== 'light')) continue;
		// At the made-up figures' own date: a month later, every « last 30 days » was empty and nothing in it was looked at.
		const { page, ctx, seen } = await open(browser, base, path, { clock: true, view: { ...view, colorScheme: theme }, play: { answer: longNames } });
		await settled(page, seen);
		const where = `screens ${short(path)} ${name} ${theme}`;
		if (has('screens')) {
			check(seen.errors.length === 0, `${where}: no error`, seen.errors[0]);
			const [w, all, who] = await page.evaluate(() => {
				const wide = [...document.querySelectorAll('.as-root *, .pa-root *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.as-scroll, .ap-nav, svg, .pw-scroll'));
				return [innerWidth, document.scrollingElement.scrollWidth, wide.slice(0, 2).map((e) => `${e.tagName}.${e.className}`)];
			});
			check(all <= w + 1, `${where}: no sideways scroll`, `${all} for ${w} px ${who.join(' ')}`);
			// The page may cut what runs past its edge rather than scroll: it is lost all the same.
			check(who.length === 0, `${where}: nothing runs off the screen`, who.join(' '));
			if (name === 'desk') await keyboard(page, where);
		}
		if (has('secrets') && name === 'desk' && theme === 'light') {
			const kept = await page.evaluate((s) => Object.entries(localStorage).filter(([k]) => k !== s), SESSION);
			check(!kept.some(([, v]) => personal.test(v) || /eyJ[\w-]{20,}/.test(v)), `secrets ${short(path)}: nothing personal kept in the browser`, kept.map(([k]) => k).join(', '));
			check(!seen.logs.some((l) => personal.test(l) || /eyJ[\w-]{20,}/.test(l)), `secrets ${short(path)}: nor written in the console`, seen.logs.find((l) => /eyJ|@/.test(l))?.slice(0, 80));
			const links = await page.$$eval('a[href^="http"]', (as) => as.map((a) => a.href).filter((h) => /token=|key=|eyJ/i.test(h)));
			check(!/token|eyJ|secret/i.test(page.url()) && links.length === 0, `secrets ${short(path)}: nor in an address`, links[0] ?? page.url());
			if (path === '/admin/' || path === '/admin/pubs/') {
				await page.getByRole('button', { name: 'Se déconnecter' }).click();
				await sleep(800);
				const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => /auth|admin|purchases/i.test(k)));
				check(left.length === 0, `secrets ${short(path)}: signing out leaves no session and no figure`, left.join(', '));
			}
		}
		await ctx.close();
	}
}

/** Each stop of the Tab key looks different once it has the focus, and has a size. */
async function keyboard(page, where) {
	await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' }); // a ring that fades in is read at its end
	await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
	const lost = new Set();
	let stops = 0;
	for (let i = 0; i < (LONG ? 200 : 45); i++) {
		await page.keyboard.press('Tab');
		const s = await page.evaluate(() => {
			const e = document.activeElement;
			if (!e || e === document.body) return null;
			const box = e.closest('.ah-tile, label') ?? e;
			const look = () => [e, box].map((x) => { const c = getComputedStyle(x); return [c.outlineStyle, c.outlineWidth, c.boxShadow, c.borderColor, c.backgroundColor].join(); }).join('|');
			const on = look(), ring = parseFloat(getComputedStyle(e).outlineWidth) > 0 && getComputedStyle(e).outlineStyle !== 'none', r = e.getBoundingClientRect();
			e.blur();
			const off = look();
			e.focus({ focusVisible: true });
			return { name: (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40), inside: !!e.closest('.as-root, .pa-root'), seen: ring || on !== off, size: r.width * r.height };
		});
		if (!s) break;
		if (!s.inside || s.name === 'VIDEO') continue; // the browser draws its own on a video's controls
		stops++;
		if (!s.seen || !s.size) lost.add(s.name);
	}
	check(lost.size === 0, `${where}: the keyboard's place is seen at each stop`, [...lost].slice(0, 5).join(' | '));
	check(stops > 0, `${where}: the keyboard reaches the page`);
}

function secretsInFiles() {
	const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.(js|html|css|json|map|txt|xml)$/.test(f.name) ? [`${dir}/${f.name}`] : []));
	const KEYS = [/-----BEGIN [A-Z ]*PRIVATE KEY/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{30,}/, /\bsbp_[a-f0-9]{30,}/, /\bsb_secret_[A-Za-z0-9_-]{20,}/, /\bAKIA[A-Z0-9]{16}\b/, /\bAIza[\w-]{35}\b/, /AGE-SECRET-KEY-1/, /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/];
	const bad = [];
	const all = files('dist');
	for (const f of all) {
		const s = readFileSync(f, 'utf8');
		for (const k of KEYS) if (k.test(s)) bad.push(`${f}: ${k}`);
		for (const [t] of s.matchAll(/eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g)) {
			const role = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).role;
			if (role !== 'anon') bad.push(`${f}: a token of role ${role}`);
		}
		if (f.endsWith('.map')) bad.push(`${f}: a source map`);
	}
	check(bad.length === 0, `secrets: no key in the ${all.length} built files`, bad.slice(0, 4).join(' ; '));
	for (const f of files('dist/admin')) {
		const s = readFileSync(f, 'utf8');
		check(/<meta[^>]*name="robots"[^>]*noindex/.test(s), `secrets ${f}: kept out of the search engines`);
		const mails = [...new Set([...s.matchAll(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi)].map((m) => m[0]))].filter((m) => !m.endsWith('@ludiven-studio.fr'));
		check(mails.length === 0, `secrets ${f}: no address but the public contact`, mails.join(', '));
	}
	const maps = files('dist').filter((f) => /sitemap.*\.xml$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('');
	check(maps.length > 0 && !maps.includes('/admin/'), 'secrets: /admin/ is not in the sitemap');
	check(!/url:"admin\/|"\/admin\//.test(readFileSync('dist/sw.js', 'utf8')), 'secrets: nor kept by the offline cache');
}

async function robot(browser, base) {
	const TYPED = ['0', '7', '-3', '1e309', '99999999999999999999', '', '  ', 'é'.repeat(200), '<b>x</b>', '../..', '2026-02-30'];
	for (const path of paths) {
		// Its own dice from the seed and the page, so that one page can be played again alone.
		let state = [...`${SEED}${path}`].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
		const dice = (n) => {
			state = (state + 0x6d2b79f5) >>> 0;
			let t = Math.imul(state ^ (state >>> 15), 1 | state);
			t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
			return ((t ^ (t >>> 14)) >>> 0) % n;
		};
		const trail = [], unasked = [];
		let lastYes = -9, lastSave = -9, step = 0;
		const phone = dice(2) === 1;
		const { page, ctx, seen } = await open(browser, base, path, {
			view: phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {},
			play: {
				dialog: () => {
					const yes = dice(2) === 1;
					if (yes) lastYes = step;
					return yes;
				},
				answer: async (a) => {
					if (a === 'revert' && step - lastYes > 1) unasked.push(`revert at step ${step}`);
					if (a === 'publish' && step - lastSave > 1) unasked.push(`publish at step ${step}`);
					if (a === 'publish' || a === 'revert') return dice(3) ? { body: { commit: 'abcdef0123', url: 'x', blob: 'b', removed: [], warnings: [] } } : dice(2) ? 'cut' : { status: 409, body: { error: 'changed' } };
					// One question in twelve fails, one in six is slow.
					const d = dice(12);
					if (d === 0) return { status: 502, body: { error: 'Umami did not answer' } };
					if (d < 3) await sleep(300);
					return undefined;
				},
			},
		});
		await settled(page, seen, 400);
		const steps = LONG ? 400 : 40;
		for (step = 1; step <= steps && !seen.errors.length; step++) {
			const did = await page.evaluate(([n, value]) => {
				const all = [...document.querySelectorAll('button, summary, input, select, textarea, [tabindex="0"]')]
					.filter((e) => e.closest('.as-root, .pa-root') && !e.disabled && e.offsetParent !== null && e.type !== 'file' && !/déconnecter/.test(e.textContent));
				const e = all[n % all.length];
				if (!e) return 'nothing to press';
				const what = `${e.tagName.toLowerCase()} « ${(e.getAttribute('aria-label') || e.textContent || e.name || e.type || '').trim().slice(0, 40)} »`;
				if (e.matches('textarea, input:not([type="checkbox"]):not([type="radio"])')) {
					Object.getOwnPropertyDescriptor(e.tagName === 'INPUT' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype, 'value').set.call(e, value);
					e.dispatchEvent(new Event('input', { bubbles: true }));
					return `${what} = ${JSON.stringify(value.slice(0, 20))}`;
				}
				if (e.tagName === 'SELECT') {
					e.selectedIndex = n % e.options.length;
					e.dispatchEvent(new Event('change', { bubbles: true }));
					return `${what} → ${e.selectedIndex}`;
				}
				setTimeout(() => e.click?.(), 0); // a question to answer must not hold this call
				return what;
			}, [dice(1e9), TYPED[dice(TYPED.length)]]);
			trail.push(did);
			if (/Publier|Tout enregistrer/.test(did)) lastSave = step;
			await sleep(60);
			const wrong = await page.evaluate(() => (document.querySelector('.as-root, .pa-root') ? document.body.innerText.match(/.{0,30}(NaN|undefined|Infinity|\[object).{0,20}/)?.[0] ?? '' : 'the page is gone'));
			if (wrong) seen.errors.push(`shows ${wrong}`);
		}
		await settled(page, seen, 500);
		check(seen.errors.length === 0, `robot ${short(path)}: ${steps} random steps${phone ? ' on a phone' : ''}, no error`, `${seen.errors[0]} after ${trail.slice(-4).join(' ; ')}`);
		check(await rings(page) === 0, `robot ${short(path)}: no ring left turning`, await page.$$eval('.as-spin', (e) => e.map((x) => x.parentElement.textContent.slice(0, 60)).join(' | ')));
		check(unasked.length === 0, `robot ${short(path)}: nothing written without a yes`, unasked.join(', '));
		await ctx.close();
	}
}
