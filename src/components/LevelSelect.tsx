/* Shared level-select grid for the progression mode. 100 tiles — 200 once the game's
   Expert pack is bought: locked (🔒), unlocked (playable), and cleared (1-3 ★).
   Game-agnostic — each game feeds its own GameProgress and handles onPick(level). */

import type { ReactNode } from 'react';
import type { GameProgress } from '../lib/progression';
import { LEVEL_COUNT, unlockedUpTo } from '../lib/progression';
import ErrorBoundary from './ErrorBoundary';
import GameModal from './GameModal';
import { tr, type GameLang } from '../lib/gameLang';

interface Props {
	progress: GameProgress;
	onPick: (level: number) => void;
	/** Optional total-stars caption; defaults to "X / 300 ⭐". */
	title?: string;
	lang?: GameLang;
	/** Shown as the shared popup (title, close, scroll) rather than laid in the page. The close
	    goes back to what the grid was opened over: see useLevels().close. */
	onClose?: () => void;
	/** Optional headings over runs of levels (a game's worlds), each placed before level `from`. */
	sections?: { from: number; title: string }[];
	/** Optional picture of an unlocked level, shown above its number (a game whose levels are pictures). */
	thumb?: (level: number) => ReactNode;
}

function LevelSelectInner({ progress, onPick, title, lang = 'fr', sections, thumb }: Props) {
	const count = progress.count ?? LEVEL_COUNT;
	const unlocked = unlockedUpTo(progress);
	const totalStars = Object.values(progress.stars).reduce((a, b) => a + b, 0);

	return (
		<div className="ls-wrap">
			<style>{CSS}</style>
			<p className="ls-caption">{title ?? `${totalStars} / ${count * 3} ⭐`}</p>
			<div className={`ls-grid${thumb ? ' thumbs' : ''}`} role="list">
				{Array.from({ length: count }, (_, i) => {
					const level = i + 1;
					const stars: 0 | 1 | 2 | 3 = progress.stars[level] ?? 0;
					const locked = level > unlocked;
					const section = sections?.find((x) => x.from === level);
					const tile = (
						<button
							key={level}
							role="listitem"
							className={`ls-tile ${locked ? 'locked' : ''} ${stars > 0 ? 'done' : ''} ${level === unlocked ? 'next' : ''}`}
							disabled={locked}
							onClick={() => !locked && onPick(level)}
							aria-label={locked
								? tr(lang, { fr: `Niveau ${level} verrouillé`, en: `Level ${level} locked`, es: `Nivel ${level} bloqueado` })
								: tr(lang, { fr: `Niveau ${level}, ${stars} étoile${stars > 1 ? 's' : ''}`, en: `Level ${level}, ${stars} star${stars === 1 ? '' : 's'}`, es: `Nivel ${level}, ${stars} estrella${stars === 1 ? '' : 's'}` })}
						>
							{locked ? (
								<span className="ls-lock">🔒</span>
							) : (
								<>
									{thumb && <span className="ls-thumb" aria-hidden="true">{thumb(level)}</span>}
									<span className="ls-num">{level}</span>
									<span className="ls-stars">
										{[1, 2, 3].map((s) => (
											<span key={s} className={s <= stars ? 'on' : ''}>★</span>
										))}
									</span>
								</>
							)}
						</button>
					);
					return section ? [<h3 key={`s${level}`} className="ls-section">{section.title}</h3>, tile] : tile;
				})}
			</div>
		</div>
	);
}

export default function LevelSelect(props: Props) {
	const lang = props.lang ?? 'fr';
	const grid = (
		<ErrorBoundary
			fallback={
				<p style={{ textAlign: 'center', color: 'var(--gray-300)', fontSize: 13 }}>
					{tr(lang, { fr: 'Sélecteur de niveaux momentanément indisponible.', en: 'Level picker unavailable for now.', es: 'Selector de niveles no disponible por ahora.' })}
				</p>
			}
		>
			<LevelSelectInner {...props} />
		</ErrorBoundary>
	);
	if (!props.onClose) return grid;
	return (
		<GameModal title={`🎯 ${tr(lang, { fr: 'Niveaux', en: 'Levels', es: 'Niveles' })}`} onClose={props.onClose}
			closeLabel={tr(lang, { fr: 'Fermer', en: 'Close', es: 'Cerrar' })} width={560}>
			{grid}
		</GameModal>
	);
}

const CSS = `
.ls-wrap { width: 100%; max-width: 640px; margin: 0 auto; }
.ls-caption { text-align: center; color: var(--gray-300); font-size: 13px; font-weight: 600; margin: 0 0 0.75rem; }
.ls-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
  gap: 8px;
}
.ls-tile {
  aspect-ratio: 1;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  border: 1.5px solid var(--gray-700); background: var(--gray-999); color: var(--gray-0);
  border-radius: 12px; font: inherit; cursor: pointer;
  transition: transform 0.1s ease, border-color 0.15s ease, background-color 0.15s ease;
  -webkit-tap-highlight-color: transparent;
}
.ls-tile:not(.locked):hover { transform: translateY(-2px); border-color: var(--accent-regular); }
.ls-tile:not(.locked):active { transform: translateY(0); }
.ls-tile.locked { background: var(--gray-900); border-color: var(--gray-800); color: var(--gray-500); cursor: not-allowed; }
.ls-tile.done { border-color: var(--accent-light); background: linear-gradient(160deg, var(--gray-999), #f6ecff); }
.ls-tile.next { border-color: var(--accent-regular); box-shadow: 0 0 0 2px var(--accent-overlay); }
.ls-num { font-weight: 800; font-size: 17px; line-height: 1; }
.ls-lock { font-size: 17px; opacity: 0.7; }
.ls-stars { display: inline-flex; gap: 1px; font-size: 10px; line-height: 1; color: var(--gray-600); }
.ls-stars .on { color: #f5a623; }
.ls-grid.thumbs { grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); }
.ls-grid.thumbs .ls-tile { aspect-ratio: auto; padding: 7px 4px 6px; gap: 4px; }
.ls-grid.thumbs .ls-tile.locked { min-height: 92px; }
.ls-grid.thumbs .ls-num { font-size: 13px; }
/* The number sits low, on the light end of the done gradient: keep it plain in dark. */
:root.theme-dark .ls-grid.thumbs .ls-tile.done { background: var(--gray-999); }
.ls-thumb { display: block; width: 46px; height: 46px; }
.ls-thumb > * { display: block; width: 100%; height: 100%; image-rendering: pixelated; border-radius: 4px; }
.ls-section { grid-column: 1 / -1; margin: 10px 0 0; font-family: var(--font-brand); font-size: 14px; font-weight: 700; color: var(--gray-100); }
.ls-section:first-child { margin-top: 0; }
@media (prefers-reduced-motion: reduce) { .ls-tile { transition: none; } }
`;
