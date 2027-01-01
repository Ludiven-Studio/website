import { describe, expect, it } from 'vitest';
import { readQuotas, type QuotaCounter } from '../../supabase/functions/_shared/quotas.mjs';
import { QUOTA_GROUPS, quotaFull, quotaMark, quotaName, quotaPct, quotaRead, quotaSummary, quotaTile, quotaTone, quotaValue, quotaWarning } from './quotas';

const NOW = new Date('2026-12-27T09:00:00Z');
const c = (more: Partial<QuotaCounter> = {}): QuotaCounter => ({ key: 'server.disk_used_gb', group: 'server', source: 'auto', label: 'Server disk used', stops: '', value: 27.8, limit: 32, unit: 'GB', date: '2026-12-27', perDay: 0.4, usedPct: 86.9, fullBy: '2027-01-06', ...more });

describe('the row the night writes', () => {
	it('gives the page its fields only, and nothing from a row that is no reading', () => {
		const q = readQuotas({ taken_at: '2026-12-27T03:40:00+01:00', host: 'secret', counters: [{ key: 'a.b', group: 'server', source: 'auto', label: 'A', stops: 's', value: 1, limit: 2, unit: 'GB', date: '2026-12-27', per_day: 0.1, used_pct: 50, full_by: 'passed', how: 'ssh root@x' }, { nope: 1 }, null] });
		expect(q).toEqual({ takenAt: '2026-12-27T02:40:00.000Z', counters: [{ key: 'a.b', group: 'server', source: 'auto', label: 'A', stops: 's', value: 1, limit: 2, unit: 'GB', date: '2026-12-27', perDay: 0.1, usedPct: 50, fullBy: 'passed' }] });
		for (const bad of [null, 'x', {}, { counters: 'x' }]) expect(readQuotas(bad)).toBeNull();
		expect(readQuotas({ counters: [{ key: 'k', value: '5', limit: Infinity, full_by: 'soon' }] })?.counters[0]).toMatchObject({ value: null, limit: null, fullBy: null });
	});
});

