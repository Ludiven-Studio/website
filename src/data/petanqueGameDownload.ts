// The words of Pétanque Game's download page (GameDownload.astro) that the shared app copy does not hold: the
// ad's promise, the store buttons, the reviews block. The reviews themselves are petanqueGameReviews.json.
import type { LandingLang } from './petanqueApps';

export interface GameDownloadCopy {
	headline: string;
	line: string;
	cta: string;
	onPlay: string;
	onApple: string;
	/** The other store, as a small link under the big button. */
	alsoPlay: string;
	alsoApple: string;
	shotAlt: string;
	reviewsTitle: string;
	/** Says the reviews are a pick, how they were picked, and when they were read. {date} */
	reviewsNote: string;
	allReviews: string;
	/** « 4,6/5 · 80 avis » and its store. {avg} {count} */
	ratingPlay: string;
	ratingApple: string;
	starsLabel: string;
	prev: string;
	next: string;
	galleryTitle: string;
}

const NBSP = String.fromCharCode(160);

export const GAME_DOWNLOAD: Record<LandingLang, GameDownloadCopy> = {
	fr: {
		headline: 'Joue gratuitement à la pétanque en 3D',
		line: 'Fais ton équipe et joue en ligue ou en coupe.',
		cta: 'Télécharger gratuitement',
		onPlay: 'sur Google Play',
		onApple: "sur l'App Store",
		alsoPlay: `Sur Android${NBSP}: Google Play`,
		alsoApple: `Sur iPhone${NBSP}: l'App Store`,
		shotAlt: 'Vu de dos, un joueur en maillot bleu vise la boule adverse près du cochonnet : la trajectoire en pointillé glisse dessus et devient verte, le cercle se resserre, et la boule part.',
		reviewsTitle: "Ce qu'en disent les joueurs",
		reviewsNote: `Une sélection parmi les avis 5${NBSP}étoiles écrits en français sur Google Play et l'App Store, cités tels quels, relevés le {date}. Les autres avis, notes plus basses comprises, sont sur les stores.`,
		allReviews: 'Lire tous les avis',
		ratingPlay: `{avg}/5 sur Google Play · {count}${NBSP}avis`,
		ratingApple: `{avg}/5 sur l'App Store · {count}${NBSP}notes`,
		starsLabel: '5 étoiles sur 5',
		prev: 'Avis précédent',
		next: 'Avis suivant',
		galleryTitle: 'Le jeu en images',
	},
	en: {
		headline: 'Play pétanque in 3D for free',
		line: 'Build your team and play in leagues and cups.',
		cta: 'Download for free',
		onPlay: 'on Google Play',
		onApple: 'on the App Store',
		alsoPlay: 'On Android: Google Play',
		alsoApple: 'On iPhone: the App Store',
		shotAlt: "Seen from behind, a player in a blue jersey aims at the opponent's boule near the jack: the dotted arc slides onto it and turns green, the circle closes, and the boule is thrown.",
		reviewsTitle: 'What players say',
		reviewsNote: 'A selection from the 5-star reviews written in English on Google Play and the App Store, quoted as written, read on {date}. All other reviews, lower ratings included, are on the stores.',
		allReviews: 'Read all reviews',
		ratingPlay: '{avg}/5 on Google Play · {count} reviews',
		ratingApple: '{avg}/5 on the App Store · {count} ratings',
		starsLabel: '5 stars out of 5',
		prev: 'Previous review',
		next: 'Next review',
		galleryTitle: 'The game in pictures',
	},
	es: {
		headline: 'Juega gratis a la petanca en 3D',
		line: 'Forma tu equipo y juega en ligas y copas.',
		cta: 'Descargar gratis',
		onPlay: 'en Google Play',
		onApple: 'en el App Store',
		alsoPlay: 'En Android: Google Play',
		alsoApple: 'En iPhone: el App Store',
		shotAlt: 'De espaldas, un jugador con camiseta azul apunta a la bola rival cerca del boliche: la trayectoria de puntos se desliza hasta ella y se vuelve verde, el círculo se cierra y la bola sale.',
		reviewsTitle: 'Lo que dicen los jugadores',
		reviewsNote: 'Una selección de las reseñas de 5 estrellas escritas en español en Google Play y el App Store, citadas tal cual, leídas el {date}. Las demás reseñas, notas más bajas incluidas, están en las tiendas.',
		allReviews: 'Leer todas las reseñas',
		ratingPlay: '{avg}/5 en Google Play · {count} reseñas',
		ratingApple: '{avg}/5 en el App Store · {count} valoraciones',
		starsLabel: '5 estrellas de 5',
		prev: 'Reseña anterior',
		next: 'Reseña siguiente',
		galleryTitle: 'El juego en imágenes',
	},
	de: {
		headline: 'Spiel Boule in 3D – kostenlos',
		line: 'Stell dein Team zusammen und spiel in Ligen und Pokalen.',
		cta: 'Kostenlos herunterladen',
		onPlay: 'bei Google Play',
		onApple: 'im App Store',
		alsoPlay: 'Für Android: Google Play',
		alsoApple: 'Für iPhone: der App Store',
		shotAlt: 'Von hinten gesehen zielt ein Spieler im blauen Trikot auf die gegnerische Kugel nahe der Zielkugel: Die gepunktete Flugbahn gleitet auf sie und wird grün, der Kreis schließt sich, und die Kugel fliegt los.',
		reviewsTitle: 'Das sagen die Spieler',
		reviewsNote: 'Eine Auswahl aus den 5-Sterne-Bewertungen auf Deutsch bei Google Play und im App Store, wörtlich zitiert, gelesen am {date}. Alle anderen Bewertungen, auch schlechtere, stehen in den Stores.',
		allReviews: 'Alle Bewertungen lesen',
		ratingPlay: '{avg}/5 bei Google Play · {count} Rezensionen',
		ratingApple: '{avg}/5 im App Store · {count} Bewertungen',
		starsLabel: '5 von 5 Sternen',
		prev: 'Vorherige Bewertung',
		next: 'Nächste Bewertung',
		galleryTitle: 'Das Spiel in Bildern',
	},
	it: {
		headline: 'Gioca gratis alla pétanque in 3D',
		line: 'Crea la tua squadra e gioca in leghe e coppe.',
		cta: 'Scarica gratis',
		onPlay: 'su Google Play',
		onApple: "sull'App Store",
		alsoPlay: 'Su Android: Google Play',
		alsoApple: "Su iPhone: l'App Store",
		shotAlt: 'Visto di spalle, un giocatore con la maglia blu mira alla boccia avversaria vicino al pallino: la traiettoria punteggiata scivola su di essa e diventa verde, il cerchio si chiude e la boccia parte.',
		reviewsTitle: 'Cosa dicono i giocatori',
		reviewsNote: "Una selezione tra le recensioni a 5 stelle scritte in italiano su Google Play e sull'App Store, citate così come sono, lette il {date}. Tutte le altre recensioni, voti più bassi compresi, sono negli store.",
		allReviews: 'Leggi tutte le recensioni',
		ratingPlay: '{avg}/5 su Google Play · {count} recensioni',
		ratingApple: "{avg}/5 sull'App Store · {count} valutazioni",
		starsLabel: '5 stelle su 5',
		prev: 'Recensione precedente',
		next: 'Recensione successiva',
		galleryTitle: 'Il gioco in immagini',
	},
};

/** Fewer 5-star reviews than this in the page's language: no carousel, rather than another language's. */
export const REVIEWS_MIN = 3;
