/**
 * PETANQUE — 2-player transport over Supabase Realtime (no game server). Mirrors billard/net.ts:
 * both peers derive the terrain seed from the room id, the host (smallest id) is side 0 and throws
 * the first jack, and only THROWS travel — never per-frame state.
 *
 * One deliberate difference from billard, and the reason this file is not a copy. Billard trusts
 * pure lockstep, which assumes sin/cos/sqrt agree bit-for-bit across JS engines. That is not
 * guaranteed, and pétanque runs far longer per throw (a boule flies, bounces, then rolls for
 * seconds over a hashed terrain), so any divergence has time to grow. Here the host is authoritative
 * at rest: once the boules stop it broadcasts their positions AND the resulting rules state, and the
 * guest adopts both. That is one message per throw, about 7 boules of floats — negligible next to
 * the aim stream, and it makes drift structurally impossible rather than merely unlikely.
 *
 * Broadcast is fire-and-forget: a phone that dozes for two seconds misses whatever was sent
 * meanwhile, and both boards then wait on each other forever. So every move carries its index `n`,
 * each board applies moves strictly in order, and a board that waits asks (`need`) for what it lacks.
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../data/site';
import type { Match13 } from './rules13';

export const MAX_PLAYERS = 2;
const MAX_ROOMS = 24;
const SYNC_WAIT_MS = 600;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no ambiguous chars (0/O, 1/I/L)
/* Every room and the lobby carry the protocol in their name. Raise it with any change to how the
   pitch is laid or how a boule plays: a tab left open on the old page then never meets a new one,
   which would roll the same throw on another ground. 2: uneven pitches and boule makes. 3: FIPJP 2027, the
   jack and the circle 50 cm from the boards, a missed jack thrown again by the other side. */
const ROOMS = 'petanque3';

/** `boule` is the shop model the peer throws (shop.ts); absent from older clients. */
export interface PetanquePeer { id: string; name: string; boule?: string; }

/** A thrown boule: velocity only. Angles would need sin/cos, which peers may round differently.
 *  `n` is the move's index in the match, shared by both boards (absent from pre-resync clients). */
export interface ThrowMsg { vx: number; vy: number; vz: number; spin?: number; jack: boolean; n?: number; }

/** The jack placed by hand after an illegal throw. */
export interface PlaceMsg { x: number; y: number; n?: number; }

/** "I have applied `n` moves": the other board resends its own moves from `n` on. */
export interface NeedMsg { n: number; }

/**
 * Live aim, streamed while the opponent draws back so the other screen can show their arc forming.
 * Cosmetic only — never touches the simulation. `live` false means they let go or are not aiming.
 */
export interface AimMsg { yaw: number; power: number; loft: number; live: boolean; }

/**
 * Host ruling at rest. `bs` is flat [x, y, z, live] per boule in simulation order, so the guest can
 * adopt positions without trusting its own float path; `match` is the rules state the host derived.
 */
export interface SyncMsg { bs: number[]; match: Match13; n?: number; rng?: number; }

export interface PetanqueMatchNet {
	roomId: string;
	code: string | null; // shareable code when joined via a code, else null
	selfId: string;
	isHost: () => boolean;
	sendThrow: (t: ThrowMsg) => void;
	onThrow: (cb: (t: ThrowMsg) => void) => void;
	sendPlace: (p: PlaceMsg) => void;
	onPlace: (cb: (p: PlaceMsg) => void) => void;
	sendAim: (a: AimMsg) => void;
	onAim: (cb: (a: AimMsg) => void) => void;
	sendSync: (s: SyncMsg) => void;
	onSync: (cb: (s: SyncMsg) => void) => void;
	sendNeed: (m: NeedMsg) => void;
	onNeed: (cb: (m: NeedMsg) => void) => void;
	/** false while the socket is down; true again once the channel has rejoined. */
	onLink: (cb: (up: boolean) => void) => void;
	onPeers: (cb: (peers: PetanquePeer[]) => void) => void;
	leave: () => void;
}

let client: SupabaseClient | null = null;
function getClient(): SupabaseClient | null {
	if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
	// 20/s: the aim stream sends ~12 messages a second on top of the odd throw.
	// 15 s heartbeat (default 25): a dead mobile socket is noticed, and rejoined, sooner.
	if (!client) client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { realtime: { params: { eventsPerSecond: 20 }, heartbeatIntervalMs: 15000 } });
	return client;
}

