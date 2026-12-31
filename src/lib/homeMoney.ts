// The admin home's money, read from its five sources. Only the purchases can be « being read again »: they alone are
// asked until the new ones come, the other four once.
import { latestAds, type HomeMoney } from './homeRevenue';
import { follow, type Purchases } from './statsAdmin';

export interface MoneySources {
	revenue(): Promise<NonNullable<HomeMoney['money']>>;
	orders(): Promise<NonNullable<HomeMoney['orders']>>;
	apple(): Promise<NonNullable<HomeMoney['apple']>>;
	purchases(): Promise<Purchases>;
	rates(): Promise<NonNullable<HomeMoney['rates']>>;
}

/** Shows every source at once, so a figure never switches source as the answers come in, then the purchases read
 *  again. A source that fails keeps what `shown` holds; `noBuys` is why the purchases failed, null when they came. */
export async function readHomeMoney(ask: MoneySources, shown: () => HomeMoney | null, show: (next: HomeMoney, noBuys: unknown) => void, alive: () => boolean): Promise<void> {
	let seen: Purchases | null = null;
	let together = false;
	const buys = follow(ask.purchases, (p) => {
		seen = p;
		const m = shown();
		if (together && m) show({ ...m, seen: p, now: new Date() }, null);
	}, alive);
	const [ad, o, a, r, b] = await Promise.allSettled([ask.revenue(), ask.orders(), ask.apple(), ask.rates(), buys]);
	if (!alive()) return;
	const ok = <T,>(x: PromiseSettledResult<T>): T | null => (x.status === 'fulfilled' ? x.value : null);
	const m = shown();
	together = true;
	if (m && ![ad, o, a, r, b].some((x) => x.status === 'fulfilled')) return;
	show({
		money: latestAds(ok(ad), m?.money ?? null), orders: ok(o) ?? m?.orders ?? null, apple: ok(a) ?? m?.apple ?? null,
		seen: seen ?? m?.seen ?? null, rates: ok(r) ?? m?.rates ?? null, now: new Date(),
	}, b.status === 'rejected' ? b.reason : null);
}
