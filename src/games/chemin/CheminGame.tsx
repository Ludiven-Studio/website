import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { fmtCentis } from '../../lib/scoreFormat';
import { DIFFS, generateChemin, hintReason, type CheminPuzzle } from './engine';
import { mulberry32 } from '../prng';
import { trackGame } from '../../lib/analytics';
import {
	dailyWeekdayLabel,
	loadDailyRun,
	saveDailyRun,
	type DailyRun,
} from '../../lib/leaderboard';
import { drawDaily, useDailyLeft } from '../../lib/modePick';
import { isIndex, restore } from '../../lib/savedState';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ModeToggle from '../../components/ModeToggle';
import Celebration, { useCelebration } from '../../components/Celebration';
import GiveUp, { RevealNote } from '../../components/GiveUp';
import { useLevels } from '../../lib/useLevels';
import { usePlayClock } from '../../lib/usePlayClock';
import { cheminLevels } from './levels';
import { usePointerDrag } from '../usePointerDrag';
import { useHintGate } from '../useHintGate';
import { diffKeys } from '../../lib/difficulty';

/* =====================================================
   LE CHEMIN (LinkedIn "Zip") — React island.
   Draw one path visiting every cell, through 1→k in order.
   Engine lives in ./engine (pure, tested).
   ===================================================== */

type Status = 'loading' | 'playing' | 'won';

const fmtTime = fmtCentis;

const key = (r: number, c: number) => `${r},${c}`;
const adjacent = (a: [number, number], b: [number, number]) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

const startCellOf = (p: CheminPuzzle): [number, number] => {
	for (let r = 0; r < p.size; r++)
		for (let c = 0; c < p.size; c++) if (p.numbers[r][c] === 1) return [r, c];
	return [0, 0];
};

// Daily challenge: difficulty comes from the server (same for everyone).
const DIFF_ORDER = ['facile', 'moyen', 'difficile'] as const;

