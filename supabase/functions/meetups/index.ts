// meetups — the ONLY access path to the meetup_* tables (service_role, bypasses
// RLS). Backs /petanque-meet and the PetanqueMeet app: a public map of pétanque
// games. Reading is open; acting (create, join, report) needs a Supabase Auth
// session (Google or Apple), sent as the Authorization bearer. The account id is
// the organizer_id / player_id. Games posted before accounts keep their per-event
// `secret` as proof of ownership until they expire.
//
// Reads go through here too (unlike games/game_scores, which anon reads
// directly). Two reasons: the page needs a join + a seats aggregate + a
// different shape for the ?e= deep link, and `secret` lives in meetup_events —
// the only way it can never leak is for the table to have no reader at all.
// The invariant to keep: ZERO anon grants on any meetup_* object, and `secret`
// never named in EVENT_COLS.
//
// The validation rules are mirrored in src/lib/meetupRules.ts for the form. THIS
// copy is the authority — a Deno root cannot import from src/.
// scripts/check-rencontres.mjs runs an agreement block over both.
//
// Deploy:  supabase functions deploy meetups
// Secrets: MEETUPS_ADMIN_KEY (seed, guard cleanup, moderation links), MEETUPS_IP_PEPPER
//          (quota and ban hashing), RESEND_API_KEY + MEETUPS_MOD_EMAIL (report mails;
//          sender MEETUPS_FROM_EMAIL, else COURSES_FROM_EMAIL), APPLE_KEY_ID + APPLE_PRIVATE_KEY
//          (revoking Sign in with Apple at delete_account, _shared/apple.ts)

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2.117.0';
import { ipKey, ipQuotaEnabled } from '../_shared/ipKey.ts';
import { deleteAccount } from '../_shared/account.ts';
import { appleOf } from '../_shared/apple.ts';
import { authUid } from '../_shared/authUid.ts';
import { createKeyOf, isTwinInsert, TOURNAMENT_CREATE_KEY_INDEX } from '../_shared/createOnce.ts';
import { leaveEvent } from '../_shared/leave.ts';
import { secretRows } from '../_shared/secretOwner.ts';
import { dropPosters, thumbOf } from '../_shared/posters.ts';
import {
	P_CONTACTS_PER_DAY, P_CONTACTS_PER_IP_DAY, P_HIDE_IPS, P_HIDE_REPORTERS, P_MAX_OPEN, P_REASON_LABEL, P_REASONS,
	contactRefusal, isOpenCapError, partnerFields, partnerTournamentOpen, shapePartnerSearch,
} from '../_shared/partners.ts';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const bad = (reason: string, status = 400): Response => json({ error: reason }, status);

/** A step the database refused stops the call: its player must read an error, never « done », nor a count of nobody. */
async function must<T>(step: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
	const { data, error } = await step;
	if (error) throw error;
	return data;
}
async function counted(step: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
	const { count, error } = await step;
	if (error) throw error;
	return count ?? 0;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

// ---- rules (mirror of src/lib/meetupRules.ts) ----

const FORMATS = ['tete-a-tete', 'doublette', 'triplette', 'melee', 'mini-tournoi'];
const ROLES = ['any', 'tireur', 'pointeur'];
const PLAYERS_NEEDED = [2, 4, 6, 8, 12, 16];
const MAX_NAME = 24;
const MAX_SEATS = 4;
const MAX_DURATION_MS = 12 * 3600_000;
const MAX_AHEAD_MS = 60 * 86400_000;

/** null = unusable. A URL or a tag is not a first name, and this is the only
 *  free-text field in the product — so the only ad surface. */
function cleanName(raw: unknown, max = MAX_NAME): string | null {
	const s = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
	if (s.length < 2) return null;
	if (/[<>]/.test(s)) return null;
	if (/https?:\/\/|www\.|\.(com|fr|net|org|io)\b/i.test(s)) return null;
	if (isOffensive(s)) return null;
	return s;
}

// Short words match whole words only ("con" must not refuse "Constance"); stems
// long enough to be unambiguous match anywhere. Not a wall: reports are.
const BAD_WORDS = ['con', 'cons', 'conne', 'pd', 'pede', 'tg', 'ntm', 'fdp', 'pute', 'putes', 'bite', 'zob',
	'nazi', 'nazis', 'negre', 'bougnoule', 'youpin', 'gouine', 'tapette', 'merde', 'cul', 'teub'];
const BAD_STEMS = ['connard', 'connass', 'encul', 'salope', 'salaud', 'enfoire', 'batard', 'niquer', 'niquetamere',
	'hitler', 'pedophil', 'couille', 'branleur', 'putain', 'trouduc', 'fuck', 'bitch', 'nigger', 'nigga',
	'asshole', 'cunt', 'whore'];

function isOffensive(name: string): boolean {
	const flat = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
		.replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's');
	const words = flat.split(/[^a-z]+/).filter(Boolean);
	if (words.some((w) => BAD_WORDS.includes(w))) return true;
	const joined = words.join('');
	return BAD_STEMS.some((b) => joined.includes(b));
}

const isFormat = (v: unknown): boolean => FORMATS.includes(String(v));
const isRole = (v: unknown): boolean => ROLES.includes(String(v));
const isPlayersNeeded = (v: unknown): boolean => typeof v === 'number' && PLAYERS_NEEDED.includes(v);
const isSeats = (v: unknown): boolean =>
	typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_SEATS;
/** Anywhere on the map, which covers the world since the app moved to TopPlusOpen:
 *  players asked for Switzerland and Spain. Only a broken position is refused, and
 *  0,0 is what an unset one reads as. Mirrors MeetupGeo.IsPlausible in the app. */
const MAX_LAT = 85.05112878;
const isPlausible = (lat: number, lng: number): boolean =>
	Number.isFinite(lat) && Number.isFinite(lng) && !(Math.abs(lat) < 0.01 && Math.abs(lng) < 0.01)
	&& lat >= -MAX_LAT && lat <= MAX_LAT && lng >= -180 && lng <= 180;

/** null = valid slot. */
function validateSlot(startsAt: unknown, endsAt: unknown, now: number): string | null {
	const start = Date.parse(String(startsAt));
	const end = Date.parse(String(endsAt));
	if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Date invalide.';
	if (start <= now) return 'La partie doit être dans le futur.';
	if (start > now + MAX_AHEAD_MS) return "Pas plus de 60 jours à l'avance.";
	if (end <= start) return 'La fin doit être après le début.';
	if (end - start > MAX_DURATION_MS) return 'Une partie dure au plus 12 heures.';
	return null;
}

// ---- identity & quotas ----

/** Paris day — the same boundary as every other day-shaped value on the site
 *  (src/lib/day.ts). A UTC day would reset quotas at 2am local. */
const parisDay = (d: Date = new Date()): string =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
		.format(d);

/** Open, not-yet-finished games one organizer may have on the map at once.
 *  A standing limit, not a daily one: posting and deleting three used to lock
 *  the day out with nothing to show for it. Deleting frees a slot at once. */
const MAX_ACTIVE_EVENTS = 3;
/** Daily creates per IP. Only a flood guard now, so it sits well above what one
 *  person does: three active games each for a household on one connection. */
const CREATE_IP_CAP = 12;
const JOIN_CAP = 20;

const ADMIN_KEY = Deno.env.get('MEETUPS_ADMIN_KEY') ?? '';

// ---- moderation ----

const REASONS = ['name', 'fake', 'no_show', 'other'];
const REASON_LABEL: Record<string, string> = {
	name: 'Prénom choquant', fake: 'Fausse partie', no_show: "Personne n'est venu", other: 'Autre',
};
/** Distinct reporters that hide a game until a human looks. Two distinct IPs
 *  among them, so one person with three phones on one box cannot do it alone. */
const HIDE_REPORTERS = 3;
/** Games a player was reported absent from before the moderator hears of it.
 *  Never an automatic ban: a flat tyre is not abuse. */
const NO_SHOW_ALERT = 3;
const HIDE_IPS = 2;
const REPORT_IP_CAP = 10;           // reports per IP per 24 h
/** An IP ban only stops a never-seen player from creating, and only this long:
 *  a carrier IP (CGNAT) is shared by thousands of people. */
const IP_BAN_MS = 48 * 3600_000;
const MOD_URL = 'https://www.ludiven-studio.fr/petanque-meet/moderation/';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const MOD_EMAIL = Deno.env.get('MEETUPS_MOD_EMAIL') ?? '';
const FROM_EMAIL = Deno.env.get('MEETUPS_FROM_EMAIL') ?? Deno.env.get('COURSES_FROM_EMAIL') ?? '';
const BANNED = 'Ton accès aux parties est suspendu.';

/** The moderation link's key for one game: HMAC of the event id, so a link
 *  forwarded by mistake opens that game only, and never reveals the admin key. */
async function modToken(eventId: string): Promise<string> {
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(ADMIN_KEY),
		{ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`mod:${eventId}`));
	return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function isModToken(eventId: string, token: unknown): Promise<boolean> {
	if (!ADMIN_KEY || typeof token !== 'string') return false;
	const want = await modToken(eventId);
	if (token.length !== want.length) return false;
	let diff = 0;
	for (let i = 0; i < want.length; i++) diff |= token.charCodeAt(i) ^ want.charCodeAt(i);
	return diff === 0;
}

/** A banned player is refused everywhere. A banned IP only refuses a create from
 *  a player never seen before — the reinstall-and-come-back case. */
async function isBanned(db: SupabaseClient, playerId: string, ip: string | null, creating: boolean): Promise<boolean> {
	const player = await must(db.from('meetup_bans').select('subject').eq('subject', playerId).maybeSingle());
	if (player) return true;
	if (!creating || !ip) return false;
	const ipBan = await must(db.from('meetup_bans').select('subject')
		.eq('subject', ip).gt('expires_at', new Date().toISOString()).maybeSingle());
	if (!ipBan) return false;
	const organized = await counted(db.from('meetup_events')
		.select('id', { count: 'exact', head: true }).eq('organizer_id', playerId));
	const joined = await counted(db.from('meetup_signups')
		.select('id', { count: 'exact', head: true }).eq('player_id', playerId));
	return (organized ?? 0) + (joined ?? 0) === 0;
}

const LOGIN = 'Connecte-toi pour continuer.';

/** True for a Supabase account, false for a device id from before accounts. */
async function isAccount(db: SupabaseClient, id: string): Promise<boolean> {
	if (!isUuid(id)) return false;
	const { data, error } = await db.auth.admin.getUserById(id);
	if (error && error.status !== 404) throw error;
	return Boolean(data?.user);
}

/** Owner = the account that posted it, or the secret for a game posted before
 *  accounts (_shared/secretOwner.ts). Secrets are uuids by construction, which also makes them safe in `or`. */
async function ownsEvent(db: SupabaseClient, eventId: string, secret: unknown, uid: string | null): Promise<boolean> {
	const ors: string[] = [];
	if (uid) ors.push(`organizer_id.eq.${uid}`);
	if (isUuid(secret)) ors.push(`secret.eq.${secret}`);
	if (!ors.length) return false;
	const data = await must(db.from('meetup_events').select('id, organizer_id').eq('id', eventId).or(ors.join(',')).maybeSingle());
	if (!data) return false;
	return (await secretRows([data], uid, (id) => isAccount(db, id))).length > 0;
}

