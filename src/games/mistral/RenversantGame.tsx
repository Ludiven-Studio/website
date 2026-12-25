import { useCallback, useEffect, useRef, useState } from 'react';
import { trackGame } from '../../lib/analytics';
import { dailyDifficultyIndex, dailyTierOrdinal, dailyWeekdayLabel, loadDailyRun, saveDailyRun } from '../../lib/leaderboard';
import { useLevels } from '../../lib/useLevels';
import { usePlayClock } from '../../lib/usePlayClock';
import { encodePacked, fmtCentis, formatScore } from '../../lib/scoreFormat';
import { DAILY_LB } from '../../data/dailyLb';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import LevelOutcome from '../../components/LevelOutcome';
import LevelSelect from '../../components/LevelSelect';
import ModeToggle from '../../components/ModeToggle';
import { starsFor } from './levels';
import { PictureBoard, type BoardState, type Picture, type Win } from './picture';
import { dailyNumber, dailyPicture, freePicture, GAME_ID, renversantLevels } from './renversant';
import { GAME_NAME } from './settings';
import { thumbUrl } from './thumb';
import { sfx } from './sound';
import { DOUBLE_TAP_MS } from '../useConfirmTap';

const MUTE_KEY = 'renversant:mute';
// The daily board: moves first, then the play time in centiseconds (ascending is better).
const LB_ID = `${GAME_ID}-t`;
const lbFormat = (v: number) => formatScore(DAILY_LB.renversant.fmt, v);
const centisOf = (run: { state?: unknown } | null): number => Number((run?.state as { cs?: number } | undefined)?.cs) || 0;
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

interface DailyResult {
	moves: number;
	/** Play time from the first move to the win, in centiseconds; 0 when unknown. */
	cs: number;
	stars: number;
	solUsed: boolean;
	/** Won before today, on an earlier visit. */
	earlier: boolean;
}

