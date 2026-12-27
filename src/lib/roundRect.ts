/** ctx.roundRect with one radius, where it exists; else the same path drawn by hand: Safari has it from iOS 16 only, and an iPhone
 *  6s, 7 or SE stays at iOS 15. Adds to the current path, as the canvas's own does. */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
	if (typeof ctx.roundRect === 'function') {
		ctx.roundRect(x, y, w, h, r);
		return;
	}
	const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
	ctx.moveTo(x + rad, y);
	ctx.arcTo(x + w, y, x + w, y + h, rad);
	ctx.arcTo(x + w, y + h, x, y + h, rad);
	ctx.arcTo(x, y + h, x, y, rad);
	ctx.arcTo(x, y, x + w, y, rad);
	ctx.closePath();
}
