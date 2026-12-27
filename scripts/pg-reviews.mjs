// Snapshot of Pétanque Game's store ratings and its 5-star written reviews, for the download page's carousel.
// Public sources only, no key: the App Store lookup and review pages, Google Play's listing and its public
// reviews list. The reviews are kept word for word; only the reviewer's name is cut to its initial, and a long
// text to its first sentences. Run it by hand, then commit src/data/petanqueGameReviews.json:
//   node scripts/pg-reviews.mjs
// The deploy runs it with --ratings-only: the two stores' figures only, the reviews kept as committed (each one is read
// before it is quoted).
import { readFileSync, writeFileSync } from 'node:fs';

const APPLE_ID = '6827514133';
const PACKAGE = 'com.ludivenstudio.petanquegame';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const OUT = new URL('../src/data/petanqueGameReviews.json', import.meta.url);
/** App Store countries read, and the page language each one's reviews count for. */
const APPLE_COUNTRIES = { fr: 'fr', be: 'fr', ch: 'fr', lu: 'fr', ca: 'fr', us: 'en', gb: 'en', ie: 'en', au: 'en', es: 'es', de: 'de', at: 'de', it: 'it' };
/** Every other App Store country, for the ratings alone: 18 of the 129 came from there on 2026-12-27. */
const APPLE_OTHERS = ('ae af ag ai al am ao ar az ba bb bf bg bh bj bm bn bo br bs bt bw by bz cd cg ci cl cm cn co cr cv cy cz dk dm do dz '
	+ 'ec ee eg fi fj fm ga gd ge gh gm gr gt gw gy hk hn hr hu id il in iq is jm jo jp ke kg kh kn kr kw ky kz la lb lc lk lr lt lv ly ma md me '
	+ 'mg mk ml mm mn mo mr ms mt mu mv mw mx my mz na ne ng ni nl no np nr nz om pa pe pg ph pk pl pt pw py qa ro rs ru rw sa sb sc se sg si sk '
	+ 'sl sn sr st sv sz tc td th tj tm tn to tr tt tw tz ua ug uy uz vc ve vg vn vu xk ye za zm zw').split(' ');
const PLAY_LANGS = { fr: 'FR', en: 'US', es: 'ES', de: 'DE', it: 'IT' };
const RATINGS_ONLY = process.argv.includes('--ratings-only');
const EXCERPT = 230;
/** Shorter than this, title and text together, a review tells the reader nothing (« Bon jeu. »). */
const MIN_TEXT = 18;
/** Read and left out: an excerpt would hide the review's reproach, or it speaks of an older version or asks for something. */
const LEFT_OUT = new Set(['play 2026-12-21 A.', 'play 2026-12-11 M.', 'appstore 2026-12-04 G.', 'appstore 2026-11-19 L.']);

const get = async (url, init) => {
	const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init?.headers ?? {}) } });
	if (!res.ok) throw new Error(`${url}: ${res.status}`);
	return res;
};

/** The reviewer's initial only: store names are full names or nicknames, and neither tells which. */
export function shortName(name) {
	const first = String(name ?? '').match(/\p{L}/u)?.[0];
	return first ? `${first.toUpperCase()}.` : '';
}

/** The text as written, cut at a sentence end, else a word, when it is long. */
export function excerpt(text, max = EXCERPT) {
	const t = String(text ?? '').replace(/\s+/g, ' ').trim();
	if (t.length <= max) return t;
	const head = t.slice(0, max);
	const end = Math.max(...['. ', '! ', '? ', '… '].map((m) => head.lastIndexOf(m)));
	if (end >= 40) return `${head.slice(0, end + 1).trimEnd()} …`;
	return `${head.slice(0, head.lastIndexOf(' ')).trimEnd()} …`;
}

function jsonEnd(text, from) {
	let depth = 0;
	for (let i = from; i < text.length; i++) {
		const ch = text[i];
		if (ch === '"') {
			for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === '\\') i++;
		} else if (ch === '{' || ch === '[') depth++;
		else if (ch === '}' || ch === ']') {
			depth--;
			if (depth === 0) return i + 1;
		}
	}
	return -1;
}

/** One country's rating, asked up to three times: a country left out would lower the count without a word. */
async function appleRating(country) {
	for (let left = 2; ; left--) {
		try {
			const r = (await (await get(`https://itunes.apple.com/lookup?id=${APPLE_ID}&country=${country}`)).json()).results?.[0];
			return r?.userRatingCount ? { country, average: r.averageUserRating, count: r.userRatingCount } : null;
		} catch (e) {
			if (!left) throw e;
			await new Promise((ok) => setTimeout(ok, 3000));
		}
	}
}

