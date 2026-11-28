import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { fmtCentis } from '../../lib/scoreFormat';
import { trackGame } from '../../lib/analytics';
import { diffKeys } from '../../lib/difficulty';
import { mulberry32 } from '../prng';
import {
	getDaily,
	dailyWeekdayLabel,
	loadDailyRun,
	saveDailyRun,
	type DailyRun,
} from '../../lib/leaderboard';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ModeToggle from '../../components/ModeToggle';
import Celebration, { useCelebration } from '../../components/Celebration';
import GiveUp, { RevealNote } from '../../components/GiveUp';
import { useLevels } from '../../lib/useLevels';
import { usePlayClock } from '../../lib/usePlayClock';
import { useHintGate } from '../useHintGate';
import { reinesLevels } from './levels';
import {
	DIFFS,
	generateReines,
	findConflicts,
	findHint,
	applyHint,
	regionColor,
	type ReinesPuzzle,
	type ConflictReason,
	type CellState,
} from './engine';

const REASON_LABEL: Record<ConflictReason, string> = {
	ligne: 'sur la même ligne',
	colonne: 'sur la même colonne',
	zone: 'dans la même zone',
	contact: 'qui se touchent',
};

/* =====================================================
   REINES (LinkedIn "Queens") — React island.
   One queen per row, column and colour region; no two
   queens adjacent. Engine lives in ./engine (pure, tested).
   ===================================================== */

type Status = 'playing' | 'won';

const emptyMarks = (n: number): CellState[][] =>
	Array.from({ length: n }, () => new Array(n).fill(0) as CellState[]);

/* Daily-run state is versioned: GEN_V bumps with the generator, so marks saved
   for a grid built by an older engine are discarded instead of restored onto a
   different board (same seed, different regions). */
const GEN_V = 3;
const packMarks = (marks: CellState[][]) => ({ v: GEN_V, marks });
const unpackMarks = (state: unknown, n: number): CellState[][] => {
	const s = state as { v?: number; marks?: CellState[][] } | null;
	return s && s.v === GEN_V && Array.isArray(s.marks) && s.marks.length === n
		? s.marks
		: emptyMarks(n);
};

const fmtTime = fmtCentis;

// Daily challenge: seed + difficulty come from the server (same for everyone).
const DIFF_ORDER = ['facile', 'moyen', 'difficile'] as const;

