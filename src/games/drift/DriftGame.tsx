import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react';
import * as THREE from 'three';
import {
	CAR,
	CAR_KINDS,
	carParams,
	DRIFT_DIFFS,
	generateTrack,
	createCar,
	stepCar,
	createLap,
	stepLap,
	nearestIndex,
	type Track,
	type CarState,
	type LapState,
	type CarParams,
	type DriftDiff,
} from './engine';
import { mulberry32 } from '../prng';
import { useLastAsk } from '../lastAsk';
import { useSingleFlight } from '../useSingleFlight';
import { joinRace, multiplayerAvailable, MAX_PLAYERS, type Race, type Peer, type PosMsg, type LapMsg } from './net';
import { playerName, setPlayerName, getDaily, dailyWeekdayLabel, saveDailyRun, loadDailyRun, readDailyRun } from '../../lib/leaderboard';
import { storedNumber } from '../../lib/stored';
import { trackGame } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { formatScore } from '../../lib/scoreFormat';
import { DAILY_LB } from '../../data/dailyLb';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import ModeToggle from '../../components/ModeToggle';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import { useLevels } from '../../lib/useLevels';
import { useHoldButton } from '../useHoldButton';
import { driftLevels, type DriftLevelCfg } from './levels';
import { withExpert } from '../../lib/difficulty';

/* =====================================================
   DRIFT — top-down 3D arcade racing (three.js + Supabase Realtime).
   Auto-throttle + auto-drift, steer + brake. Random closed track shared per room.
   Other players are non-colliding ghosts with a pseudo label. Goal: best lap.
   Engine is pure/tested; net.ts handles matchmaking + sync.
   ===================================================== */

type Phase = 'menu' | 'racing';
type DiffKey = keyof typeof DRIFT_DIFFS;
type KindId = 'equilibre' | 'vitesse' | 'drift';
const DIFF_ORDER: DiffKey[] = ['facile', 'moyen', 'difficile'];
const STEP = 1000 / 60;
const SEND_HZ = 12;
const CAR_COLORS = [0xff3b30, 0x0a84ff, 0xffd60a, 0x30d158]; // vivid: red / blue / yellow / green
const LOOKAHEAD = 12; // camera shifts ahead of the car (see corners sooner)
const SKID_MARKS = 240; // recycled skid-mark pool (finite trail)
const SKID_FLOATS = SKID_MARKS * 18; // 2 triangles × 3 verts × 3 coords
const fmtMs = (ms: number | null) => (ms == null ? '—' : formatScore(DAILY_LB.drift.fmt, ms));
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);
const lerpAngle = (a: number, b: number, t: number) => {
	let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
	if (d < -Math.PI) d += Math.PI * 2;
	return a + d * t;
};

const GHOST_SELF_COLOR = 0xc7cdd6; // silver — your own best-lap ghost (distinct from rivals)
const GHOST_KEY = 'ludiven-drift-bestlap-defi'; // single daily entry (validated by seed)
const GHOST_TOGGLE_KEY = 'ludiven-drift-ghost';
type GhostRecord = { seed: number; ms: number; poses: number[][] };
const loadDailyGhost = (seed: number): GhostRecord | null => {
	try {
		const r = JSON.parse(localStorage.getItem(GHOST_KEY) || 'null');
		return r && r.seed === seed && Array.isArray(r.poses) ? r : null; // only today's circuit
	} catch { return null; }
};
const saveDailyGhost = (rec: GhostRecord) => {
	try { localStorage.setItem(GHOST_KEY, JSON.stringify(rec)); } catch { /* quota */ }
};

interface Ghost {
	mesh: THREE.Group;
	cur: { x: number; z: number; heading: number };
	target: { x: number; z: number; heading: number };
	kind: string;
}
interface Scene3D {
	renderer: THREE.WebGLRenderer;
	scene: THREE.Scene;
	camera: THREE.OrthographicCamera;
	car: THREE.Group;
	trackMat: THREE.MeshStandardMaterial;
	trackGeom: THREE.BufferGeometry;
	deco: THREE.Group; // dashes + curbs + start line, rebuilt per track
	whiteMat: THREE.MeshBasicMaterial;
	redMat: THREE.MeshBasicMaterial;
	railMat: THREE.MeshBasicMaterial;
	postMat: THREE.MeshBasicMaterial;
	foliageMat: THREE.MeshStandardMaterial;
	trunkMat: THREE.MeshStandardMaterial;
	rockMat: THREE.MeshStandardMaterial;
	skidGeom: THREE.BufferGeometry;
	skidMat: THREE.MeshBasicMaterial;
	skidPos: Float32Array;
	disposables: { dispose: () => void }[];
}

const HALF_SPAN = 38; // half of the visible world span (top-down zoom)

// Three road-car silhouettes (top-down), brand-inspired but original: supercar / coupé / roadster.
function makeCar(color: number, ghost = false, kindId = 'equilibre'): THREE.Group {
	const g = new THREE.Group();
	const op = ghost ? 0.5 : 1;
	// Body material (the player's colour) — used by the FIRST child, so it can be refreshed for ghosts.
	const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.35, transparent: ghost, opacity: op });
	const darkMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.6, transparent: ghost, opacity: op });
	const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, metalness: 0.4, roughness: 0.12, transparent: true, opacity: ghost ? 0.4 : 0.8 });
	const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
		const m = new THREE.Mesh(geo, mat);
		m.position.set(x, y, z);
		g.add(m);
	};
	// 4 wheels (front = +x); keep the front pair to steer them visually.
	const frontWheels: THREE.Mesh[] = [];
	const addWheels = (wl: number, ww: number, wx: number, wz: number) => {
		const geo = new THREE.BoxGeometry(wl, 0.5, ww);
		for (const sx of [wx, -wx]) {
			for (const sz of [wz, -wz]) {
				const w = new THREE.Mesh(geo, darkMat);
				w.position.set(sx, 0.4, sz);
				g.add(w);
				if (sx > 0) frontWheels.push(w);
			}
		}
	};

	if (kindId === 'vitesse') {
		// Supercar — wide, low, wedge nose, big rear wing.
		add(new THREE.BoxGeometry(3.4, 0.34, 1.6), bodyMat, 0, 0.45, 0); // wide low body — child[0]
		add(new THREE.BoxGeometry(1.5, 0.24, 1.0), bodyMat, 2.0, 0.42, 0); // wedge nose
		add(new THREE.BoxGeometry(0.35, 0.14, 1.9), darkMat, 2.65, 0.34, 0); // front splitter
		add(new THREE.BoxGeometry(1.0, 0.22, 1.2), glassMat, 0.1, 0.62, 0); // low canopy
		add(new THREE.BoxGeometry(0.5, 0.5, 1.9), bodyMat, -1.7, 0.72, 0); // big rear wing (colour)
		addWheels(1.0, 0.6, 1.3, 0.92);
	} else if (kindId === 'drift') {
		// Roadster — short, open cockpit, small windscreen, roll hoops.
		add(new THREE.BoxGeometry(2.7, 0.42, 1.3), bodyMat, 0, 0.48, 0); // body — child[0]
		add(new THREE.BoxGeometry(1.0, 0.32, 1.0), bodyMat, 1.65, 0.46, 0); // rounded nose
		add(new THREE.BoxGeometry(0.7, 0.18, 1.3), bodyMat, -1.2, 0.5, 0); // short tail
		add(new THREE.BoxGeometry(1.0, 0.34, 1.0), darkMat, 0.1, 0.52, 0); // open cockpit (dark interior)
		add(new THREE.BoxGeometry(0.12, 0.34, 1.0), glassMat, 0.65, 0.7, 0); // windscreen
		add(new THREE.BoxGeometry(0.16, 0.36, 0.16), darkMat, -0.45, 0.74, 0.4); // roll hoops
		add(new THREE.BoxGeometry(0.16, 0.36, 0.16), darkMat, -0.45, 0.74, -0.4);
		addWheels(1.1, 0.66, 1.05, 0.98);
	} else {
		// Coupé — rounded, full glass roof.
		add(new THREE.BoxGeometry(3.1, 0.44, 1.4), bodyMat, 0, 0.5, 0); // body — child[0]
		add(new THREE.BoxGeometry(1.1, 0.34, 1.05), bodyMat, 1.85, 0.48, 0); // sloped hood
		add(new THREE.BoxGeometry(0.9, 0.24, 1.3), bodyMat, -1.45, 0.52, 0); // rounded tail
		add(new THREE.BoxGeometry(1.6, 0.3, 1.1), glassMat, 0.05, 0.72, 0); // greenhouse / roof
		addWheels(1.0, 0.56, 1.2, 0.95);
	}

	g.userData.frontWheels = frontWheels;
	return g;
}

