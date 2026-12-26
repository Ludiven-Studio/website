// « Comparer » on /admin/revenus/: this month up to yesterday, one line per dashboard that shows the same thing, so that
// each can be held against its own (Raphaël, 26-12-2026: « google ou unity dashboard, cela annonce pas autant »).
import { networkGroup, settledRevenue } from './adNetworks';
import { toEur, type ChainLine, type Lines } from './inAppChain';
import type { Rates, Revenue } from './statsAdmin';

/** How sure a figure is: the store's report, what the apps saw, or an estimate its source may still correct. */
export type Status = 'estimation' | 'relevé du store' | 'vu par les applis';
export interface CompareRow {
	key: string; label: string; usd: number | null; eur: number | null; status: Status;
	/** The dashboard and the figure to read there. */
	where: string;
	/** The line above it is its sum. */
	total?: boolean;
}
export interface Compare { from: string; to: string; rows: CompareRow[] }

const DAY = 86_400_000;
const round = (n: number) => Math.round(n * 100) / 100;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

const WHERE: Record<string, string> = {
	'Unity Ads': 'Unity, page « Unity Ads » : revenus, mêmes dates',
	'ironSource Ads': 'Unity, LevelPlay : rapport par régie, ironSource',
	AdMob: 'AdMob, Rapports : revenus estimés, mêmes dates',
};

export function compareMonth({ revenue, sold, rates, now }: {
	revenue: Revenue | null; sold: Pick<Lines, 'lines' | 'from'>; rates: Pick<Rates, 'perEur'> | null; now: Date;
}): Compare {
	const today = revenue?.to ?? isoDay(now.getTime());
	const to = isoDay(Date.parse(`${today}T00:00:00Z`) - DAY);
	// On the 1st, the month that ended yesterday, but its ads: the report's month is already the new one.
	const from = `${to.slice(0, 8)}01`;
	const rows: CompareRow[] = [];
	const euros = (usd: number) => {
		const e = toEur(usd, 'USD', rates);
		return e === null ? null : round(e);
	};
	const dollars = (eur: number) => {
		const rate = rates?.perEur.USD;
		return rate ? round(eur * rate) : null;
	};
	if (revenue && revenue.monthStart === from) {
		const { total } = settledRevenue(revenue);
		const groups = new Map<string, number>();
		for (const n of total.networks ?? []) groups.set(networkGroup(n.network), (groups.get(networkGroup(n.network)) ?? 0) + n.month);
		const ad = (key: string, label: string, usd: number, where: string, sum = false): CompareRow =>
			({ key, label, usd: round(usd), eur: euros(usd), status: 'estimation', where, ...(sum ? { total: true } : {}) });
		for (const [name, usd] of [...groups].filter(([, v]) => round(v) !== 0).sort((a, b) => b[1] - a[1]))
			rows.push(ad(name, name === 'autre' ? 'Autre régie' : name, usd, WHERE[name] ?? 'Le tableau de bord de cette régie'));
		rows.push(ad('ads', 'Toutes les pubs', total.month, 'Unity, LevelPlay : rapport de toutes les régies', true));
	}
	const month = (store: ChainLine['store']) => sold.lines.filter((l) => l.store === store && l.date >= from && l.date <= to);
	const shop = (key: string, label: string, store: ChainLine['store'], of: 'ttc' | 'net', status: Status, where: string) => {
		if (!sold.from[store]) return;
		const eur = round(month(store).reduce((n, l) => n + l[of], 0));
		rows.push({ key, label, usd: dollars(eur), eur, status: sold.from[store] === 'apps' ? 'vu par les applis' : status, where });
	};
	shop('play-paid', 'Google Play, payé par les joueurs', 'play', 'ttc', 'relevé du store', 'Play Console, Rapports financiers : ventes, taxes comprises');
	shop('play-net', 'Google Play, ce qui nous revient', 'play', 'net', 'estimation', 'Play Console, Rapports financiers : revenus du mois, une fois le mois clos');
	shop('apple-net', "App Store, ce qu'Apple nous reverse", 'appstore', 'net', 'relevé du store', 'App Store Connect, Ventes et tendances : « Proceeds »');
	return { from, to, rows };
}