export default function ReinesGame({ gameId }: { gameId: string }) {
	const [diffKey, setDiffKey] = useState<keyof typeof DIFFS>('facile');
	const [puzzle, setPuzzle] = useState<ReinesPuzzle>(() => generateReines(DIFFS.facile));
	const [marks, setMarks] = useState<CellState[][]>(() => emptyMarks(DIFFS.facile.size));
	const [status, setStatus] = useState<Status>('playing');
	const [started, setStarted] = useState(false);
	const [revealed, setRevealed] = useState(false);
	const [hinted, setHinted] = useState<Set<string>>(() => new Set());
	const [elapsed, setElapsed] = useState(0);
	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	const [alreadyPlayed, setAlreadyPlayed] = useState(false); // daily already completed today
	const [hintNote, setHintNote] = useState(''); // explanation of the last hint
	const startRef = useRef<number>(0);
	const dailySeedRef = useRef<{ seed: number; diffIndex: number } | null>(null);
	const skipBackstopRef = useRef<ReinesPuzzle | null>(null); // puzzle whose marks were pre-restored (daily resume)
	const lv = useLevels(gameId, reinesLevels);
	const timed = daily || lv.playing; // both race the chrono → hints on a cooldown
	const gate = useHintGate(timed, status === 'playing' && started && !revealed);

	const { size, regions } = puzzle;

	// Backstop: marks always match the current puzzle (no possible desync).
	// Skip when marks were intentionally restored for this puzzle (daily resume).
	useEffect(() => {
		if (skipBackstopRef.current === puzzle) return;
		setMarks(emptyMarks(puzzle.size));
	}, [puzzle]);

	const newGame = useCallback((key: keyof typeof DIFFS) => {
		const d = DIFFS[key];
		setDaily(false);
		setAlreadyPlayed(false);
		setHintNote('');
		setDiffKey(key);
		setPuzzle(generateReines(d));
		setMarks(emptyMarks(d.size));
		setStatus('playing');
		setStarted(false);
		setRevealed(false);
		setHinted(new Set());
		setElapsed(0);
	}, []);

	/* Levels mode: start a level from its config; grade on solve. */
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		const p = generateReines(cfg.size, mulberry32(cfg.seed));
		setDaily(false);
		skipBackstopRef.current = p; // we size marks here, don't let the backstop double-reset
		setPuzzle(p);
		setMarks(emptyMarks(cfg.size.size));
		setStatus('playing');
		setRevealed(false);
		setHinted(new Set());
		setHintNote('');
		setStarted(false); // ready-gate: blurred board + ▶ Commencer starts the chrono
		setElapsed(0);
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

	// Grade the level once it is solved (win → time).
	useEffect(() => {
		if (!lv.playing) return;
		if (status === 'won') lv.finish({ won: true, score: Math.round((Date.now() - startRef.current) / 10), raw: { size } });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lv.playing, status]);

	/* Daily challenge: one attempt per device, resumable. Server-issued seed + difficulty. */
	const startDaily = useCallback(async () => {
		setDaily(true);
		setRevealed(false);
		setHinted(new Set());

		const run = loadDailyRun(gameId);
		if (run && run.seed != null) {
			// Resume or lock the existing attempt — regenerate from the stored seed (no fetch).
			const di = run.diffIndex ?? 0;
			const dk = DIFF_ORDER[di] ?? 'facile';
			dailySeedRef.current = { seed: run.seed, diffIndex: di };
			setDailyLoading(false);
			setDiffKey(dk);
			const p = generateReines(DIFFS[dk], mulberry32(run.seed));
			skipBackstopRef.current = p; // keep the restored marks, don't clear them
			setPuzzle(p);
			setMarks(unpackMarks(run.state, p.size));
			setStarted(true);
			if (run.done && run.abandoned) {
				// Gave up earlier today: the stored marks ARE the solution, and it never won.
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
		setStatus('playing');
		setStarted(false);
		setElapsed(0);
		setDailyLoading(true);
		const { seed, diffIndex } = await getDaily(gameId);
		dailySeedRef.current = { seed, diffIndex };
		const dk = DIFF_ORDER[diffIndex] ?? 'facile';
		setDiffKey(dk);
		const p = generateReines(DIFFS[dk], mulberry32(seed));
		skipBackstopRef.current = p; // we size marks here, don't let the backstop double-reset
		setPuzzle(p);
		setMarks(emptyMarks(DIFFS[dk].size));
		setDailyLoading(false);
	}, [gameId]);

	const { celebrating, showWin } = useCelebration(status === 'won');

	/* Commencer: consumes the attempt and starts the chrono. */
	const startTimer = useCallback(() => {
		const now = Date.now();
		startRef.current = now;
		setStarted(true);
		setElapsed(0);
		trackGame(gameId, 'game_started');
		if (daily) {
			const sd = dailySeedRef.current;
			const dk = DIFF_ORDER[sd?.diffIndex ?? 0] ?? 'facile';
			saveDailyRun(gameId, {
				startedAt: now,
				done: false,
				seed: sd?.seed,
				diffIndex: sd?.diffIndex,
				state: packMarks(emptyMarks(DIFFS[dk].size)),
			});
		}
	}, [gameId, daily]);

	/* Clear my entries without resetting the attempt (chrono keeps running). */
	const resetDailyEntries = useCallback(() => {
		const sd = dailySeedRef.current;
		const dk = DIFF_ORDER[sd?.diffIndex ?? 0] ?? 'facile';
		const cleared = emptyMarks(DIFFS[dk].size);
		setMarks(cleared);
		setHinted(new Set());
		setHintNote('');
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: packMarks(cleared),
		});
	}, [gameId]);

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

	const queens = useMemo(() => {
		const out: [number, number][] = [];
		for (let r = 0; r < size; r++)
			for (let c = 0; c < size; c++) if (marks[r]?.[c] === 2) out.push([r, c]);
		return out;
	}, [marks, size]);

	/* Conflicting queens (same row / col / region / adjacent) — pure & tested. */
	const conflictInfo = useMemo(() => findConflicts(regions, queens), [regions, queens]);
	const conflicts = conflictInfo.cells;
	const conflictMessage = useMemo(() => {
		if (conflictInfo.reasons.size === 0) return '';
		const parts = [...conflictInfo.reasons].map((r) => REASON_LABEL[r]);
		return `Conflit : des cocottes ${parts.join(' · ')}.`;
	}, [conflictInfo]);

	/* Ground-truth diagnostic: if a "zone" conflict ever fires, dump the real
	   region ids so a screenshot dispute can be settled from data, not pixels. */
	useEffect(() => {
		if (import.meta.env.DEV && conflictInfo.reasons.has('zone')) {
			console.warn('[Reines] conflit "zone" — regions des reines :', {
				size,
				queens: queens.map(([r, c]) => ({ r, c, region: regions[r]?.[c] })),
				conflictRegions: [...conflictInfo.regions],
				regions,
			});
		}
	}, [conflictInfo, queens, regions, size]);

	/* Win: n queens, no conflicts. */
	useEffect(() => {
		if (status === 'won' || revealed) return;
		if (daily && !started) return; // skip win-check on a daily not yet started
		if (lv.active && !lv.playing) return; // levels grid open, not playing
		if (queens.length === size && conflicts.size === 0) {
			setStatus('won');
			trackGame(gameId, 'game_won');
		}
	}, [queens, conflicts, size, status, revealed, gameId, daily, started, lv.active, lv.playing]);

	/* Persist the in-progress daily attempt (resume after reload). */
	useEffect(() => {
		if (!daily || !started || status === 'won' || revealed) return;
		const sd = dailySeedRef.current;
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: packMarks(marks),
		});
	}, [daily, started, status, revealed, marks, gameId]);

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
			state: packMarks(marks),
		};
		saveDailyRun(gameId, snapshot);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [daily, status, alreadyPlayed, gameId]);

	const cycle = useCallback(
		(r: number, c: number) => {
			if (status === 'won' || revealed || ((daily || lv.playing) && !started)) return;
			setMarks((prev) => {
				const next = prev.map((row) => [...row]) as CellState[][];
				next[r][c] = (((next[r][c] + 1) % 3) as CellState);
				return next;
			});
			setHinted((prev) => {
				if (!prev.has(`${r},${c}`)) return prev;
				const n = new Set(prev);
				n.delete(`${r},${c}`);
				return n;
			});
			if (!started) {
				startRef.current = Date.now();
				setStarted(true);
				trackGame(gameId, 'game_started');
			}
		},
		[status, started, revealed, daily, gameId, lv.playing],
	);

	/* Hint: deduce the next logical move and explain the technique. */
	const hint = useCallback(() => {
		if (status === 'won' || revealed || !gate.ready) return;
		const h = findHint(marks, puzzle);
		if (!h) return;
		gate.consume();
		setMarks((prev) => applyHint(prev, h));
		setHinted((prev) => new Set(prev).add(`${h.r},${h.c}`));
		setHintNote(h.reason);
		if (!started) {
			startRef.current = Date.now();
			setStarted(true);
			trackGame(gameId, 'game_started');
		}
		trackGame(gameId, 'hint_used');
	}, [status, revealed, puzzle, marks, started, gameId, gate]);

	/* Reveal the full solution (does not count as a win). */
	const reveal = useCallback(() => {
		if (status === 'won' || revealed) return;
		const { solution } = puzzle;
		const next = emptyMarks(size);
		for (let r = 0; r < size; r++) next[r][solution[r]] = 2;
		setMarks(next);
		setRevealed(true);
		trackGame(gameId, 'solution_shown');
	}, [status, revealed, puzzle, size, gameId]);

	/* Daily give-up: show the solution and close the attempt — nothing is submitted. */
	const giveUp = useCallback(() => {
		const solved = emptyMarks(size);
		for (let r = 0; r < size; r++) solved[r][puzzle.solution[r]] = 2;
		const sd = dailySeedRef.current;
		setMarks(solved);
		setHinted(new Set());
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
			state: packMarks(solved),
		});
		trackGame(gameId, 'solution_shown');
	}, [puzzle, size, gameId]);

	const thin = '1px solid var(--rn-line)';
	const thick = '3px solid var(--rn-line-strong)';

	return (
		<div className="rn-root" style={{ ['--n' as string]: size }}>
			<style>{CSS}</style>

			<ModeToggle
				daily={daily}
				onFree={() => { if (lv.active) { lv.exit(); newGame(diffKey); } else if (daily) newGame(diffKey); }}
				onDaily={() => { lv.exit(); startDaily(); }}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			{daily && (
				<div className="rn-daily-tag">
					{dailyLoading
						? 'Préparation du défi…'
						: `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label}`}
				</div>
			)}

			{lv.active && (
				<div className="rn-daily-tag">
					{lv.menu
						? 'Progression — réussis un niveau pour débloquer le suivant'
						: `Niveau ${lv.level} · ${size}×${size} · ${reinesLevels.starHint(lv.level).three} pour ★★★`}
				</div>
			)}

			{!daily && !lv.active && (
				<div className="rn-pills" role="tablist" aria-label="Difficulté">
					{diffKeys(DIFFS, gameId).map((k) => (
						<button
							key={k}
							role="tab"
							aria-selected={diffKey === k}
							className={`rn-pill ${diffKey === k ? 'active' : ''}`}
							onClick={() => newGame(k)}
						>
							{DIFFS[k].label}
						</button>
					))}
				</div>
			)}

			<div className="rn-bar">
				<div className="rn-bar-right">
					<div className="rn-timer chrono">{fmtTime(elapsed)}</div>
					{!daily && !lv.active && (
						<button className="rn-new" onClick={() => newGame(diffKey)} aria-label="Nouvelle grille">
							↻
						</button>
					)}
				</div>
			</div>

			{status !== 'won' && !revealed && (
				<div className="rn-actions">
					<button className="rn-act" onClick={hint} disabled={!gate.ready || (timed && !started)}>{gate.label}</button>
					{!daily && !lv.active && elapsed >= 60 && (
						<button className="rn-act" onClick={reveal}>👁 Voir la solution</button>
					)}
				</div>
			)}

			{daily && started && status === 'playing' && !revealed && (
				<div className="rn-actions">
					<button className="rn-act" onClick={resetDailyEntries}>↺ Vider mes saisies</button>
				</div>
			)}

			{daily && started && !revealed && status !== 'won' && <GiveUp onGiveUp={giveUp} />}

			{daily && status === 'won' && (
				<div className="rn-daily-won">
					{alreadyPlayed ? (
						<>Défi du jour déjà relevé · <strong>{fmtTime(elapsed)}</strong> — reviens demain&nbsp;!</>
					) : (
						<>🎉 Résolu en <strong>{fmtTime(elapsed)}</strong></>
					)}
				</div>
			)}

			{lv.active && lv.menu && <LevelSelect progress={lv.progress} onPick={startLevel} onClose={closeLevels} />}
			<div className="rn-boardwrap" style={{ ['--n' as string]: size }}>
				{celebrating && !lv.active && <Celebration />}
				<div
					className={`rn-board ${(daily || lv.playing) && !started ? 'blurred' : ''}`}
					style={{ gridTemplateColumns: `repeat(${size}, var(--rn-cell))` }}
				>
					{Array.from({ length: size }).map((_, r) =>
						Array.from({ length: size }).map((_, c) => {
							const st = marks[r][c];
							const bad = st === 2 && conflicts.has(`${r},${c}`);
							return (
								<button
									key={`${r}-${c}`}
									data-region={regions[r][c]}
									className={[
										'rn-cell',
										bad ? 'bad' : '',
										conflictInfo.regions.has(regions[r][c]) ? 'creg' : '',
										status === 'won' || revealed ? 'wondone' : '',
										hinted.has(`${r},${c}`) ? 'hinted' : '',
									].join(' ')}
									style={{
										backgroundColor: regionColor(regions[r][c]),
										borderRight:
											c === size - 1 ? 'none' : regions[r][c] !== regions[r][c + 1] ? thick : thin,
										borderBottom:
											r === size - 1 ? 'none' : regions[r][c] !== regions[r + 1][c] ? thick : thin,
									}}
									onClick={() => cycle(r, c)}
									aria-label={`Ligne ${r + 1}, colonne ${c + 1}${
										st === 2 ? ', cocotte' : st === 1 ? ', marquée' : ', vide'
									}`}
									disabled={status === 'won' || revealed || ((daily || lv.playing) && !started)}
								>
									{st === 2 ? <span className="rn-cocotte" aria-hidden="true">🐔</span> : st === 1 ? '✕' : ''}
								</button>
							);
						}),
					)}
				</div>

				{daily && dailyLoading && (
					<div className="rn-overlay">
						<div className="rn-overlay-card"><p className="rn-windiff">Préparation du défi…</p></div>
					</div>
				)}

				{((daily && !dailyLoading) || lv.playing) && !started && status !== 'won' && (
					<div className="rn-overlay">
						<button className="rn-startbtn" onClick={startTimer}>
							{lv.playing ? `▶ Niveau ${lv.level} — Commencer` : '▶ Commencer'}
						</button>
					</div>
				)}

				{showWin && !daily && !lv.active && (
					<div className="rn-win" role="dialog" aria-label="Grille résolue">
						<div className="rn-wincard">
							<div className="rn-winmark"><span className="rn-cocotte">🐔</span></div>
							<h2>Couronné !</h2>
							<p className="rn-wintime">{fmtTime(elapsed)}</p>
							<p className="rn-windiff">{DIFFS[diffKey].label} · {size}×{size}</p>
							<button className="rn-replay" onClick={() => newGame(diffKey)}>
								Rejouer
							</button>
						</div>
					</div>
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={reinesLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={lv.won ? `Résolu en ${fmtTime(elapsed)}` : undefined}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}
			</div>

			{hintNote && (
				<p className="rn-hint-note" aria-live="polite">💡 {hintNote}</p>
			)}

			{daily && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={status === 'won' && !revealed ? elapsed : undefined} />
			)}

			{!daily && !lv.active && <LeaderboardCorner game={gameId} metric="time" />}

			{revealed && !lv.active ? (
				daily ? (
					<RevealNote />
				) : (
				<div className="rn-revealed-note">
					<span>Solution affichée</span>
					<button className="rn-replay" onClick={() => newGame(diffKey)}>Rejouer</button>
				</div>
				)
			) : (
				<>
					<p className="rn-msg" role="status" aria-live="polite">{conflictMessage}</p>

					<p className="rn-help">
						Touche une case pour cycler : vide → croix → cocotte couronnée 🐔. Place exactement une
						cocotte par ligne, colonne et couleur, sans que deux cocottes se touchent (même en diagonale).
					</p>
				</>
			)}
		</div>
	);
}

