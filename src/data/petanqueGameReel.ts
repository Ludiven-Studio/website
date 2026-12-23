// Pétanque Game's download page: the silent clips played one after the other in its hero, a title each.
import type { LandingLang } from './petanqueApps';

const A = '/assets/petanque-game';

export interface ReelClip {
	id: 'throw' | 'carreau' | 'point' | 'pitches' | 'online';
	/** Without its extension: .webm and .mp4 for the clip, 800 x 640, and -640.webp / -800.webp for its first frame. */
	base: string;
}

export const REEL_CLIPS: ReelClip[] = [
	{ id: 'throw', base: `${A}/reel/throw` },
	{ id: 'carreau', base: `${A}/reel/carreau` },
	{ id: 'point', base: `${A}/reel/point` },
	{ id: 'pitches', base: `${A}/reel/pitches` },
	{ id: 'online', base: `${A}/reel/online` },
];

export const REEL_COPY: Record<LandingLang, { titles: Record<ReelClip['id'], string>; label: string; pause: string }> = {
	fr: {
		titles: {
			throw: 'Vise, et lâche au bon moment',
			carreau: 'Des carreaux au ralenti',
			point: 'Pointe au millimètre',
			pitches: 'Des terrains à découvrir',
			online: 'Défie tes amis en ligne',
		},
		label: 'Le jeu en vidéo',
		pause: 'Mettre les vidéos en pause',
	},
	en: {
		titles: {
			throw: 'Aim, let go at the right time',
			carreau: 'Carreaux in slow motion',
			point: 'Place it to the millimetre',
			pitches: 'New pitches to discover',
			online: 'Challenge your friends online',
		},
		label: 'The game in video',
		pause: 'Pause the videos',
	},
	es: {
		titles: {
			throw: 'Apunta y suelta a tiempo',
			carreau: '«Carreaux» a cámara lenta',
			point: 'Arrima al milímetro',
			pitches: 'Canchas por descubrir',
			online: 'Reta a tus amigos en línea',
		},
		label: 'El juego en vídeo',
		pause: 'Pausar los vídeos',
	},
	de: {
		titles: {
			throw: 'Ziele und lass im richtigen Moment los',
			carreau: 'Carreaux in Zeitlupe',
			point: 'Leg auf den Millimeter genau',
			pitches: 'Plätze zum Entdecken',
			online: 'Fordere deine Freunde online heraus',
		},
		label: 'Das Spiel im Video',
		pause: 'Videos anhalten',
	},
	it: {
		titles: {
			throw: 'Mira e rilascia al momento giusto',
			carreau: '«Carreaux» al rallentatore',
			point: 'Accosta al millimetro',
			pitches: 'Campi da scoprire',
			online: 'Sfida i tuoi amici online',
		},
		label: 'Il gioco in video',
		pause: 'Metti in pausa i video',
	},
};
