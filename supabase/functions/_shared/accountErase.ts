// Pétanque Game's account deletion finished by the server (migrations/20261218120000_account_erase.sql; Raphaël, 17/12:
// « ok suppression serveur »). rated-match's « forget » files the request; its sweep then deletes, through Unity's Admin
// APIs and the service account, what Unity keeps of the player, should the phone stop before its own steps:
//   boards   every live ranking line (Leaderboards, role « Leaderboards Admin »)
//   saves    the cloud save, its four kinds of items (Cloud Save, role « Cloud Save Editor »)
//   tables   what our own tables keep (SQL: rated-match's, async-game's, the shooting prizes)
//   account  the Authentication account, last (role « Authentication Editor »)
// Unity Friends has no admin API (checked on 17/12): a phone stopped before its own Friends step leaves its links under
// a deleted player id, with no name. A finished ranking archive keeps its lines: Unity offers no per-player delete there.

/** The first try comes this long after the request: the phone's own steps take seconds and go first. */
export const ERASE_DELAY_S = 15 * 60;
/** Deletions run by the cron's sweep, and by a phone's call (kept short: that call waits for it). */
export const ERASE_PER_SWEEP = 3, ERASE_PER_CALL = 1;

export type EraseStep = 'boards' | 'saves' | 'tables' | 'account';
export const ERASE_STEPS: readonly EraseStep[] = ['boards', 'saves', 'tables', 'account'];

const ADMIN = 'https://services.api.unity.com';
const SAVE_KINDS = ['items', 'public/items', 'protected/items', 'private/items'];

/** Unity's Admin calls of a step, in order (the docs' deleteLeaderboardPlayerScoreAllLiveLeaderboards, the four
 *  delete*Items of Cloud Save, DeletePlayer); none for the tables, done in SQL. */
export function eraseCalls(step: EraseStep, project: string, environment: string, player: string): string[] {
	const p = encodeURIComponent(project), e = encodeURIComponent(environment), id = encodeURIComponent(player);
	switch (step) {
		case 'boards':
			return [`${ADMIN}/leaderboards/v1/projects/${p}/environments/${e}/leaderboards/scores/players/${id}/purge`];
		case 'saves':
			return SAVE_KINDS.map((k) => `${ADMIN}/cloud-save/v1/data/projects/${p}/environments/${e}/players/${id}/${k}`);
		case 'account':
			return [`${ADMIN}/player-identity/v1/projects/${p}/users/${id}`];
		case 'tables':
			return [];
	}
}

/** Whether Unity's answer leaves nothing there: deleted, or nothing to delete (the phone's own steps went first). */
export const erasedBy = (status: number): boolean => (status >= 200 && status < 300) || status === 404;

/** The steps still to run, in order: the account always last. */
export const stepsLeft = (done: readonly string[]): EraseStep[] => ERASE_STEPS.filter((s) => !done.includes(s));

/** The service account as the Admin APIs take it, with no token exchange. */
export const adminAuth = (keyId: string, secret: string): string => 'Basic ' + btoa(`${keyId}:${secret}`);

/** Compares a caller's key with ours in constant time; an empty key matches nothing. */
export function sameSecret(a: string, b: string): boolean {
	if (a.length === 0 || a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

/** Runs the steps left of one deletion in order, until one fails: `run` does a step (true once done), `mark` records it
 *  (true once all four are). Returns whether the deletion is finished. A failure waits for the next try. */
export async function eraseOne(done: readonly string[], run: (step: EraseStep) => Promise<boolean>,
	mark: (step: EraseStep) => Promise<boolean>): Promise<boolean> {
	let finished = false;
	for (const step of stepsLeft(done)) {
		let ok = false;
		try {
			ok = await run(step);
		} catch (e) {
			console.warn('erase', step, e instanceof Error ? e.message : e);
		}
		if (!ok) return false;
		finished = await mark(step);
	}
	return finished;
}
