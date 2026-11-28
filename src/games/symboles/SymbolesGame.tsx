import { useState, useEffect, useRef, useCallback } from 'react';
import { fmtCentis } from '../../lib/scoreFormat';
import { DIFFS, generateQuestion, cellKey, COLORS, META, type Question, type Cell, type Shape } from './engine';
import { mulberry32 } from '../prng';
import { trackGame } from '../../lib/analytics';
import {
	getDaily,
	dailyWeekdayLabel,
	loadDailyRun,
	saveDailyRun,
} from '../../lib/leaderboard';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ModeToggle from '../../components/ModeToggle';
import Celebration, { useCelebration } from '../../components/Celebration';
import { useLevels } from '../../lib/useLevels';
import { usePlayClock } from '../../lib/usePlayClock';
import { diffKeys } from '../../lib/difficulty';
import { useHintGate } from '../useHintGate';
import { symbolesLevels, QUESTIONS_PER_LEVEL } from './levels';

/* =====================================================
   SYMBOLES — React island.
   Libre : QCM endless au score.
   Défi du jour : réussir 3 suites le plus vite possible (au temps).
   Engine lives in ./engine (pure, tested).
   ===================================================== */

type Status = 'playing' | 'over' | 'won';
const DIFF_ORDER = ['facile', 'moyen', 'difficile'] as const;
const DAILY_TARGET = 3;

const fmtTime = fmtCentis;

interface DailyState {
	solved: number;
	qIndex: number;
}

/** Deterministic daily question stream: question i is fully reproducible from (seed, i). */
const dailyQ = (seed: number, diffIndex: number, i: number): Question =>
	generateQuestion(DIFFS[DIFF_ORDER[diffIndex] ?? 'facile'], mulberry32((seed + i * 0x9e3779b1) >>> 0));

/** Visual gap between two cells — the hint drops the wrong option that scores highest. */
const deg = (n: number) => ((n % 360) + 360) % 360;
function cellDistance(a: Cell, b: Cell): number {
	const rot = (c: Cell) => (META[c.shape].rotVisible ? deg(c.rotation) : 0);
	const flipped = (c: Cell) => META[c.shape].chiral && c.flip;
	const turn = Math.min(deg(rot(a) - rot(b)), deg(rot(b) - rot(a)));
	return (
		(a.shape !== b.shape ? 3 : 0) +
		(a.color !== b.color ? 2 : 0) +
		Math.abs(a.count - b.count) +
		turn / 90 +
		(flipped(a) !== flipped(b) ? 1 : 0)
	);
}

/* ---------- Symbol renderer ---------- */

// Glyph inner SVG markup in a 0..100 viewBox. No fill: inherits from the <g>.
const GLYPHS: Record<Shape, string> = {
	circle: '<circle cx="50" cy="50" r="40"/>',
	square: '<rect x="14" y="14" width="72" height="72" rx="6"/>',
	triangle: '<polygon points="50,10 90,86 10,86"/>',
	diamond: '<polygon points="50,8 92,50 50,92 8,50"/>',
	star: '<polygon points="50,4 61,37 96,37 68,58 79,92 50,71 21,92 32,58 4,37 39,37"/>',
	hexagon: '<polygon points="26,8 74,8 98,50 74,92 26,92 2,50"/>',
	plus: '<polygon points="38,12 62,12 62,38 88,38 88,62 62,62 62,88 38,88 38,62 12,62 12,38 38,38"/>',
	heart: '<path d="M50 86 C16 60 12 34 30 23 C42 16 50 25 50 33 C50 25 58 16 70 23 C88 34 84 60 50 86 Z"/>',
	arrow: '<polygon points="10,38 56,38 56,20 92,50 56,80 56,62 10,62"/>',
	semicircle: '<path d="M12 64 a38 38 0 0 1 76 0 Z"/>',
	quarter: '<path d="M18 82 L82 82 A64 64 0 0 0 18 18 Z"/>',
	ell: '<polygon points="30,12 50,12 50,68 84,68 84,88 30,88"/>',
	flag: '<path d="M26 12 h8 v76 h-8 Z M34 16 L80 31 L34 46 Z"/>',
	zee: '<polygon points="16,12 84,12 84,32 50,68 84,68 84,88 16,88 16,68 50,32 16,32"/>',
};

