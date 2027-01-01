// QUILLES DE HUIT — every sound is synthesised: beech on walnut, wood on earth, the crowd.
const KEY = 'ludiven-quilles-mute';

export class Sfx {
	muted = false;
	private ctx: AudioContext | null = null;
	private out: GainNode | null = null;
	private hiss: AudioBuffer | null = null;
	private last = 0;

	constructor() {
		try { this.muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
	}

	/** Must run inside a user gesture (iOS). */
	unlock(): void {
		if (this.ctx) return void this.ctx.resume();
		const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AC) return;
		this.ctx = new AC();
		const squash = this.ctx.createDynamicsCompressor();
		squash.connect(this.ctx.destination);
		this.out = this.ctx.createGain();
		this.out.gain.value = this.muted ? 0 : 0.6;
		this.out.connect(squash);
		this.hiss = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
		const d = this.hiss.getChannelData(0);
		for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	}

	setMuted(on: boolean): void {
		this.muted = on;
		if (this.out) this.out.gain.value = on ? 0 : 0.6;
		try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked */ }
	}

	private tone(f: number, secs: number, gain: number, type: OscillatorType, after = 0, to = f): void {
		const c = this.ctx;
		if (!c || !this.out) return;
		const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + after;
		o.type = type;
		o.frequency.setValueAtTime(f, t);
		o.frequency.exponentialRampToValueAtTime(to, t + secs);
		g.gain.setValueAtTime(gain, t);
		g.gain.exponentialRampToValueAtTime(0.0008, t + secs);
		o.connect(g).connect(this.out);
		o.start(t);
		o.stop(t + secs);
	}

	private noise(f: number, q: number, secs: number, gain: number, after = 0): void {
		const c = this.ctx;
		if (!c || !this.out || !this.hiss) return;
		const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + after;
		s.buffer = this.hiss;
		b.type = 'bandpass';
		b.frequency.value = f;
		b.Q.value = q;
		g.gain.setValueAtTime(gain, t);
		g.gain.exponentialRampToValueAtTime(0.0008, t + secs);
		s.connect(b).connect(g).connect(this.out);
		s.start(t, Math.random() * 0.4, secs + 0.02);
	}

	wood(power: number): void {
		const now = performance.now();
		if (now - this.last < 28) return;
		this.last = now;
		const k = Math.min(1, power / 9), f = 620 + Math.random() * 420;
		this.tone(f, 0.11, 0.12 + 0.4 * k, 'triangle', 0, f * 0.86);
		this.tone(f * 2.4, 0.05, 0.05 + 0.16 * k, 'sine');
		this.noise(1900, 1.1, 0.05, 0.1 + 0.4 * k);
	}
	strike(): void {
		this.tone(410, 0.16, 0.6, 'triangle', 0, 330);
		this.tone(1130, 0.07, 0.25, 'sine');
		this.noise(1500, 0.8, 0.07, 0.6);
	}
	ground(power: number): void {
		const k = Math.min(1, power / 6);
		this.tone(95, 0.16, 0.15 + 0.35 * k, 'sine', 0, 52);
		this.noise(260, 0.7, 0.1, 0.1 + 0.2 * k);
	}
	swing(): void { this.noise(700, 0.6, 0.22, 0.09); }
	click(): void { this.tone(760, 0.05, 0.1, 'sine'); }
	good(): void { [523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 0.13, 'triangle', i * 0.09)); }
	bad(): void { this.tone(300, 0.22, 0.13, 'triangle', 0, 240); this.tone(226, 0.35, 0.13, 'triangle', 0.17, 170); }
	clap(force: number): void {
		const n = Math.round(14 + force * 46);
		for (let i = 0; i < n; i++) this.noise(1000 + Math.random() * 900, 1.3, 0.045, 0.05 + Math.random() * 0.08, Math.random() * (0.7 + force * 1.1));
	}
}