function buildTrackGeometry(track: Track): THREE.BufferGeometry {
	const n = track.points.length;
	const pos: number[] = [];
	const half = track.width / 2;
	for (let i = 0; i < n; i++) {
		const p = track.points[i];
		const q = track.points[(i + 1) % n];
		// quad (left_i, right_i, left_q, right_q)
		const lix = p.x + p.nx * half, liz = p.z + p.nz * half;
		const rix = p.x - p.nx * half, riz = p.z - p.nz * half;
		const lqx = q.x + q.nx * half, lqz = q.z + q.nz * half;
		const rqx = q.x - q.nx * half, rqz = q.z - q.nz * half;
		pos.push(lix, 0, liz, rix, 0, riz, lqx, 0, lqz);
		pos.push(rix, 0, riz, rqx, 0, rqz, lqx, 0, lqz);
	}
	const geom = new THREE.BufferGeometry();
	geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geom.computeVertexNormals();
	return geom;
}

type P2 = [number, number];
const pushQuad = (arr: number[], a: P2, b: P2, c: P2, d: P2, y: number) => {
	arr.push(a[0], y, a[1], b[0], y, b[1], c[0], y, c[1]);
	arr.push(a[0], y, a[1], c[0], y, c[1], d[0], y, d[1]);
};
const geomFrom = (pos: number[]): THREE.BufferGeometry => {
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	return g;
};

/** Dashed white centre line. */
function buildDashes(track: Track): THREE.BufferGeometry {
	const pos: number[] = [];
	const L = 3, w = 0.45, y = 0.05;
	for (let i = 0; i < track.points.length; i += 6) {
		const p = track.points[i];
		const ax = p.x - p.dirX * (L / 2), az = p.z - p.dirZ * (L / 2);
		const bx = p.x + p.dirX * (L / 2), bz = p.z + p.dirZ * (L / 2);
		const ox = p.nx * (w / 2), oz = p.nz * (w / 2);
		pushQuad(pos, [ax - ox, az - oz], [ax + ox, az + oz], [bx + ox, bz + oz], [bx - ox, bz - oz], y);
	}
	return geomFrom(pos);
}

/** Rumble strip along both track edges: equal-length red/white stripes (no gaps). */
function buildCurbsStriped(track: Track): { red: THREE.BufferGeometry; white: THREE.BufferGeometry } {
	const red: number[] = [];
	const white: number[] = [];
	const n = track.points.length;
	const half = track.width / 2, thick = 1.0, y = 0.04, K = 4; // K samples per stripe
	const bands: P2[] = [[half - thick, half], [-half, -(half - thick)]];
	for (let i = 0; i < n; i++) {
		const out = Math.floor(i / K) % 2 === 0 ? red : white;
		const p = track.points[i];
		const q = track.points[(i + 1) % n];
		for (const [o1, o2] of bands) {
			pushQuad(
				out,
				[p.x + p.nx * o1, p.z + p.nz * o1],
				[p.x + p.nx * o2, p.z + p.nz * o2],
				[q.x + q.nx * o2, q.z + q.nz * o2],
				[q.x + q.nx * o1, q.z + q.nz * o1],
				y,
			);
		}
	}
	return { red: geomFrom(red), white: geomFrom(white) };
}

/** Continuous grey guard-rail at the outer wall radius (both sides). */
function buildWall(track: Track): THREE.BufferGeometry {
	const pos: number[] = [];
	const n = track.points.length;
	const wallR = track.width / 2 + CAR.wallMargin;
	const y = 1.3; // above the car → car passes UNDER the rail on contact
	const bands: P2[] = [[wallR - 0.45, wallR + 0.45], [-(wallR + 0.45), -(wallR - 0.45)]];
	for (let i = 0; i < n; i++) {
		const p = track.points[i];
		const q = track.points[(i + 1) % n];
		for (const [o1, o2] of bands) {
			pushQuad(
				pos,
				[p.x + p.nx * o1, p.z + p.nz * o1],
				[p.x + p.nx * o2, p.z + p.nz * o2],
				[q.x + q.nx * o2, q.z + q.nz * o2],
				[q.x + q.nx * o1, q.z + q.nz * o1],
				y,
			);
		}
	}
	return geomFrom(pos);
}

/** Regular guard-rail posts (small squares) along the rail, both sides. */
function buildPosts(track: Track): THREE.BufferGeometry {
	const pos: number[] = [];
	const n = track.points.length;
	const wallR = track.width / 2 + CAR.wallMargin;
	const y = 1.6, s = 0.9, P = 5; // raised above the car; post half-size, every P samples
	for (let i = 0; i < n; i += P) {
		const p = track.points[i];
		for (const r of [wallR, -wallR]) {
			const cx = p.x + p.nx * r, cz = p.z + p.nz * r;
			const fx = p.dirX * s, fz = p.dirZ * s; // along track
			const ox = p.nx * s, oz = p.nz * s; // across
			pushQuad(
				pos,
				[cx - fx - ox, cz - fz - oz],
				[cx - fx + ox, cz - fz + oz],
				[cx + fx + ox, cz + fz + oz],
				[cx + fx - ox, cz + fz - oz],
				y,
			);
		}
	}
	return geomFrom(pos);
}

/** Scenery scattered on the grass, off-track, deterministic from the seed (cosmetic). */
function buildDecor(track: Track, foliage: THREE.Material, trunk: THREE.Material, rock: THREE.Material): THREE.Group {
	const group = new THREE.Group();
	const wallR = track.width / 2 + CAR.wallMargin;
	const clearance = wallR + 5; // never near the road
	const REACH = 130;
	const rng = mulberry32((track.seed ^ 0x9e3779b9) >>> 0);
	const coneGeo = new THREE.ConeGeometry(2.4, 5, 7); // foliage (reused)
	const trunkGeo = new THREE.CylinderGeometry(0.5, 0.6, 2, 6);
	const rockGeo = new THREE.IcosahedronGeometry(1.8, 0);
	let placed = 0, attempts = 0;
	while (placed < 42 && attempts < 400) {
		attempts++;
		const x = (rng() * 2 - 1) * REACH;
		const z = (rng() * 2 - 1) * REACH;
		const p = track.points[nearestIndex(track, x, z)];
		if (Math.hypot(p.x - x, p.z - z) < clearance) continue; // skip if too close to the track
		if (rng() < 0.7) {
			const t = new THREE.Mesh(trunkGeo, trunk);
			t.position.set(x, 1, z);
			group.add(t);
			const f = new THREE.Mesh(coneGeo, foliage);
			f.position.set(x, 4, z);
			group.add(f);
		} else {
			const r = new THREE.Mesh(rockGeo, rock);
			r.position.set(x, 1, z);
			r.rotation.set(rng() * 3, rng() * 3, rng() * 3);
			group.add(r);
		}
		placed++;
	}
	return group;
}

/** Start/finish band across the track at checkpoint 0. */
function buildStartLine(track: Track): THREE.BufferGeometry {
	const p = track.points[track.checkpoints[0]];
	const half = track.width / 2, L = 2.5, y = 0.06;
	const ax = p.x - p.dirX * (L / 2), az = p.z - p.dirZ * (L / 2);
	const bx = p.x + p.dirX * (L / 2), bz = p.z + p.dirZ * (L / 2);
	const pos: number[] = [];
	pushQuad(
		pos,
		[ax + p.nx * half, az + p.nz * half],
		[ax - p.nx * half, az - p.nz * half],
		[bx - p.nx * half, bz - p.nz * half],
		[bx + p.nx * half, bz + p.nz * half],
		y,
	);
	return geomFrom(pos);
}

