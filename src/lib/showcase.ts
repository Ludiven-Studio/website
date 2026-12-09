// The download pages' slideshow of store visuals (GameDownload, ScannerDownload, MeetDownload): one every 3.8 s
// while in view, held under the mouse. The visitor moves it by swiping, by the arrows, by a tap on either side of
// the visual or by a dot; any of these stops the autoplay for good, like the pause button.

const SWIPE = 40;

/** `area`: the element that holds the visuals; `onShow`: told of each visual shown (a caption to update). */
export function startShowcase(box: HTMLElement, { area = '.slides', onShow }: { area?: string; onShow?: (shot: HTMLElement) => void } = {}): void {
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const shots = [...box.querySelectorAll<HTMLElement>('.shot')];
	const dots = [...box.querySelectorAll<HTMLButtonElement>('.dot')];
	const toggle = box.querySelector<HTMLButtonElement>('.pause');
	const slides = box.querySelector<HTMLElement>(area);
	if (shots.length < 2 || !slides) return;
	let current = Math.max(0, shots.findIndex((s) => s.classList.contains('is-active')));
	let paused = reduced;
	let hovered = false;
	let inView = false;
	let timer = 0;

	const show = (n: number) => {
		shots[current].classList.remove('is-active');
		shots[current].setAttribute('aria-hidden', 'true');
		dots[current]?.setAttribute('aria-pressed', 'false');
		current = (n + shots.length) % shots.length;
		shots[current].classList.add('is-active');
		shots[current].removeAttribute('aria-hidden');
		dots[current]?.setAttribute('aria-pressed', 'true');
		onShow?.(shots[current]);
	};
	const schedule = () => {
		clearTimeout(timer);
		if (paused || hovered || !inView || document.hidden) return;
		timer = window.setTimeout(() => {
			show(current + 1);
			schedule();
		}, 3800);
	};
	const setPaused = (value: boolean) => {
		paused = value;
		toggle?.setAttribute('aria-pressed', String(value));
		schedule();
	};
	/** The visitor's own move: it wins over the autoplay. */
	const go = (n: number) => {
		show(n);
		setPaused(true);
	};

	dots.forEach((dot, n) => dot.addEventListener('click', () => go(n)));
	box.querySelector('.prev')?.addEventListener('click', () => go(current - 1));
	box.querySelector('.next')?.addEventListener('click', () => go(current + 1));
	toggle?.addEventListener('click', () => setPaused(!paused));

	// A swipe goes to the next or previous visual; a tap on the left third goes back, anywhere else goes on.
	let startX = 0;
	let startY = 0;
	let down = false;
	slides.addEventListener('pointerdown', (e) => {
		down = true;
		startX = e.clientX;
		startY = e.clientY;
		setPaused(true);
	});
	slides.addEventListener('pointerup', (e) => {
		if (!down) return;
		down = false;
		const dx = e.clientX - startX;
		const dy = e.clientY - startY;
		if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) go(current + (dx < 0 ? 1 : -1));
		else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
			const r = slides.getBoundingClientRect();
			go(current + (e.clientX - r.left < r.width / 3 ? -1 : 1));
		}
	});
	slides.addEventListener('pointercancel', () => {
		down = false;
	});
	// The page scrolls up and down; only a sideways move belongs to the slideshow. A mouse drag must not pick up the image.
	slides.style.touchAction = 'pan-y';
	slides.addEventListener('dragstart', (e) => e.preventDefault());
	slides.addEventListener('keydown', (e) => {
		if (e.key === 'ArrowLeft') go(current - 1);
		else if (e.key === 'ArrowRight') go(current + 1);
	});

	box.addEventListener('pointerenter', (e) => {
		if (e.pointerType !== 'mouse') return;
		hovered = true;
		schedule();
	});
	box.addEventListener('pointerleave', () => {
		hovered = false;
		schedule();
	});
	document.addEventListener('visibilitychange', schedule);
	new IntersectionObserver(([e]) => {
		inView = e.isIntersecting;
		schedule();
	}, { threshold: 0.3 }).observe(box);
	const controls = box.querySelector<HTMLElement>('.controls');
	if (controls) controls.hidden = false;
	setPaused(paused);
}
