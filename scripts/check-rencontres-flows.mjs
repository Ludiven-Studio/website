/* Flow tests for /petanque-meet, over a FAKE backend.
   scripts/check-rencontres.mjs hits production, so it can only afford the happy
   path and needs an admin key to clean up. This one answers the meetups function
   itself from a table in this file, which buys the cases that matter and cost
   nothing: a refused publish, a full game, someone else's game, an edit, a
   cancellation.

   The bug it exists for: a publish refused by the server painted its message in a
   banner at the top of a page two screens tall, while the player was looking at
   the button. It read as "Publier ne fait rien", and nothing on screen said the
   game had not been posted. So the assertions below are not only "the message is
   in the DOM" — they check it is inside the viewport.

     node scripts/check-rencontres-flows.mjs

   No key, no network, no writes. Tiles are cut off and the service worker is
   blocked: a SW would serve the function call itself and route() would never see
   it. */
import { chromium } from 'playwright';
import { startServer } from './preview-server.mjs';

const PORT = 4402;
const BASE = `http://localhost:${PORT}`;
const HOME = { lat: 45.4489, lng: 5.1381 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) fail.push(what); };

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const iso = (msAhead) => new Date(Date.now() + msAhead).toISOString();

// Mirror of MAX_ACTIVE_EVENTS. The cap is a standing one: deleting frees a slot.
const MAX_ACTIVE = 3;

// ---- the fake meetups function ----

const S1 = uuid(101);
const S2 = uuid(102);
const E_OTHER = uuid(201);
const E_FULL = uuid(202);

