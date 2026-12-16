import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import {
	makeTerrain, ampFor, SURFACES, SURFACE_IDS, heightAt, PITCH_W, PITCH_L, type SurfaceId, type Terrain, type TerrainOpts,
} from './terrain';
import {
	makeBoule, makeJack, place, stepSim, isSettled, throwVelocity, STANDARD_KIT,
	type Sim, type Boule, type Impact, type Velocity, type Kit,
} from './engine';
import { breathRadius, pointIn, landingOf, aimAt, struckOf } from './breath';
import {
	initMatch13, applyJack, applyPlacedJack, applySettled, finishEnd, jackCheck, pointHolder, endScore, other, countNow, edgeGap, TOUCH_GAP,
	MIN_JACK, MAX_JACK, JACK_LO, JACK_HI, EDGE, BOULES_PER_SIDE, type Match13, type Side, type Played,
} from './rules13';
import { planThrow, planJack, jackThrow, JACK_SPREAD_PLAYER, launch } from './ai';
import { swayAt, swayAmp } from './sway';
import {
	buildPitch3D, bakeBouleEnv, makeBouleMesh, groundRing, groundLabel, makeMarker, makeHalo, arcMesh, arcRibbon, slideChevrons, predictThrow, pathTint,
	aimCamera, headCamera, topCamera, laneFrame, verticalFov, haloRadius, haloFloorFor, zoomWalk,
	elevationForBoard, boardForElevation, addLights, makeFx, wx, wz, makeContactShadow, layFlat, makeMarks, sinkOf, MARK_SPEED,
	HEAD_DIST_MIN, HEAD_DIST_MAX, HEAD_PITCH_MIN, HEAD_PITCH_MAX,
	BOULE_R, CIRCLE_R, WALK_MAX, EYE_H, ZOOM_EYE, ZOOM_VFOV, BAR_AT, BAR_LABEL_Y, type Pitch3D, type Fx, type Lights, type Marks,
} from './render3d';
import { petanqueLevels } from './levels';
import {
	makeCourse, makeEventCourse, courseMax, stationBodies, gradeShot, encodeDaily, COURSE_CIRCLE, STATIONS, MAX_DAILY_SCORE,
	CLEARED, CARREAU,
	type DailyCourse, type Grade,
} from './daily';
import {
	joinRandom, joinByCode, rejoinRoom, makeCode, seedFromRoom, multiplayerAvailable, joinLobby,
	type PetanqueMatchNet, type AimMsg, type SyncMsg, type ThrowMsg, type PlaceMsg, type Lobby, type LobbyCounts,
} from './net';
import * as sfx from './sfx';
import { preloadTown, type DecorId } from './decors';
import { loadEquipped, modelOf, kitOf, otherLook, decorOf, jackColorOf, type Equipped, type BouleLook, type ShopItem } from './shop';
import { platformOf, gameStore, gameHref, type GameAd, type Platform, type PromoSpot } from './promo';
import { usePointerDrag } from '../usePointerDrag';
import { isTypingTarget } from '../../lib/keyboard';
import { trackGame as trackGameRaw, trackEvent as trackEventRaw } from '../../lib/analytics';
import { withExpert } from '../../lib/difficulty';
import { useLevels } from '../../lib/useLevels';
import { usePlayClock } from '../../lib/usePlayClock';
import { formatScore, fmtCentis } from '../../lib/scoreFormat';
import { DAILY_LB } from '../../data/dailyLb';
import { getDaily, loadDailyRun, saveDailyRun, playerName } from '../../lib/leaderboard';
import { challengeWeekday } from '../../lib/day';
import { detectGameLang, storedGameLang, saveGameLang, announceGameLang, nextGameLang, type GameLang } from '../../lib/gameLang';
import { STRINGS, LANG_KEY, TIP_URL, COFFEE_URL, type Strings } from './i18n';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import { getEventLeaderboard } from '../../lib/scores';
import ModeToggle from '../../components/ModeToggle';
import Celebration, { useCelebration } from '../../components/Celebration';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ShopPanel from './ShopPanel';

// Test aim (?visee=cercle): no sway, a breathing circle times the release (breath.ts); nothing saved, ranked or counted.
const VISEE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('visee') === 'cercle';
const trackGame: typeof trackGameRaw = (...a) => { if (!VISEE) trackGameRaw(...a); };
const trackEvent: typeof trackEventRaw = (...a) => { if (!VISEE) trackEventRaw(...a); };

/* =====================================================
   PETANQUE — React island, 3D pitch (three.js).
   Le point de pose du doigt sur la planche d'envol — un pavé fixe posé en bas au centre — décide de
   l'angle : plus on part d'en bas, plus on plombe ; le haut de la planche est rasant. Puis glisser
   vers le haut = puissance, latéral = direction.
   La caméra est libre et ne touche plus au tir. Tête-à-tête en 13, 3 boules,
   règle officielle (celui qui n'a pas le point rejoue).
   Moteur pur et testé dans ./engine + ./rules13 ; ce fichier ne fait que le piloter.
   ===================================================== */

type Status = 'aim' | 'rolling' | 'placing' | 'end' | 'over';

/* ---------- online: moves and resume ---------- */

type Move = { kind: 'throw'; msg: ThrowMsg & { n: number } } | { kind: 'place'; msg: PlaceMsg & { n: number } };
/** The board at rest after `n` moves. `bs` is flat [x, y, z, side, live] per body, in sim order. */
interface RestSnap { n: number; bs: number[]; rng: number; match: Match13; status: Status; }
/** What a reload needs to walk back into the same match, same seat. */
interface OnlineResume { at: number; room: string; code: string | null; selfId: string; side: Side; opp: string | null; rest: RestSnap; mine: Move[]; }

const RESUME_MAX_MS = 15 * 60 * 1000;
const NEED_EVERY_MS = 4000;

function loadResume(key: string): OnlineResume | null {
	try {
		const r = JSON.parse(sessionStorage.getItem(key) ?? 'null') as OnlineResume | null;
		return r && Date.now() - r.at < RESUME_MAX_MS ? r : null;
	} catch { return null; }
}
function clearResume(key: string): void {
	try { sessionStorage.removeItem(key); } catch { /* private mode */ }
}

const HUMAN: Side = 0;
const AI: Side = 1;
const STEP = 1000 / 60;

/** What a match is laid from. `difficulty` (0-100) makes the pitch uneven; absent, it is even. */
interface MatchCfg { seed: number; surface: SurfaceId; amp: number; target: number; slope?: number; difficulty?: number }

const DIFF_ORDER = ['facile', 'moyen', 'difficile'] as const;
type DiffKey = (typeof DIFF_ORDER)[number] | 'expert';
/* Difficulty = AI skill + surface + how uneven the pitch is (0-100, terrain.ts), as the app's levels:
   bosses and craters, patches of other grounds, stones, a loose gravel bed, rougher as it rises. */
const DIFFS: Record<DiffKey, { skill: number; surface: SurfaceId; pitch: number }> = {
	facile: { skill: 0.34, surface: 'terre-battue', pitch: 12 },
	moyen: { skill: 0.62, surface: 'gravier-fin', pitch: 35 },
	difficile: { skill: 0.86, surface: 'gravier-gros', pitch: 58 },
	expert: { skill: 0.95, surface: 'gravier-gros', pitch: 80 },
};

/* Online: neutral ground, so neither seat is favoured, and the app's pitch for it. */
const ONLINE_PITCH = 35;

/* The ground, chosen by hand. FREE PLAY ONLY: the levels ladder, the daily course and the online
   seat keep the surface and the pitch they were measured on, or their targets would not mean the
   same thing. 'auto' hands the choice back to the difficulty. */
const PITCHES = [10, 30, 50, 70, 90] as const;

const GROUND_KEY = 'petanque-ground';
type GroundPick = { surface: SurfaceId | 'auto'; pitch: number | 'auto' };
const GROUND_0: GroundPick = { surface: 'auto', pitch: 'auto' };

function loadGround(): GroundPick {
	try {
		const raw = localStorage.getItem(GROUND_KEY);
		if (!raw) return GROUND_0;
		const v = JSON.parse(raw) as Partial<GroundPick>;
		return {
			surface: v.surface === 'auto' || SURFACE_IDS.includes(v.surface as SurfaceId) ? v.surface as SurfaceId | 'auto' : 'auto',
			// An old pick saved a relief name instead: it reads as auto.
			pitch: (PITCHES as readonly unknown[]).includes(v.pitch) ? v.pitch as number : 'auto',
		};
	} catch {
		return GROUND_0;
	}
}

/* Where the launch pad sits along the bottom edge, 0 = left, 1 = right, one value per screen
   orientation: 30 % of a 390 px phone and of a 1000 px desktop are not the same reach. Portrait
   starts right, under a right thumb, so the finger that pulls climbs the edge and not the lane. */
const PAD_KEY = 'petanque-pad-x';
const PAD_GRIP_KEY = 'petanque-pad-grip'; // the grip pulses until it has been shown once
type PadOrient = 'portrait' | 'landscape';
type PadX = Record<PadOrient, number>;
const PAD_X_0: PadX = { portrait: 1, landscape: 0.5 };
const PAD_SNAPS = [0, 0.5, 1];
const PAD_SNAP_R = 0.08;
const PAD_EDGE = 12; // px, same margin the pad's width clamp leaves
const PAD_GAP = 8; // px kept clear of a side gauge
const PAD_HEAD = 40; // px above the pad: power bar then state line
const PAD_GRIP_W = 22;
// The app ad in the free side of the band (Pétanque Game, or Pétanque Scan). Closed for the session with its ×.
const PROMO_KEY = 'petanque-promo-shut';
const TUTO_KEY = 'petanque-tuto-throw'; // set once the player has thrown a boule by themselves
const EFFET_KEY = 'petanque-effet'; // expert mode: where the finger lands across the board gives spin
// Across the board, from its centre: a middle band throws straight, the edges give full spin.
const EFFET_DEAD = 0.3;
const spinAcross = (box: { left: number; right: number }, x: number): number => {
	const f = (x - (box.left + box.right) / 2) / ((box.right - box.left) / 2);
	const a = Math.min(1, Math.max(0, (Math.abs(f) - EFFET_DEAD) / (1 - EFFET_DEAD - 0.1)));
	return Math.round(Math.sign(f) * a * 100) / 100; // two decimals: the wire and both boards agree
};
const PROMO_MIN = 104; // px — narrower and the name no longer fits on one line
const PROMO_NARROW = 190; // px — below, the picture goes on top of the words
/** Whether Pétanque Game's ad keeps its line at this card size. Measured over fr/en/es, with 10 px to
 *  spare: the line fits from 200 px wide on a 140 px band, 210 on 120, 240 on 110. */
const promoLineFits = (w: number, h: number): boolean => w >= 250 || (w >= 220 && h >= 120) || (w >= 210 && h >= 140);
const NBSP = String.fromCharCode(160);
/** « Gratuit sur Google Play › », breaking only before the store's name. */
const storeCall = (t: Strings, store: string): string => `${t.gameFree} ${store.replace(/ /g, NBSP)}${NBSP}›`;
const PROMO_MAX = 280;

function loadPadX(): PadX {
	try {
		const v = JSON.parse(localStorage.getItem(PAD_KEY) ?? 'null') as Partial<PadX> | null;
		const ok = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 1;
		return {
			portrait: ok(v?.portrait) ? v.portrait : PAD_X_0.portrait,
			landscape: ok(v?.landscape) ? v.landscape : PAD_X_0.landscape,
		};
	} catch {
		return PAD_X_0;
	}
}

const padOrient = (): PadOrient => (window.innerHeight > window.innerWidth ? 'portrait' : 'landscape');

const MIN_SPEED = 3.0;
const MAX_SPEED = 10.5;
const POWER_PX = 190; // vertical drag for full power
const YAW_PER_PX = 0.0021;
/* Derived, not chosen: the circle and the jack may sit against opposite touchlines, so the widest
   legal throw is the full pitch width across the shortest legal jack distance. The old hand-picked
   0.42 rad was under that — some legal jacks were simply not aimable, which is what "des fois on
   n'arrive pas à viser le cochonnet" was. */
const YAW_MAX = Math.atan2(PITCH_W, MIN_JACK); // 0.588 rad, 34 deg
const PITCH_PER_PX = 0.0042;
/* The camera is free; the AIM is what is bounded. Wide enough to look back over the shoulder — the
   loft no longer rides on the pitch, so nothing about the throw is lost by turning around. */
const CAM_YAW_MAX = 2.8;
const CAM_PITCH_LOW = 0.02;
const CAM_PITCH_HIGH = 1.35;
/* The game view stands the eye up and aims it with lookAt, so `pitch` never reached the pose. This
   is what makes the tilt move the picture: a fraction of the pitch, as a height on the look target.
   Full tilt is about +-25 degrees, enough to read as looking up or down without ever putting the
   target behind the eye. */
const LOOK_TILT_K = 0.45;
const PITCH_NEUTRAL = 0.55;
const CAM_DIST = 2.7;
const ROLL_PITCH = 0.40; // the view lifts while the boules run, whatever loft was chosen
const LOOK_TAU = 0.18;
const PITCH_TAU = 0.25;
const ZOOM_TAU = 0.30;
const ZOOM_DRAG_TAU = 0.08; // under a thumb, the slow ease reads as lag
const ZOOM_STEP = 0.2; // per press, so five taps cross the whole range
const LOOK_FAR = 7.5; // m ahead when there is no jack yet to look at
const LOOK_MIN = 2.2; // m the look target keeps in front of the eye, however far you walked
const AI_THINK_MS = 700;
/* The AI's hand on the pad, press to release, after its think time: the opponent's turn has to be
   seen on the pad, not only read in a label. */
const FOE_GESTURE_MS = 950;
const END_CARD_MS = 2800;
const END_TABLE_MS = 6000; // the end-of-end card carries a table of six rows — reading it takes longer
const STATION_CARD_MS = END_CARD_MS; // time to read the grade; "Continuer" skips it
const ROLL_CAP = 24; // s of simulated roll before we call it settled anyway
const AIM_SEND_MS = 80; // ~12 aim frames a second, same rate billard settled on
const AIM_STALE_MS = 2500; // stop drawing their arc if the stream dries up (tab hidden, drop)
const ONLINE_SURFACE: SurfaceId = 'gravier-fin'; // neutral ground, so neither seat is favoured
const TOUCH_M = 0.01; // the target counts as touched once it has actually shifted
const LB_ID = (gameId: string): string => `${gameId}-t`;

const DUST: Record<SurfaceId, number> = {
	'terre-battue': 0xc08a52,
	'gravier-fin': 0xa8a49a,
	'gravier-gros': 0x807a70,
	sable: 0xe8d2a0,
};

const LOFT_0 = 0.55; // rad — where the loft sits before the first throw, mid-board

/* Aim sway: the landing point runs a slowly turning figure 8 while the pad is held (see sway.ts).
   Only the landing marker moves; the path is deliberately not drawn on the ground. */

type BandId = 'roulette' | 'demi' | 'portee' | 'plomb';
const LOFT_BAND = (e: number): BandId =>
	e > 1.0 ? 'plomb' : e > 0.7 ? 'portee' : e > 0.42 ? 'demi' : 'roulette';

/* The graduations drawn on the launch board. Four, not a continuous ruler: what the thumb has to
   find is a band, and a band is what the labels name.
   `t` is the LOFT parameter (0 grazing, 1 plomb), which is not the same as its place on screen: the
   board is drawn upside down on purpose, so t = 1 is at the BOTTOM. Starting the gesture low and
   swinging all the way up is the lob; starting near the seam is the flat roll. */
/** The graduation nearest a press height (0 top .. 1 bottom). */
const bandOf = (t: number): BandId => BOARD_MARKS.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)).id;
const BOARD_MARKS: readonly { t: number; id: BandId }[] = [
	{ t: 0.04, id: 'roulette' },
	{ t: 0.32, id: 'demi' },
	{ t: 0.62, id: 'portee' },
	{ t: 0.93, id: 'plomb' },
];

/* Three views, and only the first one throws: the launch board is drawn over it, and a view that
   does not stand behind the circle has no direction to give. */
const VIEW_ORDER = ['jeu', 'tete', 'dessus'] as const;
type ViewKey = (typeof VIEW_ORDER)[number];
const VIEW_ICON: Record<ViewKey, string> = { jeu: '👁', tete: '🔍', dessus: '🛩' };
/* Horizontal intent, converted to three's vertical fov per aspect. A boule 13 m out measured 4 px
   across at the stock 58 deg, which is what "on ne voit pas les boules au loin" was. */
const VIEW_HFOV: Record<ViewKey, number> = { jeu: 62, tete: 44, dessus: 74 };
const FOV_TAU = 0.22;

const JACK_AIM_R = 0.45; // m — the target ring for the jack throw, a bullseye on the lane

/* The loading preview: the place without a match — sky, decor and a neutral pitch — while the level
   progression answers. Nothing on it claims a surface, a length or a score: the HUD is hidden. */
const PREVIEW_SEED = 0x5eed;
const PREVIEW_R = 13; // m, orbit radius round the pitch centre
const PREVIEW_Y = 4.2; // m, eye height
const PREVIEW_TURN = 0.06; // rad/s — slow enough to read as a camera move, not a spin
const PREVIEW_FOV = 50;

/* The ring runs right up to the window's lines, which are drawn on the ground: a ring that stopped
   a metre short of a visible line read as a bug. The edges are a real gamble, and that is the rule's
   own answer — a jack out of the window goes to the opponent to place. A THROWN jack carries
   JACK_SPREAD_PLAYER, and a speed error stretches outwards. Measured over 480 deals per distance
   (every surface x 3 reliefs x 40 seeds), share landing outside the 6-10 m window, with the jack
   released from the hand (engine `release`):
     6.15 m 22.5 %   6.30 m 5.2 %   6.40 m 3.3 %   6.50 m 1.0 %
     8.80 m  0.4 %   9.00 m 1.9 %   9.15 m 1.9 %   9.60 m 15.6 %   9.85 m 36.9 %
   It used to stop at ~2 % either side (6.5 / 9 m); the player now picks the risk. */
const AIM_LO = JACK_LO, AIM_HI = JACK_HI;

const AIM_DEAD_PX = 8; // sideways slack before a power pull counts as a direction change
/* The launch board: a FIXED pad, centred on the bottom edge, where a full-width band used to take
   30 % of the canvas. The band was the largest object on screen and almost all of it was empty.
   The height is the one number that may not shrink freely — at 90 px a thumb crossed two
   graduations by landing 25 px off, which is what sized the old board and still holds. The values
   live in the CSS below; the hit test reads the element, so there is one source of truth. */
const BOARD_PAD_PX = 10; // the top and bottom bands reach the ends of the board, not a hair short

const HEAD_DIST_0 = 4.2; // m — where the orbit starts when you open the head view
const HEAD_PITCH_0 = 0.62;

/* The end-of-end review. `finishEnd` advances the match in the same beat it scores it, so by the
   time the card is up the circle has already jumped to where the jack was and the game view is
   sitting at the NEXT end with its back to the boules just counted — measured as 7 live bodies
   with every one of them projected off-frame. The verdict has to be shown ON the layout it judges,
   so the end seats the head orbit on it and the card docks aside instead of covering it. */
const END_PITCH = 0.9; // rad — looking down on the layout, near a plan without being straight down
const END_FIT = 1.3; // margin on the fitted distance, so nothing sits on the frame edge

const ARC_NEAR = 1.5; // m — arc points nearer than this are in the hand, not in the flight

const sumGrades = (g: Grade[]): number => g.reduce<number>((a, b) => a + b, 0);

const dist2 = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
	Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

interface Scene3D {
	renderer: THREE.WebGLRenderer;
	scene: THREE.Scene;
	camera: THREE.PerspectiveCamera;
	pitch: Pitch3D;
	lights: Lights;
	fx: Fx;
	marks: Marks; // craters where bodies came down on a ground that gives, cleared with the end
	bodies: THREE.Group; // boules + jack
	meshes: THREE.Mesh[]; // index-aligned with sim.bs
	marker: THREE.Mesh;
	pointer: THREE.Mesh; // the daily's "shoot this one" arrow, over the target boule
	circle: THREE.Group; // the throwing circle, re-laid on the terrain whenever it moves
	rings: THREE.Group; // legal jack window, shown while throwing or placing it
	laidAt: { x: number; y: number; t: Terrain } | null; // circle AND terrain both groups were built for
	ray: THREE.Group; // the opponent's aim, online only
	rayAt: number; // `seen` of the aim message the ray was built from
	jackAim: THREE.Group; // where the jack is being aimed, from the top view
	jackAimAt: { x: number; y: number } | null; // the spot that ring was sampled on the terrain for
	dists: THREE.Group; // one see-through ring per boule, centred on the jack — who holds the point
	distsKey: string; // the head those rings were sampled for; they are rebuilt when it changes
	halos: THREE.Mesh[]; // index-aligned with sim.bs — see makeHalo
	shades: THREE.Mesh[]; // index-aligned too — the contact shadow under each body
	arcAir: THREE.Mesh | null;
	arcRoll: THREE.Mesh | null;
}

/* Halo colours are the HUD's, not the boules': a steel boule and a bronze one are the same grey
   dot at 10 m, and the player has to know whose is whose to read the point. */
/* Ours · theirs · the jack, seen from this player (Pétanque Game): blue and orange, since green and red ran together
   for the colour-blind, some 8 % of men. */
const HALO = [0x3a9cff, 0xff7a2e, 0xffe14d];
const haloOf = (side: number, me: Side): number => (side === -1 ? HALO[2] : HALO[side === me ? 0 : 1]);
/* Once all is still, each side's nearest boule rings wider, the one holding the point beating: with every ring
   alike a beginner could not tell who had the point (Pétanque Game, after Codex's review). */
const BEST_WIDE = 1.25, BEST_BEAT = 0.25, BEST_HZ = 0.9;
const HALO_PER_M = 0.016; // ring radius per metre of camera distance — ~20 px on a 700 px canvas
const HALO_MIN_R = 0.09; // m, so it never shrinks inside a boule up close
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/* One ring per boule, centred on the jack: the smallest one holds the point, and every ring inside
   the opponent's first is a point. Six of them cross, so they are thin and see-through — the head
   they explain has to stay readable through them. */
const DIST_TUBE = 0.014;
const DIST_ALPHA = 0.45;

/* One pointer, three surfaces: the bottom strip is the arm, the rest of the image turns the camera,
   and while the jack is being aimed or placed by hand the whole canvas points at the ground. */
type DragMode = 'arm' | 'look' | 'place' | 'jackaim';
interface Drag { mode: DragMode; x0: number; y0: number; a0: number; b0: number }

/* The walk-up before a throw. Only a timer: the existing walk easing does the whole move. */
const INTRO_OUT = 0.9; // s zooming out to the head
const INTRO_HOLD = 0.8; // s held on it
const INTRO_BACK = 0.7; // s coming back
const INTRO_STOP = 1.8; // m — a head closer than this is already readable, so no walk-up
const INTRO_ZOOM = 0.85; // not quite the stop: the walk-up shows the head, it does not inspect it
/* The look after a boule has come to rest — "va voir ce que ça a donné". Same machinery, shorter
   and closer: this one is a verdict, not a walk-up, so it goes all the way in. The AI waits it out
   (see `aiAtRef`), otherwise its next throw lands while the eye is still up the lane. */
const REVIEW_OUT = 0.55;
const REVIEW_HOLD = 0.7;
const REVIEW_BACK = 0.55;
const REVIEW_MS = (REVIEW_OUT + REVIEW_HOLD + REVIEW_BACK) * 1000;
type IntroStage = 'out' | 'hold' | 'back';
/** `hold` and `back` are carried, in ms: the walk-up and the review run the same three stages on
 *  different clocks. */
interface Intro { stage: IntroStage; until: number; hold: number; back: number }

/** One boule in the end-of-end table: how far from the jack, edge to edge, and whether it scored. */
interface BouleRow { side: Side; d: number; counts: boolean }
interface EndCard { text: string; mine: boolean; rows: BouleRow[]; note?: string } // note: why the match ended early

/**
 * The end-of-end table, in the umpire's order. Which boules count is asked of `endScore` rather
 * than re-derived here: a table that disagreed with the score it sits next to would be worse than
 * no table at all. Sorted ascending, the winner's first `points` boules ARE the scoring ones.
 */
function bouleTable(bs: readonly Played[], jack: Played): BouleRow[] {
	if (!jack.live) return [];
	const rows = bs
		.filter((b) => b.live && (b.side === 0 || b.side === 1))
		.map((b) => ({ side: b.side as Side, d: edgeGap(b, jack), counts: false }))
		.sort((a, b) => a.d - b.d);
	const res = endScore(bs as Played[], jack);
	let left = res.points;
	for (const r of rows) r.counts = res.side !== null && r.side === res.side && left-- > 0;
	return rows;
}

/* The daily is a shooting course, not a match: one boule per station, graded 5/3/1/0. `target` and
   `targetAt` are the boule to knock out and where it stood before the shot — the grade is the
   difference between the two, so it has to be captured when the station is laid. */
interface DailyState {
	course: DailyCourse;
	event: boolean; // the tournament's course: replayable, its own board, no daily run saved
	grades: Grade[];
	target: Boule | null;
	targetAt: { x: number; y: number } | null;
}

/** Who else is around, in the online lobby. `counts` include the local player, so they are removed. */
function LobbyLine({ counts, waiting = false, t }: { counts: LobbyCounts | null; waiting?: boolean; t: Strings }) {
	if (!counts) return <span className="pe-mp-lobby">{t.lobbySearching}</span>;
	const others = counts.total - 1;
	if (others <= 0) {
		return <span className="pe-mp-lobby">{waiting ? t.lobbyNobody : t.lobbyNobodyInvite}</span>;
	}
	return (
		<span className="pe-mp-lobby">
			<span className="pe-mp-dot" aria-hidden="true" />
			{t.lobbyOthers(others, counts.play)}
		</span>
	);
}

/** The end-of-end table: everything on the ground, nearest first, scoring boules marked. */
function BouleTable({ rows, mySide, t }: { rows: readonly BouleRow[]; mySide: Side; t: Strings }) {
	return (
		<div className="pe-table">
			<span className="pe-table-cap">{t.tableCap}</span>
			<ol>
				{rows.map((r, i) => (
					<li key={i} className={r.counts ? 'won' : ''}>
						<span style={{ color: hex(haloOf(r.side, mySide)) }}>●</span>
						<span>{r.side === mySide ? t.you : t.adv}</span>
						<span className="pe-table-d">{r.d < TOUCH_GAP ? t.touches : r.d < 1 ? `${Math.round(r.d * 100)} cm` : `${r.d.toFixed(2)} m`}</span>
						<span className="pe-table-pt">{r.counts ? '★' : ''}</span>
					</li>
				))}
			</ol>
		</div>
	);
}

/** Pétanque Game's ad for one spot: where it leads, the store's name, the app icon. */
type GameLink = { href: string; store: string; icon: string };

/** Under a finished match: the tip jar and one of our apps (Pétanque Game when `game` is given), in a
 *  new tab so the result stays. */
function TipCard({ t, gameId, from = 'end', app = true, game = null }: {
	t: Strings; gameId: string; from?: string; app?: boolean; game?: GameLink | null;
}) {
	return (
		<div className="pe-tip">
			{(COFFEE_URL || TIP_URL) && (
				<>
					<span className="pe-tip-title">{t.tipTitle}</span>
					<span className="pe-tip-row">
						{COFFEE_URL && <a className="pe-tip-btn" href={COFFEE_URL} target="_blank" rel="noopener"
							onClick={() => trackEvent('tip_click', { from: gameId, where: from, what: 'coffee' })}>{t.coffeeBtn}</a>}
						{TIP_URL && <a className="pe-tip-btn" href={TIP_URL} target="_blank" rel="noopener"
							onClick={() => trackEvent('tip_click', { from: gameId, where: from, what: 'drink' })}>{t.tipBtn}</a>}
					</span>
					<span className="pe-tip-wink">{t.tipWink}</span>
				</>
			)}
			{app && (game ? (
				<a className="pe-tip-game" href={game.href} target="_blank" rel="noopener"
					onClick={() => trackEvent('promo_click', { from: gameId, to: 'petanque-game', where: from })}>
					<img src={game.icon} alt="" width={40} height={40} />
					<span>
						<small>{t.gameTitle}</small>
						<b>Pétanque Game</b>
						<em>{storeCall(t, game.store)}</em>
					</span>
				</a>
			) : (
				<a className="pe-tip-app" href={t.scannerHref} target="_blank" rel="noopener"
					onClick={() => trackEvent('promo_click', { from: gameId, to: 'petanque-scanner' })}>
					<span>{t.scannerTitle}</span> {t.scannerBtn} ›
				</a>
			))}
		</div>
	);
}

const killMesh = (m: THREE.Mesh | null): void => {
	if (!m) return;
	m.geometry.dispose();
	(m.material as THREE.Material).dispose();
	m.parent?.remove(m);
};

/** A sphere drawn from the inside only: round a body at `at`, it shows as a rim around it, whatever the view. */
const outlineShell = (at: THREE.Vector3, r: number, opacity: number): THREE.Mesh => {
	const m = new THREE.Mesh(
		new THREE.SphereGeometry(r, 24, 16),
		new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, opacity, depthWrite: false }),
	);
	m.position.copy(at);
	return m;
};

const killGroup = (g: THREE.Group): void => {
	for (const c of [...g.children]) {
		g.remove(c);
		const m = c as THREE.Mesh;
		m.geometry?.dispose();
		((m.material as THREE.SpriteMaterial | undefined)?.map)?.dispose();
		(m.material as THREE.Material | undefined)?.dispose();
	}
};

/** A partner event's own page: its name and logo on the pitch, its sponsors on boards round it. */
export interface PetanqueEvent {
	/** Short id: the page keeps its own language choice under it. */
	id: string;
	title: string;
	logo: string;
	boards: readonly string[];
	/** The event's title, on a raised banner behind each end. */
	banner?: string;
	/** Language the page opens in, whatever was picked on the main game. */
	lang: GameLang;
}

