import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { fmtCentis } from '../../lib/scoreFormat';
import { DIFFS, generateCalcudoku, findHint, type CalcudokuPuzzle, type Op } from './engine';
import { mulberry32 } from '../prng';
import { trackGame } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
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
import { repairNote } from '../repairNote';
import { calcudokuLevels } from './levels';
import { diffKeys } from '../../lib/difficulty';

/* =====================================================
   CALCUDOKU (KenKen) — React island.
   Latin square + cages with a target and an operation.
   Engine lives in ./engine (pure, tested).
   ===================================================== */

type Status = 'playing' | 'won';

// Daily challenge: seed + difficulty come from the server (same for everyone).
const DIFF_ORDER = ['facile', 'moyen', 'difficile'] as const;

const emptyEntries = (n: number): (number | null)[][] =>
	Array.from({ length: n }, () => new Array(n).fill(null));

const fmtTime = fmtCentis;

const OP_SYM: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', '=': '' };

export default function CalcudokuGame({ gameId }: { gameId: string }) {
	const [diffKey, setDiffKey] = useState<keyof typeof DIFFS>('facile');
	const [puzzle, setPuzzle] = useState<CalcudokuPuzzle>(() => generateCalcudoku(DIFFS.facile));
	const [entries, setEntries] = useState<(number | null)[][]>(() => emptyEntries(DIFFS.facile.size));
	const [selected, setSelected] = useState<[number, number] | null>(null);
	const [status, setStatus] = useState<Status>('playing');
	const [started, setStarted] = useState(false);
	const [revealed, setRevealed] = useState(false);
	const [hinted, setHinted] = useState<Set<string>>(() => new Set());
	const [showRules, setShowRules] = useState(false);
	const [elapsed, setElapsed] = useState(0);
	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	const [alreadyPlayed, setAlreadyPlayed] = useState(false); // daily already completed today
	const [hintNote, setHintNote] = useState(''); // explanation of the last hint
	const startRef = useRef<number>(0);
	const dailySeedRef = useRef<{ seed: number; diffIndex: number } | null>(null);
	const lv = useLevels(gameId, calcudokuLevels);

	const timed = daily || lv.playing; // both race the chrono → hints on a cooldown
	const gate = useHintGate(timed, status === 'playing' && started && !revealed);

	const { size, cages, cageOf, solution } = puzzle;

	// Single-cell ("=") cages are revealed as fixed givens.
	const given = useMemo(() => {
		const g: (number | null)[][] = Array.from({ length: size }, () => new Array(size).fill(null));
		for (const cage of cages)
			if (cage.op === '=') {
				const [r, c] = cage.cells[0];
				g[r][c] = cage.target;
			}
		return g;
	}, [cages, size]);

	// Cage label cell (top-left-most) + text, for non-trivial cages.
	const labels = useMemo(() => {
		const map = new Map<string, string>();
		cages.forEach((cage) => {
			if (cage.op === '=') return;
			let best = cage.cells[0];
			for (const [r, c] of cage.cells)
				if (r * size + c < best[0] * size + best[1]) best = [r, c];
			map.set(`${best[0]},${best[1]}`, `${cage.target}${OP_SYM[cage.op]}`);
		});
		return map;
	}, [cages, size]);

	const value = useCallback(
		(r: number, c: number) => (given[r][c] != null ? given[r][c] : entries[r][c]),
		[given, entries],
	);

	/* Levels mode: start a level from its config; grade on solve. */
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		setDaily(false);
		setPuzzle(generateCalcudoku(cfg.diff, mulberry32(cfg.seed)));
		setEntries(emptyEntries(cfg.diff.size));
		setSelected(null);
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

	// Levels is the default landing: resume at the next unlocked level (grid once all cleared).
	// A ?defi deep link opens the daily instead — skip auto-resume then.
	useEffect(() => {
		const params = new URLSearchParams(location.search);
		if (params.has('defi') || params.get('mode') === 'defi' || params.get('mode') === 'daily') return;
		void lv.resume().then((next) => { if (next != null) startLevel(next); });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Grade the level once solved (Calcudoku can't be lost).
	useEffect(() => {
		if (!lv.playing) return;
		if (status === 'won') lv.finish({ won: true, score: Math.round((Date.now() - startRef.current) / 10) });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lv.playing, status]);

	const newGame = useCallback((key: keyof typeof DIFFS) => {
		const d = DIFFS[key];
		setDaily(false);
		setAlreadyPlayed(false);
		setHintNote('');
		setDiffKey(key);
		setPuzzle(generateCalcudoku(d));
		setEntries(emptyEntries(d.size));
		setSelected(null);
		setStatus('playing');
		setStarted(false);
		setRevealed(false);
		setHinted(new Set());
		setElapsed(0);
	}, []);
	const closeLevels = useCallback(() => { if (!lv.close()) newGame(diffKey); }, [lv, newGame, diffKey]);

	/* Daily challenge: one attempt per device, resumable. Server-issued seed + difficulty. */
	const startDaily = useCallback(async () => {
		setDaily(true);
		setSelected(null);
		setRevealed(false);
		setHinted(new Set());

		const run = loadDailyRun(gameId);
		if (run && run.seed != null) {
			// Resume or lock the existing attempt — regenerate from the stored seed (no fetch).
			const idx = run.diffIndex ?? 0;
			const dk = DIFF_ORDER[idx] ?? 'facile';
			const d = DIFFS[dk];
			dailySeedRef.current = { seed: run.seed, diffIndex: idx };
			setDailyLoading(false);
			setDiffKey(dk);
			setPuzzle(generateCalcudoku(d, mulberry32(run.seed)));
			setEntries((run.state as (number | null)[][]) ?? emptyEntries(d.size));
			setStarted(true);
			if (run.done && run.abandoned) {
				// Gave up earlier today: the stored grid IS the solution, and it never won.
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
		const d = DIFFS[dk];
		setDiffKey(dk);
		setPuzzle(generateCalcudoku(d, mulberry32(seed)));
		setEntries(emptyEntries(d.size));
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
				state: emptyEntries(DIFFS[dk].size),
			});
		}
	}, [gameId, daily]);

	/* Clear my entries without resetting the attempt (chrono keeps running). */
	const resetDailyEntries = useCallback(() => {
		const sd = dailySeedRef.current;
		const dk = DIFF_ORDER[sd?.diffIndex ?? 0] ?? 'facile';
		const cleared = emptyEntries(DIFFS[dk].size);
		setEntries(cleared);
		setHinted(new Set());
		setSelected(null);
		setHintNote('');
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: cleared,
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

	/* Latin conflicts (row / col duplicates). */
	const conflicts = useMemo(() => {
		const set = new Set<string>();
		const scan = (cells: [number, number][]) => {
			const seen = new Map<number, [number, number]>();
			for (const [r, c] of cells) {
				const v = value(r, c);
				if (v == null) continue;
				const prev = seen.get(v);
				if (prev) {
					set.add(`${r},${c}`);
					set.add(`${prev[0]},${prev[1]}`);
				} else seen.set(v, [r, c]);
			}
		};
		for (let r = 0; r < size; r++)
			scan(Array.from({ length: size }, (_, c): [number, number] => [r, c]));
		for (let c = 0; c < size; c++)
			scan(Array.from({ length: size }, (_, r): [number, number] => [r, c]));
		return set;
	}, [size, value]);

	/* Cage satisfaction (only meaningful when full). */
	const cageSatisfied = useCallback(() => {
		for (const cage of cages) {
			const vals: number[] = [];
			for (const [r, c] of cage.cells) {
				const v = value(r, c);
				if (v == null) return false;
				vals.push(v);
			}
			let ok = false;
			if (cage.op === '=') ok = vals[0] === cage.target;
			else if (cage.op === '+') ok = vals.reduce((a, b) => a + b, 0) === cage.target;
			else if (cage.op === '*') ok = vals.reduce((a, b) => a * b, 1) === cage.target;
			else if (cage.op === '-') ok = Math.abs(vals[0] - vals[1]) === cage.target;
			else if (cage.op === '/') {
				const hi = Math.max(...vals), lo = Math.min(...vals);
				ok = lo !== 0 && hi % lo === 0 && hi / lo === cage.target;
			}
			if (!ok) return false;
		}
		return true;
	}, [cages, value]);

	/* Entries that contradict the solution without duplicating anything, so nothing flags
	   them. Left alone they quietly make the grid unsolvable, with no way back. */
	const wrongCells = useMemo(() => {
		const out: [number, number][] = [];
		for (let r = 0; r < size; r++)
			for (let c = 0; c < size; c++) {
				const v = entries[r][c];
				if (given[r][c] == null && v != null && v !== solution[r][c]) out.push([r, c]);
			}
		return out;
	}, [entries, given, solution, size]);

	/* Win detection. */
	useEffect(() => {
		if (status === 'won' || revealed) return;
			if (daily && !started) return; // skip win-check on a daily not yet started
		if (lv.active && !lv.playing) return; // levels grid open, not playing
		for (let r = 0; r < size; r++)
			for (let c = 0; c < size; c++) if (value(r, c) == null) return;
		if (conflicts.size > 0) return;
		if (cageSatisfied()) {
			setStatus('won');
			setSelected(null);
			trackGame(gameId, 'game_won');
		}
	}, [entries, status, revealed, size, value, conflicts, cageSatisfied, gameId, daily, started, lv.active, lv.playing]);

	/* Persist the in-progress daily attempt (resume after reload). */
	useEffect(() => {
		if (!daily || !started || status === 'won' || revealed) return;
		const sd = dailySeedRef.current;
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: entries,
		});
	}, [daily, started, status, revealed, entries, gameId]);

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
			state: entries,
		};
		saveDailyRun(gameId, snapshot);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [daily, status, alreadyPlayed, gameId]);

	const placeValue = useCallback(
		(v: number | null) => {
			if (status === 'won' || revealed || !selected || ((daily || lv.playing) && !started)) return;
			const [r, c] = selected;
			if (given[r][c] != null) return;
			setEntries((prev) => {
				const next = prev.map((row) => [...row]);
				next[r][c] = v;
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
		[status, revealed, selected, given, started, daily, gameId, lv.playing],
	);

	/* Hint: repair first, deduce second. A wrong entry poisons the solver, which reasons
	   from the grid as played — so clear the bad cells before looking for the next step. */
	const hint = useCallback(() => {
		if (status === 'won' || revealed || !gate.ready) return;
		const repairing = wrongCells.length > 0;
		const h = repairing ? null : findHint(entries, puzzle);
		if (!repairing && !h) return;
		gate.consume();
		setEntries((prev) => {
			const next = prev.map((row) => [...row]);
			if (repairing) for (const [r, c] of wrongCells) next[r][c] = null;
			else if (h) next[h.r][h.c] = h.value;
			return next;
		});
		setHinted((prev) => {
			const next = new Set(prev);
			if (repairing) for (const [r, c] of wrongCells) next.delete(`${r},${c}`);
			else if (h) next.add(`${h.r},${h.c}`);
			return next;
		});
		setHintNote(repairing ? repairNote(wrongCells.length) : (h?.reason ?? ''));
		if (!started) {
			startRef.current = Date.now();
			setStarted(true);
			trackGame(gameId, 'game_started');
		}
		trackGame(gameId, 'hint_used');
	}, [status, revealed, entries, puzzle, started, gameId, gate, wrongCells]);

	/* Reveal the full solution (does not count as a win). */
	const reveal = useCallback(() => {
		if (status === 'won' || revealed) return;
		setEntries(solution.map((row) => [...row]));
		setSelected(null);
		setRevealed(true);
		trackGame(gameId, 'solution_shown');
	}, [status, revealed, solution, gameId]);

	/* Daily give-up: show the solution and close the attempt — nothing is submitted. */
	const giveUp = useCallback(() => {
		const solved = solution.map((row) => [...row]);
		const sd = dailySeedRef.current;
		setEntries(solved);
		setSelected(null);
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
			state: solved,
		});
		trackGame(gameId, 'solution_shown');
	}, [solution, gameId]);

	/* Keyboard. */
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (isTypingTarget(e.target)) return; // digits and Backspace belong to the pseudo field when it has focus
			if (status === 'won' || revealed) return;
			const d = parseInt(e.key, 10);
			if (d >= 1 && d <= size) placeValue(d);
			else if (e.key === 'Backspace' || e.key === 'Delete') placeValue(null);
			else if (e.key.startsWith('Arrow') && selected) {
				e.preventDefault();
				const [r, c] = selected;
				const dr = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
				const dc = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
				setSelected([
					Math.min(size - 1, Math.max(0, r + dr)),
					Math.min(size - 1, Math.max(0, c + dc)),
				]);
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [status, revealed, size, selected, placeValue]);

	const thin = '1px solid var(--cd-line)';
	const thick = '2.5px solid var(--cd-line-strong)';

	return (
		<div className="cd-root" style={{ ['--n' as string]: size }}>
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
				<div className="cd-daily-tag">
					{dailyLoading
						? 'Préparation du défi…'
						: `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label}`}
				</div>
			)}

			{lv.active && (
				<div className="cd-daily-tag">
					{lv.menu ? 'Progression — réussis un niveau pour débloquer le suivant' : `Niveau ${lv.level} · ${size}×${size}`}
				</div>
			)}

			<div className="cd-bar">
				{daily || lv.active ? (
					<div className="cd-timer chrono">{fmtTime(elapsed)}</div>
				) : (
					<div className="cd-pills" role="tablist" aria-label="Difficulté">
						{diffKeys(DIFFS, gameId).map((k) => (
							<button
								key={k}
								role="tab"
								aria-selected={diffKey === k}
								className={`cd-pill ${diffKey === k ? 'active' : ''}`}
								onClick={() => newGame(k)}
							>
								{DIFFS[k].label}
							</button>
						))}
					</div>
				)}
				<div className="cd-bar-right">
					{!daily && !lv.active && <div className="cd-timer chrono">{fmtTime(elapsed)}</div>}
					<button
						className={`cd-rulesbtn ${showRules ? 'active' : ''}`}
						onClick={() => setShowRules((s) => !s)}
						aria-label="Comment jouer ?"
						aria-expanded={showRules}
					>
						?
					</button>
					{!daily && !lv.active && (
						<button className="cd-new" onClick={() => newGame(diffKey)} aria-label="Nouvelle grille">
							↻
						</button>
					)}
				</div>
			</div>

			{showRules && (
				<div className="cd-rules">
					<h3>Comment jouer&nbsp;?</h3>
					<p>
						Remplis la grille pour que <strong>chaque ligne et chaque colonne</strong> contienne
						les chiffres de 1 à {size}, sans répétition.
					</p>
					<p>
						La grille est découpée en <strong>cages</strong> (zones aux bords épais). Dans chaque
						cage, l'étiquette en haut à gauche donne une <strong>cible</strong> et une{' '}
						<strong>opération</strong> : les chiffres de la cage doivent produire la cible.
					</p>
					<ul className="cd-legend">
						<li><b>+</b> somme — ex. 5<b>+</b> → 2 et 3</li>
						<li><b>−</b> différence — ex. 3<b>−</b> → 4 et 1</li>
						<li><b>×</b> produit — ex. 6<b>×</b> → 2 et 3</li>
						<li><b>÷</b> quotient — ex. 3<b>÷</b> → 6 et 2</li>
						<li><b>=</b> valeur imposée — la case vaut ce chiffre</li>
					</ul>
				</div>
			)}

			{status !== 'won' && !revealed && !(lv.active && !lv.playing) && (
				<div className="cd-actions">
					<button className="cd-act" onClick={hint} disabled={!gate.ready || (timed && !started)}>{gate.label}</button>
					{!daily && !lv.active && elapsed >= 60 && (
						<button className="cd-act" onClick={reveal}>👁 Voir la solution</button>
					)}
				</div>
			)}

			{daily && started && status === 'playing' && !revealed && (
				<div className="cd-actions">
					<button className="cd-act" onClick={resetDailyEntries}>↺ Vider mes saisies</button>
				</div>
			)}

			{daily && started && !revealed && status !== 'won' && <GiveUp onGiveUp={giveUp} />}

			{daily && status === 'won' && (
				<div className="cd-daily-won">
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

			<div className="cd-boardwrap" style={{ ['--n' as string]: size }}>
				{celebrating && !lv.active && <Celebration />}
				<div
					className={`cd-board ${(daily || lv.playing) && !started ? 'blurred' : ''}`}
					style={{ gridTemplateColumns: `repeat(${size}, var(--cd-cell))` }}
				>
					{Array.from({ length: size }).map((_, r) =>
						Array.from({ length: size }).map((_, c) => {
							const isGiven = given[r][c] != null;
							const v = value(r, c);
							const isSel = selected != null && selected[0] === r && selected[1] === c;
							const bad = conflicts.has(`${r},${c}`);
							const label = labels.get(`${r},${c}`);
							return (
								<button
									key={`${r}-${c}`}
									className={[
										'cd-cell',
										isGiven ? 'given' : 'entry',
										isSel ? 'sel' : '',
										bad ? 'bad' : '',
										status === 'won' || revealed ? 'wondone' : '',
										!isGiven && hinted.has(`${r},${c}`) ? 'hinted' : '',
									].join(' ')}
									style={{
										borderRight:
											c === size - 1 ? 'none' : cageOf[r][c] !== cageOf[r][c + 1] ? thick : thin,
										borderBottom:
											r === size - 1 ? 'none' : cageOf[r][c] !== cageOf[r + 1][c] ? thick : thin,
									}}
									onClick={() => setSelected([r, c])}
									aria-label={`Ligne ${r + 1}, colonne ${c + 1}${v != null ? `, ${v}` : ', vide'}`}
									disabled={status === 'won' || revealed || ((daily || lv.playing) && !started)}
								>
									{label && <span className="cd-cagelabel">{label}</span>}
									<span className="cd-val">{v != null ? v : ''}</span>
								</button>
							);
						}),
					)}
				</div>

				{daily && dailyLoading && (
					<div className="cd-overlay">
						<div className="cd-overlay-card"><p className="cd-windiff">Préparation du défi…</p></div>
					</div>
				)}

				{((daily && !dailyLoading) || lv.playing) && !started && status !== 'won' && (
					<div className="cd-overlay">
						<button className="cd-startbtn" onClick={startTimer}>
							{lv.playing ? `▶ Niveau ${lv.level} — Commencer` : '▶ Commencer'}
						</button>
					</div>
				)}

				{showWin && !daily && !lv.active && (
					<div className="cd-win" role="dialog" aria-label="Grille résolue">
						<div className="cd-wincard">
							<div className="cd-winmark">🧮</div>
							<h2>Résolu !</h2>
							<p className="cd-wintime">{fmtTime(elapsed)}</p>
							<p className="cd-windiff">{DIFFS[diffKey].label} · {size}×{size}</p>
							<button className="cd-replay" onClick={() => newGame(diffKey)}>
								Rejouer
							</button>
						</div>
					</div>
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={calcudokuLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={`Résolu en ${fmtTime(elapsed)}`}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}
			</div>

			{hintNote && (
				<p className="cd-hint-note" aria-live="polite">💡 {hintNote}</p>
			)}

			{!daily && !lv.active && <LeaderboardCorner game={gameId} metric="time" />}
			{daily && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={status === 'won' && !revealed ? elapsed : undefined} />
			)}

			{revealed ? (
				daily ? (
					<RevealNote />
				) : (
				<div className="cd-revealed-note">
					<span>Solution affichée</span>
					<button className="cd-replay" onClick={() => newGame(diffKey)}>Rejouer</button>
				</div>
				)
			) : (
				<>
					<div className="cd-pad" aria-label="Pavé numérique">
						{Array.from({ length: size }, (_, i) => i + 1).map((v) => (
							<button key={v} className="cd-key" onClick={() => placeValue(v)}>
								{v}
							</button>
						))}
						<button className="cd-key erase" onClick={() => placeValue(null)} aria-label="Effacer">
							⌫
						</button>
					</div>

					<p className="cd-help">
						Touche une case puis un chiffre de 1 à {size}. Besoin d'aide ? Ouvre «&nbsp;?&nbsp;» en haut.
					</p>
				</>
			)}
		</div>
	);
}

/* ---------- Styles (Ludiven charte + dark mode) ---------- */

const CSS = `
.cd-root {
  --cd-accent: var(--accent-regular);
  --cd-ok: #2f9e6f;
  --cd-bad: #d9534f;
  --cd-line: var(--gray-700);
  --cd-line-strong: var(--gray-100);
  --cd-given: color-mix(in srgb, var(--gray-0) 12%, transparent);
  --cd-cell: calc(100cqw / var(--n, 4));

  width: 100%;
  max-width: 520px;
  margin-inline: auto;
  color: var(--gray-0);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.cd-bar {
  width: 100%;
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  margin-bottom: 1rem;
}
.cd-bar-right { display: flex; align-items: center; gap: 0.5rem; }
.cd-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.cd-pill {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.cd-pill.active { background: var(--cd-accent); color: var(--accent-text-over); border-color: var(--cd-accent); }
.cd-timer {
  font-variant-numeric: tabular-nums; font-weight: 700; font-size: 16px;
  background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 6px 14px;
}
.cd-new {
  border: none; background: var(--cd-accent); color: var(--accent-text-over);
  font-size: 18px; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; font-weight: 700; line-height: 1;
}
.cd-rulesbtn {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 700; font-size: 16px; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; line-height: 1;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.cd-rulesbtn:hover, .cd-rulesbtn.active { background: var(--cd-accent); color: var(--accent-text-over); border-color: var(--cd-accent); }

.cd-rules {
  width: 100%; box-sizing: border-box;
  border: 1px solid var(--gray-800); border-radius: 14px;
  background: var(--gray-999); padding: 14px 16px; margin-bottom: 1.25rem;
  font-size: 13.5px; line-height: 1.55; color: var(--gray-300);
}
.cd-rules h3 { font-family: var(--font-brand); font-weight: 600; font-size: 15px; color: var(--gray-0); margin: 0 0 6px; }
.cd-rules p { margin: 0 0 8px; }
.cd-rules strong { color: var(--gray-0); }
.cd-legend { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 4px; }
.cd-legend li { display: flex; gap: 8px; align-items: baseline; }
.cd-legend b { color: var(--cd-accent); min-width: 1.1em; display: inline-block; font-weight: 700; }

.cd-actions {
  display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-bottom: 1rem;
}
.cd-act {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.cd-act:hover { background: var(--gray-800); border-color: var(--cd-accent); color: var(--cd-accent); }

.cd-revealed-note {
  display: flex; align-items: center; gap: 14px; margin-top: 1.5rem;
  color: var(--gray-300); font-size: 14px; font-weight: 500;
}

.cd-boardwrap {
  position: relative;
  width: 100%;
  max-width: calc(64px * var(--n, 4));
  margin-inline: auto;
  container-type: inline-size;
}
/* Green board, like the classroom the game card is set in. */
.cd-boardwrap::before {
  content: ''; position: absolute; inset: -14px -14px -22px; border-radius: 10px; pointer-events: none;
  background: linear-gradient(160deg, #3d6a50, #2b4b39);
  box-shadow: 0 12px 24px -14px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(214, 240, 222, 0.25);
}
.cd-board {
  position: relative; /* keeps the grid above the chalkboard */
  width: 100%;
  display: grid; border: 2.5px solid var(--cd-line-strong); border-radius: 6px; overflow: hidden; background: var(--gray-999);
}
.cd-cell {
  position: relative;
  width: var(--cd-cell); height: var(--cd-cell);
  box-sizing: border-box; border: none; background: var(--gray-999);
  font: inherit; cursor: pointer; padding: 0;
  transition: background 0.08s ease, color 0.08s ease;
}
/* Fixed clues carry a tint on top of whatever the cell's background is, so the selection
   and conflict highlights still read through it. Colour alone was too easy to miss. */
.cd-cell.given {
  cursor: default;
  background-image: linear-gradient(var(--cd-given), var(--cd-given));
}
.cd-cell.sel { background: var(--accent-overlay); box-shadow: inset 0 0 0 2px var(--cd-accent); }
.cd-cell.bad .cd-val { color: var(--cd-bad); }
.cd-cell.wondone .cd-val { color: var(--cd-ok); }
.cd-cell.hinted .cd-val { color: var(--cd-ok); }
.cd-cagelabel {
  position: absolute; top: 2px; left: 4px;
  font-size: calc(var(--cd-cell) * 0.24); font-weight: 700; line-height: 1;
  color: var(--gray-300); pointer-events: none;
}
.cd-val {
  display: flex; align-items: center; justify-content: center; width: 100%; height: 100%;
  font-weight: 600; font-size: calc(var(--cd-cell) * 0.42); color: var(--cd-accent);
}
.cd-cell.given .cd-val { color: var(--gray-0); font-weight: 700; }

.cd-pad { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 1.25rem; width: 100%; }
.cd-key {
  min-width: clamp(44px, 12vw, 56px); height: clamp(44px, 12vw, 56px); padding: 0 0.5rem;
  border-radius: 14px; border: 1.5px solid var(--gray-700); background: var(--gray-999); color: var(--gray-0);
  font: inherit; font-weight: 700; font-size: 20px; cursor: pointer;
}
.cd-key:active { background: var(--cd-accent); color: var(--accent-text-over); border-color: var(--cd-accent); }
.cd-key.erase { background: var(--gray-800); }

.cd-help { max-width: 420px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin-top: 1.25rem; }
.cd-hint-note {
  max-width: 420px;
  margin: 1rem auto 0;
  text-align: center;
  font-size: 13px;
  line-height: 1.5;
  color: var(--cd-ok);
  background: var(--accent-overlay);
  border: 1px solid var(--cd-ok);
  border-radius: 12px;
  padding: 8px 14px;
}

.cd-win {
  position: absolute; inset: -8px; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 10px;
  border-radius: 16px; animation: cd-fade 0.25s ease;
}
.cd-wincard { background: var(--gray-999); border: 2px solid var(--cd-accent); border-radius: 20px; padding: 26px 34px; text-align: center; box-shadow: var(--shadow-lg); }
.cd-wincard h2 { font-family: var(--font-brand); font-weight: 600; margin: 6px 0 2px; font-size: 24px; color: var(--gray-0); }
.cd-winmark { font-size: 30px; }
.cd-wintime { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 4px 0 0; color: var(--cd-accent); }
.cd-windiff { color: var(--gray-300); font-size: 13px; margin: 2px 0 14px; }
.cd-replay { border: none; background: var(--cd-accent); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 26px; cursor: pointer; }

.cd-daily-tag {
  text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500;
  margin-bottom: 0.75rem;
}
.cd-daily-won {
  text-align: center; font-size: 16px; color: var(--gray-0); margin: 0 0 0.75rem;
}
.cd-daily-won strong { color: var(--cd-accent); font-variant-numeric: tabular-nums; }
/* Dark theme: --accent-regular stays dark purple (about 2:1 on the night grounds); its light purple reads. */
.theme-dark .cd-legend b, .theme-dark .cd-act:hover, .theme-dark .cd-wintime, .theme-dark .cd-daily-won strong { color: var(--accent-dark); }

.cd-board.blurred { filter: blur(5px); opacity: 0.45; pointer-events: none; }
.cd-overlay {
  position: absolute; inset: -8px; z-index: 2;
  display: flex; align-items: center; justify-content: center;
  animation: cd-fade 0.25s ease;
}
.cd-overlay-card {
  background: var(--gray-999); border: 2px solid var(--cd-accent);
  border-radius: 16px; padding: 16px 24px; box-shadow: var(--shadow-lg);
}
.cd-startbtn {
  border: none; background: var(--cd-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 18px;
  border-radius: 999px; padding: 14px 40px; cursor: pointer; box-shadow: var(--shadow-lg);
}

@keyframes cd-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .cd-cell, .cd-win, .cd-overlay { transition: none; animation: none; } }
`;
