// How many Pétanque Game players got to each league level, per format, from Umami's cup_end (cup, players, won): cup 0
// to 27, level = cup div 4, metal = cup mod 4, and a cup opens by winning the one before (Core/Leagues.cs) or, from
// 1.0.41, by taking the next level at once after a clear win (cup_skip: cup, the one won; take, yes or no): the cups from
// the one after it to the level's last are then passed over, unwon.
// Nothing tells one player from another there, so each count is a pair of bounds:
//  - most: a player past cup s won or passed over every cup from 0 to s, so there are no more of them than the wins and
//    the skips of the least passed one;
//  - least: the different phones (model, system's major version) among those wins and skips.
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

/** The most players who can be past cup `gate`: no more than passed it or a later one, nor than ever passed any cup up
 *  to it. `passed`: per cup, its wins and the skips over it. */
export function mostPast(passed, gate, ever = passed) {
	return Math.min(sum(passed.slice(gate)), ...ever.slice(0, gate + 1));
}

/** Each cup's wins and the skips over it. `skips`: per cup won, how many then took the next level at once. */
function passedOf(wins, skips) {
	const passed = [...wins];
	skips.forEach((n, cup) => {
		for (let c = cup + 1; c <= GATES[Math.floor(cup / 4)]; c++) passed[c] += n;
	});
	return passed;
}

/**
 * api: { values(event, property, startAt, endAt, filters) → Count[], events(event, startAt, endAt, filters, page, pageSize)
 * → { data, count } }. Per format, the wins of each cup, `passed` with the skips over it and, for each gate, the bounds
 * of the players past it. `phones`:
 * the new phones of the period (onboarding, step launch, sent since 1.0.14), null when not read. `partial`: the lower
 * bounds come from a part of the wins.
 */
export async function leagueFigures(api, site, now, days, { until = Infinity, clock = Date.now } = {}) {
	const endAt = now.getTime(), first = parisMidnight(LEAGUES_FROM);
	const startAt = days ? Math.max(first, endAt - days * DAY) : first;
	const all = startAt === first;
	const errors = [];
	const tally = (from, event = 'cup_end', yes = 'won') => LEAGUE_FORMATS.map((f) => api.values(event, 'cup', from, endAt, filtersOf(`1.eq.${yes}.yes`, `1.eq.players.${f}`)));
	const perCup = (counts) => {
		const list = Array(CUPS).fill(0);
		for (const { key, count } of counts) if (/^\d+$/.test(key) && Number(key) < CUPS) list[Number(key)] += count;
		return list;
	};
	// One question while nobody skips (before 1.0.41). Without the skips `most` is too low: their failure is the whole
	// reading's, and the last good one stays on the card.
	const readSkips = async () => {
		const yes = (await api.values('cup_skip', 'take', first, endAt, filtersOf())).find((x) => x.key === 'yes')?.count ?? 0;
		if (!yes) return [];
		if (clock() > until) throw new Error('out of time before the skips');
		const lists = (await Promise.all([...tally(startAt, 'cup_skip', 'take'), ...(all ? [] : tally(first, 'cup_skip', 'take'))])).map(perCup);
		if (sum(lists.slice(-LEAGUE_FORMATS.length).flat()) > yes) throw new Error('Umami did not filter by property');
		return lists;
	};
	const [skips, steps, results, ...tallies] = await Promise.all([
		readSkips(),
		api.values('onboarding', 'step', startAt, endAt, filtersOf()).catch((e) => void errors.push(`onboarding: ${why(e)}`)),
		api.values('cup_end', 'won', startAt, endAt, filtersOf()),
		...tally(startAt), ...(all ? [] : tally(first)),
	]);
	const lists = tallies.map(perCup);
	const winsOf = lists.slice(0, LEAGUE_FORMATS.length), everOf = all ? winsOf : lists.slice(LEAGUE_FORMATS.length);
	// An Umami before 3.3 ignores the property filters: every format would then show every cup played.
	const won = results.find((r) => r.key === 'yes')?.count ?? 0;
	if (sum(winsOf.flat()) > won) throw new Error('Umami did not filter by property');

	const formats = await Promise.all(LEAGUE_FORMATS.map(async (players, i) => {
		const wins = winsOf[i], skip = skips[i] ?? Array(CUPS).fill(0);
		const passed = passedOf(wins, skip), ever = passedOf(everOf[i], (all ? skips[i] : skips[LEAGUE_FORMATS.length + i]) ?? []);
		const least = GATES.map(() => 0);
		const phones = new Set();
		let partial = false;
		const see = async (event, yes, cups) => {
			try {
				for (let page = 1; cups.length; page++) {
					if (page > PHONE_PAGES || clock() > until) {
						partial = true;
						break;
					}
					const body = await api.events(event, startAt, endAt, filtersOf(`1.eq.${yes}.yes`, `1.eq.players.${players}`, `1.eq.cup.${cups.join(',')}`), page, PHONE_PAGE);
					const list = Array.isArray(body?.data) ? body.data : [];
					for (const e of list) {
						const phone = phoneOf(e);
						if (phone) phones.add(phone);
					}
					if (list.length < PHONE_PAGE || page * PHONE_PAGE >= Number(body.count)) break;
				}
			} catch (e) {
				partial = true;
				errors.push(`${event} (${players}, ${cups[0]}): ${why(e)}`);
			}
		};
		const cupsFrom = (first, end, counts) => Array.from({ length: end - first }, (_, k) => first + k).filter((c) => counts[c] > 0);
		// From the last cup down: a phone seen past a gate is past every gate below. A skip from a level's cup passes its gate.
		for (let g = GATES.length - 1; g >= 0; g--) {
			await see('cup_end', 'won', cupsFrom(GATES[g], GATES[g + 1] ?? CUPS, wins));
			await see('cup_skip', 'take', cupsFrom(Math.max(0, GATES[g] - 3), GATES[g], skip));
			least[g] = phones.size;
		}
		// A win sent without a network is lost: the phones seen can then pass the wins of an earlier cup.
		const most = GATES.map((gate, g) => Math.max(least[g], mostPast(passed, gate, ever)));
		return { players, wins, passed, least, most, partial };
	}));
	return {
		generatedAt: now.toISOString(), id: String(site.id), days, from: new Date(startAt).toISOString(), all,
		phones: steps ? steps.find((s) => s.key === 'launch')?.count ?? 0 : null,
		formats, errors,
	};
}
