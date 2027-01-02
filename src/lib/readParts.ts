// A page fed by several sources: each one shows as it comes, and a silent one never holds the page.

/** Starts every part at once. `show` gets the parts still awaited, in their order, at the start and after each end, well or badly;
 *  `late` is true once `limitMs` has passed: the page stops waiting, an answer may still come. Resolves when every part has ended. */
export async function readParts<K extends string>(parts: Record<K, () => Promise<unknown>>, show: (left: K[], late: boolean) => void, limitMs: number): Promise<void> {
	let left = Object.keys(parts) as K[], late = false;
	show(left, late);
	const timer = setTimeout(() => {
		late = true;
		show(left, late);
	}, limitMs);
	await Promise.allSettled(left.map((k) => parts[k]().catch(() => undefined).then(() => {
		left = left.filter((x) => x !== k);
		if (!left.length) clearTimeout(timer);
		show(left, late);
	})));
}