/* ---------- Styles (Ludiven charte + dark mode) ---------- */

const CSS = `
.rn-root {
  --rn-accent: var(--accent-regular);
  --rn-ok: #1f7a4d;
  --rn-bad: #d33a2c;
  --rn-ink: #23262e;            /* glyphs, readable on every pastel cell */
  --rn-line: rgba(35, 39, 48, 0.30);  /* visible cell grid, lighter than walls */
  --rn-line-strong: #2b2f3a;    /* region walls (theme-independent board) */
  --rn-cell: calc(100cqw / var(--n, 6));

  width: 100%;
  max-width: 520px;
  margin-inline: auto;
  color: var(--gray-0);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.rn-daily-tag {
  text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500;
  margin-bottom: 0.75rem;
}

.rn-bar {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.rn-bar-right { display: flex; align-items: center; gap: 0.5rem; }
.rn-pills { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; margin-bottom: 0.75rem; }
.rn-pill {
  border: 1.5px solid var(--gray-700);
  background: transparent;
  color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px;
  border-radius: 999px; padding: 6px 12px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.rn-pill.active { background: var(--rn-accent); color: var(--accent-text-over); border-color: var(--rn-accent); }
.rn-timer {
  font-variant-numeric: tabular-nums; font-weight: 700; font-size: 16px;
  background: var(--gray-900); color: var(--gray-0);
  border-radius: 999px; padding: 6px 14px;
}
.rn-new {
  border: none; background: var(--rn-accent); color: var(--accent-text-over);
  font-size: 18px; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; font-weight: 700; line-height: 1;
}

.rn-actions {
  display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-bottom: 1rem;
}
.rn-act {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px;
  border-radius: 999px; padding: 6px 14px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.rn-act:hover { background: var(--gray-800); border-color: var(--rn-accent); color: var(--rn-accent); }

.rn-revealed-note {
  display: flex; align-items: center; gap: 14px; margin-top: 1.5rem;
  color: var(--gray-300); font-size: 14px; font-weight: 500;
}

.rn-boardwrap {
  position: relative;
  width: 100%;
  max-width: calc(56px * var(--n, 6));
  margin-inline: auto;
  container-type: inline-size;
}
/* Gilded frame, like the throne hall the game card is set in. */
.rn-boardwrap::before {
  content: '';
  position: absolute;
  inset: -13px;
  border-radius: 16px;
  pointer-events: none;
  background: linear-gradient(155deg, #f0d489, #c39442 42%, #8d6524);
  box-shadow: 0 12px 26px -14px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 245, 214, 0.75);
}
.rn-board {
  position: relative;
  width: 100%;
  display: grid;
  border: 3px solid var(--rn-line-strong);
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}
.rn-cell {
  position: relative;
  width: var(--rn-cell); height: var(--rn-cell);
  box-sizing: border-box; border: none;
  font: inherit; font-weight: 700;
  font-size: calc(var(--rn-cell) * 0.55);
  line-height: 1;
  color: var(--rn-ink);
  cursor: pointer; padding: 0;
  display: flex; align-items: center; justify-content: center;
  transition: filter 0.08s ease;
}
.rn-cell:active { filter: brightness(0.93); }
/* A crowned cocotte marks a placed "reine": the hen with a small crown on its head. */
.rn-cocotte { position: relative; display: inline-flex; line-height: 1; }
.rn-cocotte::before {
  content: '👑'; position: absolute; left: 50%; top: -0.28em;
  transform: translateX(-50%); font-size: 0.5em; pointer-events: none;
}
/* Whole offending region washed red -> reads as one connected blob. */
.rn-cell.creg { background-image: linear-gradient(rgba(211, 58, 44, 0.34), rgba(211, 58, 44, 0.34)); }
.rn-cell.bad { color: var(--rn-bad); box-shadow: inset 0 0 0 3px var(--rn-bad); z-index: 1; }
.rn-cell.wondone { color: var(--rn-ok); }
.rn-cell.hinted { color: var(--rn-ok); }

.rn-msg {
  min-height: 1.2em; margin-top: 1rem; text-align: center;
  color: var(--rn-bad); font-weight: 600; font-size: 13.5px;
}
.rn-help {
  max-width: 420px; text-align: center; color: var(--gray-300);
  font-size: 12.5px; line-height: 1.5; margin-top: 0.5rem;
}
.rn-hint-note {
  max-width: 420px; margin: 1rem auto 0; text-align: center;
  font-size: 13px; line-height: 1.5; color: var(--rn-ok);
  background: var(--accent-overlay); border: 1px solid var(--rn-ok);
  border-radius: 12px; padding: 8px 14px;
}

.rn-win {
  position: absolute; inset: -8px;
  display: flex; align-items: flex-end; justify-content: center;
  padding-bottom: 10px; border-radius: 16px;
  animation: rn-fade 0.25s ease;
}
.rn-wincard {
  background: var(--gray-999); border: 2px solid var(--rn-accent);
  border-radius: 20px; padding: 26px 34px; text-align: center; box-shadow: var(--shadow-lg);
}
.rn-wincard h2 {
  font-family: var(--font-brand); font-weight: 600; margin: 6px 0 2px; font-size: 24px; color: var(--gray-0);
}
.rn-winmark { font-size: 30px; }
.rn-wintime {
  font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 4px 0 0; color: var(--rn-accent);
}
.rn-windiff { color: var(--gray-300); font-size: 13px; margin: 2px 0 14px; }
.rn-replay {
  border: none; background: var(--rn-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 26px; cursor: pointer;
}

.rn-board.blurred { filter: blur(5px); opacity: 0.45; pointer-events: none; }
.rn-overlay {
  position: absolute; inset: -8px; z-index: 2;
  display: flex; align-items: center; justify-content: center;
  animation: rn-fade 0.25s ease;
}
.rn-overlay-card {
  background: var(--gray-999); border: 2px solid var(--rn-accent);
  border-radius: 16px; padding: 16px 24px; box-shadow: var(--shadow-lg);
}
.rn-startbtn {
  border: none; background: var(--rn-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 18px;
  border-radius: 999px; padding: 14px 40px; cursor: pointer; box-shadow: var(--shadow-lg);
}
.rn-daily-won {
  text-align: center; font-size: 16px; color: var(--gray-0); margin: 0 0 0.75rem;
}
.rn-daily-won strong { color: var(--rn-accent); font-variant-numeric: tabular-nums; }
/* Dark theme: --accent-regular stays dark purple (about 2:1 on the night grounds); its light purple reads. */
.theme-dark .rn-act:hover, .theme-dark .rn-wintime, .theme-dark .rn-daily-won strong { color: var(--accent-dark); }

@keyframes rn-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .rn-cell, .rn-win, .rn-overlay { transition: none; animation: none; } }
`;
