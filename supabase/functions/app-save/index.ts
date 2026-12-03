// app-save — the ONLY access path to app_saves and app_grants (service_role, bypasses RLS). A studio
// app keeps a signed-in player's progress here: one JSON copy per (account, app). The
// account is the Supabase Auth session (Google or Apple) sent as the Authorization
// bearer, the same account as Pétanque Meet and the site. The handler is _shared/appSave.ts.
//
// Actions (POST { action, ... }):
//   get    { app, device?, seq? }  -> { data, version }  (data null, version 0: nothing saved yet). Dragon's Gems
//                                  also gets { coins, hearts } (its ledger's totals) and landed: whether the write
//                                  `seq` of `device` reached the server (asked while that write's answer is lost).
//   put    { app, data, base, device?, seq? }
//                               -> { version }  written over the version `base` the copy came from (0 = none
//                                  yet); 409 { data, version } (Dragon's Gems: + coins, hearts) when the cloud
//                                  moved since: the app merges and puts again. Dragon's Gems' copy is bounded
//                                  first (boundDragonsGems) and its phone's seq kept in app_saves.writes.
//   grant  { app, device?, grants: [{ id, product?, coins? }] }   (Dragon's Gems only, 50 at most)
//                               -> { taken, refused, coins, hearts }  the purchase ledger (_shared/grants.ts sets
//                                  what each id is worth; app_grant() inserts each once, a store order for one
//                                  account only). taken: this account's after the call; refused: the rest.
//   delete_account { apple_code?, apple_client? }
//                               -> { ok, apple }  the whole studio account (_shared/account.ts); an account
//                                  that signed in with Apple sends a fresh code to revoke Apple's grant
//
// Deploy:  supabase functions deploy app-save, after the migration 20261203120000_app_grants.sql

import { createClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { deleteAccount } from '../_shared/account.ts';
import { appleOf } from '../_shared/apple.ts';
import { appSaveHandler } from '../_shared/appSave.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

/** The signed-in account, or null. The anon key is a JWT too, with no user in it. */
async function authUid(req: Request): Promise<string | null> {
	const h = req.headers.get('Authorization') ?? '';
	const jwt = h.startsWith('Bearer ') ? h.slice(7) : '';
	if (!jwt) return null;
	const { data } = await db.auth.getUser(jwt);
	return data.user?.id ?? null;
}

Deno.serve(appSaveHandler({
	db,
	authUid,
	deleteAccount: (uid, body) => deleteAccount(db, uid, appleOf(body)),
}));
