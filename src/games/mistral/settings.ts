// Renversant's choices (code name and URL: mistral) that are Raphaël's to make, one line each. The test variants (?regle=, ?test) keep their own.

export type PlayRule = 'classique' | 'tour' | 'gravite' | 'filtre';

/** The game's name in the page, the share line and the daily. */
export const GAME_NAME = 'Renversant';

/** The rule the game plays without ?regle: its levels, its pictures and its daily. */
export const PLAY_RULE: PlayRule = 'classique';

/** The day's board sends and reads scores only once the game's row exists on the server (the SQL seed). Until then
 *  it shows empty and nothing leaves the page. */
export const LB_LIVE = false;
export const LB_GAME = 'mistral';

/** How to play, per rule: the list on the levels page. */
export const HOW_TO: Record<PlayRule, string[]> = {
	classique: [
		'Glissez un cube à gauche ou à droite : toute sa couleur souffle dans ce sens. Vous pouvez aussi choisir une couleur en bas, puis toucher une flèche.',
		'Les cubes de cette couleur glissent jusqu’à buter. Ceux qui passent le bord s’envolent.',
		'Ce qui n’a plus d’appui tombe. Défaites toute l’image.',
	],
	tour: [
		'Choisissez une couleur, puis faites basculer le cadre d’un quart de tour à gauche ou à droite.',
		'La couleur choisie glisse et tombe de ce côté ; le reste retombe sur le nouveau sol. Défaites toute l’image.',
	],
	gravite: [
		'Tout est collé. Touchez une couleur : elle se décolle et tombe par le bas du cadre, ou se pose sur ce qui la retient.',
		'Tournez le cadre d’un quart de tour (← →) : la couleur décollée coule vers le nouveau bas. Défaites toute l’image.',
	],
	filtre: [
		'Tout tombe, comme un tas. Le bas du cadre est une grille : seule la couleur choisie la traverse.',
		'Touchez une couleur pour la choisir ; tournez le cadre (← →) : tout retombe vers le nouveau bas. Défaites toute l’image.',
	],
};

/** The lines every rule shares. */
export const HOW_TO_END = [
	'3 étoiles seulement à la par, le minimum de coups. Annuler remet l’image, mais le coup reste compté.',
	'Bloqué ? « Solution » montre les coups un par un ; le niveau ne donne alors pas d’étoile.',
];