export const multiplayerAvailable = (): boolean => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const makeCode = (): string => Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');

/** Deterministic terrain seed shared by both peers (FNV-1a over the room id). */
export function seedFromRoom(roomId: string): number {
	let h = 2166136261;
	for (let i = 0; i < roomId.length; i++) { h ^= roomId.charCodeAt(i); h = Math.imul(h, 16777619); }
	return h >>> 0;
}

const randomId = (): string => `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

interface PresMeta { id: string; name: string; boule?: string; }

/** All player ids in the room (including self), sorted — smallest is the host / side 0. */
function allIds(ch: RealtimeChannel, selfId: string): string[] {
	const state = ch.presenceState<PresMeta>();
	const ids = new Set<string>([selfId]);
	for (const key of Object.keys(state)) for (const m of state[key]) ids.add(m.id);
	return [...ids].sort();
}

function peersOf(ch: RealtimeChannel, selfId: string): PetanquePeer[] {
	const state = ch.presenceState<PresMeta>();
	const peers: PetanquePeer[] = [];
	for (const key of Object.keys(state)) for (const m of state[key]) if (m.id !== selfId) peers.push({ id: m.id, name: m.name, ...(m.boule ? { boule: m.boule } : {}) });
	return peers;
}

/** `onStatus` keeps firing after the first join: the socket rejoins by itself after a drop. */
function subscribeAndSync(ch: RealtimeChannel, selfId: string, onStatus: (status: string) => void = () => {}): Promise<PetanquePeer[]> {
	return new Promise((resolve) => {
		let done = false;
		const finish = () => { if (done) return; done = true; resolve(peersOf(ch, selfId)); };
		ch.on('presence', { event: 'sync' }, finish);
		ch.subscribe((status) => {
			onStatus(status);
			if (status === 'SUBSCRIBED') setTimeout(finish, SYNC_WAIT_MS);
			else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resolve([]);
		});
	});
}

interface Callbacks {
	throw?: (t: ThrowMsg) => void;
	place?: (p: PlaceMsg) => void;
	aim?: (a: AimMsg) => void;
	sync?: (s: SyncMsg) => void;
	need?: (m: NeedMsg) => void;
	link?: (up: boolean) => void;
	peers?: (p: PetanquePeer[]) => void;
}

async function openRoom(c: SupabaseClient, roomId: string, name: string, code: string | null, boule: string, selfId = randomId()): Promise<PetanqueMatchNet | null> {
	const ch = c.channel(roomId, { config: { presence: { key: selfId }, broadcast: { self: false } } });
	const cb: Callbacks = {};
	ch.on('broadcast', { event: 'throw' }, ({ payload }) => cb.throw?.(payload as ThrowMsg));
	ch.on('broadcast', { event: 'place' }, ({ payload }) => cb.place?.(payload as PlaceMsg));
	ch.on('broadcast', { event: 'aim' }, ({ payload }) => cb.aim?.(payload as AimMsg));
	ch.on('broadcast', { event: 'sync' }, ({ payload }) => cb.sync?.(payload as SyncMsg));
	ch.on('broadcast', { event: 'need' }, ({ payload }) => cb.need?.(payload as NeedMsg));
	ch.on('presence', { event: 'sync' }, () => cb.peers?.(peersOf(ch, selfId)));

	// The boule rides on presence: known before any move, and shown again after every rejoin.
	const meta: PresMeta = { id: selfId, name, boule };
	let joined = false;
	const onStatus = (status: string): void => {
		if (!joined) return;
		if (status === 'SUBSCRIBED') {
			void ch.track(meta); // presence does not survive the drop: show up again
			cb.link?.(true);
		} else cb.link?.(false);
	};
	const peers = await subscribeAndSync(ch, selfId, onStatus);
	if (peers.length >= MAX_PLAYERS) { await ch.unsubscribe(); return null; } // room full
	await ch.track(meta);
	joined = true;

	return {
		roomId,
		code,
		selfId,
		isHost: () => allIds(ch, selfId)[0] === selfId,
		sendThrow: (t) => { void ch.send({ type: 'broadcast', event: 'throw', payload: t }); },
		onThrow: (fn) => { cb.throw = fn; },
		sendPlace: (p) => { void ch.send({ type: 'broadcast', event: 'place', payload: p }); },
		onPlace: (fn) => { cb.place = fn; },
		sendAim: (a) => { void ch.send({ type: 'broadcast', event: 'aim', payload: a }); },
		onAim: (fn) => { cb.aim = fn; },
		sendSync: (s) => { void ch.send({ type: 'broadcast', event: 'sync', payload: s }); },
		onSync: (fn) => { cb.sync = fn; },
		sendNeed: (m) => { void ch.send({ type: 'broadcast', event: 'need', payload: m }); },
		onNeed: (fn) => { cb.need = fn; },
		onLink: (fn) => { cb.link = fn; },
		onPeers: (fn) => { cb.peers = fn; fn(peersOf(ch, selfId)); },
		leave: () => { joined = false; void ch.untrack().then(() => ch.unsubscribe()); },
	};
}

/* ---------- the lobby: who is around ---------- */

/** What a player is doing: in the online menu, waiting in quick match, waiting for a friend, playing. */
export type LobbyState = 'browse' | 'wait' | 'friend' | 'play';
/** Counts include the local player; `wait` is how many sit in quick match, ready to be joined. */
export interface LobbyCounts { total: number; wait: number; play: number; selfWaiting: boolean; }
export interface Lobby { set: (s: LobbyState) => void; leave: () => void; }

/**
 * One shared presence channel for everyone with the online tab open (not the whole page: each
 * connection counts against the Realtime quota, and players vs the AI need no count). Only presence,
 * no broadcast: a join or a state change is one small message.
 * `pool` splits the crowd: an event page counts, and quick-matches, only its own players.
 */
export function joinLobby(onCounts: (c: LobbyCounts) => void, pool = ''): Lobby | null {
	const c = getClient();
	if (!c) return null;
	const selfId = randomId();
	const ch = c.channel(pool ? `${ROOMS}-lobby-${pool}` : `${ROOMS}-lobby`, { config: { presence: { key: selfId } } });
	let state: LobbyState = 'browse';
	let ready = false;
	const count = (): void => {
		const all = ch.presenceState<{ state: LobbyState }>();
		const n: LobbyCounts = { total: 0, wait: 0, play: 0, selfWaiting: state === 'wait' };
		for (const key of Object.keys(all)) {
			const s = all[key][all[key].length - 1]?.state;
			n.total++;
			if (s === 'wait') n.wait++;
			if (s === 'play') n.play++;
		}
		onCounts(n);
	};
	ch.on('presence', { event: 'sync' }, count);
	ch.subscribe((status) => {
		if (status !== 'SUBSCRIBED') return;
		ready = true;
		void ch.track({ state });
	});
	return {
		set: (s) => { if (s === state) return; state = s; if (ready) void ch.track({ state }); },
		leave: () => { void ch.untrack().then(() => ch.unsubscribe()); },
	};
}

/** First-connected matchmaking: the first room with a free slot, among the rooms of `pool`. */
export async function joinRandom(name: string, boule: string, pool = ''): Promise<PetanqueMatchNet | null> {
	const c = getClient();
	if (!c) return null;
	for (let slot = 0; slot < MAX_ROOMS; slot++) {
		const m = await openRoom(c, pool ? `${ROOMS}-q-${pool}-${slot}` : `${ROOMS}-q-${slot}`, name, null, boule);
		if (m) return m;
	}
	return null;
}

/** Back into a room after a page reload, under the same id: the host is the smallest id, so a new
 *  one could swap the seats mid-match. */
export async function rejoinRoom(name: string, boule: string, roomId: string, code: string | null, selfId: string): Promise<PetanqueMatchNet | null> {
	const c = getClient();
	if (!c) return null;
	return openRoom(c, roomId, name, code, boule, selfId);
}

/** Join (or create) the room for a shared friend code. */
export async function joinByCode(name: string, boule: string, code: string): Promise<PetanqueMatchNet | null> {
	const c = getClient();
	if (!c) return null;
	const norm = code.trim().toUpperCase();
	if (!norm) return null;
	return openRoom(c, `${ROOMS}-c-${norm}`, name, norm, boule);
}