export default function PetanqueGame({ gameId, event, gameAd }: { gameId: string; event?: PetanqueEvent; gameAd?: GameAd }) {
	const wrapRef = useRef<HTMLDivElement | null>(null);
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const armElRef = useRef<HTMLDivElement | null>(null); // the launch pad, read back for the hit test
	const previewRef = useRef(false); // the loading preview owns the camera; no match is laid
	const snapRef = useRef<HTMLCanvasElement | null>(null); // the preview's last frame, cross-faded out
	const padXRef = useRef<PadX>(PAD_X_0);
	const padRangeRef = useRef({ lo: 0, hi: 0, c: 0 }); // px the pad's left edge may travel, c = centred
	const padGripRef = useRef<{ x0: number; left0: number } | null>(null);
	/* The eye steps to the side AWAY from the pad. The arc's near end bows towards the shoulder's
	   opposite side of the screen, so a pad on the right needs the eye on the right, or the finger
	   pulling power covers the very arc it is shaping. */
	const shoulderRef = useRef<1 | -1>(1);
	const g3Ref = useRef<Scene3D | null>(null);
	const arcPtsRef = useRef<THREE.Vector3[]>([]);
	const sunForceRef = useRef<{ el: number; az: number; seed?: number } | null>(null); // measurement hook only
	const boardsRef = useRef(event?.boards); // stable for the page's life, read by the pitch builders
	const bannerRef = useRef(event?.banner);
	const poolRef = useRef(event?.id); // quick-match and lobby pool: an event page meets only its own players
	const barLabelRef = useRef<HTMLButtonElement | null>(null); // placed over the bar every frame
	/* What the player wears from the shop. The boule's make is read when a match is laid, so a boule
	   bought mid-match plays from the next one; the jack and the decor change at once. */
	const [equipped, setEquipped] = useState<Equipped>(loadEquipped);
	const equippedRef = useRef(equipped);
	const decorRef = useRef<DecorId>(decorOf(equipped));
	const looksRef = useRef<[BouleLook, BouleLook]>([modelOf(equipped.boule), otherLook(modelOf(equipped.boule))]);
	const oppBouleRef = useRef<string | null>(null); // the online opponent's boule, from its presence
	const myOnlineBouleRef = useRef<string | null>(null); // the boule our presence announced: we throw that one

	const simRef = useRef<Sim | null>(null);
	const matchRef = useRef<Match13>(initMatch13(13, HUMAN));
	const jackRef = useRef<Boule | null>(null);
	const prevRef = useRef<{ x: number; y: number; z: number }[]>([]);
	const impactsRef = useRef<Impact[]>([]);
	const accRef = useRef(0);
	const alphaRef = useRef(1);
	const rollTimeRef = useRef(0);

	const statusRef = useRef<Status>('aim');
	const diffRef = useRef<DiffKey>('moyen');
	const groundRef = useRef<GroundPick>(GROUND_0); // read by newGame, never by the loop
	const levelSkillRef = useRef(0.25); // the ladder's skill, read by the rAF loop
	const targetRef = useRef(13);
	const aiPendingRef = useRef(false);
	/** The AI's next boule, planned when its turn comes so its hand can act it out on the pad first. */
	const aiPlanRef = useRef<{ v: { vx: number; vy: number; vz: number }; m: Match13; start: number; board: number; power: number; yaw: number; shown?: boolean } | null>(null);
	const foeHandRef = useRef<HTMLDivElement | null>(null);
	const foeStartRef = useRef<HTMLDivElement | null>(null); // where the opponent's finger landed
	const foeTrailRef = useRef<HTMLDivElement | null>(null); // from there to the finger
	const foeFillRef = useRef<HTMLDivElement | null>(null);
	const aiAtRef = useRef(0);
	const endAtRef = useRef(0);
	const rngRef = useRef(1); // AI plan counter — one per throw, so two plans never coincide

	/* Camera and aim are two different things, and used to be one. The camera is free and reaches
	   nothing: look wherever you like, whenever you like.
	   The yaw is sampled off the camera the instant a drag starts on the board; from there the drag
	   owns it and the camera cannot take it back.
	   `aimLoftRef` is the elevation in radians, set by WHERE the finger landed on the board and then
	   frozen for the whole drag — the vertical axis of that gesture is already power.
	   Writers: `syncAim` (yaw only), the sample in `aimStart`, and the yaw steer in `aimMove`. */
	const dragRef = useRef<Drag | null>(null);
	const powerRef = useRef(0);
	const camYawRef = useRef(0);
	const camPitchRef = useRef(0.55);
	const aimYawRef = useRef(0);
	const aimLoftRef = useRef(LOFT_0);
	const aimDirtyRef = useRef(false);
	const swayRef = useRef<{ t0: number; amp: number; phase: number; turn0: number } | null>(null); // set while the pad is held
	const breathMeshRef = useRef<THREE.Mesh[]>([]);
	// The circle's centre and the body struck (its index), kept while the throw is the same: the circle breathes each frame, the aim holds.
	const breathAimRef = useRef<{ key: string; land: { x: number; y: number } | null; struck: number | null } | null>(null);
	const viewPitchRef = useRef(0.55);
	const pinchRef = useRef(false); // a second finger voids the gesture, it never aims
	/* Where the eye stands. `zoom` is a 0-1 dial, not metres: at 1 the eye has walked to ZOOM_DIST
	   of the head AND the field has narrowed to ZOOM_VFOV. Both halves together, because either
	   alone falls far short of making a boule readable. Inspection only. */
	const viewRef = useRef<ViewKey>('jeu');
	const zoomRef = useRef(0);
	const zoomViewRef = useRef(0);
	const zoomDragRef = useRef(false);
	const magRef = useRef(1); // what the zoom is worth, for the slider label
	const magShownRef = useRef(1); // ...and the last value pushed to state, so tick never reads it
	const lookRef = useRef(new THREE.Vector3());
	const wantLook = useRef(new THREE.Vector3());
	const placeRef = useRef<{ x: number; y: number } | null>(null);
	// The head view orbits on its own angles, so inspecting the boules can never move the throw.
	const headYawRef = useRef(0);
	const headPitchRef = useRef(HEAD_PITCH_0);
	const headDistRef = useRef(HEAD_DIST_0);
	const fovRef = useRef(0); // 0 means "snap on the next frame" — no zoom-in on load or mode change
	// Camera-space slide, in metres, so the verdict card can own a band of the screen without the
	// layout moving. Zero except during the end-of-end review; cleared by any view change.
	const headPanRef = useRef({ x: 0, y: 0 });
	const introRef = useRef<Intro | null>(null);
	// The view the end-of-end review borrowed, handed back when the next end starts. Null once it has
	// been given back, so a player who picks a view DURING the review keeps it.
	const viewBeforeEndRef = useRef<ViewKey | null>(null);
	const reviewUntilRef = useRef(0); // the AI holds off until the look at the last boule is over
	const distsRef = useRef(true); // the distance rings, mirrored to state for the button
	const turnKeyRef = useRef('');
	// Both jack phases borrow the top view and give it back: aiming the throw, then hand-placing if
	// the throw missed the window. One ref, because the two never overlap.
	const viewBeforeJackRef = useRef<ViewKey | null>(null);
	const jackAimRef = useRef<{ x: number; y: number } | null>(null);

	// Where every boule stood when the last boule left the hand: what a carreau is judged against.
	const throwFromRef = useRef<{ side: Side; at: { b: Boule; x: number; y: number }[] } | null>(null);

	// Daily. `dailyRef` is null in every other mode, which is what the settle branch tests on.
	const dailyRef = useRef<DailyState | null>(null);
	const startRef = useRef(0);
	const cardPauseRef = useRef<number | null>(null); // when the grade card went up: its time is not billed

	// Online. `mySideRef` is the seat this device plays; offline it is always HUMAN, so every
	// "is it mine" test can read it unconditionally.
	const netRef = useRef<PetanqueMatchNet | null>(null);
	const onlineRef = useRef(false);
	const startedOnlineRef = useRef(false);
	const mySideRef = useRef<Side>(HUMAN);
	const aimSentRef = useRef(0);
	const remoteAimRef = useRef<(AimMsg & { seen: number }) | null>(null);
	// The host settles before us, so its ruling can land while our own boules are still running.
	// Queued here and drained in onSettled, so a correction never interrupts a roll.
	const pendingSyncRef = useRef<SyncMsg | null>(null);
	// Frozen at match start: presence can briefly show us alone, and `isHost()` would then lie.
	const hostRef = useRef(false);
	const movesRef = useRef(0); // throws and placed jacks applied on this board; the same count on both
	const myMovesRef = useRef<Move[]>([]); // ours, kept to resend what the other board missed
	const inboxRef = useRef(new Map<number, Move>()); // moves waiting for their turn to be applied
	const lastSyncRef = useRef<SyncMsg | null>(null); // host: its last ruling, resent on request
	const restRef = useRef<RestSnap | null>(null);
	const drainRef = useRef<() => void>(() => {});
	const joinTokRef = useRef(0); // bumped on leave, so a rejoin that lands late is dropped
	const resumeKey = `petanque-online-${gameId}${event ? `-${event.id}` : ''}`;

	const [match, setMatch] = useState<Match13>(matchRef.current);
	const [status, setStatus] = useState<Status>('aim');
	const [power, setPower] = useState(0);
	/** The graduation the opponent's hand is on while it acts on the pad, else null. */
	const [foeBand, setFoeBand] = useState<string | null>(null);
	const [loft, setLoft] = useState(LOFT_0);
	const [armed, setArmed] = useState(false); // the board is held: the loft shown is now committed
	const [diff, setDiff] = useState<DiffKey>('moyen');
	// Restored here rather than in an effect: the landing effect lays a pitch straight away, and an
	// effect would get the saved ground back one deal too late.
	const [ground, setGround] = useState<GroundPick>(() => {
		groundRef.current = loadGround();
		return groundRef.current;
	});
	const [groundOpen, setGroundOpen] = useState(false);
	const [shopOpen, setShopOpen] = useState(false);
	const [padX, setPadX] = useState<PadX>(() => {
		padXRef.current = loadPadX();
		return padXRef.current;
	});
	// Laid out in px by layoutPad; null until the first measure, where the CSS centre stands in.
	// `label` is the state line's fraction of the width; `grip` the grip's left edge in px; `promo`
	// the free side of the band, or null when it is too narrow.
	const [padPos, setPadPos] = useState<{ left: number; label: number; grip: number; promo: { left: number; width: number; height: number } | null; mid: number } | null>(null);
	// The first-throw tutorial: a ghost finger doing the gesture on the pad, until the first real throw.
	const [tutoDone, setTutoDone] = useState(() => {
		try { return localStorage.getItem(TUTO_KEY) === '1'; } catch { return false; }
	});
	// What just changed, said on the pitch: who holds the point, whose turn it is. `key` replays it.
	const [announce, setAnnounce] = useState<{ lines: string[]; tone: 'me' | 'foe' | 'even'; key: number } | null>(null);
	const holderRef = useRef<Side | 'tie' | null>(null); // who held the point before the last boule
	const offeredRef = useRef(-1); // the end whose count-now offer was made: once an end
	const [promoShut, setPromoShut] = useState(() => {
		try { return sessionStorage.getItem(PROMO_KEY) === '1'; } catch { return false; }
	});
	const [platform] = useState<Platform>(() => platformOf(navigator.userAgent, navigator.maxTouchPoints || 0));
	const [padGrip, setPadGrip] = useState<'call' | 'idle' | 'held'>(() => {
		try { return localStorage.getItem(PAD_GRIP_KEY) ? 'idle' : 'call'; } catch { return 'idle'; }
	});
	// The match length, announced on the pitch as each match starts: levels play to 5, 7 or 9, not 13.
	const [goal, setGoal] = useState<{ target: number; key: number; surface: SurfaceId; pitch: number | null } | null>(null);
	const [over, setOver] = useState(false);
	const [view, setView] = useState<ViewKey>('jeu');
	const [zoom, setZoom] = useState(0);
	const [mag, setMag] = useState(1);
	const [card, setCard] = useState<EndCard | null>(null);
	const [countOffer, setCountOffer] = useState<number | null>(null); // points this side may count now, winning
	const [webglError, setWebglError] = useState(false);
	const [placeOk, setPlaceOk] = useState(false);
	// Mirrors `jackAimRef` for the confirm button. Written from gesture handlers only, never `tick`.
	const [jackAim, setJackAim] = useState<{ x: number; y: number } | null>(null);
	const [callArm, setCallArm] = useState(true); // the strip pulses until it has been used once
	const [dists, setDists] = useState(true);
	const [sound, setSound] = useState(() => sfx.isEnabled());
	const [effet, setEffet] = useState(() => { try { return localStorage.getItem(EFFET_KEY) === '1'; } catch { return false; } });
	const effetRef = useRef(effet);
	effetRef.current = effet;
	const spinRef = useRef(0); // the effet of the throw being drawn
	const [spin, setSpin] = useState(0);
	// No effet, no field: a throw without it is the very message the other board always got.
	const withSpin = useCallback((v: Velocity): Velocity => (spinRef.current ? { ...v, spin: spinRef.current } : v), []);
	const [barOpen, setBarOpen] = useState(false);
	// The UI language. Callbacks with empty deps read it through the ref.
	// An event page remembers its own pick, so a choice made on the main game never leaks into it.
	const langKey = event ? `${LANG_KEY}-${event.id}` : LANG_KEY;
	const [lang, setLang] = useState<GameLang>(() => (event ? storedGameLang(langKey) ?? event.lang : detectGameLang(langKey)));
	const t = STRINGS[lang];
	// Pétanque Game's ad, where its store is out for this platform; null leaves the spot to Pétanque Scan.
	const store = gameStore(platform, gameAd);
	const adFor = (spot: PromoSpot): GameLink | null => {
		const href = gameHref(platform, lang, spot, gameAd);
		return href && store && gameAd ? { href, store, icon: gameAd.icon } : null;
	};
	const gameBand = adFor('band');
	const gameEnd = adFor('end');
	const tRef = useRef<Strings>(t);
	tRef.current = t;
	useEffect(() => announceGameLang(lang), [lang]);

	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	const [dailyDone, setDailyDone] = useState(false);
	const [dailyScore, setDailyScore] = useState<number | null>(null);
	const [station, setStationNo] = useState(0);
	const [points, setPoints] = useState(0);
	const [elapsed, setElapsed] = useState(0); // centis

	const [mpPhase, setMpPhase] = useState<'off' | 'menu' | 'connecting' | 'waiting' | 'playing'>('off');
	// Who else is around, while the online tab is open (see joinLobby). Null until the lobby answers.
	const [lobbyCounts, setLobbyCounts] = useState<LobbyCounts | null>(null);
	const lobbyRef = useRef<Lobby | null>(null);
	const [mpCode, setMpCode] = useState<string | null>(null);
	const [mpOpp, setMpOpp] = useState<string | null>(null);
	const [mpMsg, setMpMsg] = useState<string | null>(null);
	const mpOppRef = useRef<string | null>(null);
	mpOppRef.current = mpOpp;
	const [linkDown, setLinkDown] = useState(false); // our socket dropped
	const [oppAway, setOppAway] = useState(false); // theirs did, or they reloaded
	const [mySide, setMySide] = useState<Side>(HUMAN);
	const [codeInput, setCodeInput] = useState('');

	const lv = useLevels(gameId, petanqueLevels);
	// Callback refs: the rAF loop and settle() must not take `lv` as a dep, or the loop restarts
	// every render and the physics freezes (see angry / billard).
	const lvActiveRef = useRef(false);
	lvActiveRef.current = lv.active;
	const lvFinishRef = useRef(lv.finish);
	lvFinishRef.current = lv.finish;

	const won = daily ? dailyDone : match.phase === 'match-done' && match.winner === mySide;
	const { celebrating } = useCelebration(won);

	/* ---------- scene ---------- */

	const initScene = useCallback((): boolean => {
		if (g3Ref.current) return true;
		if (!canvasRef.current) return false;
		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true });
		} catch {
			setWebglError(true);
			return false;
		}
		renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.PCFSoftShadowMap;

		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 220);
		const lights = addLights(scene);
		const bodies = new THREE.Group();
		scene.add(bodies);
		const marker = makeMarker(0x30d158);
		marker.visible = false;
		scene.add(marker);
		// Tip at the origin, base a unit above: scaled per frame, it hangs point-down over the target.
		const pointerGeo = new THREE.ConeGeometry(0.45, 1, 20);
		pointerGeo.rotateX(Math.PI);
		pointerGeo.translate(0, 0.5, 0);
		const pointer = new THREE.Mesh(pointerGeo, new THREE.MeshBasicMaterial({ color: 0xffd166 }));
		pointer.visible = false;
		scene.add(pointer);
		const circle = new THREE.Group();
		scene.add(circle);
		const rings = new THREE.Group();
		rings.visible = false;
		scene.add(rings);
		const ray = new THREE.Group();
		ray.visible = false;
		scene.add(ray);
		const jackAim = new THREE.Group();
		jackAim.visible = false;
		scene.add(jackAim);
		const dists = new THREE.Group();
		dists.visible = false;
		scene.add(dists);

		g3Ref.current = {
			renderer, scene, camera, lights, bodies, marker, pointer, circle, rings, laidAt: null, ray, rayAt: 0,
			jackAim, jackAimAt: null, dists, distsKey: '',
			pitch: null as unknown as Pitch3D, // filled by newGame, which always runs next
			fx: makeFx(scene),
			marks: makeMarks(scene),
			meshes: [], halos: [], shades: [], arcAir: null, arcRoll: null,
		};
		/* Size it now. The landing waits for the progression before laying a pitch, so the scene is
		   born after the resize observer's first call, which found nothing to size: the camera kept
		   aspect 1 and the per-aspect field (58 deg) until the next resize. */
		const wrap = wrapRef.current;
		if (wrap) {
			const w = wrap.clientWidth, h = wrap.clientHeight || Math.round(w * 0.625);
			renderer.setSize(w, h, false);
			camera.aspect = w / Math.max(1, h);
			camera.updateProjectionMatrix();
		}
		return true;
	}, []);

	/** Re-lay the throwing circle and the legal jack window on the terrain. Once per end. */
	const layGround = useCallback(() => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s) return;
		const c = matchRef.current.circle;
		killGroup(g.circle);
		killGroup(g.rings);
		g.circle.add(groundRing(s.t, c.x, c.y, CIRCLE_R, 0xf2e9d8));
		const dir = matchRef.current.dir;
		for (const [r, m] of [[JACK_LO, MIN_JACK], [JACK_HI, MAX_JACK]]) {
			// Dashed: they are rules drawn on the ground, not an object; solid read as a rope.
			g.rings.add(groundRing(s.t, c.x, c.y, r, 0xffd166, 0.016, 1, 0.3));
			// The legend stands on the line near a side line, clear of the lane the eye looks down.
			for (const lx of [PITCH_W - 0.35, 0.35]) {
				const dx = lx - c.x;
				if (Math.abs(dx) >= r) continue;
				const ly = c.y + dir * Math.sqrt(r * r - dx * dx);
				if (ly < 0.2 || ly > PITCH_L - 0.2) continue;
				const label = groundLabel(`${m} m`, '#ffd166');
				label.position.set(wx(lx), heightAt(s.t, lx, ly) + 0.16, wz(ly));
				g.rings.add(label as unknown as THREE.Mesh);
				break;
			}
		}
		g.laidAt = { x: c.x, y: c.y, t: s.t };
	}, []);

	const resize = useCallback(() => {
		const g = g3Ref.current, wrap = wrapRef.current;
		if (!g || !wrap) return;
		const w = wrap.clientWidth, h = wrap.clientHeight || Math.round(w * 0.625);
		g.renderer.setSize(w, h, false);
		g.camera.aspect = w / Math.max(1, h);
		g.camera.updateProjectionMatrix();
	}, []);

	/* ---------- bodies ---------- */

	const addBody = useCallback((b: Boule): Boule => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s) return b;
		s.bs.push(b);
		const m = b.side === -1 ? makeBouleMesh(-1, undefined, b.r, jackColorOf(equippedRef.current))
			: makeBouleMesh(b.side, looksRef.current[b.side], b.r);
		g.bodies.add(m);
		g.meshes.push(m);
		const h = makeHalo(haloOf(b.side, mySideRef.current));
		g.bodies.add(h);
		g.halos.push(h);
		const sh = makeContactShadow(b.r);
		g.bodies.add(sh);
		g.shades.push(sh);
		prevRef.current.push({ x: b.x, y: b.y, z: b.z });
		return b;
	}, []);

	const clearBodies = useCallback(() => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s) return;
		for (const m of [...g.meshes, ...g.halos, ...g.shades]) {
			g.bodies.remove(m);
			m.geometry.dispose();
			(m.material as THREE.Material).dispose();
		}
		g.meshes = [];
		g.halos = [];
		g.shades = [];
		g.marks.clear();
		s.bs = [];
		prevRef.current = [];
		jackRef.current = null;
	}, []);

	const clearArc = useCallback(() => {
		const g = g3Ref.current;
		if (!g) return;
		killMesh(g.arcAir); killMesh(g.arcRoll);
		g.arcAir = g.arcRoll = null;
		g.marker.visible = false;
		for (const k of breathMeshRef.current) killMesh(k);
		breathMeshRef.current = [];
	}, []);

	/** Back to the throwing view, feet at the circle, aim straight. Every mode entry runs this: a
	 *  player who left the camera on the top view would otherwise start the timed daily unable to
	 *  throw, and the chrono is the leaderboard tiebreak. */
	const resetCamera = useCallback(() => {
		viewRef.current = 'jeu';
		setView('jeu');
		viewBeforeJackRef.current = null;
		jackAimRef.current = null;
		setJackAim(null);
		introRef.current = null;
		reviewUntilRef.current = 0;
		dragRef.current = null;
		zoomRef.current = 0; zoomViewRef.current = 0; setZoom(0);
		magRef.current = 1; magShownRef.current = 1; setMag(1);
		camYawRef.current = 0; aimYawRef.current = 0;
		headYawRef.current = 0;
		headPitchRef.current = HEAD_PITCH_0;
		headDistRef.current = HEAD_DIST_0;
		fovRef.current = 0;
		lookRef.current.set(0, 0, 0); // zero means "snap", so a new pitch never gets a travelling shot
		turnKeyRef.current = '';
	}, []);

	/* ---------- a new game ---------- */

	/** The pitch for terrain `t`, dressed in the player's decor. An event page keeps the garden its
	 *  sponsors' boards were placed in. */
	const pitchFor = useCallback((g: Scene3D, t: Terrain): Pitch3D => {
		const decor: DecorId = poolRef.current ? 'jardin' : decorRef.current;
		const p = buildPitch3D(t, g.lights.setSun(t.seed, sunForceRef.current ?? undefined, decor),
			boardsRef.current, bannerRef.current, true, decor);
		g.scene.fog = p.fog ? new THREE.Fog(p.fog.color, p.fog.near, p.fog.far) : null;
		return p;
	}, []);

	/** Each side's make and look for the match about to be laid. The player throws their own boule,
	 *  except where the board must be fair (the daily plays the standard make, in the player's look);
	 *  online the opponent throws theirs; the AI throws the standard boule, in a look that never
	 *  passes for the player's. */
	const sidesFor = useCallback((fair: boolean): { kits?: [Kit, Kit]; looks: [BouleLook, BouleLook] } => {
		const me = mySideRef.current, foe = other(me);
		const mine = modelOf(onlineRef.current && myOnlineBouleRef.current ? myOnlineBouleRef.current : equippedRef.current.boule);
		const theirs = onlineRef.current && oppBouleRef.current ? modelOf(oppBouleRef.current) : null;
		const kits: [Kit, Kit] = [STANDARD_KIT, STANDARD_KIT];
		kits[me] = fair ? STANDARD_KIT : kitOf(mine);
		kits[foe] = theirs ? kitOf(theirs) : STANDARD_KIT;
		const looks: [BouleLook, BouleLook] = [mine, mine];
		const same = theirs && theirs.finish === mine.finish && theirs.pattern === mine.pattern && theirs.inlay === mine.inlay;
		looks[foe] = theirs && !same ? theirs : otherLook(mine);
		// Absent kits are the standard ones: an all-standard match stays bit for bit what it always was.
		return { looks, ...(kits[0] === STANDARD_KIT && kits[1] === STANDARD_KIT ? {} : { kits }) };
	}, []);

	/** The loading preview: sky, decor and a neutral pitch, so the page is alive while the level
	 *  progression answers. No match, so nothing here can be mistaken for the game to come. */
	const layPreview = useCallback(() => {
		if (!initScene()) return;
		const g = g3Ref.current;
		if (!g || g.pitch) return;
		const t = makeTerrain(PREVIEW_SEED, SURFACES['terre-battue'], 0.02);
		g.pitch = pitchFor(g, t);
		g.scene.add(g.pitch.group);
		previewRef.current = true;
		// Fade the place in from the empty sky-blue canvas rather than popping it.
		canvasRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
	}, [initScene, pitchFor]);

	/** The first real pitch replaces the preview by a cross-fade: the preview's last frame is copied
	 *  onto a 2D canvas laid over the game, and that copy fades out over the new scene. The old veil
	 *  started as a solid colour, which read as a flash. The copy must be taken in the same task as a
	 *  render: without preserveDrawingBuffer the WebGL buffer is gone once the frame is composited. */
	const endPreview = useCallback(() => {
		if (!previewRef.current) return;
		previewRef.current = false;
		const g = g3Ref.current, cv = canvasRef.current, snap = snapRef.current;
		if (!g || !cv || !snap) return;
		g.renderer.render(g.scene, g.camera);
		snap.width = cv.width;
		snap.height = cv.height;
		snap.getContext('2d')?.drawImage(cv, 0, 0);
		snap.style.transition = 'none';
		snap.style.opacity = '1';
		// Two frames in: the new pitch is built synchronously right after this, and the fade should
		// start once it is on screen, not while the main thread is still busy building it.
		requestAnimationFrame(() => requestAnimationFrame(() => {
			snap.style.transition = 'opacity 0.6s ease-out';
			snap.style.opacity = '0';
		}));
	}, []);

	/** Lay a fresh pitch and match. Shared by free play and by the levels ladder. */
	const layMatch = useCallback((cfg: MatchCfg): boolean => {
		if (!initScene()) return false;
		const g = g3Ref.current;
		if (!g) return false;
		endPreview();

		if (simRef.current) clearBodies();
		if (g.pitch) { g.scene.remove(g.pitch.group); g.pitch.dispose(); }
		const opts: TerrainOpts = {};
		if (cfg.slope !== undefined) opts.slope = cfg.slope;
		if (cfg.difficulty !== undefined) opts.difficulty = cfg.difficulty;
		const t = makeTerrain(cfg.seed, SURFACES[cfg.surface], cfg.amp, opts);
		g.pitch = pitchFor(g, t);
		g.scene.add(g.pitch.group);
		bakeBouleEnv(g.renderer, g.scene);

		const sides = sidesFor(false);
		looksRef.current = sides.looks;
		simRef.current = { t, bs: [], rng: cfg.seed & 0xffff, ...(sides.kits ? { kits: sides.kits } : {}) };
		prevRef.current = [];
		movesRef.current = 0;
		targetRef.current = cfg.target;
		matchRef.current = initMatch13(cfg.target, HUMAN);
		setMatch(matchRef.current);
		setGoal((n) => ({ target: cfg.target, key: (n?.key ?? 0) + 1, surface: cfg.surface, pitch: cfg.difficulty ?? null }));
		setAnnounce(null);
		holderRef.current = null;
		statusRef.current = 'aim';
		setStatus('aim');
		setCard(null);
		setOver(false);
		aiPendingRef.current = false;
		aiPlanRef.current = null;
		setFoeBand(null);
		powerRef.current = 0;
		setPower(0);
		placeRef.current = null; setPlaceOk(false);
		resetCamera();
		clearArc();
		return true;
	}, [clearArc, clearBodies, endPreview, initScene, pitchFor, resetCamera, sidesFor]);

	const newGame = useCallback((key: DiffKey) => {
		const d = DIFFS[key];
		const pick = groundRef.current;
		const pitch = pick.pitch === 'auto' ? d.pitch : pick.pitch;
		diffRef.current = key;
		dailyRef.current = null;
		setDaily(false);
		if (!layMatch({
			seed: (Math.random() * 1e9) | 0,
			surface: pick.surface === 'auto' ? d.surface : pick.surface,
			amp: ampFor(pitch),
			difficulty: pitch,
			target: 13,
		})) return;
		setDiff(key);
		trackGame(gameId, 'game_started', { mode: 'libre', diff: key });
	}, [gameId, layMatch]);

	/** Choose the ground. It only takes on the next deal — a terrain swap mid-end would move the
	 *  boules already down, so the pitch is laid again. */
	const chooseGround = useCallback((pick: Partial<GroundPick>) => {
		const next = { ...groundRef.current, ...pick };
		groundRef.current = next;
		setGround(next);
		try { localStorage.setItem(GROUND_KEY, JSON.stringify(next)); } catch { /* private mode */ }
	}, []);

	/** The mode the level grid was opened from, when it was not a level (useLevels keeps that one). */
	const levelsFromRef = useRef<'free' | 'daily' | 'online'>('free');
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		levelSkillRef.current = cfg.skill;
		dailyRef.current = null;
		setDaily(false);
		if (!layMatch(cfg)) return;
		trackGame(gameId, 'game_started', { mode: 'niveaux', level });
	}, [gameId, layMatch, lv]);

	/* ---------- the daily: a shooting course ---------- */

	/** Lay the course's pitch. The circle is pinned to COURSE_CIRCLE, which is what daily.ts
	 *  measured its station distances from. Turn stays HUMAN for all 12 stations, and that alone
	 *  keeps the AI out: the rAF loop only wakes it on `turn === AI`. */
	const layCourse = useCallback((course: DailyCourse): boolean => {
		if (!initScene()) return false;
		const g = g3Ref.current;
		if (!g) return false;
		endPreview();

		if (simRef.current) clearBodies();
		if (g.pitch) { g.scene.remove(g.pitch.group); g.pitch.dispose(); }
		const t = makeTerrain(course.seed, SURFACES[course.surface], course.amp);
		g.pitch = pitchFor(g, t);
		g.scene.add(g.pitch.group);
		bakeBouleEnv(g.renderer, g.scene);

		looksRef.current = sidesFor(true).looks;
		simRef.current = { t, bs: [], rng: course.seed & 0xffff };
		prevRef.current = [];
		targetRef.current = 13;
		matchRef.current = { ...initMatch13(13, HUMAN), phase: 'play', circle: { ...COURSE_CIRCLE } };
		setMatch(matchRef.current);
		setCard(null);
		setOver(false);
		aiPendingRef.current = false;
		aiPlanRef.current = null;
		setFoeBand(null);
		powerRef.current = 0;
		setPower(0);
		placeRef.current = null; setPlaceOk(false);
		resetCamera();
		clearArc();
		return true;
	}, [clearArc, clearBodies, endPreview, initScene, pitchFor, resetCamera, sidesFor]);

	/** Put station `i` on the ground and hand the aim back to the player. */
	const setStation = useCallback((i: number) => {
		const d = dailyRef.current, s = simRef.current;
		if (!d || !s) return;
		clearBodies();
		const bodies = stationBodies(d.course.stations[i], s.t);
		for (const b of bodies) addBody(b);
		d.target = bodies[0];
		d.targetAt = { x: bodies[0].x, y: bodies[0].y };
		// The chrono stood still while the grade was read; it picks up again with the next shot.
		if (cardPauseRef.current != null) { startRef.current += Date.now() - cardPauseRef.current; cardPauseRef.current = null; }
		setStationNo(i);
		setCard(null);
		powerRef.current = 0; camYawRef.current = 0; aimYawRef.current = 0; dragRef.current = null;
		setPower(0);
		clearArc();
		statusRef.current = 'aim';
		setStatus('aim');
	}, [addBody, clearArc, clearBodies]);

	/** One attempt per device, resumable station by station. The seed comes from the server. */
	const startDaily = useCallback(async () => {
		setDaily(true);
		setDailyLoading(true);
		// The seed fetch is a real await, so the old match must be frozen for its duration: 'over' is
		// the one status that neither lets the player throw nor wakes the AI.
		statusRef.current = 'over';
		setStatus('over');
		aiPendingRef.current = false;
		aiPlanRef.current = null;
		setFoeBand(null);
		const run = loadDailyRun(gameId);
		const seed = run?.seed ?? (await getDaily(gameId)).seed;
		const grades = (run?.state as { grades?: Grade[] } | undefined)?.grades ?? [];

		cardPauseRef.current = null;
		dailyRef.current = { course: makeCourse(seed), event: false, grades, target: null, targetAt: null };
		if (!layCourse(dailyRef.current.course)) { setDailyLoading(false); return; }
		setDailyLoading(false);
		setPoints(sumGrades(grades));

		const finished = grades.length >= STATIONS;
		setDailyDone(finished);
		if (finished) {
			const centis = run?.finalTime ?? 0;
			setElapsed(centis);
			setDailyScore(encodeDaily(sumGrades(grades), centis * 10));
			setStationNo(STATIONS - 1);
			setOver(true);
			statusRef.current = 'over';
			setStatus('over');
			return;
		}
		startRef.current = run?.startedAt ?? Date.now();
		setElapsed(Math.round((Date.now() - startRef.current) / 10));
		setDailyScore(null);
		setStation(grades.length);
		trackGame(gameId, 'game_started', { mode: 'defi' });
	}, [gameId, layCourse, setStation]);

	/** The tournament's challenge: one course for everyone, as many tries as wanted, best kept. */
	const startEventChallenge = useCallback(() => {
		if (!event) return;
		setDaily(true);
		cardPauseRef.current = null;
		dailyRef.current = { course: makeEventCourse(seedFromRoom(event.id)), event: true, grades: [], target: null, targetAt: null };
		if (!layCourse(dailyRef.current.course)) return;
		setDailyLoading(false);
		setDailyDone(false);
		setDailyScore(null);
		setPoints(0);
		startRef.current = Date.now();
		setElapsed(0);
		setStation(0);
		trackGame(gameId, 'game_started', { mode: 'defi-event' });
	}, [event, gameId, layCourse, setStation]);

	/* ---------- throwing ---------- */

	/** The sway right now, zero when the pad is not held. */
	const swayNow = useCallback((): { yaw: number; speed: number } => {
		const s = swayRef.current;
		return s ? swayAt((performance.now() - s.t0) / 1000, s.amp, s.phase, s.turn0) : { yaw: 0, speed: 0 };
	}, []);

	/** Heading, loft and speed the boule would leave with if released now: the aim plus the sway,
	 *  which moves the heading and the speed (never the loft: see sway.ts). */
	const aimHeading = useCallback((): { x: number; y: number } => {
		const m = matchRef.current;
		const y = aimYawRef.current + swayNow().yaw;
		return { x: Math.sin(y) * m.dir, y: Math.cos(y) * m.dir };
	}, [swayNow]);
	const aimLoft = useCallback((): number =>
		Math.max(elevationForBoard(0), Math.min(elevationForBoard(1), aimLoftRef.current)), []);
	const aimSpeed = useCallback((): number => speedOf(powerRef.current) * (1 + swayNow().speed), [swayNow]);

	/** Where the EYE points. Free, unlike the aim — this one never reaches the physics. */
	const camHeading = useCallback((): { x: number; y: number } => {
		const m = matchRef.current;
		const y = camYawRef.current;
		return { x: Math.sin(y) * m.dir, y: Math.cos(y) * m.dir };
	}, []);

	/** The head: the live jack, else the centre of what is on the ground, else a point down the
	 *  lane. Both inspection views point at this, and the walk-up walks towards it. */
	const headFocus = useCallback((): { x: number; y: number } => {
		const m = matchRef.current, s = simRef.current;
		const j = jackRef.current;
		if (j && j.live) return { x: j.x, y: j.y };
		const live = (s?.bs ?? []).filter((b) => b.live);
		if (live.length) {
			let x = 0, y = 0;
			for (const b of live) { x += b.x; y += b.y; }
			return { x: x / live.length, y: y / live.length };
		}
		return { x: m.circle.x, y: m.circle.y + m.dir * LOOK_FAR };
	}, []);

	/** The camera yaw that puts the head in the middle of the frame. Facing straight down the lane
	 *  meant turning by hand after every jack thrown off-axis. */
	const yawToHead = useCallback((): number => {
		const m = matchRef.current, f = headFocus();
		const dx = (f.x - m.circle.x) * m.dir, dy = (f.y - m.circle.y) * m.dir;
		if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return 0;
		return Math.max(-CAM_YAW_MAX, Math.min(CAM_YAW_MAX, Math.atan2(dx, dy)));
	}, [headFocus]);

	/**
	 * Carry the camera yaw over to the aim — clamped, because a throw has limits a look does not.
	 * The loft is NOT here any more: it comes from the launch board, so turning the head to read the
	 * ground can no longer change what leaves the hand.
	 * Refused while the board is held: that drag already sampled its aim, and the whole point is
	 * that the player can then keep moving without the throw sliding out from under them.
	 */
	const syncAim = useCallback(() => {
		if (dragRef.current?.mode === 'arm') return;
		aimYawRef.current = Math.max(-YAW_MAX, Math.min(YAW_MAX, camYawRef.current));
		aimDirtyRef.current = true;
	}, []);

	/* The bar interpolates the SQUARE of the speed, because what the player reads off it is a
	   distance and distance grows with v². Linear measured (J2) at 20 % of the travel landing in
	   the 6-10 m window and a third of the bar off the pitch; this reads 27-51 % and 0-7 %. */
	const speedOf = (p: number): number =>
		Math.sqrt(MIN_SPEED * MIN_SPEED + (MAX_SPEED * MAX_SPEED - MIN_SPEED * MIN_SPEED) * p);

	const doThrow = useCallback((side: Side, v: Velocity, asJack: boolean) => {
		const s = simRef.current, g = g3Ref.current;
		if (!s || !g) return;
		setCountOffer(null); // a boule thrown plays them out
		throwFromRef.current = asJack ? null : { side, at: s.bs.filter((o) => o.live).map((o) => ({ b: o, x: o.x, y: o.y })) };
		const b = launch(s, matchRef.current.circle, side, v, asJack);
		movesRef.current++;
		addBody(b);
		if (asJack) jackRef.current = b;
		clearArc();
		g.rings.visible = false;
		accRef.current = 0;
		rollTimeRef.current = 0;
		statusRef.current = 'rolling';
		setStatus('rolling');
		powerRef.current = 0;
		setPower(0);
		setFoeBand(null);
		// Back to the throwing eye: at full zoom the eye is 1.5 m from the head, so a boule leaving
		// from the circle 8 m behind it would fly out of frame from the very first instant.
		zoomRef.current = 0;
		setZoom(0);
	}, [addBody, clearArc]);

	/** Save where the online match stands, so a reload walks back into it. */
	const persist = useCallback(() => {
		const net = netRef.current, rest = restRef.current;
		if (!net || !rest || !onlineRef.current) return;
		if (rest.match.phase === 'match-done') { clearResume(resumeKey); return; }
		const r: OnlineResume = {
			at: Date.now(), room: net.roomId, code: net.code, selfId: net.selfId, side: mySideRef.current,
			opp: mpOppRef.current, rest, mine: myMovesRef.current,
		};
		try { sessionStorage.setItem(resumeKey, JSON.stringify(r)); } catch { /* private mode */ }
	}, [resumeKey]);

	/** The board is at rest: remember it as the point a reload restarts from. */
	const snapshot = useCallback(() => {
		const s = simRef.current;
		if (!s || !onlineRef.current || statusRef.current === 'rolling') return;
		const bs: number[] = [];
		for (const b of s.bs) bs.push(b.x, b.y, b.z, b.side, b.live ? 1 : 0);
		restRef.current = { n: movesRef.current, bs, rng: s.rng, match: matchRef.current, status: statusRef.current };
		persist();
	}, [persist]);

	/** Our move goes out, and into the log the other board can ask to replay. */
	const sendMove = useCallback((mv: Move) => {
		const net = netRef.current;
		if (!net) return;
		myMovesRef.current.push(mv);
		if (mv.kind === 'throw') net.sendThrow(mv.msg); else net.sendPlace(mv.msg);
		persist();
	}, [persist]);

	/** Cosmetic aim stream, so their screen sees us drawing back. Never feeds the simulation. */
	const streamAim = useCallback((live: boolean) => {
		const net = netRef.current;
		if (!onlineRef.current || !net) return;
		const now = performance.now();
		if (live && now - aimSentRef.current < AIM_SEND_MS) return;
		aimSentRef.current = now;
		// The SAMPLED aim, never the camera: what the other screen must see is the throw being
		// drawn back. Where this player happens to be looking is nobody else's business.
		net.sendAim({ yaw: aimYawRef.current, power: powerRef.current, loft: aimLoftRef.current, live });
	}, []);

	const throwFromAim = useCallback(() => {
		const m = matchRef.current;
		let h = aimHeading(), speed = aimSpeed();
		const sw = swayRef.current, s = simRef.current;
		if (VISEE && sw && s) {
			// Lands at a random point of the breathing circle as it is now: tight is precise.
			const from = m.circle, loft = aimLoft(), asJack = m.phase === 'throw-jack';
			const mk = (c: Sim) => place(c.t, asJack ? makeJack(from.x, from.y) : makeBoule(from.x, from.y, m.turn, c.kits?.[m.turn]));
			const fly = (yaw: number, sp: number) =>
				landingOf(s, withSpin(throwVelocity(Math.sin(yaw) * m.dir, Math.cos(yaw) * m.dir, sp, loft)), mk);
			const centre = fly(aimYawRef.current, speed);
			if (centre) {
				const o = pointIn(breathRadius((performance.now() - sw.t0) / 1000).r, Math.random(), Math.random());
				const a = aimAt(from, aimYawRef.current, speed, m.dir, { x: centre.x + o.dx, y: centre.y + o.dy }, fly);
				h = { x: Math.sin(a.yaw) * m.dir, y: Math.cos(a.yaw) * m.dir };
				speed = a.speed;
			}
		}
		const v = withSpin(throwVelocity(h.x, h.y, speed, aimLoft()));
		swayRef.current = null;
		spinRef.current = 0;
		setSpin(0);
		const jack = m.phase === 'throw-jack';
		// Velocities, never angles: converting an angle calls sin/cos, and two JS engines may not
		// round those the same way. This is the one message the other board cannot do without.
		if (onlineRef.current) sendMove({ kind: 'throw', msg: { ...v, jack, n: movesRef.current } });
		streamAim(false);
		doThrow(m.turn, v, jack);
		if (!jack) {
			setTutoDone(true); // the gesture is learnt: the ghost finger never comes back
			try { localStorage.setItem(TUTO_KEY, '1'); } catch { /* private mode */ }
		}
	}, [aimHeading, aimLoft, aimSpeed, doThrow, sendMove, streamAim, withSpin]);

	/* ---------- which view we are in ---------- */

	/**
	 * Any contact ends the walk-up — and zooms back out, because going out there was never the
	 * player's doing. Leaving them stranded put the eye metres up the lane while the boule still
	 * leaves from the circle behind it, so the preview arc started off the top of the frame.
	 * The zoom controls opt out with `keepZoom`: they are taking the eye over on purpose.
	 */
	const cancelIntro = useCallback((keepZoom = false) => {
		if (!introRef.current) return;
		introRef.current = null;
		// A player who taps through the review has seen enough — and must not keep the AI waiting
		// for a beat that is no longer playing.
		reviewUntilRef.current = 0;
		if (keepZoom) return;
		zoomRef.current = 0;
		setZoom(0);
	}, []);

	/**
	 * Go and look at what the throw did, then come back. Armed on every settle that leaves the end
	 * open — a boule lands 6 to 10 m out, and from the circle the difference between holding the
	 * point and losing it is a few pixels. Same three-stage timer as the walk-up, but all the way
	 * in. Not at the end of an end: the table is the verdict there, and it would sit on top of this.
	 */
	const reviewHead = useCallback((now: number) => {
		const s = simRef.current, j = jackRef.current;
		if (dailyRef.current || !s || !j || !j.live) return;
		if (viewRef.current !== 'jeu') return; // the other two views already ARE an inspection
		if (!s.bs.some((b) => b.live && b !== j)) return;
		zoomRef.current = 1;
		setZoom(1);
		introRef.current = { stage: 'out', until: now + REVIEW_OUT * 1000, hold: REVIEW_HOLD * 1000, back: REVIEW_BACK * 1000 };
		reviewUntilRef.current = now + REVIEW_MS;
	}, []);

	const setViewKey = useCallback((k: ViewKey) => {
		if (viewRef.current === k) return;
		cancelIntro();
		dragRef.current = null;
		setArmed(false);
		if (viewRef.current === 'jeu') {
			powerRef.current = 0;
			setPower(0);
			aimDirtyRef.current = true;
			streamAim(false); // else their screen keeps a half-drawn ray of ours for ever
		}
		headPanRef.current = { x: 0, y: 0 }; // the review's slide belongs to the review, not to the view
		if (k === 'tete') headYawRef.current = camYawRef.current; // open where the player was looking
		// Back to the eye: face the head, not the lane axis. Coming home from a top view with the
		// camera still pointing where it was left is how the jack ended up off screen.
		if (k === 'jeu') { camYawRef.current = yawToHead(); syncAim(); }
		lookRef.current.set(0, 0, 0); // zero means snap, not a travelling shot across the pitch
		viewRef.current = k;
		setView(k);
	}, [cancelIntro, streamAim, syncAim, yawToHead]);

	const cycleView = useCallback(() => {
		setViewKey(VIEW_ORDER[(VIEW_ORDER.indexOf(viewRef.current) + 1) % VIEW_ORDER.length]);
	}, [setViewKey]);

	/**
	 * Slide the picture out from under the verdict card and shrink it to what is left.
	 * `r` is the layout's radius about the head, in metres, as measured by `frameEnd`.
	 *
	 * The card's box is READ, never assumed: its height follows the number of rows in the table, so
	 * any constant here would be right for one row count and wrong for the rest. The free rectangle
	 * is the best of the four full-span bands the card leaves — in landscape that is the strip beside
	 * it, in portrait the one above it, and nothing has to know which.
	 */
	const fitAround = useCallback((r: number) => {
		const cv = canvasRef.current?.getBoundingClientRect();
		const el = document.querySelector('.pe-endcard')?.getBoundingClientRect();
		const cam = g3Ref.current?.camera;
		if (!cv || !el || !cam || cv.width < 1 || cv.height < 1) return;
		const bands = [
			{ x: cv.left, y: cv.top, w: el.left - cv.left, h: cv.height },
			{ x: el.right, y: cv.top, w: cv.right - el.right, h: cv.height },
			{ x: cv.left, y: cv.top, w: cv.width, h: el.top - cv.top },
			{ x: cv.left, y: el.bottom, w: cv.width, h: cv.bottom - el.bottom },
		];
		/* Publish the card's real height so the bottom-right action row can step over it in portrait.
		   Measured rather than declared: the card grows with the number of rows in the table, and the
		   CSS that has to clear it cannot see that. */
		document.documentElement.style.setProperty('--pe-review-h', `${Math.round(el.height)}px`);
		let best = bands[0];
		for (const b of bands) if (b.w * b.h > best.w * best.h) best = b;
		if (best.w < 40 || best.h < 40) return; // the card owns the screen: leave the plain fit alone
		const vTan = Math.tan((cam.fov * Math.PI) / 360);
		const hTan = vTan * cam.aspect;
		/* Both axes, and the vertical one foreshortened: the layout lies flat, so its along-axis
		   extent shrinks by sin(pitch) while the across-axis one does not. */
		const span = r * END_FIT;
		const dist = Math.max(span / (hTan * (best.w / cv.width)),
			(span * Math.sin(END_PITCH)) / (vTan * (best.h / cv.height)));
		headDistRef.current = Math.max(HEAD_DIST_MIN, Math.min(HEAD_DIST_MAX, dist));
		/* Pan the camera the OPPOSITE way to the picture: to put the layout in a band left of centre,
		   the eye steps right. Screen y grows downward and the camera's up does not, which is why the
		   vertical term keeps the sign the horizontal one flips. */
		const fx = (best.x + best.w / 2 - (cv.left + cv.width / 2)) / (cv.width / 2);
		const fy = (best.y + best.h / 2 - (cv.top + cv.height / 2)) / (cv.height / 2);
		headPanRef.current = { x: -fx * headDistRef.current * hTan, y: fy * headDistRef.current * vTan };
	}, []);

	/**
	 * Seat the head orbit on the layout that just scored, seen from the side it was thrown from.
	 * `from` is passed in rather than read off the match: `finishEnd` has already moved the circle
	 * to the next end by the time this runs, which is the whole bug.
	 * The orbit's own refs are what gets written, so the player can keep dragging to look around —
	 * a camera held by the tick would have swallowed the drag.
	 */
	const frameEnd = useCallback((from: { x: number; y: number }) => {
		const s = simRef.current;
		if (!s) return;
		const hf = headFocus();
		// Radius of the whole layout about the head, so a boule knocked wide is still in the picture.
		let r = 0.6;
		for (const b of s.bs) {
			if (!b.live) continue;
			const dx = b.x - hf.x, dy = b.y - hf.y;
			r = Math.max(r, Math.sqrt(dx * dx + dy * dy) + b.r);
		}
		setViewKey('tete'); // first: it seeds the yaw from the aim, and we want our own
		/* Fitted to the HORIZONTAL half-angle. The vertical one is tighter on a wide canvas, but the
		   layout is flat on the ground, so its along-axis extent is foreshortened by sin(pitch) and
		   the across-axis one is not — the wide axis is the binding constraint. */
		const fit = (r * END_FIT) / Math.tan((VIEW_HFOV.tete * Math.PI) / 360);
		headDistRef.current = Math.max(HEAD_DIST_MIN, Math.min(HEAD_DIST_MAX, fit));
		headPitchRef.current = END_PITCH;
		/* Stand where the throw came from. `headCamera` puts the eye at focus - (sin yaw, cos yaw)·d,
		   so pointing that offset back at `from` means yaw = atan2 of the head-ward direction. */
		const ux = hf.x - from.x, uy = hf.y - from.y;
		const d = Math.sqrt(ux * ux + uy * uy);
		if (d > 1e-3) headYawRef.current = Math.atan2(ux / d, uy / d);
		/* The fit above centres the layout on the CANVAS, and the card is about to take a piece of
		   that canvas — in portrait, 6 of 7 boules landed behind it. So it is re-fitted to the
		   rectangle the card leaves free, once the card is really in the DOM: its height follows the
		   number of rows, and a constant guessed here would be wrong at every other row count.
		   Two frames, because the first is the one React commits the card on. */
		requestAnimationFrame(() => requestAnimationFrame(() => fitAround(r)));
	}, [fitAround, headFocus, setViewKey]);

	/** The jack is both aimed and hand-placed from above — from the circle you cannot see the ring. */
	const enterJackView = useCallback(() => {
		if (viewBeforeJackRef.current === null) viewBeforeJackRef.current = viewRef.current;
		setViewKey('dessus');
	}, [setViewKey]);

	const leaveJackView = useCallback(() => {
		const v = viewBeforeJackRef.current;
		viewBeforeJackRef.current = null;
		if (v) setViewKey(v);
	}, [setViewKey]);

	/* ---------- the opponent's hand on the pad ---------- */

	/** A throw read back as the pad gesture that would make it: press height (board), pull
	   (power) and sideways slide (yaw). Display only: the throw itself is the velocity. */
	const gestureOf = (v: { vx: number; vy: number; vz: number }, dir: number): { board: number; power: number; yaw: number } => {
		const flat = Math.hypot(v.vx, v.vy);
		const sp2 = flat * flat + v.vz * v.vz;
		return {
			board: boardForElevation(Math.atan2(v.vz, flat)),
			power: Math.max(0, Math.min(1, (sp2 - MIN_SPEED * MIN_SPEED) / (MAX_SPEED * MAX_SPEED - MIN_SPEED * MIN_SPEED))),
			yaw: Math.atan2(v.vx * dir, v.vy * dir),
		};
	};

	/** The opponent's finger: the AI acting out its planned boule, or the online opponent's live
	   aim. Written straight to the DOM every frame — a React state here would re-render the whole
	   game 60 times a second. */
	const drawFoeHand = (now: number) => {
		const hand = foeHandRef.current, fill = foeFillRef.current, arm = armElRef.current;
		if (!hand || !arm) return;
		const armH = arm.clientHeight, halfW = arm.clientWidth / 2 - 18;
		const pressY = (t: number) => armH - (BOARD_PAD_PX + t * (armH - BOARD_PAD_PX * 2)); // from the pad's bottom
		const slide = (yaw: number) => Math.max(-halfW, Math.min(halfW, -yaw / YAW_PER_PX));
		let show = false, x = 0, y = 0, pull = 0, press = 1, y0 = 0;
		const plan = aiPlanRef.current;
		const ra = remoteAimRef.current;
		if (plan && now >= plan.start && statusRef.current === 'aim') {
			// Press (a fifth), hold, then pull up past the seam while sliding to the aim.
			const u = Math.min(1, (now - plan.start) / FOE_GESTURE_MS);
			const q = u < 0.32 ? 0 : 1 - Math.pow(1 - (u - 0.32) / 0.68, 2);
			y0 = pressY(plan.board);
			const y1 = armH + plan.power * POWER_PX;
			y = y0 + (y1 - y0) * q;
			x = slide(plan.yaw) * q;
			pull = Math.max(0, (y - armH) / POWER_PX);
			press = u < 0.2 ? 0.55 + (u / 0.2) * 0.45 : 1;
			show = true;
			// Once per gesture: light the AI's graduation and say it is throwing.
			if (!plan.shown) { plan.shown = true; setFoeBand(bandOf(plan.board)); }
		} else if (ra && ra.live && now - ra.seen < AIM_STALE_MS && statusRef.current !== 'rolling') {
			y = armH + ra.power * POWER_PX;
			x = slide(ra.yaw);
			pull = ra.power;
			// Their press height is their loft; where across the pad they pressed is not sent, so the
			// middle stands for it (the slide is what the aim is made of).
			y0 = pressY(boardForElevation(ra.loft));
			show = true;
		}
		const start = foeStartRef.current, trail = foeTrailRef.current;
		if (start) {
			start.style.opacity = show ? '1' : '0';
			if (show) start.style.transform = `translate(0px, ${(-y0).toFixed(1)}px)`;
		}
		if (trail) {
			const dx = x, dy = y - y0; // up is positive here
			const len = Math.sqrt(dx * dx + dy * dy);
			trail.style.opacity = show && len > 4 ? '1' : '0';
			if (show) trail.style.transform = `translate(0px, ${(-y0).toFixed(1)}px) rotate(${(Math.atan2(-dy, dx) * 180 / Math.PI).toFixed(1)}deg)`;
			trail.style.width = `${len.toFixed(1)}px`;
		}
		hand.style.opacity = show ? '1' : '0';
		if (show) hand.style.transform = `translate(${x.toFixed(1)}px, ${(-y).toFixed(1)}px) scale(${press.toFixed(2)})`;
		if (fill) fill.style.height = `${Math.round((show ? pull : 0) * 100)}%`;
	};

	/* ---------- what the AI does when its turn comes ---------- */

	const aiAct = useCallback(() => {
		const s = simRef.current, m = matchRef.current, g = g3Ref.current;
		if (!s || !g) return;
		// The think timer spans frames, so the turn can move between arming and firing. Without this
		// the AI throws on the player's turn, and applySettled bills the boule to the player.
		if (m.turn !== AI || m.winner !== null || (m.phase === 'play' && m.left[AI] <= 0)) return;
		const skill = lvActiveRef.current ? levelSkillRef.current : DIFFS[diffRef.current].skill;
		// A planned boule already spent its draw when it was planned.
		const planned = aiPlanRef.current !== null && aiPlanRef.current.m === m && m.phase === 'play';
		const rng = planned ? 0 : rngRef.current++;

		if (m.phase === 'place-jack') {
			const j = jackRef.current;
			if (!j) return;
			j.x = m.circle.x;
			j.y = m.circle.y + m.dir * 7.4;
			j.live = true;
			place(s.t, j);
			matchRef.current = applyPlacedJack(m, j);
			setMatch(matchRef.current);
			statusRef.current = 'aim';
			setStatus('aim');
			return;
		}
		if (m.phase === 'throw-jack') {
			doThrow(AI, planJack(s, m, skill, rng), true);
			return;
		}
		const j = jackRef.current;
		if (!j) return;
		// The boule the hand just acted out, if the match has not moved since it was planned.
		const plan = aiPlanRef.current;
		aiPlanRef.current = null;
		doThrow(AI, plan && plan.m === m ? plan.v : planThrow(s, j, m, AI, skill, rng), false);
	}, [doThrow]);

	/* ---------- one body has come to rest ---------- */

	/** Put what just happened on the pitch, then whose turn it is. `holder` colours it. */
	const say = useCallback((lines: string[], turn: Side, holder: Side | null) => {
		const me = mySideRef.current;
		const left = matchRef.current.left;
		const t = tRef.current;
		const foeName = onlineRef.current && mpOppRef.current ? mpOppRef.current : t.foe;
		const mine = turn === me;
		let who = mine ? t.turnMine : t.turnFoe(foeName);
		// Once one side's hand is empty the other plays out its boules: say how many remain.
		if (mine && left[other(me)] === 0 && left[me] > 0) who = t.turnMineLeft(left[me]);
		setGoal(null); // one banner at a time
		setAnnounce((a) => ({ lines: [...lines, who], tone: holder === null ? 'even' : holder === me ? 'me' : 'foe', key: (a?.key ?? 0) + 1 }));
	}, []);

	/** Score the end and show its card, or the match's end. `next` is the match before `finishEnd` advanced it;
	 *  `lead` goes before the verdict on the card; `note` says on the end panel that a side counted now. */
	const closeEnd = useCallback((next: Match13, bs: Played[], j: Played, lead: string | null, note?: string) => {
		const before = next.scores[0] + next.scores[1];
		const done = finishEnd(next, bs, j);
		const me = mySideRef.current;
		const mine = done.scores[me] > next.scores[me];
		const got = done.scores[0] + done.scores[1] - before;
		matchRef.current = done;
		setMatch(done);
		// The table is read off the ground BEFORE it is cleared for the next end, and off the same
		// distances the score came from — see `bouleTable`.
		const rows = bouleTable(bs, j);
		const tt = tRef.current;
		const verdict = done.lastEvent ? tt.event(done.lastEvent, me) : got ? tt.points(got) : tt.nullEnd;
		setCard({ text: lead ? `${lead} ${verdict}` : verdict, mine, rows, note });
		statusRef.current = done.phase === 'match-done' ? 'over' : 'end';
		setStatus(statusRef.current);
		endAtRef.current = performance.now() + (rows.length ? END_TABLE_MS : END_CARD_MS);
		/* Hold the layout the card is about. `next` is the match BEFORE `finishEnd` advanced it, so
		   `next.circle` is the circle this end was actually thrown from — `done.circle` is already
		   the next one, and standing there is what left the boules behind the eye. */
		viewBeforeEndRef.current = viewRef.current;
		frameEnd(next.circle);
		if (done.phase === 'match-done') {
			setOver(true);
			const win = done.winner === me;
			if (win) sfx.win(); else sfx.lose();
			// A level is a match against the AI; an online win must never bank one.
			if (lvActiveRef.current && !onlineRef.current) {
				const conceded = done.scores[other(me)];
				if (!VISEE) lvFinishRef.current({ won: win, score: targetRef.current - conceded, stat: conceded });
			}
			trackGame(gameId, win ? 'game_won' : 'game_over',
				onlineRef.current ? { mode: 'en-ligne' }
				: lvActiveRef.current ? { mode: 'niveaux' }
				: { mode: 'libre', diff: diffRef.current });
		}
	}, [frameEnd, gameId]);

	/** The player takes the count-now offer: the end closes, the boules in hand unplayed. */
	const countNowClick = useCallback(() => {
		const s = simRef.current, j = jackRef.current, m = matchRef.current;
		setCountOffer(null);
		if (!s || !j || statusRef.current !== 'aim' || countNow(m, s.bs, j) === null) return;
		closeEnd(m, s.bs, j, null, tRef.current.youCount);
	}, [closeEnd]);

	const settle = useCallback(() => {
		const s = simRef.current, g = g3Ref.current;
		if (!s || !g) return;
		const m = matchRef.current;
		const j = jackRef.current;

		const d = dailyRef.current;
		if (d && d.target && d.targetAt) {
			const shooter = s.bs[s.bs.length - 1];
			const at = d.targetAt;
			const moved = dist2(d.target, at);
			const grade = gradeShot({
				hit: moved > TOUCH_M || !d.target.live,
				moved,
				rollOn: dist2(shooter, at),
				targetLive: d.target.live,
				shooterLive: shooter.live,
			});
			d.grades.push(grade);
			const total = sumGrades(d.grades);
			setPoints(total);
			setCard({ text: `${tRef.current.grade[grade]} · +${grade}`, mine: grade >= 3, rows: [] });

			const last = d.grades.length >= d.course.stations.length;
			const centis = Math.round((Date.now() - startRef.current) / 10);
			if (!d.event) saveDailyRun(gameId, {
				startedAt: startRef.current,
				done: last,
				finalTime: last ? centis : undefined,
				seed: d.course.seed,
				state: { grades: d.grades },
			});
			if (!last) {
				cardPauseRef.current = Date.now();
				statusRef.current = 'end';
				setStatus('end');
				endAtRef.current = performance.now() + STATION_CARD_MS;
				return;
			}
			setElapsed(centis);
			setDailyScore(encodeDaily(total, centis * 10, courseMax(d.course)));
			setDailyDone(true);
			setOver(true);
			statusRef.current = 'over';
			setStatus('over');
			trackGame(gameId, 'game_won', { mode: d.event ? 'defi-event' : 'defi', points: total });
			return;
		}

		if (m.phase === 'throw-jack' && j) {
			const next = applyJack(m, j);
			matchRef.current = next;
			setMatch(next);
			holderRef.current = null; // a new end: nobody holds anything yet
			if (next.phase === 'play') say([], next.turn, null);
			// FIPJP 2027, art. 8: the other side throws it again, so the missed jack, the only body yet, goes.
			if (next.phase === 'throw-jack') clearBodies();
			if (next.phase === 'place-jack') {
				statusRef.current = 'placing';
				setStatus('placing');
				placeRef.current = { x: next.circle.x, y: next.circle.y + next.dir * 7.4 };
				setPlaceOk(next.turn === mySideRef.current);
				if (next.turn === mySideRef.current) enterJackView();
			} else {
				statusRef.current = 'aim';
				setStatus('aim');
			}
			return;
		}

		if (!j) return;
		// Carreau, by the daily's own bar: an opposing boule knocked out, and the shooter at rest
		// where it stood. Worth a line of its own, whoever made it.
		const from = throwFromRef.current;
		throwFromRef.current = null;
		const shooter = s.bs[s.bs.length - 1];
		const carreau = !!from && !!shooter && shooter.live && shooter.side === from.side
			&& from.at.some(({ b, x, y }) => b.side !== -1 && b.side !== from.side
				&& (!b.live || Math.hypot(b.x - x, b.y - y) > CLEARED)
				&& Math.hypot(shooter.x - x, shooter.y - y) < CARREAU);
		const carreauLine = !carreau || !from ? null
			: from.side === mySideRef.current ? tRef.current.carreauMine
			: tRef.current.carreauFoe(onlineRef.current && mpOppRef.current ? mpOppRef.current : tRef.current.foe);
		const next = applySettled(m, s.bs, j);
		matchRef.current = next;
		setMatch(next);
		if (next.phase !== 'end-done') {
			// A side alone with boules that holds the point may count at once when that wins the match: the
			// computer does, the player is offered it once an end. Not online, where the other peer rules too.
			const stop = onlineRef.current ? null : countNow(next, s.bs, j);
			if (stop !== null && next.turn !== mySideRef.current) {
				closeEnd(next, s.bs, j, carreauLine, tRef.current.foeCounts);
				return;
			}
			if (stop !== null && offeredRef.current !== next.endNo) {
				offeredRef.current = next.endNo;
				setCountOffer(stop);
			}
			const me = mySideRef.current, foe = other(me);
			const h = pointHolder(s.bs, j), was = holderRef.current;
			holderRef.current = h;
			const t = tRef.current;
			const lines: string[] = carreauLine ? [carreauLine] : [];
			const thrown = s.bs[s.bs.length - 1];
			if (thrown && thrown.side >= 0 && !thrown.live) lines.push(thrown.side === me ? t.outMine : t.outFoe);
			if (h === me) lines.push(was === foe ? t.pointRetake : was === me ? t.pointKeep : t.pointHave);
			else if (h === foe) lines.push(was === me ? t.foeRetake : was === foe ? t.foeKeep : t.foeHave);
			else if (h === 'tie') lines.push(t.tie);
			say(lines, next.turn, h === 'tie' ? null : h);
			statusRef.current = 'aim';
			setStatus('aim');
			reviewHead(performance.now());
			return;
		}
		closeEnd(next, s.bs, j, carreauLine);
	}, [clearBodies, closeEnd, enterJackView, gameId, reviewHead, say]);

	/**
	 * The host rules at rest. Positions and the state it derived go out together, so a float that
	 * drifted on one peer cannot survive into the next throw. The guest still runs its own rules
	 * first (so its cards and its "who has the point" read instantly) and simply adopts this after —
	 * which makes the correction self-healing instead of a blocking wait that could hang the game.
	 */
	const applySync = useCallback((msg: SyncMsg) => {
		const s = simRef.current;
		if (!s) return;
		// A mismatched count means the ground was already cleared for the next end, so these
		// positions belong to bodies that no longer exist. Dropping is the only safe move.
		if (s.bs.length * 4 !== msg.bs.length) return;
		for (let i = 0; i < s.bs.length; i++) {
			const b = s.bs[i], k = i * 4;
			b.x = msg.bs[k]; b.y = msg.bs[k + 1]; b.z = msg.bs[k + 2];
			b.live = msg.bs[k + 3] === 1;
			// At rest ON the ground, as the host holds them. `rolling = false` marked every synced boule
			// airborne: the guest's next throw met a different physics state from the host's, and its
			// arc preview read the first "fall" as its own boule landing at the thrower's feet.
			b.vx = 0; b.vy = 0; b.vz = 0; b.rolling = true;
		}
		if (typeof msg.rng === 'number') s.rng = msg.rng; // pebble hops draw from it: keep the next throw identical
		matchRef.current = msg.match;
		setMatch(msg.match);
		// The status is only realigned when we are idle. Both peers ran the same rules on the same
		// board, so what differs is a float — cutting a card or a roll short would cost more.
		if (statusRef.current === 'aim' || statusRef.current === 'placing') {
			const want: Status = msg.match.phase === 'place-jack' ? 'placing' : 'aim';
			statusRef.current = want;
			setStatus(want);
			const mine = msg.match.turn === mySideRef.current;
			setPlaceOk(want === 'placing' && mine && placeRef.current !== null);
			if (want === 'placing' && mine) enterJackView(); else if (want === 'aim') leaveJackView();
		}
	}, [enterJackView, leaveJackView]);

	const onSettled = useCallback(() => {
		settle();
		const s = simRef.current, net = netRef.current;
		if (!s || !onlineRef.current || !net || dailyRef.current) return;
		if (hostRef.current) {
			const bs: number[] = [];
			for (const b of s.bs) bs.push(b.x, b.y, b.z, b.live ? 1 : 0);
			const msg: SyncMsg = { bs, match: matchRef.current, n: movesRef.current, rng: s.rng };
			lastSyncRef.current = msg;
			net.sendSync(msg);
		}
		snapshot();
		drainRef.current();
	}, [settle, snapshot]);

	/** Clear the ground and start the next end. Runs on the card's timer, or on a click. */
	const nextEnd = useCallback(() => {
		if (statusRef.current !== 'end') return;
		const d = dailyRef.current;
		if (d) { setStation(d.grades.length); return; }
		clearBodies();
		/* Give the borrowed view back — AFTER the ground is cleared, or `setViewKey('jeu')` aims the
		   eye at the head that is about to stop existing. Skipped when the player picked a view
		   during the review: an explicit press outranks what we took. */
		const was = viewBeforeEndRef.current;
		viewBeforeEndRef.current = null;
		headPanRef.current = { x: 0, y: 0 }; // here too: setViewKey is a no-op when the view is unchanged
		document.documentElement.style.removeProperty('--pe-review-h');
		if (was && viewRef.current === 'tete') setViewKey(was);
		setCard(null);
		aiPendingRef.current = false;
		aiPlanRef.current = null;
		setFoeBand(null);
		statusRef.current = 'aim';
		setStatus('aim');
	}, [clearBodies, setStation, setViewKey]);

	/* ---------- online 1v1 ---------- */

	/** Drop the session without laying a pitch — the caller decides what comes next. */
	const resetOnline = useCallback(() => {
		if (netRef.current) { netRef.current.leave(); netRef.current = null; }
		onlineRef.current = false;
		startedOnlineRef.current = false;
		oppBouleRef.current = null;
		mySideRef.current = HUMAN;
		setMySide(HUMAN);
		remoteAimRef.current = null;
		pendingSyncRef.current = null;
		hostRef.current = false;
		myMovesRef.current = [];
		inboxRef.current.clear();
		lastSyncRef.current = null;
		restRef.current = null;
		joinTokRef.current++;
		clearResume(resumeKey);
		setLinkDown(false); setOppAway(false);
		setMpPhase('off'); setMpCode(null); setMpOpp(null); setMpMsg(null);
	}, [resumeKey]);

	/** Ask the other board for every move of theirs from our count on. Cheap, and idempotent. */
	const askMissing = useCallback(() => {
		if (onlineRef.current) netRef.current?.sendNeed({ n: movesRef.current });
	}, []);

	/**
	 * Apply what can be applied, in order: the host's ruling for the board as it stands, then the
	 * next move. Never while a boule rolls: onSettled calls back in once it stops.
	 */
	const drain = useCallback(() => {
		if (!onlineRef.current) return;
		for (;;) {
			if (statusRef.current === 'rolling') return;
			const q = pendingSyncRef.current;
			if (q && q.n !== undefined && q.n <= movesRef.current) {
				pendingSyncRef.current = null;
				if (q.n === movesRef.current) { applySync(q); snapshot(); }
			}
			if (matchRef.current.winner !== null) return;
			const n = movesRef.current;
			for (const k of inboxRef.current.keys()) if (k < n) inboxRef.current.delete(k);
			const mv = inboxRef.current.get(n);
			if (!mv) return;
			inboxRef.current.delete(n);
			if (mv.kind === 'throw') {
				// Their throw can land while our end card is still up: they moved on, so we do too.
				if (statusRef.current === 'end') nextEnd();
				remoteAimRef.current = null;
				doThrow(matchRef.current.turn, mv.msg, mv.msg.jack);
				return; // rolling now
			}
			const s = simRef.current, j = jackRef.current;
			if (!s || !j || statusRef.current !== 'placing') return;
			j.x = mv.msg.x; j.y = mv.msg.y; j.live = true;
			place(s.t, j);
			matchRef.current = applyPlacedJack(matchRef.current, j);
			movesRef.current++;
			setMatch(matchRef.current);
			placeRef.current = null;
			setPlaceOk(false);
			statusRef.current = 'aim';
			setStatus('aim');
			leaveJackView();
			snapshot();
		}
	}, [applySync, doThrow, leaveJackView, nextEnd, snapshot]);
	drainRef.current = drain;

	/** Put a saved board back: bodies, grain counter, match, and the phase it was resting in. */
	const restoreRest = useCallback((r: RestSnap) => {
		const s = simRef.current;
		if (!s) return;
		for (let k = 0; k + 4 < r.bs.length; k += 5) {
			const side = r.bs[k + 3] as Side | -1;
			const b = side === -1 ? makeJack(r.bs[k], r.bs[k + 1]) : makeBoule(r.bs[k], r.bs[k + 1], side, s.kits?.[side]);
			b.z = r.bs[k + 2];
			b.live = r.bs[k + 4] === 1;
			addBody(b);
			if (side === -1) jackRef.current = b;
		}
		s.rng = r.rng;
		movesRef.current = r.n;
		matchRef.current = r.match;
		setMatch(r.match);
		if (r.status === 'end') {
			statusRef.current = 'end';
			nextEnd(); // the card went with the reload: straight to the next end
		} else if (r.status === 'placing') {
			statusRef.current = 'placing';
			setStatus('placing');
			const mine = r.match.turn === mySideRef.current;
			placeRef.current = { x: r.match.circle.x, y: r.match.circle.y + r.match.dir * 7.4 };
			setPlaceOk(mine);
			if (mine) enterJackView();
		}
	}, [addBody, enterJackView, nextEnd]);

	const startOnlineMatch = useCallback((resume?: OnlineResume) => {
		const net = netRef.current;
		if (!net || startedOnlineRef.current || VISEE) return;
		startedOnlineRef.current = true;
		onlineRef.current = true;
		// Host is side 0, which is also the side initMatch13 gives the first jack to.
		const side: Side = resume ? resume.side : net.isHost() ? 0 : 1;
		hostRef.current = side === 0;
		mySideRef.current = side;
		setMySide(side);
		myMovesRef.current = resume ? resume.mine : [];
		inboxRef.current.clear();
		lastSyncRef.current = null;
		pendingSyncRef.current = null;
		setDaily(false);
		dailyRef.current = null;
		lv.exit();

		const queue = (mv: Move): void => {
			if (mv.msg.n < movesRef.current) return; // already applied
			inboxRef.current.set(mv.msg.n, mv);
			drainRef.current();
			if (mv.msg.n > movesRef.current && statusRef.current !== 'rolling') askMissing();
		};
		// A peer on a pre-resync build sends no index: its move is taken as the next one.
		net.onThrow((t) => {
			if (t.n === undefined && matchRef.current.turn === mySideRef.current) return;
			queue({ kind: 'throw', msg: { ...t, n: t.n ?? movesRef.current } });
		});
		net.onPlace((p) => {
			if (p.n !== undefined) { queue({ kind: 'place', msg: { ...p, n: p.n } }); return; }
			const s = simRef.current, j = jackRef.current;
			if (!s || !j || statusRef.current !== 'placing' || matchRef.current.turn === mySideRef.current) return;
			j.x = p.x; j.y = p.y; j.live = true;
			place(s.t, j);
			matchRef.current = applyPlacedJack(matchRef.current, j);
			movesRef.current++;
			setMatch(matchRef.current);
			placeRef.current = null;
			setPlaceOk(false);
			statusRef.current = 'aim';
			setStatus('aim');
			leaveJackView();
		});
		net.onAim((a) => {
			if (matchRef.current.turn === mySideRef.current || statusRef.current === 'rolling') return;
			remoteAimRef.current = { ...a, seen: performance.now() };
			setFoeBand(a.live ? bandOf(boardForElevation(a.loft)) : null);
		});
		net.onSync((msg) => {
			if (hostRef.current) return; // only the host rules
			if (msg.n === undefined) {
				if (statusRef.current === 'rolling') { pendingSyncRef.current = msg; return; }
				applySync(msg);
				return;
			}
			const q = pendingSyncRef.current;
			if (!q || q.n === undefined || msg.n >= q.n) pendingSyncRef.current = msg;
			drainRef.current();
		});
		net.onNeed(({ n }) => {
			for (const mv of myMovesRef.current) {
				if (mv.msg.n < n) continue;
				if (mv.kind === 'throw') net.sendThrow(mv.msg); else net.sendPlace(mv.msg);
			}
			const ls = lastSyncRef.current;
			if (hostRef.current && ls && ls.n !== undefined && ls.n >= n) net.sendSync(ls);
			if (n > movesRef.current) askMissing(); // they are ahead of us: we lack something too
		});
		net.onLink((up) => {
			setLinkDown(!up);
			if (up) askMissing();
		});

		// Same terrain on both peers, from the room id alone. Neutral ground: on gravel this coarse
		// neither seat gets an edge, and the first jack is the only thing the host does differently.
		layMatch({ seed: seedFromRoom(net.roomId), surface: ONLINE_SURFACE, amp: ampFor(ONLINE_PITCH), difficulty: ONLINE_PITCH, target: 13 });
		if (resume) {
			restoreRest(resume.rest);
			// Our own moves sent after that rest point were lost with the page: replay them.
			for (const mv of resume.mine) if (mv.msg.n >= resume.rest.n) inboxRef.current.set(mv.msg.n, mv);
			drainRef.current();
		}
		snapshot();
		setMpMsg(null);
		setMpPhase('playing');
		if (!resume) trackGame(gameId, 'game_started', { mode: 'en-ligne' });
		askMissing();
	}, [applySync, askMissing, gameId, layMatch, leaveJackView, lv, restoreRest, snapshot]);

	/** The online opponent's boule, from its presence: their make in the sim and their look on their
	 *  boules. A reload rejoins and lays the board before presence answers, so a match already laid
	 *  takes it too, bodies on the ground included. */
	const applyOppBoule = useCallback((id: string | null) => {
		if (oppBouleRef.current === id) return;
		oppBouleRef.current = id;
		const s = simRef.current, g = g3Ref.current;
		if (!onlineRef.current || !s) return;
		const sides = sidesFor(false);
		looksRef.current = sides.looks;
		if (sides.kits) s.kits = sides.kits; else delete s.kits;
		const foe = other(mySideRef.current);
		const kit = sides.kits?.[foe];
		s.bs.forEach((b, i) => {
			if (b.side !== foe) return;
			if (kit) { b.r = kit.r; b.m = kit.m; b.e = kit.e; b.bite = kit.bite; }
			const old = g?.meshes[i];
			if (!g || !old) return;
			const m = makeBouleMesh(foe, sides.looks[foe], b.r);
			m.position.copy(old.position);
			m.quaternion.copy(old.quaternion);
			g.bodies.remove(old);
			old.geometry.dispose();
			(old.material as THREE.Material).dispose();
			g.bodies.add(m);
			g.meshes[i] = m;
		});
	}, [sidesFor]);

	const watchPeers = useCallback(() => {
		netRef.current?.onPeers((peers) => {
			if (peers.length >= 1) {
				applyOppBoule(peers[0].boule ?? null);
				setMpOpp(peers[0].name);
				setOppAway(false);
				if (onlineRef.current) askMissing(); // back from a drop or a reload: catch up both ways
				startOnlineMatch();
			} else if (onlineRef.current) setOppAway(true);
		});
	}, [applyOppBoule, askMissing, startOnlineMatch]);

	/** After a reload: the same room, the same seat, the board as it last rested. */
	const resumeOnline = useCallback(async (r: OnlineResume) => {
		const tok = ++joinTokRef.current;
		setMpPhase('connecting');
		myOnlineBouleRef.current = equippedRef.current.boule;
		const net = await rejoinRoom(me(), myOnlineBouleRef.current, r.room, r.code, r.selfId);
		if (tok !== joinTokRef.current) { net?.leave(); return; } // cancelled meanwhile
		if (!net) { resetOnline(); newGame('moyen'); return; }
		netRef.current = net;
		setMpCode(r.code);
		setMpOpp(r.opp);
		startOnlineMatch(r);
		watchPeers();
	}, [newGame, resetOnline, startOnlineMatch, watchPeers]);

	/* While we wait on the other board, keep asking: a lost message costs seconds, not the match.
	   A phone coming back to the tab asks at once, since its socket may have slept. */
	useEffect(() => {
		if (mpPhase !== 'playing') return;
		const id = setInterval(() => { if (statusRef.current !== 'rolling') askMissing(); }, NEED_EVERY_MS);
		const onVis = (): void => { if (document.visibilityState === 'visible') askMissing(); };
		document.addEventListener('visibilitychange', onVis);
		return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
	}, [askMissing, mpPhase]);

	const enterOnline = useCallback(() => {
		resetOnline();
		if (lv.active) lv.exit();
		dailyRef.current = null;
		// A clean Libre pitch as the backdrop: the online match re-lays on connect, and backing out
		// of the menu then leaves a game that is actually playable.
		newGame(diffRef.current);
		setMpMsg(null);
		setMpPhase('menu');
	}, [lv, newGame, resetOnline]);

	const leaveOnline = useCallback(() => {
		resetOnline();
		newGame(diffRef.current);
	}, [newGame, resetOnline]);

	const me = (): string => (playerName() || 'Joueur').slice(0, 16);

	/* The lobby follows the online tab: joined when it opens, told what we are doing at each step,
	   left when we go back to solo play (or the page goes). */
	useEffect(() => {
		if (mpPhase === 'off') {
			lobbyRef.current?.leave();
			lobbyRef.current = null;
			setLobbyCounts(null);
			return;
		}
		if (!lobbyRef.current) lobbyRef.current = joinLobby(setLobbyCounts, poolRef.current);
		lobbyRef.current?.set(mpPhase === 'playing' ? 'play' : mpPhase === 'menu' ? 'browse' : mpCode ? 'friend' : 'wait');
	}, [mpPhase, mpCode]);
	useEffect(() => () => lobbyRef.current?.leave(), []);

	const mpQuickMatch = useCallback(async () => {
		if (!multiplayerAvailable()) { setMpMsg(tRef.current.mpUnavailable); return; }
		setMpPhase('connecting'); setMpMsg(null); setMpCode(null);
		myOnlineBouleRef.current = equippedRef.current.boule;
		const net = await joinRandom(me(), myOnlineBouleRef.current, poolRef.current);
		if (!net) { setMpPhase('menu'); setMpMsg(tRef.current.noFreeGame); return; }
		netRef.current = net; setMpPhase('waiting'); watchPeers();
	}, [watchPeers]);

	const mpCreateCode = useCallback(async () => {
		if (!multiplayerAvailable()) { setMpMsg(tRef.current.mpUnavailable); return; }
		const code = makeCode();
		setMpPhase('connecting'); setMpMsg(null); setMpCode(code);
		myOnlineBouleRef.current = equippedRef.current.boule;
		const net = await joinByCode(me(), myOnlineBouleRef.current, code);
		if (!net) { setMpPhase('menu'); setMpMsg(tRef.current.connError); return; }
		netRef.current = net; setMpPhase('waiting'); watchPeers();
	}, [watchPeers]);

	const mpJoinCode = useCallback(async () => {
		const code = codeInput.trim().toUpperCase();
		if (!code) return;
		if (!multiplayerAvailable()) { setMpMsg(tRef.current.mpUnavailable); return; }
		setMpPhase('connecting'); setMpMsg(null); setMpCode(code);
		myOnlineBouleRef.current = equippedRef.current.boule;
		const net = await joinByCode(me(), myOnlineBouleRef.current, code);
		if (!net) { setMpPhase('menu'); setMpMsg(tRef.current.codeBad); return; }
		netRef.current = net; setMpPhase('waiting'); watchPeers();
	}, [codeInput, watchPeers]);

	useEffect(() => () => { netRef.current?.leave(); }, []);

	/* ---------- hand placing the jack ---------- */

	const pickGround = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
		const g = g3Ref.current, cv = canvasRef.current;
		if (!g || !cv) return null;
		const r = cv.getBoundingClientRect();
		const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
		const ray = new THREE.Raycaster();
		ray.setFromCamera(ndc, g.camera);
		const hit = new THREE.Vector3();
		// The relief is centimetres deep, so the flat plane is close enough to place a jack on.
		if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) return null;
		return { x: hit.x + PITCH_W / 2, y: hit.z + PITCH_L / 2 };
	}, []);

	/**
	 * Pull a tap into the legal window, so a clumsy finger still produces a legal jack. The default
	 * margin is for HAND placing, where the spot is exact. Aiming is a different question — see
	 * `AIM_LO` / `AIM_HI`.
	 */
	const legalise = useCallback((p: { x: number; y: number }, lo = JACK_LO + 0.15, hi = JACK_HI - 0.15):
	{ x: number; y: number } => {
		const c = matchRef.current.circle;
		const x = Math.min(PITCH_W - EDGE, Math.max(EDGE, p.x));
		const y = Math.min(PITCH_L - EDGE, Math.max(EDGE, p.y));
		const dx = x - c.x, dy = y - c.y;
		const d = Math.sqrt(dx * dx + dy * dy) || 1;
		const k = d < lo ? lo / d : d > hi ? hi / d : 1;
		return { x: c.x + dx * k, y: c.y + dy * k };
	}, []);

	const confirmPlace = useCallback(() => {
		const s = simRef.current, j = jackRef.current, p = placeRef.current;
		if (!s || !j || !p) return;
		j.x = p.x; j.y = p.y; j.live = true;
		place(s.t, j);
		if (jackCheck(matchRef.current.circle, j) !== 'ok') return; // legalise() should make this dead code
		if (onlineRef.current) sendMove({ kind: 'place', msg: { x: p.x, y: p.y, n: movesRef.current } });
		matchRef.current = applyPlacedJack(matchRef.current, j);
		movesRef.current++;
		setMatch(matchRef.current);
		placeRef.current = null;
		setPlaceOk(false);
		statusRef.current = 'aim';
		setStatus('aim');
		leaveJackView();
		snapshot();
	}, [leaveJackView, sendMove, snapshot]);

	/* ---------- aiming the jack ---------- */

	/** True while this device owns an aimed-but-unthrown jack. The gate for the whole flow. */
	const jackAiming = useCallback((): boolean =>
		statusRef.current === 'aim' && matchRef.current.phase === 'throw-jack'
		&& matchRef.current.turn === mySideRef.current && jackAimRef.current !== null, []);

	const moveJackAim = useCallback((clientX: number, clientY: number) => {
		const p = pickGround(clientX, clientY);
		if (!p) return;
		const q = legalise(p, AIM_LO, AIM_HI);
		jackAimRef.current = q;
		setJackAim(q);
	}, [legalise, pickGround]);

	/**
	 * Throw the jack at the chosen spot. Not a placement: it flies, with a small spread, so picking
	 * the far edge of the window is a real gamble. Illegal landings fall through to `place-jack`
	 * exactly as an AI jack does — one settle path, no special case.
	 */
	const throwJackAt = useCallback(() => {
		const s = simRef.current, m = matchRef.current, aim = jackAimRef.current;
		if (!s || !aim || !jackAiming()) return;
		const v = jackThrow(s, m, aim, JACK_SPREAD_PLAYER, rngRef.current++);
		jackAimRef.current = null;
		setJackAim(null);
		leaveJackView();
		// Only the velocity travels. The spread is already baked into it, so the other board replays
		// the same flight without ever seeing the aim or the seeded draw behind it.
		if (onlineRef.current) sendMove({ kind: 'throw', msg: { vx: v.vx, vy: v.vy, vz: v.vz, jack: true, n: movesRef.current } });
		doThrow(m.turn, v, true);
	}, [doThrow, jackAiming, leaveJackView, sendMove]);

	/* ---------- camera controls ---------- */

	const tiltBy = useCallback((d: number) => {
		cancelIntro();
		camPitchRef.current = Math.max(CAM_PITCH_LOW, Math.min(CAM_PITCH_HIGH, camPitchRef.current + d));
		syncAim();
	}, [cancelIntro, syncAim]);

	/** Zoom in on the head, or back out to the throwing eye. Inspection only. */
	const zoomBy = useCallback((d: number) => {
		cancelIntro(true);
		const z = Math.max(0, Math.min(1, zoomRef.current + d));
		zoomRef.current = z;
		setZoom(z);
	}, [cancelIntro]);

	/* ---------- the aim drag ---------- */

	/** The launch pad in client px, asked of the element that draws it. The box is laid out by CSS,
	 *  so reading it back is the only way the hit test cannot drift from the drawing — the old
	 *  version re-derived the same clamp in JS and in a custom property. */
	const armBox = useCallback((): DOMRect | null => armElRef.current?.getBoundingClientRect() ?? null, []);

	/** The loft a touch on the pad asks for: 1 (plomb) at the bottom edge, 0 (grazing) at the top.
	 *  Upside down against the screen on purpose — the gesture that lobs is the one that starts low
	 *  and has the whole pad to swing through. The padding lets a thumb reach a full plomb without
	 *  having to land exactly on the edge. */
	const boardAt = useCallback((b: DOMRect, y: number): number => {
		const top = b.top + BOARD_PAD_PX, bot = b.bottom - BOARD_PAD_PX;
		const t = (y - top) / Math.max(1, bot - top);
		return t < 0 ? 0 : t > 1 ? 1 : t;
	}, []);

	/* The jack has its own path — aimed with a ring, thrown with a button — so the strip stays inert
	   during that phase. Two ways to throw the same jack would mean one of them ignores the ring. */
	const canThrow = useCallback((): boolean =>
		statusRef.current === 'aim' && matchRef.current.turn === mySideRef.current
		&& matchRef.current.phase !== 'throw-jack'
		&& viewRef.current === 'jeu' && !pinchRef.current, []);

	const aimStart = useCallback((x: number, y: number) => {
		sfx.unlock(); // first canvas contact of the session is the gesture iOS needs to arm audio
		cancelIntro(); // any contact interrupts the walk-up
		const cv = canvasRef.current;
		if (!cv) return;
		if (statusRef.current === 'placing' && matchRef.current.turn === mySideRef.current) {
			const p = pickGround(x, y);
			if (p) { placeRef.current = legalise(p); setPlaceOk(true); }
			dragRef.current = { mode: 'place', x0: x, y0: y, a0: 0, b0: 0 };
			return;
		}
		// While the jack is thrown the pad is hidden, and its area is just more ground to aim at.
		const pad = matchRef.current.phase === 'throw-jack' ? null : armBox();
		// A box now, not a half-plane: the pad no longer spans the width, so the pitch on either side
		// of it has to stay a camera drag. That is the point of shrinking it.
		if (pad && x >= pad.left && x <= pad.right && y >= pad.top && y <= pad.bottom) {
			// The board is the arm. Off the game view there is nothing to throw, so a tap here brings
			// the game view back rather than being a dead zone — unless the jack is being aimed, where
			// leaving the top view mid-gesture would throw away the spot the player just picked.
			if (viewRef.current !== 'jeu') { if (!jackAiming()) setViewKey('jeu'); return; }
			if (!canThrow()) return;
			setCallArm(false); // found it — stop waving
			// Back to the throwing eye: the zoom is for reading the head, and the boule leaves from
			// the circle whatever the eye is doing. Previewing an arc that starts behind you is
			// nonsense, and `doThrow` resets it anyway — this only makes it happen before the preview.
			zoomRef.current = 0;
			setZoom(0);
			powerRef.current = 0;
			// The press point IS the loft — this is the whole launch board. The yaw is sampled off
			// the camera in the same beat, as the direction the sideways steer works from.
			// `syncAim` refuses once the drag is armed, so the order matters — arm second.
			syncAim();
			const loftNow = elevationForBoard(boardAt(pad, y));
			aimLoftRef.current = loftNow;
			setLoft(loftNow);
			// Expert mode: the press point across the board is the effet, as its height is the loft.
			spinRef.current = effetRef.current ? spinAcross(pad, x) : 0;
			setSpin(spinRef.current);
			// b0 carries the seam for an arm drag, because power is measured from the seam and not from
			// the press point: the board is the safe zone, and a pull that has not cleared it is not a
			// throw yet. Sampled once here — the rect cannot move under a finger that is already down.
			// Declared cost of the inversion: the seam is the pad's TOP, so a plomb pressed at the
			// bottom drags the whole pad before it charges, while a roulette charges at once.
			dragRef.current = { mode: 'arm', x0: x, y0: y, a0: aimYawRef.current, b0: pad.top };
			// Daily and online sway like Moyen for everyone: a shared board must not favour a ladder.
			const skill = dailyRef.current || onlineRef.current ? DIFFS.moyen.skill
				: lvActiveRef.current ? levelSkillRef.current : DIFFS[diffRef.current].skill;
			// A heavy or big boule is harder to hold steady: the make widens the hand's sway.
			const hand = simRef.current?.kits?.[mySideRef.current].aim ?? 1;
			swayRef.current = { t0: performance.now(), amp: VISEE ? 0 : swayAmp(skill) * hand, phase: Math.random() * Math.PI * 2, turn0: Math.random() * Math.PI * 2 };
			setArmed(true);
			aimDirtyRef.current = true;
			return;
		}
		// Aiming the jack, above the strip. Must come before the early return below: that return is
		// there to hold the top view still, which is exactly the condition this gesture needs.
		if (viewRef.current === 'dessus' && jackAiming()) {
			moveJackAim(x, y);
			dragRef.current = { mode: 'jackaim', x0: x, y0: y, a0: 0, b0: 0 };
			return;
		}
		// The top view holds still: the tap that places the jack must land where it was aimed.
		if (viewRef.current === 'dessus') return;
		dragRef.current = viewRef.current === 'tete'
			? { mode: 'look', x0: x, y0: y, a0: headYawRef.current, b0: headPitchRef.current }
			: { mode: 'look', x0: x, y0: y, a0: camYawRef.current, b0: camPitchRef.current };
	}, [armBox, boardAt, canThrow, cancelIntro, jackAiming, legalise, moveJackAim, pickGround, setViewKey, syncAim]);

	const aimMove = useCallback((x: number, y: number) => {
		const d = dragRef.current;
		if (!d) return;
		if (d.mode === 'place') {
			if (statusRef.current !== 'placing') return;
			const p = pickGround(x, y);
			if (p) { placeRef.current = legalise(p); setPlaceOk(true); }
			return;
		}
		if (d.mode === 'jackaim') {
			if (jackAiming()) moveJackAim(x, y);
			return;
		}
		if (d.mode === 'arm') {
			if (!canThrow()) return;
			/* Measured from the seam, not from the press point. Asked for as "coming back into the
			   launch zone cancels the throw", which only holds if being inside the zone means zero
			   power — press-relative power cannot express it: the board is 200 px tall in fullscreen
			   and a full pull is 190 px, so a press at the bottom would saturate BEFORE clearing the
			   board and a soft roulette could never leave. The cost is dead travel from a low press
			   up to the seam, which is the pull-back of the gesture and is shown as such. */
			const p = Math.max(0, Math.min(1, (d.b0 - y) / POWER_PX));
			// Sideways in the strip steers the throw and nothing else — the eye keeps the framing it
			// had. Same rad-per-px as the camera drag, so the gesture reads the same wherever the
			// thumb is. The dead band is not polish: a thumb pulling 190 px down wanders 10-30 px
			// sideways on the way, which without it is a degree or two of drift nobody asked for.
			// The loft is deliberately NOT re-read here: a pull of 190 px would sweep the whole board
			// on its way up, and the angle the player chose has to survive the pull that fires it.
			const dx = x - d.x0;
			const steer = Math.abs(dx) <= AIM_DEAD_PX ? 0 : dx - Math.sign(dx) * AIM_DEAD_PX;
			const yaw = Math.max(-YAW_MAX, Math.min(YAW_MAX, d.a0 - steer * YAW_PER_PX));
			if (p !== powerRef.current || yaw !== aimYawRef.current) aimDirtyRef.current = true;
			aimYawRef.current = yaw;
			powerRef.current = p;
			setPower(p);
			// Only the arm streams. A player idly turning the camera would push 12 messages a second
			// for as long as they kept looking around.
			if (p >= 0.06) streamAim(true);
			return;
		}
		if (viewRef.current === 'tete') {
			headYawRef.current = d.a0 - (x - d.x0) * YAW_PER_PX * 2;
			// Opposite sign to the game view on purpose: there the drag grabs the WORLD, here it
			// moves the EYE around the head, which is what every orbit control does.
			headPitchRef.current = Math.max(HEAD_PITCH_MIN, Math.min(HEAD_PITCH_MAX, d.b0 + (y - d.y0) * PITCH_PER_PX));
			return;
		}
		if (viewRef.current !== 'jeu') return;
		// Drag right looks right on screen: the camera looks down -yaw, so the sign flips here.
		camYawRef.current = Math.max(-CAM_YAW_MAX, Math.min(CAM_YAW_MAX, d.a0 - (x - d.x0) * YAW_PER_PX));
		// The finger leads the gaze: slide up and the view looks up (a lower pitch raises the look target).
		camPitchRef.current = Math.max(CAM_PITCH_LOW, Math.min(CAM_PITCH_HIGH, d.b0 + (y - d.y0) * PITCH_PER_PX));
		syncAim();
	}, [canThrow, jackAiming, legalise, moveJackAim, pickGround, streamAim, syncAim]);

	const aimEnd = useCallback(() => {
		const d = dragRef.current;
		dragRef.current = null;
		if (d?.mode === 'arm') setArmed(false);
		if (!d || d.mode !== 'arm' || !canThrow()) { swayRef.current = null; return; }
		// The safe zone, and it needs no test of its own: a finger still on the board reads zero power
		// by construction, so "released without clearing the board" and "released without pulling" are
		// the same sentence. Sliding back down onto the board un-arms a throw already charged.
		if (powerRef.current < 0.06) {
			swayRef.current = null;
			powerRef.current = 0;
			setPower(0);
			aimDirtyRef.current = true;
			streamAim(false);
			return;
		}
		throwFromAim();
	}, [canThrow, streamAim, throwFromAim]);

	const { onPointerDown } = usePointerDrag(aimStart, aimMove, aimEnd);

	/* The zoom slider. A DOM sibling above the canvas, so the canvas handler never sees the event
	   and no stopPropagation is needed. Its own usePointerDrag instance: each one binds its own
	   element and posts its own document listeners. Touching it anywhere jumps straight to that
	   value — there is no grab-the-thumb-first step. */
	const zoomTrackRef = useRef<HTMLDivElement | null>(null);
	const zoomTo = useCallback((clientY: number) => {
		const el = zoomTrackRef.current;
		if (!el) return;
		const r = el.getBoundingClientRect();
		const z = Math.max(0, Math.min(1, (r.bottom - clientY) / Math.max(1, r.height)));
		zoomRef.current = z;
		setZoom(z);
	}, []);
	const { onPointerDown: onZoomDown } = usePointerDrag(
		(_x, y) => { cancelIntro(true); zoomDragRef.current = true; zoomTo(y); },
		(_x, y) => zoomTo(y),
		() => { zoomDragRef.current = false; },
	);
	/* The pad slides along the bottom edge. Its travel is measured, not declared: the side gauges are
	   vertically centred, so on a short screen they reach down into the pad's band and the travel
	   stops at them. A gauge wholly above the band leaves the whole width. */
	const layoutPad = useCallback(() => {
		const wrap = wrapRef.current, el = armElRef.current;
		if (!wrap || !el) return;
		const wr = wrap.getBoundingClientRect();
		const W = wr.width, w = el.offsetWidth;
		const bandTop = wr.top + el.offsetTop - PAD_HEAD;
		/* Two passes: the zoom and the leaderboard pill take presses and are never covered; the loft
		   gauge is inert, so when a short canvas leaves no room between all three the pad may sit on it. */
		const edges = (sel: string): { l0: number; r0: number } => {
			let l0 = PAD_EDGE, r0 = PAD_EDGE;
			for (const o of document.querySelectorAll(sel)) {
				const r = o.getBoundingClientRect();
				if (r.width < 1 || r.bottom <= bandTop || r.top >= wr.bottom || r.right <= wr.left || r.left >= wr.right) continue;
				if (r.left + r.width / 2 < wr.left + W / 2) l0 = Math.max(l0, r.right - wr.left + PAD_GAP);
				else r0 = Math.max(r0, wr.right - r.left + PAD_GAP);
			}
			return { l0, r0 };
		};
		const all = edges('.pe-loft, .pe-zoom, .lbc-pill');
		let lo = all.l0, hi = W - all.r0 - w;
		if (hi < lo) { const hard = edges('.pe-zoom, .lbc-pill'); lo = hard.l0; hi = W - hard.r0 - w; }
		if (hi < lo) lo = hi = Math.max(PAD_EDGE, Math.min(W - PAD_EDGE - w, (lo + hi) / 2));
		// Piecewise, so 0.5 is the canvas centre even when the two gauges are not the same width.
		const c = Math.max(lo, Math.min(hi, (W - w) / 2));
		padRangeRef.current = { lo, hi, c };
		const f = padXRef.current[padOrient()];
		const left = Math.round(f <= 0.5 ? lo + (c - lo) * f * 2 : c + (hi - c) * (f - 0.5) * 2);
		const mid = left + w / 2;
		shoulderRef.current = mid > W * 0.55 ? -1 : 1;
		// The state line rides the same fraction of the width, so it hugs the pad without leaving the screen.
		const label = Math.max(0, Math.min(1, (mid - PAD_EDGE) / Math.max(1, W - PAD_EDGE * 2)));
		const grip = mid > W / 2 + 1 ? 'l' : 'r';
		const gripLeft = grip === 'r' ? left + w + 6 : left - 6 - PAD_GRIP_W;
		/* The promo takes the free side of the band, never a gauge's or the grip's room. The pad never
		   yields to it: it is laid out after the pad, and only if the side is wide enough to read. */
		const inL = Math.min(left, gripLeft) - PAD_GAP - all.l0;
		const inR = W - all.r0 - (Math.max(left + w, gripLeft + PAD_GRIP_W) + PAD_GAP);
		const room = Math.max(inL, inR);
		const pw = Math.min(PROMO_MAX, room);
		const ph = el.offsetHeight; // the card shares the pad's band height
		const promo = room < PROMO_MIN ? null
			: { left: Math.round(inL >= inR ? all.l0 : W - all.r0 - pw), width: Math.round(pw), height: ph };
		setPadPos((p) => (p && p.left === left && p.label === label && p.grip === gripLeft && p.mid === Math.round(mid)
			&& p.promo?.left === promo?.left && p.promo?.width === promo?.width && p.promo?.height === promo?.height
			? p : { left, label, grip: gripLeft, promo, mid: Math.round(mid) }));
	}, []);

	const savePadX = useCallback((f: number) => {
		const next = { ...padXRef.current, [padOrient()]: f };
		padXRef.current = next;
		try { localStorage.setItem(PAD_KEY, JSON.stringify(next)); } catch { /* private mode */ }
		setPadX(next);
		layoutPad();
	}, [layoutPad]);

	/* The grip beside the pad. The pad itself cannot be the handle: a press there is a loft and a
	   sideways slide is the aim. Snaps to left, centre and right when released close to them. */
	const { onPointerDown: onGripDown } = usePointerDrag(
		(x) => {
			const el = armElRef.current;
			if (!el) return;
			padGripRef.current = { x0: x, left0: el.offsetLeft };
			setPadGrip('held');
			try { localStorage.setItem(PAD_GRIP_KEY, '1'); } catch { /* private mode */ }
		},
		(x) => {
			const g = padGripRef.current;
			if (!g) return;
			const { lo, hi, c } = padRangeRef.current;
			const p = Math.max(lo, Math.min(hi, g.left0 + x - g.x0));
			const f = p <= c ? (c > lo ? (p - lo) / (c - lo) / 2 : 0.5) : (hi > c ? 0.5 + (p - c) / (hi - c) / 2 : 0.5);
			padXRef.current = { ...padXRef.current, [padOrient()]: f };
			layoutPad();
		},
		() => {
			if (!padGripRef.current) return;
			padGripRef.current = null;
			const f = padXRef.current[padOrient()];
			savePadX(PAD_SNAPS.find((s) => Math.abs(s - f) < PAD_SNAP_R) ?? f);
			setPadGrip('idle');
		},
	);
	const onGripKey = useCallback((e: React.KeyboardEvent) => {
		const d = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0;
		if (!d) return;
		e.preventDefault();
		savePadX(Math.max(0, Math.min(1, padXRef.current[padOrient()] + d)));
	}, [savePadX]);

	const onZoomKey = useCallback((e: React.KeyboardEvent) => {
		const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? ZOOM_STEP
			: e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -ZOOM_STEP
			: e.key === 'Home' ? -1 : e.key === 'End' ? 1 : 0;
		if (!d) return;
		e.preventDefault();
		zoomBy(d);
	}, [zoomBy]);

	useEffect(() => {
		const cv = canvasRef.current;
		if (!cv) return;
		// The wheel zooms, in every view. Nothing about the throw is on it: the loft is on the board.
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			const up = e.deltaY < 0;
			if (viewRef.current === 'jeu') zoomBy(up ? ZOOM_STEP : -ZOOM_STEP);
			else if (viewRef.current === 'tete') {
				cancelIntro();
				headDistRef.current = Math.max(HEAD_DIST_MIN, Math.min(HEAD_DIST_MAX, headDistRef.current + (up ? -0.45 : 0.45)));
			}
		};
		cv.addEventListener('wheel', onWheel, { passive: false });

		// A second finger cancels the gesture instead of doing anything. Native listeners: React's
		// multi-touch pointer events are dead on a real iPhone (ios-touch-input memory). This is what
		// stops a two-finger page gesture from firing a boule.
		const onTouchStart = (e: TouchEvent) => {
			if (e.touches.length < 2) return;
			pinchRef.current = true;
			dragRef.current = null;
			setArmed(false);
			powerRef.current = 0;
			setPower(0);
			aimDirtyRef.current = true;
		};
		const onTouchEnd = (e: TouchEvent) => { if (e.touches.length < 2) pinchRef.current = false; };
		cv.addEventListener('touchstart', onTouchStart, { passive: true });
		cv.addEventListener('touchend', onTouchEnd);
		cv.addEventListener('touchcancel', onTouchEnd);
		return () => {
			cv.removeEventListener('wheel', onWheel);
			cv.removeEventListener('touchstart', onTouchStart);
			cv.removeEventListener('touchend', onTouchEnd);
			cv.removeEventListener('touchcancel', onTouchEnd);
		};
	}, [cancelIntro, zoomBy]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (isTypingTarget(e.target)) return;
			if (e.key === 'ArrowUp') { e.preventDefault(); tiltBy(-0.06); }
			else if (e.key === 'ArrowDown') { e.preventDefault(); tiltBy(0.06); }
			else if (e.key === 'v' || e.key === 'V') cycleView();
			else if (e.key === 'w' || e.key === 'W') { e.preventDefault(); zoomBy(ZOOM_STEP); }
			else if (e.key === 's' || e.key === 'S') { e.preventDefault(); zoomBy(-ZOOM_STEP); }
			else if (e.key === 'c' || e.key === 'C') zoomBy(-1);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [cycleView, tiltBy, zoomBy]);

	useEffect(() => {
		const wrap = wrapRef.current;
		if (!wrap) return;
		resize();
		const ro = new ResizeObserver(resize);
		ro.observe(wrap);
		return () => ro.disconnect();
	}, [resize]);

	// The side gauges come and go with the view, so the pad's travel is re-measured with them.
	useLayoutEffect(() => {
		layoutPad();
		const wrap = wrapRef.current;
		if (!wrap) return;
		const ro = new ResizeObserver(layoutPad);
		ro.observe(wrap);
		return () => ro.disconnect();
	}, [layoutPad, padX, view, match.phase, status]);

	useEffect(() => {
		const onFs = () => requestAnimationFrame(resize);
		document.addEventListener('fullscreenchange', onFs);
		document.addEventListener('webkitfullscreenchange', onFs);
		return () => {
			document.removeEventListener('fullscreenchange', onFs);
			document.removeEventListener('webkitfullscreenchange', onFs);
		};
	}, [resize]);

	/**
	 * My turn to throw the jack: open the top view and drop the aiming ring in the middle of the
	 * legal window. Seeding it here rather than on first touch means the screen is never empty and
	 * the mechanic shows itself. Driven off the phase, so it covers a new game, a new end and a
	 * rematch without any of them having to remember.
	 */
	useEffect(() => {
		const mine = match.phase === 'throw-jack' && match.turn === mySide && status === 'aim';
		if (!mine) {
			if (jackAimRef.current) { jackAimRef.current = null; setJackAim(null); }
			return;
		}
		if (jackAimRef.current) return;
		const c = match.circle;
		const p = { x: c.x, y: c.y + match.dir * (MIN_JACK + MAX_JACK) / 2 };
		jackAimRef.current = p;
		setJackAim(p);
		enterJackView();
	}, [enterJackView, match.circle, match.dir, match.phase, match.turn, mySide, status]);

	/* ---------- impacts ---------- */

	const onImpact = useCallback((im: Impact) => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s) return;
		const x = wx(im.x), z = wz(im.y);
		if (im.kind === 'ground') {
			if (im.speed >= MARK_SPEED) g.marks.add(s.t, im);
			if (im.speed < 1.2) return;
			g.fx.puff(x, im.z - BOULE_R, z, im.speed, DUST[s.t.surface.id]);
			sfx.groundHit(im.speed, s.t.surface.id);
		} else if (im.kind === 'boule') {
			g.fx.puff(x, im.z, z, im.speed * 0.6, 0xf2e6d2);
			if (im.speed > 3.5) g.fx.ring(x, im.z - BOULE_R, z, 0xffd166);
			sfx.clack(im.speed, im.jack);
		} else if (im.kind === 'out') {
			// Crossing the line low means running into the plank; a lob sails over it in silence.
			if (im.z - heightAt(s.t, im.x, im.y) < 0.12) sfx.plank(im.speed, im.jack);
		} else if (im.kind === 'pebble') {
			if (im.speed < 1) return;
			g.fx.puff(x, im.z + 0.01, z, im.speed * 0.35, DUST[s.t.surface.id]);
			sfx.pebble(im.speed);
		}
	}, []);

	/* ---------- the aim preview ---------- */

	const rebuildArc = useCallback(() => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s) return;
		killMesh(g.arcAir); killMesh(g.arcRoll);
		g.arcAir = g.arcRoll = null;
		g.marker.visible = false;
		for (const k of breathMeshRef.current) killMesh(k);
		breathMeshRef.current = [];
		const m = matchRef.current;
		if (statusRef.current !== 'aim' || m.turn !== mySideRef.current || viewRef.current !== 'jeu'
			|| powerRef.current < 0.06) return;

		const asJack = m.phase === 'throw-jack';
		const h = aimHeading();
		const v = withSpin(throwVelocity(h.x, h.y, aimSpeed(), aimLoft()));
		const from = m.circle;
		const mk = (c: Sim) => place(c.t, asJack ? makeJack(from.x, from.y) : makeBoule(from.x, from.y, m.turn, c.kits?.[m.turn]));
		const pred = predictThrow(s, from, v, mk);

		// What it meets first in the air colours the path (Pétanque Game): the player lets go as it shows.
		const tint = pathTint(pred, m.turn);
		arcPtsRef.current = pred.air;
		// Chevrons in a 7 cm band, the roll's piece a little narrower (Pétanque Game).
		g.arcAir = arcRibbon(pred.air, tint, 0.07, g.camera.position);
		if (g.arcAir) g.scene.add(g.arcAir);
		g.arcRoll = arcRibbon(pred.roll, tint, 0.05, g.camera.position);
		if (g.arcRoll) g.scene.add(g.arcRoll);
		if (pred.land) {
			g.marker.position.copy(pred.land);
			g.marker.position.y += 0.012;
			(g.marker.material as THREE.MeshBasicMaterial).color.setHex(tint);
			g.marker.visible = true;
		}
		const sw = swayRef.current;
		if (!sw) breathAimRef.current = null;
		if (VISEE && sw) {
			// The circle is white, never the path's tint: the path says what it meets, the circle how precise.
			g.marker.visible = false;
			const add = (mesh: THREE.Mesh) => { g.scene.add(mesh); breathMeshRef.current.push(mesh); };
			const key = `${v.vx},${v.vy},${v.vz},${v.spin ?? 0},${s.bs.length}`;
			let aim = breathAimRef.current;
			if (aim?.key !== key) aim = breathAimRef.current = { key, land: landingOf(s, v, mk), struck: struckOf(s, v, mk) };
			const c = aim.land;
			if (c) {
				const { r, pulse } = breathRadius((performance.now() - sw.t0) / 1000);
				add(groundRing(s.t, c.x, c.y, r, 0xffffff, 0.012, 0.95));
				// At its tightest a halo runs out of it and fades: the moment to let go.
				if (pulse != null) add(groundRing(s.t, c.x, c.y, r + 0.04 + 0.12 * pulse, 0xffffff, 0.016, 0.8 * (1 - pulse)));
			}
			const body = aim.struck == null ? null : g.meshes[aim.struck];
			if (body?.visible) {
				// The body itself lit, a white rim round it seen from any side, never a ring on the ground (Raphaël, 16/12).
				// The rim keeps about 4 px on screen however far the body lies.
				const r = s.bs[aim.struck!].r, rim = r + body.position.distanceTo(g.camera.position) * 0.004;
				add(outlineShell(body.position, rim, 0.95));
				add(outlineShell(body.position, rim + (rim - r) * 0.5, 0.35));
			}
		}
	}, [aimHeading, aimLoft, aimSpeed, withSpin]);

	/* ---------- where the action is ---------- */

	/**
	 * Zoom out to the head, hold, come back — as a player would look before throwing. Only a timer:
	 * the existing zoom easing does the whole move, so this never touches the pitch or the yaw and
	 * the throw is identical before and after. Skipped in the daily, where the chrono is the tiebreak.
	 */
	const maybeIntro = useCallback((now: number) => {
		const m = matchRef.current, s = simRef.current;
		if (dailyRef.current || !s) return;
		// The review is armed on the settle that hands the turn over, one step before this runs.
		// It goes to the same place, so restarting it here would only cut it short.
		if (introRef.current) return;
		if (statusRef.current !== 'aim' || m.turn !== mySideRef.current) return;
		if (viewRef.current !== 'jeu' || m.phase !== 'play') return;
		if (!s.bs.some((b) => b.live)) return; // nothing to go and look at yet
		if (dist2(m.circle, headFocus()) < INTRO_STOP) return;
		zoomRef.current = INTRO_ZOOM;
		setZoom(INTRO_ZOOM);
		introRef.current = { stage: 'out', until: now + INTRO_OUT * 1000, hold: INTRO_HOLD * 1000, back: INTRO_BACK * 1000 };
	}, [headFocus]);

	/* ---------- per-frame ---------- */

	const tick = useCallback((now: number, dt: number) => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s || !g.pitch) return;

		// Physics, fixed step. The guard keeps a stalled tab from simulating minutes in one frame.
		if (statusRef.current === 'rolling') {
			accRef.current += dt * 1000;
			let guard = 0;
			while (accRef.current >= STEP && guard++ < 8) {
				accRef.current -= STEP;
				const bs = s.bs, pp = prevRef.current;
				for (let i = 0; i < bs.length; i++) { pp[i].x = bs[i].x; pp[i].y = bs[i].y; pp[i].z = bs[i].z; }
				const imps = impactsRef.current;
				imps.length = 0;
				stepSim(s, STEP / 1000, imps);
				for (const im of imps) onImpact(im);
				rollTimeRef.current += STEP / 1000;
				if (isSettled(bs) || rollTimeRef.current > ROLL_CAP) {
					accRef.current = 0;
					onSettled();
					break;
				}
			}
			alphaRef.current = statusRef.current === 'rolling' ? accRef.current / STEP : 1;
		} else {
			alphaRef.current = 1;
		}

		// Read the match AFTER the step, never before. A boule that settles in this very frame hands
		// the turn over inside onSettled, and a stale `turn` here armed the AI on the player's turn —
		// which is how the AI came to replay while it held the point and to throw a fourth boule.
		const m = matchRef.current;

		// A new turn re-centres both, on the head rather than on the lane axis. This used to live in
		// aimStart, but zeroing the yaw on every press would swing the view out from under the
		// player mid-gesture.
		const key = `${m.endNo}:${m.turn}:${m.phase}:${m.left[0]}${m.left[1]}`;
		if (key !== turnKeyRef.current) {
			turnKeyRef.current = key;
			camYawRef.current = yawToHead();
			aimYawRef.current = Math.max(-YAW_MAX, Math.min(YAW_MAX, camYawRef.current));
			aimDirtyRef.current = true;
			maybeIntro(now);
		}
		const intro = introRef.current;
		if (intro && now >= intro.until) {
			if (intro.stage === 'out') introRef.current = { ...intro, stage: 'hold', until: now + intro.hold };
			else if (intro.stage === 'hold') {
				introRef.current = { ...intro, stage: 'back', until: now + intro.back };
				zoomRef.current = 0;
				setZoom(0);
			} else introRef.current = null;
		}

		// The AI takes a beat before playing, otherwise its throw reads as a glitch. Online, seat 1
		// is a person: waking the AI here would play their boule for them.
		if (!onlineRef.current
			&& (statusRef.current === 'aim' || statusRef.current === 'placing') && m.turn === AI && !aiPendingRef.current) {
			aiPendingRef.current = true;
			// Never mid-review: the AI throwing while the eye is still up the lane looking at the last
			// boule reads as a boule appearing out of nowhere.
			aiAtRef.current = Math.max(now + AI_THINK_MS, reviewUntilRef.current);
			// A boule (not the jack, not a placing): plan it now and let the hand act it out first.
			const jk = jackRef.current;
			if (statusRef.current === 'aim' && m.phase === 'play' && jk && m.left[AI] > 0) {
				const skill = lvActiveRef.current ? levelSkillRef.current : DIFFS[diffRef.current].skill;
				const v = planThrow(s, jk, m, AI, skill, rngRef.current++);
				aiPlanRef.current = { v, m, start: aiAtRef.current, ...gestureOf(v, m.dir) };
				aiAtRef.current += FOE_GESTURE_MS;
			}
		}
		if (aiPendingRef.current && now >= aiAtRef.current) {
			aiPendingRef.current = false;
			aiAct();
		}
		if (statusRef.current === 'end' && now >= endAtRef.current) nextEnd();
		drawFoeHand(now);

		// While the pad is held the sway moves the throw every frame, so the preview must follow it:
		// the moving arc and landing marker are how the player times the release.
		if (aimDirtyRef.current || (swayRef.current && powerRef.current >= 0.06)) { aimDirtyRef.current = false; rebuildArc(); }

		/* --- meshes --- */
		slideChevrons(now / 1000);
		const a = alphaRef.current;
		const best: (Boule | null)[] = [null, null];
		let holderBest: Boule | null = null;
		const bestJack = jackRef.current;
		if (statusRef.current !== 'rolling' && !dailyRef.current && bestJack?.live) {
			const gaps = [Infinity, Infinity];
			for (const b of s.bs) {
				if (!b.live || (b.side !== 0 && b.side !== 1)) continue;
				const d = edgeGap(b, bestJack);
				if (d < gaps[b.side]) { gaps[b.side] = d; best[b.side] = b; }
			}
			holderBest = gaps[0] < gaps[1] ? best[0] : gaps[1] < gaps[0] ? best[1] : null;
		}
		const beat = BEST_WIDE + BEST_BEAT * (0.5 + 0.5 * Math.sin((now / 1000) * BEST_HZ * Math.PI * 2));
		for (let i = 0; i < s.bs.length; i++) {
			const b = s.bs[i], mesh = g.meshes[i], p = prevRef.current[i];
			if (!mesh) continue;
			mesh.visible = b.live;
			const bx = p && a < 1 ? p.x + (b.x - p.x) * a : b.x;
			const by = p && a < 1 ? p.y + (b.y - p.y) * a : b.y;
			const bz = p && a < 1 ? p.z + (b.z - p.z) * a : b.z;
			mesh.position.set(wx(bx), bz - sinkOf(s.t, b), wz(by));
			const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
			if (sp > 0.25) {
				SPIN.set(b.vy, 0, -b.vx).normalize();
				mesh.rotateOnWorldAxis(SPIN, (sp * dt) / b.r);
			}
			/* The contact shadow follows the ground point, not the body: a boule in the air keeps its
			   mark under where it will land, which is the only cue the eye has for the height of a
			   lob. Hidden once it is a metre up, where a mark that size stops meaning anything. */
			const shade = g.shades[i];
			if (shade) {
				const air = bz - heightAt(s.t, bx, by) - b.r;
				shade.visible = b.live && air < 1.0;
				if (shade.visible) {
					layFlat(shade, s.t, bx, by);
					const f = 1 - Math.max(0, air) * 0.85;
					(shade.material as THREE.MeshBasicMaterial).opacity = 0.5 * f;
					shade.scale.setScalar(b.r * 2.1 * (1 + Math.max(0, air) * 0.5));
				}
			}

			const halo = g.halos[i];
			if (!halo) continue;
			halo.visible = b.live;
			if (!b.live) continue;
			halo.position.set(wx(bx), heightAt(s.t, bx, by) + 0.008, wz(by));
			// Grows with camera distance AND with the field, so the ring keeps its apparent size.
			// The floor is a world size though, so it has to be un-divided by the field or a zoomed
			// ring shrinks to exactly the boule radius and disappears into its silhouette.
			const rr = haloRadius(halo.position.distanceTo(g.camera.position), g.camera.fov,
				HALO_PER_M, haloFloorFor(HALO_MIN_R, g.camera.fov))
				* (b === holderBest ? beat : b === best[0] || b === best[1] ? BEST_WIDE : 1);
			halo.scale.set(rr, 1, rr);
		}

		// The daily's target, pointed at while there is a shot to take. Sized by camera distance so it
		// reads the same at 6 m and at 10 m.
		const tgt = dailyRef.current?.target;
		g.pointer.visible = !!tgt && tgt.live && statusRef.current === 'aim';
		if (tgt && g.pointer.visible) {
			const k = Math.max(0.05, g.pointer.position.distanceTo(g.camera.position) * 0.022);
			const bob = (Math.sin(performance.now() / 260) + 1) * 0.25 * k;
			g.pointer.position.set(wx(tgt.x), tgt.z + tgt.r + 0.04 + bob, wz(tgt.y));
			g.pointer.scale.setScalar(k);
		}

		// The circle and the legal window are sampled on the terrain, so they are rebuilt when the
		// circle moves — once an end — or the TERRAIN changes, and never touched per frame. A new deal
		// often starts from the same circle: keyed on position alone, the rings kept the last deal's
		// heights and sank under (or floated over) a ground with a different faux plat.
		if (!g.laidAt || g.laidAt.t !== s.t || g.laidAt.x !== m.circle.x || g.laidAt.y !== m.circle.y) layGround();
		g.rings.visible = m.phase === 'throw-jack' || m.phase === 'place-jack';

		// Where the jack is being aimed. Sampled on the terrain like every other ground ring — a flat
		// one sinks under the relief — so it is rebuilt when the target moves, never per frame.
		const ja = jackAimRef.current;
		g.jackAim.visible = ja !== null;
		if (ja && (!g.jackAimAt || g.jackAimAt.x !== ja.x || g.jackAimAt.y !== ja.y)) {
			killGroup(g.jackAim);
			g.jackAim.add(groundRing(s.t, ja.x, ja.y, JACK_AIM_R, HALO[2], 0.02));
			g.jackAim.add(groundRing(s.t, ja.x, ja.y, JACK_AIM_R * 0.4, HALO[2], 0.02));
			g.jackAimAt = { x: ja.x, y: ja.y };
		}

		/* One ring per boule, centred on the jack. Hidden while anything moves: a ring is a measurement,
		   and a measurement of a rolling boule is a lie. Keyed on the resting positions rather than
		   rebuilt per frame — each ring is sampled on the relief, which is 48 to 96 segments of tube. */
		const jk = jackRef.current;
		/* Kept up through 'end' on purpose, and not gated on the phase: `finishEnd` has already
		   flipped it to 'throw-jack' by then, and that is the exact moment the player is counting. */
		const showDists = distsRef.current && !dailyRef.current && !!jk && jk.live
			&& (statusRef.current === 'end' || (statusRef.current === 'aim' && m.phase === 'play'));
		g.dists.visible = showDists;
		if (!showDists) {
			g.distsKey = '';
		} else if (jk) {
			let key = `${jk.x.toFixed(3)},${jk.y.toFixed(3)}`;
			for (const b of s.bs) if (b.live && b !== jk) key += `|${b.x.toFixed(3)},${b.y.toFixed(3)}`;
			if (key !== g.distsKey) {
				g.distsKey = key;
				killGroup(g.dists);
				for (const b of s.bs) {
					if (!b.live || b === jk || (b.side !== 0 && b.side !== 1)) continue;
					g.dists.add(groundRing(s.t, jk.x, jk.y, dist2(b, jk), haloOf(b.side, mySideRef.current), DIST_TUBE, DIST_ALPHA));
				}
			}
		}

		/* The opponent drawing back: their flight as it would go, the same prediction as our own arc
		   in their colour. Online from their streamed aim (rebuilt once per message, dropped when the
		   stream dries up — a frozen arc would read as an aim still held); against the AI from the
		   boule its hand is acting out, once per gesture. A straight ray on the ground said where,
		   never how. */
		const ra = remoteAimRef.current;
		const plan = aiPlanRef.current;
		const aiArc = plan !== null && now >= plan.start && statusRef.current === 'aim';
		const netArc = ra !== null && ra.live && now - ra.seen < AIM_STALE_MS && statusRef.current !== 'rolling';
		const arcKey = aiArc && plan ? -plan.start : netArc && ra ? ra.seen : 0;
		if (!aiArc && !netArc) {
			if (g.ray.visible) { killGroup(g.ray); g.ray.visible = false; g.rayAt = 0; }
		} else if (g.rayAt !== arcKey) {
			g.rayAt = arcKey;
			killGroup(g.ray);
			const v = aiArc && plan ? plan.v
				: throwVelocity(Math.sin(ra!.yaw) * m.dir, Math.cos(ra!.yaw) * m.dir, speedOf(ra!.power), ra!.loft);
			const from = m.circle, asJack = m.phase === 'throw-jack';
			const pred = predictThrow(s, from, v, (c) =>
				place(c.t, asJack ? makeJack(from.x, from.y) : makeBoule(from.x, from.y, m.turn, c.kits?.[m.turn])));
			const air = arcMesh(pred.air, HALO[1], 0.02);
			if (air) g.ray.add(air);
			const roll = arcMesh(pred.roll, 0xffc9c4, 0.014);
			if (roll) g.ray.add(roll);
			g.ray.visible = true;
		}

		// While the human places the jack by hand, the jack itself is the marker.
		if (statusRef.current === 'placing' && placeRef.current && jackRef.current) {
			const p = placeRef.current, i = s.bs.indexOf(jackRef.current);
			const jm = g.meshes[i], jh = g.halos[i], js = g.shades[i], gy = heightAt(s.t, p.x, p.y);
			if (jm) { jm.visible = true; jm.position.set(wx(p.x), gy + jackRef.current.r, wz(p.y)); }
			if (jh) { jh.visible = true; jh.position.set(wx(p.x), gy + 0.008, wz(p.y)); }
			if (js) { js.visible = true; layFlat(js, s.t, p.x, p.y); }
		}

		g.fx.update(dt);

		/* --- camera: zoom, then focus, then field, then pose --- */
		const view = viewRef.current;
		const ground = heightAt(s.t, m.circle.x, m.circle.y);

		// The zoom is eased first because the field is read off it. Under a thumb on the slider the
		// slow ease reads as latency, so the drag gets a shorter one.
		const ztau = zoomDragRef.current ? ZOOM_DRAG_TAU : ZOOM_TAU;
		zoomViewRef.current += (zoomRef.current - zoomViewRef.current) * (1 - Math.exp(-dt / ztau));
		const z = zoomViewRef.current;

		// The field comes before the pose: topCamera solves its height from the fov.
		const baseFov = verticalFov(VIEW_HFOV[view], g.camera.aspect);
		/* ZOOM_VFOV is a chosen stop, so it does NOT go through verticalFov — clamping it to
		   VFOV_MIN would cap the zoom at 1.9x on a phone, which is where it is needed most. */
		const wantFov = view === 'jeu' ? baseFov + (ZOOM_VFOV - baseFov) * z : baseFov;
		fovRef.current = fovRef.current === 0 ? wantFov
			: fovRef.current + (wantFov - fovRef.current) * (1 - Math.exp(-dt / Math.min(FOV_TAU, ztau)));
		if (Math.abs(g.camera.fov - fovRef.current) > 1e-3) {
			g.camera.fov = fovRef.current;
			g.camera.updateProjectionMatrix();
		}

		if (view === 'dessus') {
			// Anchored on the CIRCLE, never on the jack. While the jack is placed by hand it is still
			// live wherever the illegal throw left it, so following it dragged the eye off the pitch
			// and left the legal window behind the camera.
			const jackPhase = m.phase === 'throw-jack' || m.phase === 'place-jack';
			const far = jackPhase ? MAX_JACK : Math.max(MIN_JACK, dist2(m.circle, headFocus()));
			const fr = laneFrame(m.circle, m.dir, far);
			topCamera(g.camera, fr.focus, m.dir, fr.along, PITCH_W + 1, ground);
		} else if (view === 'tete') {
			// Its own yaw and pitch: inspecting the boules must never move the throw.
			const hf = headFocus();
			headCamera(g.camera, hf, headYawRef.current, headPitchRef.current, headDistRef.current,
				heightAt(s.t, hf.x, hf.y), headPanRef.current);
		} else {
			const rolling = statusRef.current === 'rolling';
			const wantPitch = rolling ? Math.max(camPitchRef.current, ROLL_PITCH) : camPitchRef.current;
			viewPitchRef.current += (wantPitch - viewPitchRef.current) * (1 - Math.exp(-dt / PITCH_TAU));
			/* The feet walk towards the HEAD, not along the camera heading: a yaw at its limit is 24
			   degrees off, which is 3.3 m of lateral miss at 8 m, and the end of travel would not be
			   ZOOM_DIST any more — the whole readability number rests on that distance being exact. */
			const hf = headFocus();
			const reach = dist2(m.circle, hf);
			const walkM = Math.min(WALK_MAX, zoomWalk(reach, z));
			const axis = reach > 1e-3
				? { x: (hf.x - m.circle.x) / reach, y: (hf.y - m.circle.y) / reach }
				: undefined;
			aimCamera(g.camera, m.circle, m.dir, viewPitchRef.current, camYawRef.current, CAM_DIST, ground,
				walkM, true, axis, EYE_H + (ZOOM_EYE - EYE_H) * z, shoulderRef.current);
			const h = camHeading();
			const live = rolling ? s.bs.find((b) => b.live && Math.sqrt(b.vx * b.vx + b.vy * b.vy) > 0.05) : undefined;
			const focus = live ?? (statusRef.current === 'placing' ? placeRef.current : null);
			const want = wantLook.current;
			if (focus) {
				want.set(wx(focus.x), ground + 0.1, wz(focus.y));
			} else if (z > 0.02) {
				// Zoomed in, the head IS the subject: look straight at it, or a yawed eye would frame
				// the ground beside it.
				want.set(wx(hf.x), heightAt(s.t, hf.x, hf.y) + 0.1, wz(hf.y));
			} else {
				/* Look at the HEAD, not at the ground in front of the circle. Staring 2.2 m out put the
				   boules — 6 to 10 m away — as a few pixels at the top of the frame, which is what made
				   the situation unreadable. Never behind the eye: always at least LOOK_MIN past it.
				   The pitch is folded in as a HEIGHT on that target, not as a shorter distance: solving
				   the distance from the pitch drags the target back to 2.6 m at mid-tilt and brings the
				   bug straight back. A grazing eye looks up — which is the lob. */
				const j = jackRef.current;
				const far = Math.max(walkM + LOOK_MIN, j && j.live ? dist2(m.circle, j) : LOOK_FAR);
				const rise = far * Math.tan(LOOK_TILT_K * (PITCH_NEUTRAL - viewPitchRef.current));
				want.set(wx(m.circle.x) + h.x * far, ground + 0.15 + rise, wz(m.circle.y) + h.y * far);
			}
			if (lookRef.current.lengthSq() === 0) lookRef.current.copy(want);
			lookRef.current.lerp(want, 1 - Math.exp(-dt / LOOK_TAU));
			g.camera.lookAt(lookRef.current);

			/* What the zoom is worth, for the slider label. A ratio of two apparent sizes, so it is
			   the number the player actually sees change. Pushed to state only when the tenth moves:
			   a setState every frame restarts the rAF loop and freezes the physics. */
			const ex = g.camera.position.x - wx(hf.x);
			const ey = g.camera.position.y - (ground + BOULE_R);
			const ez = g.camera.position.z - wz(hf.y);
			const eye = Math.sqrt(ex * ex + ey * ey + ez * ez);
			const base = Math.sqrt(reach * reach + (EYE_H - BOULE_R) ** 2);
			magRef.current = (base / Math.max(0.3, eye))
				* (Math.tan((baseFov * Math.PI) / 360) / Math.tan((fovRef.current * Math.PI) / 360));
			if (Math.abs(magRef.current - magShownRef.current) >= 0.1) {
				magShownRef.current = magRef.current;
				setMag(magRef.current);
			}
		}
	}, [aiAct, camHeading, headFocus, layGround, maybeIntro, nextEnd, onImpact, onSettled, rebuildArc, yawToHead]);

	const tickRef = useRef(tick);
	tickRef.current = tick;

	useEffect(() => {
		let raf = 0;
		let last = 0;
		/* The "a drink?" label follows the bar on screen. Written straight to the element, like the
		   foe's hand: going through state would re-render the whole island every frame. */
		const barTop = new THREE.Vector3(), barCounter = new THREE.Vector3();
		const placeBarLabel = (cam: THREE.PerspectiveCamera): void => {
			const el = barLabelRef.current, cv = canvasRef.current;
			if (!el || !cv) return;
			// Shown while the counter is on screen; the label rides over the awning, and when the eye
			// is close enough that the awning leaves the top of the frame, it stays pinned to that edge.
			barTop.set(BAR_AT.x, BAR_LABEL_Y, BAR_AT.z).project(cam);
			barCounter.set(BAR_AT.x, 1.1, BAR_AT.z).project(cam);
			const on = barCounter.z < 1 && Math.abs(barCounter.x) < 0.95 && barCounter.y > -0.9 && barCounter.y < 1;
			el.style.visibility = on ? 'visible' : 'hidden';
			if (!on) return;
			const x = cv.offsetLeft + ((barCounter.x + 1) / 2) * cv.clientWidth;
			const top = barTop.z < 1 ? ((1 - barTop.y) / 2) * cv.clientHeight : 0;
			const y = cv.offsetTop + Math.max(top, el.offsetHeight + 10);
			el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
		};
		const frame = (now: number): void => {
			raf = requestAnimationFrame(frame);
			const g = g3Ref.current;
			if (!g) return;
			const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
			last = now;
			if (previewRef.current) {
				// The loading preview: no match yet, just the place, a slow turn round it.
				const a = now / 1000 * PREVIEW_TURN;
				g.camera.position.set(Math.sin(a) * PREVIEW_R, PREVIEW_Y, Math.cos(a) * PREVIEW_R);
				g.camera.lookAt(0, 0.4, 0);
				if (g.camera.fov !== PREVIEW_FOV) { g.camera.fov = PREVIEW_FOV; g.camera.updateProjectionMatrix(); }
			} else {
				tickRef.current(now, dt);
			}
			g.renderer.render(g.scene, g.camera);
			placeBarLabel(g.camera);
		};
		raf = requestAnimationFrame(frame);
		return () => cancelAnimationFrame(raf);
	}, []);

	/* Landing. Wait for the ladder BEFORE laying anything: a free pitch laid first showed a gravel
	   ground and "13 points" for ~2 s, then swapped to the level the player is really on. Until the
	   progression answers, a plain loading card stands in. No level to resume (all cleared, or the
	   progression unreachable) falls back to a free game. A ?defi deep link is ModeToggle's job. */
	useEffect(() => {
		const params = new URLSearchParams(location.search);
		if (!event && (params.has('defi') || params.get('mode') === 'defi' || params.get('mode') === 'daily')) return;
		layPreview(); // the place, alive, while the ladder answers (see PREVIEW_SEED)
		const saved = loadResume(resumeKey);
		if (saved && !VISEE) { void resumeOnline(saved); return; }
		// An event page has no ladder: straight into a free game.
		if (event) { newGame('moyen'); return; }
		void lv.resume().then((next) => { if (next != null) startLevel(next); else newGame('moyen'); });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	/* The daily chrono is the leaderboard tiebreak, so it must not bill time spent away. */
	const ticking = daily && !dailyDone && !dailyLoading && status !== 'end'; // the grade card is paused on its own
	usePlayClock(startRef, ticking, daily ? gameId : null);
	useEffect(() => {
		if (!ticking) return;
		const id = setInterval(() => {
			if (cardPauseRef.current == null) setElapsed(Math.round((Date.now() - startRef.current) / 10));
		}, 200);
		return () => clearInterval(id);
	}, [ticking]);

	useEffect(() => () => {
		const g = g3Ref.current;
		if (!g) return;
		g.fx.dispose();
		g.lights.dispose();
		g.pitch?.dispose();
		g.renderer.dispose();
		g3Ref.current = null;
	}, []);

	/** Where each live body lands on the canvas, and how big it is there, in CSS pixels. */
	const screenSizes = useCallback(() => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s) return [];
		const el = g.renderer.domElement;
		const w = el.clientWidth, h = el.clientHeight;
		const perM = (far: number): number => h / (2 * far * Math.tan((g.camera.fov * Math.PI) / 360));
		const p = new THREE.Vector3();
		return s.bs.map((b, i) => {
			const mesh = g.meshes[i];
			if (!b.live || !mesh) return null;
			const far = (g.halos[i] ?? mesh).position.distanceTo(g.camera.position);
			const k = perM(far);
			p.copy(mesh.position).project(g.camera);
			return {
				side: b.side,
				m: Math.round(far * 10) / 10,
				body: Math.round(b.r * 2 * k),
				halo: Math.round(haloRadius(far, g.camera.fov, HALO_PER_M, haloFloorFor(HALO_MIN_R, g.camera.fov)) * 2 * k),
				px: Math.round(((p.x + 1) / 2) * w),
				py: Math.round(((1 - p.y) / 2) * h),
			};
		}).filter(Boolean);
	}, []);

	/**
	 * The previewed arc in CSS pixels, minus its first metre and a half. Those points sit inside the
	 * player's own hand: at a grazing camera they fall thirty degrees below the axis, off the frame,
	 * and they swamped both numbers below — one read 5947 px of bow. The flight is the question.
	 */
	const arcScreen = useCallback((): { x: number; y: number; on: boolean; behind: boolean }[] => {
		const g = g3Ref.current;
		if (!g) return [];
		const el = g.renderer.domElement, w = el.clientWidth, h = el.clientHeight;
		const v = new THREE.Vector3();
		const out: { x: number; y: number; on: boolean; behind: boolean }[] = [];
		for (const p of arcPtsRef.current) {
			if (p.distanceTo(g.camera.position) < ARC_NEAR) continue;
			v.copy(p).project(g.camera);
			// Past the far plane or behind the eye, x and y are mirrored garbage. Kept apart, or the
			// edge tally blames a side the arc never crossed.
			const behind = v.z > 1;
			out.push({
				x: ((v.x + 1) / 2) * w,
				y: ((1 - v.y) / 2) * h,
				on: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && !behind,
				behind,
			});
		}
		return out;
	}, []);

	/**
	 * How far the aim arc bows off a straight line on screen, in CSS pixels. The camera used to sit
	 * exactly on the throw line, which puts the whole parabola in a plane through the eye — so it
	 * projected to a dead straight segment and the loft, the mechanic the game is built on, was
	 * invisible. This is the number that guards it.
	 */
	const arcBow = useCallback((): number => {
		const flat = arcScreen();
		if (flat.length < 3) return 0;
		const a = flat[0], b = flat[flat.length - 1];
		const dx = b.x - a.x, dy = b.y - a.y;
		const len = Math.sqrt(dx * dx + dy * dy);
		if (len < 1) return 0;
		let max = 0;
		for (const p of flat) max = Math.max(max, Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len);
		return Math.round(max);
	}, [arcScreen]);

	/** Share of the previewed arc that actually projects inside the frame. A tighter field can crop
	 *  the apex of a lob, and `bow` alone would not see it. */
	const arcOnScreen = useCallback((): number => {
		const flat = arcScreen();
		if (!flat.length) return 1;
		return Math.round((flat.filter((p) => p.on).length / flat.length) * 100) / 100;
	}, [arcScreen]);

	/** Bug 7 as a number: with the top view up, is the whole legal jack window on screen? */
	const topFrames = useCallback((): { circle: boolean; near: boolean; far: boolean } | null => {
		const g = g3Ref.current;
		if (!g || viewRef.current !== 'dessus') return null;
		const c = matchRef.current.circle, dir = matchRef.current.dir;
		const v = new THREE.Vector3();
		const on = (x: number, y: number): boolean => {
			v.set(wx(x), 0, wz(y)).project(g.camera);
			return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z <= 1;
		};
		return {
			circle: on(c.x, c.y),
			near: on(c.x, c.y + dir * MIN_JACK),
			far: on(c.x, c.y + dir * MAX_JACK),
		};
	}, []);

	/* The sun is a function of the deal's seed, and the deal with fixed bodies (Défi, station 1) is
	   the only one whose pixels repeat run to run — so an A/B across sun angles has no seed to turn.
	   This is the knob the probe turns instead: degrees in, same code path out, and it re-lays the
	   pitch so the painted decor shadows move with it. Measurement only; the game never sets it. */
	useEffect(() => {
		const w = window as unknown as { __petanqueSun?: (el: number, az: number, seed?: number, expo?: number) => void };
		w.__petanqueSun = (el, az, seed, expo) => {
			sunForceRef.current = { el: (el * Math.PI) / 180, az: (az * Math.PI) / 180, seed };
			const g = g3Ref.current, s = simRef.current;
			if (!g || !s) return;
			if (expo !== undefined) g.lights.setSkyExposure(expo);
			g.scene.remove(g.pitch.group);
			g.pitch.dispose();
			g.pitch = pitchFor(g, s.t);
			g.scene.add(g.pitch.group);
			bakeBouleEnv(g.renderer, g.scene);
		};
		return () => { delete (window as unknown as { __petanqueSun?: unknown }).__petanqueSun; };
	}, [pitchFor]);

	/** Re-dress the pitch in `decorRef`'s decor. The terrain and the bodies stay; only what stands
	 *  round them is rebuilt, so a decor can change in the middle of an end. */
	const redress = useCallback(() => {
		const g = g3Ref.current, s = simRef.current;
		if (!g || !s || !g.pitch) return;
		g.scene.remove(g.pitch.group);
		g.pitch.dispose();
		g.pitch = pitchFor(g, s.t);
		g.scene.add(g.pitch.group);
		bakeBouleEnv(g.renderer, g.scene);
	}, [pitchFor]);

	/* Any decor, owned or not: the decor guard and the shop's preview pictures. */
	useEffect(() => {
		const w = window as unknown as { __petanqueDecor?: (id: DecorId) => void };
		w.__petanqueDecor = (id) => { decorRef.current = id; redress(); };
		return () => { delete (window as unknown as { __petanqueDecor?: unknown }).__petanqueDecor; };
	}, [redress]);

	/** Something was bought or chosen in the shop. The jack and the decor change at once; a boule's
	 *  make is read when the next match is laid. */
	const onEquip = useCallback((next: Equipped, it: ShopItem) => {
		equippedRef.current = next;
		setEquipped(next);
		const g = g3Ref.current, s = simRef.current;
		if (it.kind === 'jack' && g && s) {
			const i = s.bs.findIndex((b) => b.side === -1);
			const m = i >= 0 ? g.meshes[i] : null;
			if (m) (m.material as THREE.MeshStandardMaterial).color.setHex(jackColorOf(next));
		}
		if (it.kind === 'decor') {
			const d = decorOf(next);
			decorRef.current = d;
			// Textures first, so the square never shows a frame in bare grey.
			if (d === 'jardin') redress();
			else void preloadTown(d).finally(() => { if (decorRef.current === d) redress(); });
		}
	}, [redress]);

	/* Jump to the end of the match. Measurement only: the end panel is the one piece of chrome that
	 * lives 13 points away, so a guard that has to play its way there never audits it — which is how
	 * it shipped as a modal sitting on the pitch. Sets exactly what the real finish sets. */
	useEffect(() => {
		const w = window as unknown as { __petanqueOver?: () => void };
		w.__petanqueOver = () => {
			const m = matchRef.current, me = mySideRef.current;
			const scores: [number, number] = [0, 0];
			scores[me] = m.target;
			scores[other(me)] = Math.max(0, m.target - 2);
			const done: Match13 = { ...m, scores, phase: 'match-done', winner: me, lastEvent: null };
			matchRef.current = done;
			setMatch(done);
			const s = simRef.current, j = jackRef.current;
			setCard({ text: tRef.current.finish, mine: true, rows: s && j ? bouleTable(s.bs, j) : [] });
			statusRef.current = 'over';
			setStatus('over');
			setOver(true);
		};
		return () => { delete (window as unknown as { __petanqueOver?: unknown }).__petanqueOver; };
	}, []);

	/* Set the score. Measurement only: count-now is offered only on the end that wins the match, so its
	 * guard (check-petanque-count) starts that end at 12-12 instead of playing its way there. */
	useEffect(() => {
		const w = window as unknown as { __petanqueScores?: (mine: number, foe: number) => void };
		w.__petanqueScores = (mine, foe) => {
			const scores: [number, number] = [0, 0];
			scores[mySideRef.current] = mine;
			scores[other(mySideRef.current)] = foe;
			matchRef.current = { ...matchRef.current, scores };
			setMatch(matchRef.current);
		};
		return () => { delete (window as unknown as { __petanqueScores?: unknown }).__petanqueScores; };
	}, []);

	// Read-only snapshot for the smoke check.
	useEffect(() => {
		const w = window as unknown as { __petanque?: () => unknown };
		w.__petanque = () => ({
			status: statusRef.current,
			match: matchRef.current,
			bodies: simRef.current?.bs.length ?? 0,
			sway: swayRef.current ? { ...swayNow(), amp: swayRef.current.amp } : null,
			// Were the circle and the jack window laid on the terrain now on screen? See layGround.
			ringsOnTerrain: g3Ref.current?.laidAt?.t === simRef.current?.t,
			// What the GROUND holds, which is not the same question as the rules' `left`. The bug that
			// let the AI throw a fourth boule billed it to the other side, so `left` stayed plausible
			// while the ground did not. Also what the multiplayer guard compares between two peers.
			bs: (simRef.current?.bs ?? []).map((b) => ({ x: b.x, y: b.y, z: b.z, side: b.side, live: b.live, r: b.r })),
			// What the shop dressed this match in: the makes the sim plays (null = both standard), the
			// decor round the pitch, how uneven the pitch is, and the craters on the ground.
			shop: {
				equipped: { ...equippedRef.current },
				decor: poolRef.current ? 'jardin' : decorRef.current,
				kits: simRef.current?.kits ?? null,
				rough: simRef.current?.t.rough ?? null,
				marks: g3Ref.current?.marks.count() ?? 0,
			},
			jack: jackRef.current ? { x: jackRef.current.x, y: jackRef.current.y, live: jackRef.current.live } : null,
			power: powerRef.current,
			loft: aimLoftRef.current,
			/* Which sun this deal drew, and where it lands on screen. A shadow measurement that does not
			   name the sun is not repeatable — and `ndc` answers the question a flare depends on:
			   is the sun ever actually in frame, or does the azimuth rule keep it off every view? */
			sun: ((): { el: number; az: number; ndc: [number, number] | null } | null => {
				const g = g3Ref.current;
				const s = g?.lights.current();
				if (!g || !s) return null;
				const v = s.dir.clone().multiplyScalar(500).add(g.camera.position).project(g.camera);
				const front = s.dir.clone().applyQuaternion(g.camera.quaternion.clone().invert()).z < 0;
				return {
					el: Math.round((s.el * 180) / Math.PI),
					az: Math.round((s.az * 180) / Math.PI),
					ndc: front ? [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100] : null,
				};
			})(),
			/* The camera and the aim side by side — the only way to ask "is the aim sampled?"
			   instead of judging it by eye. `frozen` is the board being held. */
			aim: {
				yaw: aimYawRef.current,
				loft: aimLoftRef.current,
				board: boardForElevation(aimLoftRef.current),
				frozen: dragRef.current?.mode === 'arm',
			},
			/* `eye` is in PITCH metres, not world units, so a guard can ask which side of the head the
			   camera stands on without redoing the wx/wz offset. A yaw alone cannot answer that: flip
			   it by pi and the boules are still all in frame, perfectly framed from the wrong end. */
			cam: (() => {
				const p = g3Ref.current?.camera.position;
				return {
					yaw: camYawRef.current, pitch: camPitchRef.current,
					eye: p ? { x: p.x + PITCH_W / 2, y: p.z + PITCH_L / 2, h: p.y } : null,
				};
			})(),
			// The head view orbits on its own angles, so the game view's pitch says nothing about it.
			head: { yaw: headYawRef.current, pitch: headPitchRef.current, dist: headDistRef.current },
			// The jack target, so "the tap moved it and it stayed legal" is a number, not a screenshot.
			jackAim: jackAimRef.current ? { ...jackAimRef.current } : null,
			view: viewRef.current,
			zoom: Math.round(zoomRef.current * 1000) / 1000,
			zoomView: Math.round(zoomViewRef.current * 1000) / 1000,
			mag: Math.round(magRef.current * 100) / 100,
			fov: Math.round((g3Ref.current?.camera.fov ?? 0) * 10) / 10,
			// The launch pad's real box in canvas-relative px, plus its centre, and what the drag is
			// doing. The centre is reported rather than left to be derived: guards used to read
			// `(top + height) / 2`, where `height` was the CANVAS height — right only while the pad
			// ran to the bottom edge across the full width, which it no longer does.
			// `pad` is the dead margin at each end, so a guard can aim a press at a known loft.
			arm: (() => {
				const cv = canvasRef.current, el = armElRef.current;
				if (!cv || !el) return null;
				const r = cv.getBoundingClientRect(), b = el.getBoundingClientRect();
				return {
					left: Math.round(b.left - r.left), top: Math.round(b.top - r.top),
					width: Math.round(b.width), height: Math.round(b.height),
					cx: Math.round(b.left - r.left + b.width / 2), cy: Math.round(b.top - r.top + b.height / 2),
					pad: BOARD_PAD_PX, mode: dragRef.current?.mode ?? null,
					x: padXRef.current[padOrient()], range: { ...padRangeRef.current }, shoulder: shoulderRef.current,
				};
			})(),
			intro: introRef.current ? introRef.current.stage : null,
			// The distance rings, from the SCENE and not from the toggle: "the button is on" and
			// "there are six rings on the ground" are two different claims.
			dists: {
				on: distsRef.current,
				visible: g3Ref.current?.dists.visible ?? false,
				rings: g3Ref.current?.dists.children.length ?? 0,
			},
			fx: g3Ref.current?.fx.stats() ?? null,
			// Sound is driven by the same impacts as the FX, so `played` rising is the only proof it
			// fired; a muted run must leave it flat. The smoke test reads exactly this.
			sound: sfx.stats(),
			// Everything the daily needs is derived from dailyRef, never from state: this effect
			// runs once, so any state it closed over would be the mount value forever.
			daily: dailyRef.current ? {
				surface: dailyRef.current.course.surface,
				station: Math.min(dailyRef.current.grades.length, dailyRef.current.course.stations.length - 1),
				points: sumGrades(dailyRef.current.grades),
				grades: [...dailyRef.current.grades],
				done: dailyRef.current.grades.length >= dailyRef.current.course.stations.length,
				event: dailyRef.current.event,
			} : null,
			// Screen size of each body and of its halo — a boule 10 m out is a couple of pixels,
			// so this is the only honest way to ask whether the board is readable.
			seen: screenSizes(),
			bow: arcBow(),
			arcOnScreen: arcOnScreen(),
			/* The arc and its ground track (the lane it flies over, at landing height) in canvas px, so a
			   guard can ask what the pulling hand covers. */
			...((): { arcPx: number[][]; lanePx: number[][] } => {
				const g = g3Ref.current, pts = arcPtsRef.current;
				if (!g || !pts.length) return { arcPx: [], lanePx: [] };
				const el = g.renderer.domElement, w = el.clientWidth, h = el.clientHeight;
				const floor = pts[pts.length - 1].y, v = new THREE.Vector3();
				const px = (p: THREE.Vector3, y: number): number[] | null => {
					v.set(p.x, y, p.z).project(g.camera);
					const x = (v.x + 1) * 0.5 * w, sy = (1 - v.y) * 0.5 * h;
					return v.z < 1 && x >= 0 && x <= w && sy >= 0 && sy <= h ? [Math.round(x), Math.round(sy)] : null;
				};
				return {
					arcPx: pts.map((p) => px(p, p.y)).filter((p): p is number[] => !!p),
					lanePx: pts.map((p) => px(p, floor)).filter((p): p is number[] => !!p),
				};
			})(),
			// How many points the two numbers above were judged on, and which edge loses the rest:
			// "the arc is cropped" is five different bugs and they have five different fixes.
			arc: (() => {
				const cv = canvasRef.current, pts = arcScreen();
				const w = cv?.clientWidth ?? 0;
				const off = { left: 0, right: 0, up: 0, down: 0, behind: 0 };
				const at = [];
				for (let i = 0; i < pts.length; i++) {
					const p = pts[i];
					if (p.on) continue;
					if (p.behind) off.behind++;
					else if (p.x < 0) off.left++; else if (p.x > w) off.right++;
					else if (p.y < 0) off.up++; else off.down++;
					at.push(Math.round((i / (pts.length - 1)) * 100)); // where along the flight, in %
				}
				return { n: pts.length, ...off, at };
			})(),
			topFrames: topFrames(),
			online: onlineRef.current ? { side: mySideRef.current, host: hostRef.current, moves: movesRef.current, inbox: [...inboxRef.current.keys()], sync: pendingSyncRef.current?.n ?? null } : null,
			// The opponent drawing back, and whether their ray is actually on screen. Two questions:
			// the message can land and the ray still not be built.
			oppAim: remoteAimRef.current ? { power: remoteAimRef.current.power, live: remoteAimRef.current.live } : null,
			rayVisible: g3Ref.current?.ray.visible ?? false,
			// Online, two peers agreeing on the rules means nothing if they stand on different ground.
			// The checksum walks the real heightfield rather than trusting that the same seed rebuilds it.
			terrain: terrainStamp(simRef.current?.t ?? null),
		});
		return () => { delete (window as unknown as { __petanque?: unknown }).__petanque; };
	}, [arcBow, arcOnScreen, arcScreen, screenSizes, swayNow, topFrames]);


	/* ---------- HUD ---------- */

	// Online the guest sits in seat 1, so the HUD reads every score and every boule count through
	// `mySide`. Offline it is always HUMAN, which makes this the same code in both modes.
	const foeSide = other(mySide);
	const online = mpPhase === 'playing';
	const myTurn = match.turn === mySide;
	// The board only throws in the game view, and never during the jack phase — the jack has its
	// own ring-and-button path. Anywhere else it is a drawing with a tap-to-return on it.
	const jackPhase = match.phase === 'throw-jack';
	// `over` too: the pad cannot throw once the match is done, and it was still drawing itself live
	// under the end panel — the audit only ever missed it because the view happened to be `tete`.
	const armLive = view === 'jeu' && !jackPhase && !over;
	// Throwing or placing the jack: the pad has no part in it, so it is not drawn, and aimStart treats
	// its area as ground.
	const jackTime = jackPhase || match.phase === 'place-jack' || status === 'placing';
	const padStyle = padPos ? { left: `${padPos.left}px`, transform: 'none' } : undefined;
	// Which graduation lights up: the one nearest where the finger would have to land.
	const boardT = boardForElevation(loft);
	const boardBand = myTurn ? bandOf(boardT) : foeBand;
	const holder = !daily && jackRef.current && status !== 'placing' ? pointHolder(simRef.current?.bs ?? [], jackRef.current) : null;
	const course = dailyRef.current?.course ?? null;
	const st = course?.stations[station] ?? null;
	const fmtPacked = (v: number): string => formatScore(DAILY_LB.petanque.fmt, v);
	const eventMax = event ? courseMax(makeEventCourse(seedFromRoom(event.id))) : 0;
	// The board stores (max - points): the event's max is not the daily's 60.
	const fmtEvent = (v: number): string =>
		formatScore({ kind: 'packed', radix: 10_000_000, fields: [{ as: 'int', unit: 'pts', base: eventMax }, { as: 'time', div: 100 }] }, v);
	// Stable across renders: the board reloads whenever these change, and the chrono re-renders
	// the game five times a second.
	const eventLbId = event ? `petanque-${event.id}-t` : '';
	const eventSource = useCallback(() => getEventLeaderboard(eventLbId), [eventLbId]);

	/** The level grid closes onto what it was opened over: the level still in play or its result,
	    free play (still on the pitch underneath), or the day's course (it resumes from storage). An
	    online match cannot be rejoined, so that one lands on free play. */
	const closeLevels = useCallback(() => {
		if (lv.close()) return;
		if (levelsFromRef.current === 'daily') void startDaily();
		else if (levelsFromRef.current === 'online') newGame(diff);
	}, [lv, startDaily, newGame, diff]);
	const eventBoard = useMemo(() => ({ title: t.eventBoard, empty: t.eventEmpty }), [t]);
	const nStations = course?.stations.length ?? STATIONS;
	const maxPoints = course ? courseMax(course) : MAX_DAILY_SCORE;

	const hint = daily
		? (dailyDone ? t.dailyDone(points, maxPoints)
			: status === 'rolling' ? t.rolling
			: st ? t.station(t.kind[st.kind], st.dist)
			: t.preparing)
		: status === 'placing'
		? (myTurn ? t.placeMine : t.placeFoe)
		: status === 'rolling' ? t.rolling
		: !myTurn ? (foeBand ? t.foeThrowing : online ? t.foePlaying : t.foeThinking)
		: match.phase === 'throw-jack' ? t.aimJack
		: t.pressBoard;

	/* The one line above the board — the board itself now carries no text at all, because its centre
	   is where the thumb lands. A finger down gets the gesture, everything else gets the state. The
	   old "tu as le point" branches went with it: the scoreboard already prints 🎯 next to the
	   holder, and a second copy eight words away was the whole bottom-of-screen pile-up. */
	const armMsg = jackTime ? hint
		: view !== 'jeu' ? t.backToGame
		: armed ? (power > 0 ? t.orient : t.releaseNothing)
		: hint;

	return (
		<div className={`pe-root${lv.booting && !daily ? ' booting' : ''}`}>
			<style>{CSS}</style>

			<div className="pe-topbar">
				<div className="pe-hud-top">
					<div className="pe-modetoggle">
						<ModeToggle
							daily={daily}
							onFree={() => {
								// Already in free play: just the setup card, the game underneath stays.
								if (!daily && !lv.active && mpPhase === 'off') { setGroundOpen(true); return; }
								if (lv.active) lv.exit();
								resetOnline();
								newGame(diff);
								setGroundOpen(true);
							}}
							onDaily={() => { lv.exit(); resetOnline(); if (event) startEventChallenge(); else void startDaily(); }}
							showLevels={!event}
							showDaily
							dailyLabel={event ? t.eventTab : undefined}
							levelsActive={lv.active}
							onLevels={() => {
								if (lv.menu) return;
								levelsFromRef.current = daily ? 'daily' : mpPhase !== 'off' ? 'online' : 'free';
								setDaily(false); dailyRef.current = null; resetOnline(); lv.enter();
							}}
							showOnline={multiplayerAvailable() && !VISEE}
							onlineActive={mpPhase !== 'off'}
							onOnline={enterOnline}
							lang={lang}
						/>
					</div>
					<div className="pe-stats">
						{daily ? (
							<>
								<span className="pe-stat">🎯 {t.stationNo} {Math.min(station + 1, nStations)}/{nStations}</span>
								<span className="pe-stat">🏆 {points} / {maxPoints}</span>
								<span className="pe-stat">⏱ <span className="chrono">{fmtCentis(elapsed)}</span></span>
							</>
						) : (
							lv.active && !lv.menu && <span className="pe-stat">🎯 {t.level} {lv.level}</span>
						)}
						{VISEE && <span className="pe-stat pe-teststat" role="status">Test : visée au cercle · rien n’est enregistré</span>}
					</div>
					<div className="pe-hud-actions">
						{/* Only what a match in progress needs: opponent and ground live on the card that
						    "Mode libre" opens. `pe-act`, not `pe-view`: the camera guards count the view
						    segments and assert there are exactly three of them. */}
						{!daily && (
							<button className={`pe-act ${dists ? 'on' : ''}`} aria-pressed={dists}
								onClick={() => { distsRef.current = !dists; setDists(!dists); }}
								aria-label={t.distsBtn} title={t.distsBtn}>◎</button>
						)}
						{mpPhase !== 'off' ? (
							<button className="pe-act" onClick={leaveOnline} aria-label={t.leaveOnline} title={t.leaveOnline}>🚪</button>
						) : lv.active && (
							<button className="pe-act" onClick={() => startLevel(lv.level)} aria-label={t.restart} title={t.restart}>↻</button>
						)}
						{/* Simple or expert: in expert mode the press point across the board gives effet. */}
						<button className={`pe-act ${effet ? 'on' : ''}`} aria-pressed={effet}
							onClick={() => { const on = !effet; try { localStorage.setItem(EFFET_KEY, on ? '1' : '0'); } catch { /* private mode */ } setEffet(on); }}
							aria-label={effet ? t.effetOff : t.effetOn} title={effet ? t.effetOff : t.effetOn}>{effet ? '↻' : '⟂'}</button>
						{/* Not on a partner's event page: its pitch keeps the garden its boards stand in. */}
						{!event && (
							<button className="pe-act pe-shop" onClick={() => setShopOpen(true)}
								aria-label={t.shop.btn} title={t.shop.btn}>🛍️</button>
						)}
						<button className={`pe-act ${sound ? 'on' : ''}`} aria-pressed={sound}
							onClick={() => { const on = !sound; sfx.setEnabled(on); setSound(on); }}
							aria-label={sound ? t.soundOff : t.soundOn} title={sound ? t.soundOff : t.soundOn}>{sound ? '🔊' : '🔇'}</button>
						{/* One tap cycles FR → EN → ES; the page chrome follows through LANG_EVENT. */}
						<button className="pe-act pe-lang" onClick={() => { const n = nextGameLang(lang); saveGameLang(langKey, n); setLang(n); }}
							aria-label={`${t.langName} — ${t.langTitle}`} title={t.langTitle}>{lang.toUpperCase()}</button>
					</div>
				</div>
				{daily ? (
					<div className="pe-tag">
						{dailyLoading ? t.preparing
							: dailyRef.current?.event ? t.eventTag(nStations)
							: t.dailyTag(t.weekday[challengeWeekday()], course ? t.surface[course.surface] : '')}
					</div>
				) : (
					/* The TV board: who plays, how many boules each side has left, and the score.
					   Boules are coloured by SIDE, never a hardcoded green and red — online the guest
					   sits in seat 1, so its own rings are the red ones. */
					<div className="pe-board">
						<div className={`pe-side ${myTurn && status !== 'rolling' ? 'on' : ''}`}>
							<span className="pe-side-name">😎 {t.you}</span>
							<span className="pe-dots" style={{ color: hex(HALO[0]) }}>
								{'●'.repeat(match.left[mySide])}{'○'.repeat(BOULES_PER_SIDE - match.left[mySide])}
							</span>
							<span className="pe-pt">{holder === mySide ? '🎯' : ''}</span>
						</div>
						<div className="pe-board-mid">
							<span className="pe-board-score">{match.scores[mySide]} — {match.scores[foeSide]}</span>
							<span className="pe-board-end">{t.endOf(match.endNo, match.target)}</span>
						</div>
						<div className={`pe-side foe ${!myTurn && status !== 'rolling' ? 'on' : ''}`}>
							<span className="pe-pt">{holder === foeSide ? '🎯' : ''}</span>
							<span className="pe-dots" style={{ color: hex(HALO[1]) }}>
								{'●'.repeat(match.left[foeSide])}{'○'.repeat(BOULES_PER_SIDE - match.left[foeSide])}
							</span>
							<span className="pe-side-name">
								{online ? `🧑 ${mpOpp ?? t.opponent}` : `🤖 ${lv.active ? `${t.ai} ${Math.round(levelSkillRef.current * 100)}%` : t.diff[diff]}`}
							</span>
						</div>
					</div>
				)}
				{/* Its own row, never inside pe-hud-actions: that one goes fixed bottom-right in
				    fullscreen, where it would sit on the throwing strip and on the Quitter button. */}
				<div className="pe-views" role="tablist" aria-label={t.viewsAria}>
					{VIEW_ORDER.map((k) => (
						<button key={k} role="tab" aria-selected={view === k} className={`pe-view ${view === k ? 'on' : ''}`}
							onClick={() => setViewKey(k)} title={`${t.view[k]} (V)`}>
							{VIEW_ICON[k]} <span className="pe-view-txt">{t.view[k]}</span>
						</button>
					))}
				</div>
				{!daily && match.lastEvent && status !== 'end' && <div className="pe-tag">{t.event(match.lastEvent, mySide)}</div>}
			</div>

			<div className="pe-playwrap" ref={wrapRef}>
				{announce && !daily && !card && !over && (
					// Keys are prefixed: the goal banner and the veil are siblings with counters of their own,
					// and a shared "1" made React mix the three up and pile stale banners in the DOM.
					<div key={`say-${announce.key}`} className={`pe-say ${announce.tone}`} role="status" onAnimationEnd={() => setAnnounce(null)}>
						{announce.lines.map((l, i) => <span key={i} className={i === announce.lines.length - 1 ? 'turn' : ''}>{l}</span>)}
					</div>
				)}

				{goal && !daily && (
					<div key={`goal-${goal.key}`} className={`pe-goal${event ? ' event' : ''}`} onAnimationEnd={() => setGoal(null)}>
						{event && <img className="pe-event-logo" src={event.logo} alt="" />}
						<span className="pe-event-text">
							{event && <span className="pe-event-title">{event.title}</span>}
							<span>{t.goal(goal.target)}</span>
							{!event && goal.pitch !== null && <span className="pe-goal-pitch">{t.pitchLine(t.surface[goal.surface], goal.pitch)}</span>}
						</span>
					</div>
				)}

				{/* Niveaux has its own outcome beat (LevelOutcome), so the confetti must not double up. */}
				{celebrating && !lv.active && <Celebration />}
				<canvas ref={canvasRef} className="pe-canvas" onPointerDown={onPointerDown} onContextMenu={(e) => e.preventDefault()} />

				{lv.booting && !daily && !webglError && (
					<div className="pe-booting" role="status">
						<span>{t.loading}</span>
						<span className="pe-booting-bar" aria-hidden="true"><span /></span>
					</div>
				)}
				<canvas ref={snapRef} className="pe-snap" aria-hidden="true" />

				{webglError && (
					<div className="pe-overlay"><div className="pe-card">{t.noWebgl}</div></div>
				)}

				{/* The loft gauge — a readout of the board, which is where the angle is actually set.
				    The launch-board mechanic is invented here, so nothing on screen may leave it
				    implicit; this gauge and the graduations below are the tutorial. */}
				{view === 'jeu' && (
					<div className={`pe-loft${armed ? ' frozen' : ''}`}>
						<span className="pe-loft-label">{t.loft[LOFT_BAND(loft)]}</span>
						<div className="pe-loft-bar"><div className="pe-loft-fill" style={{ height: `${Math.round(boardForElevation(loft) * 100)}%` }} /></div>
						<span className="pe-loft-hint">{armed ? t.loftLocked : t.loftHint}</span>
					</div>
				)}

				{/* Zoom in on the head. Loft lives on the left, the zoom on the right, so the two are
				    never confused — zooming must not read as a throw change. The label is the
				    magnification, because that is the thing the player is actually after. */}
				{view === 'jeu' && (
					<div className="pe-zoom">
						<button className="pe-zoom-btn" onClick={() => zoomBy(ZOOM_STEP)} disabled={zoom >= 1} aria-label={t.zoomIn} title={t.zoomInTitle}>＋</button>
						<div
							ref={zoomTrackRef}
							className="pe-zoom-bar"
							role="slider"
							tabIndex={0}
							aria-label={t.zoomAria}
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={Math.round(zoom * 100)}
							aria-valuetext={t.zoomValue(mag.toFixed(1))}
							onPointerDown={onZoomDown}
							onKeyDown={onZoomKey}
						>
							<div className="pe-zoom-fill" style={{ height: `${Math.round(zoom * 100)}%` }} />
							<div className="pe-zoom-thumb" style={{ bottom: `calc(${Math.round(zoom * 100)}% - 7px)` }} />
						</div>
						<button className="pe-zoom-btn" onClick={() => zoomBy(-ZOOM_STEP)} disabled={zoom <= 0} aria-label={t.zoomOut} title={t.zoomOutTitle}>－</button>
						<span className="pe-zoom-label">🔍 ×{mag.toFixed(1)}</span>
					</div>
				)}

				{/* The launch board. Purely a drawing: the hit test lives in aimStart, so there is
				    exactly one way into a throw and this cannot swallow a camera drag. It pulses until
				    the first contact of the session — the whole complaint was that nobody found it. */}
				<div ref={armElRef} className={`pe-arm ${armLive ? '' : 'off'}${jackTime || over ? ' gone' : ''}${armLive && status !== 'rolling' ? (myTurn ? ' mine' : ' foe') : ''}${armLive && callArm && myTurn && status === 'aim' && power === 0 ? ' call' : ''}${armed && power === 0 ? ' hold' : ''}`} style={padStyle} aria-hidden="true">
					<div className="pe-arm-fill" style={{ height: `${Math.round(power * 100)}%` }} />
					<div ref={foeFillRef} className="pe-arm-foefill" />
					{/* Whose turn it is, on the pad itself: the label above it is easy to miss. */}
					{armLive && status !== 'rolling' && !over && (
						<span className={`pe-arm-who${myTurn ? '' : ' foe'}`}>{myTurn ? t.yourTurn : (online && mpOpp ? mpOpp : t.opponent)}</span>
					)}
					{/* Expert mode: the side bands give effet, and the one under the finger says so. */}
					{effet && armLive && myTurn && !jackPhase && (
						<>
							<div className="pe-arm-effet l" />
							<div className="pe-arm-effet r" />
							{armed && spin !== 0 && <span className="pe-arm-spin">{spin < 0 ? '↺ ' : ''}{t.effet}{spin > 0 ? ' ↻' : ''}</span>}
						</>
					)}
					{/* The gesture, drawn: an arrow lying on the ground and running away up the lane —
					    press, then push forward. Gone once the pull has started; the fill says it then. */}
					{armLive && power === 0 && myTurn && (
						<svg className={`pe-arm-arrow${armed ? ' held' : ''}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
							<defs>
								<linearGradient id="pe-arrow-g" x1="0" y1="1" x2="0" y2="0">
									<stop offset="0" stopColor="#ffd166" stopOpacity="0.04" />
									<stop offset="1" stopColor="#ffd166" stopOpacity="0.55" />
								</linearGradient>
							</defs>
							<path d="M18 100 L82 100 L61 42 L73 42 L50 3 L27 42 L39 42 Z" fill="url(#pe-arrow-g)" stroke="#ffd166" strokeOpacity="0.35" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
						</svg>
					)}
					{/* The graduations. Where the finger lands decides the angle, and a board with no
					    marks on it would make that a secret. */}
					{armLive && view === 'jeu' && !jackPhase && (
						<div className="pe-board-marks">
							{BOARD_MARKS.map((mk) => (
								<span
									key={mk.id}
									className={`pe-board-mark${mk.id === boardBand ? ' on' : ''}`}
									style={{ top: `calc(${BOARD_PAD_PX}px + ${mk.t} * (100% - ${BOARD_PAD_PX * 2}px))` }}
								>
									{t.band[mk.id]}
								</span>
							))}
						</div>
					)}
				</div>

				{/* The opponent's finger. Its own layer, taller than the pad: the pull goes above the pad,
				    and the pad clips its content. */}
				<div className={`pe-foe${armLive && !jackTime && !myTurn ? '' : ' gone'}`} style={padStyle} aria-hidden="true">
					<div ref={foeTrailRef} className="pe-foe-trail" />
				<div ref={foeStartRef} className="pe-foe-start" />
				<div ref={foeHandRef} className="pe-foe-hand" />
				</div>

				{/* The power, where no path shows it: in the throwing view the path's length is the range (Pétanque Game). */}
				<div className={`pe-power${jackTime || over || view === 'jeu' ? ' gone' : ''}`} style={padStyle} aria-hidden="true">
					<div className="pe-power-fill" style={{ width: `${Math.round(power * 100)}%` }} />
				</div>

				<span
					className={`pe-arm-label${over ? ' gone' : ''}${armed && power === 0 ? ' warn' : ''}${armLive && status !== 'rolling' && !myTurn ? ' foe' : ''}`}
					style={padPos ? { left: `calc(${PAD_EDGE}px + (100% - ${PAD_EDGE * 2}px) * ${padPos.label})`, transform: `translateX(${-padPos.label * 100}%)` } : undefined}
				>{armMsg}</span>

				{/* First throw ever: a ghost finger does the gesture on the pad — press, then slide up past
				    the top. People did not work out the pad on their own. Gone after the first boule. */}
				{!tutoDone && padPos && armLive && myTurn && status === 'aim' && !armed && power === 0 && !card && !daily && (
					<div className="pe-tuto" style={{ left: `${padPos.mid}px` }} aria-hidden="true">
						<span className="pe-tuto-trail" />
						<span className="pe-tuto-finger" />
					</div>
				)}

				{/* Slides the pad along the bottom edge. Beside it, on the side facing the pitch, and gone
				    while the pad is held or a verdict owns the band. */}
				{padPos && armLive && !armed && !card && (
					<div
						className={`pe-arm-grip${padGrip === 'call' ? ' call' : ''}${padGrip === 'held' ? ' held' : ''}`}
						style={{ left: `${padPos.grip}px` }}
						onPointerDown={onGripDown}
						onKeyDown={onGripKey}
						tabIndex={0}
						role="slider"
						aria-label={t.gripAria}
						aria-valuemin={0}
						aria-valuemax={100}
						aria-valuenow={Math.round(padX[padOrient()] * 100)}
						title={t.gripTitle}
					>⋮⋮</div>
				)}

				{/* Our app ad, in the free side of the band: Pétanque Game where its store is out, the
				    real-world companion app elsewhere. Fullscreen only (CSS): the windowed page already says
				    both under the game. A new tab keeps the match. */}
				{padPos?.promo && armLive && !card && !promoShut && (
					<div
						className={`pe-promo${gameBand ? ' game' : ''}${padPos.promo.width < PROMO_NARROW ? ' narrow'
							: gameBand && !promoLineFits(padPos.promo.width, padPos.promo.height) ? ' mid' : ''}`}
						style={{ left: `${padPos.promo.left}px`, width: `${padPos.promo.width}px` }}
					>
						{gameBand ? (
							<a
								href={gameBand.href}
								target="_blank"
								rel="noopener"
								onClick={() => trackEvent('promo_click', { from: gameId, to: 'petanque-game', where: 'band' })}
							>
								<img className="pe-promo-icon" src={gameBand.icon} alt="" width={60} height={60} />
								<span className="pe-promo-txt">
									<strong>Pétanque Game</strong>
									<span>{t.gameLine}</span>
									<em>{storeCall(t, gameBand.store)}</em>
								</span>
							</a>
						) : (
							<a
								href={t.scannerHref}
								target="_blank"
								rel="noopener"
								onClick={() => trackEvent('promo_click', { from: gameId, to: 'petanque-scanner' })}
							>
								<span className="pe-promo-pic" aria-hidden="true" style={{ backgroundImage: `url(/assets/petanque-ar/screen-01-${lang}.webp)` }} />
								<span className="pe-promo-txt">
									<strong>Pétanque Scan</strong>
									<span>{t.promoLine}</span>
									<em>{t.promoFree}</em>
								</span>
							</a>
						)}
						<button
							className="pe-promo-x"
							aria-label={gameBand ? t.gameClose : t.promoClose}
							onClick={() => {
								setPromoShut(true);
								try { sessionStorage.setItem(PROMO_KEY, '1'); } catch { /* private mode */ }
							}}
						>×</button>
					</div>
				)}

				{/* The bar: a label that rides on the stand in the scene, and the card it opens. */}
				{!barOpen && !card && !over && !groundOpen && !webglError && !lv.booting && !(lv.active && lv.menu) && mpPhase !== 'menu' && (
					<button ref={barLabelRef} className="pe-bar-label" style={{ visibility: 'hidden' }}
						onClick={() => { setBarOpen(true); trackEvent('bar_open', { from: gameId }); }}>{t.barLabel}</button>
				)}
				{barOpen && (
					<div className="pe-overlay" onClick={() => setBarOpen(false)}>
						<div className="pe-card pe-bar-card" onClick={(e) => e.stopPropagation()}>
							<button className="pe-bar-x" onClick={() => setBarOpen(false)} aria-label={t.close}>×</button>
							<div className="pe-mp-title">{t.barTitle}</div>
							<TipCard t={t} gameId={gameId} from="bar" app={false} />
						</div>
					</div>
				)}

				{status === 'placing' && myTurn && placeOk && (
					<button className="pe-placeok" onClick={confirmPlace}>{t.placeHere}</button>
				)}

				{status === 'aim' && myTurn && match.phase === 'play' && countOffer !== null && (
					<button className="pe-placeok" onClick={countNowClick}>{t.countNow(countOffer)}</button>
				)}

				{status === 'aim' && myTurn && match.phase === 'throw-jack' && jackAim && (
					<button className="pe-placeok" onClick={throwJackAt}>{t.throwJackHere}</button>
				)}

				{card && !over && (
					<div className="pe-overlay pe-aside pe-aside-review">
						<div className={`pe-card pe-endcard ${card.mine ? 'mine' : ''}`} onClick={nextEnd}>
							<span>{card.text}</span>
							{card.rows.length > 0 && <BouleTable rows={card.rows} mySide={mySide} t={t} />}
							{/* The card always advanced on a tap, but nothing said so: players sat out the timer.
							    The bar drains over the time left before it moves on by itself. */}
							<button className="pe-continue" onClick={(e) => { e.stopPropagation(); nextEnd(); }}>
								{t.continue}
								<span className="pe-continue-bar" aria-hidden="true" style={{ animationDuration: `${daily ? STATION_CARD_MS : card.rows.length ? END_TABLE_MS : END_CARD_MS}ms` }} />
							</button>
						</div>
					</div>
				)}

				{over && daily && (
					<div className="pe-overlay pe-over">
						<div className="pe-card pe-endpanel">
							{event && <img className="pe-event-logo" src={event.logo} alt={event.title} />}
							{t.courseDone}
							<strong>{points} / {maxPoints} · {fmtCentis(elapsed)}</strong>
							<span className="pe-grades">{dailyRef.current?.grades.map((g, i) => (
								<span key={i} className={`pe-grade g${g}`}>{g}</span>
							))}</span>
							{/* The event's board opens under this card: the bar already offers the drinks. */}
							{dailyRef.current?.event
								? <button className="pe-replay" onClick={startEventChallenge}>{t.retry}</button>
								: <TipCard t={t} gameId={gameId} game={gameEnd} />}
						</div>
					</div>
				)}

				{over && !daily && !lv.active && (
					<div className="pe-overlay pe-over">
						<div className="pe-card pe-endpanel">
							{event && <img className="pe-event-logo" src={event.logo} alt={event.title} />}
							{match.winner === mySide ? t.youWin : t.foeWins}
							<strong>{match.scores[mySide]} — {match.scores[foeSide]}</strong>
							{card?.note && <span className="pe-endnote">{card.note}</span>}
							{/* The last end's table: the boule that ended the match is the one people argue about. */}
							{card && card.rows.length > 0 && <BouleTable rows={card.rows} mySide={mySide} t={t} />}
							{online
								? <button className="pe-replay" onClick={leaveOnline}>{t.quit}</button>
								: <button className="pe-replay" onClick={() => newGame(diff)}>{t.newGame}</button>}
							<TipCard t={t} gameId={gameId} game={gameEnd} />
						</div>
					</div>
				)}

				{/* The link, while a match is on: without it a lost connection just looks like a frozen game. */}
				{mpPhase === 'playing' && (linkDown || oppAway) && (
					<div className="pe-link" role="status">{linkDown ? t.reconnecting : t.oppAway}</div>
				)}

				{/* Lobby. Shown over a playable Libre pitch, so backing out leaves a real game. */}
				{(mpPhase === 'menu' || mpPhase === 'connecting' || mpPhase === 'waiting') && (
					<div className="pe-overlay">
						<div className="pe-card pe-mp">
							{mpPhase === 'menu' ? (
								<>
									<div className="pe-mp-title">{t.mpTitle}</div>
									<LobbyLine counts={lobbyCounts} t={t} />
									<button className="pe-replay" onClick={mpQuickMatch}>
										{lobbyCounts && lobbyCounts.wait > 0 ? t.quickWaiting(lobbyCounts.wait) : t.quick}
									</button>
									<button className="pe-replay" onClick={mpCreateCode}>{t.createCode}</button>
									<div className="pe-mp-join">
										<input value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase().slice(0, 4))} maxLength={4} placeholder="CODE" aria-label={t.codeAria} />
										<button className="pe-replay" onClick={mpJoinCode}>{t.join}</button>
									</div>
									{mpMsg && <span className="pe-mp-msg">{mpMsg}</span>}
									<button className="pe-act" onClick={leaveOnline}>{t.back}</button>
								</>
							) : (
								<>
									<div className="pe-mp-title">{mpPhase === 'connecting' ? t.connecting : t.waiting}</div>
									{mpCode && <div className="pe-mp-code">{t.codeIs} <strong>{mpCode}</strong></div>}
									{!mpCode && mpPhase === 'waiting' && <LobbyLine counts={lobbyCounts} waiting t={t} />}
									{mpMsg && <span className="pe-mp-msg">{mpMsg}</span>}
									<button className="pe-act" onClick={leaveOnline}>{t.cancel}</button>
								</>
							)}
						</div>
					</div>
				)}

				{/* Free play setup, opened by "Mode libre". Picking changes nothing yet: "Jouer" deals
				    with it, and × goes back to the game underneath as it was. */}
				{groundOpen && (
					<div className="pe-overlay pe-page-modal" onClick={() => setGroundOpen(false)}>
						<div className="pe-card pe-ground" onClick={(e) => e.stopPropagation()}>
							<button className="pe-bar-x" onClick={() => setGroundOpen(false)} aria-label={t.close}>×</button>
							<div className="pe-mp-title">{t.groundTitle}</div>
							<div className="pe-ground-row">
								<span className="pe-ground-lab">{t.diffLab}</span>
								<div className="pe-ground-opts">
									{withExpert(DIFF_ORDER, gameId).map((k) => (
										<button key={k} className={`pe-pill ${diff === k ? 'active' : ''}`}
											onClick={() => { diffRef.current = k as DiffKey; setDiff(k as DiffKey); }}>{t.diff[k as DiffKey]}</button>
									))}
								</div>
							</div>
							<div className="pe-ground-row">
								<span className="pe-ground-lab">{t.surfaceLab}</span>
								<div className="pe-ground-opts">
									<button className={`pe-pill ${ground.surface === 'auto' ? 'active' : ''}`} onClick={() => chooseGround({ surface: 'auto' })}>{t.random}</button>
									{SURFACE_IDS.map((s) => (
										<button key={s} className={`pe-pill ${ground.surface === s ? 'active' : ''}`}
											title={t.surfaceHint[s]} onClick={() => chooseGround({ surface: s })}>{t.surface[s]}</button>
									))}
								</div>
							</div>
							<div className="pe-ground-row">
								<span className="pe-ground-lab">{t.pitchLab}</span>
								<div className="pe-ground-opts">
									<button className={`pe-pill ${ground.pitch === 'auto' ? 'active' : ''}`} onClick={() => chooseGround({ pitch: 'auto' })}>
										{t.pitchAutoPill(DIFFS[diff].pitch)}
									</button>
									{PITCHES.map((p) => (
										<button key={p} className={`pe-pill ${ground.pitch === p ? 'active' : ''}`}
											title={t.pitchHint(p)} onClick={() => chooseGround({ pitch: p })}>{p}</button>
									))}
								</div>
							</div>
							<span className="pe-ground-hint">
								{ground.surface === 'auto' ? t.surfaceAuto : t.surfaceHint[ground.surface]}
								{' · '}
								{t.pitchHint(ground.pitch === 'auto' ? DIFFS[diff].pitch : ground.pitch)}
							</span>
							<button className="pe-replay" onClick={() => { setGroundOpen(false); newGame(diffRef.current); }}>{t.play}</button>
						</div>
					</div>
				)}

				{lv.active && lv.menu && (
					<LevelSelect progress={lv.progress} onPick={startLevel} lang={lang} onClose={closeLevels} />
				)}

				{shopOpen && (
					<ShopPanel t={t} equipped={equipped} onEquip={onEquip} onClose={() => setShopOpen(false)} daily={daily} />
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={petanqueLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={lv.won ? t.levelWon(match.scores[HUMAN], match.scores[AI]) : t.levelLost(match.scores[HUMAN], match.scores[AI])}
						lang={lang}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}
			</div>

			{/* A trophy in the corner, like the event's, in every mode: the day's board stays one press
			    away from a free match too. Laid inline, it took a band of the screen under the pitch. */}
			{!event && (
				<LeaderboardCorner game={LB_ID(gameId)} metric="time" format={fmtPacked} side="right" lang={lang} actions
					submitValue={daily && dailyDone && dailyScore != null && !VISEE ? dailyScore : undefined} />
			)}

			{event && (
				<LeaderboardCorner game={eventLbId} metric="time" format={fmtEvent} side="right" lang={lang}
					source={eventSource}
					event={eventBoard}
					submitValue={daily && dailyDone && dailyScore != null && !VISEE ? dailyScore : undefined} />
			)}

			<p className="pe-help">{t.help(daily, STATIONS, match.target)}</p>
		</div>
	);
}

/** Identity of the ground, for the multiplayer guard. Strided so it costs nothing per snapshot. */
function terrainStamp(t: Terrain | null): { seed: number; surface: SurfaceId; amp: number; pebbles: number; sum: number } | null {
	if (!t) return null;
	let sum = 0;
	for (let i = 0; i < t.hs.length; i += 97) sum += t.hs[i];
	return { seed: t.seed, surface: t.surface.id, amp: t.amp, pebbles: t.pebbles.length, sum: Math.round(sum * 1e6) / 1e6 };
}

const SPIN = new THREE.Vector3();

const CSS = `
.pe-root {
  --pe-accent: var(--accent-regular);
  width: 100%; max-width: 620px; margin-inline: auto; color: var(--gray-0);
  font-family: var(--font-body); display: flex; flex-direction: column; align-items: center;
  position: relative;
}

/* The launch pad's box, named once. Everything that must sit CLEAR of the pad keys off these, because
   anything keyed off the viewport bottom instead walks into the graduations as soon as a safe-area
   inset appears — a percentage in a bottom offset resolves against this same box, so the two uses
   give the same pixels.
   The height is a FIXED 150 px, not a share of the canvas: a thumb needs a band it can find, and at
   90 px a press landed 25 px off and crossed two graduations.
   The clamp is a floor, not a preference. On the WINDOWED page the canvas is 16/10 of the column —
   390x213 on a phone — where 45 % is 96 px, under that measured floor. So the floor wins and the pad
   takes 29 % of that canvas: a canvas that short has no room to be both readable and small, and the
   old full-width band took 52 % of it. Fullscreen, which is where the game is played, gets the 150.
   Centred here only until layoutPad measures it: the player slides it along the edge with its grip.
   No backticks anywhere in this block: it is a template literal, and one closes the string. */
.pe-playwrap { --pe-arm-h: clamp(110px, 45%, 150px); --pe-arm-w: min(220px, calc(100% - 24px)); --pe-arm-b: 16px; width: 100%; aspect-ratio: 16 / 10; position: relative; overflow: hidden; border-radius: 14px; box-shadow: var(--shadow-lg); }
.pe-canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: crosshair; background: #7fb4dd; }

/* Fullscreen means the PITCH is fullscreen: the HUD floats over it and costs no pixel of ground. */
.pe-teststat { max-width: 150px; font-size: 12px; line-height: 1.25; border-radius: 10px; }
.game-page.gf-full:has(.pe-root) { padding: 0; }
.game-page.gf-full .pe-root { max-width: none; width: 100%; height: 100%; }
.game-page.gf-full .pe-help { display: none; }
/* The daily board stacks under the pitch here; the pitch never gives it more than 40 % of the screen,
   or a long board crushed the pitch, and the end panel on it, to nothing. The rest scrolls. */
.game-page.gf-full .pe-playwrap { flex: 1 1 0; min-height: 60%; aspect-ratio: auto; border-radius: 0; box-shadow: none; }
.game-page.gf-full .pe-topbar {
  position: absolute; inset: 0 0 auto 0; margin: 0; z-index: 3; gap: 6px; pointer-events: none;
  padding: max(6px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) 0 max(8px, env(safe-area-inset-left));
}
.game-page.gf-full .pe-topbar > * { pointer-events: none; }
.game-page.gf-full .pe-hud-top > * { pointer-events: auto; }
/* Billard hides the mode tabs in fullscreen, but billard is not opened in fullscreen: here the page
   starts there, so hiding them would make Niveaux, Défi and En ligne unreachable without quitting
   first — and nothing on screen would say so. Kept, but out of the middle.

   The mode tabs and the camera views used to stack UNDER the scoreboard, three bands of chrome down
   the centre of the pitch — which is where the boules go. They are two edge columns instead: left is
   what you play, right is what you look at, and the centre keeps the score alone. Both hang off the
   Quitter button, whose height the fullscreen shell measures because the label is translated. */
.game-page.gf-full .pe-hud-top,
.game-page.gf-full .pe-views {
  position: absolute; z-index: 4;
  top: calc(max(12px, env(safe-area-inset-top)) + var(--gf-exit-h, 36px) + 8px);
}
.game-page.gf-full .pe-hud-top {
  left: max(8px, env(safe-area-inset-left));
  width: 124px; flex-direction: column; align-items: stretch; gap: 6px;
}
.game-page.gf-full .pe-views { right: max(8px, env(safe-area-inset-right)); flex-direction: column; border-radius: 16px; }
.game-page.gf-full .pe-view { text-align: left; }
.game-page.gf-full .pe-modetoggle { width: 100%; }
.game-page.gf-full .pe-modetoggle .dt-toggle { margin: 0; flex-direction: column; flex-wrap: nowrap; border-radius: 16px; padding: 3px; gap: 3px; }
.game-page.gf-full .pe-modetoggle .dt-seg { flex: none; font-size: 12px; padding: 7px 9px; text-align: left; }
/* Below ~560px the two side gauges sit close enough to the top that a full-height column walks into
   them — loft on the left, zoom on the right, both centred on a screen that is barely taller than
   they are. Short screens keep the wide blocks, still parked in their corner: centre clear either way. */
@media (max-height: 560px) {
  .game-page.gf-full .pe-hud-top { width: auto; max-width: 46vw; flex-direction: row; align-items: flex-start; }
  .game-page.gf-full .pe-modetoggle { width: 188px; }
  .game-page.gf-full .pe-modetoggle .dt-toggle { flex-direction: row; flex-wrap: wrap; }
  .game-page.gf-full .pe-modetoggle .dt-seg { flex: 1 1 calc(50% - 3px); padding: 6px 4px; text-align: center; }
  .game-page.gf-full .pe-views { flex-direction: row; border-radius: 999px; }
}
/* Here the tabs sit on the sky, not on the page background, so they wear the HUD's own skin — the
   same dark glass as .pe-stat — instead of a white slab that reads as a hole cut in the scene. */
.game-page.gf-full .pe-modetoggle .dt-toggle { background: rgba(28,20,12,0.62); border-color: rgba(255,255,255,0.16); box-shadow: none; backdrop-filter: blur(4px); }
.game-page.gf-full .pe-modetoggle .dt-seg:not(.active) { color: #e6dbcd; }
.game-page.gf-full .pe-board { order: -1; margin-top: 0; }
/* The Quitter button is fixed to the top-right corner at the top of the z stack, so anything under
   it is unreadable AND untappable. Past 680px — the 460px board plus a button's width each side —
   the centred board never reaches it; below that it spans the screen, so it yields the corner.
   The width is measured by GameFullscreen; 0 if we are not the ones in fullscreen. */
@media (max-width: 680px) {
  .game-page.gf-full .pe-board {
    max-width: calc(100% - var(--gf-exit-w, 0px) - 8px);
    margin-right: calc(var(--gf-exit-w, 0px) + 8px);
  }
}
/* Only pe-hud-top children get their pointer events back above, so the views row needs its own
   rule — without it the segments are dead in fullscreen, on the platform that needs them most. */
.game-page.gf-full .pe-views { pointer-events: auto; }
/* Clears the launch pad instead of sitting in the bottom corner. The pad is 220 px wide and centred,
   so the corner is pitch again — but the button would still stand over it, and the pad is the only
   way to throw. In fullscreen the stage is the viewport, so this repeats the pad's own box in vh;
   the two copies are kept honest by the actions-over-board check in scripts/snap-petanque-phone.mjs.
   The 40px is the seam stack — power bar then state line — that lives just above the pad. */
.game-page.gf-full .pe-hud-actions {
  position: fixed; z-index: 4; max-width: 45vw;
  right: max(8px, env(safe-area-inset-right));
  bottom: calc(max(10px, env(safe-area-inset-bottom)) + clamp(110px, 45vh, 150px) + 16px + 40px);
}
.game-page.gf-full .pe-stat { font-size: 12px; padding: 4px 10px; }
.game-page.gf-full .pe-act, .game-page.gf-full .pe-pill { font-size: 12px; padding: 4px 10px; }

.pe-topbar { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px; margin-bottom: 10px; }
.pe-hud-top { width: 100%; display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: wrap; pointer-events: none; }
.pe-hud-top > * { pointer-events: auto; }
.pe-hud-actions { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.pe-modetoggle { display: block; }
.pe-grades { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; margin-top: 4px; }
.pe-grade { width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; font-size: 12px; font-weight: 800; background: rgba(255,255,255,0.12); color: #f4ece2; }
.pe-grade.g5 { background: #30d158; color: #06240f; }
.pe-grade.g4 { background: #9be15d; color: #13300a; }
.pe-grade.g3 { background: #ffc107; color: #3a2a00; }
.pe-grade.g1 { background: #7a6a55; }
.pe-grade.g0 { background: rgba(255,95,86,0.35); }

.pe-stats { display: flex; gap: 6px; font-weight: 700; font-size: 13px; flex-wrap: wrap; }
.pe-stat { background: rgba(28,20,12,0.6); color: #f4ece2; border-radius: 999px; padding: 5px 11px; backdrop-filter: blur(4px); box-shadow: 0 1px 3px rgba(0,0,0,0.35); font-variant-numeric: tabular-nums; }
.pe-boules { display: flex; gap: 8px; letter-spacing: 1px; }
.pe-dots.me { color: #dfe6f0; }
.pe-dots.foe { color: #d0916a; }

.pe-pill { border: 1.5px solid rgba(255,255,255,0.28); background: rgba(28,20,12,0.55); color: #f0e6da; font: inherit; font-weight: 600; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer; backdrop-filter: blur(4px); }
.pe-pill.active { background: var(--pe-accent); color: var(--accent-text-over); border-color: var(--pe-accent); }
.pe-act { border: 1.5px solid rgba(255,255,255,0.28); background: rgba(28,20,12,0.55); color: #f0e6da; font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 6px 12px; min-width: 36px; cursor: pointer; backdrop-filter: blur(4px); }
.pe-act:hover { border-color: var(--pe-accent); color: #fff; }
.pe-act.on { border-color: var(--pe-accent); background: rgba(231,150,60,0.34); color: #fff; }

/* The TV board. The active side is marked three times — ring, pulsing dot, and the hint at the
   bottom — because on a phone any one of them alone is missable. */
.pe-board { width: 100%; max-width: 460px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 6px; background: rgba(28,20,12,0.62); border: 1.5px solid rgba(255,255,255,0.14); border-radius: 14px; padding: 5px 9px; backdrop-filter: blur(4px); pointer-events: none; }
.pe-side { display: flex; align-items: center; gap: 6px; min-width: 0; border: 1.5px solid transparent; border-radius: 999px; padding: 2px 7px; }
.pe-side.foe { justify-content: flex-end; }
.pe-side.on { border-color: var(--pe-accent); background: color-mix(in srgb, var(--pe-accent) 22%, transparent); }
.pe-side.on .pe-side-name::after { content: '●'; margin-left: 5px; font-size: 9px; color: var(--pe-accent); animation: pe-beat 1.1s ease-in-out infinite; }
@keyframes pe-beat { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
.pe-side-name { color: #f0e6da; font-weight: 700; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pe-dots { letter-spacing: 1px; font-size: 13px; line-height: 1; text-shadow: 0 1px 2px rgba(0,0,0,0.6); }
.pe-pt { font-size: 11px; width: 13px; text-align: center; }
.pe-board-mid { display: flex; flex-direction: column; align-items: center; line-height: 1.1; }
.pe-board-score { color: #fff; font-weight: 800; font-size: 17px; font-variant-numeric: tabular-nums; }
.pe-board-end { color: #d8cbb8; font-size: 10px; font-weight: 700; opacity: 0.85; }

.pe-views { display: flex; gap: 2px; background: rgba(28,20,12,0.6); border: 1.5px solid rgba(255,255,255,0.22); border-radius: 999px; padding: 2px; backdrop-filter: blur(4px); }
.pe-view { border: none; background: transparent; color: #e8ddcf; font: inherit; font-weight: 700; font-size: 12px; border-radius: 999px; padding: 4px 11px; cursor: pointer; white-space: nowrap; }
.pe-view.on { background: var(--pe-accent); color: var(--accent-text-over); }
@media (max-width: 420px) { .pe-view-txt { display: none; } }
.pe-goal.event { top: 34%; display: flex; align-items: center; gap: 10px; border-radius: 18px; padding: 8px 16px 8px 8px; white-space: normal; text-align: left; font-size: 15px; max-width: min(92%, 420px); }
.pe-goal.event .pe-event-logo { width: 46px; flex: none; }
.pe-goal.event .pe-event-title { display: block; }
.pe-goal.event .pe-event-text { display: flex; flex-direction: column; gap: 2px; }
.pe-event-logo { width: 72px; height: auto; border-radius: 12px; }
.pe-endpanel .pe-event-logo { width: 56px; align-self: center; }
.pe-event-title { font-size: 14px; color: #ffd166; letter-spacing: 0.02em; }
.pe-goal { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); z-index: 5; pointer-events: none; white-space: nowrap; background: rgba(28,20,12,0.72); color: #f4ece2; font-weight: 700; font-size: 17px; padding: 9px 20px; border-radius: 999px; border: 1.5px solid rgba(255,209,102,0.6); backdrop-filter: blur(4px); animation: pe-goal 3.4s ease-in-out forwards; }
.pe-goal strong { color: #ffd166; font-size: 21px; }
.pe-goal-pitch { display: block; margin-top: 2px; font-size: 13px; font-weight: 600; color: #e8dccb; text-align: center; }
/* After each boule: the point, then whose turn — big, dead centre, and brief: it pops in, holds for
   about half a second, and pops out, so it never sits on the boules the player wants to look at.
   Green when the point is yours, red when it is theirs. */
.pe-say { position: absolute; left: 50%; top: 45%; z-index: 5; pointer-events: none; display: flex; flex-direction: column; align-items: center; gap: 4px; white-space: nowrap; color: #fff; font-weight: 900; font-size: clamp(22px, 6vw, 34px); line-height: 1.1; text-shadow: 0 2px 0 rgba(0,0,0,0.45), 0 0 18px rgba(0,0,0,0.55); animation: pe-say-pop 0.85s ease-out forwards; }
.pe-say.me span:first-child { color: #8ce99a; }
.pe-say.foe span:first-child { color: #ff8a80; }
.pe-say .turn { font-size: clamp(15px, 3.6vw, 20px); font-weight: 800; color: #fff; }
.pe-say span:only-child { font-size: clamp(22px, 6vw, 34px); font-weight: 900; }
@keyframes pe-say-pop {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.6); }
  16% { opacity: 1; transform: translate(-50%, -50%) scale(1.06); }
  24% { transform: translate(-50%, -50%) scale(1); }
  82% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.25); }
}
@media (prefers-reduced-motion: reduce) { .pe-say { animation: pe-goal-still 0.85s forwards; transform: translate(-50%, -50%); } }
@keyframes pe-goal { 0% { opacity: 0; } 10%, 80% { opacity: 1; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .pe-goal { animation-name: pe-goal-still; } @keyframes pe-goal-still { 0%, 99% { opacity: 1; } 100% { opacity: 0; } } }
.pe-tag { background: rgba(28,20,12,0.6); color: #f0e6da; font-size: 12.5px; font-weight: 500; padding: 5px 14px; border-radius: 999px; backdrop-filter: blur(4px); pointer-events: none; text-align: center; max-width: 96%; }

/* Vertical gauge on the left edge: the angle the board is currently offering, named. */
.pe-loft { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); z-index: 3; display: flex; flex-direction: column; align-items: center; gap: 5px; pointer-events: none; }
.pe-loft-label { background: rgba(28,20,12,0.62); color: #ffe8b0; font-weight: 800; font-size: 11.5px; padding: 3px 9px; border-radius: 999px; backdrop-filter: blur(4px); white-space: nowrap; }
/* Fills DOWNWARD: it is a readout of the pad, and on the pad a plomb is the bottom. A gauge that
   filled up for a lob would teach the opposite of the gesture. */
.pe-loft-bar { width: 9px; height: 96px; border-radius: 999px; background: rgba(28,20,12,0.5); border: 1.5px solid rgba(255,255,255,0.28); display: flex; flex-direction: column; justify-content: flex-start; overflow: hidden; }
.pe-loft-fill { width: 100%; background: linear-gradient(180deg, #ffd166, #f4801f); transition: height 0.08s linear; }
.pe-loft-hint { color: #f0e6da; font-size: 10px; opacity: 0.8; text-shadow: 0 1px 2px rgba(0,0,0,0.6); white-space: nowrap; }
/* Held board: the angle is committed. A solid ring says "this is the value that leaves". */
.pe-loft.frozen .pe-loft-bar { border-color: #ffd166; border-width: 2.5px; box-shadow: 0 0 10px rgba(255,209,102,0.55); }
.pe-loft.frozen .pe-loft-label { background: rgba(255,209,102,0.92); color: #2b1d0c; }
.pe-loft.frozen .pe-loft-hint { color: #ffd166; opacity: 1; }

/* Mirror of the loft gauge on the right edge — the eye, not the arm. */
.pe-zoom { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); z-index: 4; display: flex; flex-direction: column; align-items: center; gap: 5px; }
.pe-zoom-btn { border: 1.5px solid rgba(255,255,255,0.28); background: rgba(28,20,12,0.55); color: #f0e6da; font: inherit; font-weight: 700; font-size: 13px; line-height: 1; border-radius: 999px; width: 30px; height: 26px; cursor: pointer; backdrop-filter: blur(4px); }
.pe-zoom-btn:hover:not(:disabled) { border-color: var(--pe-accent); color: #fff; }
.pe-zoom-btn:disabled { opacity: 0.35; cursor: default; }
/* A thumb-sized target, not a hairline: touching anywhere on the track jumps straight to that
   value, so the width IS the affordance. The ＋－ stay as the accessible fallback. */
.pe-zoom-bar { position: relative; width: 28px; height: 120px; border-radius: 999px; background: rgba(28,20,12,0.5); border: 1.5px solid rgba(255,255,255,0.28); display: flex; flex-direction: column; justify-content: flex-end; cursor: ns-resize; touch-action: none; }
.pe-zoom-bar:focus-visible { outline: 2px solid var(--pe-accent); outline-offset: 2px; }
.pe-zoom-fill { width: 100%; border-radius: 999px; background: linear-gradient(180deg, #8ce99a, #30d158); transition: height 0.12s linear; }
.pe-zoom-thumb { position: absolute; left: 50%; width: 22px; height: 14px; margin-left: -11px; border-radius: 999px; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.5); transition: bottom 0.12s linear; pointer-events: none; }
.pe-zoom-label { color: #f0e6da; font-size: 11px; font-weight: 700; opacity: 0.9; text-shadow: 0 1px 2px rgba(0,0,0,0.6); white-space: nowrap; }

/* The launch pad. Drawing only — aimStart owns the hit test, so there is one path into a throw and
   this can never swallow a camera drag.
   It has to READ as a control. A 30 %-opacity dotted rule did not: players never found it. Solid
   accent edge all the way round, a dashed echo under the seam, and a darker floor.
   It used to be a full-width band eating 30 % of the canvas, almost all of it empty. Now it is a
   fixed pad on the bottom edge, centred: everything left and right of it went back to being pitch,
   and the drag there is the camera again. Centred and not in the dead middle of the screen, because
   the hand would then cover the very lane it is aiming down. */
.pe-arm { position: absolute; left: 50%; transform: translateX(-50%); bottom: var(--pe-arm-b); width: var(--pe-arm-w); height: var(--pe-arm-h); z-index: 2; pointer-events: none; border: 2px solid rgba(255,209,102,0.85); border-radius: 14px; overflow: hidden; background: linear-gradient(180deg, rgba(20,14,9,0.12) 0%, rgba(20,14,9,0.5) 100%); }
.pe-arm::before { content: ''; position: absolute; left: 0; right: 0; top: 4px; border-top: 1.5px dashed rgba(255,209,102,0.45); }
.pe-arm.off { border-color: rgba(255,255,255,0.3); background: linear-gradient(180deg, rgba(20,14,9,0.08) 0%, rgba(20,14,9,0.26) 100%); }
.pe-arm.off::before { border-top-color: rgba(255,255,255,0.16); }
.pe-arm.call { animation: pe-arm-call 2.2s ease-in-out infinite; }
@keyframes pe-arm-call { 0%, 100% { border-color: rgba(255,209,102,0.85); } 50% { border-color: rgba(255,209,102,0.25); } }
@media (prefers-reduced-motion: reduce) { .pe-arm.call { animation: none; } }
.pe-arm-fill { position: absolute; left: 0; right: 0; bottom: 0; background: linear-gradient(180deg, rgba(140,233,154,0.10), rgba(255,107,107,0.30)); }
/* The one line above the board. It sits OUTSIDE the board on purpose: the board is a surface the
   thumb lands on, and its middle is the part the thumb lands on most. This was two elements printed
   one above the other down there, which is how the bottom of the screen ended up with four rows of
   text in 80 px. Ellipsised rather than wrapped — a second line would push into the seam. */
.pe-arm-label { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--pe-arm-b) + var(--pe-arm-h) + 11px); z-index: 3; background: rgba(28,20,12,0.6); color: #f4ece2; font-weight: 600; font-size: 12.5px; padding: 4px 13px; border-radius: 999px; backdrop-filter: blur(4px); pointer-events: none; white-space: nowrap; max-width: 92%; overflow: hidden; text-overflow: ellipsis; }
/* Finger down, nothing pulled yet: letting go here throws nothing. Said in words AND in colour,
   because the board looks identical whether it is armed or merely touched. */
.pe-arm-label.warn { background: rgba(120,34,28,0.72); color: #ffd7d2; font-weight: 700; }
/* The app card: same band as the pad, laid out by layoutPad. Pétanque Scan's screenshot is cropped
   on the measured distances, which say what the app does faster than any sentence; Pétanque Game
   shows its icon, the one people then find in the store. */
.pe-promo { display: none; position: absolute; bottom: var(--pe-arm-b); height: var(--pe-arm-h); z-index: 3; }
.game-page.gf-full .pe-promo { display: block; }
.pe-promo a { display: flex; gap: 10px; height: 100%; box-sizing: border-box; padding: 8px; border-radius: 14px; border: 1.5px solid rgba(255,255,255,0.28); background: rgba(28,20,12,0.72); color: #f4ece2; text-decoration: none; backdrop-filter: blur(4px); overflow: hidden; }
.pe-promo a:hover { border-color: var(--pe-accent); }
/* A background, not an img: object-fit can only shrink the whole phone into the box, and the
   distances are what sells it, so they are zoomed in on. */
.pe-promo-pic { flex: 0 0 42%; min-width: 0; height: 100%; border-radius: 9px; background: #2b3a4a no-repeat; background-size: 330% auto; background-position: 44% 55%; }
.pe-promo-txt { display: flex; flex-direction: column; justify-content: center; gap: 4px; min-width: 0; padding-right: 14px; }
.pe-promo-txt strong { font-size: 14px; font-weight: 800; line-height: 1.15; color: #fff; }
.pe-promo-txt span { font-size: 11.5px; line-height: 1.3; opacity: 0.88; }
.pe-promo-txt em { font-style: normal; font-size: 12px; font-weight: 800; color: #ffd166; }
.pe-promo-icon { flex: 0 0 auto; align-self: center; width: 60px; height: 60px; border-radius: 14px; box-shadow: 0 2px 8px rgba(0,0,0,0.45); }
.pe-promo.mid .pe-promo-txt span { display: none; }
/* A phone column leaves ~120 px: picture on top, name and call below, the sentence dropped. */
.pe-promo.narrow a { flex-direction: column; gap: 5px; padding: 6px; }
.pe-promo.narrow .pe-promo-pic { flex: 1 1 auto; width: 100%; height: auto; min-height: 0; background-size: 260% auto; }
.pe-promo.narrow .pe-promo-txt { flex: 0 0 auto; padding-right: 0; gap: 1px; text-align: center; }
.pe-promo.narrow .pe-promo-txt strong { font-size: 12px; }
.pe-promo.narrow .pe-promo-txt span { display: none; }
.pe-promo.narrow .pe-promo-txt em { font-size: 11px; }
.pe-promo.game.narrow a { justify-content: center; }
.pe-promo.game.narrow .pe-promo-icon { width: 52px; height: 52px; }
.pe-promo-x { position: absolute; top: 3px; right: 3px; width: 24px; height: 24px; border-radius: 999px; border: none; background: rgba(0,0,0,0.55); color: #f4ece2; font: inherit; font-size: 15px; line-height: 1; cursor: pointer; display: grid; place-items: center; }
.pe-promo-x:hover { background: rgba(0,0,0,0.8); }
/* The first-throw tutorial. Anchored on the pad's centre, 35 % up it (a demi-portée press); the
   finger lands, presses, and travels up past the seam while a gold trail grows behind it. */
.pe-tuto { position: absolute; bottom: calc(var(--pe-arm-b) + var(--pe-arm-h) * 0.35); width: 0; height: 0; z-index: 4; pointer-events: none; --pe-tuto-rise: calc(var(--pe-arm-h) * 0.65 + 90px); }
.pe-tuto-finger { position: absolute; left: -21px; top: -21px; width: 42px; height: 42px; border-radius: 50%; background: rgba(255,255,255,0.88); box-shadow: 0 0 0 6px rgba(255,209,102,0.45), 0 4px 12px rgba(0,0,0,0.45); animation: pe-tuto-finger 2.4s ease-in-out infinite; }
.pe-tuto-trail { position: absolute; left: -4px; bottom: 0; width: 8px; height: var(--pe-tuto-rise); border-radius: 999px; background: linear-gradient(to top, rgba(255,209,102,0.05), rgba(255,209,102,0.8)); transform-origin: bottom; animation: pe-tuto-trail 2.4s ease-in-out infinite; }
@keyframes pe-tuto-finger {
  0% { opacity: 0; transform: translateY(0) scale(1.35); }
  12% { opacity: 1; transform: translateY(0) scale(1); }
  22% { transform: translateY(0) scale(0.82); }
  68% { opacity: 1; transform: translateY(calc(-1 * var(--pe-tuto-rise))) scale(0.82); }
  84%, 100% { opacity: 0; transform: translateY(calc(-1 * var(--pe-tuto-rise))) scale(0.82); }
}
@keyframes pe-tuto-trail {
  0%, 22% { opacity: 0; transform: scaleY(0); }
  30% { opacity: 1; }
  68% { opacity: 1; transform: scaleY(1); }
  84%, 100% { opacity: 0; transform: scaleY(1); }
}
@media (prefers-reduced-motion: reduce) {
  .pe-tuto-finger { animation: none; opacity: 1; }
  .pe-tuto-trail { animation: none; opacity: 0.8; }
}
/* The pad's handle, beside it on the pitch side. Pulses a few times the first time it shows. */
.pe-arm-grip { position: absolute; bottom: calc(var(--pe-arm-b) + var(--pe-arm-h) / 2 - 24px); width: 22px; height: 48px; z-index: 3; display: grid; place-items: center; border: 1.5px solid rgba(255,255,255,0.3); border-radius: 999px; background: rgba(28,20,12,0.55); color: #f0e6da; font-size: 12px; font-weight: 800; letter-spacing: -2px; cursor: ew-resize; touch-action: none; user-select: none; -webkit-user-select: none; backdrop-filter: blur(4px); }
.pe-arm-grip:focus-visible { outline: 2px solid var(--pe-accent); outline-offset: 2px; }
.pe-arm-grip.held { border-color: #ffd166; color: #ffd166; }
.pe-arm-grip.call { animation: pe-arm-call 1.4s ease-in-out 3; border-color: rgba(255,209,102,0.85); }
@media (prefers-reduced-motion: reduce) { .pe-arm-grip.call { animation: none; } }

/* The graduations live INSIDE the pad now — the pad is only 220 px wide, so there is no "beside it"
   left to hug. The word sits left, the tick reaches right: the tick is what points at the height,
   the word only names it. Placed from the top and not from the bottom, because the board is upside
   down on purpose — Plomb is the bottom row and Roulette the top one. */
.pe-board-marks { position: absolute; left: 10px; right: 10px; top: 0; bottom: 0; pointer-events: none; }
/* Between the names (left) and the ticks (right), so it covers neither. Wide at the thumb, narrow at
   the seam: perspective, the lane running away from the player. It drifts up while waiting. */
.pe-arm-arrow { position: absolute; left: calc(50% - 26px); width: 60px; top: 8px; bottom: 6px; height: calc(100% - 14px); pointer-events: none; animation: pe-arrow-go 1.8s ease-in-out infinite; }
.pe-arm-arrow.held { animation: none; opacity: 1; }
@keyframes pe-arrow-go { 0%, 100% { transform: translateY(3px); opacity: 0.7; } 50% { transform: translateY(-3px); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .pe-arm-arrow { animation: none; } }
.pe-board-mark { position: absolute; left: 0; right: 0; text-align: left; color: #f0e6da; font-size: 10px; font-weight: 700; letter-spacing: 0.02em; opacity: 0.62; text-shadow: 0 1px 3px rgba(0,0,0,0.85); transform: translateY(-50%); }
.pe-board-mark::after { content: ''; position: absolute; top: 50%; right: 0; width: 30px; border-top: 1.5px solid rgba(255,255,255,0.3); }
.pe-board-mark.on { color: #ffd166; opacity: 1; font-size: 11px; }
.pe-board-mark.on::after { border-top-color: rgba(255,209,102,0.85); }
/* Held with nothing pulled: the board is the cancel surface, so it says so with its own skin. */
/* Hidden but still laid out: guards and layoutPad read its box, and aimStart ignores it meanwhile. */
.pe-arm.gone, .pe-power.gone, .pe-arm-label.gone { visibility: hidden; }
.pe-arm.mine { box-shadow: 0 0 0 3px rgba(255,209,102,0.22), 0 0 18px rgba(255,209,102,0.25); }
.pe-arm.foe { border-color: rgba(255,95,86,0.9); background: linear-gradient(180deg, rgba(70,14,12,0.14) 0%, rgba(90,18,14,0.5) 100%); box-shadow: 0 0 0 3px rgba(255,95,86,0.2); }
.pe-arm.foe::before { border-top-color: rgba(255,95,86,0.5); }
.pe-arm.foe .pe-board-mark.on { color: #ff8a80; }
.pe-arm-foefill { position: absolute; left: 0; right: 0; bottom: 0; height: 0; background: linear-gradient(180deg, rgba(255,95,86,0.12), rgba(255,95,86,0.42)); }
.pe-arm-who { position: absolute; right: 8px; top: 8px; font-size: 11px; font-weight: 800; letter-spacing: 0.02em; color: #ffd166; text-transform: uppercase; max-width: 60%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pe-arm-who.foe { color: #ff8a80; }
.pe-arm-effet { position: absolute; top: 0; bottom: 0; width: 30%; pointer-events: none; background: linear-gradient(to right, rgba(255, 209, 102, 0.10), transparent); }
.pe-arm-effet.l { left: 0; }
.pe-arm-effet.r { right: 0; transform: scaleX(-1); }
.pe-arm-spin { position: absolute; left: 50%; bottom: 8px; transform: translateX(-50%); font-size: 12px; font-weight: 800; color: #ffd166; text-transform: uppercase; white-space: nowrap; }
.pe-arm-label.foe { background: rgba(90,18,14,0.72); color: #ffd9d4; }
.pe-foe { position: absolute; left: 50%; transform: translateX(-50%); bottom: var(--pe-arm-b); width: var(--pe-arm-w); height: 0; z-index: 4; pointer-events: none; }
.pe-foe.gone { visibility: hidden; }
.pe-foe-start { position: absolute; left: calc(50% - 9px); bottom: -9px; width: 18px; height: 18px; border-radius: 50%; opacity: 0; border: 3px solid rgba(255,138,128,0.95); background: rgba(90,18,14,0.45); box-sizing: border-box; transition: opacity 0.15s; }
.pe-foe-trail { position: absolute; left: 50%; bottom: -1.5px; height: 3px; width: 0; opacity: 0; transform-origin: 0 50%; background: linear-gradient(90deg, rgba(255,138,128,0.35), rgba(255,138,128,0.9)); border-radius: 2px; transition: opacity 0.15s; }
.pe-foe-hand { position: absolute; left: calc(50% - 20px); bottom: -20px; width: 40px; height: 40px; border-radius: 50%; opacity: 0; background: rgba(255,138,128,0.9); box-shadow: 0 0 0 6px rgba(255,95,86,0.35), 0 4px 12px rgba(0,0,0,0.45); transition: opacity 0.15s; will-change: transform; }
.pe-arm.hold { border-color: rgba(255,138,128,0.85); background: linear-gradient(180deg, rgba(60,16,12,0.12) 0%, rgba(80,20,14,0.5) 100%); }
.pe-arm.hold::before { border-top-color: rgba(255,138,128,0.45); }

/* Rides the seam instead of standing inside the pad, where it printed straight over the "Roulette"
   graduation — and where the thumb that sets it covers it anyway. Same width as the pad, so it reads
   as that pad's gauge and not as a bar belonging to the whole screen. */
.pe-power { position: absolute; left: 50%; transform: translateX(-50%); width: var(--pe-arm-w); border-radius: 999px; bottom: calc(var(--pe-arm-b) + var(--pe-arm-h) + 3px); height: 4px; background: rgba(28,20,12,0.45); overflow: hidden; z-index: 3; pointer-events: none; }
.pe-power-fill { height: 100%; background: linear-gradient(90deg, #8ce99a, #ffd166 55%, #ff6b6b); }


.pe-placeok { position: absolute; left: 50%; bottom: calc(max(12px, env(safe-area-inset-bottom)) + 56px); transform: translateX(-50%); z-index: 5; border: 2px solid rgba(255,255,255,0.5); background: linear-gradient(180deg, #30d158, #1e963c); color: #fff; font: inherit; font-weight: 800; font-size: 15px; padding: 9px 22px; border-radius: 999px; cursor: pointer; box-shadow: var(--shadow-md); white-space: nowrap; }
.pe-placeok:hover { filter: brightness(1.08); }
.pe-endnote { font-size: 14px; font-weight: 500; opacity: 0.85; max-width: 26ch; text-align: center; }

/* The end-of-end verdict. It used to sit dead centre, which was wrong twice over: it covered the
   pitch, and the pitch behind it was the NEXT end's empty lane anyway, because finishEnd moves the
   circle in the same beat it scores. It docks aside now, on the same rails as the end-of-match
   panel, and the camera holds the layout it is a verdict about. Only the tint is its own. */
.pe-endcard { font-weight: 800; font-size: 17px; cursor: pointer; }
.pe-continue { position: relative; overflow: hidden; border: none; background: var(--pe-accent); color: var(--accent-text-over); font: inherit; font-weight: 800; font-size: 15px; border-radius: 999px; padding: 8px 22px; cursor: pointer; }
.pe-continue-bar { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: rgba(255,255,255,0.75); transform-origin: left; animation: pe-continue-drain linear forwards; }
@keyframes pe-continue-drain { from { transform: scaleX(1); } to { transform: scaleX(0); } }
@media (prefers-reduced-motion: reduce) { .pe-continue-bar { display: none; } }
.pe-endcard.mine { background: linear-gradient(180deg, rgba(48,209,88,0.96), rgba(24,140,60,0.96)); border-color: rgba(255,255,255,0.4); }

.pe-table { width: 100%; min-width: 14rem; font-weight: 600; font-size: 13.5px; }
.pe-table-cap { display: block; opacity: 0.72; font-size: 11.5px; letter-spacing: 0.04em; text-transform: uppercase; margin-bottom: 3px; }
.pe-table ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.pe-table li { display: grid; grid-template-columns: 1em 2.6em 1fr 1em; gap: 6px; align-items: center; text-align: left; padding: 2px 6px; border-radius: 6px; background: rgba(0,0,0,0.22); }
.pe-table li.won { background: rgba(255,255,255,0.22); }
.pe-table-d { text-align: right; font-variant-numeric: tabular-nums; }
.pe-table-pt { text-align: center; color: #ffd166; }
.pe-card .pe-table li { background: color-mix(in srgb, var(--gray-0) 8%, transparent); }
.pe-card .pe-table li.won { background: color-mix(in srgb, var(--pe-accent) 26%, transparent); }

/* The cards live inside pe-playwrap, which is 16/10 and clips. On a phone that is ~240 px of room
   for a lobby that is 300 px tall, and the Rejoindre row fell off the bottom with nothing to say
   so. The overlay scrolls and the card is allowed to fill it. */
/* Loading: the preview scene turns behind a small pill with an indeterminate bar. Everything that
   would state a fact about the coming match is hidden until it is laid. */
.pe-booting { position: absolute; left: 50%; bottom: calc(var(--pe-arm-b) + 24px); transform: translateX(-50%); z-index: 6; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 10px 18px 12px; border-radius: 14px; background: rgba(28,20,12,0.68); color: #f4ece2; font-weight: 700; font-size: 14px; backdrop-filter: blur(4px); pointer-events: none; white-space: nowrap; }
.pe-booting-bar { position: relative; display: block; width: 160px; height: 4px; border-radius: 999px; background: rgba(255,255,255,0.18); overflow: hidden; }
.pe-booting-bar span { position: absolute; top: 0; bottom: 0; width: 40%; border-radius: 999px; background: #ffd166; animation: pe-booting-slide 1.1s ease-in-out infinite; }
@keyframes pe-booting-slide { 0% { left: -40%; } 100% { left: 100%; } }
@media (prefers-reduced-motion: reduce) { .pe-booting-bar span { animation: none; left: 30%; } }
.pe-root.booting .pe-board, .pe-root.booting .pe-arm, .pe-root.booting .pe-power, .pe-root.booting .pe-arm-label,
.pe-root.booting .pe-loft, .pe-root.booting .pe-zoom, .pe-root.booting .pe-arm-grip, .pe-root.booting .pe-promo,
.pe-root.booting .pe-hud-actions, .pe-root.booting .pe-views, .pe-root.booting .pe-tag,
.pe-root.booting .pe-modetoggle, .pe-root.booting .pe-placeok { visibility: hidden; }
/* The hand-over from preview to the real pitch: the preview's last frame, fading out over the new
   scene (endPreview). Invisible and inert the rest of the time. */
.pe-snap { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; opacity: 0; }
.pe-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 6; padding: 8px; overflow: auto; }
.pe-card { background: var(--gray-999); border: 2px solid var(--pe-accent); border-radius: 16px; padding: 18px 26px; box-shadow: var(--shadow-lg); color: var(--gray-0); text-align: center; font-size: 16px; display: flex; flex-direction: column; gap: 10px; align-items: center; max-width: 100%; margin: auto; }
.pe-card strong { color: var(--pe-accent); font-size: 22px; font-variant-numeric: tabular-nums; }
.pe-replay { border: none; background: var(--pe-accent); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 24px; cursor: pointer; }

/* The result panel docks LEFT instead of taking the middle. A partie ends on the one arrangement of
   boules everybody wants to look at — whose is in, by how much, where the jack finished — and a
   centred card covered exactly that. The overlay stops taking presses so the pitch behind stays
   draggable; only the panel itself does. It starts below the mode tabs (they own the top-left) and
   is narrow enough to leave the lane readable; scripts/snap-petanque-phone.mjs counts it as a real
   part, unlike the modal cards, because now it CAN collide with something.
   pe-aside, not pe-side: .pe-side is already the TV board's two halves. The rules here are scoped by
   .pe-overlay so they would not have leaked, but any probe asking the DOM for .pe-side would. */
/* The end of a match: centred in what the mode tabs leave, since the match is over and the pad with
   it. The aim-only controls go too, and the action row drops into the pad's empty band. */
.pe-overlay.pe-over { pointer-events: none; }
.pe-overlay.pe-over .pe-card { pointer-events: auto; width: min(380px, 92%); margin: auto; max-height: 100%; overflow: auto; }
@media (orientation: portrait) { .pe-overlay.pe-over { padding-top: clamp(56px, 25vh, 216px); } }
/* Lying down, the middle holds the score and the view tabs: it docks left under the mode tabs. */
@media (orientation: landscape) and (max-height: 520px) {
  .pe-overlay.pe-over { justify-content: flex-start; align-items: flex-start; padding: 132px 8px 8px max(64px, env(safe-area-inset-left)); }
  .pe-overlay.pe-over .pe-card { width: clamp(214px, 34vw, 340px); margin: 0; }
}
.pe-root:has(.pe-over) .pe-loft, .pe-root:has(.pe-over) .pe-zoom { display: none; }
.game-page.gf-full:has(.pe-over) .pe-hud-actions { bottom: max(10px, env(safe-area-inset-bottom)); }
/* The trophy ends the action row, at its height: in the pad's band it cut the pad's travel short of
   the right edge, the side that keeps the hand off the play. The row steps left of it. */
.game-page.gf-full .pe-root .lbc-root.lbc-side {
  right: max(8px, env(safe-area-inset-right));
  bottom: calc(max(10px, env(safe-area-inset-bottom)) + clamp(110px, 45vh, 150px) + 16px + 40px);
}
.game-page.gf-full:has(.pe-over) .pe-root .lbc-root.lbc-side { bottom: max(10px, env(safe-area-inset-bottom)); }
.game-page.gf-full .pe-root:has(.lbc-pill) .pe-hud-actions { right: calc(max(8px, env(safe-area-inset-right)) + 50px); }
.pe-overlay.pe-aside { justify-content: flex-start; align-items: flex-start; pointer-events: none; padding: clamp(56px, 25vh, 216px) 8px 8px max(10px, env(safe-area-inset-left)); }
.pe-overlay.pe-aside .pe-card { pointer-events: auto; width: clamp(214px, 52vw, 380px); margin: 0; }
@media (orientation: landscape) and (max-height: 520px) {
  /* Lying down, 844x390 of HUD leaves no free rectangle: the audit's own boxes say the left column
     is tabs down to y 126 and the leaderboard pill out to x 56, and 212 px of panel does not fit in
     what is left above the launch band. So it starts just under the tabs, clears the pill, and takes
     the band — which is inert, and dead anyway once the match is over. */
  .pe-overlay.pe-aside { align-items: flex-start; padding: 132px 8px 8px max(64px, env(safe-area-inset-left)); }
  .pe-overlay.pe-aside .pe-card { width: clamp(214px, 34vw, 340px); }
}
/* Standing up, there is no side at all: the card is 214 px at its narrowest and the canvas is 390.
   Measured, the aside dock left 6 of 7 boules behind it. So the verdict takes the bottom band, which
   while it is up is as dead as the landscape band is once a match is over — the same argument, one
   axis round. The camera then fits the layout into the band above; it reads the card's real box, so
   this rule and that fit cannot drift apart.
   AFTER the .pe-aside rules, not before: same specificity, so the later one wins and writing this
   above them changed nothing at all. */
@media (orientation: portrait) {
  /* Dock to the BOTTOM band — align-items is the cross axis of the row, justify-content the main one
     (swapping the two sent the card to the right edge, 98 % across). Centre it and a full-width card
     splits the screen into two 36 % bands, neither big enough to hold the layout; pushed to the edge,
     the other side opens to ~70 %. */
  .pe-overlay.pe-aside-review { justify-content: center; align-items: flex-end; padding: 8px; }
  .pe-overlay.pe-aside-review .pe-card { width: 96%; }
  /* The bottom band is the launch furniture's — the pad, its power bar, its one-line label. All of it
     is aim-only and dead while a verdict is up, so it is hidden, not collided with: the audit skips
     display:none and so does the eye. The camera fits the layout into the band this frees above. */
  .game-page.gf-full:has(.pe-aside-review) .pe-arm,
  .game-page.gf-full:has(.pe-aside-review) .pe-power,
  .game-page.gf-full:has(.pe-aside-review) .pe-arm-label,
  .game-page.gf-full:has(.pe-aside-review) .lbc-root { display: none; } /* the card, with its Continuer, reaches the trophy */
  /* The action row normally clears the launch pad; while the verdict is up the card is what sits
     there instead, and it is taller. It steps over the card's MEASURED height (frameEnd publishes
     it) — a constant would be wrong at every table size but one. Not hidden: the ◎ that draws the
     distance rings is the one control you actually want while reading a verdict. */
  .game-page.gf-full:has(.pe-aside-review) .pe-hud-actions {
    bottom: calc(max(10px, env(safe-area-inset-bottom)) + var(--pe-review-h, 260px) + 12px);
  }
}

.pe-mp { min-width: min(240px, 100%); }
/* A short landing area (a phone in windowed mode is ~240 px of pitch) has to give the lobby every
   pixel it can before the overlay starts scrolling. */
@media (max-height: 460px), (max-width: 26em) {
  .pe-card { padding: 12px 16px; gap: 7px; font-size: 15px; }
  .pe-replay { padding: 8px 18px; font-size: 14px; }
  .pe-mp-title { font-size: 15.5px; }
}
/* Over the whole page: outside fullscreen the pitch is ~250 px tall on a phone and clipped the card. */
.pe-overlay.pe-page-modal { position: fixed; z-index: 60; background: rgba(8, 10, 16, 0.45); padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom)); }
.pe-page-modal .pe-card { max-height: 100%; overflow: auto; margin: auto; }
.pe-ground { position: relative; min-width: min(310px, 100%); }
.pe-ground-row { display: flex; align-items: baseline; gap: 8px; width: 100%; flex-wrap: wrap; }
.pe-ground-lab { font-size: 11.5px; font-weight: 700; color: var(--gray-300); text-transform: uppercase; letter-spacing: 0.04em; }
.pe-ground-opts { display: flex; flex-wrap: wrap; gap: 5px; flex: 1; justify-content: center; }
/* The pills are drawn for the HUD, where the backdrop is always dark earth; on the card they sit
   on --gray-999, which is white in the light theme. */
.pe-ground .pe-pill { background: color-mix(in srgb, var(--gray-0) 8%, transparent); color: var(--gray-100); border-color: var(--gray-700); font-size: 12.5px; padding: 5px 10px; }
.pe-ground .pe-pill.active { background: var(--pe-accent); color: var(--accent-text-over); border-color: var(--pe-accent); }
.pe-ground-hint { font-size: 12px; color: var(--gray-300); }

.pe-mp-title { font-family: var(--font-brand); font-weight: 700; font-size: 17px; }
.pe-mp-join { display: flex; gap: 6px; width: 100%; }
.pe-mp-join input { flex: 1; min-width: 0; text-align: center; letter-spacing: 3px; text-transform: uppercase; font: inherit; font-weight: 700; border-radius: 999px; border: 1.5px solid var(--gray-700); background: var(--gray-999); color: var(--gray-0); padding: 8px 10px; }
.pe-mp-code { font-size: 15px; color: var(--gray-100); }
.pe-mp-code strong { font-size: 22px; letter-spacing: 4px; }
.pe-mp-msg { font-size: 13px; color: var(--gray-200); }
.pe-link { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); z-index: 5; background: rgba(120,30,30,0.9); color: #fff; font-weight: 700; font-size: 14px; padding: 6px 14px; border-radius: 999px; white-space: nowrap; pointer-events: none; }
.pe-mp-lobby { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--gray-200); }
.pe-mp-dot { width: 8px; height: 8px; border-radius: 50%; background: #30d158; box-shadow: 0 0 0 3px rgba(48,209,88,0.25); animation: pe-beat 1.6s ease-in-out infinite; }

.pe-tip { display: flex; flex-direction: column; align-items: center; gap: 4px; margin-top: 6px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.14); font-size: 12.5px; font-weight: 500; }
.pe-tip-title { opacity: 0.8; }
.pe-bar-label { position: absolute; left: 0; top: 0; z-index: 4; border: 1.5px solid rgba(255,209,102,0.85); background: rgba(35,48,31,0.88); color: #f6e7c1; font: inherit; font-weight: 700; font-size: 14px; padding: 6px 12px; border-radius: 999px; cursor: pointer; white-space: nowrap; box-shadow: 0 2px 10px rgba(0,0,0,0.35); animation: pe-bar-bob 2.4s ease-in-out infinite; }
.pe-bar-label::after { content: ''; position: absolute; left: 50%; bottom: -7px; transform: translateX(-50%); border: 6px solid transparent; border-top-color: rgba(255,209,102,0.85); border-bottom: 0; }
@keyframes pe-bar-bob { 0%, 100% { margin-top: 0; } 50% { margin-top: -4px; } }
@media (prefers-reduced-motion: reduce) { .pe-bar-label { animation: none; } }
.pe-bar-card { position: relative; min-width: 240px; }
.pe-bar-card .pe-tip { border-top: 0; margin-top: 0; padding-top: 4px; }
.pe-bar-x { position: absolute; top: 6px; right: 8px; border: 0; background: transparent; font-size: 22px; line-height: 1; cursor: pointer; color: inherit; opacity: 0.6; }
.pe-tip-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.pe-tip-btn { display: inline-block; padding: 7px 14px; border-radius: 999px; background: #ffd166; color: #2a1e00; font-weight: 700; text-decoration: none; }
.pe-tip-btn:hover { background: #ffdd88; }
.pe-tip-wink { font-size: 11px; opacity: 0.6; font-style: italic; }
.pe-tip-app { color: inherit; opacity: 0.85; text-decoration: none; margin-top: 2px; }
.pe-tip-app:hover { opacity: 1; text-decoration: underline; }
.pe-tip-app span { opacity: 0.7; }
/* Pétanque Game at the end of a match: its store icon, so it reads as the app it leads to. */
.pe-tip-game { display: flex; align-items: center; gap: 10px; margin-top: 4px; padding: 6px 14px 6px 6px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--gray-0) 18%, transparent); background: color-mix(in srgb, var(--gray-0) 5%, transparent); color: inherit; text-decoration: none; text-align: left; }
.pe-tip-game:hover { border-color: var(--link-color); }
.pe-tip-game img { flex: 0 0 auto; width: 40px; height: 40px; border-radius: 9px; }
.pe-tip-game span { display: flex; flex-direction: column; line-height: 1.25; }
.pe-tip-game small { font-size: 11px; opacity: 0.7; }
.pe-tip-game b { font-size: 13.5px; font-weight: 800; }
/* The site's link colour, which lightens in the dark theme; --pe-accent stays dark purple on black. */
.pe-tip-game em { font-style: normal; font-size: 12px; font-weight: 700; color: var(--link-color); }
.pe-lang { font-weight: 800; font-size: 12px; letter-spacing: 0.04em; }
.pe-help { max-width: 480px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.55; margin-top: 1rem; }
`;
