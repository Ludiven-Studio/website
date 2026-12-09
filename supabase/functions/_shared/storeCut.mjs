// The store's commission as its own reports show it, so the admin pages need no setting: 15 % under Google's and
// Apple's small-business programmes, 30 % without. Plain JavaScript, shared by playSales.mjs and appStoreSales.mjs.

export const CUTS = [0.15, 0.3];
/** How far the reports' median may sit from 15 % or 30 % and still be read as that rate. */
const SLACK = 0.04;

/** VAT included in the App Store's customer prices, per storefront: the store languages' main markets. A country
 *  missing here is left out of the reading. US, Canada: prices before sales tax. */
export const VAT = {
	FR: 0.2, BE: 0.21, CH: 0.081, LU: 0.17, DE: 0.19, AT: 0.2, ES: 0.21, IT: 0.22, PT: 0.23, NL: 0.21, IE: 0.23,
	GB: 0.2, AU: 0.1, US: 0, CA: 0,
};

/** The rate of a set of commission shares: their median snapped to 15 % or 30 %, null when there is none or it sits
 *  between. samples: how many purchases it rests on. */
export function readCut(shares) {
	const s = shares.filter((x) => Number.isFinite(x) && x > -0.5 && x < 1).sort((a, b) => a - b);
	if (!s.length) return { rate: null, samples: 0 };
	const mid = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
	const rate = CUTS.find((c) => Math.abs(c - mid) <= SLACK) ?? null;
	return { rate, samples: s.length };
}
