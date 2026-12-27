// Deleting a studio account: what the player typed goes before the account does. A step the database refuses keeps the account,
// so the player can ask again; deleted all the same, their name or number stayed for good, with nobody left to ask.
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { deleteAccount } from './account.ts';

/** A database that refuses one step, « delete meetup_signups » say; what it was asked, in order. */
function fake(refuses: string | null) {
	const asked: string[] = [];
	const answer = (what: string) => {
		asked.push(what);
		return { data: [], error: what === refuses ? { message: 'refused' } : null };
	};
	const db = {
		from: (table: string) => {
			let verb = '';
			const q: Record<string, unknown> = {};
			for (const v of ['select', 'update', 'delete']) q[v] = () => (verb = v, q);
			q.eq = () => q;
			q.then = (done: (r: unknown) => unknown) => Promise.resolve(answer(`${verb} ${table}`)).then(done);
			return q;
		},
		auth: { admin: { deleteUser: () => Promise.resolve(answer('delete user')) } },
	};
	return { asked, db: db as unknown as Parameters<typeof deleteAccount>[0] };
}

Deno.test('every step, the account last', async () => {
	const { asked, db } = fake(null);
	assertEquals(await deleteAccount(db, 'u1'), null);
	assertEquals(asked.at(-1), 'delete user');
	assertEquals(asked.filter((a) => a.startsWith('delete meetup')).length, 10);
});

for (const step of ['update meetup_events', 'delete meetup_signups', 'delete meetup_reports', 'select meetup_tournaments', 'delete meetup_tournaments',
	'delete meetup_tournament_reports', 'delete meetup_tournament_follows', 'delete meetup_partner_searches', 'delete meetup_partner_contacts',
	'delete meetup_partner_contact_quota', 'delete meetup_partner_reports', 'delete meetup_tournament_claims']) {
	Deno.test(`refused « ${step} »: the account stays, to be asked again`, async () => {
		const { asked, db } = fake(step);
		await assertRejects(() => deleteAccount(db, 'u1'));
		assertEquals(asked.includes('delete user'), false);
	});
}
