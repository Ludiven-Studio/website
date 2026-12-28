// The words of /admin/quotas/: each limit's name, how full it is, when it would be full, and what waits for a screenshot.
import type { QuotaCounter, Quotas } from '../../supabase/functions/_shared/quotas.mjs';

export type QuotaTone = 'ok' | 'warn' | 'bad' | 'plain';
/** Orange from 70 %, red from 85 % (Raphaël, 2026-12-27). */
export const WARN_PCT = 70;
export const BAD_PCT = 85;
/** A night's reading older than this was missed; a screenshot older than a week is due. */
const AUTO_DAYS = 2;
export const CAPTURE_DAYS = 7;

/** French names by key (ops limits/limits.json: the keys never change); an unknown one shows its own label. */
export const QUOTA_LABELS: Record<string, string> = {
	'server.disk_used_gb': 'Disque du serveur',
	'server.mem_used_mb': 'Mémoire du serveur',
	'server.load15': 'Processeur du serveur',
	'copy.umami_age_h': 'Copie des statistiques',
	'copy.supabase_age_h': 'Copie de Supabase',
	'db.umami_gb': 'Base des statistiques',
	'db.mm_gb': "Base de la recherche d'adversaire",
	'umami.event_data_rows': 'Informations des statistiques',
	'umami.website_event_rows': 'Événements des statistiques',
	'supabase.db_mb': 'Taille de la base',
	'supabase.storage_mb': 'Fichiers',
	'supabase.edge_calls_day': 'Appels de fonctions',
	'supabase.rest_calls_day': 'Appels directs à la base',
	'supabase.egress_gb_day_est': 'Sortie de données (estimation)',
	'unity.cloudsave_writes': 'Écritures des sauvegardes',
	'unity.cloudsave_reads': 'Lectures des sauvegardes',
	'unity.cloudsave_storage_gb': 'Place des sauvegardes',
	'unity.relay_ccu': 'Joueurs en direct (Relay)',
	'unity.relay_traffic_gb': 'Trafic des parties en direct',
	'resend.emails_month': 'E-mails envoyés',
};
const STOPS: Record<string, string> = {
	'server.disk_used_gb': "statistiques, recherche d'adversaire et parties classées",
	'server.mem_used_mb': 'les services ralentissent ou redémarrent',
	'server.load15': "statistiques d'abord, puis recherche d'adversaire",
	'copy.umami_age_h': 'rien tout de suite, mais plus de copie récente',
	'copy.supabase_age_h': 'rien tout de suite, mais plus de copie récente',
	'supabase.db_mb': 'plus aucun score enregistré',
	'supabase.storage_mb': 'plus de nouvelle affiche de concours',
	'supabase.edge_calls_day': 'tout ce qui passe par Supabase',
	'supabase.egress_gb_day_est': 'tout ce qui passe par Supabase',
	'unity.cloudsave_writes': 'jeu en ligne, comptes et sauvegardes',
	'unity.cloudsave_reads': 'jeu en ligne, comptes et sauvegardes',
	'unity.cloudsave_storage_gb': 'jeu en ligne, comptes et sauvegardes',
	'unity.relay_ccu': 'parties en direct',
	'unity.relay_traffic_gb': 'parties en direct',
	'resend.emails_month': 'liens de modération de Pétanque Meet, listes de courses',
};
export const QUOTA_GROUPS: readonly (readonly [string, string])[] = [['supabase', 'Supabase'], ['unity', 'Unity'], ['server', 'Serveur Hetzner'], ['databases', 'Bases de données, chez Hetzner'], ['other', 'Autres']];

const int = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const UNITS: Record<string, string> = { GB: 'Go', MB: 'Mo', h: 'h' };
const shortDay = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const longDay = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const paris = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const amount = (n: number): string => (Math.abs(n) < 100 ? one : int).format(n);
/** « 5 Go », and « 142 Mo » for GB under `from`; '' when it rounds to nothing. */
function size(n: number, unit: string, from: number): string {
	const small = unit === 'GB' && Math.abs(n) < from;
	const text = small ? int.format(n * 1000) : amount(n);
	const word = small ? 'Mo' : (UNITS[unit] ?? unit);
	return text === '0' || text === '-0' ? '' : `${text}${word ? ` ${word}` : ''}`;
}
/** Its value is hours since the last copy: just before the next one it is near a day, and that is fine. */
export const isCopy = (c: QuotaCounter): boolean => c.key.startsWith('copy.');
/** Its value is one day's count, against a limit per month. */
const isDaily = (c: QuotaCounter): boolean => /_day(_|$)/.test(c.key);

export const quotaName = (c: QuotaCounter): string => QUOTA_LABELS[c.key] ?? c.label ?? c.key;
export const quotaStops = (c: QuotaCounter): string => STOPS[c.key] ?? '';

/** Never read, or a counter without a limit, says nothing: neither good nor bad. */
export function quotaTone(c: QuotaCounter): QuotaTone {
	if (c.value === null) return 'plain';
	if (c.fullBy === 'passed') return 'bad';
	if (c.usedPct === null) return 'plain';
	if (isCopy(c)) return c.usedPct >= 100 ? 'bad' : 'ok';
	return c.usedPct >= BAD_PCT ? 'bad' : c.usedPct >= WARN_PCT ? 'warn' : 'ok';
}
const TONE_WORDS: Record<QuotaTone, string> = { ok: 'tout va bien', warn: 'à surveiller', bad: 'presque plein', plain: 'suivi, sans limite propre' };
const ICONS: Record<QuotaTone, string> = { ok: '✓', warn: '!', bad: '✕', plain: '·' };
/** The state's sign and its word: never read is not « no limit of its own ». */
export function quotaMark(c: QuotaCounter): { icon: string; word: string } {
	if (c.value === null) return { icon: '?', word: 'pas de mesure' };
	const tone = quotaTone(c);
	return { icon: ICONS[tone], word: isCopy(c) && tone === 'bad' ? 'trop vieille' : TONE_WORDS[tone] };
}

