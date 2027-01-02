import { describe, expect, it } from 'vitest';
import { watchAudio } from './audioPause';

const made = (refuse = 0) => {
	const doc = Object.assign(new EventTarget(), { hidden: false });
	const clock = {
		state: 'running' as AudioContextState,
		suspend: () => { clock.state = 'suspended'; return Promise.resolve(); },
		resume: () => { if (refuse-- > 0) return Promise.reject(new Error('a touch is needed')); clock.state = 'running'; return Promise.resolve(); },
	};
	const stop = watchAudio(doc as unknown as Document, () => clock);
	const show = async (hidden: boolean) => { doc.hidden = hidden; doc.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); };
	return { doc, clock, stop, show };
};

describe('the music while the page is hidden', () => {
	it('stops, then goes on from there', async () => {
		const { clock, show } = made();
		await show(true);
		expect(clock.state).toBe('suspended');
		await show(false);
		expect(clock.state).toBe('running');
	});
	it('starts again on the next touch when the phone asks for one', async () => {
		const { doc, clock, show } = made(1);
		await show(true);
		await show(false);
		expect(clock.state).toBe('suspended');
		doc.dispatchEvent(new Event('pointerdown'));
		expect(clock.state).toBe('running');
	});
	it('leaves a sound that was not playing alone', async () => {
		const { doc, clock, show } = made();
		clock.state = 'suspended';
		await show(true);
		await show(false);
		doc.dispatchEvent(new Event('pointerdown'));
		expect(clock.state).toBe('suspended');
	});
});
