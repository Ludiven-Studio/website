// Starts, wins and losses per level over the last FUNNEL_DAYS days, per world, from Umami's level_start and
// level_end (mode, level, result: Dragon's Gems). Umami 3.3 and later filter event-data values on another property
// (epf<n>=<type>.<operator>.<property>.<value>); an older one ignores it, which the sums below catch.

export const FUNNEL_DAYS = 28;
/** A mode is read level by level from this many starts; fewer is noise. */
export const FUNNEL_MIN_STARTS = 20;
/** At most this many modes are read, the most played first: 1 + 3 calls each. */
export const FUNNEL_MAX_MODES = 8;
/** Umami gives at most this many values of a property: a world with more levels played is cut. */
export const VALUES_LIMIT = 100;

const DAY = 86_400_000;
const LEVEL = /^\d+$/;
const eq = (property, value) => `1.eq.${property}.${value}`;
const sum = (counts) => counts.reduce((n, c) => n + c.count, 0);
const fail = (errors, what, e) => {
	errors.push(`${what}: ${String(e?.message ?? e).slice(0, 160)}`);
	return null;
};

/** The highest level won per land, as app_open sends it (max_mode, max_level): one count per launch, so a player
 *  counts once each time they open the app. Lands with no numbered level are left out; [] before the app sends it. */
async function readReach(read, errors) {
	const modes = await read('app_open.max_mode', 'app_open', 'max_mode');
	if (!modes) return null;
	const seen = modes.filter((m) => m.count > 0).sort((a, b) => b.count - a.count).slice(0, FUNNEL_MAX_MODES);
	const levels = await Promise.all(seen.map((m) => read(`app_open.max_level (${m.key})`, 'app_open', 'max_level', { epf0: eq('max_mode', m.key) })));
	const lands = seen.flatMap((m, i) => {
		const l = levels[i];
		if (!l) return [];
		if (sum(l) > m.count) {
			errors.push(`app_open.max_level (${m.key}): ${sum(l)} lancements lus pour ${m.count}, filtre par monde ignoré (Umami avant 3.3 ?)`);
			return [];
		}
		const numbered = l.filter((c) => LEVEL.test(c.key)).map((c) => ({ level: Number(c.key), count: c.count })).sort((a, b) => a.level - b.level);
		return numbered.length ? [{ mode: m.key, opens: m.count, partial: l.length >= VALUES_LIMIT, levels: numbered }] : [];
	});
	return lands.sort((a, b) => (b.mode === 'map') - (a.mode === 'map') || b.opens - a.opens);
}

/** Visits by the levels finished in them (visit_end.run_levels); [] before the app sends it. */
async function readVisits(read) {
	const runs = await read('visit_end.run_levels', 'visit_end', 'run_levels');
	if (!runs) return null;
	return runs.filter((c) => LEVEL.test(c.key) && c.count > 0).map((c) => ({ levels: Number(c.key), count: c.count })).sort((a, b) => a.levels - b.levels);
}

/** Each world's levels, numbered ones only (a daily's « easy », the summit are not levels of a path). Null when the
 *  app sent no level_start. */
export async function levelFunnel(values, now, errors) {
	const endAt = now.getTime();
	const startAt = endAt - FUNNEL_DAYS * DAY;
	const read = (what, event, property, filters) =>
		Promise.resolve().then(() => values(event, property, startAt, endAt, filters)).catch((e) => fail(errors, what, e));

	const modes = await read('level_start.mode', 'level_start', 'mode');
	if (!modes || !modes.some((m) => m.count > 0)) return null;
	const extra = Promise.all([readReach(read, errors), readVisits(read)]).then(([reach, visits]) => ({ reach, visits }));
	const played = modes.filter((m) => m.count >= FUNNEL_MIN_STARTS).sort((a, b) => b.count - a.count).slice(0, FUNNEL_MAX_MODES);
	const starts = await Promise.all(played.map((m) => read(`level_start.level (${m.key})`, 'level_start', 'level', { epf0: eq('mode', m.key) })));

	const kept = [];
	played.forEach((m, i) => {
		const s = starts[i];
		if (!s) return;
		// More starts than the mode has: the filter was ignored, and the levels mix every mode.
		if (sum(s) > m.count) {
			errors.push(`level_start.level (${m.key}): ${sum(s)} débuts lus pour ${m.count}, filtre par mode ignoré (Umami avant 3.3 ?)`);
			return;
		}
		const numbered = s.filter((c) => LEVEL.test(c.key));
		if (sum(numbered) < 0.8 * sum(s)) return;
		kept.push({ mode: m.key, starts: numbered, partial: s.length >= VALUES_LIMIT });
	});
	if (!kept.length) return { days: FUNNEL_DAYS, worlds: [], ...(await extra) };

	const ends = await Promise.all(kept.flatMap((w) => ['won', 'lost'].map((result) =>
		read(`level_end.level (${w.mode}, ${result})`, 'level_end', 'level', { epf0: eq('mode', w.mode), epf1: eq('result', result) }))));

	const worlds = kept.map((w, i) => {
		const won = ends[2 * i], lost = ends[2 * i + 1];
		const rows = new Map();
		const row = (key) => {
			const r = rows.get(key) ?? { level: Number(key), starts: 0, won: 0, lost: 0 };
			rows.set(key, r);
			return r;
		};
		for (const c of w.starts) row(c.key).starts += c.count;
		for (const c of won ?? []) if (LEVEL.test(c.key)) row(c.key).won += c.count;
		for (const c of lost ?? []) if (LEVEL.test(c.key)) row(c.key).lost += c.count;
		return {
			mode: w.mode,
			starts: sum(w.starts),
			partial: w.partial || (won?.length ?? 0) >= VALUES_LIMIT || (lost?.length ?? 0) >= VALUES_LIMIT,
			// A failed read of the results leaves the starts; the page then says the results were not read.
			ends: !!won && !!lost,
			levels: [...rows.values()].sort((a, b) => a.level - b.level),
		};
	});
	// The main path first, then by starts.
	worlds.sort((a, b) => (b.mode === 'map') - (a.mode === 'map') || b.starts - a.starts);
	return { days: FUNNEL_DAYS, worlds, ...(await extra) };
}
