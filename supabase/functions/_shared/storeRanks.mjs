// The studio's apps in the stores' charts and searches, for /admin/classements/ (stats-admin's « ranks » action):
// - App Store charts: Apple's public chart feed (itunes.apple.com/<cc>/rss/…/limit=200/genre=<id>/json, no key),
//   free and grossing, per country and per genre the app itself is filed under. It lists 100 apps at most: below,
//   « hors top 100 ». No paid list: every app here is free, so none can be in it.
// - App Store search: the iTunes Search API, the position of each app in the first 200 answers. Its order is close
//   to the App Store's search, not the same (the app personalises it): approximate.
// - Google Play search: Play's public search page, in French for France, the apps in the order of its HTML (about
//   30). One page per word, read at most every RANKS_CACHE_MINUTES: approximate too.
// Every app found in an answer counts, so one search serves all of them. Plain JavaScript on fetch, so vitest runs it
// against fake stores and Deno serves it.

export const RANKS_KEY = 'ranks';
/** Three readings a day at most: the stores' charts move once a day or so, and Play's page is read by hand-made means. */
export const RANKS_CACHE_MINUTES = 8 * 60;
/** « Actualiser » reads again only after this long. */
export const RANKS_REFRESH_MIN_MINUTES = 2 * 60;
export const RANKS_HISTORY_DAYS = 90;

const CHARTS = 'https://itunes.apple.com';
const SEARCH = 'https://itunes.apple.com/search';
const LOOKUP = 'https://itunes.apple.com/lookup';
const PLAY = 'https://play.google.com/store/search';
/** A browser's User-Agent for Play's page, which answers a bare client with a lighter page. */
export const PLAY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const PARALLEL = 8;

/** The apps: `app` is the admin pages' key (src/lib/appColors.ts), `apple` the App Store id, `package` Google's. */
export const RANK_APPS = [
	{ app: 'petanque-game', name: 'Pétanque Game', apple: 6827514133, package: 'com.ludivenstudio.petanquegame' },
	{ app: 'petanque-scan', name: 'Pétanque Scan', apple: 6670211733, package: 'com.raphbenpro.petanquear' },
	{ app: 'petanque-meet', name: 'Pétanque Meet', apple: 6823583416, package: 'com.ludivenstudio.petanquemeet' },
	{ app: 'dragon-gems', name: "Dragon's Gems", apple: 6829283627, package: 'com.ludivenstudio.dragonsgems' },
	{ app: 'nino-rush', name: 'Nino Rush', apple: 6833866936, package: 'com.ludivenstudio.ninorush' },
];

/** The charts' countries: the store languages' main markets. */
export const CHART_COUNTRIES = ['fr', 'be', 'ch', 'es', 'it', 'de', 'us'];
export const CHART_LISTS = { free: 'topfreeapplications', grossing: 'topgrossingapplications' };

/** Apple's genre ids in French (the lookup names them in English); a genre not listed keeps Apple's name. */
export const GENRE_NAMES = {
	6014: 'Jeux', 7001: "Jeux d'action", 7002: "Jeux d'aventure", 7003: "Jeux d'arcade", 7012: 'Jeux de réflexion',
	7015: 'Jeux de simulation', 7016: 'Jeux de sport', 6004: 'Sport', 6002: 'Utilitaires', 6005: 'Réseaux sociaux',
};

/** The searched words, from each app's App Store keywords (docs/store.md of its repo) and its name's words, per
 *  country; `apps` says whose words they are (every app found is ranked all the same). Play is searched in France. */
