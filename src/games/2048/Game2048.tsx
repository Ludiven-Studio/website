import { useState, useEffect, useRef, useCallback } from 'react';
import {
	DIFFS,
	DIFF_ORDER,
	makeStream,
	createBoard,
	planMove,
	spawnTile,
	isGameOver,
	hasWon,
	type Dir,
	type Board,
	type State,
	type DiffKey,
} from './engine';
import { mulberry32 } from '../prng';
import { trackGame } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { dailyWeekdayLabel, loadDailyRun, saveDailyRun } from '../../lib/leaderboard';
import { drawDaily, useDailyLeft } from '../../lib/modePick';
import { restore } from '../../lib/savedState';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import DailyDone from '../../components/DailyDone';
import ModeToggle from '../../components/ModeToggle';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import { useLevels } from '../../lib/useLevels';
import { twentyFortyEightLevels, levelSize } from './levels';
import Celebration, { useCelebration } from '../../components/Celebration';

/* =====================================================
   2048 — turn-based React island (no rAF; move on input).
   Tiles keep a stable id and are positioned absolutely, so a move
   animates as a CSS transform slide + a "pop" on merge / spawn.
   Libre : graine aléatoire, record local par taille.
   Défi du jour : graine partagée, UN seul essai, reprise en cours.
   Engine is pure/tested.
   ===================================================== */