const makeBackend = () => {
	let next = 900;
	const state = {
		refuseNextCreate: false,
		loseNextCreate: false,  // done, its answer lost on the way
		refuseNextList: false,
		slow: {},               // event id or action -> ms its answer takes to come
		keys: {},
		spots: [
			{ id: S1, lat: HOME.lat, lng: HOME.lng, label: 'Boulodrome du Parc', commune: 'Saint-Jean-de-Bournay', confirmed: true },
			{ id: S2, lat: 45.4700, lng: 5.1700, label: 'Terrain des Écoles', commune: 'Artas', confirmed: false },
		],
		events: [
			{
				id: E_OTHER, spot_id: S2, starts_at: iso(30 * 3600e3), ends_at: iso(33 * 3600e3),
				format: 'doublette', players_needed: 4, role_needed: 'tireur',
				organizer_name: 'Léa', organizer_seats: 1, status: 'open',
				lat: 45.4700, lng: 5.1700, label: 'Terrain des Écoles', commune: 'Artas',
				confirmed: false, seats_taken: 1,
			},
			{
				id: E_FULL, spot_id: S2, starts_at: iso(54 * 3600e3), ends_at: iso(57 * 3600e3),
				format: 'triplette', players_needed: 6, role_needed: 'any',
				organizer_name: 'Marcel', organizer_seats: 6, status: 'open',
				lat: 45.4600, lng: 5.1600, label: 'Terrain des Écoles', commune: 'Artas',
				confirmed: true, seats_taken: 6,
			},
		],
		signups: { [E_OTHER]: [], [E_FULL]: [] },
		secrets: {},
	};

	const ok = (body) => ({ status: 200, body });
	const bad = (error, status = 400) => ({ status, body: { error } });

	const handle = (b) => {
		const find = () => state.events.find((e) => e.id === b.eventId);
		// Mine = the ones this browser holds a secret for, which is also how the real
		// function counts, minus the organizer_id fallback it has and this has not.
		const activeMine = () => state.events.filter(
			(e) => state.secrets[e.id] && e.status === 'open' && Date.parse(e.ends_at) >= Date.now(),
		).length;
		switch (b.action) {
			case 'list':
				if (state.refuseNextList) {
					state.refuseNextList = false;
					return bad('server error', 500);
				}
				return ok({ events: state.events.filter((e) => e.status === 'open'), spots: state.spots });
			case 'get_event': {
				const e = find();
				if (!e) return bad('unknown event', 404);
				const signups = (state.signups[e.id] ?? []).map(({ player_id, ...s }) => ({ ...s, is_me: player_id === b.playerId }));
				return ok({ event: e, signups, isOrganizer: Boolean(b.secret) && b.secret === state.secrets[e.id] });
			}
			case 'my_events': {
				const events = (b.items ?? [])
					.filter((p) => state.secrets[p.eventId] === p.secret)
					.map((p) => state.events.find((e) => e.id === p.eventId))
					.filter(Boolean);
				return ok({ events, active: activeMine(), max: MAX_ACTIVE });
			}
			case 'delete_event': {
				const e = find();
				if (!e || state.secrets[e.id] !== b.secret) return bad('forbidden', 403);
				if ((state.signups[e.id] ?? []).length) {
					return bad('Des joueurs sont inscrits : annule la partie plutôt que de la supprimer.', 409);
				}
				state.events = state.events.filter((x) => x !== e);
				delete state.secrets[e.id];
				return ok({ ok: true });
			}
			case 'create_event': {
				if (state.refuseNextCreate) {
					state.refuseNextCreate = false;
					return bad("Trop de parties créées aujourd'hui. Réessaie demain.", 429);
				}
				if (b.createKey && state.keys[b.createKey]) return ok(state.keys[b.createKey]);
				if (activeMine() >= MAX_ACTIVE) {
					return bad(`Tu as déjà ${MAX_ACTIVE} parties en ligne. Supprimes-en une dans « Mes parties ».`, 429);
				}
				const id = uuid(next++);
				const secret = `secret-${id}`;
				state.secrets[id] = secret;
				state.signups[id] = [];
				state.events.push({
					id, spot_id: S1, starts_at: b.startsAt, ends_at: b.endsAt,
					format: b.format, players_needed: b.playersNeeded, role_needed: b.roleNeeded,
					organizer_name: b.organizerName, organizer_seats: b.organizerSeats, status: 'open',
					lat: b.lat, lng: b.lng, label: 'Boulodrome du Parc', commune: 'Saint-Jean-de-Bournay',
					confirmed: true, seats_taken: b.organizerSeats,
				});
				if (b.createKey) state.keys[b.createKey] = { id, secret };
				return ok({ id, secret });
			}
			case 'update_event': {
				const e = find();
				if (!e || state.secrets[e.id] !== b.secret) return bad('forbidden', 403);
				Object.assign(e, {
					starts_at: b.startsAt, ends_at: b.endsAt, format: b.format,
					players_needed: b.playersNeeded, role_needed: b.roleNeeded,
				});
				return ok({ ok: true });
			}
			case 'cancel_event': {
				const e = find();
				if (!e || state.secrets[e.id] !== b.secret) return bad('forbidden', 403);
				e.status = 'cancelled';
				return ok({ ok: true });
			}
			case 'join': {
				const e = find();
				if (!e) return bad('unknown event', 404);
				if (e.seats_taken + b.seats > e.players_needed) return bad('Plus de place.', 409);
				state.signups[e.id] = [...(state.signups[e.id] ?? []), {
					player_id: b.playerId, player_name: b.playerName, seats: b.seats, role: b.role,
				}];
				e.seats_taken += b.seats;
				return ok({ ok: true });
			}
			case 'mod_list': return b.adminKey === 'la-cle' ? ok({ tournaments: [], events: [], claims: [] }) : bad('forbidden', 403);
			case 'leave': {
				const e = find();
				if (!e) return bad('unknown event', 404);
				const gone = (state.signups[e.id] ?? []).find((s) => s.player_id === b.playerId);
				if (gone) {
					state.signups[e.id] = state.signups[e.id].filter((s) => s !== gone);
					e.seats_taken -= gone.seats;
				}
				return ok({ ok: true });
			}
			default:
				return bad(`unhandled ${b.action}`, 500);
		}
	};

	return { state, handle };
};

// ---- harness ----

const server = await startServer(PORT);

