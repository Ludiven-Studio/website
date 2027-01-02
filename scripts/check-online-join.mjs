/* The online games against a FAKE realtime server: nothing leaves this machine.
   What a player asks last wins: a room found late never cuts the game started meanwhile, a room left is empty
   for the next player, and without network nobody waits for ever.
     node scripts/check-online-join.mjs [--only pong] */
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const PORT = 4796;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fail.push(what); };

/** Phoenix channels with presence, as realtime-js speaks them: [join_ref, ref, topic, event, payload]. */
function fakeRealtime() {
	const sockets = new Map(); // topic -> the sockets in it
	const rooms = new Map(); // topic -> Map(presence key -> meta), only those who announced themselves
	const s = { delay: 1200, down: false, rooms, players: () => [...rooms.values()].reduce((n, r) => n + r.size, 0) };
	s.socket = (ws) => {
		if (s.down) { void ws.close({ code: 1011 }); return; }
		const keys = new Map();
		const say = (ref, topic, event, payload) => ws.send(JSON.stringify([null, ref, topic, event, payload]));
		const all = (topic, event, payload) => { for (const w of sockets.get(topic) ?? []) w.send(JSON.stringify([null, null, topic, event, payload])); };
		const reply = (ref, topic) => say(ref, topic, 'phx_reply', { status: 'ok', response: {} });
		const gone = (topic) => {
			const key = keys.get(topic), meta = rooms.get(topic)?.get(key);
			if (!meta) return;
			rooms.get(topic).delete(key);
			all(topic, 'presence_diff', { joins: {}, leaves: { [key]: { metas: [meta] } } });
		};
		ws.onMessage(async (raw) => {
			if (typeof raw !== 'string') return;
			const [, ref, topic, event, payload] = JSON.parse(raw);
			if (event === 'phx_join') {
				await sleep(s.delay);
				keys.set(topic, payload.config.presence.key);
				if (!rooms.has(topic)) { rooms.set(topic, new Map()); sockets.set(topic, new Set()); }
				sockets.get(topic).add(ws);
				reply(ref, topic);
				say(null, topic, 'presence_state', Object.fromEntries([...rooms.get(topic)].map(([k, m]) => [k, { metas: [m] }])));
			} else if (event === 'presence' && payload.event === 'track') {
				const key = keys.get(topic), meta = { phx_ref: `r${ref}`, ...payload.payload };
				rooms.get(topic).set(key, meta);
				reply(ref, topic);
				all(topic, 'presence_diff', { joins: { [key]: { metas: [meta] } }, leaves: {} });
			} else if (event === 'presence') {
				gone(topic);
				reply(ref, topic);
			} else if (event === 'phx_leave') {
				gone(topic);
				sockets.get(topic)?.delete(ws);
				reply(ref, topic);
			} else reply(ref, topic);
		});
	};
	return s;
}

const server = await startServer(PORT);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle'] });

async function open(path, rt = fakeRealtime()) {
	const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 900 }, serviceWorkers: 'block' });
	await ctx.route((u) => u.origin !== new URL(server.base).origin && /^https?:$/.test(u.protocol), (r) => r.abort());
	await ctx.routeWebSocket(/.*/, rt.socket);
	await ctx.addInitScript(() => {
		localStorage.setItem('ludiven-player', 'Testeur');
		for (const g of ['pong', 'foot', 'billard', 'drift', 'golf', 'bolides']) localStorage.setItem(`ludiven-tuto-${g}`, '1');
	});
	const page = await ctx.newPage();
	await page.goto(`${server.base}${path}`);
	await page.waitForSelector('[role=tablist] .dt-seg');
	await page.waitForTimeout(600);
	await page.locator('.tuto-close').click({ timeout: 800 }).catch(() => undefined);
	return { rt, page, close: () => ctx.close() };
}
const seg = (page, name) => page.locator('.dt-seg', { hasText: name }).first().click();
const press = (page, name) => page.getByRole('button', { name }).first().click();
const sees = async (page, re) => re.test(await page.locator('body').innerText());
const WAITING = /En attente d.un (adversaire|joueur)|Connexion…|Quitter le salon/i;

/** The 3D race and golf open on a level: what matters is which room holds the player. */
const GAMES = {
	foot: { path: '/jeux/foot/', quick: async (p) => { await seg(p, 'ibre'); await press(p, /Partie rapide/); }, other: (p) => press(p, /Contre le bot/) },
	pong: { path: '/jeux/pong/', quick: async (p) => { await seg(p, 'ibre'); await press(p, /Partie rapide/); }, other: (p) => press(p, /Entraînement/) },
	billard: { path: '/jeux/billard/', quick: async (p) => { await seg(p, 'igne'); await press(p, /Partie rapide/); }, other: (p) => press(p, /Annuler/) },
	bolides: { path: '/jeux/bolides/', quick: async (p) => { await seg(p, 'igne'); await press(p, /Partie rapide/); }, other: (p) => press(p, /Annuler/) },
	drift: { path: '/jeux/drift/', quick: async (p) => { await seg(p, 'ibre'); await p.locator('.dr-overlay .dr-play').first().click(); }, other: (p) => seg(p, 'iveau'), solo: true },
	golf: { path: '/jeux/golf/', quick: async (p) => { await seg(p, 'éfi'); await p.locator('.gf-overlay .gf-play').first().click(); }, other: (p) => seg(p, 'iveau'), solo: true },
};

try {
	for (const [id, g] of Object.entries(GAMES)) {
		if (only && only !== id) continue;
		try {
			{
				const { rt, page, close } = await open(g.path);
				await g.quick(page);
				await page.waitForTimeout(300);
				await g.other(page);
				await page.waitForTimeout(3200);
				check(!(await sees(page, WAITING)), `${id}: a room found late does not cut what was started meanwhile`);
				check(rt.players() === 0, `${id}: nobody is left in that room (${rt.players()})`);
				await close();
			}
			{
				const { rt, page, close } = await open(g.path);
				rt.delay = 20;
				await g.quick(page);
				await page.waitForTimeout(2500);
				check(rt.players() === 1, `${id}: the player is in a room (${rt.players()})`);
				await seg(page, id === 'drift' || id === 'golf' ? 'iveau' : 'éfi');
				await page.waitForTimeout(1800);
				check(rt.players() === 0, `${id}: going to another mode leaves the room (${rt.players()})`);
				check(!(await sees(page, /Adversaire parti/)), `${id}: leaving alone is not an opponent who left`);
				await close();
			}
			if (!g.solo && id !== 'bolides') {
				const a = await open(g.path), b = await open(g.path, a.rt);
				a.rt.delay = 20;
				await g.quick(a.page);
				await a.page.waitForTimeout(1500);
				await g.quick(b.page);
				await b.page.waitForTimeout(2500);
				check(a.rt.players() === 2 && !(await sees(a.page, WAITING)) && !(await sees(b.page, WAITING)), `${id}: two players find each other`);
				await seg(b.page, 'éfi');
				await a.page.waitForTimeout(1500);
				if (id !== 'billard') check(await sees(a.page, /Adversaire parti/), `${id}: the one who stays is told`);
				await a.close();
				await b.close();
			}
			if (!g.solo) {
				const { rt, page, close } = await open(g.path);
				rt.down = true;
				await g.quick(page);
				await page.waitForTimeout(13_000);
				check(!(await sees(page, WAITING)), `${id}: without network, it says so instead of waiting for ever`);
				await close();
			}
		} catch (e) {
			check(false, `${id}: ${e.message.split('\n')[0]}`);
		}
	}
} finally {
	await browser.close();
	server.stop();
}
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
process.exit(fail.length ? 1 : 0);