/** « 27,8 sur 32 Go », « 8 866 par jour, limite 500 000 par mois », « faite il y a 2 h », « jamais lu ». */
export function quotaValue(c: QuotaCounter): string {
	if (c.value === null) return 'jamais lu';
	if (isCopy(c)) return `faite il y a ${amount(c.value)} h`;
	if (isDaily(c)) return `${size(c.value, c.unit, 1) || '0'} par jour${c.limit === null ? '' : `, limite ${size(c.limit, c.unit, 1)} par mois`}`;
	// A small base in GB reads « 8 Mo », not « 0 Go ».
	if (c.unit === 'GB' && c.limit === null && c.value > 0 && c.value < 1) return `${int.format(Math.max(1, c.value * 1000))} Mo`;
	const unit = UNITS[c.unit] ?? c.unit;
	return `${amount(c.value)}${c.limit === null ? '' : ` sur ${amount(c.limit)}`}${unit ? ` ${unit}` : ''}`;
}

/** When it would be full at its pace, or how fast it grows when it has no limit of its own. */
export function quotaFull(c: QuotaCounter, now: Date): string {
	if (c.fullBy === 'passed') return 'déjà plein';
	if (c.fullBy) {
		const left = daysBetween(paris.format(now), c.fullBy);
		return left > 365 ? 'pas avant un an' : `plein vers le ${(c.fullBy.slice(0, 4) === paris.format(now).slice(0, 4) || left < 60 ? shortDay : longDay).format(Date.parse(`${c.fullBy}T12:00:00Z`))}`;
	}
	const more = c.perDay && c.limit === null && c.perDay > 0 && !isDaily(c) ? size(c.perDay, c.unit, 0.1) : '';
	return more && `+ ${more} par jour`;
}

/** How old the reading is; `late`: the night missed it, or the week's screenshot is due. */
export function quotaRead(c: QuotaCounter, now: Date): { text: string; late: boolean } {
	const capture = c.source === 'capture';
	if (!c.date) return { text: capture ? 'attend une capture' : 'pas encore lu', late: capture };
	const age = daysBetween(c.date, paris.format(now));
	const when = age <= 0 ? "aujourd'hui" : age === 1 ? 'hier' : `le ${shortDay.format(Date.parse(`${c.date}T12:00:00Z`))}`;
	return { text: capture ? `ta capture : ${when}` : `lu ${when}`, late: age >= (capture ? CAPTURE_DAYS : AUTO_DAYS) };
}

/** The page's four figures. */
export function quotaSummary(q: Quotas, now: Date) {
	const limited = q.counters.filter((c) => c.limit !== null);
	const watch = q.counters.filter((c) => ['warn', 'bad'].includes(quotaTone(c))).sort((a, b) => (b.usedPct ?? 0) - (a.usedPct ?? 0));
	const next = q.counters.filter((c) => c.fullBy && (c.fullBy === 'passed' || daysBetween(paris.format(now), c.fullBy) <= 365)).sort((a, b) => (a.fullBy === 'passed' ? '' : a.fullBy!).localeCompare(b.fullBy === 'passed' ? '' : b.fullBy!))[0] ?? null;
	// Unity's screen only: the one screenshot asked every week.
	const captures = q.counters.filter((c) => c.source === 'capture' && c.group === 'unity');
	const lastCapture = captures.map((c) => c.date).filter((d): d is string => !!d).sort().at(-1) ?? null;
	const missed = q.counters.filter((c) => c.source === 'auto' && c.date && quotaRead(c, now).late);
	return { limits: limited.length, watch, next, captures: captures.length, lastCapture, captureDue: captures.length > 0 && (!lastCapture || daysBetween(lastCapture, paris.format(now)) >= CAPTURE_DAYS), missed };
}

const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });

/** The admin home's tile, there every day: how many to watch (0 too), the first to fill, the screenshot when it is due, the
 *  hour of the reading; `more`, folded: each one to watch. */
export function quotaTile(q: Quotas, now: Date): { watch: number; lines: string[]; more: string[]; read: string } {
	const s = quotaSummary(q, now), at = q.takenAt ? new Date(q.takenAt) : null;
	return {
		watch: s.watch.length,
		lines: [
			'à surveiller',
			s.next ? `${quotaName(s.next)} : ${quotaFull(s.next, now)}` : '',
			s.captureDue ? 'Capture Unity à faire' : '',
			s.missed.length ? 'Relevé de la nuit en retard' : '',
		].filter(Boolean),
		more: s.watch.map((c) => `${quotaName(c)} : ${isCopy(c) ? quotaValue(c) : `${Math.round(c.usedPct ?? 100)}\u00a0%`}`),
		read: at ? `Relevé ${paris.format(at) === paris.format(now) ? '' : `le ${shortDay.format(Date.parse(`${paris.format(at)}T12:00:00Z`))} `}à ${clock.format(at)}` : 'Pas encore de relevé',
	};
}