export default function CheminGame({ gameId }: { gameId: string }) {
	const [diffKey, setDiffKey] = useState<keyof typeof DIFFS>('facile');
	const [puzzle, setPuzzle] = useState<CheminPuzzle | null>(null);
	const [path, setPath] = useState<[number, number][]>([]);
	const [status, setStatus] = useState<Status>('loading');
	const [started, setStarted] = useState(false);
	const [revealed, setRevealed] = useState(false);
	const [hintNote, setHintNote] = useState(''); // explanation of the last hint
	const [elapsed, setElapsed] = useState(0);
	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	useDailyLeft(setDailyLoading);
	const [alreadyPlayed, setAlreadyPlayed] = useState(false); // daily already completed today
	const startRef = useRef<number>(0);
	const dailySeedRef = useRef<{ seed: number; diffIndex: number } | null>(null);
	const drawTimer = useRef<number | undefined>(undefined); // the free board on its way: a daily or a level cancels it
	const lv = useLevels(gameId, cheminLevels);
	const boardRef = useRef<HTMLDivElement>(null);
	const drawing = useRef(false);
	const lastCell = useRef<[number, number] | null>(null);
	const timed = daily || lv.playing; // both race the chrono → hints on a cooldown
	const gate = useHintGate(timed, status === 'playing' && started && !revealed);

	const newGame = useCallback((dk: keyof typeof DIFFS) => {
		setDaily(false);
		setAlreadyPlayed(false);
		setDiffKey(dk);
		setStatus('loading');
		setStarted(false);
		setRevealed(false);
		setHintNote('');
		setElapsed(0);
		// Generate off the paint frame (7×7 can take a few hundred ms).
		clearTimeout(drawTimer.current);
		drawTimer.current = window.setTimeout(() => {
			const p = generateChemin(DIFFS[dk]);
			setPuzzle(p);
			setPath([startCellOf(p)]);
			setStatus('playing');
		}, 0);
	}, []);

	useEffect(() => {
		newGame('facile');
		return () => clearTimeout(drawTimer.current);
	}, [newGame]);

	/* Levels mode: start a level from its config; grade on solve. */
	const startLevel = useCallback((level: number) => {
		clearTimeout(drawTimer.current);
		const cfg = lv.play(level);
		setDaily(false);
		setDiffKey('facile');
		setRevealed(false);
		setHintNote('');
		setStatus('loading');
		setStarted(false);
		setElapsed(0);
		const p = generateChemin(cfg.diff, mulberry32(cfg.seed));
		setPuzzle(p);
		setPath([startCellOf(p)]);
		setStatus('playing');
		setStarted(false); // ready-gate: blurred board + ▶ Commencer starts the chrono
	}, [lv]);

	const armLevels = useCallback(() => {
		setDaily(false);
		lv.enter();
	}, [lv]);
	const closeLevels = useCallback(() => {
		if (!lv.close()) newGame(diffKey);
	}, [lv, newGame, diffKey]);

	// Levels is the default landing: resume at the next unlocked level (grid once all cleared).
	// A ?defi deep link opens the daily instead — skip auto-resume then.
	useEffect(() => {
		const params = new URLSearchParams(location.search);
		if (params.has('defi') || params.get('mode') === 'defi' || params.get('mode') === 'daily') return;
		void lv.resume().then((next) => { if (next != null) startLevel(next); });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	/* Grade the level once solved (win → time). */
	useEffect(() => {
		if (!lv.playing) return;
		if (status === 'won') lv.finish({ won: true, score: Math.round((Date.now() - startRef.current) / 10), raw: { size: puzzle?.size } });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lv.playing, status]);

	/* Daily challenge: one attempt per device, resumable. Server-issued seed + difficulty. */
	const startDaily = useCallback(async () => {
		clearTimeout(drawTimer.current); // a daily reopened from its link was covered by that random easy board
		setDaily(true);
		setRevealed(false);
		setHintNote('');

		const run = loadDailyRun(gameId);
		if (run && run.seed != null) {
			// Resume or lock the existing attempt — regenerate from the stored seed (no fetch).
			const diffIndex = run.diffIndex ?? 0;
			const dk = DIFF_ORDER[diffIndex] ?? 'facile';
			dailySeedRef.current = { seed: run.seed, diffIndex };
			setDailyLoading(false);
			setDiffKey(dk);
			const p = generateChemin(DIFFS[dk], mulberry32(run.seed));
			setPuzzle(p);
			const saved = restore<[number, number][]>(run.state, [], (s) => s.every(([r, c]) => isIndex(r, p.size) && isIndex(c, p.size)));
			setPath(saved.length ? saved : [startCellOf(p)]);
			setStarted(true);
			if (run.done && run.abandoned) {
				// Gave up earlier today: the stored path IS the solution, and it never won.
				setAlreadyPlayed(true);
				setRevealed(true);
				setStatus('playing');
				setElapsed(run.finalTime ?? 0);
			} else if (run.done) {
				setAlreadyPlayed(true);
				setStatus('won');
				setElapsed(run.finalTime ?? 0);
			} else {
				setAlreadyPlayed(false);
				setStatus('playing');
				startRef.current = run.startedAt;
				setElapsed(Math.round((Date.now() - run.startedAt) / 10));
			}
			return;
		}

		// Fresh: fetch today's seed and arm the grid (Start not pressed yet).
		setAlreadyPlayed(false);
		setStatus('loading');
		setStarted(false);
		setElapsed(0);
		setDailyLoading(true);
		const { seed, diffIndex } = await drawDaily(gameId);
		dailySeedRef.current = { seed, diffIndex };
		const dk = DIFF_ORDER[diffIndex] ?? 'facile';
		setDiffKey(dk);
		const p = generateChemin(DIFFS[dk], mulberry32(seed));
		setPuzzle(p);
		setPath([startCellOf(p)]);
		setStatus('playing');
		setDailyLoading(false);
	}, [gameId]);

	const { celebrating, showWin } = useCelebration(status === 'won');

	/* Commencer: consumes the attempt and starts the chrono. */
	const startTimer = useCallback(() => {
		if (!puzzle) return;
		const now = Date.now();
		startRef.current = now;
		setStarted(true);
		setElapsed(0);
		trackGame(gameId, 'game_started');
		if (daily) {
			const sd = dailySeedRef.current;
			saveDailyRun(gameId, {
				startedAt: now,
				done: false,
				seed: sd?.seed,
				diffIndex: sd?.diffIndex,
				state: [startCellOf(puzzle)],
			});
		}
	}, [gameId, puzzle, daily]);

	/* Clear my entries without resetting the attempt (chrono keeps running). */
	const resetDailyEntries = useCallback(() => {
		if (!puzzle) return;
		const start: [number, number][] = [startCellOf(puzzle)];
		setPath(start);
		setHintNote('');
		const sd = dailySeedRef.current;
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: start,
		});
	}, [gameId, puzzle]);

	/* Timer */
	const ticking = status === 'playing' && started && !revealed;
	usePlayClock(startRef, ticking, daily ? gameId : null);
	useEffect(() => {
		if (!ticking) return;
		const id = setInterval(
			() => setElapsed(Math.round((Date.now() - startRef.current) / 10)),
			50,
		);
		return () => clearInterval(id);
	}, [ticking]);

	const inPath = useMemo(() => new Set(path.map(([r, c]) => key(r, c))), [path]);

	/* Checkpoint-order errors (numbers reached out of sequence). */
	const errors = useMemo(() => {
		const bad = new Set<string>();
		if (!puzzle) return bad;
		let expected = 1;
		for (const [r, c] of path) {
			const lab = puzzle.numbers[r][c];
			if (lab !== 0) {
				if (lab === expected) expected++;
				else bad.add(key(r, c));
			}
		}
		return bad;
	}, [path, puzzle]);

	/* Win: full coverage, checkpoints in order. */
	useEffect(() => {
		if (!puzzle || status !== 'playing' || revealed) return;
		if (daily && !started) return; // skip win-check on a daily not yet started
		if (lv.active && !lv.playing) return; // levels grid open, not playing
		if (path.length !== puzzle.size * puzzle.size) return;
		if (errors.size > 0) return;
		const last = path[path.length - 1];
		if (puzzle.numbers[last[0]][last[1]] !== puzzle.k) return;
		setStatus('won');
		trackGame(gameId, 'game_won');
	}, [path, puzzle, status, revealed, errors, gameId, daily, started, lv.active, lv.playing]);

	/* Persist the in-progress daily attempt (resume after reload). */
	useEffect(() => {
		if (!daily || !started || status === 'won' || revealed) return;
		const sd = dailySeedRef.current;
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: path,
		});
	}, [daily, started, status, revealed, path, gameId]);

	/* Lock the daily attempt on a fresh win. */
	useEffect(() => {
		if (!daily || status !== 'won' || alreadyPlayed) return;
		const sd = dailySeedRef.current;
		const finalTime = Math.round((Date.now() - startRef.current) / 10);
		const snapshot: DailyRun = {
			startedAt: startRef.current,
			done: true,
			finalTime,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: path,
		};
		saveDailyRun(gameId, snapshot);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [daily, status, alreadyPlayed, gameId]);

	// Stable identity: step and hint both list it, and both already depend on `started`.
	const begin = useCallback(() => {
		if (!started) {
			startRef.current = Date.now();
			setStarted(true);
			trackGame(gameId, 'game_started');
		}
	}, [started, gameId]);

	/* Blocked edges (flat-index pairs a<b -> id a*total+b). */
	const wallSet = useMemo(() => {
		const s = new Set<number>();
		if (puzzle) {
			const total = puzzle.size * puzzle.size;
			for (const [a, b] of puzzle.walls) s.add(a * total + b);
		}
		return s;
	}, [puzzle]);

	/* Drag logic: step onto a cell while drawing. Re-passing over an already
	   traced cell does nothing; only stepping back onto the previous cell
	   retracts. Extends onto an adjacent empty cell. */
	const step = useCallback(
		(cell: [number, number]) => {
			if (status !== 'playing' || revealed || !puzzle) return;
			const sz = puzzle.size;
			const total = sz * sz;
			setPath((prev) => {
				if (prev.length >= 2) {
					const back = prev[prev.length - 2];
					if (back[0] === cell[0] && back[1] === cell[1]) return prev.slice(0, -1); // retract one
				}
				if (prev.some(([r, c]) => r === cell[0] && c === cell[1])) return prev; // ignore re-pass
				const head = prev[prev.length - 1];
				if (adjacent(head, cell)) {
					const ai = head[0] * sz + head[1];
					const bi = cell[0] * sz + cell[1];
					if (!wallSet.has(Math.min(ai, bi) * total + Math.max(ai, bi))) {
						begin();
						return [...prev, cell]; // extend (no wall between)
					}
				}
				return prev;
			});
		},
		[status, revealed, puzzle, wallSet, begin],
	);

	/* Cut the path back to a cell it already goes through. */
	const truncateTo = useCallback(
		(cell: [number, number]) => {
			if (status !== 'playing' || revealed) return;
			setPath((prev) => {
				const idx = prev.findIndex(([r, c]) => r === cell[0] && c === cell[1]);
				return idx !== -1 ? prev.slice(0, idx + 1) : prev;
			});
		},
		[status, revealed],
	);

	const cellFromCoords = (clientX: number, clientY: number): [number, number] | null => {
		if (!boardRef.current || !puzzle) return null;
		const rect = boardRef.current.getBoundingClientRect();
		const n = puzzle.size;
		const c = Math.floor(((clientX - rect.left) / rect.width) * n);
		const r = Math.floor(((clientY - rect.top) / rect.height) * n);
		if (r < 0 || r >= n || c < 0 || c >= n) return null;
		return [r, c];
	};

	const startDrag = (clientX: number, clientY: number) => {
		if ((daily || lv.playing) && !started) return; // armed but not started: overlay owns the board
		const cell = cellFromCoords(clientX, clientY);
		if (!cell) return;
		drawing.current = true;
		lastCell.current = cell;
		// Pressing a cell already on the path picks it back up there: the tail is dropped and
		// the drag carries on from that cell. Both updates queue, so `step` sees the cut path
		// and does nothing.
		truncateTo(cell);
		step(cell);
	};
	const moveDrag = (clientX: number, clientY: number) => {
		if ((daily || lv.playing) && !started) return;
		if (!drawing.current) return;
		const cell = cellFromCoords(clientX, clientY);
		if (!cell) return;
		if (lastCell.current && cell[0] === lastCell.current[0] && cell[1] === lastCell.current[1]) return;
		lastCell.current = cell;
		step(cell);
	};
	const endDrag = () => {
		drawing.current = false;
	};

	const { onPointerDown } = usePointerDrag(startDrag, moveDrag, endDrag);

	const clearPath = () => {
		if (!puzzle || revealed) return;
		setPath([startCellOf(puzzle)]);
		setHintNote('');
		if (status === 'won') setStatus('playing');
	};

	/* Hint: extend the path by one correct step along the solution. */
	const hint = useCallback(() => {
		if (!puzzle || status !== 'playing' || revealed || !gate.ready) return;
		const sol = puzzle.path;
		let prefix = 0;
		while (
			prefix < path.length &&
			prefix < sol.length &&
			path[prefix][0] === sol[prefix][0] &&
			path[prefix][1] === sol[prefix][1]
		)
			prefix++;
		if (prefix >= sol.length) return; // already fully correct
		gate.consume();
		setHintNote(hintReason(path, puzzle)); // reason for the step being added (path pre-extension)
		setPath(sol.slice(0, prefix + 1).map((p) => [...p] as [number, number])); // exactly one step further
		begin();
		trackGame(gameId, 'hint_used');
	}, [puzzle, status, revealed, path, gameId, gate, begin]);

	/* Reveal the full path (does not count as a win). */
	const reveal = useCallback(() => {
		if (!puzzle || status !== 'playing' || revealed) return;
		setPath(puzzle.path.map((p) => [...p] as [number, number]));
		setRevealed(true);
		trackGame(gameId, 'solution_shown');
	}, [puzzle, status, revealed, gameId]);

	/* Daily give-up: show the solution and close the attempt — nothing is submitted. */
	const giveUp = useCallback(() => {
		if (!puzzle) return;
		const solved = puzzle.path.map((p) => [...p] as [number, number]);
		const sd = dailySeedRef.current;
		setPath(solved);
		setHintNote('');
		setRevealed(true);
		setAlreadyPlayed(true);
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: true,
			finalTime: Math.round((Date.now() - startRef.current) / 10),
			abandoned: true,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: solved,
		});
		trackGame(gameId, 'solution_shown');
	}, [puzzle, gameId]);

	const n = puzzle?.size ?? 0;
	const head = path[path.length - 1];

	return (
		<div className="zp-root" style={{ ['--n' as string]: n }}>
			<style>{CSS}</style>

			<ModeToggle
				daily={daily}
				onFree={() => { if (lv.active) { lv.exit(); newGame(diffKey); } else if (daily) newGame(diffKey); }}
				onDaily={() => { lv.exit(); startDaily(); }}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			{lv.active && (
				<div className="zp-daily-tag">
					{lv.menu ? 'Progression — réussis un niveau pour débloquer le suivant' : `Niveau ${lv.level} · ${n}×${n}`}
				</div>
			)}

			{!lv.active && (daily ? (
				<div className="zp-daily-tag">
					{dailyLoading
						? 'Préparation du défi…'
						: `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label}`}
				</div>
			) : (
				<div className="zp-bar">
					<div className="zp-pills" role="tablist" aria-label="Difficulté">
						{diffKeys(DIFFS, gameId).map((k) => (
							<button
								key={k}
								role="tab"
								aria-selected={diffKey === k}
								className={`zp-pill ${diffKey === k ? 'active' : ''}`}
								onClick={() => newGame(k)}
							>
								{DIFFS[k].label}
							</button>
						))}
					</div>
					<div className="zp-bar-right">
						<div className="zp-timer chrono">{fmtTime(elapsed)}</div>
						<button className="zp-new" onClick={clearPath} aria-label="Effacer le tracé">
							⌫
						</button>
					</div>
				</div>
			))}

			{!lv.active && daily && (
				<div className="zp-bar zp-bar-daily">
					<div className="zp-timer chrono">{fmtTime(elapsed)}</div>
				</div>
			)}

			{status === 'playing' && !revealed && (
				<div className="zp-actions">
					<button className="zp-act" onClick={hint} disabled={!gate.ready || (timed && !started)}>{gate.label}</button>
					{!daily && !lv.active && elapsed >= 60 && (
						<button className="zp-act" onClick={reveal}>👁 Voir la solution</button>
					)}
					{daily && started && (
						<button className="zp-act" onClick={resetDailyEntries}>↺ Vider mes saisies</button>
					)}
				</div>
			)}

			{daily && started && !revealed && status !== 'won' && puzzle && <GiveUp onGiveUp={giveUp} />}

			{daily && status === 'won' && (
				<div className="zp-daily-won">
					{alreadyPlayed ? (
						<>Défi du jour déjà relevé · <strong>{fmtTime(elapsed)}</strong> — reviens demain&nbsp;!</>
					) : (
						<>🎉 Relié en <strong>{fmtTime(elapsed)}</strong></>
					)}
				</div>
			)}

			{lv.active && lv.menu && (
				<LevelSelect progress={lv.progress} onPick={startLevel} onClose={closeLevels} />
			)}
			<div className="zp-boardwrap edge-safe" style={{ ['--n' as string]: n }}>
				{celebrating && !lv.active && <Celebration />}
				{status === 'loading' || !puzzle ? (
					<div className="zp-loading">Génération…</div>
				) : (
					<div
						className={`zp-board ${(daily || lv.playing) && !started ? 'blurred' : ''}`}
						ref={boardRef}
						style={{
							gridTemplateColumns: `repeat(${n}, 1fr)`,
							gridTemplateRows: `repeat(${n}, 1fr)`,
						}}
						onPointerDown={onPointerDown}
						role="application"
						aria-label="Grille du chemin"
					>
						{Array.from({ length: n }).map((_, r) =>
							Array.from({ length: n }).map((_, c) => {
								const lab = puzzle.numbers[r][c];
								const on = inPath.has(key(r, c));
								const isHead = head && head[0] === r && head[1] === c;
								const err = errors.has(key(r, c));
								const a = r * n + c;
								const total = n * n;
								const wallR = c < n - 1 && wallSet.has(a * total + (a + 1));
								const wallB = r < n - 1 && wallSet.has(a * total + (a + n));
								return (
									<div
										key={`${r}-${c}`}
										className={['zp-cell', on ? 'on' : '', isHead ? 'head' : ''].join(' ')}
										style={{
											borderRight: wallR ? '4px solid var(--zp-wall)' : undefined,
											borderBottom: wallB ? '4px solid var(--zp-wall)' : undefined,
										}}
									>
										{lab !== 0 && <span className={`zp-num ${err ? 'err' : ''}`}>{lab}</span>}
									</div>
								);
							}),
						)}

						{/* Path line overlay, in grid units (scales with the board). */}
						{path.length > 1 && (
							<svg
								className="zp-line"
								viewBox={`0 0 ${n} ${n}`}
								preserveAspectRatio="none"
								aria-hidden="true"
							>
								<polyline
									points={path.map(([r, c]) => `${c + 0.5},${r + 0.5}`).join(' ')}
									fill="none"
									stroke="var(--accent-regular)"
									strokeWidth={0.34}
									strokeLinecap="round"
									strokeLinejoin="round"
									vectorEffect="non-scaling-stroke"
									style={{ strokeWidth: 'var(--zp-stroke)' } as React.CSSProperties}
								/>
							</svg>
						)}
					</div>
				)}

				{daily && dailyLoading && (
					<div className="zp-overlay">
						<div className="zp-overlay-card"><p className="zp-windiff">Préparation…</p></div>
					</div>
				)}

				{((daily && !dailyLoading) || lv.playing) && !started && status !== 'won' && puzzle && (
					<div className="zp-overlay">
						<button className="zp-startbtn" onClick={startTimer}>
							{lv.playing ? `▶ Niveau ${lv.level} — Commencer` : '▶ Commencer'}
						</button>
					</div>
				)}

				{showWin && !daily && !lv.active && (
					<div className="zp-win" role="dialog" aria-label="Chemin résolu">
						<div className="zp-wincard">
							<div className="zp-winmark">🧭</div>
							<h2>Relié !</h2>
							<p className="zp-wintime">{fmtTime(elapsed)}</p>
							<p className="zp-windiff">{DIFFS[diffKey].label} · {n}×{n}</p>
							<button className="zp-replay" onClick={() => newGame(diffKey)}>
								Rejouer
							</button>
						</div>
					</div>
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={cheminLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={lv.won ? `Relié en ${fmtTime(elapsed)}` : undefined}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}
			</div>

			{hintNote && (
				<p className="zp-hint-note" aria-live="polite">💡 {hintNote}</p>
			)}

			{daily && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={status === 'won' && !revealed ? elapsed : undefined} />
			)}

			{!daily && !lv.active && <LeaderboardCorner game={gameId} metric="time" />}

			{revealed ? (
				daily ? (
					<RevealNote />
				) : (
				<div className="zp-revealed-note">
					<span>Solution affichée</span>
					<button className="zp-replay" onClick={() => newGame(diffKey)}>Rejouer</button>
				</div>
				)
			) : (
				<p className="zp-help">
					Glisse depuis le 1 pour tracer un chemin qui passe par tous les nombres dans l'ordre et
					remplit toutes les cases. Repars d'une case du tracé pour reprendre à partir de là.
				</p>
			)}
		</div>
	);
}