/** Tiny top-down car silhouette for the selection cards (distinct shape per kind). */
function CarSvg({ kind }: { kind: KindId }) {
	const tint = { equilibre: '#cdd2da', vitesse: '#7fd0ff', drift: '#ffd166' }[kind];
	const W = '#222', K = '#111', G = '#1e2a36'; // wing accent, wheels, glass/interior
	const svg = (children: ReactNode) => (
		<svg viewBox="0 0 48 60" width="42" height="52" aria-hidden="true">{children}</svg>
	);
	if (kind === 'vitesse') {
		// Supercar — wide, low, wedge nose, big rear wing.
		return svg(
			<>
				<polygon points="24,3 34,18 14,18" fill={tint} />
				<rect x="8" y="16" width="32" height="30" rx="7" fill={tint} />
				<rect x="17" y="24" width="14" height="11" rx="3" fill={G} />
				<rect x="7" y="49" width="34" height="6" rx="2" fill={W} />
				<rect x="3" y="20" width="7" height="11" rx="2" fill={K} /><rect x="38" y="20" width="7" height="11" rx="2" fill={K} />
				<rect x="3" y="37" width="7" height="11" rx="2" fill={K} /><rect x="38" y="37" width="7" height="11" rx="2" fill={K} />
			</>,
		);
	}
	if (kind === 'drift') {
		// Roadster — short, open cockpit, small windscreen.
		return svg(
			<>
				<rect x="12" y="10" width="24" height="40" rx="9" fill={tint} />
				<rect x="16" y="22" width="16" height="16" rx="4" fill={K} />
				<rect x="17" y="20" width="14" height="3" rx="1" fill="#9fd8ff" />
				<rect x="5" y="16" width="8" height="12" rx="2" fill={K} /><rect x="35" y="16" width="8" height="12" rx="2" fill={K} />
				<rect x="5" y="33" width="8" height="12" rx="2" fill={K} /><rect x="35" y="33" width="8" height="12" rx="2" fill={K} />
			</>,
		);
	}
	// Coupé — rounded body with a glass roof.
	return svg(
		<>
			<rect x="11" y="5" width="26" height="48" rx="11" fill={tint} />
			<rect x="15" y="20" width="18" height="18" rx="6" fill={G} />
			<rect x="7" y="13" width="6" height="10" rx="2" fill={K} /><rect x="35" y="13" width="6" height="10" rx="2" fill={K} />
			<rect x="7" y="37" width="6" height="10" rx="2" fill={K} /><rect x="35" y="37" width="6" height="10" rx="2" fill={K} />
		</>,
	);
}