const backend = makeBackend();
const browser = await chromium.launch();
// Short on purpose: the whole bug was feedback landing outside a small window.
const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, serviceWorkers: 'block' });
await ctx.route('**/functions/v1/meetups', async (route) => {
	const body = JSON.parse(route.request().postData() || '{}');
	const r = backend.handle(body);
	if (body.action === 'get_event' && backend.state.slow[body.eventId]) await sleep(backend.state.slow[body.eventId]);
	if (backend.state.slow[body.action]) await sleep(backend.state.slow[body.action]);
	if (body.action === 'create_event' && backend.state.loseNextCreate) {
		backend.state.loseNextCreate = false;
		return route.abort();
	}
	await route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body) });
});
await ctx.route(/tile\.openstreetmap\.org/, (route) => route.abort());
// Acting needs a session. A stored, unexpired one is enough for the island: every
// call it makes is answered above, so the token is never checked.
// The filters fold away by default; the flows below click the period strip.
await ctx.addInitScript(() => localStorage.setItem('ludiven-meetup-filters-open', '1'));
await ctx.addInitScript((v) => localStorage.setItem('ludiven-meetup-auth', v), JSON.stringify({
	access_token: 'flows-fake', refresh_token: 'flows', token_type: 'bearer', expires_in: 3600,
	expires_at: Math.floor(Date.now() / 1000) + 3600,
	user: { id: '00000000-0000-4000-8000-0000000f1005', email: 'flows@example.invalid', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
}));

const page = await ctx.newPage();
page.on('pageerror', (e) => fail.push(`THROW ${e.message}`));

/** The assertion the page-level banner would have passed and the player still
 *  saw nothing: in the DOM AND on screen. */
const onScreen = async (selector) => {
	const box = await page.locator(selector).first().boundingBox();
	const vh = page.viewportSize().height;
	return Boolean(box) && box.y + box.height > 0 && box.y < vh;
};

/** Same claim, but the scroll that gets it there is animated: polling proves it
 *  arrives, a single read right after the click only proves it had not yet. */
const waitOnScreen = async (selector, ms = 4000) => {
	for (let i = 0; i * 100 < ms; i++) {
		if (await onScreen(selector)) return true;
		await sleep(100);
	}
	return false;
};

const clickMap = async (fx, fy) => {
	await page.locator('.re-map').scrollIntoViewIfNeeded();
	const b = await page.locator('.re-map').boundingBox();
	await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy);
};

