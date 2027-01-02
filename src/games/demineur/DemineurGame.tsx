import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
	SIZES,
	DIFFS,
	generateDemineur,
	findHint,
	reveal,
	revealSolution,
	isWin,
	isLose,
	emptyState,
	HIDDEN,
	REVEALED,
	FLAGGED,
	type DemineurPuzzle,
	type PlayerGrid,
} from './engine';
import { mulberry32 } from '../prng';
import { trackGame } from '../../lib/analytics';
import { dailyWeekdayLabel, loadDailyRun, saveDailyRun, type DailyRun } from '../../lib/leaderboard';
import { drawDaily, useDailyLeft } from '../../lib/modePick';
import { restore } from '../../lib/savedState';
import { formatScore, fmtCentis } from '../../lib/scoreFormat';
import { DAILY_LB } from '../../data/dailyLb';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ModeToggle from '../../components/ModeToggle';
import Celebration, { useCelebration } from '../../components/Celebration';
import GiveUp, { RevealNote } from '../../components/GiveUp';
import { useLevels } from '../../lib/useLevels';
import { usePlayClock } from '../../lib/usePlayClock';
import { demineurLevels } from './levels';
import { useHintGate } from '../useHintGate';
import { withExpert } from '../../lib/difficulty';

/* =====================================================
   DÉMINEUR LOGIQUE — React island.
   No-guess minesweeper: a guaranteed-safe 0-opening is
   auto-revealed; every board is solvable by deduction.
   Reveal cells, flag mines (right-click / flag mode);
   a mine = game over. Engine is pure/tested.
   ===================================================== */

type Status = 'playing' | 'won' | 'lost';
type DiffKey = keyof typeof SIZES; // size + technique in one axis

const DIFF_ORDER: DiffKey[] = ['facile', 'moyen', 'difficile'];

// Daily leaderboard (metric 'time'): winners submit their time; losers submit LOSS_OFFSET + bombs
// remaining, so every loss ranks after every win, ordered by fewest bombs left.
const LOSS_OFFSET = 100000;

const fmtTime = fmtCentis;

const flagCount = (g: PlayerGrid): number =>
	g.reduce((a, row) => a + row.filter((v) => v === FLAGGED).length, 0);

const openedStart = (p: DemineurPuzzle): PlayerGrid => reveal(emptyState(p.size), p, p.start);

