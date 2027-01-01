// The posts on social networks for /admin/campagnes/: the links to share, a post's name from its link, the totals per
// network (counted by supabase/functions/_shared/campaigns.mjs, readPosts).
import type { PostCell, PostRow, PostSpan, Posts } from '../../supabase/functions/_shared/campaigns.mjs';
import { APP_NAMES } from './appColors';

/** The links to share, each counted as its own source and never as the paid ad (its source and campaign are not a
 *  campaign of campaigns.mjs). */
export const TAGGED_LINKS = [
	{ label: 'Groupes Facebook de pétanque', utm: 'utm_source=facebook&utm_medium=groupes&utm_campaign=pg-groupes-petanque' },
	{ label: 'Groupes Facebook de jeux indé', utm: 'utm_source=facebook&utm_medium=groupes&utm_campaign=pg-groupes-indie' },
	{ label: 'Page Facebook Ludiven', utm: 'utm_source=facebook&utm_medium=page&utm_campaign=pg-page' },
	{ label: 'LinkedIn', utm: 'utm_source=linkedin&utm_medium=social&utm_campaign=pg-linkedin' },
	{ label: 'Instagram', utm: 'utm_source=instagram&utm_medium=social&utm_campaign=pg-instagram' },
	{ label: 'TikTok', utm: 'utm_source=tiktok&utm_medium=social&utm_campaign=pg-tiktok' },
];
export const TAG_NAMES: Record<string, string> = Object.fromEntries(TAGGED_LINKS.map((l) => [new URLSearchParams(l.utm).get('utm_campaign'), l.label]));

export const NETWORK_NAMES: Record<string, string> = { linkedin: 'LinkedIn', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };

const APPS: Record<string, string> = { pg: APP_NAMES['petanque-game'], dg: APP_NAMES['dragon-gems'], meet: APP_NAMES['petanque-meet'], nino: APP_NAMES['nino-rush'], scan: APP_NAMES['petanque-scan'] };
const month = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'short', year: 'numeric' });
/** A release's post is named after its version: « 1040 » is 1.0.40. */
const theme = (s: string): string => (/^\d{4}$/.test(s) ? `version ${s[0]}.${s[1]}.${Number(s.slice(2))}` : s.replace(/-en$/, ' (anglais)').replace(/-/g, ' '));

/** « pg-2026-12-chiffres » (docs/campagnes.md's rule) as « Pétanque Game, chiffres », « déc. 2026 »; any other name as it is. */
export function postName(campaign: string): { name: string; when: string } {
	if (!campaign) return { name: 'Liens sans nom de post connu', when: '' };
	if (Object.hasOwn(TAG_NAMES, campaign)) return { name: TAG_NAMES[campaign], when: '' };
	const [, app, year, m, about] = /^([a-z]+)-(\d{4})-(0[1-9]|1[0-2])-(.+)$/.exec(campaign) ?? [];
	if (app && Object.hasOwn(APPS, app)) return { name: `${APPS[app]}, ${theme(about)}`, when: month.format(Date.UTC(Number(year), Number(m) - 1, 15)) };
	return { name: /^\d{4}$/.test(campaign) ? theme(campaign).replace('v', 'V') : campaign, when: '' };
}

/** Each network's clicks and store taps: LinkedIn and Facebook always, another one once it brought something. A span
 *  Umami refused stays null. */
export function postTotals(rows: PostRow[], unread: readonly PostSpan[] = []): { network: string; clicks: number | null; week: number | null; taps: number | null }[] {
	const networks = [...new Set(['linkedin', 'facebook', ...rows.map((r) => r.network)])];
	return networks.map((network) => {
		const mine = rows.filter((r) => r.network === network);
		const sum = (span: PostSpan, pick: (c: PostCell) => number): number | null => {
			const cells = mine.map((r) => r[span]);
			return unread.includes(span) || cells.includes(null) ? null : cells.reduce((n, c) => n + (c ? pick(c) : 0), 0);
		};
		return { network, clicks: sum('all', (c) => c.visits), week: sum('week', (c) => c.visits), taps: sum('all', (c) => c.play + c.appstore) };
	});
}

/** Without a row: no click yet, or no answer. */
export const postsEmpty = (posts: Posts): string => (posts.unread?.length ? "Umami n'a pas donné tous les clics : réessaie dans un moment." : "Aucun clic compté pour l'instant.");

const parisDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });
const dayName = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
/** What « today » and « 7 days » are in a reading: an old copy's are not this day's. */
export function postDays(readAt: string, now: Date): { today: string; week: string } {
	const at = new Date(readAt), day = dayName.format(at);
	return parisDay.format(at) === parisDay.format(now) ? { today: "Aujourd'hui", week: 'ces 7 jours' } : { today: `Le ${day}`, week: `les 7 jours jusqu'au ${day}` };
}