describe('what each line says', () => {
	it('names who sets each limit', () => {
		expect(QUOTA_GROUPS.map(([, title]) => title)).toEqual(['Supabase', 'Unity', 'Serveur Hetzner', 'Bases de données, chez Hetzner', 'Autres']);
	});

	it('turns orange at 70 %, red at 85 % or once full, and judges nothing it does not know', () => {
		expect([69.9, 70, 84.9, 85].map((usedPct) => quotaTone(c({ usedPct })))).toEqual(['ok', 'warn', 'warn', 'bad']);
		expect(quotaTone(c({ usedPct: 40, fullBy: 'passed' }))).toBe('bad');
		expect(quotaTone(c({ usedPct: null, limit: null, fullBy: null }))).toBe('plain');
		expect(quotaTone(c({ value: null, usedPct: null }))).toBe('plain');
	});

	it('writes values, dates and readings in French', () => {
		expect(quotaValue(c())).toBe('27,8 sur 32 Go');
		expect(quotaValue(c({ key: 'unity.cloudsave_writes', value: 620_000, limit: 1_000_000, unit: '' })).replace(/\s/g, ' ')).toBe('620 000 sur 1 000 000');
		expect(quotaValue(c({ key: 'copy.umami_age_h', value: 2, limit: 30, unit: 'h' }))).toBe('faite il y a 2 h');
		expect(quotaValue(c({ value: null }))).toBe('pas de mesure');
		expect(quotaValue(c({ key: 'db.mm_gb', value: 0.008, limit: null }))).toBe('8 Mo');
		expect([quotaMark(c({ value: null })).icon, quotaMark(c({ limit: null, usedPct: null, fullBy: null })).icon, quotaMark(c()).icon]).toEqual(['?', '·', '✕']);
		expect(quotaFull(c(), NOW)).toBe('plein vers le 6 janv.');
		expect(quotaFull(c({ fullBy: 'passed' }), NOW)).toBe('déjà plein');
		expect(quotaFull(c({ fullBy: '2029-01-01' }), NOW)).toBe('pas avant un an');
		expect(quotaFull(c({ fullBy: null, limit: null, perDay: 0.45 }), NOW)).toBe('+ 0,5 Go par jour');
		expect(quotaFull(c({ fullBy: null }), NOW)).toBe('');
		expect(quotaRead(c(), NOW)).toEqual({ text: "lu aujourd'hui", late: false });
		expect(quotaRead(c({ date: '2026-12-25' }), NOW)).toEqual({ text: 'lu le 25 déc.', late: true });
		expect(quotaRead(c({ source: 'capture', date: '2026-12-21' }), NOW)).toEqual({ text: 'ta capture : le 21 déc.', late: false });
		expect(quotaRead(c({ source: 'capture', date: null }), NOW)).toEqual({ text: 'attend une capture', late: true });
		expect(quotaName(c())).toBe('Disque du serveur');
		expect(quotaName(c({ key: 'new.one', label: 'New one' }))).toBe('New one');
	});

	it('takes a copy under its limit as fine, however close to the next one, and one past it as late', () => {
		const copy = (value: number) => c({ key: 'copy.supabase_age_h', label: '', value, limit: 30, unit: 'h', usedPct: (100 * value) / 30, perDay: null, fullBy: null });
		expect([22.6, 29.9, 30, 47].map((h) => quotaTone(copy(h)))).toEqual(['ok', 'ok', 'bad', 'bad']);
		expect(quotaMark(copy(47))).toEqual({ icon: '✕', word: 'trop vieille' });
		expect(quotaTile({ takenAt: null, counters: [copy(22.6)] }, NOW).watch).toBe(0);
		expect(quotaTile({ takenAt: null, counters: [copy(47)] }, NOW).more).toEqual(['Copie de Supabase : faite il y a 47 h']);
	});

	it('writes a count per day as one, beside its limit per month', () => {
		const plain = (s: string) => s.replace(/\s/g, ' ');
		const calls = c({ key: 'supabase.edge_calls_day', value: 8866, perDay: 8866, limit: 500_000, unit: '', usedPct: 55, fullBy: null });
		expect(plain(quotaValue(calls))).toBe('8 866 par jour, limite 500 000 par mois');
		expect(quotaFull(calls, NOW)).toBe('');
		expect(quotaValue(c({ key: 'supabase.egress_gb_day_est', value: 0.1415, perDay: 0.1415, limit: 5, usedPct: 88 }))).toBe('142 Mo par jour, limite 5 Go par mois');
		const direct = c({ key: 'supabase.rest_calls_day', value: 132_246, perDay: 132_246, limit: null, unit: '', usedPct: null, fullBy: null });
		expect([plain(quotaValue(direct)), quotaFull(direct, NOW)]).toEqual(['132 246 par jour', '']);
	});

	it("bills what goes past Unity's free part: to watch, with its price a day, and nothing stops", () => {
		const plain = (s: string) => s.replace(/\s/g, ' ');
		const unity = (more: Partial<QuotaCounter>) => c({ key: 'unity.cloudsave_writes', group: 'unity', source: 'capture', unit: '', value: 1_000_000, limit: 1_000_000, perDay: 33_000, usedPct: 344, fullBy: 'passed', ...more });
		const writes = unity({});
		expect([quotaTone(writes), quotaMark(writes).word, quotaPct(writes)]).toEqual(['warn', 'facturé', 100]);
		expect(plain(quotaValue(writes))).toBe('plus de 1 000 000');
		expect(plain(quotaFull(writes, NOW))).toBe('part gratuite dépassée, facturé, environ 0,08 $ par jour');
		expect(quotaFull(unity({ perDay: null }), NOW)).toBe('part gratuite dépassée, facturé');
		expect(quotaWarning(writes)).toBe("Rien ne s'arrête : Unity facture ce qui dépasse la part gratuite");
		expect(quotaTone(unity({ value: 1_300_000 }))).toBe('warn');
		expect(quotaFull(unity({ value: 600_000, fullBy: '2027-01-06' }), NOW)).toBe('part gratuite finie vers le 6 janv.');
		const s = quotaSummary({ takenAt: null, counters: [writes, c()] }, NOW);
		expect([s.watch.map((x) => x.key), s.next?.key]).toEqual([['unity.cloudsave_writes', 'server.disk_used_gb'], 'server.disk_used_gb']);
		expect(quotaTile({ takenAt: null, counters: [writes] }, NOW).more.map(plain)).toEqual(['Écritures des sauvegardes : part gratuite dépassée, facturé, environ 0,08 $ par jour']);
		expect(quotaWarning(c())).toBe("Si c'est plein, ça touche : statistiques, recherche d'adversaire et parties classées");
	});

	it("shows a console's figures as the console does, not the month it guesses", () => {
		const read = (more: Partial<QuotaCounter>) => c({ group: 'unity', source: 'capture', fullBy: null, ...more });
		expect(Math.round(quotaPct(read({ key: 'unity.cloudsave_reads', value: 127_073, limit: 1_000_000, unit: '', usedPct: 44 }))! * 10) / 10).toBe(12.7);
		expect(quotaValue(read({ key: 'unity.relay_traffic_gb', value: 17.73, limit: 150, unit: 'GiB', usedPct: 41 }))).toBe('17,7 sur 150 Gio');
		expect(quotaValue(read({ key: 'unity.cloudsave_storage_gb', value: 0.01, limit: 5, unit: 'GB', usedPct: 0.2 }))).toBe('moins de 0,1 sur 5 Go');
		expect(quotaPct(c({ usedPct: 86.9 }))).toBe(86.9);
	});

	it("names GitHub's large files in French, and what they stop", () => {
		const plain = (s: string) => s.replace(/\s/g, ' ');
		const held = c({ key: 'github.lfs_storage_gb', group: 'other', label: 'GitHub LFS storage held (organisation)', value: 9.755, limit: 10, usedPct: 97.55, fullBy: null });
		const hours = c({ key: 'github.lfs_gb_hours', group: 'other', label: 'GitHub LFS GB-hours this month', value: 6118.6, limit: 7440, unit: 'GB-h', usedPct: 82, fullBy: null });
		expect([quotaName(held), quotaValue(held), quotaTone(held)]).toEqual(['Gros fichiers sur GitHub', '9,8 sur 10 Go', 'bad']);
		expect([quotaName(hours), plain(quotaValue(hours)), quotaTone(hours)]).toEqual(['Gros fichiers sur GitHub, cumul du mois', '6 119 sur 7 440 Go-heures', 'warn']);
		for (const x of [held, hours]) expect(quotaWarning(x)).toMatch(/projets Unity/);
		// The night's share is the whole month's at its pace: said, or it contradicts the figures beside it.
		expect(quotaFull({ ...hours, value: 6216.5, usedPct: 93 }, NOW)).toBe('à la fin du mois, à ce rythme');
		expect([quotaFull(hours, NOW), quotaFull(held, NOW)]).toEqual(['', '']);
	});

	it('says no growth rather than « + 0 »', () => {
		const grows = (perDay: number) => quotaFull(c({ key: 'db.mm_gb', limit: null, usedPct: null, fullBy: null, perDay }), NOW);
		expect([0.000075, 0.012, 0.45].map(grows)).toEqual(['', '+ 12 Mo par jour', '+ 0,5 Go par jour']);
	});

	it('keeps its tile when nothing is to watch, with the hour of the reading', () => {
		const calm = c({ usedPct: 20, fullBy: null });
		expect(quotaTile({ takenAt: '2026-12-27T02:40:00Z', counters: [calm] }, NOW)).toEqual({ watch: 0, lines: ['à surveiller'], more: [], read: 'Relevé à 03:40' });
		expect(quotaTile({ takenAt: '2026-12-26T02:40:00Z', counters: [c()] }, NOW)).toEqual({ watch: 1, lines: ['à surveiller', 'Disque du serveur : plein vers le 6 janv.'], more: ['Disque du serveur : 87\u00a0%'], read: 'Relevé le 26 déc. à 03:40' });
	});

	it('sums the page up: what to watch, what fills first, the screenshot that is due', () => {
		const unity = (date: string | null) => c({ key: 'unity.relay_ccu', group: 'unity', source: 'capture', date, usedPct: 74, fullBy: '2027-01-24' });
		const s = quotaSummary({ takenAt: null, counters: [c({ usedPct: 20, fullBy: null, key: 'supabase.db_mb' }), unity('2026-12-20'), c()] }, NOW);
		expect(s.watch.map((x) => x.key)).toEqual(['server.disk_used_gb', 'unity.relay_ccu']);
		expect(s.next?.key).toBe('server.disk_used_gb');
		expect(s).toMatchObject({ limits: 3, lastCapture: '2026-12-20', captureDue: true });
		expect(quotaSummary({ takenAt: null, counters: [unity('2026-12-22')] }, NOW).captureDue).toBe(false);
		expect(quotaSummary({ takenAt: null, counters: [unity(null)] }, NOW).captureDue).toBe(true);
	});
});
