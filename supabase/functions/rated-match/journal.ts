// Reads rated-match's journal (_shared/ratedJournal.ts) beside the server, never writing it: what each phone said of a
// match and how it was ruled, to answer a player's claim; or who left before the end in the last hours. It shows Unity
// player ids: run it only on Raphaël's typed word, in the container, as
//   docker compose exec rated-match deno run --allow-read=/data --allow-env /app/rated-match/journal.ts session <session>
//   docker compose exec rated-match deno run --allow-read=/data --allow-env /app/rated-match/journal.ts deserters [hours]

import { Journal, KEEP_MS } from '../_shared/ratedJournal.ts';

const [what, arg] = Deno.args;
const journal = new Journal(Deno.env.get('RATED_JOURNAL') || '/data/rated-journal.sqlite', true);
const time = (at: number) => new Date(at).toISOString().replace('T', ' ').slice(0, 19);
if (what === 'session' && arg) {
	for (const e of journal.session(arg, Date.now())) console.log(time(e.at), e.kind.padEnd(10), e.player ?? '-', JSON.stringify(e.data));
} else if (what === 'deserters') {
	const hours = Math.min(Number(arg) || KEEP_MS / 3600_000, KEEP_MS / 3600_000);
	for (const d of journal.deserters(Date.now() - hours * 3600_000)) console.log(d.abandons, d.player, 'last', time(d.last));
} else {
	console.log('usage: journal.ts session <session> | deserters [hours, 72 at most]');
	Deno.exitCode = 2;
}
journal.close();