async function ban(db: SupabaseClient, playerId: string, ip: string | null, eventId: string): Promise<void> {
	const rows: Record<string, unknown>[] = [{ subject: playerId, kind: 'player', event_id: eventId, expires_at: null }];
	if (ip) rows.push({ subject: ip, kind: 'ip', event_id: eventId, expires_at: new Date(Date.now() + IP_BAN_MS).toISOString() });
	await must(db.from('meetup_bans').upsert(rows, { onConflict: 'subject' }));
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** « samedi 7 novembre 2026 à 14:00 », Paris time: the stored value is UTC. */
const parisWhen = (iso: unknown): string => {
	const d = new Date(String(iso ?? ''));
	return isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('fr-FR', {
		timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
	}).format(d);
};

/** One mail line from the parts that are set, escaped. */
const mailLine = (...parts: unknown[]): string =>
	[...new Set(parts.map((p) => String(p ?? '').trim()).filter(Boolean))].map(esc).join(' · ');

/** Never throws: a mail that fails must not lose what is already saved. */
async function sendMail(to: string, subject: string, lines: string[], link?: { href: string; text: string }): Promise<void> {
	if (!RESEND_API_KEY || !FROM_EMAIL || !to) return;
	try {
		const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5">
${lines.map((l) => `<p>${l}</p>`).join('\n')}
${link ? `<p><a href="${link.href}">${link.text}</a></p>` : ''}</div>`;
		const res = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ from: FROM_EMAIL, to, subject, html }),
		});
		if (!res.ok) console.error(`resend ${res.status}: ${await res.text().catch(() => '')}`.slice(0, 300));
	} catch (e) {
		console.error(e);
	}
}

async function mailMod(subject: string, lines: string[], link: string): Promise<void> {
	if (!MOD_EMAIL || !ADMIN_KEY) return;
	await sendMail(MOD_EMAIL, subject, lines, { href: link, text: 'Ouvrir la modération' });
}

async function mailReport(eventId: string, ev: Record<string, unknown>, reason: string, count: number, hidden: boolean): Promise<void> {
	if (!ADMIN_KEY) return;
	await mailMod(`Pétanque Meet : signalement (${REASON_LABEL[reason] ?? reason})`, [
		`<b>${esc(REASON_LABEL[reason] ?? reason)}</b> — ${count} signalement(s)${hidden ? ', <b>partie masquée</b>' : ''}.`,
		mailLine(ev.organizer_name, ev.label, parisWhen(ev.starts_at)),
	], `${MOD_URL}?e=${eventId}&k=${await modToken(eventId)}`);
}

// ---- tournaments ----

const T_FORMATS = ['tete-a-tete', 'doublette', 'triplette'];
const T_CATEGORIES = ['open', 'veterans', 'feminin', 'jeunes', 'mixte'];
const T_REASONS = ['poster', 'fake', 'wrong_info', 'other'];
const T_REASON_LABEL: Record<string, string> = {
	poster: 'Affiche choquante', fake: 'Faux concours', wrong_info: 'Infos erronées', other: 'Autre',
};
const T_MAX_TEXT = 60;
const T_MAX_DETAILS = 300;
const T_MAX_AHEAD_MS = 120 * 86400_000;
/** Contests of one tournament: side by side, morning and afternoon, a weekend at most. */
const T_MAX_CONTESTS = 6;
const T_CONTESTS_SPAN_MS = 3 * 86400_000;
/** A tournament has no end time: it leaves the map half a day after it starts. */
const T_SHOWN_AFTER_START_MS = 12 * 3600_000;
/** Per account, which for a club is the club: some run 50 a year, two a week
 *  posted four months ahead. The daily create cap stays the flood guard. */
const MAX_ACTIVE_TOURNAMENTS = 50;
const MAX_FOLLOWS = 50;
/** The account the committee calendars are imported under (tools/import_committee.py
 *  in PetanqueMeet). Only its tournaments can be claimed by a club. */
const IMPORT_ACCOUNT_EMAIL = 'petanquemeet.admin@ludiven-studio.fr';
const MAX_PENDING_CLAIMS = 5;
/** Claim messages and "wrong info" notes: read by the moderator only. */
const T_MAX_NOTE = 300;
/** Fewer than for a game: a tournament is seen by far more people. */
const T_HIDE_REPORTERS = 2;
const T_HIDE_IPS = 2;
const POSTER_MAX_BYTES = 1024 * 1024;
const POSTERS_PUBLIC = `${Deno.env.get('SUPABASE_URL') ?? ''}/storage/v1/object/public/posters/`;

const tToken = (id: string): Promise<string> => modToken(`t:${id}`);
const isTToken = (id: string, token: unknown): Promise<boolean> => isModToken(`t:${id}`, token);

/** The queue's mailed pass: "<expiry ms>.<HMAC>". Only ever sent to MOD_EMAIL. */
const QUEUE_LINK_MS = 7 * 86400_000;
const QUEUE_LINKS_PER_DAY = 5;
const queueToken = async (expMs: number): Promise<string> => `${expMs}.${await modToken(`queue:${expMs}`)}`;

async function isQueueToken(token: unknown, nowMs: number): Promise<boolean> {
	if (typeof token !== 'string') return false;
	const [exp, sig] = token.split('.');
	const expMs = Number(exp);
	if (!Number.isFinite(expMs) || expMs < nowMs || expMs > nowMs + QUEUE_LINK_MS) return false;
	return isModToken(`queue:${expMs}`, sig);
}

/** null = invalid. Same filters as a name, newlines kept. */
function cleanDetails(raw: unknown): string | null {
	const s = String(raw ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, T_MAX_DETAILS);
	if (/[<>]/.test(s)) return null;
	if (/https?:\/\/|www\.|\.(com|fr|net|org|io)\b/i.test(s)) return null;
	if (isOffensive(s)) return null;
	return s;
}

/** Text for the moderator only, never shown on the map: no markup, capped.
 *  null = too short to say anything. */
function cleanNote(raw: unknown): string | null {
	const s = String(raw ?? '').replace(/[<>]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')
		.trim().slice(0, T_MAX_NOTE);
	return s.length >= 5 ? s : null;
}

/** A club name as an exact, case-blind ilike pattern. */
const likeExact = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** French numbers only, stored as ten digits. null = invalid. */
function cleanPhone(raw: unknown): string | null {
	const s = String(raw ?? '').replace(/[\s.\-()]/g, '').replace(/^\+33/, '0').replace(/^0033/, '0');
	return /^0[1-9]\d{8}$/.test(s) ? s : null;
}

function validateTournamentStart(startsAt: unknown, now: number): string | null {
	const start = Date.parse(String(startsAt));
	if (!Number.isFinite(start)) return 'Date invalide.';
	if (start <= now) return 'Le concours doit être dans le futur.';
	if (start > now + T_MAX_AHEAD_MS) return "Pas plus de 120 jours à l'avance.";
	return null;
}

/** `contests` sorted by start, as stored. A string = refusal. `kept` holds the
 *  starts (ms) already stored: those may be past, so a tournament under way
 *  can still have its later contests or its phone fixed. */
function cleanContests(raw: unknown, now: number, kept: Set<number>): Record<string, unknown>[] | string {
	if (!Array.isArray(raw) || raw.length < 1) return 'Au moins une épreuve.';
	if (raw.length > T_MAX_CONTESTS) return `${T_MAX_CONTESTS} épreuves au plus.`;
	const out: Record<string, unknown>[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') return 'Épreuve invalide.';
		const c = item as Record<string, unknown>;
		const e = kept.has(Date.parse(String(c.startsAt))) ? null : validateTournamentStart(c.startsAt, now);
		if (e) return e;
		if (!T_FORMATS.includes(String(c.format))) return 'Format inconnu.';
		if (!T_CATEGORIES.includes(String(c.category))) return 'Catégorie inconnue.';
		const fee = c.entryFeeCents ?? null;
		if (fee !== null && !(typeof fee === 'number' && Number.isInteger(fee) && fee >= 0 && fee <= 100000)) return 'Prix invalide.';
		out.push({
			starts_at: new Date(String(c.startsAt)).toISOString(),
			format: c.format, category: c.category, entry_fee_cents: fee,
		});
	}
	out.sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
	const first = Date.parse(String(out[0].starts_at));
	if (Date.parse(String(out[out.length - 1].starts_at)) - first > T_CONTESTS_SPAN_MS) {
		return 'Les épreuves tiennent sur 3 jours au plus.';
	}
	const keys = new Set(out.map((c) => `${c.starts_at}|${c.format}|${c.category}`));
	if (keys.size !== out.length) return 'Deux épreuves identiques.';
	return out;
}

/** Validates the fields present in `body` into a row patch. A string = refusal.
 *  `contests` wins over the single startsAt/format/category/entryFeeCents of
 *  older apps; those alone reset the list to one contest (the trigger rebuilds it). */
function tournamentFields(body: Record<string, unknown>, now: number, kept = new Set<number>()): Record<string, unknown> | string {
	const row: Record<string, unknown> = {};
	const many = 'contests' in body;
	if (many) {
		const contests = cleanContests(body.contests, now, kept);
		if (typeof contests === 'string') return contests;
		row.contests = contests;
		row.starts_at = contests[0].starts_at;
		row.format = contests[0].format;
		row.category = contests[0].category;
		row.entry_fee_cents = contests[0].entry_fee_cents;
	} else if (['startsAt', 'format', 'category', 'entryFeeCents'].some((k) => k in body)) {
		row.contests = null;
	}
	if ('startsAt' in body && !many) {
		const e = validateTournamentStart(body.startsAt, now);
		if (e) return e;
		row.starts_at = new Date(String(body.startsAt)).toISOString();
	}
	if ('clubName' in body) {
		const v = cleanName(body.clubName, T_MAX_TEXT);
		if (!v) return 'Nom du club invalide (2 à 60 caractères, sans lien).';
		row.club_name = v;
	}
	if ('title' in body) {
		const v = cleanName(body.title, T_MAX_TEXT);
		if (!v) return 'Titre invalide (2 à 60 caractères, sans lien).';
		row.title = v;
	}
	if ('format' in body && !many) {
		if (!T_FORMATS.includes(String(body.format))) return 'Format inconnu.';
		row.format = body.format;
	}
	if ('category' in body && !many) {
		if (!T_CATEGORIES.includes(String(body.category))) return 'Catégorie inconnue.';
		row.category = body.category;
	}
	if ('entryFeeCents' in body && !many) {
		const v = body.entryFeeCents;
		if (v !== null && !(typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100000)) return 'Prix invalide.';
		row.entry_fee_cents = v;
	}
	if ('details' in body) {
		const v = body.details === null ? '' : cleanDetails(body.details);
		if (v === null) return 'Détails invalides (300 caractères, sans lien).';
		row.details = v || null;
	}
	// The organizer's word only: approval_source (verified) is never set from here.
	if ('approvalDeclared' in body) {
		const v = body.approvalDeclared;
		if (v !== null && typeof v !== 'boolean') return 'Agrément invalide.';
		row.approval_declared = v;
	}
	if ('contactPhone' in body) {
		const empty = body.contactPhone === null || String(body.contactPhone).trim() === '';
		const v = empty ? null : cleanPhone(body.contactPhone);
		if (!empty && !v) return 'Numéro de téléphone invalide.';
		row.contact_phone = v;
	}
	return row;
}

type ContestKey = { starts_at?: unknown; format?: unknown; category?: unknown };
const contestKey = (c: ContestKey) => `${Date.parse(String(c.starts_at))}|${c.format}|${c.category}`;

/** A checked approval covers the contests the calendar listed (start, format,
 *  category). A patch that brings a contest the tournament did not have, or an
 *  organizer saying "not approved", contradicts it. Fewer contests do not. */
function approvalContradicted(fields: Record<string, unknown>, own: ContestKey & { contests?: unknown }): boolean {
	if (fields.approval_declared === false) return true;
	const before = new Set(((own.contests as ContestKey[] | null) ?? [own]).map(contestKey));
	if (Array.isArray(fields.contests)) return (fields.contests as ContestKey[]).some((c) => !before.has(contestKey(c)));
	if (!['starts_at', 'format', 'category'].some((k) => k in fields)) return false;
	return !before.has(contestKey({ ...own, ...fields } as ContestKey));
}

const TOURN_COLS = 'id, spot_id, club_name, title, starts_at, last_starts_at, format, category, entry_fee_cents, contests, details, '
	+ 'contact_phone, poster_status, poster_path, poster_has_thumb, organizer_tag, status, hidden, created_at, '
	+ 'approval_declared, approval_source';
const T_EMBED = `${TOURN_COLS}, meetup_spots!inner(id, lat, lng, label, commune)`;

/** Flatten the spot. The poster URL only exists once approved. */
function shapeTournament(row: Record<string, unknown>): Record<string, unknown> {
	const spot = (row.meetup_spots ?? {}) as { lat?: number; lng?: number; label?: string; commune?: string };
	const { meetup_spots: _s, poster_path: path, poster_has_thumb: thumb, ...rest } = row;
	return {
		...rest,
		lat: spot.lat ?? 0,
		lng: spot.lng ?? 0,
		label: spot.label ?? '',
		commune: spot.commune ?? '',
		poster_url: rest.poster_status === 'approved' && path ? POSTERS_PUBLIC + path : null,
		poster_thumb_url: rest.poster_status === 'approved' && path && thumb ? POSTERS_PUBLIC + thumbOf(String(path)) : null,
	};
}

async function activeTournaments(db: SupabaseClient, uid: string, nowMs: number): Promise<number> {
	const count = await counted(db.from('meetup_tournaments')
		.select('id', { count: 'exact', head: true })
		.eq('organizer_id', uid).eq('status', 'open')
		.gte('last_starts_at', new Date(nowMs - T_SHOWN_AFTER_START_MS).toISOString()));
	return count ?? 0;
}

/** Follower count per tournament. Only the organizer is told. One head count each:
 *  fetching the rows would stop at the API's row cap. */
async function followerCounts(db: SupabaseClient, ids: string[]): Promise<Map<string, number>> {
	const counts = await Promise.all(ids.map(async (id) => {
		const { count, error } = await db.from('meetup_tournament_follows')
			.select('player_id', { count: 'exact', head: true }).eq('tournament_id', id);
		if (error) throw error;
		return [id, count ?? 0] as const;
	}));
	return new Map(counts);
}

/** The player's followed tournaments still on the map, cancelled ones included so
 *  they learn of it. Follows of tournaments long over are dropped on the way. */
async function followedTournaments(db: SupabaseClient, uid: string, nowMs: number): Promise<Record<string, unknown>[]> {
	const { data: follows, error } = await db.from('meetup_tournament_follows').select('tournament_id').eq('player_id', uid).limit(MAX_FOLLOWS * 2);
	if (error) throw error;
	const ids = (follows ?? []).map((f) => f.tournament_id as string);
	if (!ids.length) return [];
	const { data, error: tErr } = await db.from('meetup_tournaments').select(T_EMBED).in('id', ids);
	if (tErr) throw tErr;
	const cutoff = nowMs - T_SHOWN_AFTER_START_MS;
	const rows = (data ?? []) as Record<string, unknown>[];
	const stale = rows.filter((r) => Date.parse(String(r.last_starts_at)) < cutoff).map((r) => r.id as string);
	if (stale.length) await db.from('meetup_tournament_follows').delete().eq('player_id', uid).in('tournament_id', stale);
	return rows.filter((r) => !r.hidden && Date.parse(String(r.last_starts_at)) >= cutoff)
		.map(shapeTournament)
		.sort((x, y) => String(x.starts_at).localeCompare(String(y.starts_at)));
}

// ---- partner searches (rules in _shared/partners.ts) ----

/** Never the number nor the IP: those leave only through partner_contact. */
const P_COLS = 'id, tournament_id, player_id, first_name, poster, contest_starts_at, format, category, level, note';

/** Searches whose contest has started go, with their numbers; contacts and reports follow (cascade). */
async function purgePartnerSearches(db: SupabaseClient, nowIso: string): Promise<void> {
	const { error } = await db.from('meetup_partner_searches').delete().lte('contest_starts_at', nowIso);
	if (error) throw error;
}

/** How many players asked for each of these numbers. Only the author is told. */
async function partnerContactCounts(db: SupabaseClient, ids: string[]): Promise<Map<string, number>> {
	const counts = await Promise.all(ids.map(async (id) => {
		const { count, error } = await db.from('meetup_partner_contacts')
			.select('player_id', { count: 'exact', head: true }).eq('search_id', id);
		if (error) throw error;
		return [id, count ?? 0] as const;
	}));
	return new Map(counts);
}

/** The player's searches still ahead, for the Agenda, with their tournament's name. */
async function myPartnerSearches(db: SupabaseClient, uid: string, nowIso: string): Promise<Record<string, unknown>[]> {
	await purgePartnerSearches(db, nowIso);
	const { data, error } = await db.from('meetup_partner_searches')
		.select(`${P_COLS}, hidden, meetup_tournaments!inner(title, club_name)`)
		.eq('player_id', uid).gt('contest_starts_at', nowIso).order('contest_starts_at').limit(20);
	if (error) throw error;
	const rows = (data ?? []) as Record<string, unknown>[];
	const counts = await partnerContactCounts(db, rows.map((r) => r.id as string));
	return rows.map((r) => {
		const t = (r.meetup_tournaments ?? {}) as { title?: string; club_name?: string };
		return {
			...shapePartnerSearch(r, uid, counts.get(String(r.id))),
			hidden: Boolean(r.hidden), tournamentTitle: t.title ?? '', clubName: t.club_name ?? '',
		};
	});
}

const POSTER_THUMB_MAX_BYTES = 200 * 1024;

/** Posters of tournaments a week past, so storage does not grow forever. */
async function prunePosters(db: SupabaseClient, nowMs: number): Promise<number> {
	const old = await must(db.from('meetup_tournaments').select('id, poster_path')
		.not('poster_path', 'is', null).lt('last_starts_at', new Date(nowMs - 7 * 86400_000).toISOString()).limit(200));
	const rows = old ?? [];
	if (!rows.length) return 0;
	await dropPosters(db, rows.map((r) => r.poster_path as string));
	await must(db.from('meetup_tournaments').update({ poster_status: 'none', poster_path: null, poster_has_thumb: false })
		.in('id', rows.map((r) => r.id)));
	return rows.length;
}

/** JPEG or PNG by its first bytes; the declared type is never trusted. */
function imageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
	if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
	return null;
}

async function mailTournament(t: Record<string, unknown>, headline: string, subject: string): Promise<void> {
	if (!ADMIN_KEY) return;
	const id = String(t.id);
	await mailMod(subject, [
		headline,
		mailLine(t.title, t.club_name, t.label, t.commune, parisWhen(t.starts_at)),
	], `${MOD_URL}?t=${id}&k=${await tToken(id)}`);
}

async function emailOf(db: SupabaseClient, uid: string): Promise<string | null> {
	const { data } = await db.auth.admin.getUserById(uid);
	return data?.user?.email ?? null;
}

/** Per isolate: get_tournament asks on every panel the app opens. */
const importAccountOf = new Map<string, boolean>();

async function isImportAccount(db: SupabaseClient, uid: string): Promise<boolean> {
	let known = importAccountOf.get(uid);
	if (known === undefined) {
		known = (await emailOf(db, uid))?.toLowerCase() === IMPORT_ACCOUNT_EMAIL;
		importAccountOf.set(uid, known);
	}
	return known;
}

type ClaimRow = { id: string; player_id: string; club_name: string; from_organizer: string };

/** Every tournament of that club still on the import account moves to the
 *  claimer, the one claimed included. Returns how many moved. */
async function approveClaim(db: SupabaseClient, c: ClaimRow, nowIso: string): Promise<number> {
	const { data: moved, error } = await db.from('meetup_tournaments')
		.update({ organizer_id: c.player_id, updated_at: nowIso })
		.eq('organizer_id', c.from_organizer).ilike('club_name', likeExact(c.club_name)).select('id');
	if (error) throw error;
	await must(db.from('meetup_tournament_claims').update({ status: 'approved', decided_at: nowIso }).eq('id', c.id));
	return moved?.length ?? 0;
}

async function mailClaimer(db: SupabaseClient, c: ClaimRow, approved: boolean, moved: number): Promise<void> {
	const to = await emailOf(db, c.player_id);
	if (!to) return;
	const club = esc(c.club_name);
	await sendMail(to, approved ? `Pétanque Meet : ${c.club_name} est sur ton compte` : 'Pétanque Meet : ta demande de club',
		approved
			? ['Bonjour,', `C’est vérifié : ${moved} concours de <b>${club}</b> sont maintenant sur ton compte.`,
				'Dans l’app, onglet « Mes parties », tu peux les modifier et ajouter l’affiche.']
			: ['Bonjour,', `Nous n’avons pas pu confirmer que tu représentes <b>${club}</b>.`,
				'Si c’est une erreur, réponds à ce message avec le nom du président et un numéro du club.']);
}

function isAdmin(v: unknown): boolean {
	if (!ADMIN_KEY || typeof v !== 'string' || v.length !== ADMIN_KEY.length) return false;
	let diff = 0;
	for (let i = 0; i < v.length; i++) diff |= v.charCodeAt(i) ^ ADMIN_KEY.charCodeAt(i);
	return diff === 0; // compare every char so a wrong key can't be found byte by byte
}

/** Count one action for the player AND for the IP. Both must stay under the cap:
 *  a shared café wifi is the case the player counter alone would miss, and a
 *  cleared localStorage is the case the IP counter alone would miss.
 *  Creates skip the player counter — MAX_ACTIVE_EVENTS is their real limit, and
 *  a second daily one on top would just be the old lockout under another name. */
async function overQuota(
	db: SupabaseClient, req: Request, playerId: string, kind: 'creates' | 'joins',
): Promise<boolean> {
	const day = parisDay();
	const creates = kind === 'creates';
	const cap = creates ? CREATE_IP_CAP : JOIN_CAP;
	const args = creates ? { p_creates: 1, p_joins: 0 } : { p_creates: 0, p_joins: 1 };
	const subjects: [string, string][] = creates ? [] : [['player', playerId]];
	const ip = await ipKey(req);
	if (ip) subjects.push(['ip', ip]);
	for (const [k, subject] of subjects) {
		const { data } = await db.rpc('meetup_bump_quota', { p_kind: k, p_subject: subject, p_day: day, ...args });
		if (typeof data === 'number' && data > cap) return true;
	}
	return false;
}

/** Games this organizer still has running. `status` alone is not enough: a game
 *  that has finished is over whether or not anyone cancelled it. */
async function activeEvents(db: SupabaseClient, ids: string[], nowIso: string): Promise<number> {
	if (!ids.length) return 0;
	const count = await counted(db.from('meetup_events')
		.select('id', { count: 'exact', head: true })
		.in('organizer_id', ids).eq('status', 'open').gte('ends_at', nowIso));
	return count ?? 0;
}

/** The game this organizer already made with this create key, as create_event first answered. */
async function createdWithKey(db: SupabaseClient, organizer: string, key: string | null): Promise<{ id: string; secret: string } | null> {
	if (!key) return null;
	const { data, error } = await db.from('meetup_events').select('id, secret')
		.eq('organizer_id', organizer).eq('create_key', key).maybeSingle();
	if (error) throw error;
	return data ? { id: data.id as string, secret: data.secret as string } : null;
}

/** The tournament this organizer already made with this create key, as create_tournament first answered. */
async function tournamentWithKey(db: SupabaseClient, organizer: string, key: string | null): Promise<{ id: string } | null> {
	if (!key) return null;
	const { data, error } = await db.from('meetup_tournaments').select('id')
		.eq('organizer_id', organizer).eq('create_key', key).maybeSingle();
	if (error) throw error;
	return data ? { id: data.id as string } : null;
}

/** The account, plus the device uuid it used before accounts: games and signups
 *  made then still belong to the same person. */
const identities = (uid: string | null, legacy: unknown): string[] =>
	[...new Set([uid, isUuid(legacy) ? legacy : null].filter((x): x is string => Boolean(x)))];

// ---- reads ----

// The single chokepoint for what a read may expose. `secret` is NOT here and
// must never be: add a column, and every action that returns an event exposes it.
const EVENT_COLS = 'id, spot_id, starts_at, ends_at, format, players_needed, role_needed, '
	+ 'organizer_name, organizer_seats, organizer_tag, status, hidden, created_at';
const SPOT_COLS = 'id, lat, lng, label, commune, source, confirmed';

interface SpotRow { id: string; lat: number; lng: number; label: string; commune: string; source: string; confirmed: boolean; }

/** Flatten the embedded spot + sum the signups into `seats_taken`. The client
 *  never sees the nested shape. */
function shapeEvent(row: Record<string, unknown>): Record<string, unknown> {
	const spot = (row.meetup_spots ?? {}) as Partial<SpotRow>;
	const signups = (row.meetup_signups ?? []) as { seats: number }[];
	const taken = signups.reduce((a, s) => a + (s.seats ?? 0), 0);
	const { meetup_spots: _s, meetup_signups: _u, ...rest } = row;
	return {
		...rest,
		lat: spot.lat ?? 0,
		lng: spot.lng ?? 0,
		label: spot.label ?? '',
		commune: spot.commune ?? '',
		confirmed: spot.confirmed ?? false,
		seats_taken: (rest.organizer_seats as number ?? 0) + taken,
	};
}

const EMBED = `${EVENT_COLS}, meetup_spots!inner(${SPOT_COLS}), meetup_signups(seats)`;

// ---- reverse geocoding (Nominatim) ----

/** Take the 1 req/s slot, atomically. Returns false when another invocation
 *  holds it — we then skip geocoding entirely rather than sleep: a label is
 *  worth less than a fast POST, and the next event on this spot retries. */
async function takeGeocodeSlot(db: SupabaseClient): Promise<boolean> {
	const { data } = await db.from('meetup_geocode_throttle')
		.update({ last_at: new Date().toISOString() })
		.eq('id', true)
		.lt('last_at', new Date(Date.now() - 1100).toISOString())
		.select('id');
	return Boolean(data && data.length);
}

/** Never throws and never blocks the caller: a third party being down must not
 *  stop someone posting a game. */
async function reverseGeocode(lat: number, lng: number): Promise<{ label: string; commune: string } | null> {
	try {
		const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=17&addressdetails=1`;
		const res = await fetch(url, {
			headers: { 'User-Agent': 'LudivenStudio-Rencontres/1.0 (contact@ludiven-studio.fr)', 'Accept-Language': 'fr' },
			signal: AbortSignal.timeout(4000),
		});
		if (!res.ok) return null;
		const a = ((await res.json()) as { address?: Record<string, string> }).address ?? {};
		const commune = a.village ?? a.town ?? a.city ?? a.municipality ?? a.county ?? '';
		const place = a.hamlet ?? a.road ?? a.suburb ?? a.neighbourhood ?? '';
		if (!commune && !place) return null;
		return { label: [commune, place].filter(Boolean).join(' — '), commune };
	} catch {
		return null;
	}
}

/** Resolve a pin to a spot, naming it if it is new and still nameless. */
async function resolveSpot(db: SupabaseClient, lat: number, lng: number, organizer: string): Promise<SpotRow> {
	const { data, error } = await db.rpc('meetup_upsert_spot', {
		p_lat: lat, p_lng: lng, p_organizer: organizer, p_source: 'user',
	});
	if (error) throw error;
	let spot = data as SpotRow;
	if (!spot.label && await takeGeocodeSlot(db)) {
		const named = await reverseGeocode(spot.lat, spot.lng);
		if (named) {
			const { data: up } = await db.from('meetup_spots')
				.update({ label: named.label, commune: named.commune }).eq('id', spot.id).select(SPOT_COLS).single();
			if (up) spot = up as SpotRow;
		}
	}
	return spot;
}

Deno.serve(async (req) => {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (req.method !== 'POST') return bad('method not allowed', 405);

	let body: Record<string, unknown>;
	try { body = await req.json(); } catch { return bad('invalid JSON body'); }

	const action = String(body.action ?? '');
	const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
	const nowIso = new Date().toISOString();
	const nowMs = Date.now();
	// Lazy: `list` is the hot path and never needs to know who is asking.
	let uidOnce: Promise<string | null> | undefined;
	const whoAmI = (): Promise<string | null> => (uidOnce ??= authUid(db, req));
	/** For a page anyone may read: the sign-in service down, it is read as a visitor reads it. */
	const whoReads = (): Promise<string | null> => whoAmI().catch(() => null);

	try {
		switch (action) {
			// Everything the page needs in one call: the open, not-yet-finished
			// events, plus the known spots so the create form can offer them.
			// Expiry is this filter, not a cron — a static site has no scheduler.
			case 'list': {
				const { data: events, error } = await db.from('meetup_events')
					.select(EMBED).eq('status', 'open').eq('hidden', false).gte('ends_at', nowIso)
					.order('starts_at').limit(500);
				if (error) throw error;
				// Confirmed spots (the OSM seed, or pinned by two organizers) first, so a flood of
				// fresh user pins falls off the end instead of hiding real terrains.
				const { data: spots } = await db.from('meetup_spots').select(SPOT_COLS)
					.order('confirmed', { ascending: false }).order('created_at').limit(1000);
				const { data: tournaments, error: tErr } = await db.from('meetup_tournaments')
					.select(T_EMBED).eq('status', 'open').eq('hidden', false)
					.gte('last_starts_at', new Date(nowMs - T_SHOWN_AFTER_START_MS).toISOString())
					.order('starts_at').limit(300);
				if (tErr) throw tErr;
				return json({
					events: (events ?? []).map((r) => shapeEvent(r as Record<string, unknown>)),
					spots: spots ?? [],
					tournaments: (tournaments ?? []).map((r) => shapeTournament(r as Record<string, unknown>)),
				});
			}

			// The ?e= deep link. Unlike `list` this returns cancelled and finished
			// events: telling a signed-up player "annulé" is the ONLY way they can
			// ever find out — nothing notifies anyone.
			case 'get_event': {
				if (!isUuid(body.eventId)) return bad('bad eventId');
				const { data, error } = await db.from('meetup_events').select(EMBED).eq('id', body.eventId).maybeSingle();
				if (error) throw error;
				if (!data) return bad('unknown event', 404);
				const signups = await must(db.from('meetup_signups')
					.select('id, player_id, player_name, seats, role').eq('event_id', body.eventId).order('created_at'));
				// Compare the secret in SQL so it never lands in a JS object that
				// could be serialised by accident.
				const uid = await whoReads();
				const isOrganizer = await ownsEvent(db, body.eventId, body.secret, uid);
				// player_id is the only proof of identity for join/leave: never hand it out.
				// playerId: a signup made before accounts.
				const me = identities(uid, body.playerId);
				// `id` is the signup row, not the player: it only lets the organizer
				// point at one line in report_signup.
				const shaped = (signups ?? []).map((s) => ({
					id: s.id, player_name: s.player_name, seats: s.seats, role: s.role, is_me: me.includes(s.player_id),
				}));
				return json({ event: shapeEvent(data as Record<string, unknown>), signups: shaped, isOrganizer });
			}

			// « Mes parties ». Ownership is the secret, as everywhere else — organizer_id
			// would list someone else's games to anyone who copied their playerId.
			// Cancelled and finished games are returned too: a list that hides them
			// cannot explain why a slot is free, or let you reopen the link you shared.
			case 'my_events': {
				// Each game carries its create_key, to its organizer only: the app that lost a create's
				// answer frees its pending key by that, not by a start time two games can share.
				const items = Array.isArray(body.items) ? body.items : [];
				const pairs = (items as Record<string, unknown>[])
					// Secrets are uuid-shaped by construction, and checking that is also what
					// makes them safe to splice into the filter below.
					.filter((p) => isUuid(p?.eventId) && isUuid(p?.secret))
					.slice(0, 40);
				let events: Record<string, unknown>[] = [];
				const uid = await whoAmI();
				if (pairs.length) {
					const filter = pairs.map((p) => `and(id.eq.${p.eventId},secret.eq.${p.secret})`).join(',');
					const { data, error } = await db.from('meetup_events').select(`${EMBED}, organizer_id, create_key`).or(filter).order('starts_at');
					if (error) throw error;
					const mine = await secretRows((data ?? []) as Record<string, unknown>[], uid, (id) => isAccount(db, id));
					// organizer_id was read only to sort the secrets: it never leaves.
					events = mine.map(({ organizer_id: _o, ...r }) => shapeEvent(r));
				}
				// Plus every game of the account, on any device. Merged by id.
				if (uid) {
					const { data, error } = await db.from('meetup_events').select(`${EMBED}, create_key`)
						.eq('organizer_id', uid).order('starts_at').limit(100);
					if (error) throw error;
					const seen = new Set(events.map((e) => e.id));
					for (const r of data ?? []) {
						const e = shapeEvent(r as Record<string, unknown>);
						if (!seen.has(e.id)) events.push(e);
					}
					events.sort((x, y) => String(x.starts_at).localeCompare(String(y.starts_at)));
				}
				// Counted by organizer, not off the list above: those two differ once a
				// secret is lost, and the number that decides the cap is this one.
				const active = await activeEvents(db, identities(uid, body.playerId), nowIso);
				let tournaments: Record<string, unknown>[] = [];
				if (uid) {
					const { data, error } = await db.from('meetup_tournaments').select(T_EMBED)
						.eq('organizer_id', uid).order('starts_at').limit(50);
					if (error) throw error;
					tournaments = (data ?? []).map((r) => shapeTournament(r as Record<string, unknown>));
					const counts = await followerCounts(db, tournaments.map((t) => t.id as string));
					for (const t of tournaments) t.followers = counts.get(t.id as string) ?? 0;
				}
				return json({
					events, active, max: MAX_ACTIVE_EVENTS,
					tournaments,
					followed: uid ? await followedTournaments(db, uid, nowMs) : [],
					activeTournaments: uid ? await activeTournaments(db, uid, nowMs) : 0,
					maxTournaments: MAX_ACTIVE_TOURNAMENTS,
					partnerSearches: uid ? await myPartnerSearches(db, uid, nowIso) : [],
				});
			}

			case 'create_event': {
				const playerId = await whoAmI();
				if (!playerId) return bad(LOGIN, 401);
				// Sent again after a lost answer: the first game, before any cap counts it twice.
				const createKey = createKeyOf(body);
				const madeBefore = await createdWithKey(db, playerId, createKey);
				if (madeBefore) return json(madeBefore);
				const slotError = validateSlot(body.startsAt, body.endsAt, nowMs);
				if (slotError) return bad(slotError);
				if (!isFormat(body.format)) return bad('Format inconnu.');
				if (!isPlayersNeeded(body.playersNeeded)) return bad('Nombre de joueurs invalide.');
				if (!isRole(body.roleNeeded)) return bad('Rôle inconnu.');
				if (!isSeats(body.organizerSeats)) return bad('Nombre de places invalide.');
				if ((body.organizerSeats as number) > (body.playersNeeded as number)) {
					return bad("Tu prends plus de places qu'il n'y en a.");
				}
				const name = cleanName(body.organizerName);
				if (!name) return bad('Prénom invalide (2 à 24 caractères, sans lien).');

				const lat = Number(body.lat), lng = Number(body.lng);
				const freePin = !isUuid(body.spotId);
				if (freePin && !isPlausible(lat, lng)) return bad('Position hors zone.');

				const createIp = await ipKey(req);
				if (await isBanned(db, playerId, createIp, true)) return bad(BANNED, 403);

				if (await activeEvents(db, identities(playerId, body.playerId), nowIso) >= MAX_ACTIVE_EVENTS) {
					return bad(`Tu as déjà ${MAX_ACTIVE_EVENTS} parties en ligne. Supprimes-en une dans « Agenda ».`, 429);
				}
				// Charged once, after validation and before any write, so a typo
				// never costs a slot and a rejected flood still does.
				if (await overQuota(db, req, playerId, 'creates')) {
					return bad("Trop de parties créées aujourd'hui. Réessaie demain.", 429);
				}

				let spotId: string;
				if (freePin) {
					spotId = (await resolveSpot(db, lat, lng, playerId)).id;
				} else {
					const known = await must(db.from('meetup_spots').select('id').eq('id', body.spotId).maybeSingle());
					if (!known) return bad('unknown spot', 404);
					spotId = known.id as string;
				}

				const { data: created, error } = await db.from('meetup_events').insert({
					spot_id: spotId,
					starts_at: new Date(String(body.startsAt)).toISOString(),
					ends_at: new Date(String(body.endsAt)).toISOString(),
					format: body.format,
					players_needed: body.playersNeeded,
					role_needed: body.roleNeeded,
					organizer_id: playerId,
					organizer_name: name,
					organizer_seats: body.organizerSeats,
					organizer_ip: createIp,
					create_key: createKey,
				}).select('id, secret').single();
				if (error) {
					const twin = isTwinInsert(error) ? await createdWithKey(db, playerId, createKey) : null;
					if (twin) return json(twin);
					throw error;
				}
				// `secret` leaves the database only here, to the organizer who made the game.
				return json({ id: created.id, secret: created.secret });
			}

			case 'update_event': {
				if (!isUuid(body.eventId)) return bad('bad request');
				if (!await ownsEvent(db, body.eventId, body.secret, await whoAmI())) return bad('forbidden', 403);
				const own = await must(db.from('meetup_events')
					.select('id, players_needed, organizer_seats')
					.eq('id', body.eventId).maybeSingle());
				if (!own) return bad('forbidden', 403);

				const patch: Record<string, unknown> = { updated_at: nowIso };
				if ('startsAt' in body || 'endsAt' in body) {
					const slotError = validateSlot(body.startsAt, body.endsAt, nowMs);
					if (slotError) return bad(slotError);
					patch.starts_at = new Date(String(body.startsAt)).toISOString();
					patch.ends_at = new Date(String(body.endsAt)).toISOString();
				}
				if ('format' in body) { if (!isFormat(body.format)) return bad('Format inconnu.'); patch.format = body.format; }
				if ('roleNeeded' in body) { if (!isRole(body.roleNeeded)) return bad('Rôle inconnu.'); patch.role_needed = body.roleNeeded; }
				if ('playersNeeded' in body) {
					if (!isPlayersNeeded(body.playersNeeded)) return bad('Nombre de joueurs invalide.');
					// Shrinking below what is already taken would make the counter lie.
					const signups = await must(db.from('meetup_signups').select('seats').eq('event_id', body.eventId));
					const taken = (own.organizer_seats as number)
						+ (signups ?? []).reduce((a, s) => a + ((s as { seats: number }).seats ?? 0), 0);
					if ((body.playersNeeded as number) < taken) return bad(`Il y a déjà ${taken} joueurs inscrits.`);
					patch.players_needed = body.playersNeeded;
				}
				const { error } = await db.from('meetup_events').update(patch).eq('id', body.eventId);
				if (error) throw error;
				return json({ ok: true });
			}

			// The other half of cancel: with nobody signed up there is no link anyone
			// holds and no one to tell, so the row goes for good rather than sitting in
			// the organizer's list forever. The signup check is the whole gate, and it
			// is made here and not in the client — the client can be lied to.
			case 'delete_event': {
				if (!isUuid(body.eventId)) return bad('bad request');
				if (!await ownsEvent(db, body.eventId, body.secret, await whoAmI())) return bad('forbidden', 403);
				const own = await must(db.from('meetup_events')
					.select('id').eq('id', body.eventId).maybeSingle());
				if (!own) return bad('forbidden', 403);
				const count = await counted(db.from('meetup_signups')
					.select('id', { count: 'exact', head: true }).eq('event_id', body.eventId));
				if ((count ?? 0) > 0) return bad('Des joueurs sont inscrits : annule la partie plutôt que de la supprimer.', 409);
				const { error } = await db.from('meetup_events').delete().eq('id', body.eventId);
				if (error) throw error;
				return json({ ok: true });
			}

			// Cancelled, never deleted: the link has to keep working or a signed-up
			// player just finds a 404 and turns up anyway.
			case 'cancel_event': {
				if (!isUuid(body.eventId)) return bad('bad request');
				if (!await ownsEvent(db, body.eventId, body.secret, await whoAmI())) return bad('forbidden', 403);
				const own = await must(db.from('meetup_events')
					.select('id').eq('id', body.eventId).maybeSingle());
				if (!own) return bad('forbidden', 403);
				await must(db.from('meetup_events').update({ status: 'cancelled', updated_at: nowIso }).eq('id', body.eventId));
				return json({ ok: true });
			}

			case 'join': {
				if (!isUuid(body.eventId)) return bad('bad request');
				const playerId = await whoAmI();
				if (!playerId) return bad(LOGIN, 401);
				const name = cleanName(body.playerName);
				if (!name) return bad('Prénom invalide (2 à 24 caractères, sans lien).');
				if (!isSeats(body.seats)) return bad('Nombre de places invalide.');
				if (!isRole(body.role)) return bad('Rôle inconnu.');
				if (await isBanned(db, playerId, null, false)) return bad(BANNED, 403);
				if (await overQuota(db, req, playerId, 'joins')) {
					return bad("Trop d'inscriptions aujourd'hui. Réessaie demain.", 429);
				}
				// Seat counting is a race; the lock lives in the SQL function.
				const { data, error } = await db.rpc('meetup_join', {
					p_event: body.eventId, p_player: playerId, p_name: name,
					p_seats: body.seats, p_role: body.role,
				});
				if (error) throw error;
				const outcome = String(data);
				if (outcome === 'full') return bad('Plus de place.', 409);
				if (outcome === 'cancelled') return bad('Cette partie est annulée.', 409);
				if (outcome === 'past') return bad('Cette partie est passée.', 409);
				if (outcome === 'hidden') return bad('Cette partie est en cours de vérification.', 409);
				if (outcome !== 'ok') return bad('unknown event', 404);
				// Kept for a ban later; meetup_join stays unchanged in its signature.
				const joinIp = await ipKey(req);
				if (joinIp) {
					await db.from('meetup_signups').update({ ip: joinIp })
						.eq('event_id', body.eventId).eq('player_id', playerId);
				}
				return json({ ok: true });
			}

			// Anyone can report a game once. "Personne n'est venu" is the strong
			// signal, so it is only taken from a signed-up player, once the game started.
			case 'report': {
				if (!isUuid(body.eventId)) return bad('bad request');
				const playerId = await whoAmI();
				if (!playerId) return bad(LOGIN, 401);
				const reason = String(body.reason ?? '');
				if (!REASONS.includes(reason)) return bad('Motif inconnu.');
				const ev = await must(db.from('meetup_events').select(EMBED).eq('id', body.eventId).maybeSingle());
				if (!ev) return bad('unknown event', 404);
				if (reason === 'no_show') {
					const mine = await must(db.from('meetup_signups').select('id')
						.eq('event_id', body.eventId).eq('player_id', playerId).maybeSingle());
					if (!mine) return bad('Seuls les inscrits peuvent dire que personne n\u2019est venu.', 403);
					if (Date.parse(String((ev as Record<string, unknown>).starts_at)) > nowMs) {
						return bad('La partie n\u2019a pas encore commencé.', 409);
					}
				}
				const ip = await ipKey(req);
				if (ip) {
					const count = await counted(db.from('meetup_reports').select('id', { count: 'exact', head: true })
						.eq('reporter_ip', ip).gte('created_at', new Date(nowMs - 86400_000).toISOString()));
					if ((count ?? 0) >= REPORT_IP_CAP) return bad('Trop de signalements aujourd\u2019hui. Réessaie demain.', 429);
				}
				const { error } = await db.from('meetup_reports').insert(
					{ event_id: body.eventId, reporter_id: playerId, reporter_ip: ip, reason });
				// 23505: already reported by this player. Fine, nothing to add.
				if (error && error.code !== '23505') throw error;
				if (error) return json({ ok: true });

				const reports = await must(db.from('meetup_reports')
					.select('reporter_id, reporter_ip').eq('event_id', body.eventId).is('target_player', null));
				const all = reports ?? [];
				const ips = new Set(all.map((r) => r.reporter_ip).filter(Boolean));
				const shaped = shapeEvent(ev as Record<string, unknown>);
				let hidden = Boolean(shaped.hidden);
				// No pepper means no IP at all: fall back to reporters alone.
				const enoughIps = ipQuotaEnabled() ? ips.size >= HIDE_IPS : true;
				if (!hidden && all.length >= HIDE_REPORTERS && enoughIps) {
					await must(db.from('meetup_events').update({ hidden: true, updated_at: nowIso }).eq('id', body.eventId));
					hidden = true;
				}
				await mailReport(body.eventId, shaped, reason, all.length, hidden);
				return json({ ok: true });
			}

			// The organizer's side of "personne n'est venu": a signed-up player who
			// never turned up. Proved by the secret, like every organizer action.
			case 'report_signup': {
				if (!isUuid(body.eventId) || !isUuid(body.signupId)) return bad('bad request');
				if (!await ownsEvent(db, body.eventId, body.secret, await whoAmI())) return bad('forbidden', 403);
				const own = await must(db.from('meetup_events').select(EMBED)
					.eq('id', body.eventId).maybeSingle());
				if (!own) return bad('forbidden', 403);
				const ev = own as Record<string, unknown>;
				if (Date.parse(String(ev.starts_at)) > nowMs) return bad('La partie n\u2019a pas encore commencé.', 409);
				const su = await must(db.from('meetup_signups').select('player_id')
					.eq('id', body.signupId).eq('event_id', body.eventId).maybeSingle());
				if (!su) return bad('unknown signup', 404);
				const org = await must(db.from('meetup_events').select('organizer_id').eq('id', body.eventId).single());
				const { error } = await db.from('meetup_reports').insert({
					event_id: body.eventId, reporter_id: org!.organizer_id, reporter_ip: await ipKey(req),
					reason: 'no_show', target_player: su.player_id,
				});
				if (error && error.code !== '23505') throw error;
				if (error) return json({ ok: true });
				// Distinct games, so one angry organizer cannot reach the bar alone.
				const strikes = await must(db.from('meetup_reports').select('event_id')
					.eq('target_player', su.player_id).eq('reason', 'no_show'));
				const games = new Set((strikes ?? []).map((r) => r.event_id)).size;
				if (games >= NO_SHOW_ALERT) await mailReport(body.eventId, shapeEvent(ev), 'no_show', games, false);
				return json({ ok: true });
			}

			// The account is the studio's: its apps' data goes too (_shared/account.ts). From an iPhone it
			// brings a fresh Apple code, to revoke Apple's grant (_shared/apple.ts).
			case 'delete_account': {
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				return json({ ok: true, apple: await deleteAccount(db, uid, appleOf(body)) });
			}

			// The page behind the report mail's link. The token is per game.
			case 'mod_get': {
				if (!isUuid(body.eventId) || !await isModToken(body.eventId, body.token)) return bad('forbidden', 403);
				const ev = await must(db.from('meetup_events').select(EMBED).eq('id', body.eventId).maybeSingle());
				if (!ev) return bad('unknown event', 404);
				const rows = await must(db.from('meetup_signups')
					.select('id, player_id, player_name, seats').eq('event_id', body.eventId).order('created_at'));
				const ids = (rows ?? []).map((r) => r.player_id as string);
				const { data: strikes } = ids.length
					? await db.from('meetup_reports').select('target_player, event_id').in('target_player', ids).eq('reason', 'no_show')
					: { data: [] };
				// player_id stays here: the page only needs a count per line.
				const signups = (rows ?? []).map((r) => ({
					id: r.id, player_name: r.player_name, seats: r.seats,
					no_shows: new Set((strikes ?? []).filter((x) => x.target_player === r.player_id).map((x) => x.event_id)).size,
				}));
				const reports = await must(db.from('meetup_reports')
					.select('reason, created_at').eq('event_id', body.eventId).is('target_player', null).order('created_at'));
				return json({ event: shapeEvent(ev as Record<string, unknown>), signups, reports: reports ?? [] });
			}

			// restore: show it again, reports cleared. remove: cancel and hide.
			// ban_organizer: remove + ban, every open game of theirs hidden.
			// ban_signup: drop one signup (an offensive name) and ban that player.
			case 'moderate': {
				if (!isUuid(body.eventId) || !await isModToken(body.eventId, body.token)) return bad('forbidden', 403);
				const ev = await must(db.from('meetup_events')
					.select('id, organizer_id, organizer_ip').eq('id', body.eventId).maybeSingle());
				if (!ev) return bad('unknown event', 404);
				const what = String(body.do ?? '');
				if (what === 'restore') {
					await must(db.from('meetup_reports').delete().eq('event_id', body.eventId));
					await must(db.from('meetup_events').update({ hidden: false, updated_at: nowIso }).eq('id', body.eventId));
				} else if (what === 'remove' || what === 'ban_organizer') {
					// Cancelled, not deleted: signed-up players must still learn it is off.
					await must(db.from('meetup_events').update({ hidden: true, status: 'cancelled', updated_at: nowIso })
						.eq('id', body.eventId));
					if (what === 'ban_organizer') {
						await ban(db, ev.organizer_id as string, ev.organizer_ip as string | null, body.eventId);
						await must(db.from('meetup_events').update({ hidden: true, updated_at: nowIso })
							.eq('organizer_id', ev.organizer_id).eq('status', 'open'));
					}
				} else if (what === 'ban_signup') {
					if (!isUuid(body.signupId)) return bad('bad signupId');
					const su = await must(db.from('meetup_signups').select('player_id, ip')
						.eq('id', body.signupId).eq('event_id', body.eventId).maybeSingle());
					if (!su) return bad('unknown signup', 404);
					await ban(db, su.player_id as string, su.ip as string | null, body.eventId);
					await must(db.from('meetup_signups').delete().eq('player_id', su.player_id));
				} else {
					return bad('unknown do');
				}
				return json({ ok: true });
			}

			// ---- tournaments ----

			// Unlike `list`, returns cancelled and past ones: a shared link must still answer.
			case 'get_tournament': {
				if (!isUuid(body.tournamentId)) return bad('bad tournamentId');
				const { data, error } = await db.from('meetup_tournaments')
					.select(`${T_EMBED}, organizer_id`).eq('id', body.tournamentId).maybeSingle();
				if (error) throw error;
				if (!data) return bad('unknown tournament', 404);
				const uid = await whoReads();
				const { organizer_id: owner, ...row } = data as Record<string, unknown>;
				const isOrganizer = Boolean(uid) && uid === owner;
				let following = false;
				if (uid && !isOrganizer) {
					const count = await counted(db.from('meetup_tournament_follows').select('player_id', { count: 'exact', head: true })
						.eq('tournament_id', body.tournamentId).eq('player_id', uid));
					following = (count ?? 0) > 0;
				}
				const shaped = shapeTournament(row);
				if (isOrganizer) shaped.followers = (await followerCounts(db, [String(row.id)])).get(String(row.id)) ?? 0;
				// Imported from a committee calendar: the app offers "C'est mon club".
				const claimable = !isOrganizer && await isImportAccount(db, String(owner));
				await purgePartnerSearches(db, nowIso);
				let partnerSearches = 0;
				if (partnerTournamentOpen(row)) {
					const count = await counted(db.from('meetup_partner_searches')
						.select('id', { count: 'exact', head: true })
						.eq('tournament_id', body.tournamentId).eq('hidden', false).gt('contest_starts_at', nowIso));
					partnerSearches = count ?? 0;
				}
				return json({ tournament: shaped, isOrganizer, following, claimable, partnerSearches });
			}

			// Follow or unfollow: { tournamentId, follow }. Only a tournament still on the
			// map can be followed; unfollowing always works.
			case 'follow_tournament': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				if (body.follow === false) {
					const { error } = await db.from('meetup_tournament_follows').delete()
						.eq('tournament_id', body.tournamentId).eq('player_id', uid);
					if (error) throw error;
					return json({ ok: true, following: false });
				}
				const t = await must(db.from('meetup_tournaments').select('id, status, hidden, last_starts_at')
					.eq('id', body.tournamentId).maybeSingle());
				if (!t || t.hidden || t.status !== 'open' || Date.parse(String(t.last_starts_at)) < nowMs - T_SHOWN_AFTER_START_MS) {
					return bad('Ce concours n’est plus en ligne.', 409);
				}
				// Follows of tournaments over do not count: the agenda no longer shows them.
				const count = await counted(db.from('meetup_tournament_follows')
					.select('tournament_id, meetup_tournaments!inner(last_starts_at)', { count: 'exact', head: true })
					.eq('player_id', uid).gte('meetup_tournaments.last_starts_at', new Date(nowMs - T_SHOWN_AFTER_START_MS).toISOString()));
				if ((count ?? 0) >= MAX_FOLLOWS) return bad(`Tu suis déjà ${MAX_FOLLOWS} concours.`, 409);
				const { error } = await db.from('meetup_tournament_follows')
					.upsert({ tournament_id: t.id, player_id: uid }, { onConflict: 'tournament_id,player_id', ignoreDuplicates: true });
				if (error) throw error;
				return json({ ok: true, following: true });
			}

			case 'create_tournament': {
				const playerId = await whoAmI();
				if (!playerId) return bad(LOGIN, 401);
				// Sent again after a lost answer: the first tournament, before any cap counts it twice.
				const createKey = createKeyOf(body);
				const madeBefore = await tournamentWithKey(db, playerId, createKey);
				if (madeBefore) return json(madeBefore);
				const needed = 'contests' in body ? ['clubName', 'title'] : ['startsAt', 'clubName', 'title', 'format', 'category'];
				for (const k of needed) {
					if (!(k in body)) return bad('Champ manquant.');
				}
				const fields = tournamentFields(body, nowMs);
				if (typeof fields === 'string') return bad(fields);

				const lat = Number(body.lat), lng = Number(body.lng);
				const freePin = !isUuid(body.spotId);
				if (freePin && !isPlausible(lat, lng)) return bad('Position hors zone.');

				const createIp = await ipKey(req);
				if (await isBanned(db, playerId, createIp, true)) return bad(BANNED, 403);
				if (await activeTournaments(db, playerId, nowMs) >= MAX_ACTIVE_TOURNAMENTS) {
					return bad(`Tu as déjà ${MAX_ACTIVE_TOURNAMENTS} concours en ligne. Supprimes-en un dans « Agenda ».`, 429);
				}
				if (await overQuota(db, req, playerId, 'creates')) {
					return bad("Trop d'annonces créées aujourd'hui. Réessaie demain.", 429);
				}

				let spotId: string;
				if (freePin) {
					spotId = (await resolveSpot(db, lat, lng, playerId)).id;
				} else {
					const known = await must(db.from('meetup_spots').select('id').eq('id', body.spotId).maybeSingle());
					if (!known) return bad('unknown spot', 404);
					spotId = known.id as string;
				}
				const { data: created, error } = await db.from('meetup_tournaments').insert({
					...fields, spot_id: spotId, organizer_id: playerId, organizer_ip: createIp, create_key: createKey,
				}).select('id').single();
				if (error) {
					const twin = isTwinInsert(error, TOURNAMENT_CREATE_KEY_INDEX) ? await tournamentWithKey(db, playerId, createKey) : null;
					if (twin) return json(twin);
					throw error;
				}
				return json({ id: created.id });
			}

			// Key presence decides what changes, as in update_event.
			case 'update_tournament': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				const own = await must(db.from('meetup_tournaments').select('contests, starts_at, format, category')
					.eq('id', body.tournamentId).eq('organizer_id', uid).maybeSingle());
				if (!own) return bad('forbidden', 403);
				const kept = new Set<number>(((own.contests ?? []) as { starts_at?: string }[])
					.map((c) => Date.parse(String(c.starts_at))));
				kept.add(Date.parse(String(own.starts_at)));
				const fields = tournamentFields(body, nowMs, kept);
				if (typeof fields === 'string') return bad(fields);
				if (approvalContradicted(fields, own)) fields.approval_source = null;
				const { data, error } = await db.from('meetup_tournaments').update({ ...fields, updated_at: nowIso })
					.eq('id', body.tournamentId).eq('organizer_id', uid).select('id');
				if (error) throw error;
				if (!data?.length) return bad('forbidden', 403);
				return json({ ok: true });
			}

			case 'cancel_tournament':
			case 'delete_tournament': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				const own = await must(db.from('meetup_tournaments').select('id, poster_path')
					.eq('id', body.tournamentId).eq('organizer_id', uid).maybeSingle());
				if (!own) return bad('forbidden', 403);
				if (action === 'cancel_tournament') {
					await must(db.from('meetup_tournaments').update({ status: 'cancelled', updated_at: nowIso }).eq('id', own.id));
					// No contest left to find partners for: the searches and their numbers go.
					await must(db.from('meetup_partner_searches').delete().eq('tournament_id', own.id));
				} else {
					await must(db.from('meetup_tournaments').delete().eq('id', own.id));
					await dropPosters(db, [own.poster_path as string | null]);
				}
				return json({ ok: true });
			}

			// The image never goes public from here: it waits in a private bucket
			// until the moderator approves it. A new upload replaces the old one
			// and goes back to pending.
			case 'upload_poster': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				const raw = String(body.image ?? '').replace(/^data:[^,]*,/, '');
				if (!raw || raw.length > Math.ceil(POSTER_MAX_BYTES * 4 / 3) + 8) return bad('Image trop lourde (1 Mo au plus).', 413);
				let bytes: Uint8Array;
				try { bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)); } catch { return bad('Image illisible.'); }
				if (bytes.length > POSTER_MAX_BYTES) return bad('Image trop lourde (1 Mo au plus).', 413);
				const type = imageType(bytes);
				if (!type) return bad('Seules les images JPEG et PNG sont acceptées.');

				const own = await must(db.from('meetup_tournaments').select(`${T_EMBED}, organizer_id`)
					.eq('id', body.tournamentId).eq('organizer_id', uid).maybeSingle());
				if (!own) return bad('forbidden', 403);
				if (await isBanned(db, uid, null, false)) return bad(BANNED, 403);

				// A fresh name per upload: the public URL can then be cached forever.
				const path = `${own.id}/${crypto.randomUUID()}.${type === 'image/png' ? 'png' : 'jpg'}`;
				const { error: upErr } = await db.storage.from('posters-pending')
					.upload(path, bytes, { contentType: type, cacheControl: '31536000', upsert: false });
				if (upErr) throw upErr;
				// Optional: an app that sends none still gets its poster, the cards load the full one.
				let hasThumb = false;
				const rawThumb = String(body.thumb ?? '').replace(/^data:[^,]*,/, '');
				if (rawThumb && rawThumb.length <= Math.ceil(POSTER_THUMB_MAX_BYTES * 4 / 3) + 8) {
					try {
						const thumb = Uint8Array.from(atob(rawThumb), (c) => c.charCodeAt(0));
						if (imageType(thumb) === 'image/jpeg') {
							const { error: tErr } = await db.storage.from('posters-pending')
								.upload(thumbOf(path), thumb, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
							hasThumb = !tErr;
						}
					} catch { /* a bad thumbnail never costs the poster */ }
				}
				// The row before the old image goes: refused, the poster shown is still there.
				await must(db.from('meetup_tournaments')
					.update({ poster_status: 'pending', poster_path: path, poster_has_thumb: hasThumb, updated_at: nowIso }).eq('id', own.id));
				await dropPosters(db, [own.poster_path as string | null]);
				await mailTournament(shapeTournament(own as Record<string, unknown>),
					'<b>Nouvelle affiche à valider.</b>', 'Pétanque Meet : affiche à valider');
				// Each new poster pays for the old ones: no scheduler needed.
				await prunePosters(db, nowMs).catch((e) => console.error(e));
				return json({ ok: true, posterStatus: 'pending' });
			}

			case 'remove_poster': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				const own = await must(db.from('meetup_tournaments').select('id, poster_path')
					.eq('id', body.tournamentId).eq('organizer_id', uid).maybeSingle());
				if (!own) return bad('forbidden', 403);
				await must(db.from('meetup_tournaments')
					.update({ poster_status: 'none', poster_path: null, poster_has_thumb: false, updated_at: nowIso }).eq('id', own.id));
				await dropPosters(db, [own.poster_path as string | null]);
				return json({ ok: true });
			}

			case 'report_tournament': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const playerId = await whoAmI();
				if (!playerId) return bad(LOGIN, 401);
				const reason = String(body.reason ?? '');
				if (!T_REASONS.includes(reason)) return bad('Motif inconnu.');
				const t = await must(db.from('meetup_tournaments').select(T_EMBED).eq('id', body.tournamentId).maybeSingle());
				if (!t) return bad('unknown tournament', 404);
				const ip = await ipKey(req);
				if (ip) {
					// One daily cap across games and tournaments.
					const since = new Date(nowMs - 86400_000).toISOString();
					const a = await counted(db.from('meetup_reports').select('id', { count: 'exact', head: true })
						.eq('reporter_ip', ip).gte('created_at', since));
					const b = await counted(db.from('meetup_tournament_reports').select('id', { count: 'exact', head: true })
						.eq('reporter_ip', ip).gte('created_at', since));
					if ((a ?? 0) + (b ?? 0) >= REPORT_IP_CAP) return bad('Trop de signalements aujourd’hui. Réessaie demain.', 429);
				}
				// "Info erronée" says what is wrong; the moderator fixes it.
				const note = reason === 'wrong_info' ? cleanNote(body.note) : null;
				const { error } = await db.from('meetup_tournament_reports').insert(
					{ tournament_id: body.tournamentId, reporter_id: playerId, reporter_ip: ip, reason, note });
				if (error && error.code !== '23505') throw error;
				if (error) return json({ ok: true });

				const reports = await must(db.from('meetup_tournament_reports')
					.select('reporter_ip, reason').eq('tournament_id', body.tournamentId));
				// A wrong time or phone is a fix to make, not a reason to hide the tournament.
				const all = (reports ?? []).filter((r) => r.reason !== 'wrong_info');
				const ips = new Set(all.map((r) => r.reporter_ip).filter(Boolean));
				const shaped = shapeTournament(t as Record<string, unknown>);
				let hidden = Boolean(shaped.hidden);
				const enoughIps = ipQuotaEnabled() ? ips.size >= T_HIDE_IPS : true;
				if (!hidden && all.length >= T_HIDE_REPORTERS && enoughIps) {
					await must(db.from('meetup_tournaments').update({ hidden: true, updated_at: nowIso }).eq('id', body.tournamentId));
					hidden = true;
				}
				const label = T_REASON_LABEL[reason] ?? reason;
				await mailTournament(shaped,
					`<b>${esc(label)}</b> — ${all.length} signalement(s)${hidden ? ', <b>concours masqué</b>' : ''}.`
						+ (note ? `<br>« ${esc(note)} »` : ''),
					`Pétanque Meet : signalement concours (${label})`);
				return json({ ok: true });
			}

			// "C'est mon club": { tournamentId, message }. Only a tournament imported from
			// a committee calendar can be claimed. The moderator checks with the club,
			// unless this account was already validated for the same club.
			case 'claim_tournament': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				const message = cleanNote(body.message);
				if (!message) return bad('Dis-nous qui tu es au club : ton nom, ton rôle, un numéro.');
				const t = await must(db.from('meetup_tournaments').select(`${T_EMBED}, organizer_id`)
					.eq('id', body.tournamentId).maybeSingle());
				if (!t) return bad('unknown tournament', 404);
				const owner = String(t.organizer_id);
				if (owner === uid) return bad('Ce concours est déjà sur ton compte.', 409);
				if (!await isImportAccount(db, owner)) return bad('Ce concours a déjà un organisateur.', 409);
				if (await isBanned(db, uid, null, false)) return bad(BANNED, 403);
				const pending = await counted(db.from('meetup_tournament_claims').select('id', { count: 'exact', head: true })
					.eq('player_id', uid).eq('status', 'pending'));
				if ((pending ?? 0) >= MAX_PENDING_CLAIMS) return bad(`Tu as déjà ${MAX_PENDING_CLAIMS} demandes en attente.`, 429);

				const clubName = String(t.club_name ?? '');
				const { data: claim, error } = await db.from('meetup_tournament_claims').upsert({
					tournament_id: t.id, player_id: uid, club_name: clubName, from_organizer: owner, message,
					status: 'pending', created_at: nowIso, decided_at: null,
				}, { onConflict: 'tournament_id,player_id' }).select('id, player_id, club_name, from_organizer').single();
				if (error) throw error;

				const known = await counted(db.from('meetup_tournament_claims').select('id', { count: 'exact', head: true })
					.eq('player_id', uid).eq('status', 'approved').ilike('club_name', likeExact(clubName)));
				if ((known ?? 0) > 0) {
					const moved = await approveClaim(db, claim as ClaimRow, nowIso);
					return json({ ok: true, status: 'approved', moved });
				}
				const shaped = shapeTournament(t as Record<string, unknown>);
				await mailMod(`Pétanque Meet : ${clubName} réclame ses concours`, [
					[`<b>${esc(clubName)}</b>`, mailLine(shaped.label, shaped.commune, shaped.title)].filter(Boolean).join(' · '),
					`« ${esc(message)} »`,
					`Compte : ${esc(await emailOf(db, uid) ?? '?')}`,
					`Numéro du club au calendrier : ${esc(String(shaped.contact_phone ?? 'aucun'))}`,
				], `${MOD_URL}?q=${await queueToken(nowMs + QUEUE_LINK_MS)}`);
				return json({ ok: true, status: 'pending' });
			}

			case 'moderate_claim': {
				if (!isAdmin(body.adminKey) && !await isQueueToken(body.pass, nowMs)) return bad('forbidden', 403);
				if (!isUuid(body.claimId)) return bad('bad request');
				const c = await must(db.from('meetup_tournament_claims')
					.select('id, player_id, club_name, from_organizer, status').eq('id', body.claimId).maybeSingle());
				if (!c) return bad('unknown claim', 404);
				if (c.status !== 'pending') return bad('Demande déjà traitée.', 409);
				const what = String(body.do ?? '');
				if (what === 'approve') {
					const moved = await approveClaim(db, c as ClaimRow, nowIso);
					await mailClaimer(db, c as ClaimRow, true, moved);
					return json({ ok: true, moved });
				}
				if (what === 'reject') {
					await must(db.from('meetup_tournament_claims').update({ status: 'rejected', decided_at: nowIso }).eq('id', c.id));
					await mailClaimer(db, c as ClaimRow, false, 0);
					return json({ ok: true });
				}
				return bad('unknown do');
			}

			// The page behind the poster and report mails. The token is per tournament.
			case 'mod_get_tournament': {
				if (!isUuid(body.tournamentId) || !await isTToken(body.tournamentId, body.token)) return bad('forbidden', 403);
				const t = await must(db.from('meetup_tournaments').select(T_EMBED).eq('id', body.tournamentId).maybeSingle());
				if (!t) return bad('unknown tournament', 404);
				const row = t as Record<string, unknown>;
				let posterPreview: string | null = null;
				if (row.poster_path && (row.poster_status === 'pending' || row.poster_status === 'approved')) {
					const bucket = row.poster_status === 'pending' ? 'posters-pending' : 'posters';
					const { data: signed } = await db.storage.from(bucket).createSignedUrl(String(row.poster_path), 3600);
					posterPreview = signed?.signedUrl ?? null;
				}
				const reports = await must(db.from('meetup_tournament_reports')
					.select('reason, note, created_at').eq('tournament_id', body.tournamentId).order('created_at'));
				return json({ tournament: shapeTournament(row), posterPreview, reports: reports ?? [] });
			}

			// approve_poster / reject_poster: the image. restore: show it again,
			// reports cleared. remove: cancel and hide. ban_organizer: remove + ban,
			// every open game and tournament of theirs hidden.
			case 'moderate_tournament': {
				if (!isUuid(body.tournamentId) || !await isTToken(body.tournamentId, body.token)) return bad('forbidden', 403);
				const t = await must(db.from('meetup_tournaments')
					.select('id, organizer_id, organizer_ip, poster_path, poster_status, poster_has_thumb').eq('id', body.tournamentId).maybeSingle());
				if (!t) return bad('unknown tournament', 404);
				const what = String(body.do ?? '');
				const path = t.poster_path as string | null;
				if (what === 'approve_poster') {
					if (!path || t.poster_status !== 'pending') return bad('Aucune affiche en attente.', 409);
					const { data: file, error: dlErr } = await db.storage.from('posters-pending').download(path);
					if (dlErr || !file) throw dlErr ?? new Error('poster download');
					const { error: upErr } = await db.storage.from('posters')
						.upload(path, file, { contentType: path.endsWith('.png') ? 'image/png' : 'image/jpeg', cacheControl: '31536000', upsert: true });
					if (upErr) throw upErr;
					if (t.poster_has_thumb) {
						const { data: small } = await db.storage.from('posters-pending').download(thumbOf(path));
						if (small) {
							await db.storage.from('posters')
								.upload(thumbOf(path), small, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
						}
					}
					await must(db.from('meetup_tournaments').update({ poster_status: 'approved', updated_at: nowIso }).eq('id', t.id));
					await db.storage.from('posters-pending').remove([path, thumbOf(path)]);
				} else if (what === 'reject_poster') {
					await must(db.from('meetup_tournaments')
						.update({ poster_status: path ? 'rejected' : t.poster_status, poster_path: null, poster_has_thumb: false, updated_at: nowIso }).eq('id', t.id));
					await dropPosters(db, [path]);
				} else if (what === 'restore') {
					await must(db.from('meetup_tournament_reports').delete().eq('tournament_id', t.id));
					await must(db.from('meetup_tournaments').update({ hidden: false, updated_at: nowIso }).eq('id', t.id));
				} else if (what === 'remove' || what === 'ban_organizer') {
					await must(db.from('meetup_tournaments').update({ hidden: true, status: 'cancelled', updated_at: nowIso }).eq('id', t.id));
					await must(db.from('meetup_partner_searches').delete().eq('tournament_id', t.id));
					if (what === 'ban_organizer') {
						await ban(db, t.organizer_id as string, t.organizer_ip as string | null, t.id as string);
						await must(db.from('meetup_tournaments').update({ hidden: true, updated_at: nowIso })
							.eq('organizer_id', t.organizer_id).eq('status', 'open'));
						await must(db.from('meetup_events').update({ hidden: true, updated_at: nowIso })
							.eq('organizer_id', t.organizer_id).eq('status', 'open'));
					}
				} else {
					return bad('unknown do');
				}
				return json({ ok: true });
			}

			// The moderator's queue, behind the admin key: posters waiting, then games
			// and tournaments with reports, each with its usual mail link.
			// Mails the moderator a 7-day pass to the queue: no key to remember.
			case 'mod_send_link': {
				if (!ADMIN_KEY || !MOD_EMAIL) return bad('forbidden', 403);
				const { data: sent } = await db.rpc('meetup_bump_quota',
					{ p_kind: 'ip', p_subject: 'mod-link', p_day: parisDay(), p_creates: 1, p_joins: 0 });
				if (typeof sent === 'number' && sent > QUEUE_LINKS_PER_DAY) return bad('Trop de liens demandés aujourd’hui. Réessaie demain.', 429);
				await mailMod('Pétanque Meet : accès à la modération', [
					'Voici ton lien vers la file de modération. Il reste valable 7 jours.',
					'Si tu n’as rien demandé, ignore ce message.',
				], `${MOD_URL}?q=${await queueToken(nowMs + QUEUE_LINK_MS)}`);
				return json({ ok: true });
			}

			case 'mod_list': {
				if (!isAdmin(body.adminKey) && !await isQueueToken(body.pass, nowMs)) return bad('forbidden', 403);
				const tCutoff = new Date(nowMs - T_SHOWN_AFTER_START_MS).toISOString();
				const countBy = (rows: Record<string, unknown>[] | null, key: string): Map<string, number> => {
					const m = new Map<string, number>();
					for (const r of rows ?? []) m.set(r[key] as string, (m.get(r[key] as string) ?? 0) + 1);
					return m;
				};

				const tReps = await must(db.from('meetup_tournament_reports').select('tournament_id').limit(5000));
				const tCounts = countBy(tReps, 'tournament_id');
				const { data: pending, error: pErr } = await db.from('meetup_tournaments').select(T_EMBED)
					.eq('poster_status', 'pending').gte('last_starts_at', tCutoff).order('created_at').limit(100);
				if (pErr) throw pErr;
				const seen = new Set((pending ?? []).map((r) => r.id as string));
				const missing = [...tCounts.keys()].filter((id) => !seen.has(id)).slice(0, 100);
				const { data: reported } = missing.length
					? await db.from('meetup_tournaments').select(T_EMBED).in('id', missing).gte('last_starts_at', tCutoff)
					: { data: [] };
				const tournaments = [];
				for (const r of [...(pending ?? []), ...(reported ?? [])] as Record<string, unknown>[]) {
					const id = String(r.id);
					let preview: string | null = null;
					if (r.poster_status === 'pending' && r.poster_path) {
						const { data: signed } = await db.storage.from('posters-pending').createSignedUrl(String(r.poster_path), 3600);
						preview = signed?.signedUrl ?? null;
					}
					tournaments.push({ ...shapeTournament(r), reports: tCounts.get(id) ?? 0, preview,
						link: `${MOD_URL}?t=${id}&k=${await tToken(id)}` });
				}

				const eReps = await must(db.from('meetup_reports').select('event_id').limit(5000));
				const eCounts = countBy(eReps, 'event_id');
				const eIds = [...eCounts.keys()].slice(0, 100);
				const { data: evs } = eIds.length
					? await db.from('meetup_events').select(EMBED).in('id', eIds).gte('ends_at', nowIso).order('starts_at')
					: { data: [] };
				const events = [];
				for (const r of (evs ?? []) as Record<string, unknown>[]) {
					const id = String(r.id);
					events.push({ ...shapeEvent(r), reports: eCounts.get(id) ?? 0, link: `${MOD_URL}?e=${id}&k=${await modToken(id)}` });
				}
				// Pending club claims, with what the moderator needs to call the club.
				const pend = await must(db.from('meetup_tournament_claims')
					.select('id, tournament_id, player_id, club_name, from_organizer, message, created_at')
					.eq('status', 'pending').order('created_at').limit(50));
				const claims = [];
				for (const c of (pend ?? []) as Record<string, unknown>[]) {
					const t = await must(db.from('meetup_tournaments').select(T_EMBED).eq('id', c.tournament_id).maybeSingle());
					const count = await counted(db.from('meetup_tournaments').select('id', { count: 'exact', head: true })
						.eq('organizer_id', c.from_organizer).ilike('club_name', likeExact(String(c.club_name))));
					claims.push({
						id: c.id, club_name: c.club_name, message: c.message, created_at: c.created_at,
						email: await emailOf(db, String(c.player_id)), clubTournaments: count ?? 0,
						tournament: t ? shapeTournament(t as Record<string, unknown>) : null,
					});
				}
				return json({ tournaments, events, claims });
			}

			// By hand; upload_poster also prunes on every call.
			case 'admin_prune_posters': {
				if (!isAdmin(body.adminKey)) return bad('forbidden', 403);
				return json({ ok: true, pruned: await prunePosters(db, nowMs) });
			}

			case 'leave': {
				const ids = identities(await whoAmI(), body.playerId);
				if (!isUuid(body.eventId) || !ids.length) return bad('bad request');
				await leaveEvent(db, body.eventId, ids);
				return json({ ok: true });
			}

			// One-off OSM import (scripts/seed-meetup-spots.mjs). Admin-keyed so the
			// service_role key never has to sit on a laptop; routing it through the
			// same merge path also makes re-running it a no-op.
			case 'seed_spots': {
				if (!isAdmin(body.adminKey)) return bad('forbidden', 403);
				const rows = Array.isArray(body.spots) ? body.spots : [];
				if (rows.length > 200) return bad('batch too large');
				const countSpots = async (): Promise<number> =>
					(await db.from('meetup_spots').select('id', { count: 'exact', head: true })).count ?? 0;
				const before = await countSpots();
				for (const raw of rows as Record<string, unknown>[]) {
					const lat = Number(raw.lat), lng = Number(raw.lng);
					if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
					await db.rpc('meetup_upsert_spot', {
						p_lat: lat, p_lng: lng, p_organizer: null, p_source: 'osm',
						p_osm_id: raw.osmId ? String(raw.osmId) : null,
						p_label: String(raw.label ?? ''), p_commune: String(raw.commune ?? ''),
					});
				}
				// Counted, not inferred: the script's idempotence proof is "second
				// run creates 0", so a guessed number would prove nothing.
				return json({ ok: true, seen: rows.length, created: (await countSpots()) - before });
			}

			// Cleanup hatch for scripts/check-rencontres.mjs, which writes real rows
			// against production. Without it the guard would silt up the live map.
			case 'admin_purge_player': {
				if (!isAdmin(body.adminKey)) return bad('forbidden', 403);
				if (!isUuid(body.targetPlayerId)) return bad('bad targetPlayerId');
				await must(db.from('meetup_signups').delete().eq('player_id', body.targetPlayerId));
				// Signups cascade from the event; spots go last, once nothing points at them.
				await must(db.from('meetup_events').delete().eq('organizer_id', body.targetPlayerId));
				const tours = await must(db.from('meetup_tournaments').select('poster_path').eq('organizer_id', body.targetPlayerId));
				await dropPosters(db, (tours ?? []).map((t) => t.poster_path as string | null));
				await must(db.from('meetup_tournaments').delete().eq('organizer_id', body.targetPlayerId));
				await must(db.from('meetup_tournament_reports').delete().eq('reporter_id', body.targetPlayerId));
				await must(db.from('meetup_tournament_follows').delete().eq('player_id', body.targetPlayerId));
				await must(db.from('meetup_partner_searches').delete().eq('player_id', body.targetPlayerId));
				await must(db.from('meetup_partner_contacts').delete().eq('player_id', body.targetPlayerId));
				await must(db.from('meetup_partner_contact_quota').delete().eq('player_id', body.targetPlayerId));
				await must(db.from('meetup_partner_reports').delete().eq('reporter_id', body.targetPlayerId));
				await must(db.from('meetup_spots').delete().eq('first_organizer', body.targetPlayerId).eq('source', 'user'));
				await must(db.from('meetup_quota').delete().eq('subject', body.targetPlayerId));
				// Every create charged two counters, the player AND the IP. Clearing only the
				// player leaves the guard's runs banning its own machine for the rest of the
				// day, with an empty map as the only symptom. Same caller, same hash.
				const purgeIp = await ipKey(req);
				if (purgeIp) await db.from('meetup_quota').delete().eq('subject', purgeIp);
				return json({ ok: true });
			}

			// ---- partner searches: a player, or two who need a third, look for teammates for one
			// contest of a tournament. The number is never listed: partner_contact gives it to one
			// signed-in player at a time, counted. A search goes with its contest's start.

			// { tournamentId } -> the searches still ahead, without numbers.
			case 'list_partner_searches': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				await purgePartnerSearches(db, nowIso);
				const t = await must(db.from('meetup_tournaments').select('status, hidden')
					.eq('id', body.tournamentId).maybeSingle());
				if (!partnerTournamentOpen(t)) return json({ searches: [] });
				const { data, error } = await db.from('meetup_partner_searches').select(P_COLS)
					.eq('tournament_id', body.tournamentId).eq('hidden', false).gt('contest_starts_at', nowIso)
					.order('contest_starts_at').order('created_at').limit(100);
				if (error) throw error;
				const uid = await whoReads();
				const rows = (data ?? []) as Record<string, unknown>[];
				const counts = await partnerContactCounts(db, rows.filter((r) => uid && r.player_id === uid).map((r) => r.id as string));
				return json({ searches: rows.map((r) => shapePartnerSearch(r, uid, counts.get(String(r.id)))) });
			}

			// { tournamentId, poster, contestStartsAt, format, category, level, note, phone, name }.
			// One per player per tournament: posting again updates it.
			case 'post_partner_search': {
				if (!isUuid(body.tournamentId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				const name = cleanName(body.name);
				if (!name) return bad('Prénom invalide (2 à 24 caractères, sans lien).');
				const t = await must(db.from('meetup_tournaments').select('id, contests, status, hidden')
					.eq('id', body.tournamentId).maybeSingle());
				if (!t || t.hidden || t.status !== 'open') return bad('Ce concours n’est plus en ligne.', 409);
				const fields = partnerFields(body, t.contests, nowMs, isOffensive);
				if (typeof fields === 'string') return bad(fields);
				const ip = await ipKey(req);
				if (await isBanned(db, uid, ip, true)) return bad(BANNED, 403);
				await purgePartnerSearches(db, nowIso);
				const own = await must(db.from('meetup_partner_searches').select('id, hidden')
					.eq('tournament_id', t.id).eq('player_id', uid).maybeSingle());
				if (own?.hidden) return bad('Ton annonce sur ce concours a été masquée après des signalements.', 403);
				if (!own) {
					const count = await counted(db.from('meetup_partner_searches').select('id', { count: 'exact', head: true })
						.eq('player_id', uid));
					if ((count ?? 0) >= P_MAX_OPEN) {
						return bad(`Tu as déjà ${P_MAX_OPEN} annonces en ligne. Fermes-en une dans « Agenda ».`, 429);
					}
					if (await overQuota(db, req, uid, 'creates')) return bad("Trop d'annonces aujourd'hui. Réessaie demain.", 429);
				}
				const row = { tournament_id: t.id, player_id: uid, player_ip: ip, first_name: name, ...fields };
				let { data: saved, error } = own
					? await db.from('meetup_partner_searches').update(row).eq('id', own.id).select(P_COLS).single()
					: await db.from('meetup_partner_searches').insert(row).select(P_COLS).single();
				// The count above can be raced; the table's trigger cannot.
				if (error && isOpenCapError(error)) {
					return bad(`Tu as déjà ${P_MAX_OPEN} annonces en ligne. Fermes-en une dans « Agenda ».`, 429);
				}
				// Two posts at once on one tournament: the second updates the first.
				if (error && (error as { code?: string }).code === '23505') {
					({ data: saved, error } = await db.from('meetup_partner_searches').update(row)
						.eq('tournament_id', t.id).eq('player_id', uid).select(P_COLS).single());
				}
				if (error) throw error;
				return json({ search: shapePartnerSearch(saved as Record<string, unknown>, uid, 0) });
			}

			// { searchId }: its author closes it ("J'ai trouvé"); the number goes with it.
			case 'close_partner_search': {
				if (!isUuid(body.searchId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				const { error } = await db.from('meetup_partner_searches').delete().eq('id', body.searchId).eq('player_id', uid);
				if (error) throw error;
				return json({ ok: true });
			}

			// { searchId } -> { phone }. A number asked again costs nothing; new ones are capped.
			case 'partner_contact': {
				if (!isUuid(body.searchId)) return bad('bad request');
				const uid = await whoAmI();
				if (!uid) return bad(LOGIN, 401);
				await purgePartnerSearches(db, nowIso);
				const s = await must(db.from('meetup_partner_searches')
					.select('id, player_id, phone, hidden, contest_starts_at, meetup_tournaments!inner(status, hidden)')
					.eq('id', body.searchId).maybeSingle());
				const gone = contactRefusal('gone')!;
				if (!s || s.hidden || Date.parse(String(s.contest_starts_at)) <= nowMs
					|| !partnerTournamentOpen(s.meetup_tournaments as { status?: unknown; hidden?: unknown })) {
					return bad(gone.error, gone.status);
				}
				if (s.player_id === uid) return json({ phone: s.phone });
				const ip = await ipKey(req);
				if (await isBanned(db, uid, ip, false)) return bad(BANNED, 403);
				// Checked and counted under one lock: parallel requests cannot pass the caps.
				const { data: taken, error } = await db.rpc('partner_contact_take', {
					p_search: s.id, p_player: uid, p_ip: ip, p_max_player: P_CONTACTS_PER_DAY, p_max_ip: P_CONTACTS_PER_IP_DAY,
				});
				if (error) throw error;
				const refused = contactRefusal(taken);
				if (refused) return bad(refused.error, refused.status);
				return json({ phone: s.phone });
			}

			// { searchId, reason }: mailed to the moderator; two reporters from two IPs hide it.
			case 'report_partner_search': {
				if (!isUuid(body.searchId)) return bad('bad request');
				const playerId = await whoAmI();
				if (!playerId) return bad(LOGIN, 401);
				const reason = String(body.reason ?? '');
				if (!P_REASONS.includes(reason)) return bad('Motif inconnu.');
				const s = await must(db.from('meetup_partner_searches').select(`${P_COLS}, hidden`)
					.eq('id', body.searchId).maybeSingle());
				if (!s) return bad('unknown search', 404);
				const ip = await ipKey(req);
				if (ip) {
					// One daily cap across games, tournaments and searches.
					const since = new Date(nowMs - 86400_000).toISOString();
					let total = 0;
					for (const table of ['meetup_reports', 'meetup_tournament_reports', 'meetup_partner_reports']) {
						const count = await counted(db.from(table).select('id', { count: 'exact', head: true })
							.eq('reporter_ip', ip).gte('created_at', since));
						total += count ?? 0;
					}
					if (total >= REPORT_IP_CAP) return bad('Trop de signalements aujourd’hui. Réessaie demain.', 429);
				}
				const { error } = await db.from('meetup_partner_reports')
					.insert({ search_id: s.id, reporter_id: playerId, reporter_ip: ip, reason });
				if (error && error.code !== '23505') throw error;
				if (error) return json({ ok: true });
				const reports = await must(db.from('meetup_partner_reports').select('reporter_ip').eq('search_id', s.id));
				const all = reports ?? [];
				const ips = new Set(all.map((r) => r.reporter_ip).filter(Boolean));
				let hidden = Boolean(s.hidden);
				const enoughIps = ipQuotaEnabled() ? ips.size >= P_HIDE_IPS : true;
				if (!hidden && all.length >= P_HIDE_REPORTERS && enoughIps) {
					await must(db.from('meetup_partner_searches').update({ hidden: true }).eq('id', s.id));
					hidden = true;
				}
				const label = P_REASON_LABEL[reason] ?? reason;
				const tour = await must(db.from('meetup_tournaments').select(T_EMBED).eq('id', s.tournament_id).maybeSingle());
				if (tour) {
					await mailTournament(shapeTournament(tour as Record<string, unknown>),
						`<b>Annonce de partenaire : ${esc(label)}</b> — ${all.length} signalement(s)${hidden ? ', <b>annonce masquée</b>' : ''}.`
							+ `<br>${esc(String(s.first_name))} (${esc(String(s.poster))}, ${esc(String(s.format))}, ${esc(String(s.level))}) : « ${esc(String(s.note ?? ''))} »`,
						`Pétanque Meet : signalement d'annonce (${label})`);
				}
				return json({ ok: true });
			}

			// { adminKey, searchId, hidden }: the moderator hides a search, or shows it again.
			case 'moderate_partner_search': {
				if (!isAdmin(body.adminKey)) return bad('forbidden', 403);
				if (!isUuid(body.searchId)) return bad('bad request');
				const { error } = await db.from('meetup_partner_searches').update({ hidden: body.hidden !== false }).eq('id', body.searchId);
				if (error) throw error;
				return json({ ok: true });
			}

			default:
				return bad(`unknown action '${action}'`);
		}
	} catch (e) {
		console.error(e);
		return json({ error: 'server error' }, 500);
	}
});