async function apple() {
	const ratings = [];
	const reviews = [];
	for (let i = 0; i < APPLE_OTHERS.length; i += 8)
		ratings.push(...(await Promise.all(APPLE_OTHERS.slice(i, i + 8).map(appleRating))).filter(Boolean));
	for (const [country, lang] of Object.entries(APPLE_COUNTRIES)) {
		const r = await appleRating(country);
		if (!r) continue;
		ratings.push(r);
		if (RATINGS_ONLY) continue;
		const html = await (await get(`https://apps.apple.com/${country}/app/id${APPLE_ID}?see-all=reviews&platform=iphone`)).text();
		const mark = '{"$kind":"Review",';
		const seen = new Set();
		for (let i = html.indexOf(mark); i >= 0; i = html.indexOf(mark, i + mark.length)) {
			const end = jsonEnd(html, i);
			if (end < 0) break;
			const x = JSON.parse(html.slice(i, end));
			if (seen.has(x.id)) continue;
			seen.add(x.id);
			reviews.push({ store: 'appstore', lang, stars: x.rating, date: x.date.slice(0, 10), name: x.reviewerName, title: x.title ?? '', text: x.contents ?? '' });
		}
	}
	console.log('App Store:', ratings.map((r) => `${r.country} ${r.count}`).join(', '));
	const count = ratings.reduce((n, r) => n + r.count, 0);
	const average = count ? ratings.reduce((n, r) => n + r.average * r.count, 0) / count : null;
	return { rating: { average: average && Math.round(average * 10) / 10, count }, reviews };
}

async function play() {
	const reviews = [];
	for (const [lang, gl] of Object.entries(PLAY_LANGS)) {
		const inner = `[null,null,[2,2,[150,null,null],null,[]],["${PACKAGE}",7]]`;
		const res = await get(`https://play.google.com/_/PlayStoreUi/data/batchexecute?hl=${lang}&gl=${gl}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
			body: new URLSearchParams({ 'f.req': JSON.stringify([[['UsvDTd', inner, null, 'generic']]]) }),
		});
		const line = (await res.text()).split('\n').find((l) => l.startsWith('[["wrb.fr"'));
		const rows = JSON.parse(JSON.parse(line)[0][2])?.[0] ?? [];
		for (const r of rows) {
			reviews.push({ store: 'play', lang, stars: r[2], date: new Date(r[5][0] * 1000).toISOString().slice(0, 10), name: r[1][0], title: '', text: r[4] ?? '' });
		}
	}
	// The listing's own figures, as Google shows them in France: « 4,6 étoiles sur 5 », « 80 avis ».
	const html = await (await get(`https://play.google.com/store/apps/details?id=${PACKAGE}&hl=fr&gl=FR`)).text();
	const average = Number(/aria-label="(\d,\d)\s*étoiles sur\s*5"/.exec(html)?.[1]?.replace(',', '.'));
	const count = Number(/class="g1rdde">([\d\s]+?)\s*avis</.exec(html)?.[1]?.replace(/\s/g, ''));
	if (!average || !count) throw new Error('Google Play: the listing no longer shows its rating the way this reads it');
	return { rating: { average: average || null, count: count || 0 }, reviews };
}

const [a, p] = await Promise.all([apple(), play()]);
if (RATINGS_ONLY) {
	const kept = JSON.parse(readFileSync(OUT, 'utf8'));
	kept.ratings = { play: p.rating, appstore: a.rating };
	writeFileSync(OUT, `${JSON.stringify(kept, null, '\t')}\n`);
	console.log(`ratings only: play ${p.rating.average} (${p.rating.count}), appstore ${a.rating.average} (${a.rating.count})`);
	process.exit(0);
}
const reviews = [...p.reviews, ...a.reviews]
	.filter((r) => r.stars === 5 && r.text.trim() && `${r.title} ${r.text}`.trim().length >= MIN_TEXT)
	.filter((r) => !LEFT_OUT.has(`${r.store} ${r.date} ${shortName(r.name)}`))
	.sort((x, y) => y.date.localeCompare(x.date))
	.map((r) => ({ store: r.store, lang: r.lang, date: r.date, name: shortName(r.name), title: r.title, text: excerpt(r.text) }));
const out = {
	readAt: new Date().toISOString().slice(0, 10),
	ratings: { play: p.rating, appstore: a.rating },
	reviews,
};
writeFileSync(OUT, `${JSON.stringify(out, null, '\t')}\n`);
console.log(`play ${p.rating.average} (${p.rating.count}), appstore ${a.rating.average} (${a.rating.count}); 5-star reviews:`,
	Object.fromEntries(Object.keys(PLAY_LANGS).map((l) => [l, reviews.filter((r) => r.lang === l).length])));
