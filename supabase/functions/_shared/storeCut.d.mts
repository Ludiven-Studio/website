// Types of storeCut.mjs, for the site's TypeScript and the function's Deno check.

/** rate: 0.15 or 0.3 as the reports show it, null when unread; samples: the purchases it rests on. */
export interface StoreCut { rate: number | null; samples: number }

export const CUTS: number[];
export const VAT: Record<string, number>;
export function readCut(shares: number[]): StoreCut;