try {
	await page.goto(`${BASE}/petanque-meet/`, { waitUntil: 'networkidle' });
	await page.waitForSelector('.re-map', { timeout: 15000 });
	await page.getByLabel('Quand').getByRole('button', { name: 'Tout' }).click();
	check(await page.locator('.re-item').count() === 2, 'les deux parties du faux serveur sont listees');

	// ---- 1. A refused publish must say so, under the button that was pressed ----
	backend.state.refuseNextCreate = true;
	await page.locator('.re-bar .re-btn', { hasText: 'Poser une partie' }).click();
	await page.waitForSelector('.re-form');
	await clickMap(0.5, 0.5);
	check(await page.locator('.re-pinstate--set').count() === 1, 'le clic sur la carte pose l epingle');

	const field = (label) => page.locator('.re-form label').filter({ hasText: label });
	await field('Ton prénom').locator('input').fill('Raph');
	const submit = page.locator('.re-form button[type="submit"]');
	await submit.scrollIntoViewIfNeeded();
	await submit.click();
	await page.waitForSelector('.re-form .re-error', { timeout: 10000 });
	check(
		(await page.locator('.re-form .re-error').innerText()).includes('Trop de parties'),
		'le refus serveur s affiche dans le formulaire',
	);
	check(await onScreen('.re-form .re-error'), 'et il est dans la fenetre, pas deux ecrans plus haut');
	check(await page.locator('.re-form').count() === 1, 'le formulaire reste ouvert pour reessayer');
	check(await page.locator('.re-secret').count() === 0, 'rien ne laisse croire que la partie est passee');

	// ---- 2. The retry succeeds, and says so just as clearly ----
	await submit.scrollIntoViewIfNeeded();
	await submit.click();
	await page.waitForSelector('.re-secret', { timeout: 10000 });
	check(await page.locator('.re-form').count() === 0, 'apres publication le formulaire disparait');
	check(
		(await page.locator('.re-secret .re-ok--loud').innerText()).includes('en ligne'),
		'une confirmation explicite remplace le formulaire',
	);
	check(await onScreen('.re-secret'), 'la confirmation est amenee dans la fenetre');
	check(
		(await page.locator('.re-secret').innerText()).includes('Mes parties'),
		'la confirmation dit ou retrouver la partie',
	);
	check(await page.locator('.re-panel').count() === 1, 'la fiche de la partie creee est ouverte');

	// ---- 3. My own game: modify and cancel, never join ----
	check(await page.locator('.re-panel .re-ok').first().innerText() === 'Tu organises cette partie.', 'je suis reconnu organisateur');
	check(await page.locator('.re-join').count() === 0, "l organisateur ne se voit pas proposer de s'inscrire");
	await page.locator('.re-panel .re-btn', { hasText: 'Modifier la partie' }).click();
	await page.waitForSelector('.re-form');
	await page.locator('.re-form label').filter({ hasText: 'Format' }).locator('select').selectOption('triplette');
	await page.locator('.re-form button[type="submit"]').click();
	await page.waitForSelector('.re-panel .re-ok--loud', { timeout: 10000 });
	check(
		(await page.locator('.re-panel .re-ok--loud').innerText()).includes('Modifications enregistrées'),
		'une modification confirme, au lieu de revenir sans un mot',
	);
	check((await page.locator('.re-panel h2').innerText()).includes('Triplette'), 'et la fiche montre le nouveau format');

	// ---- 4. Cancelling ----
	page.on('dialog', (d) => d.accept());
	await page.locator('.re-panel .re-btn--danger').click();
	await page.waitForSelector('.re-banner--off', { timeout: 10000 });
	check(true, 'annuler affiche le bandeau rouge');
	await page.locator('.re-close').click();

	// ---- 5. Someone else's game: join, leave, and keep the terrain ----
	// The cancelled game is off the list, so the earliest item is Léa's.
	await page.locator('.re-item .re-card').first().click();
	await page.waitForSelector('.re-panel', { timeout: 10000 });
	check((await page.locator('.re-who').innerText()).includes('Léa'), "la fiche ouverte est bien celle d un autre");
	check(await page.locator('.re-join').count() === 1, "la partie d un autre propose de s'inscrire");
	check(await page.locator('.re-btn--danger').count() === 0, 'et ne propose pas de l annuler');
	await page.locator('.re-join label').filter({ hasText: 'Prénom' }).locator('input').fill('Raph');
	await page.locator('.re-join button[type="submit"]').click();
	await page.waitForSelector('.re-panel .re-ok--loud', { timeout: 10000 });
	check((await page.locator('.re-seats').innerText()).includes('2 / 4'), 'le compteur passe a 2 / 4');
	check(await onScreen('.re-panel .re-ok--loud'), "l inscription est confirmee a l ecran");
	await page.locator('.re-actions .re-btn', { hasText: 'désinscrire' }).click();
	await page.waitForSelector('.re-join', { timeout: 10000 });
	check((await page.locator('.re-seats').innerText()).includes('1 / 4'), 'la desinscription redescend a 1 / 4');

	await page.locator('.re-tools .re-btn', { hasText: 'Enregistrer ce lieu' }).click();
	check(await page.locator('.re-place').count() === 1, 'le terrain de la partie devient un lieu enregistre');
	check(
		await page.locator('.re-tools .re-btn', { hasText: 'Lieu enregistré' }).isDisabled(),
		'le bouton dit que c est fait au lieu de renommer le lieu en silence',
	);
	await page.locator('.re-close').click();

	// ---- 6. A full game offers nothing to press ----
	await page.locator('.re-card', { hasText: 'Triplette' }).first().click();
	await page.waitForSelector('.re-panel', { timeout: 10000 });
	check((await page.locator('.re-seats').innerText()).includes('complet'), 'la partie pleine se dit complete');
	check(await page.locator('.re-join button[type="submit"]').isDisabled(), 'et son bouton est inactif');
	await page.locator('.re-close').click();

	// ---- 7. A terrain with no game is no longer a dead dot ----
	// Its tooltip named it and that was all it did; 115 of them shipped that way.
	await page.locator('.re-map').scrollIntoViewIfNeeded();
	await page.locator('.re-pin--spot').first().click();
	await page.waitForSelector('.re-tournament', { timeout: 10000 });
	check((await page.locator('.re-tournament h2').innerText()).includes('Boulodrome'), 'cliquer un terrain ouvre sa fiche');
	await page.locator('.re-tournament .re-btn', { hasText: 'Enregistrer ce lieu' }).click();
	check(await page.locator('.re-place').count() === 2, 'un terrain peut devenir un lieu enregistre');
	await page.locator('.re-tournament .re-btn', { hasText: 'Poser une partie ici' }).click();
	await page.waitForSelector('.re-form', { timeout: 10000 });
	check(await page.locator('.re-pinstate--set').count() === 1, 'poser une partie sur ce terrain part avec l epingle deja posee');
	check(await page.locator('.re-form button[type="submit"]').isEnabled(), 'donc le bouton publier est actif tout de suite');

	// ---- 8. « Mes parties » : la liste, le quota, la suppression ----
	/* Le defaut d origine : le quota etait un compteur journalier jamais rembourse,
	   donc poser puis supprimer trois fois bloquait la journee avec une carte vide et
	   rien a montrer. Le cap compte maintenant les parties EN LIGNE. */
	const postGame = async () => {
		await page.locator('.re-bar .re-btn', { hasText: 'Poser une partie' }).click();
		await page.waitForSelector('.re-form');
		// Off the centre, where the game posted before stands: a pin there opens its card instead.
		await clickMap(0.3, 0.75);
		await field('Ton prénom').locator('input').fill('Raph');
		const go = page.locator('.re-form button[type="submit"]');
		await go.scrollIntoViewIfNeeded();
		await go.click();
		await page.waitForSelector('.re-secret', { timeout: 10000 });
		// Its card is open over the page: closing it takes the confirmation along.
		await page.locator('.re-panel .re-close').click();
	};
	const mineRows = async (n) => page.waitForFunction(
		(want) => document.querySelectorAll('.re-mine-row').length === want, n, { timeout: 10000 },
	);
	/* Counted, never assumed to be zero: the game cancelled back in block 4 is
	   already sitting in the passees, so the delete below has to be read as a
	   delta or it measures that one instead. */
	const pastCount = async () => {
		const link = page.locator('.re-mine .re-link');
		if (await link.count() === 0) return 0;
		return Number((await link.innerText()).match(/\((\d+)\)/)?.[1] ?? 0);
	};

	await postGame();
	await page.waitForSelector('.re-mine-row', { timeout: 10000 });
	check(await page.locator('.re-mine-row').count() === 1, 'la partie posee apparait dans Mes parties');
	check(
		(await page.locator('.re-mine-cap').innerText()).includes(`1 / ${MAX_ACTIVE}`),
		'le compteur dit combien de parties sont en ligne',
	);
	check(
		await page.locator('.re-mine-row .re-btn--danger', { hasText: 'Supprimer' }).count() === 1,
		'sans inscrit, le bouton propose de supprimer pour de bon',
	);

	await postGame();
	await postGame();
	check(await page.locator('.re-mine-row').count() === MAX_ACTIVE, 'les trois parties sont listees');

	await page.locator('.re-bar .re-btn', { hasText: 'Poser une partie' }).click();
	await page.waitForSelector('.re-form');
	await clickMap(0.5, 0.5);
	await field('Ton prénom').locator('input').fill('Raph');
	await page.locator('.re-form button[type="submit"]').scrollIntoViewIfNeeded();
	await page.locator('.re-form button[type="submit"]').click();
	await page.waitForSelector('.re-form .re-error', { timeout: 10000 });
	check(
		(await page.locator('.re-form .re-error').innerText()).includes('Mes parties'),
		'la quatrieme est refusee, et le refus dit ou aller liberer la place',
	);
	await page.locator('.re-form .re-btn--ghost').click();

	// Rendre la place tout de suite est tout le changement : avant, c etait demain.
	const pastBefore = await pastCount();
	await page.locator('.re-mine-row .re-btn--danger').first().click();
	await mineRows(MAX_ACTIVE - 1);
	check((await page.locator('.re-mine-cap').innerText()).includes(`2 / ${MAX_ACTIVE}`), 'supprimer redescend le compteur');
	check(await pastCount() === pastBefore, 'une partie sans inscrit part pour de bon, pas dans les passees');
	await postGame();
	check(await page.locator('.re-mine-row').count() === MAX_ACTIVE, 'et la place liberee laisse en reposer une');

	// Un inscrit change la regle : on annule, le lien doit rester pour le prevenir.
	const joined = backend.state.events.find((e) => backend.state.secrets[e.id] && e.status === 'open');
	backend.state.signups[joined.id] = [{ player_id: uuid(555), player_name: 'Léa', seats: 1, role: 'any' }];
	joined.seats_taken += 1;
	await page.reload({ waitUntil: 'networkidle' });
	await page.waitForSelector('.re-mine-row', { timeout: 15000 });
	const cancelBtn = page.locator('.re-mine-row .re-btn--danger', { hasText: 'Annuler' });
	check(await cancelBtn.count() === 1, 'avec un inscrit, le bouton dit annuler et pas supprimer');
	check((await cancelBtn.innerText()).includes('1 inscrit'), 'et il dit combien de monde est concerne');
	await cancelBtn.click();
	await mineRows(MAX_ACTIVE - 1);
	check(await pastCount() === pastBefore + 1, 'la partie annulee quitte les parties en ligne');
	await page.locator('.re-mine .re-link').click();
	check(
		(await page.locator('.re-mine-row--off', { hasText: '1 inscrit' }).innerText()).includes('Annulée'),
		'mais elle reste consultable dans les parties passees',
	);

	// ---- 9. Modifier depuis la liste, sans repasser par la carte ----
	await page.locator('.re-mine-row:not(.re-mine-row--off) .re-btn--ghost', { hasText: 'Modifier' }).first().click();
	await page.waitForSelector('.re-form', { timeout: 10000 });
	check((await page.locator('.re-form h2').innerText()).includes('Modifier'), 'Modifier ouvre le formulaire d edition');
	check(await waitOnScreen('.re-form'), 'et le formulaire est amene dans la fenetre');
	await page.locator('.re-form label').filter({ hasText: 'Format' }).locator('select').selectOption('mini-tournoi');
	await page.locator('.re-form button[type="submit"]').click();
	await page.waitForSelector('.re-panel .re-ok--loud', { timeout: 10000 });
	check(
		await page.locator('.re-mine-row', { hasText: 'Mini-tournoi' }).count() === 1,
		'et la liste montre le nouveau format sans recharger',
	);

	// ---- 10. The last thing asked for wins, however late the answer before it ----
	await page.goto(`${BASE}/petanque-meet/`, { waitUntil: 'networkidle' });
	await page.waitForSelector('.re-item', { timeout: 15000 });
	await page.getByLabel('Quand').getByRole('button', { name: 'Tout' }).click();
	const lea = page.locator('.re-card', { hasText: 'Doublette' }).filter({ hasText: 'Artas' }).first();
	backend.state.slow[E_OTHER] = 1500;
	await lea.click();
	await page.locator('.re-card', { hasText: 'Triplette' }).first().click();
	await page.waitForSelector('.re-panel', { timeout: 10000 });
	await sleep(2000);
	check((await page.locator('.re-panel h2').innerText()).includes('Triplette'), 'une reponse tardive ne remplace pas la partie ouverte ensuite');
	await page.locator('.re-panel .re-close').click();
	await lea.click();
	await page.locator('.re-bar .re-btn', { hasText: 'Poser une partie' }).click();
	await page.waitForSelector('.re-form');
	await sleep(2000);
	check(await page.locator('.re-form').count() === 1 && await page.locator('.re-panel').count() === 0, 'ni le formulaire ouvert entre-temps');
	backend.state.slow = {};

	// ---- 11. A publish whose answer is lost, sent again: one game, not two ----
	const free = backend.state.events.find((e) => backend.state.secrets[e.id] && e.status === 'open');
	if (free) free.status = 'cancelled';
	const before = backend.state.events.length;
	await clickMap(0.3, 0.75);
	await field('Ton prénom').locator('input').fill('Raph');
	backend.state.loseNextCreate = true;
	await submit.scrollIntoViewIfNeeded();
	await submit.click();
	await page.waitForSelector('.re-form .re-error', { timeout: 10000 });
	await submit.click();
	await page.waitForSelector('.re-secret', { timeout: 10000 });
	check(backend.state.events.length === before + 1, 'publier deux fois apres une reponse perdue ne pose qu une partie');
	await page.locator('.re-panel .re-close').click();

	// ---- 12. The write went through, the list did not come back: said as done ----
	await lea.click();
	await page.waitForSelector('.re-join', { timeout: 10000 });
	await page.locator('.re-join label').filter({ hasText: 'Prénom' }).locator('input').fill('Raph');
	backend.state.refuseNextList = true;
	await page.locator('.re-join button[type="submit"]').click();
	await sleep(1500);
	check(await page.locator('.re-panel .re-ok--loud').count() === 1 && await page.locator('.re-error').count() === 0, 'une inscription faite ne se lit pas comme un echec quand la liste ne revient pas');

	// ---- 13. A signup answered late opens nothing over the game chosen meanwhile ----
	const triplette = page.locator('.re-card', { hasText: 'Triplette' }).first();
	await page.locator('.re-actions .re-btn', { hasText: 'désinscrire' }).click();
	await page.waitForSelector('.re-join', { timeout: 10000 });
	backend.state.slow = { join: 1500 };
	await page.locator('.re-join button[type="submit"]').click();
	await page.locator('.re-panel .re-close').click();
	await triplette.click();
	await page.waitForSelector('.re-panel', { timeout: 10000 });
	await sleep(3000);
	check((await page.locator('.re-panel h2').innerText()).includes('Triplette'), 'une inscription confirmee tard ne rouvre pas sa partie par-dessus une autre');
	check(await page.locator('.re-panel .re-ok--loud').count() === 0, 'et ne se dit pas sur la fiche de cette autre');

	// ---- 14. Nor does a shared link, once something else is open ----
	backend.state.slow = { my_events: 2500 };
	await page.goto(`${BASE}/petanque-meet/?e=${E_OTHER}`, { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('.re-item', { timeout: 15000 });
	await page.getByLabel('Quand').getByRole('button', { name: 'Tout' }).click();
	await triplette.click();
	await page.waitForSelector('.re-panel', { timeout: 10000 });
	await sleep(3500);
	check((await page.locator('.re-panel h2').innerText()).includes('Triplette'), 'le lien partage ne remplace pas la partie ouverte pendant le chargement');
	backend.state.slow = {};
	await page.goto(`${BASE}/petanque-meet/?e=${E_OTHER}`, { waitUntil: 'networkidle' });
	await page.waitForSelector('.re-panel', { timeout: 10000 });
	check((await page.locator('.re-panel h2').innerText()).includes('Doublette'), 'sinon il ouvre bien la sienne');

	// ---- 15. The moderation key leaves with the moderator ----
	await page.goto(`${BASE}/petanque-meet/moderation/`, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: "J'ai la clé d'administration" }).click();
	await page.locator('#mod-key').fill('la-cle');
	await page.getByRole('button', { name: 'Ouvrir' }).click();
	await page.getByRole('button', { name: 'Se déconnecter' }).click();
	const again = page.getByRole('button', { name: "J'ai la clé d'administration" });
	if (await again.count()) await again.click();
	check(await page.locator('#mod-key').inputValue() === '', 'la cle ne reste pas dans le champ apres la deconnexion');

	// ---- 16. One clock on the map and on the card, wherever the player is ----
	const far = await browser.newContext({ viewport: { width: 900, height: 700 }, serviceWorkers: 'block', timezoneId: 'America/Montreal' });
	await far.route('**/functions/v1/meetups', async (route) => {
		const r = backend.handle(JSON.parse(route.request().postData() || '{}'));
		await route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body) });
	});
	await far.route(/tile\.openstreetmap\.org/, (route) => route.abort());
	const abroad = await far.newPage();
	const event = backend.state.events.find((e) => e.id === E_FULL);
	await abroad.goto(`${BASE}/petanque-meet/?e=${E_FULL}`, { waitUntil: 'networkidle' });
	await abroad.waitForSelector('.re-panel', { timeout: 10000 });
	const paris = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(event.starts_at));
	const want = `${paris({ weekday: 'short' })} ${paris({ hour: '2-digit', minute: '2-digit' })}`;
	const boards = await abroad.locator('.re-cp--game b').allInnerTexts();
	check((await abroad.locator('.re-panel').innerText()).includes(paris({ hour: '2-digit', minute: '2-digit' })), 'de Montreal, la fiche dit l heure de Paris');
	check(boards.includes(want), `et la carte la meme (${want}, lu : ${boards.join(', ')})`);
	await far.close();
} catch (e) {
	// With the stack: a thrown step has no check line, so without it the failure
	// names an action that appears five times in this file.
	fail.push(`EXCEPTION ${e.stack ?? e.message}`);
} finally {
	await browser.close();
	server.stop();
}

console.log(fail.length ? `\n${fail.length} echec(s):\n- ${fail.join('\n- ')}` : '\nTout est vert.');
process.exit(fail.length ? 1 : 0);
