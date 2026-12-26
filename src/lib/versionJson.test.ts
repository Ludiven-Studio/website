import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// The apps read these at launch to propose or force an update. A broken one either blocks every player
// (a min above the store's version) or silently stops the prompts.
const FILES = [
	...readdirSync('public').map((d) => join('public', d, 'version.json')),
	join('public', 'jeux', 'petanque', 'version.json'),
].filter((f) => existsSync(f));

const SEMVER = /^\d+\.\d+\.\d+$/;
const parts = (v: string): number[] => v.split('.').map(Number);
const atMost = (a: string, b: string): boolean => {
	const [x, y] = [parts(a), parts(b)];
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
	return true;
};

describe('version.json files the apps read', () => {
	it('finds the five apps', () => {
		expect(FILES.length).toBeGreaterThanOrEqual(5);
	});

	describe.each(FILES)('%s', (file) => {
		const raw = readFileSync(file, 'utf8');

		it('is a JSON object with no byte-order mark', () => {
			expect(raw.charCodeAt(0)).not.toBe(0xfeff);
			const v = JSON.parse(raw);
			expect(v && typeof v === 'object' && !Array.isArray(v)).toBe(true);
		});

		const v = JSON.parse(raw) as Record<string, unknown>;

		it('names a plain x.y.z latest version per platform', () => {
			expect(v.latest_android).toMatch(SEMVER);
			expect(v.latest_ios).toMatch(SEMVER);
		});

		it('never forces an update to a version the stores do not have', () => {
			// "" means no forced update (Nino Rush, to be confirmed with its session).
			expect(typeof v.min).toBe('string');
			if (v.min === '') return;
			expect(v.min).toMatch(SEMVER);
			expect(atMost(v.min as string, v.latest_android as string)).toBe(true);
			expect(atMost(v.min as string, v.latest_ios as string)).toBe(true);
		});

		it('links only to the real stores, over https', () => {
			if (v.store_android !== undefined) expect(v.store_android).toMatch(/^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.ludivenstudio\.[a-z0-9]+$/);
			if (v.store_ios !== undefined) expect(v.store_ios).toMatch(/^https:\/\/apps\.apple\.com\/app\/id\d+$/);
		});
	});
});

// Pétanque Game's own words. Its phones read them by pattern and take their own value for what they cannot read, with no
// error: a typo is only seen here. Bounds and patterns: its Core/AimTuning.cs and OnlineRules.AimWords (1.0.41).
const AIM_BOUNDS: Record<string, [number, number]> = {
	ratio: [1, 2.5], min_beginner: [0, 12], min_normal: [0, 20], boule: [1, 3], jack: [1, 4], breath: [0.6, 1.5],
};
const AIM_WORDS = ['debutant', 'amateur', 'club', 'departemental', 'regional', 'national', 'professionnel'];

/** What a phone would not read as written in the aim words of a version.json. */
function aimFaults(raw: string): string[] {
	const v = JSON.parse(raw) as { aim?: unknown; online_aim?: unknown };
	const faults: string[] = [];
	if (v.online_aim !== undefined && !AIM_WORDS.includes(v.online_aim as string)) faults.push('online_aim: no such level');
	if (v.aim === undefined) return faults;
	const block = /"aim"\s*:\s*\{([^{}]{0,400})\}/.exec(raw)?.[1].trim();
	if (block === undefined) return [...faults, 'aim: not a plain block of 400 characters at most'];
	if (block === '') return faults;
	const aim = v.aim as Record<string, unknown>;
	const from = typeof aim.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(aim.from) ? new Date(`${aim.from}T00:00:00Z`) : null;
	if (!from || Number.isNaN(from.getTime()) || from.toISOString().slice(0, 10) !== aim.from) faults.push('from: a real UTC day, YYYY-MM-DD');
	for (const key of Object.keys(aim)) {
		if (key === 'from') continue;
		const bounds = AIM_BOUNDS[key];
		if (!bounds) { faults.push(`${key}: unknown`); continue; }
		const read = new RegExp(`"${key}"\\s*:\\s*(-?[0-9]+(?:\\.[0-9]+)?)\\s*(?=[,}]|$)`).exec(block);
		if (!read) faults.push(`${key}: not a plain number`);
		else if (Number(read[1]) < bounds[0] || Number(read[1]) > bounds[1]) faults.push(`${key}: out of ${bounds[0]} to ${bounds[1]}`);
	}
	return faults;
}

describe("Pétanque Game's aim in version.json", () => {
	it('is read by the phones as it is written', () => {
		expect(aimFaults(readFileSync(join('public', 'jeux', 'petanque', 'version.json'), 'utf8'))).toEqual([]);
	});

	const GOOD = '"from": "2027-01-15", "ratio": 1.6, "min_beginner": 5, "min_normal": 0, "boule": 1.9, "jack": 1.9, "breath": 1';
	it.each([
		['{}'],
		['{"aim": {}}'],
		['{"aim": {"from": "2027-01-15"}}'],
		[`{"online_aim": "regional", "aim": {${GOOD}}}`],
	])('takes %s', (raw) => expect(aimFaults(raw)).toEqual([]));

	it.each([
		['{"online_aim": "régional"}', 'online_aim'],
		['{"aim": {"ratio": 1.6}}', 'from'],
		['{"aim": {"from": "2027-02-30"}}', 'from'],
		['{"aim": {"from": "15/01/2027"}}', 'from'],
		['{"aim": {"from": "2027-01-15", "ratio": 2.6}}', 'ratio'],
		['{"aim": {"from": "2027-01-15", "min_beginner": -1}}', 'min_beginner'],
		['{"aim": {"from": "2027-01-15", "breath": 0.5}}', 'breath'],
		['{"aim": {"from": "2027-01-15", "boule": "1.9"}}', 'boule'],
		['{"aim": {"from": "2027-01-15", "jack": 19e-1}}', 'jack'],
		['{"aim": {"from": "2027-01-15", "min_begginer": 5}}', 'min_begginer'],
		['{"aim": {"from": "2027-01-15", "ratio": {"x": 1}}}', 'aim'],
		[`{"aim": {"from": "2027-01-15",${' '.repeat(400)}"ratio": 1.6}}`, 'aim'],
		['{"aim": 1.6}', 'aim'],
	])('refuses %s', (raw, key) => {
		const faults = aimFaults(raw);
		expect(faults).toHaveLength(1);
		expect(faults[0].startsWith(`${key}:`)).toBe(true);
	});
});

describe('the version comparison used above', () => {
	it.each([
		['1.0.0', '1.0.0', true],
		['1.0.9', '1.0.10', true],
		['1.10.0', '1.9.9', false],
		['2.0.0', '1.99.99', false],
	])('%s <= %s is %s', (a, b, want) => expect(atMost(a, b)).toBe(want));
});
