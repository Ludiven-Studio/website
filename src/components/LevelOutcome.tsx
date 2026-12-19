/* Shared end-of-level card for the progression mode: 1-3 stars on a win (with
   Next / Replay / Map; Replay stays next to Next until the 3 stars), or a retry prompt on a loss. Game-agnostic. */

import Celebration, { useOutcomeHold } from './Celebration';
import { tr, type GameLang } from '../lib/gameLang';

interface Props {
	level: number;
	lastLevel: number;
	won: boolean;
	stars: number;
	onNext: () => void;
	onReplay: () => void;
	onMenu: () => void;
	/** Optional extra line, e.g. "Résolu en 42 s · 18 coups". */
	detail?: string;
	lang?: GameLang;
}

export default function LevelOutcome({ level, lastLevel, won, stars, onNext, onReplay, onMenu, detail, lang = 'fr' }: Props) {
	// Every game mounts this the instant the level ends, so the card used to land straight on
	// top of the board. Now the board is left alone for half a second, then the cocotte gets
	// hers — which is why games hide their own celebration while a level is running.
	const phase = useOutcomeHold();
	if (phase === 'board') return null;
	if (phase === 'beat') return <Celebration won={won} />;

	const next = won && level < lastLevel;
	const retry = !next || stars < 3;
	const three = next && retry;

	return (
		<div className="lo-wrap" role="dialog" aria-label={won ? tr(lang, { fr: 'Niveau réussi', en: 'Level cleared', es: 'Nivel superado' }) : tr(lang, { fr: 'Niveau échoué', en: 'Level failed', es: 'Nivel fallido' })}>
			<style>{CSS}</style>
			<div className={three ? 'lo-card three' : 'lo-card'}>
				{won && (
					<p className="lo-stars" aria-label={tr(lang, { fr: `${stars} étoiles sur 3`, en: `${stars} stars out of 3`, es: `${stars} estrellas de 3` })}>
						{[1, 2, 3].map((s) => (
							<span key={s} className={s <= stars ? 'on' : ''}>★</span>
						))}
					</p>
				)}
				<h2>{won ? tr(lang, { fr: `Niveau ${level} réussi !`, en: `Level ${level} cleared!`, es: `¡Nivel ${level} superado!` }) : tr(lang, { fr: 'Échoué', en: 'Failed', es: 'Fallido' })}</h2>
				{detail && <p className="lo-detail">{detail}</p>}
				<div className="lo-btns">
					<button className="lo-btn ghost" onClick={onMenu}>🗺 {tr(lang, { fr: 'Carte', en: 'Map', es: 'Mapa' })}</button>
					{retry && (
						<button className={next ? 'lo-btn ghost' : 'lo-btn'} onClick={onReplay}>↻ {tr(lang, { fr: 'Rejouer', en: 'Replay', es: 'Repetir' })}</button>
					)}
					{next && <button className="lo-btn" onClick={onNext}>{tr(lang, { fr: 'Niveau', en: 'Level', es: 'Nivel' })} {level + 1} →</button>}
				</div>
			</div>
		</div>
	);
}

const CSS = `
/* Docked at the bottom, no blur: the solved board (the point of the puzzle) stays visible. */
.lo-wrap { position: absolute; inset: -8px; z-index: 10; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 10px; pointer-events: none; animation: lo-fade 0.25s ease; }
.lo-card { pointer-events: auto; background: var(--gray-999); border: 2px solid var(--accent-regular); border-radius: 20px; padding: 16px 26px; text-align: center; box-shadow: var(--shadow-lg); max-width: 320px; }
.lo-card h2 { font-family: var(--font-brand); font-weight: 600; margin: 4px 0 2px; font-size: 22px; color: var(--gray-0); }
.lo-stars { font-size: 32px; letter-spacing: 5px; color: var(--gray-600); margin: 0 0 4px; }
.lo-stars .on { color: #f5a623; }
.lo-detail { color: var(--gray-300); font-size: 13px; margin: 2px 0 12px; }
.lo-btns { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; margin-top: 8px; }
.lo-btn { border: none; background: var(--accent-regular); color: var(--accent-text-over); font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 22px; cursor: pointer; }
.lo-btn.ghost { background: transparent; color: var(--gray-300); border: 1.5px solid var(--gray-700); }
/* Map, Replay and Next on one row down to a 360 px phone. */
.lo-card.three { max-width: 360px; padding: 16px 14px; }
.lo-card.three .lo-btns { gap: 0.4rem; }
.lo-card.three .lo-btn { padding: 10px 13px; font-size: 14px; white-space: nowrap; }
@keyframes lo-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .lo-wrap { animation: none; } }
`;
