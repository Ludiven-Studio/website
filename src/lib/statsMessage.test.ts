import { describe, expect, it } from 'vitest';
import { StatsError, statsMessage, unanswered } from './statsAdmin';

describe('statsMessage', () => {
	it('names the service that did not answer', () => {
		expect(statsMessage(new StatsError(502, 'LevelPlay did not answer'))).toMatch(/^LevelPlay/);
		expect(statsMessage(new StatsError(502, 'Umami did not answer'))).toMatch(/^Umami/);
		expect(statsMessage(new StatsError(502, 'Google Play did not answer'))).toMatch(/^Google Play/);
		expect(statsMessage(new StatsError(502, 'auth not reachable'))).toMatch(/connexion/);
		expect(unanswered('something else')).toMatch(/^Un service/);
	});
	it('tells an expired session from another account', () => {
		expect(statsMessage(new StatsError(401, 'session expired'))).toMatch(/session a expiré/);
		expect(statsMessage(new StatsError(403, 'not allowed'))).toMatch(/pas accès/);
	});
});
