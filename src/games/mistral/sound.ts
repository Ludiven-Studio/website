// Small WebAudio kit: wind, slides, soft wooden thuds and a pentatonic win.

const PENTA = [0, 2, 4, 7, 9];

export function note(step: number, base = 392): number {
	const o = Math.floor(step / 5);
	const k = ((step % 5) + 5) % 5;
	return base * Math.pow(2, (PENTA[k] + 12 * o) / 12);
}

interface ToneOpts {
	type?: OscillatorType;
	to?: number;
	vol?: number;
}

class Sfx {
	on = true;
	private ctx: AudioContext | null = null;
	private out: GainNode | null = null;
	private noiseBuf: AudioBuffer | null = null;

	init(): void {
		if (!this.ctx) {
			const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (!AC) return;
			this.ctx = new AC();
			const comp = this.ctx.createDynamicsCompressor();
			this.out = this.ctx.createGain();
			this.out.gain.value = 0.5;
			this.out.connect(comp);
			comp.connect(this.ctx.destination);
			const len = this.ctx.sampleRate;
			this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
			const d = this.noiseBuf.getChannelData(0);
			for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
		}
		if (this.ctx.state === 'suspended') void this.ctx.resume();
	}

	now(): number {
		return this.ctx ? this.ctx.currentTime : 0;
	}

	tone(freq: number, at: number, dur: number, o: ToneOpts = {}): void {
		if (!this.ok()) return;
		const c = this.ctx!;
		const t = Math.max(at, c.currentTime);
		const osc = c.createOscillator();
		const g = c.createGain();
		osc.type = o.type ?? 'sine';
		osc.frequency.setValueAtTime(freq, t);
		if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(o.vol ?? 0.15, t + 0.006);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		osc.connect(g);
		g.connect(this.out!);
		osc.start(t);
		osc.stop(t + dur + 0.03);
	}

	noise(at: number, dur: number, f0: number, f1: number, q: number, vol: number): void {
		if (!this.ok()) return;
		const c = this.ctx!;
		const t = Math.max(at, c.currentTime);
		const src = c.createBufferSource();
		src.buffer = this.noiseBuf;
		const f = c.createBiquadFilter();
		f.type = 'bandpass';
		f.Q.value = q;
		f.frequency.setValueAtTime(f0, t);
		f.frequency.exponentialRampToValueAtTime(f1, t + dur);
		const g = c.createGain();
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		src.connect(f);
		f.connect(g);
		g.connect(this.out!);
		src.start(t);
		src.stop(t + dur + 0.05);
	}

	box(freq: number, at: number, vol = 0.08): void {
		this.tone(freq, at, 0.6, { vol });
		this.tone(freq * 2, at, 0.25, { vol: vol * 0.25 });
	}

	whoosh(): void {
		this.noise(this.now(), 0.6, 300, 1700, 0.8, 0.25);
	}

	slide(): void {
		this.noise(this.now(), 0.22, 900, 500, 1.2, 0.1);
	}

	pick(): void {
		this.tone(620, this.now(), 0.07, { type: 'triangle', vol: 0.05 });
	}

	bonk(): void {
		this.tone(200, this.now(), 0.16, { type: 'triangle', vol: 0.12, to: 140 });
	}

	/** A cube landing, in `delay` seconds. */
	thud(delay: number, vol = 0.12): void {
		const t = this.now() + delay;
		this.tone(150, t, 0.12, { vol, to: 70 });
		this.noise(t, 0.05, 1800, 900, 0.8, vol * 0.4);
	}

	win(): void {
		const t = this.now() + 0.05;
		[0, 2, 4, 5, 7].forEach((s, i) => this.box(note(s), t + i * 0.12, 0.09));
		[5, 7, 9].forEach((s) => this.box(note(s), t + 0.7, 0.06));
	}

	private ok(): boolean {
		return this.on && !!this.ctx && this.ctx.state === 'running';
	}
}

export const sfx = new Sfx();
