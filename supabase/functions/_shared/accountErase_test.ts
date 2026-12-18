import { assertEquals } from 'jsr:@std/assert@1';
import { adminAuth, eraseCalls, eraseOne, erasedBy, type EraseStep, sameSecret, stepsLeft } from './accountErase.ts';

Deno.test('each step calls the Admin API that deletes it, the account alone last', () => {
	assertEquals(eraseCalls('boards', 'proj', 'env', 'pl/1'), [
		'https://services.api.unity.com/leaderboards/v1/projects/proj/environments/env/leaderboards/scores/players/pl%2F1/purge',
	], 'every live ranking at once, the id kept inside the path');
	assertEquals(eraseCalls('saves', 'proj', 'env', 'p1').map((u) => u.split('/players/p1/')[1]),
		['items', 'public/items', 'protected/items', 'private/items'], 'the four kinds of saved items');
	assertEquals(eraseCalls('account', 'proj', 'env', 'p1'), ['https://services.api.unity.com/player-identity/v1/projects/proj/users/p1'],
		'the account, at the project: in every environment');
	assertEquals(eraseCalls('tables', 'proj', 'env', 'p1'), [], 'our tables in SQL');
	assertEquals(stepsLeft([]), ['boards', 'saves', 'tables', 'account']);
	assertEquals(stepsLeft(['account', 'boards']), ['saves', 'tables'], 'a step done is not run again');
});

Deno.test('a step is done when Unity deleted it or holds nothing there', () => {
	for (const s of [200, 204, 404]) assertEquals(erasedBy(s), true, String(s));
	for (const s of [0, 400, 401, 403, 429, 500, 503]) assertEquals(erasedBy(s), false, String(s));
});

Deno.test('the service account as the Admin APIs take it, and the cron key compared whole', () => {
	assertEquals(adminAuth('key', 'secret'), 'Basic ' + btoa('key:secret'));
	assertEquals(sameSecret('abc', 'abc'), true);
	assertEquals(sameSecret('abc', 'abd'), false);
	assertEquals(sameSecret('abc', 'abcd'), false);
	assertEquals(sameSecret('', ''), false, 'no key set: nobody gets in');
});

Deno.test('a deletion runs its steps in order and stops at the first that fails, never deleting the account early', async () => {
	const ran: EraseStep[] = [], marked: EraseStep[] = [];
	const run = (fail?: EraseStep, throws?: EraseStep) => (s: EraseStep) => {
		ran.push(s);
		if (s === throws) return Promise.reject(new Error('network'));
		return Promise.resolve(s !== fail);
	};
	const mark = (s: EraseStep) => {
		marked.push(s);
		return Promise.resolve(s === 'account');
	};
	assertEquals(await eraseOne([], run('saves'), mark), false, 'the saves refused');
	assertEquals(ran, ['boards', 'saves'], 'nothing after the failure');
	assertEquals(marked, ['boards'], 'only the step done is kept');
	ran.length = marked.length = 0;
	assertEquals(await eraseOne(['boards'], run(undefined, 'tables'), mark), false, 'a step that throws');
	assertEquals(ran, ['saves', 'tables']);
	assertEquals(marked, ['saves'], 'the account never asked');
	ran.length = marked.length = 0;
	assertEquals(await eraseOne(['boards', 'saves'], run(), mark), true, 'the rest done');
	assertEquals(ran, ['tables', 'account']);
	assertEquals(await eraseOne(['boards', 'saves', 'tables', 'account'], run(), mark), false, 'nothing left to run');
});
