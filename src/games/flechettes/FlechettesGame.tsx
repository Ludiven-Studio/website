import { useState, useEffect, useRef, useCallback } from 'react';
import {
	dartScore, applyThrow, sweep, encodeScore, DIFFS, SECTOR_ORDER, RINGS, START_SCORE,
	type Hit,
} from './engine';
import { trackGame } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { formatScore, fmtCentis } from '../../lib/scoreFormat';
import { DAILY_LB } from '../../data/dailyLb';
import { dailyWeekdayLabel, loadDailyRun, saveDailyRun } from '../../lib/leaderboard';
import { drawDaily, useDailyLeft } from '../../lib/modePick';
import { store, storedNumber } from '../../lib/stored';
import { restore } from '../../lib/savedState';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ModeToggle from '../../components/ModeToggle';
import Celebration, { useCelebration } from '../../components/Celebration';
import { useLevels } from '../../lib/useLevels';
import { diffKeys } from '../../lib/difficulty';
import { flechettesLevels } from './levels';

/* =====================================================
   FLÉCHETTES — React island (2D canvas), mode 501.
   Visée en deux temps : bloque le balayage X (horizontal) puis Y (vertical). Fin sur un double.
   Score : nombre de fléchettes, le chrono départage. Moteur pur/testé dans ./engine.
   ===================================================== */

type Status = 'waiting' | 'aiming' | 'won';
type AimPhase = 'x' | 'y'; // aim horizontally first, then vertically
const DIFF_ORDER = ['facile', 'moyen', 'difficile'] as const;
const LOCK_GUARD_MS = 90; // ignore a second tap this soon after a phase starts (accidental double-lock)
const perfNow = () => (typeof performance !== 'undefined' ? performance.now() : 0);

/** What to aim for to finish 501 on a double (null = not directly finishable). */
const checkout = (rem: number): string | null =>
	rem === 50 ? 'Bullseye (50)' : rem <= 40 && rem % 2 === 0 ? `Double ${rem / 2}` : null;
const fmtTime = (s: number) => fmtCentis(Math.round(s * 100));

interface DailyState { best?: number; tries: number; }
interface Dart { x: number; y: number; ring: string; value: number; }
const TURN = 3; // darts per turn (volée)

const ringLabel = (h: Hit): string =>
	h.ring === 'bullseye' ? 'Bullseye 50' : h.ring === 'bull' ? 'Bull 25' :
	h.ring === 'triple' ? `Triple ${h.sector} (${h.value})` : h.ring === 'double' ? `Double ${h.sector} (${h.value})` :
	h.ring === 'single' ? `${h.sector}` : 'Raté';

