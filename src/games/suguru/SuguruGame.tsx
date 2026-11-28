import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { fmtCentis } from '../../lib/scoreFormat';
import { DIFFS, generateSuguru, findHint, type SuguruPuzzle } from './engine';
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
import GiveUp, { RevealNote } from '../../components/GiveUp';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ModeToggle from '../../components/ModeToggle';
import Celebration, { useCelebration } from '../../components/Celebration';
import { useLevels } from '../../lib/useLevels';
import { usePlayClock } from '../../lib/usePlayClock';
import { diffKeys } from '../../lib/difficulty';
import { useHintGate } from '../useHintGate';
import { repairNote } from '../repairNote';
import { suguruLevels } from './levels';

/* =====================================================
   SUGURU (Tectonic) — React island.
   Fill each zone of k cells with 1..k; two equal digits
   may never touch (incl. diagonally). Engine is pure/tested.
   ===================================================== */

type Status = 'playing' | 'won';

const N8 = [
	[-1, -1], [-1, 0], [-1, 1],
	[0, -1], [0, 1],
	[1, -1], [1, 0], [1, 1],
];

const emptyEntries = (n: number): (number | null)[][] =>
	Array.from({ length: n }, () => new Array(n).fill(null));

const fmtTime = fmtCentis;

const DIFF_ORDER = ['facile', 'moyen', 'difficile'] as const;