/* ---------- Styles (Ludiven charte + dark mode) ---------- */

const CSS = `
.zp-root {
  --zp-accent: var(--accent-regular);
  --zp-ok: #2f9e6f;
  --zp-bad: #d9534f;
  --zp-wall: var(--gray-0);
  /* Fluid cell: the board fills its (capped) container, so bigger grids get
     smaller cells and the board never exceeds mobile width. */
  --zp-cell: calc(100cqw / var(--n, 5));
  --zp-stroke: calc(var(--zp-cell) * 0.34);

  width: 100%;
  max-width: 520px;
  margin-inline: auto;
  color: var(--gray-0);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.zp-daily-tag {
  text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500;
  margin-bottom: 0.75rem;
}

.zp-bar {
  width: 100%;
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  margin-bottom: 1rem;
}
.zp-bar-daily { justify-content: center; }

.zp-actions {
  display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;
  margin-bottom: 1rem;
}
.zp-act {
  border: 1.5px solid var(--gray-700);
  background: transparent;
  color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px;
  border-radius: 999px; padding: 6px 14px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.zp-act:hover { background: var(--gray-800); border-color: var(--zp-accent); color: var(--link-color); }

.zp-revealed-note {
  display: flex; align-items: center; gap: 14px;
  margin-top: 1.25rem;
  color: var(--gray-300); font-size: 14px; font-weight: 500;
}
.zp-bar-right { display: flex; align-items: center; gap: 0.5rem; }
.zp-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.zp-pill {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.zp-pill.active { background: var(--zp-accent); color: var(--accent-text-over); border-color: var(--zp-accent); }
.zp-timer {
  font-variant-numeric: tabular-nums; font-weight: 700; font-size: 16px;
  background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 6px 14px;
}
.zp-new {
  border: none; background: var(--gray-800); color: var(--gray-0);
  font-size: 16px; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; font-weight: 700; line-height: 1;
}

.zp-boardwrap {
  position: relative;
  width: 100%;
  max-width: 420px;
  margin-inline: auto;
  container-type: inline-size;
}
/* Raked white sand around the path, like the zen garden the game card is set in. */
.zp-boardwrap::before {
  content: ''; position: absolute; inset: -15px; border-radius: 14px; pointer-events: none;
  background: repeating-linear-gradient(90deg, #efe8d9 0 5px, #dbd0ba 5px 6px);
  box-shadow: inset 0 0 12px rgba(120, 105, 80, 0.35), 0 10px 20px -14px rgba(0, 0, 0, 0.45);
}
.zp-loading {
  display: flex; align-items: center; justify-content: center;
  width: 100%; aspect-ratio: 1 / 1;
  color: var(--gray-300); font-weight: 600;
}
.zp-board {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  display: grid;
  border: 2.5px solid var(--gray-100);
  border-radius: 8px;
  overflow: hidden;
  background: var(--gray-999);
  touch-action: none;
  user-select: none;
}
.zp-cell {
  position: relative;
  width: 100%; height: 100%; min-width: 0;
  box-sizing: border-box;
  border-right: 1px solid var(--gray-800);
  border-bottom: 1px solid var(--gray-800);
  display: flex; align-items: center; justify-content: center;
}
.zp-cell.on { background: var(--accent-overlay); }
.zp-num {
  position: relative; z-index: 2;
  width: calc(var(--zp-cell) * 0.66); height: calc(var(--zp-cell) * 0.66);
  display: flex; align-items: center; justify-content: center;
  border-radius: 50%;
  background: var(--gray-0); color: var(--gray-999);
  font-weight: 700; font-size: calc(var(--zp-cell) * 0.36);
}
.zp-num.err { background: var(--zp-bad); color: #fff; }
.zp-line { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; }

.zp-board.blurred { filter: blur(5px); opacity: 0.45; pointer-events: none; }
.zp-overlay {
  position: absolute; inset: -8px; z-index: 2;
  display: flex; align-items: center; justify-content: center;
  animation: zp-fade 0.25s ease;
}
.zp-overlay-card {
  background: var(--gray-999); border: 2px solid var(--zp-accent);
  border-radius: 16px; padding: 16px 24px; box-shadow: var(--shadow-lg);
}
.zp-startbtn {
  border: none; background: var(--zp-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 18px;
  border-radius: 999px; padding: 14px 40px; cursor: pointer; box-shadow: var(--shadow-lg);
}
.zp-daily-won {
  text-align: center; font-size: 16px; color: var(--gray-0); margin: 0 0 0.75rem;
}
.zp-daily-won strong { color: var(--link-color); font-variant-numeric: tabular-nums; }

.zp-help { max-width: 420px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin-top: 1.25rem; }

.zp-hint-note {
  max-width: 420px;
  margin: 1rem auto 0;
  text-align: center;
  font-size: 13px;
  line-height: 1.5;
  color: var(--zp-ok);
  background: var(--accent-overlay);
  border: 1px solid var(--zp-ok);
  border-radius: 12px;
  padding: 8px 14px;
}

.zp-win {
  position: absolute; inset: -8px; z-index: 10; display: flex; align-items: flex-end; justify-content: center;
  padding-bottom: 10px; border-radius: 16px; animation: zp-fade 0.25s ease;
}
.zp-wincard { background: var(--gray-999); border: 2px solid var(--zp-accent); border-radius: 20px; padding: 26px 34px; text-align: center; box-shadow: var(--shadow-lg); }
.zp-wincard h2 { font-family: var(--font-brand); font-weight: 600; margin: 6px 0 2px; font-size: 24px; color: var(--gray-0); }
.zp-winmark { font-size: 30px; }
.zp-wintime { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 4px 0 0; color: var(--link-color); }
.zp-windiff { color: var(--gray-300); font-size: 13px; margin: 2px 0 14px; }
.zp-replay { border: none; background: var(--zp-accent); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 26px; cursor: pointer; }

@keyframes zp-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .zp-win, .zp-overlay { animation: none; } }
`;