export const RANK_WORDS = [
	{ country: 'fr', word: 'pétanque', apps: ['petanque-game', 'petanque-scan', 'petanque-meet'] },
	{ country: 'fr', word: 'jeu de boules', apps: ['petanque-game'] },
	{ country: 'fr', word: 'boules', apps: ['petanque-game', 'petanque-scan', 'petanque-meet'] },
	{ country: 'fr', word: 'boulodrome', apps: ['petanque-game', 'petanque-meet'] },
	{ country: 'fr', word: 'cochonnet', apps: ['petanque-game', 'petanque-scan'] },
	{ country: 'fr', word: 'doublette', apps: ['petanque-game', 'petanque-meet'] },
	{ country: 'fr', word: 'mesure pétanque', apps: ['petanque-scan'] },
	{ country: 'fr', word: 'concours pétanque', apps: ['petanque-meet'] },
	{ country: 'fr', word: 'tournoi pétanque', apps: ['petanque-meet'] },
	{ country: 'fr', word: 'match 3', apps: ['dragon-gems'] },
	{ country: 'fr', word: 'bijoux', apps: ['dragon-gems'] },
	{ country: 'fr', word: 'casse-tête', apps: ['dragon-gems', 'nino-rush'] },
	{ country: 'fr', word: 'jeu de plateforme', apps: ['nino-rush'] },
	{ country: 'fr', word: 'boule qui roule', apps: ['nino-rush'] },
	{ country: 'us', word: 'petanque', apps: ['petanque-game', 'petanque-scan', 'petanque-meet'] },
	{ country: 'us', word: 'bocce', apps: ['petanque-game', 'petanque-scan'] },
	{ country: 'us', word: 'match 3', apps: ['dragon-gems'] },
	{ country: 'us', word: 'rolling ball', apps: ['nino-rush'] },
	{ country: 'es', word: 'petanca', apps: ['petanque-game'] },
];
/** Apple asks for about 20 searches a minute: one every 3 s keeps under it with the lookup. */
export const SEARCH_GAP_MS = 3000;

/** Play's pages one at a time, a second apart. */
export const PLAY_GAP_MS = 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (e) => String(e?.message ?? e).slice(0, 80);

/** The ids of a chart feed's entries, in order. */
export function readChart(body) {
	const e = body?.feed?.entry;
	const list = Array.isArray(e) ? e : e ? [e] : [];
	return list.map((x) => Number(x?.id?.attributes?.['im:id'])).filter((n) => Number.isFinite(n) && n > 0);
}

/** The app ids of a Search API answer, in order. */
export const readSearch = (body) => (Array.isArray(body?.results) ? body.results.map((r) => Number(r?.trackId)).filter(Boolean) : []);

/** The packages of Play's search page, in the order they first appear. */
export function readPlaySearch(html) {
	const out = [];
	for (const m of String(html).matchAll(/\/store\/apps\/details\?id=([A-Za-z0-9._]+)/g)) if (!out.includes(m[1])) out.push(m[1]);
	return out;
}

/** Each app's genres as Apple files it (the lookup's genreIds), and their names. */
async function appleGenres(fetchFn) {
	const res = await fetchFn(`${LOOKUP}?id=${RANK_APPS.map((a) => a.apple).join(',')}&country=fr`);
	if (!res.ok) throw new Error(`lookup ${res.status}`);
	const body = await res.json();
	const out = new Map();
	for (const r of body?.results ?? []) {
		const ids = (r.genreIds ?? []).map(Number);
		const names = r.genres ?? [];
		out.set(Number(r.trackId), ids.map((id, i) => ({ id, name: GENRE_NAMES[id] ?? String(names[i] ?? id) })));
	}
	return out;
}