function SymbolCell({ cell, big = false }: { cell: Cell; big?: boolean }) {
	const color = COLORS[cell.color] ?? COLORS[0];
	const n = Math.max(1, Math.min(4, cell.count));
	const mini = n === 1 ? (big ? 38 : 32) : big ? 19 : 16;
	const cols = n === 1 ? 1 : 2;
	const rot = META[cell.shape].rotVisible ? cell.rotation : 0;
	const flip = META[cell.shape].chiral && cell.flip;
	const transform = `rotate(${rot} 50 50)${flip ? ' translate(100 0) scale(-1 1)' : ''}`;
	return (
		<span className="sy-cell" style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
			{Array.from({ length: n }).map((_, i) => (
				<svg key={i} className="sy-shape" width={mini} height={mini} viewBox="0 0 100 100" aria-hidden="true">
					<g fill={color} transform={transform} dangerouslySetInnerHTML={{ __html: GLYPHS[cell.shape] }} />
				</svg>
			))}
		</span>
	);
}

export default function SymbolesGame({ gameId }: { gameId: string }) {
	const [diffKey, setDiffKey] = useState<keyof typeof DIFFS>('facile');
	const [question, setQuestion] = useState<Question>(() => generateQuestion(DIFFS.facile));
	const [score, setScore] = useState(0); // daily: suites réussies (unused in free practice)
	const [status, setStatus] = useState<Status>('playing');
	const [chosen, setChosen] = useState<number | null>(null);
	const [eliminated, setEliminated] = useState<number[]>([]);
	const [peeked, setPeeked] = useState(false);
	const [hintNote, setHintNote] = useState('');
	// Daily challenge
	const [daily, setDaily] = useState(false);
	const [dailyLoading, setDailyLoading] = useState(false);
	const [alreadyPlayed, setAlreadyPlayed] = useState(false);
	const [started, setStarted] = useState(false);
	const [qIndex, setQIndex] = useState(0);
	const [elapsed, setElapsed] = useState(0);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const startedRef = useRef(false); // free-mode "first answer" flag
	const startRef = useRef(0); // daily chrono start (epoch ms)
	const dailySeedRef = useRef<{ seed: number; diffIndex: number } | null>(null);
	// Levels mode: a level = a fixed set of N seeded questions.
	const lv = useLevels(gameId, symbolesLevels);
	const [lvQuestions, setLvQuestions] = useState<Question[]>([]);
	const [lvCorrect, setLvCorrect] = useState(0);
	const lvCorrectRef = useRef(0);
	const timed = daily || lv.playing;
	const gate = useHintGate(timed, status === 'playing' && (!timed || started));

	useEffect(() => {
		return () => {
			if (timer.current) clearTimeout(timer.current);
		};
	}, []);

	/* Daily / levels chrono. */
	const ticking = (daily || lv.playing) && started && status === 'playing';
	usePlayClock(startRef, ticking, daily ? gameId : null);
	useEffect(() => {
		if (!ticking) return;
		const id = setInterval(
			() => setElapsed(Math.round((Date.now() - startRef.current) / 10)),
			50,
		);
		return () => clearInterval(id);
	}, [ticking]);

	const newGame = useCallback((key: keyof typeof DIFFS) => {
		if (timer.current) clearTimeout(timer.current);
		setDaily(false);
		setAlreadyPlayed(false);
		setStarted(false);
		setDiffKey(key);
		setQuestion(generateQuestion(DIFFS[key]));
		setScore(0);
		setQIndex(0);
		setElapsed(0);
		setStatus('playing');
		setChosen(null);
		setEliminated([]);
		setPeeked(false);
		setHintNote('');
		startedRef.current = false;
	}, []);

	/* Daily: one attempt per device, resumable; server-issued seed. */
	const startDaily = useCallback(async () => {
		if (timer.current) clearTimeout(timer.current);
		setDaily(true);
		setChosen(null);
		setEliminated([]);
		setPeeked(false);
		setHintNote('');

		const run = loadDailyRun(gameId);
		if (run && run.seed != null) {
			const di = run.diffIndex ?? 0;
			dailySeedRef.current = { seed: run.seed, diffIndex: di };
			setDailyLoading(false);
			setDiffKey(DIFF_ORDER[di] ?? 'facile');
			const st = (run.state as DailyState) ?? { solved: 0, qIndex: 0 };
			setScore(st.solved);
			setQIndex(st.qIndex);
			setQuestion(dailyQ(run.seed, di, st.qIndex));
			setStarted(true);
			if (run.done) {
				setStatus('won');
				setAlreadyPlayed(true);
				setElapsed(run.finalTime ?? 0);
			} else {
				setStatus('playing');
				setAlreadyPlayed(false);
				startRef.current = run.startedAt;
				setElapsed(Math.round((Date.now() - run.startedAt) / 10));
			}
			return;
		}

		// Fresh: fetch today's seed and arm (Start not pressed yet).
		setAlreadyPlayed(false);
		setStatus('playing');
		setStarted(false);
		setScore(0);
		setQIndex(0);
		setElapsed(0);
		setDailyLoading(true);
		const { seed, diffIndex } = await getDaily(gameId);
		dailySeedRef.current = { seed, diffIndex };
		setDiffKey(DIFF_ORDER[diffIndex] ?? 'facile');
		setQuestion(dailyQ(seed, diffIndex, 0));
		setDailyLoading(false);
	}, [gameId]);

	/* Levels mode: start a level from its config (N seeded questions); grade on finish. */
	const startLevel = useCallback((level: number) => {
		if (timer.current) clearTimeout(timer.current);
		const cfg = lv.play(level);
		setDaily(false);
		setLvQuestions(cfg.questions);
		setLvCorrect(0);
		lvCorrectRef.current = 0;
		setQuestion(cfg.questions[0]);
		setQIndex(0);
		setScore(0);
		setStatus('playing');
		setChosen(null);
		setEliminated([]);
		setPeeked(false);
		setHintNote('');
		setStarted(false); // ready-gate: blurred board + ▶ Commencer starts the chrono
		setElapsed(0);
		trackGame(gameId, 'game_started');
	}, [lv, gameId]);

	const armLevels = useCallback(() => {
		if (timer.current) clearTimeout(timer.current);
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

	const { celebrating } = useCelebration(status === 'won');

	/* Commencer: consumes the attempt and starts the chrono. */
	const startTimer = useCallback(() => {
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
				state: { solved: 0, qIndex: 0 } satisfies DailyState,
			});
		}
	}, [gameId, daily]);

	const choose = (idx: number) => {
		if (status !== 'playing' || chosen !== null) return;
		if ((daily || lv.playing) && !started) return;
		const correct = cellKey(question.options[idx]) === cellKey(question.answer);
		setChosen(idx);

		if (lv.playing) {
			const nowCorrect = correct ? lvCorrectRef.current + 1 : lvCorrectRef.current;
			lvCorrectRef.current = nowCorrect;
			setLvCorrect(nowCorrect);
			if (!correct) setHintNote('La règle : ' + question.rule + '.');
			const isLast = qIndex + 1 >= QUESTIONS_PER_LEVEL;
			if (isLast) {
				const finalTime = Math.round((Date.now() - startRef.current) / 10);
				setElapsed(finalTime);
				const passed = nowCorrect >= QUESTIONS_PER_LEVEL - 1;
				trackGame(gameId, passed ? 'game_won' : 'game_over');
				timer.current = setTimeout(() => {
					lv.finish({ won: passed, score: finalTime, stat: nowCorrect });
				}, correct ? 700 : 1400);
				return;
			}
			timer.current = setTimeout(() => {
				const ni = qIndex + 1;
				setQIndex(ni);
				setQuestion(lvQuestions[ni]);
				setChosen(null);
				setEliminated([]);
				setPeeked(false);
				setHintNote('');
			}, correct ? 700 : 1400);
			return;
		}

		if (daily) {
			const sd = dailySeedRef.current;
			if (correct && score + 1 >= DAILY_TARGET) {
				const finalTime = Math.round((Date.now() - startRef.current) / 10);
				setScore(score + 1);
				setElapsed(finalTime);
				setStatus('won');
				trackGame(gameId, 'game_won');
				saveDailyRun(gameId, {
					startedAt: startRef.current,
					done: true,
					finalTime,
					seed: sd?.seed,
					diffIndex: sd?.diffIndex,
					state: { solved: score + 1, qIndex } satisfies DailyState,
				});
				return;
			}
			if (correct) setScore(score + 1);
			// Wrong answers don't end the run — the chrono keeps running.
			const nextSolved = correct ? score + 1 : score;
			timer.current = setTimeout(() => {
				const ni = qIndex + 1;
				setQIndex(ni);
				setQuestion(dailyQ(sd!.seed, sd!.diffIndex, ni));
				setChosen(null);
				setEliminated([]);
				setPeeked(false);
				setHintNote('');
				saveDailyRun(gameId, {
					startedAt: startRef.current,
					done: false,
					seed: sd?.seed,
					diffIndex: sd?.diffIndex,
					state: { solved: nextSolved, qIndex: ni } satisfies DailyState,
				});
			}, 700);
			return;
		}

		// Free mode (endless practice — no score). Wrong answer reveals the rule, then we move on.
		if (!startedRef.current) {
			startedRef.current = true;
			trackGame(gameId, 'game_started');
		}
		if (!correct) {
			setHintNote('La règle : ' + question.rule + '.');
			trackGame(gameId, 'solution_shown');
		}
		timer.current = setTimeout(
			() => {
				setQuestion(generateQuestion(DIFFS[diffKey]));
				setChosen(null);
				setEliminated([]);
				setPeeked(false);
				setHintNote('');
			},
			correct ? 700 : 1700,
		);
	};

	/* Hint (all modes, gated in the timed ones): drop the wrong option that looks
	   furthest from the answer. Deterministic, and it never names the rule. */
	const eliminate = () => {
		if (status !== 'playing' || chosen !== null || !gate.ready) return;
		const answerKey = cellKey(question.answer);
		const remaining = question.options
			.map((c, i) => ({ c, i }))
			.filter(({ c, i }) => cellKey(c) !== answerKey && !eliminated.includes(i));
		if (remaining.length <= 1) return;
		const worst = remaining.reduce((a, b) =>
			cellDistance(b.c, question.answer) > cellDistance(a.c, question.answer) ? b : a,
		);
		setEliminated((prev) => [...prev, worst.i]);
		setHintNote('Une option écartée : c’est celle qui s’éloigne le plus de la logique de la suite.');
		gate.consume();
		trackGame(gameId, 'hint_used');
	};

	/* Reveal: highlight the correct option (free mode only). */
	const peek = () => {
		if (status !== 'playing' || chosen !== null || peeked) return;
		setPeeked(true);
		setHintNote('La règle est « ' + question.rule + ' ».');
		trackGame(gameId, 'solution_shown');
	};

	const answerKey = cellKey(question.answer);
	const optionClass = (idx: number) => {
		const isAnswer = cellKey(question.options[idx]) === answerKey;
		if (chosen === null) {
			if (peeked && isAnswer) return 'sy-opt good';
			if (eliminated.includes(idx)) return 'sy-opt dim';
			return 'sy-opt';
		}
		if (isAnswer) return 'sy-opt good';
		if (idx === chosen) return 'sy-opt bad';
		return 'sy-opt dim';
	};

	const armed = (daily || lv.playing) && !started;

	return (
		<div className="sy-root">
			<style>{CSS}</style>

			<ModeToggle
				daily={daily}
				onFree={() => { if (lv.active) { lv.exit(); newGame(diffKey); } else if (daily) newGame(diffKey); }}
				onDaily={() => { lv.exit(); startDaily(); }}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			{lv.active ? (
				<>
					<div className="sy-daily-tag">
						{lv.menu
							? 'Progression — réussis un niveau pour débloquer le suivant'
							: `Niveau ${lv.level} · ${symbolesLevels.config(lv.level).tierLabel}`}
					</div>
					{lv.playing && (
						<div className="sy-daily-status">
							<span className="sy-score">Question {Math.min(qIndex + 1, QUESTIONS_PER_LEVEL)}/{QUESTIONS_PER_LEVEL}</span>
							<span className="sy-best">✓ {lvCorrect}</span>
							<span className="sy-best">⏱ <span className="chrono">{fmtTime(elapsed)}</span></span>
						</div>
					)}
				</>
			) : daily ? (
				<>
					<div className="sy-daily-tag">
						{dailyLoading
							? 'Préparation du défi…'
							: `Défi du jour · ${dailyWeekdayLabel()} · ${DIFFS[diffKey].label} · 3 suites`}
					</div>
					<div className="sy-daily-status">
						<span className="sy-score">Réussies {Math.min(score, DAILY_TARGET)}/{DAILY_TARGET}</span>
						<span className="sy-best">⏱ <span className="chrono">{fmtTime(elapsed)}</span></span>
					</div>
				</>
			) : (
				<div className="sy-bar">
					<div className="sy-pills" role="tablist" aria-label="Difficulté">
						{diffKeys(DIFFS, gameId).map((k) => (
							<button
								key={k}
								role="tab"
								aria-selected={diffKey === k}
								className={`sy-pill ${diffKey === k ? 'active' : ''}`}
								onClick={() => newGame(k)}
							>
								{DIFFS[k].label}
							</button>
						))}
					</div>
				</div>
			)}

			{lv.active && lv.menu && (
				<LevelSelect progress={lv.progress} onPick={startLevel} onClose={closeLevels} />
			)}
			<div className="sy-playwrap">
				{celebrating && !lv.active && <Celebration />}
				<div className={`sy-seq ${armed ? 'blurred' : ''}`} aria-label="Séquence">
					{question.terms.map((t, i) => (
						<span key={i} className="sy-term">
							<SymbolCell cell={t} big />
						</span>
					))}
					<span className="sy-term q">?</span>
				</div>

				<div className={`sy-options ${armed ? 'blurred' : ''}`}>
					{question.options.map((c, i) => (
						<button
							key={i}
							className={optionClass(i)}
							onClick={() => choose(i)}
							disabled={chosen !== null || eliminated.includes(i) || armed}
							aria-label={`Option ${i + 1}`}
						>
							<SymbolCell cell={c} big />
						</button>
					))}
				</div>

				{daily && dailyLoading && (
					<div className="sy-overlay">
						<div className="sy-overlay-card">Préparation du défi…</div>
					</div>
				)}
				{armed && !dailyLoading && status !== 'won' && (
					<div className="sy-overlay">
						<button className="sy-startbtn" onClick={startTimer}>
							{lv.playing ? `▶ Niveau ${lv.level} — Commencer` : '▶ Commencer'}
						</button>
					</div>
				)}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={symbolesLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={`${lvCorrect}/${QUESTIONS_PER_LEVEL} correct · ${fmtTime(elapsed)}`}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}
			</div>

			{status === 'playing' && chosen === null && !lv.menu && !lv.done && (
				<div className="sy-actions">
					<button className="sy-act" onClick={eliminate} disabled={!gate.ready || (timed && !started)}>{gate.label}</button>
					{!daily && !lv.active && <button className="sy-act" onClick={peek}>👁 Voir la réponse</button>}
				</div>
			)}

			{hintNote && <p className="sy-hint-note" aria-live="polite">💡 {hintNote}</p>}

			{lv.active && !lv.menu && (
				<p className="sy-help">
					Une série de {QUESTIONS_PER_LEVEL} suites : réponds vite et sans faute. Il faut au moins{' '}
					{QUESTIONS_PER_LEVEL - 1}/{QUESTIONS_PER_LEVEL} pour valider le niveau, {QUESTIONS_PER_LEVEL}/{QUESTIONS_PER_LEVEL} pour viser 3 étoiles.
				</p>
			)}

			{!daily && !lv.active && (
				<p className="sy-help">
					Trouve le symbole suivant de la suite. Entraîne-toi autant que tu veux : une bonne réponse
					enchaîne, une erreur révèle la règle puis on passe à la suivante.
				</p>
			)}

			{daily && status === 'won' && (
				<div className="sy-daily-won">
					{alreadyPlayed ? (
						<>Défi du jour déjà relevé · <strong>{fmtTime(elapsed)}</strong> — reviens demain&nbsp;!</>
					) : (
						<>🎉 3 suites réussies en <strong>{fmtTime(elapsed)}</strong></>
					)}
				</div>
			)}

			{daily && status === 'playing' && (
				<p className="sy-help">
					Réussis 3 suites le plus vite possible. Une erreur ne t'arrête pas, mais le chrono
					continue de tourner.
				</p>
			)}

			{daily && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={status === 'won' ? elapsed : undefined} />
			)}

			{!daily && !lv.active && <LeaderboardCorner game={gameId} metric="time" />}
		</div>
	);
}

