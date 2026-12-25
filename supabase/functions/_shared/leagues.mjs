// How many Pétanque Game players got to each league level, per format, from Umami's cup_end (cup, players, won): cup 0
// to 27, level = cup div 4, metal = cup mod 4, and a cup opens only by winning the one before (Core/Leagues.cs).
// Nothing tells one player from another there, so each count is a pair of bounds:
//  - most: a player past cup s won every cup from 0 to s, so there are no more of them than wins of the least won one;
//  - least: the different phones (model, system's major version) among those wins.
// Umami's sessions are not used: hits without an IP are merged, a new network or month makes a new one. Language and
// screen sit on the session, so they would split one phone in two. Only counts leave this module, never a phone.
import { parisMidnight } from './campaigns.mjs';

export const LEAGUES_KEY = 'leagues:';
export const LEAGUES_CACHE_MINUTES = 60;
/** The first public version that sends events: 1.0.8, on both stores that day. */
export const LEAGUES_FROM = '2026-11-11';
/** The periods, in days; 0 is everything since LEAGUES_FROM. */
export const LEAGUE_PERIODS = [0, 28, 7];
export const LEAGUE_FORMATS = [1, 2, 3];
export const CUPS = 28;
/** The last cup before each level from Amateur on, then the last cup of all: who won it got there. */
export const GATES = [3, 7, 11, 15, 19, 23, 27];
export const PHONE_PAGE = 100;
/** At most this many pages of wins between two gates: a part read gives a lower bound that still holds. */
export const PHONE_PAGES = 10;

const HOST = 'com.ludivenstudio.petanquegame';
const DAY = 86_400_000;
const sum = (list) => list.reduce((n, x) => n + x, 0);
const why = (e) => String(e?.message ?? e).slice(0, 160);

/** Whether an Umami website is Pétanque Game's, the only app with this ladder. */
export const hasLeagues = (site) => String(site?.domain ?? '').toLowerCase().replace(/\.(dev|beta)$/, '') === HOST || /p[eé]tanque ?game/i.test(site?.name ?? '');

/** Umami's filters on the event's own properties, ANDed: the store build, and what the read asks. */
function filtersOf(...asked) {
	const all = ['1.eq.build.release', '1.dnc.app_version.-beta', ...asked];
	return { hostname: HOST, ...Object.fromEntries(all.map((f, i) => [`epf${i}`, f])) };
}

/** One win's phone, as a key that stays in memory; null when the event does not say its model. */
export function phoneOf(event) {
	const props = {};
	for (const p of Array.isArray(event?.eventProperties) ? event.eventProperties : []) if (typeof p?.dataKey === 'string') props[p.dataKey] = p.stringValue ?? p.numberValue ?? p.value;
	const model = String(props.device_model ?? '').trim().toLowerCase();
	return model ? `${model}|${String(props.os_version ?? '').split('.')[0]}` : null;
}

/** The most players who can have won cup `gate` or a later one: no more than those wins, nor than the wins `ever` of
 *  any cup up to it, since whoever is past a cup won it and all those before. */
export function mostPast(wins, gate, ever = wins) {
	return Math.min(sum(wins.slice(gate)), ...ever.slice(0, gate + 1));
}

/**
 * api: { values(event, property, startAt, endAt, filters) → Count[], events(event, startAt, endAt, filters, page, pageSize)
 * → { data, count } }. Per format, the wins of each cup and, for each gate, the bounds of the players past it. `phones`:
 * the new phones of the period (onboarding, step launch, sent since 1.0.14), null when not read. `partial`: the lower
 * bounds come from a part of the wins.
 */
export async function leagueFigures(api, site, now, days, { until = Infinity, clock = Date.now } = {}) {
	const endAt = now.getTime(), first = parisMidnight(LEAGUES_FROM);
	const startAt = days ? Math.max(first, endAt - days * DAY) : first;
	const all = startAt === first;
	const errors = [];
	const tally = (from) => LEAGUE_FORMATS.map((f) => api.values('cup_end', 'cup', from, endAt, filtersOf('1.eq.won.yes', `1.eq.players.${f}`)));
	const [steps, results, ...tallies] = await Promise.all([
		api.values('onboarding', 'step', startAt, endAt, filtersOf()).catch((e) => void errors.push(`onboarding: ${why(e)}`)),
		api.values('cup_end', 'won', startAt, endAt, filtersOf()),
		...tally(startAt), ...(all ? [] : tally(first)),
	]);
	const lists = tallies.map((counts) => {
		const wins = Array(CUPS).fill(0);
		for (const { key, count } of counts) if (/^\d+$/.test(key) && Number(key) < CUPS) wins[Number(key)] += count;
		return wins;
	});
	const winsOf = lists.slice(0, LEAGUE_FORMATS.length), everOf = all ? winsOf : lists.slice(LEAGUE_FORMATS.length);
	// An Umami before 3.3 ignores the property filters: every format would then show every cup played.
	const won = results.find((r) => r.key === 'yes')?.count ?? 0;
	if (sum(winsOf.flat()) > won) throw new Error('Umami did not filter by property');

	const formats = await Promise.all(LEAGUE_FORMATS.map(async (players, i) => {
		const wins = winsOf[i];
		const least = GATES.map(() => 0);
		const phones = new Set();
		let partial = false;
		// From the last cup down: a phone seen past a gate is past every gate below.
		for (let g = GATES.length - 1; g >= 0; g--) {
			const cups = Array.from({ length: (GATES[g + 1] ?? CUPS) - GATES[g] }, (_, k) => GATES[g] + k).filter((c) => wins[c] > 0);
			try {
				for (let page = 1; cups.length; page++) {
					if (page > PHONE_PAGES || clock() > until) {
						partial = true;
						break;
					}
					const body = await api.events('cup_end', startAt, endAt, filtersOf('1.eq.won.yes', `1.eq.players.${players}`, `1.eq.cup.${cups.join(',')}`), page, PHONE_PAGE);
					const list = Array.isArray(body?.data) ? body.data : [];
					for (const e of list) {
						const phone = phoneOf(e);
						if (phone) phones.add(phone);
					}
					if (list.length < PHONE_PAGE || page * PHONE_PAGE >= Number(body.count)) break;
				}
			} catch (e) {
				partial = true;
				errors.push(`cup_end (${players}, ${cups[0]}): ${why(e)}`);
			}
			least[g] = phones.size;
		}
		// A win sent without a network is lost: the phones seen can then pass the wins of an earlier cup.
		const most = GATES.map((gate, g) => Math.max(least[g], mostPast(wins, gate, everOf[i])));
		return { players, wins, least, most, partial };
	}));
	return {
		generatedAt: now.toISOString(), id: String(site.id), days, from: new Date(startAt).toISOString(), all,
		phones: steps ? steps.find((s) => s.key === 'launch')?.count ?? 0 : null,
		formats, errors,
	};
}