export default function DriftGame({ gameId }: { gameId: string }) {
	const [phase, setPhase] = useState<Phase>('menu');
	const [mode, setMode] = useState<'libre' | 'defi'>('defi');
	const [diffKey, setDiffKey] = useState<DiffKey>('moyen');
	const [kindId, setKindId] = useState<KindId>('equilibre');
	const [wrongWay, setWrongWay] = useState(false);
	const [name, setName] = useState('');
	const [status, setStatus] = useState('');
	const [board, setBoard] = useState<{ id: string; name: string; bestMs: number }[]>([]);
	const [curMs, setCurMs] = useState(0);
	const [bestMs, setBestMs] = useState<number | null>(null);
	const [peerCount, setPeerCount] = useState(1);
	const [webglError, setWebglError] = useState(false);
	const [showGhost, setShowGhost] = useState(true); // best-lap ghost (default on)
	const [levelReady, setLevelReady] = useState(false); // levels: track built, waiting for ▶ Commencer (loop paused)
	const lv = useLevels(gameId, driftLevels);

	const canvasRef = useRef<HTMLCanvasElement>(null);
	const labelsRef = useRef<HTMLDivElement>(null);
	const g3Ref = useRef<Scene3D | null>(null);
	const trackRef = useRef<Track | null>(null);
	const carRef = useRef<CarState | null>(null);
	const lapRef = useRef<LapState>(createLap());
	const clockRef = useRef(0);
	const prevIdxRef = useRef(0);
	const keysRef = useRef({ left: false, right: false });
	const rafRef = useRef(0);
	const lastRef = useRef(0);
	const accRef = useRef(0);
	const sendAccRef = useRef(0);
	const hudAccRef = useRef(0);
	const runningRef = useRef(false);
	const asking = useLastAsk();
	const raceRef = useRef<Race | null>(null);
	const selfColorRef = useRef(CAR_COLORS[0]);
	const ghostsRef = useRef<Map<string, Ghost>>(new Map());
	const labelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
	const peerInfoRef = useRef<Map<string, { name: string; color: number; kind: string }>>(new Map());
	const bestRef = useRef<number | null>(null);
	const boardRef = useRef<Map<string, { name: string; bestMs: number }>>(new Map());
	const markIdxRef = useRef(0);
	const markPosRef = useRef({ x: 0, z: 0 });
	const prevCarRef = useRef<CarState | null>(null); // state before last physics step (render interpolation)
	const camTargetRef = useRef({ x: 0, z: 0 }); // eased camera centre (look-ahead)
	const frontWheelRef = useRef(0); // eased front-wheel steer angle (self car)
	const carParamsRef = useRef<CarParams>(CAR); // physics params of the chosen car kind
	// Best-lap ghost (replay of your own fastest lap on this circuit)
	const lapPosesRef = useRef<number[][]>([]); // current lap buffer: [x, z, heading] per step
	const bestGhostPosesRef = useRef<number[][] | null>(null); // best lap to replay
	const bestGhostRef = useRef<THREE.Group | null>(null); // translucent ghost mesh
	const showGhostRef = useRef(true);
	const seedRef = useRef(0);
	const isDefiRef = useRef(false);
	const isLevelsRef = useRef(false); // levels run in progress → grade the first completed lap
	const levelCfgRef = useRef<DriftLevelCfg | null>(null); // active level config (seed + diff + targets)
	const finishLevelRef = useRef<((lapMs: number) => void) | null>(null); // stable finish callback (set by effect)

	useEffect(() => {
		setName(playerName());
		const on = storedNumber(GHOST_TOGGLE_KEY) !== 0;
		setShowGhost(on);
		showGhostRef.current = on;
	}, []);

	const toggleGhost = useCallback(() => {
		setShowGhost((v) => {
			const nv = !v;
			showGhostRef.current = nv;
			try { localStorage.setItem(GHOST_TOGGLE_KEY, nv ? '1' : '0'); } catch { /* quota */ }
			return nv;
		});
	}, []);

	/* ---- three.js scene ---- */
	const initScene = useCallback(() => {
		if (g3Ref.current) return true; // already built (e.g. after Quitter → rejouer)
		if (!canvasRef.current) return false;
		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true });
		} catch {
			setWebglError(true);
			return false;
		}
		renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
		const scene = new THREE.Scene();
		scene.background = new THREE.Color('#0d1117');
		scene.fog = new THREE.Fog('#0d1117', 120, 260);
		const camera = new THREE.OrthographicCamera(-HALF_SPAN, HALF_SPAN, HALF_SPAN, -HALF_SPAN, 0.1, 400);
		camera.up.set(0, 0, -1); // north up, fixed (never rotates with the car)
		scene.add(new THREE.AmbientLight(0x99a0b5, 1.1));
		const dir = new THREE.DirectionalLight(0xffffff, 1.5);
		dir.position.set(40, 80, 20);
		scene.add(dir);

		const ground = new THREE.Mesh(
			new THREE.PlaneGeometry(1200, 1200),
			new THREE.MeshStandardMaterial({ color: 0x3f9a5a, roughness: 1 }),
		);
		ground.rotation.x = -Math.PI / 2;
		ground.position.y = -0.05;
		scene.add(ground);
		// AI grass on the ground (wrap-repeated); stays flat green until it loads / if it 404s.
		new THREE.TextureLoader().load('/assets/jeux/drift/grass.jpg', (t) => {
			t.wrapS = t.wrapT = THREE.RepeatWrapping;
			t.repeat.set(150, 150);
			t.colorSpace = THREE.SRGBColorSpace;
			const gm = ground.material as THREE.MeshStandardMaterial;
			gm.map = t;
			gm.color.set(0xffffff);
			gm.needsUpdate = true;
		});

		const trackMat = new THREE.MeshStandardMaterial({ color: 0x6b6f77, roughness: 0.95, side: THREE.DoubleSide });
		const trackGeom = new THREE.BufferGeometry();
		const trackMesh = new THREE.Mesh(trackGeom, trackMat);
		scene.add(trackMesh);

		const deco = new THREE.Group();
		scene.add(deco);
		const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf2f4f8, side: THREE.DoubleSide });
		const redMat = new THREE.MeshBasicMaterial({ color: 0xe34b4b, side: THREE.DoubleSide });
		const railMat = new THREE.MeshBasicMaterial({ color: 0xc2c7cf, side: THREE.DoubleSide });
		const postMat = new THREE.MeshBasicMaterial({ color: 0x7a808a, side: THREE.DoubleSide });
		const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f8f4e, roughness: 1 });
		const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
		const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: 1, flatShading: true });

		// Skid-mark trail (one shared geometry, positions rewritten in place, oldest recycled).
		const skidPos = new Float32Array(SKID_FLOATS);
		const skidGeom = new THREE.BufferGeometry();
		skidGeom.setAttribute('position', new THREE.BufferAttribute(skidPos, 3));
		const skidMat = new THREE.MeshBasicMaterial({ color: 0x111319, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
		const skidMesh = new THREE.Mesh(skidGeom, skidMat);
		skidMesh.renderOrder = 1;
		skidMesh.frustumCulled = false; // positions are mutated in place → skip stale-bounds culling
		scene.add(skidMesh);

		const car = makeCar(selfColorRef.current);
		scene.add(car);

		g3Ref.current = {
			renderer, scene, camera, car, trackMat, trackGeom, deco, whiteMat, redMat, railMat, postMat,
			foliageMat, trunkMat, rockMat, skidGeom, skidMat, skidPos,
			disposables: [ground.geometry, ground.material as THREE.Material],
		};
		return true;
	}, []);

	const resize = useCallback(() => {
		const g = g3Ref.current;
		const canvas = canvasRef.current;
		if (!g || !canvas) return;
		const w = canvas.clientWidth, h = canvas.clientHeight || canvas.clientWidth;
		g.renderer.setSize(w, h, false);
		// Aspect-correct ortho frustum so wide screens show more track (not squished).
		const a = w / h;
		g.camera.left = -HALF_SPAN * a;
		g.camera.right = HALF_SPAN * a;
		g.camera.top = HALF_SPAN;
		g.camera.bottom = -HALF_SPAN;
		g.camera.updateProjectionMatrix();
	}, []);

	const removeGhost = useCallback((id: string) => {
		const g = g3Ref.current;
		const ghost = ghostsRef.current.get(id);
		if (ghost && g) {
			g.scene.remove(ghost.mesh);
			ghost.mesh.traverse((o) => {
				if (o instanceof THREE.Mesh) {
					o.geometry.dispose();
					(o.material as THREE.Material).dispose();
				}
			});
		}
		ghostsRef.current.delete(id);
		const el = labelElsRef.current.get(id);
		if (el) el.remove();
		labelElsRef.current.delete(id);
	}, []);

	const getOrCreateGhost = useCallback((id: string): Ghost | null => {
		const g = g3Ref.current;
		if (!g) return null;
		let ghost = ghostsRef.current.get(id);
		if (!ghost) {
			const info = peerInfoRef.current.get(id);
			const kind = info?.kind ?? 'equilibre';
			const mesh = makeCar(info?.color ?? 0xcccccc, true, kind);
			g.scene.add(mesh);
			ghost = { mesh, cur: { x: 0, z: 0, heading: 0 }, target: { x: 0, z: 0, heading: 0 }, kind };
			ghostsRef.current.set(id, ghost);
			// Label
			if (labelsRef.current) {
				const el = document.createElement('div');
				el.className = 'dr-label';
				el.textContent = info?.name ?? '???';
				labelsRef.current.appendChild(el);
				labelElsRef.current.set(id, el);
			}
		}
		return ghost;
	}, []);

	const syncBoard = useCallback(() => {
		const arr = [...boardRef.current.entries()].map(([id, v]) => ({ id, ...v }));
		arr.sort((a, b) => a.bestMs - b.bestMs);
		setBoard(arr);
	}, []);

	const clearSkid = useCallback(() => {
		const g = g3Ref.current;
		if (!g) return;
		g.skidPos.fill(0);
		g.skidGeom.attributes.position.needsUpdate = true;
		markIdxRef.current = 0;
	}, []);

	/* ---- Loop ---- */
	const stop = useCallback(() => {
		runningRef.current = false;
		if (rafRef.current) cancelAnimationFrame(rafRef.current);
		rafRef.current = 0;
	}, []);

	const renderFrame = useCallback((dtSec: number, pose: { x: number; z: number; heading: number }) => {
		const g = g3Ref.current;
		if (!g) return;
		// Self car transform (interpolated pose → no stutter).
		g.car.position.set(pose.x, 0, pose.z);
		g.car.rotation.y = -pose.heading;
		// Front wheels: while drifting and holding → counter-steer (opposite lock); normal grip turn
		// otherwise; straighten back when released.
		const steer = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
		const LOCK = 0.5;
		const drifting = carRef.current?.drifting ?? false;
		const wheelTarget = steer === 0 ? 0 : (drifting ? -1 : 1) * steer * LOCK;
		frontWheelRef.current += (wheelTarget - frontWheelRef.current) * Math.min(1, dtSec * 12);
		const fw = g.car.userData.frontWheels as THREE.Mesh[] | undefined;
		if (fw) for (const w of fw) w.rotation.y = frontWheelRef.current;

		// Top-down camera, north-up (never rotates). Centre eased toward a point AHEAD of the car so
		// corners are revealed sooner; the car itself is interpolated, so this stays smooth.
		const tx = pose.x + Math.cos(pose.heading) * LOOKAHEAD;
		const tz = pose.z + Math.sin(pose.heading) * LOOKAHEAD;
		const kc = Math.min(1, dtSec * 4);
		camTargetRef.current.x += (tx - camTargetRef.current.x) * kc;
		camTargetRef.current.z += (tz - camTargetRef.current.z) * kc;
		g.camera.position.set(camTargetRef.current.x, 80, camTargetRef.current.z);
		g.camera.lookAt(camTargetRef.current.x, 0, camTargetRef.current.z);

		// Ghost interpolation.
		const k = Math.min(1, dtSec * 10);
		for (const ghost of ghostsRef.current.values()) {
			// Steer ghost front wheels from how much its heading is still turning toward the target.
			let dh = ((ghost.target.heading - ghost.cur.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
			if (dh < -Math.PI) dh += Math.PI * 2;
			ghost.cur.x += (ghost.target.x - ghost.cur.x) * k;
			ghost.cur.z += (ghost.target.z - ghost.cur.z) * k;
			ghost.cur.heading = lerpAngle(ghost.cur.heading, ghost.target.heading, k);
			ghost.mesh.position.set(ghost.cur.x, 0, ghost.cur.z);
			ghost.mesh.rotation.y = -ghost.cur.heading;
			const gfw = ghost.mesh.userData.frontWheels as THREE.Mesh[] | undefined;
			if (gfw) {
				const a = Math.max(-0.5, Math.min(0.5, dh * 4));
				for (const w of gfw) w.rotation.y = a;
			}
		}

		// Self best-lap ghost: replay recorded poses, synced to the current lap's elapsed time.
		const bg = bestGhostRef.current;
		if (bg) {
			const poses = bestGhostPosesRef.current;
			if (!showGhostRef.current || !poses || poses.length < 2) {
				bg.visible = false;
			} else {
				const started = lapRef.current.startedMs;
				// Before the lap is armed, park the ghost on the start line (pose 0) so it's visible from
				// the very start; once your lap begins, replay it synced to your elapsed lap time.
				const tf = started == null ? 0 : Math.max(0, (clockRef.current - started + accRef.current) / STEP);
				const i0 = Math.min(poses.length - 1, Math.floor(tf));
				const i1 = Math.min(poses.length - 1, i0 + 1);
				const fr = tf - Math.floor(tf);
				const a = poses[i0], b = poses[i1];
				bg.position.set(a[0] + (b[0] - a[0]) * fr, 0, a[1] + (b[1] - a[1]) * fr);
				bg.rotation.y = -lerpAngle(a[2], b[2], fr);
				bg.visible = true;
				const gfw = bg.userData.frontWheels as THREE.Mesh[] | undefined;
				if (gfw) { const an = Math.max(-0.5, Math.min(0.5, (lerpAngle(a[2], b[2], 1) - a[2]) * 4)); for (const w of gfw) w.rotation.y = an; }
			}
		}

		g.renderer.render(g.scene, g.camera);

		// Position pseudo labels by projecting ghost world position to screen.
		const canvas = canvasRef.current;
		if (canvas) {
			const w = canvas.clientWidth, h = canvas.clientHeight;
			const v = new THREE.Vector3();
			for (const [id, ghost] of ghostsRef.current.entries()) {
				const el = labelElsRef.current.get(id);
				if (!el) continue;
				v.set(ghost.cur.x, 2.4, ghost.cur.z).project(g.camera);
				if (v.z > 1) { el.style.display = 'none'; continue; }
				el.style.display = 'block';
				el.style.left = `${(v.x * 0.5 + 0.5) * w}px`;
				el.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
			}
		}
	}, []);

	const frame = useCallback(
		(now: number) => {
			if (!runningRef.current) return;
			const dt = Math.min(now - lastRef.current, 200);
			lastRef.current = now;
			accRef.current += dt;
			const track = trackRef.current;
			let car = carRef.current;
			if (!track || !car) return;
			const input = { steer: (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0) };
			while (runningRef.current && accRef.current >= STEP) {
				accRef.current -= STEP;
				clockRef.current += STEP;
				prevCarRef.current = car; // state before this step (for render interpolation)
				car = stepCar(car, input, STEP / 1000, track, carParamsRef.current);
				const idx = nearestIndex(track, car.x, car.z);
				const prevLap = lapRef.current;
				lapRef.current = stepLap(prevLap, prevIdxRef.current, idx, track, clockRef.current);
				prevIdxRef.current = idx;
				// On lap completion, keep it as the ghost if it's a new best; then start a fresh buffer.
				if (lapRef.current.lastMs != null && lapRef.current.lastMs !== prevLap.lastMs) {
					if (lapRef.current.bestMs === lapRef.current.lastMs) {
						bestGhostPosesRef.current = lapPosesRef.current;
						if (isDefiRef.current) saveDailyGhost({ seed: seedRef.current, ms: lapRef.current.bestMs, poses: lapPosesRef.current });
					}
					lapPosesRef.current = [];
					// A completed lap = today's daily is done (games-page chip).
					if (isDefiRef.current) {
						const prevRun = readDailyRun(gameId);
						saveDailyRun(gameId, {
							startedAt: prevRun?.startedAt ?? Date.now(),
							done: true,
							seed: seedRef.current,
						});
					}
					// Levels: the first valid lap finishes the level, graded on its time.
					if (isLevelsRef.current) {
						isLevelsRef.current = false; // grade once
						runningRef.current = false;
						finishLevelRef.current?.(lapRef.current.lastMs);
					}
				}
				if (lapRef.current.bestMs != null && lapRef.current.bestMs !== bestRef.current) {
					bestRef.current = lapRef.current.bestMs;
					setBestMs(bestRef.current);
					if (raceRef.current) {
						raceRef.current.sendLap(bestRef.current);
						boardRef.current.set(raceRef.current.selfId, { name: name || 'Moi', bestMs: bestRef.current });
						syncBoard();
					}
				}
				if (lapRef.current.startedMs != null) lapPosesRef.current.push([car.x, car.z, car.heading]);
			}
			carRef.current = car;

			// Skid marks while sliding (lateral slip), spaced by travelled distance.
			const g = g3Ref.current;
			if (g) {
				const moved = Math.hypot(car.x - markPosRef.current.x, car.z - markPosRef.current.z);
				if (car.drifting && moved > 0.4) {
					markPosRef.current = { x: car.x, z: car.z };
					const fx = Math.cos(car.heading), fz = Math.sin(car.heading);
					const px = -fz, pz = fx; // perpendicular (track lateral)
					const rear = 1.4, wheel = 0.7, L = 1.3, W = 0.4, y = 0.03;
					const put = (mx: number, mz: number) => {
						const o = (markIdxRef.current % SKID_MARKS) * 18;
						const p = g.skidPos;
						const ax = mx - fx * (L / 2) + px * (W / 2), az = mz - fz * (L / 2) + pz * (W / 2);
						const bx = mx - fx * (L / 2) - px * (W / 2), bz = mz - fz * (L / 2) - pz * (W / 2);
						const cx = mx + fx * (L / 2) - px * (W / 2), cz = mz + fz * (L / 2) - pz * (W / 2);
						const dx2 = mx + fx * (L / 2) + px * (W / 2), dz2 = mz + fz * (L / 2) + pz * (W / 2);
						p[o] = ax; p[o + 1] = y; p[o + 2] = az; p[o + 3] = bx; p[o + 4] = y; p[o + 5] = bz; p[o + 6] = cx; p[o + 7] = y; p[o + 8] = cz;
						p[o + 9] = ax; p[o + 10] = y; p[o + 11] = az; p[o + 12] = cx; p[o + 13] = y; p[o + 14] = cz; p[o + 15] = dx2; p[o + 16] = y; p[o + 17] = dz2;
						markIdxRef.current++;
					};
					put(car.x - fx * rear + px * wheel, car.z - fz * rear + pz * wheel);
					put(car.x - fx * rear - px * wheel, car.z - fz * rear - pz * wheel);
					g.skidGeom.attributes.position.needsUpdate = true;
				}
			}

			// Broadcast pose.
			if (raceRef.current) {
				sendAccRef.current += dt;
				if (sendAccRef.current >= 1000 / SEND_HZ) {
					sendAccRef.current = 0;
					raceRef.current.sendPos({ x: car.x, z: car.z, heading: car.heading });
				}
			}

			// Interpolated render pose between the two latest physics steps → smooth, no tremble.
			const prev = prevCarRef.current ?? car;
			const alpha = Math.min(1, accRef.current / STEP);
			renderFrame(dt / 1000, {
				x: prev.x + (car.x - prev.x) * alpha,
				z: prev.z + (car.z - prev.z) * alpha,
				heading: lerpAngle(prev.heading, car.heading, alpha),
			});
			hudAccRef.current += dt;
			if (hudAccRef.current >= 100) {
				hudAccRef.current = 0;
				setCurMs(lapRef.current.startedMs == null ? 0 : clockRef.current - lapRef.current.startedMs);
				// Wrong-way: car heading vs track tangent at the nearest centerline point.
				const p = track.points[nearestIndex(track, car.x, car.z)];
				const dot = Math.cos(car.heading) * p.dirX + Math.sin(car.heading) * p.dirZ;
				setWrongWay(car.speed > 6 && dot < -0.25);
			}
			rafRef.current = requestAnimationFrame(frame);
		},
		[renderFrame, name, syncBoard, gameId],
	);

	/* ---- Start / stop a race ---- */
	const beginRace = useCallback(
		(seed: number, race: Race | null, m: 'libre' | 'defi', dk: DiffKey, kind: KindId, levelDiff?: DriftDiff, paused = false) => {
			setMode(m);
			setDiffKey(dk);
			setKindId(kind);
			setWrongWay(false);
			carParamsRef.current = carParams(CAR_KINDS.find((c) => c.id === kind) ?? CAR_KINDS[0]);
			const track = generateTrack(seed, levelDiff ?? DRIFT_DIFFS[dk]);
			trackRef.current = track;
			const built = buildTrackGeometry(track);
			const g = g3Ref.current;
			if (g) {
				// Rebuild the player's car for the chosen kind + colour.
				g.scene.remove(g.car);
				g.car.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
				g.car = makeCar(selfColorRef.current, false, kind);
				g.scene.add(g.car);

				// (Re)build the self best-lap ghost (translucent), hidden until a lap exists.
				if (bestGhostRef.current) {
					g.scene.remove(bestGhostRef.current);
					bestGhostRef.current.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
				}
				bestGhostRef.current = makeCar(GHOST_SELF_COLOR, true, kind);
				bestGhostRef.current.visible = false;
				g.scene.add(bestGhostRef.current);

				const mesh = g.scene.children.find(
					(o): o is THREE.Mesh => o instanceof THREE.Mesh && (o as THREE.Mesh).material === g.trackMat,
				);
				if (mesh) mesh.geometry = built;
				g.trackGeom.dispose(); // old geometry
				g.trackGeom = built;
				// Track dressing (rebuilt per circuit) — dispose recursively (decor is a nested group).
				g.deco.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
				g.deco.clear();
				const curb = buildCurbsStriped(track);
				g.deco.add(
					new THREE.Mesh(buildDashes(track), g.whiteMat),
					new THREE.Mesh(curb.red, g.redMat),
					new THREE.Mesh(curb.white, g.whiteMat),
					new THREE.Mesh(buildWall(track), g.railMat),
					new THREE.Mesh(buildPosts(track), g.postMat),
					new THREE.Mesh(buildStartLine(track), g.whiteMat),
					buildDecor(track, g.foliageMat, g.trunkMat, g.rockMat),
				);
			}
			carRef.current = createCar(track);
			prevCarRef.current = carRef.current;
			camTargetRef.current = { x: carRef.current.x, z: carRef.current.z };
			lapRef.current = createLap();
			clockRef.current = 0;
			lapRef.current.startedMs = 0; // arm the lap from the start line → 1st lap is timed & the ghost runs from t=0
			prevIdxRef.current = track.checkpoints[0];
			markPosRef.current = { x: carRef.current.x, z: carRef.current.z };
			clearSkid();
			bestRef.current = null;
			setBestMs(null);
			setCurMs(0);
			boardRef.current.clear();
			setBoard([]);
			raceRef.current = race;

			// Best-lap ghost: fresh buffers; daily mode loads today's saved ghost (same seed only).
			seedRef.current = seed;
			isDefiRef.current = m === 'defi';
			isLevelsRef.current = levelDiff != null;
			lapPosesRef.current = [];
			bestGhostPosesRef.current = null;
			if (m === 'defi') {
				const rec = loadDailyGhost(seed);
				if (rec) {
					bestGhostPosesRef.current = rec.poses;
					bestRef.current = rec.ms;
					lapRef.current.bestMs = rec.ms; // seed the engine so a slower lap can't overwrite it
					setBestMs(rec.ms);
				}
				// Mark today's daily as started (games-page chip) — keep it done if a lap was already turned.
				const prevRun = loadDailyRun(gameId);
				saveDailyRun(gameId, {
					startedAt: prevRun?.startedAt ?? Date.now(),
					done: prevRun?.done === true || rec != null,
					seed,
				});
			}

			if (race) {
				race.onPeers((peers: Peer[]) => {
					peerInfoRef.current.clear();
					for (const p of peers) peerInfoRef.current.set(p.id, { name: p.name, color: p.color, kind: p.kind });
					setPeerCount(peers.length + 1);
					// Refresh existing ghosts: drop those who left; rebuild if their chassis differs (kind known
					// only after presence); else fix name/colour (position may arrive before presence → "???").
					for (const [id, ghost] of [...ghostsRef.current.entries()]) {
						const info = peerInfoRef.current.get(id);
						if (!info || info.kind !== ghost.kind) {
							removeGhost(id); // recreated with the right chassis on the next position message
							continue;
						}
						const el = labelElsRef.current.get(id);
						if (el) el.textContent = info.name;
						const body = ghost.mesh.children[0];
						if (body instanceof THREE.Mesh) (body.material as THREE.MeshStandardMaterial).color.setHex(info.color);
					}
				});
				race.onPos((m: PosMsg) => {
					const ghost = getOrCreateGhost(m.id);
					if (ghost) ghost.target = { x: m.x, z: m.z, heading: m.heading };
				});
				race.onLap((m: LapMsg) => {
					boardRef.current.set(m.id, { name: m.name, bestMs: m.bestMs });
					syncBoard();
				});
			}

			setPhase('racing');
			// Ready-gate (levels auto-open): build the scene but keep the loop paused until ▶ Commencer,
			// so a real-time run never starts before the player is ready. Render one frame so the car shows.
			if (paused) {
				runningRef.current = false;
				renderFrame(0, { x: carRef.current.x, z: carRef.current.z, heading: carRef.current.heading });
				return;
			}
			runningRef.current = true;
			lastRef.current = performance.now();
			accRef.current = 0;
			sendAccRef.current = 0;
			rafRef.current = requestAnimationFrame(frame);
			trackGame(gameId, 'game_started');
		},
		[frame, gameId, getOrCreateGhost, removeGhost, syncBoard, clearSkid, renderFrame],
	);

	const reset = useCallback(() => {
		const track = trackRef.current;
		if (!track) return;
		carRef.current = createCar(track);
		prevCarRef.current = carRef.current;
		camTargetRef.current = { x: carRef.current.x, z: carRef.current.z };
		lapRef.current = createLap();
		lapRef.current.startedMs = clockRef.current; // arm immediately (clock keeps running across resets)
		prevIdxRef.current = track.checkpoints[0];
		markPosRef.current = { x: carRef.current.x, z: carRef.current.z };
		clearSkid();
		lapPosesRef.current = []; // fresh recording; keep bestGhostPosesRef so the ghost still replays
		setCurMs(0);
	}, [clearSkid]);

	const play = useSingleFlight(useCallback(async (m: 'libre' | 'defi') => {
		const nm = (name || playerName()).trim();
		if (!nm) {
			setStatus('Entre un pseudo.');
			return;
		}
		if (!setPlayerName(nm)) {
			setStatus('Ce pseudo n’est pas accepté.');
			return;
		}
		selfColorRef.current = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];
		if (!initScene()) return;
		resize();
		// Défi du jour → shared daily circuit + daily difficulty; Libre → chosen level, random per room.
		let dk: DiffKey = diffKey;
		let fixedSeed: number | undefined;
		if (m === 'defi') {
			const d = await asking.wait(getDaily(gameId));
			if (!d) return;
			dk = DIFF_ORDER[d.diffIndex] ?? 'moyen';
			fixedSeed = d.seed;
			setDiffKey(dk);
		}
		const prefix = (m === 'defi' ? 'drift-d-' : 'drift-l-') + dk; // rooms separated by level
		if (multiplayerAvailable()) {
			setStatus('Recherche d\'une course…');
			const race = await asking.wait(joinRace(nm, selfColorRef.current, { prefix, fixedSeed, kind: kindId }));
			if (race === undefined) return;
			if (race) {
				setStatus('');
				beginRace(race.seed, race, m, dk, kindId);
				return;
			}
			setStatus('Multijoueur indisponible — course solo.');
		}
		beginRace(fixedSeed ?? randomSeed(), null, m, dk, kindId); // solo fallback
	}, [name, initScene, resize, beginRace, gameId, diffKey, kindId, asking]));

	/* Levels: start a solo, deterministic run for a level (seed + ramped track); grade on lap. */
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		levelCfgRef.current = cfg;
		if (!initScene()) return;
		resize();
		stop();
		raceRef.current?.leave();
		raceRef.current = null;
		// Ready-gate: build the track but hold the loop until the player taps ▶ Commencer.
		setLevelReady(true);
		beginRace(cfg.seed, null, 'libre', 'moyen', kindId, cfg.diff, true);
	}, [lv, initScene, resize, stop, beginRace, kindId]);

	// Release the ready-gate: start the paused level run's rAF loop on ▶ Commencer.
	const beginPlaying = useCallback(() => {
		setLevelReady(false);
		runningRef.current = true;
		lastRef.current = performance.now();
		accRef.current = 0;
		sendAccRef.current = 0;
		rafRef.current = requestAnimationFrame(frame);
		trackGame(gameId, 'game_started');
	}, [frame, gameId]);

	const armLevels = useCallback(() => {
		stop();
		// Over a level: keep its track so closing the grid resumes it.
		if (lv.active) { lv.enter(); return; }
		setLevelReady(false);
		setMode('libre');
		setPhase('menu');
		lv.enter();
	}, [lv, stop]);
	const closeLevels = useCallback(() => {
		if (!lv.close()) { setMode('libre'); setPhase('menu'); return; }
		// A level still being raced resumes its loop; a finished or ready-gated one stays paused.
		if (isLevelsRef.current && phase === 'racing' && !levelReady && !runningRef.current) {
			runningRef.current = true;
			lastRef.current = performance.now();
			accRef.current = 0;
			sendAccRef.current = 0;
			rafRef.current = requestAnimationFrame(frame);
		}
	}, [lv, phase, levelReady, frame]);

	// Levels is the default landing: resume at the next unlocked level (grid once all cleared).
	// The level opens behind a ▶ Niveau N — Commencer gate; the loop only runs on that click.
	useEffect(() => {
		const params = new URLSearchParams(location.search);
		if (params.has('defi') || params.get('mode') === 'defi' || params.get('mode') === 'daily') return;
		void lv.resume().then((next) => { if (next != null) startLevel(next); });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Stable finish callback the raf loop reaches through a ref (avoids re-binding `frame`).
	finishLevelRef.current = (lapMs: number) => {
		trackGame(gameId, 'game_won');
		lv.finish({ won: true, score: Math.round(lapMs / 10), raw: { seed: seedRef.current } });
	};

	const quit = useCallback(() => {
		stop();
		raceRef.current?.leave();
		raceRef.current = null;
		for (const id of [...ghostsRef.current.keys()]) removeGhost(id);
		peerInfoRef.current.clear();
		boardRef.current.clear();
		const g = g3Ref.current;
		if (g && bestGhostRef.current) {
			g.scene.remove(bestGhostRef.current);
			bestGhostRef.current.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
			bestGhostRef.current = null;
		}
		bestGhostPosesRef.current = null;
		lapPosesRef.current = [];
		setPeerCount(1);
		setLevelReady(false);
		setPhase('menu');
	}, [stop, removeGhost]);
	/** Another mode was picked: out of the race and of the search for one. */
	const leaveRace = () => {
		asking.drop();
		setStatus('');
		if (raceRef.current) quit();
	};

	/* ---- Input ---- */
	useEffect(() => {
		const NAV = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown']);
		const set = (k: string, down: boolean): boolean => {
			const r = keysRef.current;
			if (k === 'ArrowLeft' || k === 'a' || k === 'q') return ((r.left = down), true);
			if (k === 'ArrowRight' || k === 'd') return ((r.right = down), true);
			return false;
		};
		const onDown = (e: KeyboardEvent) => {
			if (isTypingTarget(e.target)) return; // a/q/d are letters: leave them to the pseudo field
			const used = set(e.key, true);
			// While racing, swallow arrows/space/pageup-down so they don't scroll the page.
			if (used || (runningRef.current && NAV.has(e.key))) e.preventDefault();
		};
		const onUp = (e: KeyboardEvent) => { set(e.key, false); };
		window.addEventListener('keydown', onDown, { passive: false });
		window.addEventListener('keyup', onUp);
		return () => {
			window.removeEventListener('keydown', onDown);
			window.removeEventListener('keyup', onUp);
		};
	}, []);

	useEffect(() => {
		const ghosts = ghostsRef.current; // same Map for the component's life; read here, used in cleanup
		const onResize = () => resize();
		const onFs = () => requestAnimationFrame(resize); // re-measure after the fullscreen box applies
		window.addEventListener('resize', onResize);
		document.addEventListener('fullscreenchange', onFs);
		document.addEventListener('webkitfullscreenchange', onFs);
		return () => {
			document.removeEventListener('fullscreenchange', onFs);
			document.removeEventListener('webkitfullscreenchange', onFs);
			window.removeEventListener('resize', onResize);
			stop();
			raceRef.current?.leave();
			const g = g3Ref.current;
			if (g) {
				for (const id of [...ghosts.keys()]) removeGhost(id);
				g.trackGeom.dispose();
				g.trackMat.dispose();
				g.deco.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
				g.whiteMat.dispose();
				g.redMat.dispose();
				g.railMat.dispose();
				g.postMat.dispose();
				g.foliageMat.dispose();
				g.trunkMat.dispose();
				g.rockMat.dispose();
				g.skidGeom.dispose();
				g.skidMat.dispose();
				g.car.traverse((o) => {
					if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
				});
				g.disposables.forEach((d) => d.dispose());
				g.renderer.dispose();
				g3Ref.current = null;
			}
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Hold buttons: native touch listeners — React pointer handlers drop held touches on iOS.
	const holdLeft = useHoldButton(() => { keysRef.current.left = true; }, () => { keysRef.current.left = false; });
	const holdRight = useHoldButton(() => { keysRef.current.right = true; }, () => { keysRef.current.right = false; });

	return (
		<div className="dr-root">
			<style>{CSS}</style>

			<ModeToggle
				daily={mode === 'defi' && !lv.active}
				onFree={() => { leaveRace(); lv.exit(); setMode('libre'); setPhase('menu'); }}
				onDaily={() => { leaveRace(); lv.exit(); setMode('defi'); setPhase('menu'); }}
				showLevels
				levelsActive={lv.active}
				onLevels={() => { leaveRace(); armLevels(); }}
			/>

			{lv.active && (
				<p className="dr-leveltag">
					{lv.menu
						? 'Progression — boucle un tour pour valider, plus vite pour les étoiles'
						: `Niveau ${lv.level} · ${levelCfgRef.current?.diff.controls ?? 6} virages · boucle un tour`}
				</p>
			)}

			<div className="dr-boardwrap">
				<canvas ref={canvasRef} className="dr-canvas" role="img" aria-label="Drift" />
				<div ref={labelsRef} className="dr-labels" />

				{phase === 'racing' && (
					<>
						<div className="dr-hud">
							<span className="dr-cur chrono">{fmtMs(curMs)}</span>
							<span className="dr-best">Meilleur {fmtMs(bestMs)}</span>
							{!lv.active && <span className="dr-peers">👥 {Math.min(peerCount, MAX_PLAYERS)}/{MAX_PLAYERS}</span>}
							<span className="dr-peers">{lv.active ? `🎯 Niveau ${lv.level}` : `${mode === 'defi' ? '🏁 ' : ''}${DRIFT_DIFFS[diffKey].label}`}</span>
						</div>
						{wrongWay && <div className="dr-wrongway">⚠ Sens inverse</div>}
						{board.length > 0 && (
							<ol className="dr-leaderboard">
								{board.slice(0, MAX_PLAYERS).map((r) => (
									<li key={r.id}>{r.name} · {fmtMs(r.bestMs)}</li>
								))}
							</ol>
						)}
						<div className="dr-touch">
							<button className="dr-tbtn" ref={holdLeft} aria-label="Gauche">◀</button>
							<button className="dr-tbtn" ref={holdRight} aria-label="Droite">▶</button>
						</div>
					</>
				)}

				{webglError && <div className="dr-overlay"><div className="dr-card">3D indisponible (WebGL manquant).</div></div>}

				{/* Levels ready-gate: the track is built but the loop is paused until the player is ready. */}
				{levelReady && lv.playing && !webglError && (
					<div className="dr-overlay">
						<button className="dr-play" onClick={beginPlaying}>▶ Niveau {lv.level} — Commencer</button>
					</div>
				)}

				{lv.active && lv.menu && !webglError && (
					<LevelSelect
						progress={lv.progress}
						onPick={startLevel}
						title={`${Object.values(lv.progress.stars).reduce((a, b) => a + b, 0)} / ${driftLevels.count * 3} ⭐`}
						onClose={closeLevels}
					/>
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={driftLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={lv.won ? `Tour bouclé en ${fmtMs(bestMs)}` : 'Tour non terminé'}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}

				{phase === 'menu' && !lv.booting && !webglError && !lv.active && (
					<div className="dr-overlay">
						<div className="dr-card">
							{mode === 'libre' && (
								<div className="dr-modes" role="tablist" aria-label="Niveau">
									{withExpert(DIFF_ORDER, gameId).map((k) => (
										<button key={k} role="tab" aria-selected={diffKey === k} className={`dr-mode ${diffKey === k ? 'active' : ''}`} onClick={() => setDiffKey(k)}>{DRIFT_DIFFS[k].label}</button>
									))}
								</div>
							)}
							<div className="dr-modes" role="group" aria-label="Fantôme">
								<button className={`dr-mode ${showGhost ? 'active' : ''}`} onClick={toggleGhost} aria-pressed={showGhost}>
									👻 Fantôme de ton meilleur tour : {showGhost ? 'Activé' : 'Désactivé'}
								</button>
							</div>
							<p className="dr-modehint">{mode === 'defi' ? `Même circuit pour tous · ${dailyWeekdayLabel()} · niveau du jour · classement` : `Circuit aléatoire · ${DRIFT_DIFFS[diffKey].label} · plus dur = plus de virages`}</p>
							<div className="dr-cars" role="tablist" aria-label="Voiture">
								{CAR_KINDS.map((c) => (
									<button key={c.id} role="tab" aria-selected={kindId === c.id} className={`dr-carcard ${kindId === c.id ? 'active' : ''}`} onClick={() => setKindId(c.id)}>
										<CarSvg kind={c.id} />
										<span className="dr-carname">{c.label}</span>
										<div className="dr-gauges">
											{([['Vit', c.stats.speed], ['Acc', c.stats.accel], ['Drift', c.stats.drift]] as const).map(([lab, val]) => (
												<div key={lab} className="dr-gauge">
													<span className="dr-glabel">{lab}</span>
													<span className="dr-bars">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= val ? 'on' : ''} />)}</span>
												</div>
											))}
										</div>
									</button>
								))}
							</div>
							<input
								className="dr-name"
								value={name}
								maxLength={20}
								placeholder="Ton pseudo"
								onChange={(e) => setName(e.target.value)}
							/>
							<button className="dr-play" onClick={() => play(mode)}>▶ Jouer</button>
							{status && <p className="dr-status">{status}</p>}
							{!multiplayerAvailable() && <p className="dr-status">Multijoueur non configuré — tu joueras en solo.</p>}
						</div>
					</div>
				)}
			</div>

			{phase === 'racing' && !lv.done && (
				<div className="dr-actions">
					<button className="dr-restart" onClick={reset}>↺ Recommencer</button>
					{lv.active ? (
						<button className="dr-quit" onClick={() => { stop(); lv.backToMenu(); }}>🗺 Carte</button>
					) : (
						<button className="dr-quit" onClick={quit}>Quitter</button>
					)}
				</div>
			)}

			{mode === 'defi' && !lv.active && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={bestMs ?? undefined} format={fmtMs} />
			)}

			<p className="dr-help">
				<strong>Tourne</strong> avec les flèches / Q-D (ou les deux gros boutons) — l'accélération et le drift
				sont automatiques. <strong>Maintiens</strong> le braquage en vitesse pour partir en drift. Jusqu'à
				{` ${MAX_PLAYERS}`} pilotes par course&nbsp;: tu vois leurs fantômes et leur meilleur tour en direct.
			</p>
		</div>
	);
}

/* ---------- Styles ---------- */

const CSS = `
.dr-root { --dr-accent: var(--accent-regular); width: 100%; max-width: 640px; margin-inline: auto; color: var(--gray-0); font-family: var(--font-body); }
.dr-boardwrap { position: relative; width: 100%; aspect-ratio: 16 / 10; margin-inline: auto; }
.dr-canvas {
  width: 100%; height: 100%; display: block; background: #0d1117;
  border: 1px solid var(--gray-800); border-radius: 12px;
  touch-action: none; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none;
}
/* Site global fullscreen → the track fills the screen; controls stay overlaid. */
.game-page.gf-full .dr-root { max-width: none; width: 100%; height: 100%; display: flex; flex-direction: column; }
/* min-height:0 or the canvas' intrinsic height becomes a floor flex:1 cannot shrink past,
   and the board overflows the screen in landscape. */
.game-page.gf-full .dr-boardwrap { flex: 1; min-height: 0; aspect-ratio: auto; }
.game-page.gf-full .dr-canvas { border-radius: 0; border: none; }
.game-page.gf-full .dr-help { display: none; }
.game-page.gf-full .dr-leaderboard { top: 54px; }
.dr-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.dr-label {
  position: absolute; transform: translate(-50%, -100%); white-space: nowrap;
  font-size: 11px; font-weight: 700; color: #fff; background: rgba(0,0,0,0.55);
  padding: 1px 6px; border-radius: 999px;
}
.dr-hud { position: absolute; top: 8px; left: 8px; display: flex; gap: 6px; flex-wrap: wrap; font-weight: 700; font-size: 12.5px; }
.dr-cur { background: var(--dr-accent); color: var(--accent-text-over); border-radius: 999px; padding: 4px 10px; font-variant-numeric: tabular-nums; }
.dr-best, .dr-peers { background: rgba(0,0,0,0.55); color: #fff; border-radius: 999px; padding: 4px 10px; font-variant-numeric: tabular-nums; }
.dr-wrongway { position: absolute; top: 38%; left: 50%; transform: translateX(-50%); background: rgba(220,40,40,0.82); color: #fff; font-weight: 800; font-size: 15px; padding: 7px 16px; border-radius: 999px; letter-spacing: 0.3px; pointer-events: none; }
.dr-leaderboard { position: absolute; top: 8px; right: 8px; margin: 0; padding: 6px 10px 6px 26px; list-style: decimal; background: rgba(0,0,0,0.55); color: #fff; border-radius: 10px; font-size: 12px; font-variant-numeric: tabular-nums; }
.dr-touch { position: absolute; bottom: 12px; left: 12px; right: 12px; display: flex; justify-content: space-between; pointer-events: none; }
.dr-tbtn { pointer-events: auto; width: 96px; height: 96px; border-radius: 24px; border: none; background: rgba(255,255,255,0.22); color: #fff; font-weight: 800; font-size: 34px; cursor: pointer; -webkit-tap-highlight-color: transparent; user-select: none; touch-action: none; }
.dr-tbtn:active { background: rgba(255,255,255,0.4); }
.dr-actions { display: flex; gap: 10px; justify-content: center; margin-top: 0.7rem; }
.dr-restart, .dr-quit { border: 1.5px solid var(--gray-700); background: var(--gray-900); color: var(--gray-0); font: inherit; font-weight: 600; font-size: 13px; border-radius: 999px; padding: 8px 18px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.dr-restart { background: var(--dr-accent); color: var(--accent-text-over); border-color: transparent; }

.dr-overlay { position: absolute; inset: 0; z-index: 2; display: flex; align-items: center; justify-content: center; background: rgba(6,8,16,0.5); backdrop-filter: blur(2px); border-radius: 12px; }
.dr-card { background: var(--gray-999); border: 2px solid var(--dr-accent); border-radius: 18px; padding: 22px 26px; text-align: center; box-shadow: var(--shadow-lg); max-width: 340px; }
.dr-card h2 { font-family: var(--font-brand); font-weight: 600; font-size: 24px; margin: 0 0 6px; }
.dr-sub { color: var(--gray-300); font-size: 13px; margin: 0 0 14px; line-height: 1.5; }
.dr-modes { display: flex; gap: 6px; justify-content: center; margin-bottom: 6px; }
.dr-mode { border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300); font: inherit; font-weight: 600; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer; }
.dr-mode.active { background: var(--dr-accent); color: var(--accent-text-over); border-color: transparent; }
.dr-modehint { color: var(--gray-300); font-size: 11.5px; margin: 0 0 10px; }
.dr-cars { display: flex; gap: 8px; justify-content: center; margin-bottom: 12px; }
.dr-carcard { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; border: 1.5px solid var(--gray-700); background: transparent; border-radius: 12px; padding: 8px 6px; cursor: pointer; color: var(--gray-0); }
.dr-carcard.active { border-color: var(--dr-accent); background: var(--accent-overlay, rgba(118,17,166,0.12)); }
.dr-carname { font-weight: 700; font-size: 12px; }
.dr-gauges { display: flex; flex-direction: column; gap: 2px; width: 100%; }
.dr-gauge { display: flex; align-items: center; gap: 4px; font-size: 9px; color: var(--gray-300); }
.dr-glabel { width: 26px; text-align: left; }
.dr-bars { display: flex; gap: 1.5px; flex: 1; }
.dr-bars i { flex: 1; height: 5px; border-radius: 1px; background: var(--gray-700); }
.dr-bars i.on { background: var(--dr-accent); }
.dr-card { max-width: 380px; }
.dr-name { width: 100%; box-sizing: border-box; border: 1.5px solid var(--gray-700); background: var(--gray-900); color: var(--gray-0); font: inherit; border-radius: 999px; padding: 9px 16px; margin-bottom: 10px; text-align: center; }
.dr-play { border: none; background: var(--dr-accent); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 16px; border-radius: 999px; padding: 12px 28px; cursor: pointer; }
.dr-status { color: var(--gray-300); font-size: 12px; margin: 10px 0 0; }
.dr-help { max-width: 460px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.55; margin: 1rem auto 0; }
.dr-leveltag { text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500; margin: -0.25rem 0 0.75rem; }
/* Levels grid overlay: scrollable over the (still mounted) canvas. */
`;