/* ---------- Styles (Ludiven charte + dark mode) ---------- */

const CSS = `
.sy-root {
  --sy-accent: var(--accent-regular);
  --sy-ok: #2f9e6f;
  --sy-bad: #d9534f;

  width: 100%;
  max-width: 460px;
  margin-inline: auto;
  color: var(--gray-0);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.sy-daily-tag {
  text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500;
  margin-bottom: 0.6rem;
}
.sy-daily-status { display: flex; gap: 0.5rem; font-weight: 700; font-size: 13px; margin-bottom: 1.5rem; }

.sy-bar {
  width: 100%;
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;
  margin-bottom: 1.5rem;
}
.sy-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.sy-pill {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 12px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.sy-pill.active { background: var(--sy-accent); color: var(--accent-text-over); border-color: var(--sy-accent); }
.sy-scores { display: flex; gap: 0.5rem; font-weight: 700; font-size: 13px; }
.sy-score { background: var(--sy-accent); color: var(--accent-text-over); border-radius: 999px; padding: 5px 12px; }
.sy-best { background: var(--gray-900); color: var(--gray-0); border-radius: 999px; padding: 5px 12px; }

.sy-actions {
  display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;
  margin-top: 1.25rem;
}
.sy-act {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300);
  font: inherit; font-weight: 500; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer;
  transition: color var(--theme-transition), background-color var(--theme-transition), border-color var(--theme-transition);
}
.sy-act:hover:not(:disabled) { background: var(--gray-800); border-color: var(--sy-accent); color: var(--sy-accent); }
.sy-act:disabled { opacity: 0.5; cursor: default; }

.sy-playwrap { width: 100%; position: relative; }
/* Torches of the stone chamber on the game card, one either side of the glyphs. */
.sy-playwrap::before {
  content: ''; position: absolute; inset: -26px -10px auto; height: 150px; z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(26% 42% at 4% 22%, rgba(255, 168, 74, 0.5), transparent 70%),
    radial-gradient(26% 42% at 96% 22%, rgba(180, 108, 255, 0.42), transparent 70%);
  filter: blur(10px);
}

.sy-seq {
  display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; align-items: center;
  margin-bottom: 1.75rem;
}
.sy-term {
  min-width: 56px; height: 56px; padding: 0 8px;
  display: flex; align-items: center; justify-content: center;
  border-radius: 14px; background: var(--gray-999); border: 1.5px solid var(--gray-800);
  font-weight: 700; font-size: 22px; color: var(--gray-0);
  box-shadow: var(--shadow-sm);
}
.sy-term.q { color: var(--sy-accent); border-color: var(--sy-accent); border-style: dashed; }

.sy-options {
  width: 100%;
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px;
}
.sy-opt {
  height: 72px; border-radius: 16px; border: 1.5px solid var(--gray-700);
  background: var(--gray-999); color: var(--gray-0);
  display: flex; align-items: center; justify-content: center;
  font: inherit; cursor: pointer;
  transition: transform 0.08s ease, background 0.12s ease, border-color 0.12s ease;
}
.sy-opt:hover:not(:disabled) { border-color: var(--sy-accent); }
.sy-opt:active:not(:disabled) { transform: scale(0.97); }
.sy-opt.good { background: var(--sy-ok); border-color: var(--sy-ok); }
.sy-opt.bad { background: var(--sy-bad); border-color: var(--sy-bad); }
.sy-opt.dim { opacity: 0.45; }

/* Symbol cell: grid of 1..4 mini-shapes. */
.sy-cell { display: grid; gap: 3px; place-items: center; place-content: center; }
.sy-shape { display: block; }

.sy-seq.blurred, .sy-options.blurred { filter: blur(5px); opacity: 0.45; pointer-events: none; }
.sy-overlay {
  position: absolute; inset: -8px; z-index: 2;
  display: flex; align-items: center; justify-content: center;
}
.sy-overlay-card {
  background: var(--gray-999); border: 2px solid var(--sy-accent);
  border-radius: 16px; padding: 16px 24px; box-shadow: var(--shadow-lg); color: var(--gray-300);
}
.sy-startbtn {
  border: none; background: var(--sy-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 18px;
  border-radius: 999px; padding: 14px 40px; cursor: pointer; box-shadow: var(--shadow-lg);
}

.sy-help { max-width: 380px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin-top: 1.5rem; }

.sy-hint-note {
  max-width: 420px;
  margin: 1rem auto 0;
  text-align: center;
  font-size: 13px;
  line-height: 1.5;
  color: var(--sy-ok);
  background: var(--accent-overlay);
  border: 1px solid var(--sy-ok);
  border-radius: 12px;
  padding: 8px 14px;
}

.sy-over { text-align: center; margin-top: 1.5rem; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; }
.sy-rule { color: var(--gray-300); font-size: 14px; max-width: 40ch; line-height: 1.5; }
.sy-rule strong { color: var(--gray-0); }
.sy-final { font-size: 22px; font-weight: 700; color: var(--sy-accent); margin: 0.25rem 0; }
.sy-replay {
  border: none; background: var(--sy-accent); color: var(--accent-text-over);
  font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 26px; cursor: pointer;
}

.sy-daily-won { text-align: center; font-size: 16px; color: var(--gray-0); margin-top: 1.5rem; }
.sy-daily-won strong { color: var(--sy-accent); font-variant-numeric: tabular-nums; }
/* Dark theme: --accent-regular stays dark purple (about 2:1 on the night grounds); its light purple reads. */
.theme-dark .sy-act:hover:not(:disabled), .theme-dark .sy-term.q, .theme-dark .sy-final, .theme-dark .sy-daily-won strong { color: var(--accent-dark); }

@media (prefers-reduced-motion: reduce) { .sy-opt { transition: none; } }
`;