/** One reading: the charts, then Apple's searches, then Play's, and what could not be read. */
export async function storeRanks(fetchFn, now, { gapMs = SEARCH_GAP_MS, playGapMs = PLAY_GAP_MS } = {}) {
	const errors = [];
	const charts = [];
	const searches = [];
	let genres = new Map();
	try {
		genres = await appleGenres(fetchFn);
	} catch (e) {
		errors.push(`App Store, genres : ${short(e)}`);
	}
	const genreNames = new Map([...genres.values()].flat().map((g) => [g.id, g.name]));
	const feeds = [];
	for (const country of CHART_COUNTRIES)
		for (const [list, path] of Object.entries(CHART_LISTS))
			for (const genre of genreNames.keys()) feeds.push({ country, list, path, genre });
	// Three streams side by side, each gentle with its own store: the charts 8 at a time, Apple's searches 3 s apart,
	// Play's pages 1 s apart. One after the other they took 157 s, past an Edge Function's 150.
	const readCharts = async () => {
		for (let i = 0; i < feeds.length; i += PARALLEL) {
			await Promise.all(feeds.slice(i, i + PARALLEL).map(async (f) => {
				try {
					const res = await fetchFn(`${CHARTS}/${f.country}/rss/${f.path}/limit=200/genre=${f.genre}/json`);
					if (!res.ok) throw new Error(String(res.status));
					const ids = readChart(await res.json());
					for (const a of RANK_APPS) {
						if (!(genres.get(a.apple) ?? []).some((g) => g.id === f.genre)) continue;
						const at = ids.indexOf(a.apple);
						charts.push({ app: a.app, country: f.country, list: f.list, genre: f.genre, genreName: genreNames.get(f.genre), rank: at >= 0 ? at + 1 : null, depth: ids.length });
					}
				} catch (e) {
					errors.push(`App Store ${f.country}, ${f.list} ${genreNames.get(f.genre)} : ${short(e)}`);
				}
			}));
		}
	};
	const readApple = async () => {
		for (const [i, w] of RANK_WORDS.entries()) {
			if (i) await sleep(gapMs);
			try {
				const res = await fetchFn(`${SEARCH}?term=${encodeURIComponent(w.word)}&country=${w.country}&entity=software&limit=200`);
				if (!res.ok) throw new Error(String(res.status));
				const ids = readSearch(await res.json());
				for (const a of RANK_APPS) {
					const at = ids.indexOf(a.apple);
					if (at >= 0 || w.apps.includes(a.app)) searches.push({ app: a.app, store: 'appstore', country: w.country, word: w.word, rank: at >= 0 ? at + 1 : null, depth: ids.length });
				}
			} catch (e) {
				errors.push(`App Store, recherche « ${w.word} » (${w.country}) : ${short(e)}`);
			}
		}
	};
	const readPlay = async () => {
		for (const [i, w] of RANK_WORDS.filter((x) => x.country === 'fr').entries()) {
			if (i) await sleep(playGapMs);
			try {
				const res = await fetchFn(`${PLAY}?q=${encodeURIComponent(w.word)}&c=apps&hl=fr&gl=FR`, { headers: { 'User-Agent': PLAY_UA, 'Accept-Language': 'fr-FR,fr;q=0.9' } });
				if (!res.ok) throw new Error(String(res.status));
				const ids = readPlaySearch(await res.text());
				if (!ids.length) throw new Error('page illisible');
				for (const a of RANK_APPS) {
					const at = ids.indexOf(a.package);
					if (at >= 0 || w.apps.includes(a.app)) searches.push({ app: a.app, store: 'play', country: 'fr', word: w.word, rank: at >= 0 ? at + 1 : null, depth: ids.length });
				}
			} catch (e) {
				errors.push(`Google Play, recherche « ${w.word} » : ${short(e)}`);
			}
		}
	};
	await Promise.all([readCharts(), readApple(), readPlay()]);
	// The streams finish in any order: sorted, a reading reads the same every time.
	charts.sort((a, b) => a.app.localeCompare(b.app) || a.country.localeCompare(b.country) || a.list.localeCompare(b.list) || a.genre - b.genre);
	return { generatedAt: now.toISOString(), apps: RANK_APPS.map(({ app, name }) => ({ app, name })), charts, searches, errors };
}

/** A reading as the history table's rows of its Paris day: one per app, store, list, country and genre or word. */
export function historyRows(data) {
	const day = new Date(data.generatedAt).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
	return [
		...data.charts.map((c) => ({ day, app: c.app, store: 'appstore', list: c.list, country: c.country, scope: String(c.genre), rank: c.rank })),
		...data.searches.map((s) => ({ day, app: s.app, store: s.store, list: 'search', country: s.country, scope: s.word, rank: s.rank })),
	];
}
