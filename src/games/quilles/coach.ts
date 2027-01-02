// QUILLES DE HUIT — the beginner's guide: each rule is told once, when it first matters.
import type { Kind } from './physics';
import { BONNE, type Distance } from './rules';

export interface Lesson { id: string; title: string; text: string }

/** What to tell before this throw, or null when there is nothing new. `seen` holds the lessons already told. */
export function lessonFor(d: Distance, kind: Kind, byQuille: number[], seen: ReadonlySet<string>): Lesson | null {
	const pick = (id: string, title: string, text: string): Lesson | null => (seen.has(id) ? null : { id, title, text });
	if (d === 1) return pick('rabat', 'Fais tomber les quilles', 'Chaque quille tombée vaut 1 point. Pour ce premier coup, tu es tout près et tu lances seulement la boule. Pose le doigt sur la boule en bas de l’écran, monte, puis lâche.');
	if (kind === 'boule') {
		if (d !== 5) return null;
		return byQuille.includes(BONNE)
			? pick('boule', 'La bonne est tombée !', 'Le coup compte. Lance maintenant la boule pour faire tomber d’autres quilles : elles s’ajoutent à ton score.')
			: pick('boule', 'La bonne est encore debout', 'Il te reste la boule. Vise la quille à l’anneau rouge : si elle ne tombe pas, le coup vaut 0.');
	}
	if (d === 5) return pick('bonne', 'Maintenant, deux lancers', 'D’abord, tu frappes avec la boule la quille que tu tiens : elle s’envole vers le jeu. Ensuite, tu lances la boule. Vise « la bonne », sous la flèche : elle doit tomber, sinon le coup vaut 0.');
	if (d === 10) return pick('dispense10', 'Plus loin, une aide', 'La bonne est plus dure à toucher. Si la quille que tu envoies fait tomber deux quilles, n’importe lesquelles, le coup compte même sans la bonne.');
	return pick('dispense15', 'Encore plus loin', 'À 15 et 20 mètres, une seule quille tombée avec la quille que tu envoies suffit pour que le coup compte.');
}