export default function RenversantGame() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const fxRef = useRef<HTMLCanvasElement>(null);
	const hlRef = useRef<HTMLDivElement>(null);
	const boardRef = useRef<PictureBoard | null>(null);
	const [bs, setBs] = useState<BoardState | null>(null);
	const [pic, setPic] = useState<Picture | null>(null);
	const [daily, setDaily] = useState(false);
	const [dailyDone, setDailyDone] = useState<DailyResult | null>(null);
	const [freeWin, setFreeWin] = useState<Win | null>(null);
	// The level card shows the winning count, not the board's live one (a restart under it used to read « 0 coups »).
	const [levelMoves, setLevelMoves] = useState(0);
	const [muted, setMuted] = useState(false);
	const [copied, setCopied] = useState(false);
	const copiedTimer = useRef(0);
	// In the daily, the first tap on Solution only warns: seeing it spends the day's attempt.
	const [solArmed, setSolArmed] = useState(false);
	const solArmedAt = useRef(0);
	const startedRef = useRef(0);
	// A tab picked while the progression still loads wins over the landing resume() would choose.
	const pickedRef = useRef(false);
	const playRef = useRef<HTMLDivElement>(null);
	const lv = useLevels(GAME_ID, renversantLevels);
	const modeRef = useRef<'levels' | 'daily' | 'free'>('levels');
	modeRef.current = lv.active ? 'levels' : daily ? 'daily' : 'free';
	// The board takes taps and keys only while nothing covers it.
	const liveRef = useRef(true);
	liveRef.current = !lv.menu && !lv.done && !freeWin;

	const onWin = useRef<(w: Win) => void>(() => {});
	onWin.current = (w: Win) => {
		const mode = modeRef.current;
		trackGame(GAME_ID, 'game_won', { mode, level: lv.level, moves: w.moves, solution: w.solUsed });
		if (mode === 'levels') {
			// A level cleared with the solution shown earns nothing: it must be done again without.
			setLevelMoves(w.moves);
			lv.finish({ won: !w.solUsed, score: w.moves, stat: w.moves });
		} else if (mode === 'daily') {
			const run = loadDailyRun(GAME_ID);
			if (run?.done) return;
			const cs = startedRef.current ? Math.max(1, Math.round((Date.now() - startedRef.current) / 10)) : 0;
			saveDailyRun(GAME_ID, { startedAt: startedRef.current || Date.now(), done: true, finalTime: w.moves, state: { cs }, abandoned: w.solUsed || undefined });
			setDailyDone({ moves: w.moves, cs, stars: w.solUsed ? 0 : starsFor(w.moves, pic?.par ?? 0), solUsed: w.solUsed, earlier: false });
		} else setFreeWin(w);
	};

	useEffect(() => {
		const b = new PictureBoard(canvasRef.current!, fxRef.current!, hlRef.current!, {
			state: setBs,
			win: (w) => onWin.current(w),
			live: () => liveRef.current,
		});
		boardRef.current = b;
		let m = false;
		try {
			m = localStorage.getItem(MUTE_KEY) === '1';
		} catch {
			/* storage blocked */
		}
		sfx.on = !m;
		setMuted(m);
		const ro = new ResizeObserver(() => b.layout());
		ro.observe(canvasRef.current!.parentElement!);
		return () => {
			clearTimeout(copiedTimer.current);
			ro.disconnect();
			b.destroy();
			boardRef.current = null;
		};
	}, []);

	const show = useCallback((p: Picture) => {
		setPic(p);
		setFreeWin(null);
		boardRef.current?.load(p);
	}, []);

	const startLevel = useCallback((level: number) => {
		pickedRef.current = true;
		const p = lv.play(level);
		setDaily(false);
		show(p);
		trackGame(GAME_ID, 'game_started', { mode: 'levels', level });
	}, [lv, show]);

	const newFree = useCallback(() => {
		pickedRef.current = true;
		setDaily(false);
		show(freePicture());
		trackGame(GAME_ID, 'game_started', { mode: 'free' });
	}, [show]);

	const startDaily = useCallback(() => {
		pickedRef.current = true;
		setDaily(true);
		const p = dailyPicture(dailyDifficultyIndex(), dailyTierOrdinal());
		const run = loadDailyRun(GAME_ID);
		setDailyDone(
			run?.done
				? { moves: run.finalTime ?? 0, cs: centisOf(run), stars: run.abandoned ? 0 : starsFor(run.finalTime ?? 0, p.par), solUsed: !!run.abandoned, earlier: true }
				: null,
		);
		startedRef.current = run?.startedAt ?? 0;
		show(p);
		trackGame(GAME_ID, 'game_started', { mode: 'daily' });
	}, [show]);

	const armLevels = useCallback(() => {
		pickedRef.current = true;
		setDaily(false);
		lv.enter();
	}, [lv]);
	const closeLevels = useCallback(() => {
		if (!lv.close()) newFree();
	}, [lv, newFree]);

	// Levels open on the next level to play; a ?defi link opens the daily.
	useEffect(() => {
		const q = new URLSearchParams(location.search);
		if (q.has('defi') || q.get('mode') === 'defi' || q.get('mode') === 'daily') {
			startDaily();
			return;
		}
		void lv.resume().then((next) => {
			if (pickedRef.current) {
				// Every level cleared opens the grid by itself: not over a game the player has started elsewhere.
				if (next == null && modeRef.current !== 'levels') lv.exit();
				return;
			}
			if (next != null) startLevel(next);
			else show(freePicture());
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// The daily's attempt starts with its first move: that is when it counts as played today.
	useEffect(() => {
		if (!daily || dailyDone || !bs || bs.moves !== 1 || startedRef.current) return;
		// Another tab may have finished it since this one opened.
		const run = loadDailyRun(GAME_ID);
		if (run?.done) {
			setDailyDone({ moves: run.finalTime ?? 0, cs: centisOf(run), stars: run.abandoned ? 0 : starsFor(run.finalTime ?? 0, pic?.par ?? 0), solUsed: !!run.abandoned, earlier: true });
			return;
		}
		startedRef.current = Date.now();
		saveDailyRun(GAME_ID, { startedAt: startedRef.current, done: false });
	}, [daily, dailyDone, bs, pic]);

	useEffect(() => setSolArmed(false), [daily, pic, bs?.moves]);

	const openSolution = () => {
		const b = boardRef.current;
		if (!b || !bs) return;
		if (daily && !dailyDone) {
			if (!solArmed) {
				solArmedAt.current = performance.now();
				setSolArmed(true);
				return;
			}
			if (performance.now() - solArmedAt.current < DOUBLE_TAP_MS) return;
			saveDailyRun(GAME_ID, { startedAt: startedRef.current || Date.now(), done: true, finalTime: bs.moves, abandoned: true });
			setDailyDone({ moves: bs.moves, cs: 0, stars: 0, solUsed: true, earlier: false });
			trackGame(GAME_ID, 'daily_revealed', { mode: 'daily', moves: bs.moves });
		}
		setSolArmed(false);
		b.openSolution();
	};

	// The daily's chrono stops while the page is hidden; it starts with the first move.
	usePlayClock(startedRef, daily && !dailyDone && (bs?.moves ?? 0) > 0, daily && !dailyDone ? GAME_ID : null);
	const dailyScore = dailyDone && !dailyDone.solUsed && dailyDone.cs ? encodePacked(10_000_000, [dailyDone.moves, Math.min(9_999_999, dailyDone.cs)]) : undefined;

	// Nothing under the level grid takes focus or keys.
	const menuOpen = lv.active && lv.menu;
	useEffect(() => {
		if (playRef.current) playRef.current.inert = menuOpen;
	}, [menuOpen]);

	const toggleMute = () => {
		sfx.on = !sfx.on;
		setMuted(!sfx.on);
		try {
			localStorage.setItem(MUTE_KEY, sfx.on ? '0' : '1');
		} catch {
			/* storage blocked */
		}
	};

	const n = dailyNumber();
	const dayTitle = n >= 1 ? `Défi n° ${n}` : 'Défi du jour';
	const shareLine = dailyDone
		? `${GAME_NAME} · ${dayTitle} · ${dailyDone.moves} coup${dailyDone.moves > 1 ? 's' : ''} (par ${pic?.par ?? '?'}) ${dailyDone.solUsed ? '· avec la solution' : stars(dailyDone.stars)}`
		: '';
	const share = async () => {
		const url = `${location.origin}${location.pathname}?defi`;
		try {
			if (navigator.share) await navigator.share({ title: GAME_NAME, text: shareLine, url });
			else {
				await navigator.clipboard.writeText(`${shareLine}\n${url}`);
				setCopied(true);
				clearTimeout(copiedTimer.current);
				copiedTimer.current = window.setTimeout(() => setCopied(false), 1800);
			}
		} catch {
			/* share sheet closed */
		}
	};

	const b = boardRef.current;
	const s = bs;
	const solOpen = !!s?.sol;
	const ended = !!s?.won;
	// Under an end card, Recommencer starts the level or the picture again and lets the card go.
	const restart = () => {
		if (lv.active && lv.done) startLevel(lv.level);
		else {
			setFreeWin(null);
			b?.restart();
		}
	};

	return (
		<div className="rv-root">
			<style>{CSS}</style>
			<canvas className="rv-fx" ref={fxRef} aria-hidden="true" />

			<ModeToggle
				daily={daily}
				onFree={() => {
					if (lv.active) lv.exit();
					newFree();
				}}
				onDaily={() => {
					lv.exit();
					startDaily();
				}}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			<div className="rv-head">
				<p className="rv-title">
					{lv.active
						? lv.menu && !lv.level
							? 'Choisis une image'
							: `Niveau ${lv.level} · ${pic?.title ?? ''}`
						: daily
							? `${dayTitle} · ${dailyWeekdayLabel()}`
							: `Libre · ${pic?.title ?? ''}`}
				</p>
				<p className="rv-moves" aria-live="polite">
					Coups : {s?.moves ?? 0} · par : {pic?.par ?? '–'}
					{s?.undos ? ` · annulés : ${s.undos}` : ''}
				</p>
			</div>

			{lv.active && lv.menu && <LevelSelect
					progress={lv.progress}
					onPick={startLevel}
					onClose={closeLevels}
					thumb={(l) => <img src={thumbUrl(renversantLevels.config(l))} alt="" width={32} height={32} />}
				/>}

			<div className="rv-play" ref={playRef}>
			<div className="rv-stage edge-safe">
				<div className="rv-wrap">
					<canvas
						className="rv-board"
						ref={canvasRef}
						aria-label="L'image : touche un cube pour choisir sa couleur, glisse-le à gauche ou à droite pour la souffler"
					/>
					<div className="rv-hl" ref={hlRef} aria-hidden="true" />
				</div>

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={renversantLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={
							lv.won
								? `${levelMoves} coups · par ${pic?.par ?? '?'}${levelMoves <= (pic?.par ?? 0) ? ' : parfait !' : ''}`
								: 'Défaite avec la solution : rejoue-la sans pour gagner les étoiles.'
						}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={lv.backToMenu}
					/>
				)}

				{freeWin && (
					<div className="rv-overlay" role="dialog" aria-label="Image défaite">
						<div className="rv-card">
							<p className="rv-stars">{freeWin.solUsed ? '—' : stars(starsFor(freeWin.moves, pic?.par ?? 0))}</p>
							<h2>Image défaite !</h2>
							<p>
								{freeWin.moves} coups · par {pic?.par}
							</p>
							<div className="rv-row">
								<button className="rv-act primary" onClick={newFree}>
									Autre image
								</button>
								<button className="rv-act" onClick={() => setFreeWin(null)}>
									Fermer
								</button>
							</div>
						</div>
					</div>
				)}
			</div>

			<div className="rv-winds">
				<button
					className={`rv-wind${s && s.left < 0 ? ' dead' : ''}${s?.hint === -1 ? ' hint' : ''}`}
					onClick={() => b?.gust(-1)}
					disabled={ended}
					aria-label={`Souffler vers la gauche${s && s.left >= 0 ? ` : ${s.left} cubes sortent` : ''}`}
				>
					<span aria-hidden="true">←</span>
					<span className="rv-count">{s && s.left >= 0 ? s.left : '–'}</span>
				</button>
				<button
					className={`rv-wind${s && s.right < 0 ? ' dead' : ''}${s?.hint === 1 ? ' hint' : ''}`}
					onClick={() => b?.gust(1)}
					disabled={ended}
					aria-label={`Souffler vers la droite${s && s.right >= 0 ? ` : ${s.right} cubes sortent` : ''}`}
				>
					<span className="rv-count">{s && s.right >= 0 ? s.right : '–'}</span>
					<span aria-hidden="true">→</span>
				</button>
			</div>

			<div className="rv-chips" role="group" aria-label="Couleurs">
				{s?.colors.map((c, i) => (
					<button
						key={c.c}
						className="rv-chip"
						style={{ background: c.hex }}
						aria-pressed={c.c === s.sel}
						aria-label={`Couleur ${c.name} (touche ${i + 1})`}
						onClick={() => b?.select(c.c)}
						disabled={ended}
					/>
				))}
			</div>

			{solOpen && s?.sol && (
				<div className="rv-solbar">
					<p aria-live="polite">{s.sol.text}</p>
					<div className="rv-row">
						<button className="rv-act" onClick={() => b?.solBack()} disabled={s.sol.step <= 0 || ended}>
							Précédent
						</button>
						<button className="rv-act primary" onClick={() => b?.solForward()} disabled={s.sol.step >= s.sol.total || ended}>
							Suivant
						</button>
						<button className="rv-act" onClick={() => b?.closeSolution()}>
							Fermer
						</button>
					</div>
				</div>
			)}

			<p className="rv-msg" aria-live="polite">
				{solArmed ? 'Voir la solution abandonne le défi du jour : il ne comptera pas aujourd’hui.' : s?.msg}
			</p>

			<div className="rv-row">
				<button className="rv-act" onClick={() => b?.undo()} disabled={ended || !s?.moves}>
					Annuler
				</button>
				<button className="rv-act" onClick={restart} disabled={!s?.moves}>
					Recommencer
				</button>
				<button className="rv-act" onClick={openSolution} disabled={ended || solOpen}>
					{solArmed ? 'Voir quand même' : 'Solution'}
				</button>
				<button className="rv-btn" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? 'Remettre le son' : 'Couper le son'}>
					{muted ? '🔇' : '🔊'}
				</button>
			</div>
			</div>

			{daily && dailyDone && (
				<div className="rv-done">
					{dailyDone.solUsed ? (
						<p>Solution affichée : le défi du jour ne compte pas aujourd’hui. Nouvelle image demain !</p>
					) : (
						<>
							<p>
								{dailyDone.earlier ? 'Défi du jour déjà relevé : ' : '🎉 Défi relevé : '}
								<strong>
									{dailyDone.moves} coup{dailyDone.moves > 1 ? 's' : ''}
								</strong>
								{dailyDone.cs ? ` en ${fmtCentis(dailyDone.cs)}` : ''}{' '}
								{stars(dailyDone.stars)}. Nouvelle image demain !
							</p>
							<p className="rv-share-line">{shareLine}</p>
							<button className="rv-act primary" onClick={() => void share()}>
								{copied ? 'Copié !' : 'Partager'}
							</button>
						</>
					)}
				</div>
			)}

			{daily && <LeaderboardCorner game={LB_ID} metric="time" actions submitValue={dailyScore} format={lbFormat} />}
			{!daily && !lv.active && <LeaderboardCorner game={LB_ID} metric="time" format={lbFormat} />}

			<p className="rv-help">
				Choisis une couleur (touche un cube ou une pastille), puis souffle-la à gauche ou à droite : ses cubes
				glissent jusqu'à buter, ceux qui passent le bord s'envolent, puis ce qui n'a plus d'appui tombe. Défais toute
				l'image. Les flèches disent combien de cubes sortiraient. 3 étoiles à la par (le moins de coups trouvé), 2 à deux
				coups près. Annuler remet l'image, mais le coup reste compté. Bloqué ? « Solution » montre les coups un par un ;
				le niveau ne compte alors pas. Au clavier : ← →, 1 à 9 pour les couleurs, U pour annuler, R pour recommencer.
			</p>
		</div>
	);
}

/* ---------- Styles (Ludiven charte + dark mode) ---------- */

const CSS = `
.rv-root { display: flex; flex-direction: column; align-items: center; width: 100%; font-family: var(--font-body); }
.rv-fx { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 50; }
.rv-head { text-align: center; margin-bottom: 0.4rem; }
.rv-head p { margin: 0; }
.rv-title { font-weight: 700; font-size: 16px; color: var(--gray-0); }
.rv-moves { color: var(--gray-300); font-size: 13px; font-variant-numeric: tabular-nums; }
.rv-stage { position: relative; width: 100%; max-width: 540px; }
.rv-wrap { position: relative; width: 100%; display: flex; justify-content: center; padding: 0.4rem 0; }
.rv-hl { position: absolute; pointer-events: none; visibility: hidden; }
.rv-hl canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.rv-board { display: block; touch-action: pan-y; border-radius: 8px; background: color-mix(in srgb, var(--gray-700) 35%, transparent); }
.rv-winds { display: flex; gap: 10px; width: 100%; max-width: 540px; margin: 0.3rem 0 0.5rem; }
.rv-wind {
  flex: 1; display: flex; align-items: center; justify-content: center; gap: 10px;
  border: 1.5px solid var(--gray-700); background: var(--gray-900); color: var(--gray-0);
  border-radius: 14px; padding: 10px 0; font: inherit; font-size: 22px; font-weight: 700; cursor: pointer;
}
.rv-wind .rv-count { font-size: 14px; color: var(--gray-300); font-variant-numeric: tabular-nums; }
.rv-wind.dead { opacity: 0.45; }
.rv-wind:disabled { opacity: 0.35; cursor: default; }
.rv-wind.hint { opacity: 1; outline: 3px solid var(--accent-regular); outline-offset: 2px; animation: rv-pulse 0.9s ease-in-out infinite alternate; }
@keyframes rv-pulse { to { transform: scale(1.04); } }
.rv-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: 0.5rem; }
.rv-chip {
  width: 42px; height: 42px; border-radius: 10px; border: 2px solid rgba(0,0,0,0.12); cursor: pointer;
  box-shadow: inset 0 -4px 0 rgba(0,0,0,0.12);
}
.rv-chip[aria-pressed='true'] { outline: 3px solid var(--gray-0); outline-offset: 2px; }
.rv-chip:disabled { opacity: 0.5; cursor: default; }
.rv-msg { min-height: 1.4em; text-align: center; font-weight: 600; font-size: 14px; margin: 0 0 0.6rem; color: var(--gray-0); }
.rv-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.rv-act {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-0);
  font: inherit; font-weight: 600; font-size: 13px; border-radius: 999px; padding: 7px 14px; cursor: pointer;
}
.rv-act.primary { background: var(--accent-regular); border-color: var(--accent-regular); color: var(--accent-text-over); }
.rv-act:disabled { opacity: 0.35; cursor: default; }
.rv-btn {
  border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-0);
  width: 36px; height: 36px; border-radius: 50%; font-size: 16px; cursor: pointer; line-height: 1;
}
.rv-solbar { width: 100%; max-width: 540px; text-align: center; border: 1.5px dashed var(--gray-700); border-radius: 14px; padding: 8px; margin-bottom: 0.6rem; }
.rv-solbar p { margin: 0 0 6px; font-weight: 600; font-size: 14px; }
.rv-play { display: contents; }
.rv-overlay { animation: rv-in 0.3s ease 0.9s both; }
@keyframes rv-in { from { opacity: 0; } }
.rv-overlay { position: absolute; inset: 0; z-index: 10; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 10px; }
.rv-card { background: var(--gray-999); color: var(--gray-0); border: 2px solid var(--accent-regular); border-radius: 20px; padding: 16px 26px; text-align: center; box-shadow: var(--shadow-lg); max-width: 320px; }
.rv-card h2 { margin: 0 0 4px; font-size: 20px; }
.rv-card p { margin: 0 0 12px; color: var(--gray-300); }
.rv-stars { font-size: 28px; color: #f5a623; letter-spacing: 2px; margin: 0 0 4px !important; }
.rv-done { text-align: center; margin: 1rem 0 0; font-size: 15px; }
.rv-done strong { color: var(--link-color); }
.rv-share-line { color: var(--gray-300); font-size: 13px; }
.rv-help { max-width: 460px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin-top: 1.25rem; }
@media (prefers-reduced-motion: reduce) { .rv-wind.hint, .rv-overlay { animation: none; } }
`;