export default function SuguruGame({ gameId }: { gameId: string }) {
	const [diffKey, setDiffKey] = useState<keyof typeof DIFFS>('facile');
	const [puzzle, setPuzzle] = useState<SuguruPuzzle>(() => generateSuguru(DIFFS.facile));
	const [entries, setEntries] = useState<(number | null)[][]>(() => emptyEntries(DIFFS.facile.size));
	const [selected, setSelected] = useState<[number, number] | null>(null);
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
	const lv = useLevels(gameId, suguruLevels);

	const timed = daily || lv.playing; // both race the chrono → hints on a cooldown
	const gate = useHintGate(timed, status === 'playing' && started && !revealed);

	const { size, zones, zoneSize, maxDigit, given, solution } = puzzle;

	const value = useCallback(
		(r: number, c: number) => (given[r][c] != null ? given[r][c] : entries[r][c]),
		[given, entries],
	);

	const newGame = useCallback((key: keyof typeof DIFFS) => {
		const d = DIFFS[key];
		const p = generateSuguru(d);
		setDaily(false);
		setAlreadyPlayed(false);
		setHintNote('');
		setDiffKey(key);
		setPuzzle(p);
		setEntries(emptyEntries(d.size));
		setSelected(null);
		setStatus('playing');
		setStarted(false);
		setRevealed(false);
		setHinted(new Set());
		setElapsed(0);
	}, []);

	/* Levels mode: start a level from its config; chrono runs immediately. */
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		const p = generateSuguru(cfg.diff, mulberry32(cfg.seed));
		setDaily(false);
		setAlreadyPlayed(false);
		setHintNote('');
		setPuzzle(p);
		setEntries(emptyEntries(cfg.diff.size));
		setSelected(null);
		setStatus('playing');
		setStarted(false); // ready-gate: blurred board + ▶ Commencer starts the chrono
		setRevealed(false);
		setHinted(new Set());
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

	// Grade the level once it is solved (suguru can't be lost).
	useEffect(() => {
		if (!lv.playing) return;
		if (status === 'won') lv.finish({ won: true, score: Math.round((Date.now() - startRef.current) / 10), raw: { size } });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lv.playing, status]);

	/* Daily challenge: one attempt per device, resumable. Server-issued seed + difficulty. */
	const startDaily = useCallback(async () => {
		setDaily(true);
		setSelected(null);
		setRevealed(false);
		setHinted(new Set());

		const run = loadDailyRun(gameId);
		if (run && run.seed != null) {
			// Resume or lock the existing attempt — regenerate from the stored seed (no fetch).
			const di = run.diffIndex ?? 0;
			const dk = DIFF_ORDER[di] ?? 'facile';
			const d = DIFFS[dk];
			dailySeedRef.current = { seed: run.seed, diffIndex: di };
			setDailyLoading(false);
			setDiffKey(dk);
			setPuzzle(generateSuguru(d, mulberry32(run.seed)));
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
		setPuzzle(generateSuguru(d, mulberry32(seed)));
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
		const empty = emptyEntries(DIFFS[dk].size);
		setEntries(empty);
		setHinted(new Set());
		setSelected(null);
		setHintNote('');
		saveDailyRun(gameId, {
			startedAt: startRef.current,
			done: false,
			seed: sd?.seed,
			diffIndex: sd?.diffIndex,
			state: empty,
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

	const zoneOf = useMemo(() => {
		const map = new Map<number, [number, number][]>();
		for (let r = 0; r < size; r++)
			for (let c = 0; c < size; c++) {
				const z = zones[r][c];
				if (!map.has(z)) map.set(z, []);
				map.get(z)!.push([r, c]);
			}
		return map;
	}, [zones, size]);

	/* Conflicts: equal digits touching (8-dir) or repeated within a zone. */
	const conflicts = useMemo(() => {
		const bad = new Set<string>();
		const v = (r: number, c: number) => (given[r][c] != null ? given[r][c] : entries[r][c]);
		for (let r = 0; r < size; r++)
			for (let c = 0; c < size; c++) {
				const cur = v(r, c);
				if (cur == null) continue;
				for (const [dr, dc] of N8) {
					const rr = r + dr, cc = c + dc;
					if (rr >= 0 && rr < size && cc >= 0 && cc < size && v(rr, cc) === cur) {
						bad.add(`${r},${c}`);
						bad.add(`${rr},${cc}`);
					}
				}
			}
		for (const cells of zoneOf.values()) {
			const seen = new Map<number, [number, number]>();
			for (const [r, c] of cells) {
				const cur = v(r, c);
				if (cur == null) continue;
				const prev = seen.get(cur);
				if (prev) {
					bad.add(`${r},${c}`);
					bad.add(`${prev[0]},${prev[1]}`);
				} else seen.set(cur, [r, c]);
			}
		}
		return bad;
	}, [given, entries, zoneOf, size]);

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

	/* Win: grid full, conflict-free. */
	useEffect(() => {
		if (status === 'won' || revealed) return;
		if (daily && !started) return; // skip win-check on a daily not yet started
		if (lv.active && !lv.playing) return; // levels grid open, not playing
		for (let r = 0; r < size; r++)
			for (let c = 0; c < size; c++) if (value(r, c) == null) return;
		if (conflicts.size > 0) return;
		setStatus('won');
		setSelected(null);
		trackGame(gameId, 'game_won');
	}, [entries, status, revealed, size, value, conflicts, gameId, daily, started, lv.active, lv.playing]);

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
			if (v != null && v > zoneSize[zones[r][c]]) return; // out of zone range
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
		[status, revealed, selected, given, zones, zoneSize, started, daily, gameId, lv.playing],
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
			if (status === 'won' || revealed || (daily && !started)) return;
			const d = parseInt(e.key, 10);
			if (d >= 1 && d <= maxDigit) placeValue(d);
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
	}, [status, revealed, maxDigit, selected, size, daily, started, placeValue]);

	const thin = '1px solid var(--sg-line)';
	const thick = '2.5px solid var(--sg-line-strong)';

	return (
		<div className="sg-root" style={{ ['--n' as string]: size }}>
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
				<div className="sg-daily-tag">
					{dailyLoading
						? 'Préparation du défi…'
						: `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label}`}
				</div>
			)}

			{lv.active && (
				<div className="sg-daily-tag">
					{lv.menu ? 'Progression — réussis un niveau pour débloquer le suivant' : `Niveau ${lv.level} · ${size}×${size}`}
				</div>
			)}

			<div className="sg-bar">
				{!daily && !lv.active ? (
					<div className="sg-pills" role="tablist" aria-label="Difficulté">
						{diffKeys(DIFFS, gameId).map((k) => (
							<button
								key={k}
								role="tab"
								aria-selected={diffKey === k}
								className={`sg-pill ${diffKey === k ? 'active' : ''}`}
								onClick={() => newGame(k)}
							>
								{DIFFS[k].label}
							</button>
						))}
					</div>
				) : (
					<div />
				)}
				<div className="sg-bar-right">
					<div className="sg-timer chrono">{fmtTime(elapsed)}</div>
					{!daily && !lv.active && (
						<button className="sg-new" onClick={() => newGame(diffKey)} aria-label="Nouvelle grille">
							↻
						</button>
					)}
				</div>
			</div>

			{status !== 'won' && !revealed && !(lv.active && !lv.playing) && (
				<div className="sg-actions">
					<button className="sg-act" onClick={hint} disabled={!gate.ready || (timed && !started)}>{gate.label}</button>
					{!daily && !lv.active && elapsed >= 60 && (
						<button className="sg-act" onClick={reveal}>👁 Voir la solution</button>
					)}
				</div>
			)}

			{daily && started && status === 'playing' && !revealed && (
				<div className="sg-actions">
					<button className="sg-act" onClick={resetDailyEntries}>↺ Vider mes saisies</button>
				</div>
			)}

			{daily && started && !revealed && status !== 'won' && <GiveUp onGiveUp={giveUp} />}

			{daily && status === 'won' && (
				<div className="sg-daily-won">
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
			<div className="sg-boardwrap" style={{ ['--n' as string]: size }}>
				{celebrating && !lv.active && <Celebration />}
				<div
					className={`sg-board ${(daily || lv.playing) && !started ? 'blurred' : ''}`}
					style={{ gridTemplateColumns: `repeat(${size}, var(--sg-cell))` }}
				>
					{Array.from({ length: size }).map((_, r) =>
						Array.from({ length: size }).map((_, c) => {
							const isGiven = given[r][c] != null;
							const v = value(r, c);
							const isSel = selected != null && selected[0] === r && selected[1] === c;
							const bad = conflicts.has(`${r},${c}`);
							return (
								<button
									key={`${r}-${c}`}
									className={[
										'sg-cell',
										isGiven ? 'given' : 'entry',
										isSel ? 'sel' : '',
										bad ? 'bad' : '',
										status === 'won' || revealed ? 'wondone' : '',
										!isGiven && hinted.has(`${r},${c}`) ? 'hinted' : '',
									].join(' ')}
									style={{
										borderRight:
											c === size - 1 ? 'none' : zones[r][c] !== zones[r][c + 1] ? thick : thin,
										borderBottom:
											r === size - 1 ? 'none' : zones[r][c] !== zones[r + 1][c] ? thick : thin,
									}}
									onClick={() => setSelected([r, c])}
									aria-label={`Ligne ${r + 1}, colonne ${c + 1}${v != null ? `, ${v}` : ', vide'}`}
									disabled={status === 'won' || revealed || ((daily || lv.playing) && !started)}
								>
									{v != null ? v : ''}
								</button>
							);
						}),
					)}
				</div>

				{daily && dailyLoading && (
					<div className="sg-overlay">
						<div className="sg-overlay-card"><p className="sg-windiff">Préparation du défi…</p></div>
					</div>
				)}

				{((daily && !dailyLoading) || lv.playing) && !started && status !== 'won' && (
					<div className="sg-overlay">
						<button className="sg-startbtn" onClick={startTimer}>
							{lv.playing ? `▶ Niveau ${lv.level} — Commencer` : '▶ Commencer'}
						</button>
					</div>
				)}

				{showWin && !daily && !lv.active && (
					<div className="sg-win" role="dialog" aria-label="Grille résolue">
						<div className="sg-wincard">
							<div className="sg-winmark">🧩</div>
							<h2>Résolu !</h2>
							<p className="sg-wintime">{fmtTime(elapsed)}</p>
							<p className="sg-windiff">{DIFFS[diffKey].label} · {size}×{size}</p>
							<button className="sg-replay" onClick={() => newGame(diffKey)}>
								Rejouer
							</button>
						</div>
					</div>
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={suguruLevels.count}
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
				<p className="sg-hint-note" aria-live="polite">💡 {hintNote}</p>
			)}

			{daily && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={status === 'won' && !revealed ? elapsed : undefined} />
			)}
			{!daily && !lv.active && <LeaderboardCorner game={gameId} metric="time" />}

			{revealed ? (
				daily ? (
					<RevealNote />
				) : (
				<div className="sg-revealed-note">
					<span>Solution affichée</span>
					<button className="sg-replay" onClick={() => newGame(diffKey)}>Rejouer</button>
				</div>
				)
			) : (
				<>
					<div className="sg-pad" aria-label="Pavé numérique">
						{Array.from({ length: maxDigit }, (_, i) => i + 1).map((v) => (
							<button key={v} className="sg-key" onClick={() => placeValue(v)}>
								{v}
							</button>
						))}
						<button className="sg-key erase" onClick={() => placeValue(null)} aria-label="Effacer">
							⌫
						</button>
					</div>

					<p className="sg-help">
						Remplis chaque zone avec 1 à sa taille. Deux mêmes chiffres ne peuvent jamais se
						toucher, même en diagonale.
					</p>
				</>
			)}

		</div>
	);
}

/* ---------- Styles (Ludiven charte + dark mode) ---------- */

const CSS = `
.sg-root {
  --sg-accent: var(--accent-regular);
  --sg-ok: #2f9e6f;
  --sg-bad: #d9534f;
  --sg-line: var(--gray-700);
  --sg-line-strong: var(--gray-0);
  --sg-given: color-mix(in srgb, var(--gray-0) 12%, transparent);
  --sg-cell: calc(100cqw / var(--n, 5));

  width: 100%;
  max-width: 460px;
  margin-inline: auto;
  color: var(--gray-0);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.sg-daily-tag {
  text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500;
  margin-bottom: 0.75rem;
}

.sg-bar {
  width: 100%;
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  margin-bottom: 1.25rem;
}
.sg-bar-right { display: flex; align-items: center; gap: 0.5rem; }
.sg-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.sg-pill {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.sg-pill.active { background: var(--sg-accent); color: var(--accent-text-over); border-color: var(--sg-accent); }
.sg-timer {
  font-variant-numeric: tabular-nums; font-weight: 700; font-size: 16px;
  background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 6px 14px;
}
.sg-new {
  border: none; background: var(--sg-accent); color: var(--accent-text-over);
  font-size: 18px; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; font-weight: 700; line-height: 1;
}

.sg-actions {
  display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-bottom: 1rem;
}
.sg-act {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.sg-act:hover { background: var(--gray-800); border-color: var(--sg-accent); color: var(--sg-accent); }

.sg-boardwrap {
  position: relative;
  width: 100%;
  max-width: 420px;
  margin-inline: auto;
  container-type: inline-size;
}
/* Mosaic paving of the mediterranean courtyard on the game card. */
.sg-boardwrap::before {
  content: ''; position: absolute; inset: -13px; border-radius: 9px; pointer-events: none;
  background: repeating-conic-gradient(#d8714c 0 25%, #3f95a2 0 50%) 0 0 / 22px 22px;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.35), 0 10px 20px -14px rgba(0, 0, 0, 0.5);
}
.sg-board {
  position: relative; /* keeps the grid above the mosaic */
  width: 100%;
  display: grid; border: 2.5px solid var(--sg-line-strong); border-radius: 6px; overflow: hidden; background: var(--gray-999);
}
.sg-cell {
  width: var(--sg-cell); height: var(--sg-cell);
  border: none; background: var(--gray-999); color: var(--sg-accent);
  font: inherit; font-weight: 700; font-size: calc(var(--sg-cell) * 0.44);
  display: flex; align-items: center; justify-content: center; cursor: pointer;
  transition: background 0.08s ease;
}
/* Fixed clues carry a tint on top of whatever the cell's background is, so the selection
   and conflict highlights still read through it. Colour alone was too easy to miss. */
.sg-cell.given {
  color: var(--gray-0);
  cursor: default;
  background-image: linear-gradient(var(--sg-given), var(--sg-given));
}
.sg-cell.sel { background: var(--accent-overlay); box-shadow: inset 0 0 0 2px var(--sg-accent); }
.sg-cell.bad { color: var(--sg-bad); }
.sg-cell.wondone { color: var(--sg-ok); }
.sg-cell.hinted { color: var(--sg-ok); }

.sg-pad {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 1.5rem; width: 100%;
}
.sg-key {
  width: clamp(44px, 12vw, 56px); height: clamp(44px, 12vw, 56px);
  border-radius: 14px; border: 1.5px solid var(--gray-700); background: var(--gray-999); color: var(--gray-0);
  font: inherit; font-weight: 700; font-size: 20px; cursor: pointer;
}
.sg-key:active { background: var(--sg-accent); color: var(--accent-text-over); border-color: var(--sg-accent); }
.sg-key.erase { background: var(--gray-800); }

.sg-help {
  max-width: 380px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin-top: 1.25rem;
}
.sg-hint-note {
  max-width: 380px; margin: 1rem auto 0; text-align: center; font-size: 13px; line-height: 1.5;
  color: var(--sg-ok); background: var(--accent-overlay); border: 1px solid var(--sg-ok);
  border-radius: 12px; padding: 8px 14px;
}

.sg-revealed-note {
  display: flex; align-items: center; gap: 14px; margin-top: 1.5rem; color: var(--gray-300); font-size: 14px; font-weight: 500;
}

.sg-win {
  position: absolute; inset: -8px; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 10px;
  border-radius: 16px;
}
.sg-wincard {
  background: var(--gray-999); border: 2px solid var(--sg-accent); border-radius: 20px; padding: 26px 34px; text-align: center; box-shadow: var(--shadow-lg);
}
.sg-wincard h2 { font-family: var(--font-brand); font-weight: 600; margin: 6px 0 2px; font-size: 24px; color: var(--gray-0); }
.sg-winmark { font-size: 30px; }
.sg-wintime { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; margin: 4px 0 0; color: var(--sg-accent); }
.sg-windiff { color: var(--gray-300); font-size: 13px; margin: 2px 0 14px; }
.sg-replay {
  border: none; background: var(--sg-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 26px; cursor: pointer;
}

.sg-board.blurred { filter: blur(5px); opacity: 0.45; pointer-events: none; }
.sg-overlay {
  position: absolute; inset: -8px; z-index: 2;
  display: flex; align-items: center; justify-content: center;
  animation: sg-fade 0.25s ease;
}
.sg-overlay-card {
  background: var(--gray-999); border: 2px solid var(--sg-accent);
  border-radius: 16px; padding: 16px 24px; box-shadow: var(--shadow-lg);
}
.sg-startbtn {
  border: none; background: var(--sg-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 18px;
  border-radius: 999px; padding: 14px 40px; cursor: pointer; box-shadow: var(--shadow-lg);
}
.sg-daily-won {
  text-align: center; font-size: 16px; color: var(--gray-0); margin: 0 0 0.75rem;
}
.sg-daily-won strong { color: var(--sg-accent); font-variant-numeric: tabular-nums; }
/* Dark theme: --accent-regular stays dark purple (about 2:1 on the night grounds); its light purple reads. */
.theme-dark .sg-act:hover, .theme-dark .sg-wintime, .theme-dark .sg-daily-won strong { color: var(--accent-dark); }

@keyframes sg-fade { from { opacity: 0; } to { opacity: 1; } }

@media (prefers-reduced-motion: reduce) {
  .sg-cell, .sg-win, .sg-overlay { transition: none; animation: none; }
}
`;