export default function DemineurGame({ gameId }: { gameId: string }) {
	const [diffKey, setDiffKey] = useState<DiffKey>('facile');
	const [puzzle, setPuzzle] = useState<DemineurPuzzle>(() => generateDemineur(SIZES.facile, DIFFS.facile));
	// Open the safe start zone immediately (free mode) so the player never starts blind.
	const [grid, setGrid] = useState<PlayerGrid>(() => openedStart(puzzle));
	const [status, setStatus] = useState<Status>('playing');
	const [started, setStarted] = useState(false);
	const [revealed, setRevealed] = useState(false);
	const [flagMode, setFlagMode] = useState(false);
	const [hinted, setHinted] = useState<Set<string>>(() => new Set());
	const [elapsed, setElapsed] = useState(0);
	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	useDailyLeft(setDailyLoading);
	const [alreadyPlayed, setAlreadyPlayed] = useState(false);
	const [hintNote, setHintNote] = useState('');
	const startRef = useRef<number>(0);
	const preRevealRef = useRef<PlayerGrid | null>(null); // grid as it stood when the run ended
	const dailySeedRef = useRef<{ seed: number; diffIndex: number } | null>(null);
	const lv = useLevels(gameId, demineurLevels);

	const { size, mineCount } = puzzle;
	const over = status === 'won' || status === 'lost' || revealed;
	const timed = daily || lv.playing; // both race the chrono → hints on a cooldown
	const gate = useHintGate(timed, status === 'playing' && started && !revealed);

	/* Levels mode: start a level from its config; grade on win/lose. */
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		const p = generateDemineur(cfg.sizeLvl, cfg.diff, mulberry32(cfg.seed));
		setDaily(false);
		setPuzzle(p);
		setGrid(openedStart(p));
		setStatus('playing');
		setRevealed(false);
		preRevealRef.current = null;
		setFlagMode(false);
		setHinted(new Set());
		setHintNote('');
		setStarted(false); // ready-gate: blurred board + ▶ Commencer starts the chrono
		setElapsed(0);
	}, [lv]);

	const armLevels = useCallback(() => {
		setDaily(false);
		lv.enter();
	}, [lv]);

	// Levels is the default landing: resume at the next unlocked level (grid once all cleared).
	// A ?defi deep link opens the daily instead — skip auto-resume then.
	useEffect(() => {
		const params = new URLSearchParams(location.search);
		if (params.has('defi') || params.get('mode') === 'defi' || params.get('mode') === 'daily') return;
		void lv.resume().then((next) => { if (next != null) startLevel(next); });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Grade the level once it ends (win → time, mine → fail).
	useEffect(() => {
		if (!lv.playing) return;
		if (status === 'won') lv.finish({ won: true, score: Math.round((Date.now() - startRef.current) / 10), raw: { size, mineCount } });
		else if (status === 'lost') lv.finish({ won: false, score: 0 });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lv.playing, status]);

	const newGame = useCallback((dk: DiffKey) => {
		const p = generateDemineur(SIZES[dk], DIFFS[dk]);
		setDaily(false);
		setAlreadyPlayed(false);
		setHintNote('');
		setDiffKey(dk);
		setPuzzle(p);
		setGrid(openedStart(p)); // free mode: show the safe opening immediately
		setStatus('playing');
		setStarted(false);
		setRevealed(false);
		preRevealRef.current = null;
		setFlagMode(false);
		setHinted(new Set());
		setElapsed(0);
	}, []);
	const closeLevels = useCallback(() => {
		if (!lv.close()) newGame(diffKey);
	}, [lv, newGame, diffKey]);

	/* Daily challenge: one attempt per device, resumable. Server-issued seed + difficulty. */
	const startDaily = useCallback(async () => {
		setDaily(true);
		setRevealed(false);
		preRevealRef.current = null;
		setHinted(new Set());
		setFlagMode(false);
		setHintNote('');

		const run = loadDailyRun(gameId);
		if (run && run.seed != null) {
			const di = run.diffIndex ?? 0;
			const dk = DIFF_ORDER[di] ?? 'facile';
			dailySeedRef.current = { seed: run.seed, diffIndex: di };
			const p = generateDemineur(SIZES[dk], DIFFS[dk], mulberry32(run.seed));
			setDailyLoading(false);
			setDiffKey(dk);
			setPuzzle(p);
			const state = restore(run.state, emptyState(p.size));
			setGrid(state);
			setStarted(true);
			if (run.done) {
				setAlreadyPlayed(true);
				setStatus(isLose(state, p) ? 'lost' : 'won');
				setElapsed(run.finalTime ?? Math.round((Date.now() - run.startedAt) / 10));
			} else {
				setAlreadyPlayed(false);
				setStatus('playing');
				startRef.current = run.startedAt;
				setElapsed(Math.round((Date.now() - run.startedAt) / 10));
			}
			return;
		}

		// Fresh: fetch today's seed, arm the grid (Commencer not pressed yet).
		setAlreadyPlayed(false);
		setStatus('playing');
		setStarted(false);
		setElapsed(0);
		setDailyLoading(true);
		const { seed, diffIndex } = await drawDaily(gameId);
		dailySeedRef.current = { seed, diffIndex };
		const dk = DIFF_ORDER[diffIndex] ?? 'facile';
		const p = generateDemineur(SIZES[dk], DIFFS[dk], mulberry32(seed));
		setDiffKey(dk);
		setPuzzle(p);
		setGrid(emptyState(p.size)); // blurred until Commencer
		setDailyLoading(false);
	}, [gameId]);

	const { celebrating, showWin } = useCelebration(status === 'won');

	/* Commencer: open the safe start, consume the attempt, start the chrono. */
	const startTimer = useCallback(() => {
		const now = Date.now();
		startRef.current = now;
		const opened = openedStart(puzzle);
		setGrid(opened);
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
				state: opened,
			});
		}
	}, [gameId, puzzle, daily]);

	/* Clear my entries (chrono keeps running) — back to the opened start. */
	const resetDailyEntries = useCallback(() => {
		const opened = openedStart(puzzle);
		setGrid(opened);
		setHinted(new Set());
		setHintNote('');
		const sd = dailySeedRef.current;
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: opened,
		});
	}, [gameId, puzzle]);

	/* Timer */
	const ticking = status === 'playing' && started && !revealed;
	usePlayClock(startRef, ticking, daily ? gameId : null);
	useEffect(() => {
		if (!ticking) return;
		const id = setInterval(() => setElapsed(Math.round((Date.now() - startRef.current) / 10)), 50);
		return () => clearInterval(id);
	}, [ticking]);

	const begin = useCallback(() => {
		if (daily) return; // daily chrono starts via Commencer
		if (!started) {
			startRef.current = Date.now();
			setStarted(true);
			trackGame(gameId, 'game_started');
		}
	}, [daily, started, gameId]);

	/* Win / lose detection. */
	useEffect(() => {
		if (over) return;
		if (daily && !started) return;
		if (lv.active && !lv.playing) return; // levels grid open, not playing
		if (isLose(grid, puzzle)) {
			setStatus('lost');
			trackGame(gameId, 'game_over');
			return;
		}
		if (isWin(grid, puzzle)) {
			setStatus('won');
			trackGame(gameId, 'game_won');
		}
	}, [grid, over, puzzle, gameId, daily, started, lv.active, lv.playing]);

	/* Persist the in-progress daily attempt. */
	useEffect(() => {
		if (!daily || !started || status !== 'playing') return;
		const sd = dailySeedRef.current;
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: grid,
		});
	}, [daily, started, status, grid, gameId]);

	/* Lock the daily attempt when it ends (win submits a time; loss consumes it without one). */
	useEffect(() => {
		if (!daily || alreadyPlayed) return;
		if (status !== 'won' && status !== 'lost') return;
		const sd = dailySeedRef.current;
		const finalTime = status === 'won' ? Math.round((Date.now() - startRef.current) / 10) : undefined;
		const snapshot: DailyRun = {
			startedAt: startRef.current,
			done: true,
			finalTime,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: grid,
		};
		saveDailyRun(gameId, snapshot);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [daily, status, alreadyPlayed, gameId]);

	const removeHint = useCallback((r: number, c: number) => {
		setHinted((prev) => {
			if (!prev.has(`${r},${c}`)) return prev;
			const n = new Set(prev);
			n.delete(`${r},${c}`);
			return n;
		});
	}, []);

	const doReveal = useCallback(
		(r: number, c: number) => {
			if (over || ((daily || lv.playing) && !started)) return;
			if (grid[r][c] !== HIDDEN) return; // already revealed or flagged
			begin();
			setGrid((prev) => reveal(prev, puzzle, { r, c }));
			removeHint(r, c);
		},
		[over, daily, started, grid, begin, puzzle, removeHint, lv.playing],
	);

	const toggleFlag = useCallback(
		(r: number, c: number) => {
			if (over || ((daily || lv.playing) && !started)) return;
			if (grid[r][c] === REVEALED) return; // can't flag a revealed cell
			begin();
			setGrid((prev) => {
				const next = prev.map((row) => row.slice());
				next[r][c] = next[r][c] === FLAGGED ? HIDDEN : FLAGGED;
				return next;
			});
			removeHint(r, c);
		},
		[over, daily, started, grid, begin, removeHint, lv.playing],
	);

	const onCellClick = (r: number, c: number) => (flagMode ? toggleFlag(r, c) : doReveal(r, c));
	const onCellContext = (e: React.MouseEvent, r: number, c: number) => {
		e.preventDefault();
		toggleFlag(r, c);
	};

	/* Hint: apply the next forced deduction and explain it. */
	const hint = useCallback(() => {
		if (over || !gate.ready) return;
		const h = findHint(grid, puzzle);
		if (!h) return;
		gate.consume();
		setGrid((prev) => {
			let next = prev;
			if (h.value === 'safe') {
				for (const { r, c } of h.cells) next = reveal(next, puzzle, { r, c });
			} else {
				next = next.map((row) => row.slice());
				for (const { r, c } of h.cells) next[r][c] = FLAGGED;
			}
			return next;
		});
		setHinted((prev) => {
			const s = new Set(prev);
			for (const { r, c } of h.cells) s.add(`${r},${c}`);
			return s;
		});
		setHintNote(h.reason);
		begin();
		trackGame(gameId, 'hint_used');
	}, [over, grid, puzzle, begin, gameId, gate]);

	/* Reveal the full solution (does not count as a win). */
	const showSolution = useCallback(() => {
		if (revealed) return;
		preRevealRef.current = grid; // revealing flags every mine: keep the ranked loss where it was
		setGrid(revealSolution(puzzle));
		setRevealed(true);
		trackGame(gameId, 'solution_shown');
	}, [revealed, grid, puzzle, gameId]);

	const minesLeft = useMemo(() => mineCount - flagCount(grid), [mineCount, grid]);
	const lostMine = status === 'lost'; // render every mine as a bomb when lost

	// Bombs still to find = mines minus correctly-placed flags (wrong flags don't count).
	const bombsRemaining = useMemo(() => {
		const g = preRevealRef.current ?? grid;
		let found = 0;
		for (let r = 0; r < size; r++)
			for (let c = 0; c < size; c++) if (g[r][c] === FLAGGED && puzzle.mines[r][c]) found++;
		return mineCount - found;
	}, [grid, puzzle, size, mineCount]);

	// Daily submission: a win → time; a loss → still ranked, below all wins, by bombs remaining.
	const dailyValue =
		status === 'won' ? elapsed : status === 'lost' ? LOSS_OFFSET + bombsRemaining : undefined;
	const lbFormat = (v: number) => formatScore(DAILY_LB.demineur.fmt, v);

	return (
		<div className="dm-root" style={{ ['--n' as string]: size }}>
			<style>{CSS}</style>

			<ModeToggle
				daily={daily}
				onFree={() => { if (lv.active) { lv.exit(); newGame(diffKey); } else if (daily) newGame(diffKey); }}
				onDaily={() => { lv.exit(); startDaily(); }}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			{daily ? (
				<div className="dm-daily-tag">
					{dailyLoading
						? 'Préparation du défi…'
						: `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label} · ${size}×${size}`}
				</div>
			) : null}

			{lv.active && (
				<div className="dm-daily-tag">
					{lv.menu ? 'Progression — réussis un niveau pour débloquer le suivant' : `Niveau ${lv.level} · ${size}×${size} · ${mineCount} 💣`}
				</div>
			)}

			<div className="dm-bar">
				{!daily && !lv.active && (
					<div className="dm-pills" role="tablist" aria-label="Difficulté">
						{withExpert(DIFF_ORDER, gameId).map((k) => (
							<button
								key={k}
								role="tab"
								aria-selected={diffKey === k}
								className={`dm-pill ${diffKey === k ? 'active' : ''}`}
								onClick={() => newGame(k)}
							>
								{DIFFS[k].label}
							</button>
						))}
					</div>
				)}
				<div className="dm-bar-right">
					<div className="dm-mines" aria-label="Mines restantes">💣 {minesLeft}</div>
					<div className="dm-timer chrono">{fmtTime(elapsed)}</div>
					{!daily && !lv.active && (
						<button className="dm-new" onClick={() => newGame(diffKey)} aria-label="Nouvelle grille">
							↻
						</button>
					)}
				</div>
			</div>

			{!over && (!daily || started) && (
				<div className="dm-actions">
					<button
						className={`dm-act ${flagMode ? 'on' : ''}`}
						onClick={() => setFlagMode((v) => !v)}
						aria-pressed={flagMode}
					>
						🚩 Mode drapeau{flagMode ? ' : activé' : ''}
					</button>
					<button className="dm-act" onClick={hint} disabled={!gate.ready || (timed && !started)}>{gate.label}</button>
					{!daily && !lv.active && elapsed >= 60 && (
						<button className="dm-act" onClick={showSolution}>👁 Voir la solution</button>
					)}
					{daily && started && status === 'playing' && (
						<button className="dm-act" onClick={resetDailyEntries}>↺ Vider mes saisies</button>
					)}
				</div>
			)}

			{status === 'lost' && !lv.active && (
				<div className="dm-lost">
					💥 Mine touchée !{' '}
					{daily ? (
						<>Tu apparais au classement avec <strong>{bombsRemaining}</strong> bombe{bombsRemaining > 1 ? 's' : ''} restante{bombsRemaining > 1 ? 's' : ''} — reviens demain.</>
					) : (
						<>Partie perdue.</>
					)}
					<div className="dm-lost-actions">
						{!revealed && (daily
							? <GiveUp over onGiveUp={showSolution} />
							: <button className="dm-act" onClick={showSolution}>👁 Voir la solution</button>)}
						{!daily && <button className="dm-replay" onClick={() => newGame(diffKey)}>Rejouer</button>}
					</div>
				</div>
			)}

			{daily && status === 'won' && (
				<div className="dm-daily-won">
					{alreadyPlayed ? (
						<>Défi du jour déjà relevé · <strong>{fmtTime(elapsed)}</strong> — reviens demain&nbsp;!</>
					) : (
						<>🎉 Résolu en <strong>{fmtTime(elapsed)}</strong></>
					)}
				</div>
			)}

			{lv.active && lv.menu && (
				<LevelSelect progress={lv.progress} onPick={startLevel} onClose={closeLevels} />
			)}
			<div className="dm-boardwrap">
				{celebrating && !lv.active && <Celebration />}
				<div
					className={`dm-board ${(daily || lv.playing) && !started ? 'blurred' : ''}`}
					style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}
					onContextMenu={(e) => e.preventDefault()}
				>
					{Array.from({ length: size }).map((_, r) =>
						Array.from({ length: size }).map((_, c) => {
							const v = grid[r][c];
							const mine = puzzle.mines[r][c];
							const showBomb = (lostMine || revealed) && mine;
							const adj = puzzle.adjacent[r][c];
							const isFlag = v === FLAGGED && !(revealed && !mine);
							const isOpen = v === REVEALED && !mine;
							const cls = [
								'dm-cell',
								isOpen ? 'open' : '',
								isOpen && adj > 0 ? `n${adj}` : '',
								isFlag ? 'flag' : '',
								showBomb ? 'bomb' : '',
								lostMine && v === REVEALED && mine ? 'boom' : '',
								hinted.has(`${r},${c}`) ? 'hinted' : '',
								over ? 'over' : '',
							].join(' ');
							return (
								<button
									key={`${r}-${c}`}
									className={cls}
									onClick={() => onCellClick(r, c)}
									onContextMenu={(e) => onCellContext(e, r, c)}
									disabled={over}
									aria-label={`Ligne ${r + 1}, colonne ${c + 1}`}
								>
									{showBomb ? '💣' : isFlag ? '🚩' : isOpen && adj > 0 ? adj : ''}
								</button>
							);
						}),
					)}
				</div>

				{daily && dailyLoading && (
					<div className="dm-overlay">
						<div className="dm-overlay-card"><p>Préparation…</p></div>
					</div>
				)}

				{((daily && !dailyLoading) || lv.playing) && !started && status === 'playing' && (
					<div className="dm-overlay">
						<button className="dm-startbtn" onClick={startTimer}>
							{lv.playing ? `▶ Niveau ${lv.level} — Commencer` : '▶ Commencer'}
						</button>
					</div>
				)}

				{showWin && !daily && !lv.active && (
					<div className="dm-win" role="dialog" aria-label="Démineur résolu">
						<div className="dm-wincard">
							<div className="dm-winmark">🧨</div>
							<h2>Terrain déminé !</h2>
							<p className="dm-wintime">{fmtTime(elapsed)}</p>
							<p className="dm-windiff">{DIFFS[diffKey].label} · {size}×{size}</p>
							<button className="dm-replay" onClick={() => newGame(diffKey)}>Rejouer</button>
						</div>
					</div>
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={demineurLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={lv.won ? `Résolu en ${fmtTime(elapsed)}` : 'Mine touchée'}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}
			</div>

			{hintNote && <p className="dm-hint-note" aria-live="polite">💡 {hintNote}</p>}

			{daily && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={dailyValue} format={lbFormat} />
			)}
			{!daily && !lv.active && <LeaderboardCorner game={gameId} metric="time" format={lbFormat} />}

			{revealed && daily ? (
				<RevealNote>Reviens demain pour un nouveau défi&nbsp;!</RevealNote>
			) : revealed ? (
				<div className="dm-revealed-note">
					<span>Solution affichée</span>
					<button className="dm-replay" onClick={() => newGame(diffKey)}>Rejouer</button>
				</div>
			) : (
				<p className="dm-help">
					Découvre toutes les cases sûres sans cliquer sur une mine. Les chiffres indiquent le nombre
					de mines touchant la case (en comptant les diagonales). Clic = révéler ; clic droit ou{' '}
					<strong>mode drapeau</strong> = poser un drapeau 🚩. Chaque grille est résolvable par pure
					logique, sans deviner.
				</p>
			)}
		</div>
	);
}