export default function FlechettesGame({ gameId }: { gameId: string }) {
	const [diffKey, setDiffKey] = useState<keyof typeof DIFFS>('facile');
	const [status, setStatus] = useState<Status>('aiming');
	const [remaining, setRemaining] = useState(START_SCORE);
	const [darts, setDarts] = useState(0);
	const [turn, setTurn] = useState(0); // darts thrown in the current volley (0..3)
	const [lastTxt, setLastTxt] = useState('');
	const [elapsed, setElapsed] = useState(0);
	const [best, setBest] = useState<number | null>(null);
	const [flash, setFlash] = useState('');
	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	useDailyLeft(setDailyLoading);
	const [aimPhase, setAimPhase] = useState<AimPhase>('x');
	const [points, setPoints] = useState(0); // levels: total cashed so far

	const lv = useLevels(gameId, flechettesLevels);
	const levelsRef = useRef(false); // true while a levels run is live
	const targetRef = useRef(0); // levels: points needed to clear
	const levelThrowsRef = useRef(0); // levels: darts allowed in the run
	const pointsRef = useRef(0); // levels: total cashed

	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const wrapRef = useRef<HTMLDivElement | null>(null);
	const sizeRef = useRef(360); // css px (square)
	const aimPhaseRef = useRef<AimPhase>('x');
	const lockedXRef = useRef(0); // X chosen in phase 1, awaiting the Y sweep
	const statusRef = useRef<Status>('aiming');
	const remainingRef = useRef(START_SCORE);
	const dartsRef = useRef<Dart[]>([]); // darts of the CURRENT volley (max 3, cleared each new turn)
	const throwsRef = useRef(0); // total darts thrown
	const dartIdxRef = useRef(0);
	const phaseStartRef = useRef(0); // perf.now when the current sweep (x or y) began
	const clearTimerRef = useRef<number | null>(null); // auto-clears the volley 3s after the 3rd dart
	const startRef = useRef(0); // chrono start (epoch ms)
	const finishedRef = useRef(false);
	const rafRef = useRef<number | null>(null);
	const seedRef = useRef(0);
	const diffRef = useRef(DIFFS.facile);
	const dailyRef = useRef<{ seed: number; diffIndex: number } | null>(null);
	const bestRef = useRef<number | null>(null);
	const triesRef = useRef(0);

	const { celebrating } = useCelebration(status === 'won');
	const setStat = (s: Status) => { statusRef.current = s; setStatus(s); };
	const freeBestKey = (k: string) => `ludiven-flechettes-best-${k}`;

	const lay = useCallback((key: keyof typeof DIFFS, seed: number) => {
		if (clearTimerRef.current) { clearTimeout(clearTimerRef.current); clearTimerRef.current = null; }
		levelsRef.current = false; // free/daily wipe any levels run
		pointsRef.current = 0;
		targetRef.current = 0;
		levelThrowsRef.current = 0;
		setPoints(0);
		seedRef.current = seed;
		diffRef.current = DIFFS[key];
		remainingRef.current = START_SCORE;
		dartsRef.current = [];
		throwsRef.current = 0;
		dartIdxRef.current = 0;
		phaseStartRef.current = perfNow();
		aimPhaseRef.current = 'x';
		lockedXRef.current = 0;
		startRef.current = 0;
		finishedRef.current = false;
		setRemaining(START_SCORE);
		setDarts(0);
		setTurn(0);
		setLastTxt('');
		setElapsed(0);
		setFlash('');
		setAimPhase('x');
		setStat('aiming');
	}, []);

	const newFree = useCallback((key: keyof typeof DIFFS) => {
		setDaily(false);
		setDiffKey(key);
		const stored = storedNumber(freeBestKey(key));
		bestRef.current = stored; // seed the ref so win() keeps the real record, not just this session's
		setBest(stored);
		lay(key, (Math.random() * 2 ** 31) >>> 0);
	}, [lay]);

	const startDaily = useCallback(async () => {
		setDaily(true);
		setDailyLoading(true);
		// The board left behind is not the daily: it stops and takes no shot while the draw loads.
		setStat('waiting');
		const run = loadDailyRun(gameId);
		const { seed, diffIndex } = run?.seed != null ? { seed: run.seed, diffIndex: run.diffIndex ?? 0 } : await drawDaily(gameId);
		dailyRef.current = { seed, diffIndex };
		const key = DIFF_ORDER[diffIndex] ?? 'facile';
		setDiffKey(key);
		const st = restore<DailyState>(run?.state, { tries: 0 }, (s) => s.best == null || Number.isFinite(s.best));
		triesRef.current = st.tries ?? 0;
		bestRef.current = st.best ?? null;
		setBest(st.best ?? null);
		lay(key, seed);
		setDailyLoading(false);
	}, [gameId, lay]);

	/* Levels: a fixed run of N throws; cash each dart's board value; clear at target. */
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		lay('facile', cfg.seed); // resets the board (also wipes levels state)
		levelsRef.current = true;
		targetRef.current = cfg.target;
		levelThrowsRef.current = cfg.throws;
		pointsRef.current = 0;
		setPoints(0);
		diffRef.current = cfg.diff; // custom aim-sweep speed for the level
	}, [lv, lay]);

	const armLevels = useCallback(() => {
		setDaily(false);
		lv.enter();
	}, [lv]);
	const closeLevels = useCallback(() => {
		if (!lv.close()) newFree(diffKey);
	}, [lv, newFree, diffKey]);

	// Levels is the default landing: resume at the next unlocked level (grid once all cleared).
	// A ?defi / ?mode=daily deep link opens the daily instead — skip auto-resume then.
	useEffect(() => {
		const params = new URLSearchParams(location.search);
		if (params.has('defi') || params.get('mode') === 'defi' || params.get('mode') === 'daily') return;
		void lv.resume().then((next) => { if (next != null) startLevel(next); });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const win = useCallback(() => {
		finishedRef.current = true;
		const timeSec = (Date.now() - startRef.current) / 1000;
		const score = encodeScore(throwsRef.current, timeSec);
		setElapsed(timeSec);
		setStat('won');
		trackGame(gameId, 'game_won', { darts: dartsRef.current.length });
		const nb = bestRef.current == null ? score : Math.min(bestRef.current, score);
		bestRef.current = nb;
		setBest(nb);
		if (daily) {
			triesRef.current += 1;
			saveDailyRun(gameId, { startedAt: startRef.current, done: true, seed: dailyRef.current?.seed, diffIndex: dailyRef.current?.diffIndex, state: { best: nb, tries: triesRef.current } satisfies DailyState });
		} else {
			store(freeBestKey(diffKey), nb);
		}
	}, [daily, diffKey, gameId]);

	/* ---------- Throw a dart at the two locked coords ---------- */
	const fire = useCallback((x: number, y: number) => {
		if (clearTimerRef.current) { clearTimeout(clearTimerRef.current); clearTimerRef.current = null; } // a throw cancels the pending auto-clear
		const hit = dartScore(x, y);
		if (dartsRef.current.length >= TURN) dartsRef.current = []; // new volley → retrieve the previous 3
		dartsRef.current.push({ x, y, ring: hit.ring, value: hit.value });
		throwsRef.current += 1;
		dartIdxRef.current += 1; // next dart gets a fresh sweep
		setDarts(throwsRef.current);
		setTurn(dartsRef.current.length);
		setLastTxt(ringLabel(hit));
		if (startRef.current === 0) {
			startRef.current = Date.now();
			trackGame(gameId, 'game_started');
			if (daily) saveDailyRun(gameId, { startedAt: startRef.current, done: false, seed: dailyRef.current?.seed, diffIndex: dailyRef.current?.diffIndex, state: { best: bestRef.current ?? undefined, tries: triesRef.current } satisfies DailyState });
		}
		// Levels mode: cash the dart's board value; the run ends after N throws.
		if (levelsRef.current) {
			const total = pointsRef.current + hit.value;
			pointsRef.current = total;
			setPoints(total);
			// next dart's sweep + reset the aim to horizontal
			aimPhaseRef.current = 'x';
			lockedXRef.current = 0;
			phaseStartRef.current = perfNow();
			setAimPhase('x');
			if (throwsRef.current >= levelThrowsRef.current) {
				finishedRef.current = true;
				setElapsed((Date.now() - startRef.current) / 1000);
				lv.finish({ won: total >= targetRef.current, score: total, raw: { throws: throwsRef.current } });
			}
			return;
		}
		const res = applyThrow(remainingRef.current, hit);
		if (res.bust) { setFlash(remainingRef.current - hit.value < 0 || (remainingRef.current - hit.value) === 1 ? 'Dépassé !' : 'Raté le double !'); setTimeout(() => setFlash(''), 900); }
		remainingRef.current = res.remaining;
		setRemaining(res.remaining);
		// back to the horizontal sweep for the next dart
		aimPhaseRef.current = 'x';
		lockedXRef.current = 0;
		phaseStartRef.current = perfNow();
		setAimPhase('x');
		if (res.finished) win();
		else if (dartsRef.current.length >= TURN && !finishedRef.current) {
			clearTimerRef.current = window.setTimeout(() => { dartsRef.current = []; setTurn(0); clearTimerRef.current = null; }, 3000);
		}
	}, [daily, gameId, win, lv]);

	/* ---------- Two-step aim: 1st tap locks X (horizontal sweep), 2nd locks Y (vertical) ---------- */
	useEffect(() => {
		const cv = canvasRef.current;
		if (!cv) return;
		const lock = () => {
			if (statusRef.current !== 'aiming') return;
			if (levelsRef.current && finishedRef.current) return; // levels run over — wait for the outcome card
			const now = perfNow();
			const dt = now - phaseStartRef.current;
			if (dt < LOCK_GUARD_MS) return; // guard against an accidental instant second tap
			if (aimPhaseRef.current === 'x') {
				lockedXRef.current = sweep(seedRef.current, dartIdxRef.current, 0, diffRef.current, dt);
				aimPhaseRef.current = 'y';
				phaseStartRef.current = now;
				setAimPhase('y');
			} else {
				const y = sweep(seedRef.current, dartIdxRef.current, 1, diffRef.current, dt);
				fire(lockedXRef.current, y);
			}
		};
		const onDown = (e: PointerEvent) => { e.preventDefault(); lock(); };
		const onKey = (e: KeyboardEvent) => { if (isTypingTarget(e.target)) return; if ((e.code === 'Space' || e.key === ' ') && !e.repeat) { e.preventDefault(); lock(); } };
		cv.addEventListener('pointerdown', onDown);
		window.addEventListener('keydown', onKey);
		return () => {
			if (clearTimerRef.current) { clearTimeout(clearTimerRef.current); clearTimerRef.current = null; }
			cv.removeEventListener('pointerdown', onDown);
			window.removeEventListener('keydown', onKey);
		};
	}, [fire]);

	/* ---------- Resize (square) ---------- */
	useEffect(() => {
		const cv = canvasRef.current, wrap = wrapRef.current;
		if (!cv || !wrap) return;
		const resize = () => {
			const s = Math.min(wrap.clientWidth, 470);
			sizeRef.current = s;
			const dpr = window.devicePixelRatio || 1;
			cv.style.width = `${s}px`;
			cv.style.height = `${s}px`;
			cv.width = Math.round(s * dpr);
			cv.height = Math.round(s * dpr);
			const ctx = cv.getContext('2d');
			if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};
		resize();
		const ro = new ResizeObserver(resize);
		ro.observe(wrap);
		return () => ro.disconnect();
	}, []);

	/* ---------- Render loop ---------- */
	useEffect(() => {
		const cv = canvasRef.current;
		if (!cv) return;
		const ctx = cv.getContext('2d')!;
		const { R_BULLSEYE, R_BULL, R_TRIPLE_IN, R_TRIPLE_OUT, R_DOUBLE_IN } = RINGS;

		const wedge = (cx: number, cy: number, rIn: number, rOut: number, a0: number, a1: number, fill: string) => {
			ctx.beginPath();
			ctx.arc(cx, cy, rOut, a0, a1);
			ctx.arc(cx, cy, rIn, a1, a0, true);
			ctx.closePath();
			ctx.fillStyle = fill;
			ctx.fill();
		};

		const drawBoard = (cx: number, cy: number, R: number) => {
			ctx.fillStyle = '#161616'; ctx.beginPath(); ctx.arc(cx, cy, R * 1.08, 0, Math.PI * 2); ctx.fill(); // rim
			for (let k = 0; k < 20; k++) {
				const tc = k * Math.PI / 10; // board angle (clockwise from top)
				const a0 = tc - Math.PI / 20 - Math.PI / 2, a1 = tc + Math.PI / 20 - Math.PI / 2;
				const single = k % 2 ? '#e9e0c8' : '#2a2a26';
				const ring = k % 2 ? '#d23b32' : '#1f9e57';
				wedge(cx, cy, R_BULL * R, R_TRIPLE_IN * R, a0, a1, single);
				wedge(cx, cy, R_TRIPLE_IN * R, R_TRIPLE_OUT * R, a0, a1, ring);
				wedge(cx, cy, R_TRIPLE_OUT * R, R_DOUBLE_IN * R, a0, a1, single);
				wedge(cx, cy, R_DOUBLE_IN * R, R, a0, a1, ring);
			}
			ctx.fillStyle = '#1f9e57'; ctx.beginPath(); ctx.arc(cx, cy, R_BULL * R, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = '#d23b32'; ctx.beginPath(); ctx.arc(cx, cy, R_BULLSEYE * R, 0, Math.PI * 2); ctx.fill();
			// numbers
			ctx.fillStyle = '#f4f4f2'; ctx.font = `${Math.round(R * 0.11)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
			for (let k = 0; k < 20; k++) {
				const tc = k * Math.PI / 10;
				const nx = cx + Math.sin(tc) * R * 1.05, ny = cy - Math.cos(tc) * R * 1.05; // on the rim, past the doubles
				ctx.fillText(String(SECTOR_ORDER[k]), nx, ny);
			}
		};

		const frame = () => {
			const S = sizeRef.current, cx = S / 2, cy = S / 2, R = S * 0.42;
			ctx.clearRect(0, 0, S, S);
			drawBoard(cx, cy, R);
			// landed darts of the current volley — the dart points at you, so you see its
			// flights (4 fins forming an X) from behind, with the barrel end in the middle.
			for (const d of dartsRef.current) {
				const px = cx + d.x * R, py = cy + d.y * R, rF = R * 0.055;
				ctx.save();
				ctx.translate(px, py);
				for (let k = 0; k < 4; k++) {
					const a = k * Math.PI / 2 + Math.PI / 4; // diagonal fins
					ctx.fillStyle = k % 2 ? '#e34b4b' : '#f4f4f2';
					ctx.beginPath();
					ctx.moveTo(0, 0);
					ctx.lineTo(Math.cos(a - 0.34) * rF, Math.sin(a - 0.34) * rF);
					ctx.lineTo(Math.cos(a) * rF * 1.35, Math.sin(a) * rF * 1.35);
					ctx.lineTo(Math.cos(a + 0.34) * rF, Math.sin(a + 0.34) * rF);
					ctx.closePath();
					ctx.fill();
				}
				ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.5;
				for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * rF * 1.35, Math.sin(a) * rF * 1.35); ctx.stroke(); }
				ctx.fillStyle = '#9aa1a8'; ctx.beginPath(); ctx.arc(0, 0, rF * 0.32, 0, Math.PI * 2); ctx.fill(); // barrel end
				ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(0, 0, rF * 0.15, 0, Math.PI * 2); ctx.fill();
				ctx.restore();
			}
			// two-step aim: a horizontal sweep, then a vertical one — lines clipped to the board disc
			if (statusRef.current === 'aiming' && !finishedRef.current) {
				const now = (typeof performance !== 'undefined' ? performance.now() : 0);
				const dt = now - phaseStartRef.current;
				// chord of the board disc at normalised offset n (clamped so an off-rim sweep still draws)
				const vLine = (nx: number, color: string, lw: number) => {
					const c = Math.max(-1, Math.min(1, nx));
					const half = Math.sqrt(Math.max(0, 1 - c * c)) * R, x = cx + c * R;
					ctx.strokeStyle = color; ctx.lineWidth = lw;
					ctx.beginPath(); ctx.moveTo(x, cy - half); ctx.lineTo(x, cy + half); ctx.stroke();
				};
				const hLine = (ny: number, color: string, lw: number) => {
					const c = Math.max(-1, Math.min(1, ny));
					const half = Math.sqrt(Math.max(0, 1 - c * c)) * R, y = cy + c * R;
					ctx.strokeStyle = color; ctx.lineWidth = lw;
					ctx.beginPath(); ctx.moveTo(cx - half, y); ctx.lineTo(cx + half, y); ctx.stroke();
				};
				if (aimPhaseRef.current === 'x') {
					const sx = sweep(seedRef.current, dartIdxRef.current, 0, diffRef.current, dt);
					const off = Math.abs(sx) >= 1; // past the rim → this would miss
					vLine(sx, 'rgba(0,0,0,0.55)', 5.5); // dark underlay for contrast on the busy board
					vLine(sx, off ? '#ff6b52' : '#ffffff', 2.6);
					ctx.fillStyle = off ? '#ff6b52' : '#ff3b30'; // arrow caps track the sweep past the rim
					const ax = cx + Math.max(-1.06, Math.min(1.06, sx)) * R;
					ctx.beginPath(); ctx.moveTo(ax - 7, cy - R * 1.06); ctx.lineTo(ax + 7, cy - R * 1.06); ctx.lineTo(ax, cy - R * 0.92); ctx.closePath(); ctx.fill();
					ctx.beginPath(); ctx.moveTo(ax - 7, cy + R * 1.06); ctx.lineTo(ax + 7, cy + R * 1.06); ctx.lineTo(ax, cy + R * 0.92); ctx.closePath(); ctx.fill();
				} else {
					vLine(lockedXRef.current, 'rgba(0,0,0,0.45)', 4.5); // X locked in
					vLine(lockedXRef.current, '#7ac8ff', 2.6);
					const sy = sweep(seedRef.current, dartIdxRef.current, 1, diffRef.current, dt);
					const miss = Math.hypot(lockedXRef.current, sy) >= 1; // off the scoring disc
					hLine(sy, 'rgba(0,0,0,0.55)', 5.5);
					hLine(sy, miss ? '#ff6b52' : '#ffffff', 2.6);
					const px = cx + lockedXRef.current * R, py = cy + Math.max(-1.06, Math.min(1.06, sy)) * R, rr = R * 0.055;
					ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.stroke();
					ctx.strokeStyle = miss ? '#ff6b52' : '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.stroke();
					ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fill();
				}
			}
			if (startRef.current && !finishedRef.current) setElapsed((Date.now() - startRef.current) / 1000);
			rafRef.current = requestAnimationFrame(frame);
		};
		rafRef.current = requestAnimationFrame(frame);
		return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
	}, []);

	useEffect(() => { newFree('facile'); }, [newFree]);

	const bestLabel = best == null ? '—' : formatScore(DAILY_LB.flechettes.fmt, best);

	return (
		<div className="da-root">
			<style>{CSS}</style>

			<ModeToggle
				daily={daily}
				onFree={() => { if (lv.active) { lv.exit(); newFree(diffKey); } else if (daily) newFree(diffKey); }}
				onDaily={() => { lv.exit(); startDaily(); }}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			{lv.active ? (
				<div className="da-daily-tag">
					{lv.menu
						? 'Progression — réussis un niveau pour débloquer le suivant'
						: `Niveau ${lv.level} · lancer ${Math.min(darts + 1, levelThrowsRef.current)}/${levelThrowsRef.current} · objectif ${targetRef.current} pts`}
				</div>
			) : daily ? (
				<div className="da-daily-tag">
					{dailyLoading ? 'Préparation du défi…' : `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label} · 501`}
				</div>
			) : (
				<div className="da-bar">
					<div className="da-pills" role="tablist" aria-label="Difficulté">
						{diffKeys(DIFFS, gameId).map((k) => (
							<button key={k} role="tab" aria-selected={diffKey === k} className={`da-pill ${diffKey === k ? 'active' : ''}`} onClick={() => newFree(k)}>
								{DIFFS[k].label}
							</button>
						))}
					</div>
					<button className="da-act" onClick={() => newFree(diffKey)}>↻ Nouvelle manche</button>
				</div>
			)}

			<div className="da-stats">
				{lv.active ? (
					<>
						<span className="da-rem">{points}</span>
						<span className="da-stat">🎯 {targetRef.current} pts</span>
						<span className="da-stat">{darts}/{levelThrowsRef.current} fléch.</span>
					</>
				) : (
					<>
						<span className="da-rem">{remaining}</span>
						<span className="da-stat">🎯 Volée {Math.min(turn, TURN)}/{TURN}</span>
						<span className="da-stat">{darts} fléch.</span>
						<span className="da-stat">⏱ <span className="chrono">{fmtTime(elapsed)}</span></span>
					</>
				)}
			</div>
			<div className="da-last">{flash ? <span className="da-flash">{flash}</span> : lastTxt}</div>
			{status === 'aiming' && !(lv.active && !lv.playing) && (
				<div className={`da-aimhint ${aimPhase === 'y' ? 'step2' : ''}`}>
					{aimPhase === 'x'
						? <>① Tape pour bloquer la visée <strong>horizontale&nbsp;↔</strong></>
						: <>② Tape pour bloquer la visée <strong>verticale&nbsp;↕</strong></>}
				</div>
			)}
			{status === 'aiming' && !lv.active && remaining <= 50 && (
				<div className="da-checkout">
					{checkout(remaining)
						? <>À finir : <strong>{checkout(remaining)}</strong></>
						: <>Pas finissable d'un coup : vise un simple pour laisser un <strong>double pair ≤ 40</strong>.</>}
				</div>
			)}

			<div className="da-playwrap" ref={wrapRef}>
				{celebrating && !lv.active && <Celebration />}
				<canvas ref={canvasRef} className="da-canvas" />
				{status === 'won' && !lv.active && (
					<div className="da-overlay">
						<div className="da-overlay-card">
							🎉 501 fini en <strong>{darts} fléchettes</strong> · {fmtTime(elapsed)}
							<button className="da-replay" onClick={() => (daily ? lay(diffKey, dailyRef.current!.seed) : newFree(diffKey))}>
								{daily ? 'Rejouer le défi' : 'Nouvelle manche'}
							</button>
						</div>
					</div>
				)}
				{lv.menu && <LevelSelect progress={lv.progress} onPick={startLevel} onClose={closeLevels} />}
				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={flechettesLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={`${points} pts · objectif ${targetRef.current}`}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}
			</div>

			<p className="da-help">
				{lv.active
					? <><strong>Niveaux :</strong> {levelThrowsRef.current || flechettesLevels.config(1).throws} lancers pour atteindre l'objectif en points. Chaque fléchette rapporte la valeur touchée (double ×2, triple ×3, bull 25, centre 50). Vise haut pour décrocher 2 et 3 <strong>★</strong>.</>
					: <><strong>Deux visées :</strong> tape une 1<sup>re</sup> fois pour bloquer le balayage <strong>horizontal&nbsp;↔</strong>, puis une 2<sup>e</sup> pour le balayage <strong>vertical&nbsp;↕</strong> — la fléchette part au croisement (Espace au clavier). Pars de 501 et tombe pile à 0 sur un <strong>double</strong>. {daily ? 'Le chrono départage les ex æquo.' : `Record : ${bestLabel}.`}</>}
			</p>

			{daily && !lv.active && <LeaderboardCorner
				key={`lb-${best ?? 0}`}
				game={`${gameId}-t`}
				metric="time"
				submitValue={status === 'won' && best != null ? best : undefined}
				format={(v) => formatScore(DAILY_LB.flechettes.fmt, v)}
				actions
			/>}
			{!daily && !lv.active && <LeaderboardCorner game={`${gameId}-t`} metric="time" format={(v) => formatScore(DAILY_LB.flechettes.fmt, v)} />}
		</div>
	);
}

const CSS = `
.da-root { --da-accent: var(--accent-regular); width: 100%; max-width: 460px; margin-inline: auto; color: var(--gray-0); font-family: var(--font-body); display: flex; flex-direction: column; align-items: center; }
.da-daily-tag { text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500; margin-bottom: 0.75rem; }
.da-bar { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.6rem; }
.da-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.da-pill { border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300); font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer; transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition); }
.da-pill.active { background: var(--da-accent); color: var(--accent-text-over); border-color: var(--da-accent); }
.da-act { border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300); font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer; }
.da-act:hover { background: var(--gray-800); border-color: var(--da-accent); color: var(--link-color); }
.da-stats { display: flex; gap: 0.6rem; align-items: center; margin-bottom: 0.2rem; }
.da-rem { font-weight: 900; font-size: 30px; color: var(--link-color); font-variant-numeric: tabular-nums; }
.da-stat { background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 5px 12px; font-weight: 700; font-size: 13px; font-variant-numeric: tabular-nums; }
.da-last { min-height: 18px; font-size: 13px; font-weight: 600; color: var(--gray-300); margin-bottom: 0.5rem; }
.da-flash { color: #fff; background: #d9534f; border-radius: 999px; padding: 3px 12px; }
.da-aimhint { font-size: 13px; font-weight: 600; color: var(--gray-0); background: var(--gray-900); border: 1.5px solid var(--gray-700); border-radius: 999px; padding: 4px 14px; margin-bottom: 0.5rem; }
.da-aimhint strong { color: var(--link-color); }
.da-aimhint.step2 { border-color: var(--da-accent); }
.da-checkout { font-size: 12.5px; color: var(--gray-300); background: var(--accent-overlay); border: 1px solid var(--gray-800); border-radius: 999px; padding: 4px 12px; margin-bottom: 0.5rem; }
.da-checkout strong { color: var(--link-color); }
.da-playwrap { width: 100%; position: relative; display: flex; justify-content: center; padding: 22px 0; border-radius: 16px; background: #2a1a0e url('/assets/jeux/flechettes/wall.jpg') center/cover; box-shadow: inset 0 0 44px rgba(0,0,0,0.45); }
.da-canvas { display: block; border-radius: 50%; box-shadow: var(--shadow-md); touch-action: none; cursor: pointer; background: #161616; }
.da-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
.da-overlay-card { background: var(--gray-999); border: 2px solid var(--da-accent); border-radius: 16px; padding: 18px 26px; box-shadow: var(--shadow-lg); color: var(--gray-0); text-align: center; font-size: 16px; display: flex; flex-direction: column; gap: 12px; align-items: center; }
.da-overlay-card strong { color: var(--link-color); }
.da-replay { border: none; background: var(--da-accent); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 24px; cursor: pointer; }
.da-help { max-width: 420px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin-top: 1rem; }
`;
