import Leaderboard from '../../components/Leaderboard';
import { LB_GAME, LB_LIVE } from './settings';

const fmt = (v: number): string => `${v} coup${v > 1 ? 's' : ''}`;
const none = async () => [];

/** The day's board under the daily's win card. Not live yet: an empty board, and no score leaves the page. */
export default function MistralBoard({ value }: { value?: number }) {
	return LB_LIVE ? (
		<Leaderboard game={LB_GAME} metric="time" format={fmt} submitValue={value} actions={false} />
	) : (
		<Leaderboard game={LB_GAME} metric="time" format={fmt} source={none} actions={false} />
	);
}
