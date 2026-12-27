import { assertEquals } from 'jsr:@std/assert@1';
import { challengeDateOf } from './challengeDate.ts';

Deno.test('a run dealt before midnight and sent before 01:00 goes to its own board', () => {
	assertEquals(challengeDateOf('2026-12-26', new Date('2026-12-26T23:20:00Z')), '2026-12-26');
	assertEquals(challengeDateOf('2026-12-27', new Date('2026-12-26T23:20:00Z')), '2026-12-27');
	assertEquals(challengeDateOf(undefined, new Date('2026-12-26T23:20:00Z')), '2026-12-27');
});
Deno.test('from 01:00 on, or for any older day, today', () => {
	assertEquals(challengeDateOf('2026-12-26', new Date('2026-12-27T00:00:00Z')), '2026-12-27');
	assertEquals(challengeDateOf('2026-12-25', new Date('2026-12-26T23:20:00Z')), '2026-12-27');
	assertEquals(challengeDateOf('2026-12-26', new Date('2026-12-27T11:00:00Z')), '2026-12-27');
});
Deno.test('the nights after the clocks change: a day of 23 hours, one of 25', () => {
	assertEquals(challengeDateOf('2027-03-28', new Date('2027-03-28T22:20:00Z')), '2027-03-28', '00:20 on 29 March');
	assertEquals(challengeDateOf('2027-10-31', new Date('2027-10-31T23:20:00Z')), '2027-10-31', '00:20 on 1 November');
	assertEquals(challengeDateOf('2027-03-27', new Date('2027-03-28T22:20:00Z')), '2027-03-29');
});
