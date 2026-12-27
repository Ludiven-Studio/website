/** The Paris day of an instant, YYYY-MM-DD, as src/lib/day.ts. */
export const parisDay = (at: Date): string =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

/** The daily board a run goes to: today's, or yesterday's when the run says it was dealt there and comes before 01:00 in Paris
 *  (dealt before midnight, sent just after). Never another day: a player cannot fill a past board. */
export function challengeDateOf(asked: unknown, now: Date): string {
	const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(now));
	// Two hours back is yesterday whatever the day's length; 24 was the day before it, the night after the clocks go forward.
	const yesterday = parisDay(new Date(now.getTime() - 2 * 3600_000));
	return hour < 1 && asked === yesterday ? yesterday : parisDay(now);
}
