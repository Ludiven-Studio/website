import { useEffect, useState } from 'react';
import Leaderboard from '../../components/Leaderboard';
import { LB_GAME, LB_LIVE } from './settings';

const fmt = (v: number): string => `${v} coup${v > 1 ? 's' : ''}`;
const none = async () => [];

/** The day's board under the daily's win card, an island the game feeds through `.ms-lb`'s data-value. Not live
 *  yet: an empty board, and no score leaves the page. */
export default function MistralBoard() {
	const [shown, setShown] = useState<{ value?: number } | null>(null);
	useEffect(() => {
		const read = () => {
			const v = document.querySelector<HTMLElement>('.ms-lb')?.dataset.value;
			setShown({ value: v ? Number(v) : undefined });
		};
		read();
		addEventListener('mistral:board', read);
		return () => removeEventListener('mistral:board', read);
	}, []);
	// Rendered on the server too: a box client:visible can watch, the board only once the game gave its value.
	if (!shown) return <div className="ms-lb-wait" />;
	return LB_LIVE ? (
		<Leaderboard game={LB_GAME} metric="time" format={fmt} submitValue={shown.value} actions={false} />
	) : (
		<Leaderboard game={LB_GAME} metric="time" format={fmt} source={none} actions={false} />
	);
}