/* ---------- Styles (Ludiven charte + dark mode) ---------- */

const CSS = `
.dm-root {
  --dm-accent: var(--accent-regular);
  --dm-ok: #2f9e6f;
  --dm-bad: #d9534f;
  --dm-line: var(--gray-700);
  --dm-hidden: var(--gray-700);
  --dm-open: var(--gray-900);
  --dm-cell: calc(100cqw / var(--n, 9));

  width: 100%;
  max-width: 480px;
  margin-inline: auto;
  color: var(--gray-0);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.dm-daily-tag {
  text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500; margin-bottom: 0.75rem;
}

.dm-bar {
  width: 100%;
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  margin-bottom: 0.85rem; flex-wrap: wrap;
}
.dm-bar-right { display: flex; align-items: center; gap: 0.5rem; }
.dm-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.dm-pill {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.dm-pill.active { background: var(--dm-accent); color: var(--accent-text-over); border-color: var(--dm-accent); }
.dm-mines {
  font-variant-numeric: tabular-nums; font-weight: 700; font-size: 14px;
  background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 6px 12px;
}
.dm-timer {
  font-variant-numeric: tabular-nums; font-weight: 700; font-size: 16px;
  background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 6px 14px;
}
.dm-new {
  border: none; background: var(--dm-accent); color: var(--accent-text-over);
  font-size: 18px; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; font-weight: 700; line-height: 1;
}

.dm-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-bottom: 0.85rem; }
.dm-act {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.dm-act:hover { background: var(--gray-800); border-color: var(--dm-accent); color: var(--link-color); }
.dm-act.on { background: var(--dm-accent); color: var(--accent-text-over); border-color: var(--dm-accent); }

.dm-boardwrap {
  position: relative;
  width: 100%;
  max-width: min(460px, calc(46px * var(--n, 9)));
  margin-inline: auto;
  container-type: inline-size;
}
.dm-board {
  width: 100%;
  display: grid;
  gap: 2px;
  touch-action: manipulation;
  user-select: none;
  background: var(--gray-700);
  border-radius: 6px;
  padding: 2px;
}
.dm-cell {
  width: 100%;
  aspect-ratio: 1;
  border: none;
  border-radius: 3px;
  background: var(--dm-hidden);
  color: var(--gray-0);
  font-family: var(--font-body);
  font-weight: 800;
  font-size: calc(var(--dm-cell) * 0.5);
  line-height: 1;
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  padding: 0;
  transition: background-color 0.08s ease;
}
.dm-cell:hover:not(.open):not(:disabled) { background: var(--gray-500); }
.dm-cell.open { background: var(--dm-open); cursor: default; }
.dm-cell.flag { background: var(--dm-hidden); font-size: calc(var(--dm-cell) * 0.42); }
.dm-cell.bomb { background: var(--gray-900); font-size: calc(var(--dm-cell) * 0.42); }
.dm-cell.boom { background: var(--dm-bad); }
.dm-cell.hinted { box-shadow: inset 0 0 0 2px var(--dm-ok); }
.dm-cell.over { cursor: default; }
.dm-cell:disabled { cursor: default; }

/* Number colours: the classic palette, darker on the light board. */
.dm-cell.n1 { color: #1d5fd0; }
.dm-cell.n2 { color: #1a7f4b; }
.dm-cell.n3 { color: #c92a2a; }
.dm-cell.n4 { color: #6b35c9; }
.dm-cell.n5 { color: #a35700; }
.dm-cell.n6 { color: #0b7a70; }
.dm-cell.n7 { color: #b8327f; }
:root.theme-dark .dm-cell.n1 { color: #5aa9ff; }
:root.theme-dark .dm-cell.n2 { color: #4cc38a; }
:root.theme-dark .dm-cell.n3 { color: #ff7a7a; }
:root.theme-dark .dm-cell.n4 { color: #b388ff; }
:root.theme-dark .dm-cell.n5 { color: #ffb454; }
:root.theme-dark .dm-cell.n6 { color: #41d6c3; }
:root.theme-dark .dm-cell.n7 { color: #ff8cc6; }
.dm-cell.n8 { color: var(--gray-300); }

.dm-lost {
  text-align: center; font-size: 15px; color: var(--gray-0); margin: 0 0 0.85rem; font-weight: 500;
}
.dm-lost-actions { display: flex; gap: 8px; justify-content: center; margin-top: 0.6rem; flex-wrap: wrap; }
.dm-daily-won { text-align: center; font-size: 16px; color: var(--gray-0); margin: 0 0 0.75rem; }
.dm-daily-won strong { color: var(--link-color); font-variant-numeric: tabular-nums; }

.dm-help {
  max-width: 440px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.55; margin-top: 1.1rem;
}
.dm-revealed-note {
  display: flex; align-items: center; gap: 14px; margin-top: 1.25rem; color: var(--gray-300); font-size: 14px; font-weight: 500;
}
.dm-hint-note {
  max-width: 440px; margin: 1rem auto 0; text-align: center; font-size: 13px; line-height: 1.5;
  color: var(--dm-ok); background: var(--accent-overlay); border: 1px solid var(--dm-ok); border-radius: 12px; padding: 8px 14px;
}

.dm-win {
  position: absolute; inset: -8px; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 10px;
  border-radius: 16px;
}
.dm-wincard {
  background: var(--gray-999); border: 2px solid var(--dm-accent); border-radius: 20px; padding: 26px 34px; text-align: center; box-shadow: var(--shadow-lg);
}
.dm-wincard h2 { font-family: var(--font-brand); font-weight: 600; margin: 6px 0 2px; font-size: 22px; color: var(--gray-0); }
.dm-winmark { font-size: 30px; }
.dm-wintime { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 4px 0 0; color: var(--link-color); }
.dm-windiff { color: var(--gray-300); font-size: 13px; margin: 2px 0 14px; }
.dm-replay {
  border: none; background: var(--dm-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 26px; cursor: pointer;
}

.dm-board.blurred { filter: blur(5px); opacity: 0.45; pointer-events: none; }
.dm-overlay { position: absolute; inset: -8px; z-index: 2; display: flex; align-items: center; justify-content: center; }
.dm-overlay-card { background: var(--gray-999); border: 2px solid var(--dm-accent); border-radius: 16px; padding: 16px 24px; box-shadow: var(--shadow-lg); }
.dm-startbtn {
  border: none; background: var(--dm-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 18px; border-radius: 999px; padding: 14px 40px; cursor: pointer; box-shadow: var(--shadow-lg);
}

@media (prefers-reduced-motion: reduce) { .dm-win, .dm-overlay, .dm-cell { transition: none; } }
`;
