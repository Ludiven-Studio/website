// Deleting a studio account. One Supabase Auth user signs in to Pétanque Meet, the site
// and the apps, so deleting it from any of them erases every app's data, then the user.
// app_saves goes with the user (on delete cascade).

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { revokeApple } from './apple.ts';
import { dropPosters } from './posters.ts';

/** Apple requires it in the apps. Open games are cancelled, not deleted, so signed-up
 *  players still learn they are off. A ban outlives the account: meetup_bans keeps only
 *  the id, which is no personal data on its own.
 *  Every step the database refuses throws and keeps the account, so the player can ask again: deleted all the
 *  same, a name or a number they typed stayed for good. Each step is safe to run again. Posters are best effort.
 *  An account that signed in with Apple brings a fresh code from the phone (apple.ts): Apple's grant
 *  is revoked last, the code serving once, best effort too, so a failure there never keeps an account the player deleted.
 *  Returns whether Apple's grant was revoked (null: nothing to revoke). */
export async function deleteAccount(
	db: SupabaseClient, uid: string, apple: { code: string; clientId: string } | null = null,
): Promise<boolean | null> {
	const must = async <T>(step: PromiseLike<{ data: T; error: unknown }>): Promise<T> => {
		const { data, error } = await step;
		if (error) throw error;
		return data;
	};
	const nowIso = new Date().toISOString();
	await must(db.from('meetup_events').update({ status: 'cancelled', hidden: true, updated_at: nowIso })
		.eq('organizer_id', uid).eq('status', 'open'));
	await must(db.from('meetup_events').update({ organizer_name: 'Compte supprimé' }).eq('organizer_id', uid));
	await must(db.from('meetup_signups').delete().eq('player_id', uid));
	await must(db.from('meetup_reports').delete().eq('reporter_id', uid));
	// Tournaments have no signups to warn: they go, posters with them.
	const tours = await must(db.from('meetup_tournaments').select('poster_path').eq('organizer_id', uid));
	await dropPosters(db, (tours ?? []).map((t) => t.poster_path as string | null));
	await must(db.from('meetup_tournaments').delete().eq('organizer_id', uid));
	await must(db.from('meetup_tournament_reports').delete().eq('reporter_id', uid));
	await must(db.from('meetup_tournament_follows').delete().eq('player_id', uid));
	// A partner search holds the number its author typed; contacts and reports go with it (cascade).
	await must(db.from('meetup_partner_searches').delete().eq('player_id', uid));
	await must(db.from('meetup_partner_contacts').delete().eq('player_id', uid));
	await must(db.from('meetup_partner_contact_quota').delete().eq('player_id', uid));
	await must(db.from('meetup_partner_reports').delete().eq('reporter_id', uid));
	// A claim holds the name and phone the claimer typed, and no foreign key removes it.
	await must(db.from('meetup_tournament_claims').delete().eq('player_id', uid));
	let revoked: boolean | null = null;
	if (apple) {
		try {
			await revokeApple(apple.code, apple.clientId);
			revoked = true;
		} catch (e) {
			console.error('apple revoke', apple.clientId, e instanceof Error ? e.message : e);
			revoked = false;
		}
	}
	const { error } = await db.auth.admin.deleteUser(uid);
	if (error) throw error;
	return revoked;
}