type Status = 'playing' | 'over';
const DEFAULT_DIFF: DiffKey = 'moyen';
const freeBestKey = (key: DiffKey): string => `ludiven-2048-best-${key}`;
const ANIM_MS = 150;
// 2048 is endless (esp. the big 5×5 board never fills) → a time cap gives every mode
// a definite end: score attack, highest score when the clock runs out (or the board jams).
const TIME_LIMIT_MS = 10 * 60 * 1000;
const fmtClock = (ms: number): string => {
	const s = Math.max(0, Math.ceil(ms / 1000));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

interface DailyState {
	board: Board;
	score: number;
	cursor: number;
}

interface Tile {
	id: number;
	r: number;
	c: number;
	value: number;
	isNew?: boolean; // pop-in on spawn
	merged?: boolean; // pop on merge
	ghost?: boolean; // absorbed tile, slides then removed
}

// One dark, saturated, well-separated colour per value (theme-independent), white number on top.
const TILE_BG: Record<number, string> = {
	2: '#4a6fa5', // steel blue
	4: '#2f8f86', // teal
	8: '#3f9147', // green
	16: '#8a9330', // olive
	32: '#b5872c', // gold
	64: '#c26a2c', // orange
	128: '#bb4530', // brick
	256: '#b23052', // rose
	512: '#9a3a9c', // purple
	1024: '#5a4fb5', // indigo
	2048: '#c0357f', // magenta
};
const tileBg = (v: number): string => (v >= 4096 ? '#3b4252' : TILE_BG[v] ?? '#4a6fa5');
const sizeClass = (v: number): string => (v >= 1024 ? ' xsmall' : v >= 128 ? ' small' : '');

export default function Game2048({ gameId }: { gameId: string }) {
	const [tiles, setTiles] = useState<Tile[]>([]);
	const [size, setSize] = useState<number>(DIFFS[DEFAULT_DIFF].size);
	const [score, setScore] = useState(0);
	const [best, setBest] = useState(0);
	const [diffKey, setDiffKey] = useState<DiffKey>(DEFAULT_DIFF);
	const [status, setStatus] = useState<Status>('playing');
	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	useDailyLeft(setDailyLoading);
	const [started, setStarted] = useState(true); // free starts immediately; daily arms behind "Commencer"
	const [alreadyPlayed, setAlreadyPlayed] = useState(false); // daily already finished today (locked)
	const [won, setWon] = useState(false);
	const [remaining, setRemaining] = useState(TIME_LIMIT_MS); // ms left on the clock
	const [timedOut, setTimedOut] = useState(false); // over because time ran out (vs board jammed)
	const [movesLeft, setMovesLeft] = useState(0); // levels: moves remaining in the budget

	const lv = useLevels(gameId, twentyFortyEightLevels);

	const stateRef = useRef<State | null>(null);
	const streamRef = useRef<number[] | null>(null);
	const tilesRef = useRef<Tile[]>([]); // authoritative clean tiles (one per occupied cell, no ghosts/flags)
	const idRef = useRef(0);
	const cleanupRef = useRef<number | null>(null);
	const dailySeedRef = useRef<{ seed: number; diffIndex: number } | null>(null);
	const startedAtRef = useRef(0);
	const pointerRef = useRef<{ x: number; y: number } | null>(null);
	// Mirrors read by the stable keydown listener (avoid stale closures).
	const statusRef = useRef<Status>('playing');
	const startedRef = useRef(true);
	const dailyRef = useRef(false);
	const alreadyRef = useRef(false);
	const loadingRef = useRef(false);
	const bestRef = useRef(0);
	const diffKeyRef = useRef<DiffKey>(DEFAULT_DIFF);
	const wonRef = useRef(false);
	// Levels mode mirrors (read by the stable applyMove without stale closures).
	const levelsRef = useRef(false);
	const targetRef = useRef(0); // tile value that wins the level
	const movesUsedRef = useRef(0); // moves played in the current level
	const moveBudgetRef = useRef(0); // total moves allowed
	const levelFinishRef = useRef<((r: { won: boolean; score: number }) => void) | null>(null);

	const { celebrating } = useCelebration(won);
	const armed = daily && !started;

	const nextId = (): number => ++idRef.current;
	const setStat = (v: Status): void => {
		statusRef.current = v;
		setStatus(v);
	};

	/* Render the current engine board as fresh tiles (arm / resume). */
	const showBoard = (isNew: boolean): void => {
		const st = stateRef.current;
		if (!st) return;
		const fresh: Tile[] = [];
		for (let r = 0; r < st.size; r++)
			for (let c = 0; c < st.size; c++) if (st.board[r][c] !== 0) fresh.push({ id: nextId(), r, c, value: st.board[r][c], isNew });
		tilesRef.current = fresh.map((t) => ({ id: t.id, r: t.r, c: t.c, value: t.value }));
		setTiles(fresh);
		setSize(st.size);
		setScore(st.score);
		if (cleanupRef.current) clearTimeout(cleanupRef.current);
		if (isNew) cleanupRef.current = window.setTimeout(() => setTiles(tilesRef.current.slice()), 200);
	};

	// Stable identity: the move handler depends on it.
	const persistDaily = useCallback((done: boolean): void => {
		const s = stateRef.current;
		const sd = dailySeedRef.current;
		if (!s) return;
		saveDailyRun(gameId, {
			startedAt: startedAtRef.current,
			done,
			finalTime: done ? s.score : undefined,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: { board: s.board, score: s.score, cursor: s.cursor } satisfies DailyState,
		});
	}, [gameId]);

	const commitFreeBest = (sc: number): void => {
		if (sc > bestRef.current) {
			bestRef.current = sc;
			setBest(sc);
			try {
				localStorage.setItem(freeBestKey(diffKeyRef.current), String(sc));
			} catch {
				/* ignore */
			}
		}
	};

	const applyMove = useCallback(
		(dir: Dir) => {
			if (dailyRef.current && !startedRef.current) return; // armed, waiting for "Commencer"
			if (statusRef.current !== 'playing' || alreadyRef.current || loadingRef.current) return;
			const st = stateRef.current;
			const stream = streamRef.current;
			if (!st || !stream) return;
			const plan = planMove(st.board, dir);
			if (!plan.moved) return;
			if (startedAtRef.current === 0) startedAtRef.current = Date.now(); // free: clock starts on the first move
			// Spawn on the post-slide board; diff to locate the new cell.
			const spawned = spawnTile({ board: plan.board, score: st.score + plan.gained, size: st.size, cursor: st.cursor }, stream);
			let sr = -1;
			let sc = -1;
			for (let r = 0; r < st.size; r++)
				for (let c = 0; c < st.size; c++) if (plan.board[r][c] === 0 && spawned.board[r][c] !== 0) {
					sr = r;
					sc = c;
				}
			stateRef.current = spawned;
			setScore(spawned.score);

			// Build render (with ghosts) + authoritative clean tiles, reusing ids for tiles that persist.
			const at = new Map<string, Tile>();
			for (const t of tilesRef.current) at.set(`${t.r},${t.c}`, t);
			const render: Tile[] = [];
			const clean: Tile[] = [];
			const mergedDest = new Set<string>();
			for (const s of plan.slides) {
				const src = at.get(`${s.fromR},${s.fromC}`);
				const id = src ? src.id : nextId();
				if (s.merged) {
					render.push({ id, r: s.toR, c: s.toC, value: s.value, ghost: true });
					mergedDest.add(`${s.toR},${s.toC}`);
				} else {
					const tile: Tile = { id, r: s.toR, c: s.toC, value: s.value };
					render.push(tile);
					clean.push(tile);
				}
			}
			for (const key of mergedDest) {
				const [r, c] = key.split(',').map(Number);
				const tile: Tile = { id: nextId(), r, c, value: plan.board[r][c], merged: true };
				render.push(tile);
				clean.push(tile);
			}
			if (sr >= 0) {
				const tile: Tile = { id: nextId(), r: sr, c: sc, value: spawned.board[sr][sc], isNew: true };
				render.push(tile);
				clean.push(tile);
			}
			tilesRef.current = clean;
			setTiles(render);
			if (cleanupRef.current) clearTimeout(cleanupRef.current);
			cleanupRef.current = window.setTimeout(() => setTiles(tilesRef.current.map((t) => ({ id: t.id, r: t.r, c: t.c, value: t.value }))), ANIM_MS);

			// Levels: this move counts. Win the moment the target tile appears; else
			// lose when the move budget is spent (or the board jams).
			if (levelsRef.current) {
				movesUsedRef.current += 1;
				setMovesLeft(Math.max(0, moveBudgetRef.current - movesUsedRef.current));
				const reached = spawned.board.some((row) => row.some((v) => v >= targetRef.current));
				if (reached) {
					if (!wonRef.current) { wonRef.current = true; setWon(true); }
					setStat('over');
					levelFinishRef.current?.({ won: true, score: movesUsedRef.current });
					return;
				}
				if (movesUsedRef.current >= moveBudgetRef.current || isGameOver(spawned)) {
					setStat('over');
					levelFinishRef.current?.({ won: false, score: movesUsedRef.current });
					return;
				}
				return;
			}

			if (dailyRef.current) persistDaily(false);
			else commitFreeBest(spawned.score);
			if (!wonRef.current && hasWon(spawned)) {
				wonRef.current = true;
				setWon(true);
				trackGame(gameId, 'game_won');
			}
			if (isGameOver(spawned)) {
				setStat('over');
				trackGame(gameId, 'game_over');
				if (dailyRef.current) persistDaily(true);
			}
		},
		[gameId, persistDaily],
	);

	const armFree = useCallback((key: DiffKey) => {
		levelsRef.current = false;
		dailyRef.current = false;
		setDaily(false);
		alreadyRef.current = false;
		setAlreadyPlayed(false);
		loadingRef.current = false;
		setDailyLoading(false);
		startedRef.current = true;
		setStarted(true);
		wonRef.current = false;
		setWon(false);
		setStat('playing');
		startedAtRef.current = 0; // clock unstarted until the first move
		setRemaining(TIME_LIMIT_MS);
		setTimedOut(false);
		diffKeyRef.current = key;
		setDiffKey(key);
		const stream = makeStream(mulberry32((Math.random() * 2 ** 31) >>> 0));
		streamRef.current = stream;
		stateRef.current = createBoard(DIFFS[key].size, stream);
		showBoard(true);
		let b = 0;
		try {
			b = Number(localStorage.getItem(freeBestKey(key))) || 0;
		} catch {
			/* ignore */
		}
		bestRef.current = b;
		setBest(b);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const startDaily = useCallback(async () => {
		levelsRef.current = false;
		dailyRef.current = true;
		setDaily(true);
		wonRef.current = false;
		setWon(false);
		setTimedOut(false);
		setRemaining(TIME_LIMIT_MS);
		const run = loadDailyRun(gameId);
		if (run && run.seed != null) {
			const diffIndex = run.diffIndex ?? 0;
			const key = DIFF_ORDER[diffIndex] ?? DEFAULT_DIFF;
			dailySeedRef.current = { seed: run.seed, diffIndex };
			diffKeyRef.current = key;
			setDiffKey(key);
			streamRef.current = makeStream(mulberry32(run.seed));
			const { board, score: score0, cursor } = createBoard(DIFFS[key].size, streamRef.current);
			const st = restore<DailyState>(run.state, { board, score: score0, cursor });
			stateRef.current = { board: st.board, score: st.score, size: st.board.length, cursor: st.cursor };
			startedAtRef.current = run.startedAt;
			showBoard(false);
			startedRef.current = true;
			setStarted(true);
			loadingRef.current = false;
			setDailyLoading(false);
			if (run.done) {
				alreadyRef.current = true;
				setAlreadyPlayed(true);
				setStat('over');
				setScore(run.finalTime ?? st.score);
			} else {
				alreadyRef.current = false;
				setAlreadyPlayed(false);
				setStat('playing');
			}
			return;
		}
		// Fresh daily: fetch today's seed and arm behind the "Commencer" gate.
		alreadyRef.current = false;
		setAlreadyPlayed(false);
		startedRef.current = false;
		setStarted(false);
		setStat('playing');
		loadingRef.current = true;
		setDailyLoading(true);
		const { seed, diffIndex } = await drawDaily(gameId);
		const key = DIFF_ORDER[diffIndex] ?? DEFAULT_DIFF;
		dailySeedRef.current = { seed, diffIndex };
		diffKeyRef.current = key;
		setDiffKey(key);
		const stream = makeStream(mulberry32(seed));
		streamRef.current = stream;
		stateRef.current = createBoard(DIFFS[key].size, stream);
		showBoard(false);
		loadingRef.current = false;
		setDailyLoading(false);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [gameId]);

	const startTimer = useCallback(() => {
		startedAtRef.current = Date.now();
		startedRef.current = true;
		setStarted(true);
		trackGame(gameId, 'game_started');
		persistDaily(false);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [gameId]);

	/* Levels: reach a target tile within a move budget (no chrono pressure at start →
	   no ready-gate, the board opens straight away). */
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		dailyRef.current = false;
		setDaily(false);
		alreadyRef.current = false;
		setAlreadyPlayed(false);
		loadingRef.current = false;
		setDailyLoading(false);
		startedRef.current = true;
		setStarted(true);
		wonRef.current = false;
		setWon(false);
		setStat('playing');
		setTimedOut(false);
		setRemaining(TIME_LIMIT_MS);
		startedAtRef.current = 0; // clock unstarted until the first move
		levelsRef.current = true;
		targetRef.current = cfg.target;
		movesUsedRef.current = 0;
		moveBudgetRef.current = cfg.moves;
		setMovesLeft(cfg.moves);
		diffKeyRef.current = cfg.diffKey;
		setDiffKey(cfg.diffKey);
		const stream = makeStream(mulberry32(cfg.seed));
		streamRef.current = stream;
		stateRef.current = createBoard(DIFFS[cfg.diffKey].size, stream);
		showBoard(true);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lv]);

	const armLevels = useCallback(() => {
		dailyRef.current = false;
		setDaily(false);
		lv.enter();
	}, [lv]);
	const closeLevels = useCallback(() => { if (!lv.close()) armFree(diffKey); }, [lv, armFree, diffKey]);

	// Grade + record a finished level run (once). Ref so the stable applyMove reads it.
	levelFinishRef.current = (r) => lv.finish({ won: r.won, score: r.score });

	// Levels is the default landing: resume at the next unlocked level (grid once all
	// cleared). A ?defi deep link opens the daily instead — skip auto-resume then.
	useEffect(() => {
		const params = new URLSearchParams(location.search);
		if (params.has('defi') || params.get('mode') === 'defi' || params.get('mode') === 'daily') return;
		void lv.resume().then((next) => { if (next != null) startLevel(next); });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	/* Keyboard: arrows + ZQSD/WASD. */
	useEffect(() => {
		const KEYS: Record<string, Dir> = {
			ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
			w: 'up', s: 'down', a: 'left', d: 'right', z: 'up', q: 'left',
		};
		const onKey = (e: KeyboardEvent): void => {
			if (isTypingTarget(e.target)) return; // w/s/a/d/z/q are letters: leave them to the pseudo field
			const dir = KEYS[e.key];
			if (dir) {
				e.preventDefault();
				applyMove(dir);
			}
		};
		window.addEventListener('keydown', onKey, { passive: false });
		return () => window.removeEventListener('keydown', onKey);
	}, [applyMove]);

	// A swipe ends on pointer release anywhere (the finger can lift off the board).
	useEffect(() => {
		const onUp = (e: PointerEvent): void => {
			const p0 = pointerRef.current;
			if (!p0) return;
			pointerRef.current = null;
			const dx = e.clientX - p0.x;
			const dy = e.clientY - p0.y;
			if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return; // tap, not a swipe
			applyMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
		};
		document.addEventListener('pointerup', onUp);
		document.addEventListener('pointercancel', onUp);
		return () => {
			document.removeEventListener('pointerup', onUp);
			document.removeEventListener('pointercancel', onUp);
		};
	}, [applyMove]);

	/* Countdown: end the game when the 10-minute clock runs out. */
	useEffect(() => {
		if (status !== 'playing' || (daily && !started)) return;
		const tick = (): void => {
			if (startedAtRef.current === 0) { setRemaining(TIME_LIMIT_MS); return; } // clock not started yet
			const rem = startedAtRef.current + TIME_LIMIT_MS - Date.now();
			if (rem > 0) { setRemaining(rem); return; }
			setRemaining(0);
			if (statusRef.current !== 'playing') return;
			setTimedOut(true);
			setStat('over');
			if (levelsRef.current) { levelFinishRef.current?.({ won: false, score: movesUsedRef.current }); return; }
			trackGame(gameId, 'game_over', { reason: 'time' });
			if (dailyRef.current) persistDaily(true);
		};
		tick();
		const id = window.setInterval(tick, 250);
		return () => clearInterval(id);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [status, daily, started]);

	/* Mount: arm a free game; clear any pending animation timer on unmount. */
	useEffect(() => {
		armFree(DEFAULT_DIFF);
		return () => {
			if (cleanupRef.current) clearTimeout(cleanupRef.current);
		};
	}, [armFree]);

	// Swipe via Pointer Events for ALL inputs (mouse, touch, pen). We deliberately DON'T use
	// setPointerCapture (breaks iOS Safari) nor touch events (flaky next to pointer handlers):
	// the press starts on the board, and a document-level pointerup (effect below) reads the
	// release anywhere. The board has touch-action:none so iOS scrolls the page, not the swipe.
	const onPointerDown = (e: React.PointerEvent): void => {
		pointerRef.current = { x: e.clientX, y: e.clientY };
	};

	return (
		<div className="g2-root">
			<style>{CSS}</style>

			<ModeToggle
				daily={daily}
				onFree={() => { if (lv.active) { lv.exit(); armFree(diffKey); } else armFree(diffKey); }}
				onDaily={() => { lv.exit(); startDaily(); }}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			{lv.active ? (
				<div className="g2-daily-tag">
					{lv.menu
						? 'Progression — choisis un niveau'
						: `Niveau ${lv.level} · atteins ${targetRef.current || twentyFortyEightLevels.config(lv.level).target} · ${levelSize(lv.level)}×${levelSize(lv.level)}`}
				</div>
			) : daily ? (
				<div className="g2-daily-tag">
					{dailyLoading ? 'Préparation du défi…' : `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label} ${size}×${size}`}
				</div>
			) : (
				<div className="g2-bar">
					<div className="g2-pills" role="tablist" aria-label="Difficulté">
						{(Object.keys(DIFFS) as DiffKey[]).map((k) => (
							<button key={k} role="tab" aria-selected={diffKey === k} className={`g2-pill ${diffKey === k ? 'active' : ''}`} onClick={() => armFree(k)}>
								{DIFFS[k].size}×{DIFFS[k].size}
							</button>
						))}
					</div>
					<button className="g2-act" onClick={() => armFree(diffKey)}>↻ Nouvelle partie</button>
				</div>
			)}

			<div className="g2-status">
				<span className="g2-score">Score <strong>{score}</strong></span>
				{lv.active ? (
					<span className={`g2-clock${movesLeft <= 5 ? ' urgent' : ''}`}>🎯 <strong>{movesLeft}</strong> coups</span>
				) : (
					<>
						<span className={`g2-clock${remaining <= 30000 ? ' urgent' : ''}`}>⏱ <strong className="chrono">{fmtClock(remaining)}</strong></span>
						{!daily && <span className="g2-best">Record <strong>{best}</strong></span>}
					</>
				)}
			</div>

			{lv.active && lv.menu && (
				<LevelSelect progress={lv.progress} onPick={startLevel} onClose={closeLevels} />
			)}

			<div className="g2-playwrap edge-safe">
				{celebrating && !lv.active && <Celebration />}
				<div
					className={`g2-board ${armed ? 'blurred' : ''}`}
					style={{ ['--n' as string]: size }}
					onPointerDown={onPointerDown}
				>
					<div className="g2-cells">
						{Array.from({ length: size * size }).map((_, i) => (
							<div key={i} className="g2-slot" />
						))}
					</div>
					{tiles.map((t) => (
						<div key={t.id} className={`g2-tile${t.isNew ? ' is-new' : ''}${t.merged ? ' is-merged' : ''}`} style={{ ['--r' as string]: t.r, ['--c' as string]: t.c }}>
							<div className={`g2-tile-inner${sizeClass(t.value)}`} style={{ background: tileBg(t.value) }}>{t.value}</div>
						</div>
					))}
				</div>

				{daily && dailyLoading && <div className="g2-overlay"><div className="g2-overlay-card">Préparation du défi…</div></div>}
				{armed && !dailyLoading && <div className="g2-overlay"><button className="g2-startbtn" onClick={startTimer}>▶ Commencer</button></div>}
				{status === 'over' && !lv.active && (
					<div className="g2-overlay">
						<div className="g2-overlay-card g2-over">
							{daily ? (
								alreadyPlayed
									? <>Défi du jour terminé · <strong>{score}</strong><DailyDone>Reviens demain&nbsp;!</DailyDone></>
									: <>🎉 Terminé · <strong>{score}</strong><DailyDone>Reviens demain pour un nouveau défi&nbsp;!</DailyDone></>
							) : (
								<>{timedOut ? '⏱ Temps écoulé' : 'Plus de coups'} · <strong>{score}</strong><button className="g2-replay" onClick={() => armFree(diffKey)}>Rejouer</button></>
							)}
						</div>
					</div>
				)}
			</div>

			{lv.done && (
				<LevelOutcome
					level={lv.level}
					lastLevel={twentyFortyEightLevels.count}
					won={lv.won}
					stars={lv.stars}
					detail={lv.won ? `${movesUsedRef.current} coup${movesUsedRef.current > 1 ? 's' : ''}` : timedOut ? 'Temps écoulé' : 'Objectif manqué'}
					onNext={() => startLevel(lv.level + 1)}
					onReplay={() => startLevel(lv.level)}
					onMenu={lv.backToMenu}
				/>
			)}

			<p className="g2-help">
				{lv.active
					? <>Atteins la <b>tuile cible</b> avant d'épuiser ton budget de coups. Flèches, ZQSD ou glisse : les tuiles identiques fusionnent.</>
					: <>Flèches ou ZQSD au clavier, ou glisse (souris ou doigt) : les tuiles identiques fusionnent. Fais le meilleur score en <b>10 minutes</b> — le chrono démarre au premier coup&nbsp;!</>}
			</p>

			{daily && !lv.active && <LeaderboardCorner game={gameId} metric="score" actions submitValue={status === 'over' && !alreadyPlayed ? score : undefined} />}
			{!daily && !lv.active && <LeaderboardCorner game={gameId} metric="score" />}
		</div>
	);
}

const CSS = `
.g2-root { --g2-accent: var(--accent-regular); width: 100%; max-width: 460px; margin-inline: auto; color: var(--gray-0); font-family: var(--font-body); display: flex; flex-direction: column; align-items: center; }
/* Site global fullscreen → the grid grows to fit the REMAINING space (controls + numpad reserved). */
.game-page.gf-full .g2-root { max-width: none; width: 100%; height: 100%; }
.game-page.gf-full .g2-playwrap { flex: 1; min-height: 0; container-type: size; align-items: center; }
.game-page.gf-full .g2-board { width: min(100cqw, 100cqh); max-width: none; }
.g2-daily-tag { text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500; margin-bottom: 0.6rem; }
.g2-bar { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.6rem; }
.g2-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.g2-pill { border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300); font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer; transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition); }
.g2-pill.active { background: var(--g2-accent); color: var(--accent-text-over); border-color: var(--g2-accent); }
.g2-act { border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300); font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer; }
.g2-act:hover { background: var(--gray-800); border-color: var(--g2-accent); color: var(--link-color); }
.g2-status { display: flex; gap: 0.75rem; align-items: center; font-weight: 600; font-size: 14px; margin-bottom: 0.75rem; }
.g2-score, .g2-best, .g2-clock { background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 6px 14px; font-variant-numeric: tabular-nums; }
.g2-score strong, .g2-best strong { color: var(--link-color); margin-left: 4px; }
.g2-clock strong { margin-left: 4px; }
.g2-clock.urgent { background: #5a1e1e; color: #ffd0d0; }
.g2-clock.urgent strong { color: #ff9a9a; }
.g2-playwrap { width: 100%; position: relative; display: flex; justify-content: center; }
.g2-board { position: relative; width: 100%; max-width: 460px; aspect-ratio: 1; background: var(--gray-800); border-radius: 12px; container-type: inline-size; touch-action: none; user-select: none; -webkit-user-select: none; }
.g2-board.blurred { filter: blur(5px); opacity: 0.5; pointer-events: none; }
.g2-cells { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(var(--n), 1fr); grid-template-rows: repeat(var(--n), 1fr); }
.g2-slot { margin: 6px; background: var(--gray-900); border-radius: 8px; }
.g2-tile { position: absolute; top: 0; left: 0; width: calc(100% / var(--n)); height: calc(100% / var(--n)); transform: translate(calc(var(--c) * 100%), calc(var(--r) * 100%)); transition: transform 120ms ease; will-change: transform; }
.g2-tile-inner { position: absolute; inset: 6px; border-radius: 8px; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 800; text-shadow: 0 1px 2px rgba(0,0,0,0.35); box-shadow: 0 1px 3px rgba(0,0,0,0.25); font-variant-numeric: tabular-nums; font-size: calc(100cqi / var(--n) * 0.40); }
.g2-tile-inner.small { font-size: calc(100cqi / var(--n) * 0.30); }
.g2-tile-inner.xsmall { font-size: calc(100cqi / var(--n) * 0.22); }
.g2-tile.is-new .g2-tile-inner { animation: g2-pop 150ms ease; }
.g2-tile.is-merged .g2-tile-inner { animation: g2-pop 150ms ease; }
@keyframes g2-pop { 0% { transform: scale(0.3); } 60% { transform: scale(1.1); } 100% { transform: scale(1); } }
.g2-overlay { position: absolute; inset: 0; z-index: 3; display: flex; align-items: center; justify-content: center; }
.g2-overlay-card { background: var(--gray-999); border: 2px solid var(--g2-accent); border-radius: 16px; padding: 16px 24px; box-shadow: var(--shadow-lg); color: var(--gray-300); text-align: center; }
.g2-over { display: flex; flex-direction: column; gap: 8px; align-items: center; font-size: 16px; color: var(--gray-0); }
.g2-over strong { color: var(--link-color); font-size: 22px; font-variant-numeric: tabular-nums; }
.g2-startbtn { border: none; background: var(--g2-accent); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 18px; border-radius: 999px; padding: 14px 40px; cursor: pointer; box-shadow: var(--shadow-lg); }
.g2-replay { border: none; background: var(--g2-accent); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 9px 22px; cursor: pointer; margin-top: 4px; }
.g2-help { max-width: 400px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin-top: 1.1rem; }
@media (prefers-reduced-motion: reduce) { .g2-tile { transition: none; } .g2-tile-inner { animation: none !important; } }
`;
