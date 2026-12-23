// The silent clips of a download page (GameReel.astro), one after the other while in view. The next one is fetched
// only when the current one nears its end, so a short visit pays for one clip. With reduced motion or a data saver
// nothing plays: the first frames alone, changed by hand.

const AHEAD = 2; // seconds before the end when the next clip is fetched
const SWIPE = 40;

export function startReel(box: HTMLElement): void {
	const stage = box.querySelector<HTMLElement>('.stage')!;
	const clips = [...box.querySelectorAll<HTMLElement>('.clip')];
	const titles = [...box.querySelectorAll<HTMLElement>('.title')];
	const dots = [...box.querySelectorAll<HTMLButtonElement>('.dot')];
	const toggle = box.querySelector<HTMLButtonElement>('.pause')!;
	const videos = clips.map((c) => c.querySelector('video')!);
	const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
	const still = saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
	const ext = videos[0].canPlayType('video/webm; codecs="vp9"') ? '.webm' : '.mp4';
	const bad = new Set<number>();
	let current = 0;
	let shown = 0;
	let paused = false;
	let inView = false;

	const after = (n: number) => {
		for (let k = 1; k <= clips.length; k++) if (!bad.has((n + k) % clips.length)) return (n + k) % clips.length;
		return n;
	};
	const load = (n: number) => {
		if (videos[n].src) return;
		videos[n].preload = 'auto';
		videos[n].src = clips[n].dataset.base + ext;
	};
	const poster = (n: number) => {
		const img = clips[n].querySelector('img')!;
		if (!img.srcset) img.srcset = img.dataset.srcset!;
		return img;
	};
	const name = (n: number) => {
		titles.forEach((t, i) => t.classList.toggle('is-active', i === n));
		dots.forEach((d, i) => d.setAttribute('aria-pressed', String(i === n)));
	};
	/** Puts clip n in front; the one behind goes back to its start once the fade is over. */
	const front = (n: number) => {
		name(n);
		if (n === shown) return;
		const old = shown;
		shown = n;
		clips.forEach((c, i) => c.classList.toggle('is-active', i === n));
		setTimeout(() => {
			if (shown === old) return;
			videos[old].pause();
			videos[old].classList.remove('is-on');
			if (videos[old].src) videos[old].currentTime = 0;
		}, 350);
	};
	const run = () => {
		const v = videos[current];
		if (still || paused || !inView || document.hidden) return v.pause();
		load(current);
		// Refused by the phone (a low battery): the first frame stays, and the button offers to play.
		v.play().catch((e: DOMException) => {
			if (e.name === 'NotAllowedError') setPaused(true);
		});
	};
	const setPaused = (value: boolean) => {
		paused = value;
		toggle.setAttribute('aria-pressed', String(value));
		run();
	};
	/** The visitor's move: the name at once, the clip's first frame while the clip loads. */
	const go = (n: number) => {
		const to = (n + clips.length) % clips.length;
		if (to === current) return;
		videos[current].pause();
		current = to;
		name(to);
		if (still || paused || videos[to].readyState < 3) {
			const img = poster(to);
			img.decode().catch(() => {}).then(() => {
				if (current === to) front(to);
			});
		}
		run();
	};

	videos.forEach((v, n) => {
		v.addEventListener('playing', () => {
			v.classList.add('is-on');
			if (n === current) front(n);
		});
		v.addEventListener('timeupdate', () => {
			if (n === current && v.duration - v.currentTime <= AHEAD) load(after(n));
		});
		// The last frame stays until the next clip really plays: no black, no jump.
		v.addEventListener('ended', () => {
			if (n !== current) return;
			current = after(n);
			if (current === n) v.currentTime = 0;
			run();
		});
		v.addEventListener('error', () => {
			bad.add(n);
			if (n !== current || bad.size === clips.length) return;
			current = after(n);
			run();
		});
	});

	dots.forEach((d, n) => d.addEventListener('click', () => go(n)));
	toggle.addEventListener('click', () => setPaused(!paused));
	toggle.hidden = still;

	// A sideways swipe changes the clip, a tap pauses; the page still scrolls up and down under the finger.
	let x = 0;
	let y = 0;
	let down = false;
	stage.style.touchAction = 'pan-y';
	stage.addEventListener('dragstart', (e) => e.preventDefault());
	stage.addEventListener('pointerdown', (e) => {
		down = true;
		x = e.clientX;
		y = e.clientY;
	});
	stage.addEventListener('pointercancel', () => {
		down = false;
	});
	stage.addEventListener('pointerup', (e) => {
		if (!down) return;
		down = false;
		const dx = e.clientX - x;
		const dy = e.clientY - y;
		if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) go(current + (dx < 0 ? 1 : -1));
		else if (!still && Math.abs(dx) < 10 && Math.abs(dy) < 10) setPaused(!paused);
	});

	box.querySelector<HTMLElement>('.controls')!.hidden = false;
	document.addEventListener('visibilitychange', run);
	new IntersectionObserver(([e]) => {
		inView = e.isIntersecting;
		run();
	}, { threshold: 0.4 }).observe(stage);
}
