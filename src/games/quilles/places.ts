/**
 * QUILLES DE HUIT — five places of the Aveyron that have a club, each around its landmark, drawn from photographs of it. Landmarks
 * are about a third to half of their real size, so they fit in the sky behind the skittles.
 * The field looks towards -z. Everything of a place is merged by material: a handful of draw calls on a phone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { foliage, wear, type Stuff } from './stuff';

export type PlaceId = 'espalion' | 'saint-come' | 'bozouls' | 'laguiole' | 'rodez';
export interface Place { id: PlaceId; name: string; note: string; hills: number; build(k: Kit): void }

const noise = (n: number): number => { const s = Math.sin(n * 91.7 + 4.1) * 43758.5453; return s - Math.floor(s); };

/** One grey stone pattern for every wall, tinted by the material's colour. */
function masonry(): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = cv.height = 256;
	const g = cv.getContext('2d')!;
	g.fillStyle = '#e6e6e6';
	g.fillRect(0, 0, 256, 256);
	for (let r = 0; r < 16; r++) for (let c = -1; c < 9; c++) {
		const n = noise(r * 11 + c), v = Math.round(178 + n * 77);
		g.fillStyle = `rgb(${v},${v},${v})`;
		g.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14);
	}
	const t = new THREE.CanvasTexture(cv);
	t.colorSpace = THREE.SRGBColorSpace;
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.anisotropy = 8;
	return t;
}

type V3 = [number, number, number];
interface HouseOptions { y?: number; wall?: number; balcony?: boolean; /** The eaves on the front, with a dormer, instead of the gable. */ eaves?: boolean }
/** Metres a picture of wall or roof covers. */
const TILE = 3.2;

/** A smooth skin over rings [x, y, z, radius along, radius across], set along x or y. */
function loft(rings: number[][], axis: 'x' | 'y'): THREE.BufferGeometry {
	const ROUND = 20, FINE = 4, pos: number[] = [], uv: number[] = [], index: number[] = [], n = (rings.length - 1) * FINE, at = new THREE.CatmullRomCurve3(rings.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), sizes = new THREE.CatmullRomCurve3(rings.map((r) => new THREE.Vector3(r[3], r[4], 0)), false, 'catmullrom', 0.4);
	for (let i = 0; i <= n; i++) {
		const c = at.getPoint(i / n), r = sizes.getPoint(i / n);
		for (let k = 0; k <= ROUND; k++) {
			const a = (k / ROUND) * Math.PI * 2, u = Math.cos(a) * Math.max(0.01, r.x), v = Math.sin(a) * Math.max(0.01, r.y);
			pos.push(c.x + (axis === 'y' ? u : 0), c.y + (axis === 'x' ? u : 0), c.z + v);
			uv.push(k / ROUND, i / n);
			if (i < n && k < ROUND) { const q = i * (ROUND + 1) + k; index.push(q, q + 1, q + ROUND + 1, q + 1, q + ROUND + 2, q + ROUND + 1); }
		}
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setIndex(index);
	g.computeVertexNormals();
	// Outwards, whichever way the rings go.
	const nor = g.attributes.normal, mid = Math.floor(n / 2) * (ROUND + 1);
	const out = axis === 'x' ? nor.getY(mid) : nor.getX(mid);
	if (out < 0) { for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i)); for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; g.setIndex(index); }
	return g;
}

/** Flat faces, each with its own normal. */
function facets(g: THREE.BufferGeometry): THREE.BufferGeometry {
	const f = g.index ? g.toNonIndexed() : g;
	f.computeVertexNormals();
	return f;
}
function spread(g: THREE.BufferGeometry, u: number, v: number): THREE.BufferGeometry {
	const uv = g.attributes.uv;
	for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * u) / TILE, (uv.getY(i) * v) / TILE);
	return g;
}

export class Kit {
	readonly root = new THREE.Group();
	readonly glass = this.mat(0x27303a, { roughness: 0.3 });
	readonly wood = this.mat(0x6b4a30);
	readonly trim = this.mat(0xcdbfa6);
	readonly louvre = this.mat(0x4d4038);
	readonly crowns: [number, number, number, number][] = [];
	/** Woods in the shade: banks and gorges. */
	readonly woods: [number, number, number, number][] = [];
	readonly brick = this.mat(0x9a5843);
	private shade = new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.3, depthWrite: false });
	private at = this.root;
	private count = 0;
	private bark = this.mat(0x6b5b49);
	private shutters = [0x6d8da3, 0x7b3a32, 0x5b7156, 0x77624e].map((c) => this.mat(c));
	private walls: THREE.Material[];

	constructor(private stoneMap: THREE.Texture, walls: [Stuff, number, number][], readonly roof: THREE.Material, readonly roofDark: THREE.Material) {
		this.walls = walls.map((w) => this.stone(...w));
	}

	mat(color: number, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
		return new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, ...o });
	}
	/** `plain` colours the drawn stones until the picture is there, which `tint` then multiplies. */
	stone(stuff: Stuff, plain: number, tint = 0xffffff): THREE.MeshStandardMaterial {
		return wear(this.mat(plain, { map: stuff === 'plaster' || stuff === 'cliff' ? null : this.stoneMap, roughness: 1 }), stuff, tint);
	}

	/** Everything put by `draw` stands in this turned frame. */
	frame(x: number, y: number, z: number, turn: number, draw: () => void): void {
		const g = new THREE.Group(), before = this.at;
		g.position.set(x, y, z);
		g.rotation.y = turn;
		before.add(g);
		this.at = g;
		draw();
		this.at = before;
	}
	put(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn: V3 = [0, 0, 0]): THREE.Mesh {
		const o = new THREE.Mesh(geo, m);
		o.position.set(x, y, z);
		o.rotation.set(...turn);
		this.at.add(o);
		return o;
	}
	/** A box standing on `y`, its stones always the same size. */
	box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, turn = 0): THREE.Mesh {
		const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv;
		for (let i = 0; i < uv.count; i++) {
			const face = Math.floor(i / 4), u = face < 2 ? d : w, v = face === 2 || face === 3 ? d : h;
			uv.setXY(i, (uv.getX(i) * u) / TILE, (uv.getY(i) * v) / TILE);
		}
		return this.put(geo, m, x, y + h / 2, z, [0, turn, 0]);
	}
	/** A round or many-sided tower standing on `y`. */
	tower(r: number, h: number, m: THREE.Material, x: number, y: number, z: number, sides = 20, low = r): void {
		const g = spread(new THREE.CylinderGeometry(r, low, h, sides), 2 * Math.PI * r, h);
		this.put(sides > 8 ? g : facets(g), m, x, y + h / 2, z, [0, Math.PI / sides, 0]);
	}
	/** A two-sided roof, its ridge along z, over gables of `wall`. */
	gable(w: number, rise: number, d: number, m: THREE.Material, x: number, y: number, z: number, wall: THREE.Material = m, turn = 0, over = 0.35): void {
		const slope = Math.hypot(w / 2, rise), k = (slope + over) / slope, ex = (w / 2) * k, ey = rise - rise * k, dz = d / 2 + over * 0.6, pos: number[] = [], uv: number[] = [];
		const face = (pts: V3[], at: [number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...pts[i]); uv.push(at[i][0] / TILE, at[i][1] / TILE); } };
		for (const s of [-1, 1]) {
			const len = slope + over, up = 0.16;
			face([[s * ex, ey + up, -dz], [s * ex, ey + up, dz], [0, rise + up, dz], [0, rise + up, -dz]], [[-dz, 0], [dz, 0], [dz, len], [-dz, len]]);
			face([[s * ex, ey, -dz], [s * ex, ey, dz], [s * ex, ey + up, dz], [s * ex, ey + up, -dz]], [[0, 0], [d, 0], [d, 0.1], [0, 0.1]]);
			for (const e of [-dz, dz]) face([[s * ex, ey, e], [0, rise, e], [0, rise + up, e], [s * ex, ey + up, e]], [[0, 0], [len, 0], [len, 0.1], [0, 0.1]]);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
		g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
		g.computeVertexNormals();
		// Both slopes look up, whichever way their corners go round.
		const n = g.attributes.normal;
		for (let i = 0; i < n.count; i++) if (n.getY(i) < -0.01) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
		this.frame(x, y, z, turn, () => {
			this.put(g, m, 0, 0, 0);
			const t = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)])), at = t.attributes.uv;
			for (let i = 0; i < at.count; i++) at.setXY(i, at.getX(i) / TILE, at.getY(i) / TILE);
			this.put(t, wall, 0, 0, d / 2);
			this.put(t.clone(), wall, 0, 0, -d / 2, [0, Math.PI, 0]);
		});
	}
	/** A square hipped roof, or a round one with more sides. */
	spike(r: number, h: number, m: THREE.Material, x: number, y: number, z: number, sides = 4): void {
		const g = spread(new THREE.ConeGeometry(sides === 4 ? r * Math.SQRT2 : r, h, sides), sides === 4 ? r * 8 : 2 * Math.PI * r, h);
		this.put(sides > 8 ? g : facets(g), m, x, y + h / 2, z, [0, Math.PI / sides, 0]);
	}
	/** A pointed or round-headed opening on a wall facing the field, in its stone surround. */
	arch(w: number, h: number, m: THREE.Material, x: number, y: number, z: number, surround?: THREE.Material): void {
		const draw = (ww: number, hh: number, mm: THREE.Material, zz: number, yy: number) => {
			const s = new THREE.Shape();
			s.moveTo(-ww / 2, 0);
			s.lineTo(-ww / 2, hh - ww * 0.8);
			s.quadraticCurveTo(-ww / 2, hh - ww * 0.2, 0, hh);
			s.quadraticCurveTo(ww / 2, hh - ww * 0.2, ww / 2, hh - ww * 0.8);
			s.lineTo(ww / 2, 0);
			this.put(new THREE.ShapeGeometry(s, 8), mm, x, yy, zz);
		};
		if (surround) draw(w + 0.36, h + 0.2, surround, z, y);
		draw(w, h, m, z + 0.03, y);
		if (m === this.louvre) for (let l = 0.25; l < h - w * 0.6; l += 0.32) this.box(w * 0.94, 0.07, 0.08, this.wood, x, y + l, z + 0.06);
	}
	/** A window with its stone frame and its cross. */
	window(w: number, h: number, x: number, y: number, z: number, frame: THREE.Material = this.trim): void {
		this.box(w + 0.3, h + 0.3, 0.06, frame, x, y - 0.15, z);
		this.box(w, h, 0.06, this.glass, x, y, z + 0.03);
		this.box(0.08, h, 0.06, frame, x, y, z + 0.06);
		this.box(w, 0.08, 0.06, frame, x, y + h * 0.6, z + 0.06);
	}
	tree(x: number, z: number, h: number, r: number, y = 0): void {
		this.put(new THREE.CylinderGeometry(r * 0.09, r * 0.15, h, 7), this.bark, x, y + h / 2, z);
		this.crowns.push([x, y + h + r * 0.45, z, r], [x + r * 0.5, y + h + r * 0.1, z + r * 0.35, r * 0.7], [x - r * 0.55, y + h + r * 0.15, z + r * 0.2, r * 0.68]);
	}

	/** A village house, its front towards +z before the turn. */
	house(x: number, z: number, w: number, d: number, h: number, turn = 0, o: HouseOptions = {}): void {
		const i = this.count++, wall = this.walls[(o.wall ?? i) % this.walls.length], shutter = this.shutters[(i * 3 + 1) % this.shutters.length];
		this.frame(x, o.y ?? 0, z, turn, () => {
			const rise = (o.eaves ? d : w) * 0.56, front = d / 2;
			// The walls go down below the ground, for the houses on a slope.
			this.box(w, h + 3, d, wall, 0, -3, 0);
			if (o.eaves) this.gable(d, rise, w, this.roof, 0, h, 0, wall, Math.PI / 2);
			else this.gable(w, rise, d, this.roof, 0, h, 0, wall);
			const cx = o.eaves ? w * 0.38 : w * 0.2;
			this.box(0.6, 1.5, 0.75, wall, cx, h + rise * 0.55, -d * 0.12);
			if (i % 2) this.box(0.42, 0.45, 0.42, this.brick, cx, h + rise * 0.55 + 1.5, -d * 0.12);
			this.box(0.72, 0.1, 0.87, this.trim, cx, h + rise * 0.55 + 1.5, -d * 0.12);
			const row = w > 6.4 ? [-w * 0.3, 0, w * 0.3] : [-w * 0.24, w * 0.24];
			for (let f = 0; f < Math.floor(h / 2.6); f++) row.forEach((wx, c) => {
				if (f === 0 && c === i % row.length) {
					this.box(1.25, 2.25, 0.06, this.trim, wx, 0, front);
					this.box(0.95, 2.05, 0.06, shutter, wx, 0, front + 0.04);
					return;
				}
				this.window(0.72, 1.15, wx, 1 + f * 2.6, front);
				for (const s of [-1, 1]) this.box(0.38, 1.2, 0.06, shutter, wx + s * 0.64, 0.98 + f * 2.6, front + 0.04);
			});
			if (o.eaves) {
				// A dormer over the front.
				const dx = -w * 0.14, dy = h + 0.55, dz = front - 0.75;
				this.box(1.15, 1.25, 1.5, wall, dx, dy, dz - 0.35);
				this.gable(1.15, 0.7, 1.8, this.roof, dx, dy + 1.25, dz - 0.4, wall, 0, 0.18);
				this.window(0.6, 0.85, dx, dy + 0.25, dz + 0.41);
			} else this.window(0.55, 0.75, 0, h + rise * 0.22, front);
			// The shadow of the eaves, and the one at the foot.
			if (o.eaves) this.box(w, 0.5, 0.02, this.shade, 0, h - 0.5, front + 0.09);
			this.box(w, 0.3, 0.02, this.shade, 0, 0, front + 0.09);
			if (o.balcony) for (let y = 2.6; y < h - 1; y += 2.6) {
				this.box(w * 0.94, 0.14, 1.2, this.wood, 0, y, front + 0.6);
				this.box(w * 0.94, 0.09, 0.09, this.wood, 0, y + 0.95, front + 1.15);
				for (let p = 0; p <= 8; p++) this.box(0.08, 0.95, 0.08, this.wood, (p / 8 - 0.5) * w * 0.9, y, front + 1.15);
			}
		});
	}

	/** One mesh a material. */
	bake(): THREE.Group {
		const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
		this.root.updateMatrixWorld(true);
		this.root.traverse((o) => {
			if (!(o instanceof THREE.Mesh)) return;
			const src = o.geometry as THREE.BufferGeometry, g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(o.matrixWorld);
			for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
			src.dispose();
			by.set(o.material as THREE.Material, [...(by.get(o.material as THREE.Material) ?? []), g]);
		});
		const out = new THREE.Group();
		for (const [m, list] of by) {
			out.add(new THREE.Mesh(mergeGeometries(list), m));
			for (const g of list) g.dispose();
		}
		if (this.crowns.length) out.add(foliage(this.crowns, 16));
		if (this.woods.length) out.add(foliage(this.woods, 14, true));
		return out;
	}
}

/** The houses on both sides of the field, the same plan everywhere: the middle stays open on the landmark. */
function sides(k: Kit): void {
	[[-18, -15, 7, 7, 5.4, 0.35], [18.5, -15, 7, 7, 7.6, -0.35], [-26, -5, 7, 7, 5.6, 0.9], [26, -6, 7, 8, 5.2, -0.8], [-29, 9, 7, 8, 5.2, 1.4], [29, 9, 7, 8, 7.2, -1.5]].forEach(([x, z, w, d, h, t], i) => k.house(x, z, w, d, h, t, { eaves: i % 3 !== 0 }));
}

function water(k: Kit, w: number, d: number, x: number, z: number, y = 0.02): void {
	k.put(new THREE.PlaneGeometry(w, d), k.mat(0x44696b, { roughness: 0.22, metalness: 0.2 }), x, y, z, [-Math.PI / 2, 0, 0]);
	const shine = k.mat(0x7fa3a8, { roughness: 0.3 });
	for (let i = 0; i < 26; i++) k.put(new THREE.PlaneGeometry(2 + noise(i) * 4, 0.14), shine, x + (noise(i + 0.3) - 0.5) * (w - 7), y + 0.03, z + (noise(i + 0.7) - 0.5) * (d - 2), [-Math.PI / 2, 0, 0]);
}

export const PLACES: Place[] = [
	{
		id: 'espalion', name: 'Espalion', note: 'Le Pont-Vieux, sur le Lot', hills: 0xffffff,
		build(k) {
			sides(k);
			const grey = k.stone('rubble', 0x9c8a76, 0xe6dccb), red = k.stone('ashlar', 0xb07a68, 0xe8cfc0), rock = k.stone('cliff', 0x8f8474, 0x9c8f7e);
			water(k, 90, 72, 10, -52.5, 0.55);
			k.box(44, 0.65, 0.8, grey, 0, 0, -16);
			// What stands on the bank darkens the water before it.
			const mirror = new THREE.MeshBasicMaterial({ color: 0x3a3a30, transparent: true, opacity: 0.34, depthWrite: false });
			for (const [mx, mz, mw, md] of [[-16, -35, 9, 15], [-8.5, -58, 5, 26], [15, -66, 40, 9]]) k.put(new THREE.PlaneGeometry(mw, md), mirror, mx, 0.6, mz, [-Math.PI / 2, 0, 0]);
			// The Pont-Vieux: four pointed arches, in the proportions of the real spans, 12.6, 15.5, 12.55 and 8.2 m.
			const spans = [12.6, 15.5, 12.55, 8.2].map((s) => s * 0.72), pier = 2.3, length = spans.reduce((a, b) => a + b) + pier * 5, bx = 15, bz = -76;
			const shape = new THREE.Shape();
			shape.moveTo(-length / 2, 0);
			shape.lineTo(-length / 2, 6.2);
			shape.quadraticCurveTo(0, 10.2, length / 2, 6.2);
			shape.lineTo(length / 2, 0);
			let x = -length / 2 + pier;
			for (const s of spans) {
				const top = 1 + s * 0.5, hole = new THREE.Path();
				hole.moveTo(x, 0.01);
				hole.lineTo(x, 1);
				hole.quadraticCurveTo(x + s * 0.08, top * 0.82, x + s / 2, top);
				hole.quadraticCurveTo(x + s * 0.92, top * 0.82, x + s, 1);
				hole.lineTo(x + s, 0.01);
				shape.holes.push(hole);
				x += s + pier;
			}
			k.put(spread(new THREE.ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false, curveSegments: 14 }), 1, 1), red, bx, 0, bz);
			x = -length / 2 + pier;
			for (const s of spans.slice(0, 3)) { x += s + pier; k.put(facets(spread(new THREE.CylinderGeometry(1.25, 1.35, 5, 4), 8, 5)), red, bx + x - pier / 2, 2.5, bz + 4.1); }
			// The Vieux-Palais on its rock over the water: a steep gable with its chimney, a turret hung at each corner.
			k.frame(-17, 0, -47, 0.12, () => {
				const w = 9.8, h = 9.6, f = 3.8;
				for (let i = 0; i < 9; i++) k.put(facets(new THREE.IcosahedronGeometry(2.2 + noise(i) * 0.9, 1)), rock, (i / 8 - 0.5) * 13.5, 0.4, f - 0.6 + noise(i + 3) * 1.4).scale.y = 0.75;
				k.box(w, h, f * 2, grey, 0, 1, 0);
				for (const y of [4, 6.9, 9.9]) k.box(w + 0.16, 0.16, f * 2 + 0.16, k.trim, 0, y, 0);
				k.gable(w - 0.4, 6, f * 2 - 0.4, k.roof, 0, 1 + h, 0, grey, 0, 0.1);
				k.box(2, 2.1, 1.1, grey, 0, h + 5.7, f - 0.8);
				k.box(2.25, 0.2, 1.35, k.trim, 0, h + 7.8, f - 0.8);
				for (const s of [-1, 1]) {
					k.tower(0.85, 4.6, grey, s * w / 2, 6.9, f);
					k.put(new THREE.ConeGeometry(0.85, 1.4, 20), grey, s * w / 2, 6.2, f, [Math.PI, 0, 0]);
					k.spike(1.05, 2.1, k.roof, s * w / 2, 11.5, f, 20);
					k.window(0.36, 0.7, s * w / 2, 9.5, f + 0.83);
				}
				for (const y of [1.9, 4.7, 7.6]) for (const wx of [-1.9, 1.9]) k.window(1.2, 1.6, wx, y, f);
				k.window(0.7, 0.9, 0, 11.9, f - 0.2);
			});
			// The tanners' houses go on along the bank as far as the bridge.
			[[-13.6, -55, 8.6], [-12.4, -61, 9.6], [-11.4, -67, 8.2], [-10.6, -73, 9.8]].forEach(([hx, hz, h], i) => k.house(hx, hz, 6.2, 7, h, 0.75, { balcony: i % 2 === 1, eaves: i % 2 === 0 }));
			for (let i = 0; i < 2; i++) k.house(-31 + i * 9, -88, 7, 7, 6.5 + i, 0.1, { eaves: i > 0 });
			for (let i = 0; i < 26; i++) { const r = 2.4 + noise(i + 7) * 2.4; k.woods.push([-15 + i * 2.5, r * 0.8, -92 - noise(i) * 6, r]); }
			// Plane trees on the other bank.
			for (let i = 0; i < 7; i++) k.tree(23 + noise(i) * 5, -25 - i * 6.6, 3.2, 3 + noise(i + 2));
			for (let i = 0; i < 6; i++) k.crowns.push([-22 + i * 2, 0.7, -42.4 + noise(i) * 1.5, 0.9 + noise(i + 4) * 0.5]);
		},
	},
	{
		id: 'saint-come', name: 'Saint-Côme-d’Olt', note: 'Le clocher tordu', hills: 0xffffff,
		build(k) {
			sides(k);
			const pale = k.stone('rubble', 0xbda98a, 0xfff0d6), z = -74;
			// To the left, so that the close-up of the skittles does not hide it on a phone.
			k.frame(-4, 0, 0, 0, () => {
				// Square, then eight-sided, two rows of louvred openings.
				k.box(7, 10.4, 7, pale, 0, 0, z);
				for (const y of [6.3, 10.3]) k.box(7.5, 0.34, 7.5, k.trim, 0, y, z);
				// Low roofs at its foot.
				k.house(-6.4, z + 9, 6.4, 5, 2.9, 0.1, { eaves: true });
				k.house(6.2, z + 10, 7, 5, 3.2, -0.08, { eaves: true });
				for (const s of [-1, 1]) k.arch(1.55, 3, k.louvre, s * 1.5, 6.8, z + 3.53, k.trim);
				k.arch(2, 3.6, k.wood, 0.3, 0, z + 3.53, k.trim);
				for (const s of [-1, 1]) for (const e of [-1, 1]) k.spike(0.95, 1.3, k.roof, s * 2.55, 10.5, z + e * 2.55);
				k.tower(3.65, 3.3, pale, 0, 10.5, z, 8);
				for (let i = 0; i < 8; i++) k.frame(0, 0, z, (i * Math.PI) / 4, () => k.arch(1.15, 2.1, k.louvre, 0, 11.1, 3.39, k.trim));
				k.tower(4, 0.3, k.trim, 0, 13.7, z, 8);
				// The spire: eight plain faces that turn from left to right as they rise, one in two darker so the twist shows.
				const H = 16, R = 4, STEPS = 26, at = (f: number, i: number): V3 => {
					const t = i / STEPS, a = ((f + 0.5) * Math.PI) / 4 - 1.5 * t * t * (3 - 2 * t), r = R * (1 - t) ** 1.12 * (1 + Math.max(0, 0.1 - t) * 1.6);
					return [Math.sin(a) * r, 14 + t * H, Math.cos(a) * r];
				};
				for (let f = 0; f < 8; f++) {
					const pos: number[] = [], uv: number[] = [];
					for (let i = 0; i < STEPS; i++) {
						const [p, q, r, u] = [at(f, i), at(f + 1, i), at(f + 1, i + 1), at(f, i + 1)], v0 = (i / STEPS) * (H / TILE), v1 = ((i + 1) / STEPS) * (H / TILE), w0 = 0.48 * (1 - i / STEPS), w1 = 0.48 * (1 - (i + 1) / STEPS);
						pos.push(...p, ...q, ...r, ...p, ...r, ...u);
						uv.push(-w0, v0, w0, v0, w1, v1, -w0, v0, w1, v1, -w1, v1);
					}
					const g = new THREE.BufferGeometry();
					g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
					g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
					g.computeVertexNormals();
					k.put(g, f % 2 ? k.roofDark : k.roof, 0, 0, z);
				}
				const iron = k.mat(0x2b2e31);
				k.box(0.1, 1.9, 0.1, iron, 0, 29.8, z);
				k.box(0.8, 0.1, 0.1, iron, 0, 30.8, z);
				// The stair turret at its side, as tall as the belfry, with a thin spire of its own.
				k.tower(1.35, 14, pale, -4.1, 0, z + 1.6);
				for (const y of [9.9, 13.8]) k.tower(1.5, 0.22, k.trim, -4.1, y, z + 1.6);
				k.spike(1.55, 5.8, k.roof, -4.1, 14, z + 1.6, 8);
				k.box(0.07, 1, 0.07, iron, -4.1, 19.6, z + 1.6);
				k.box(9.5, 7.4, 20, pale, 0.8, 0, z - 13);
				k.gable(9.5, 4.8, 20, k.roof, 0.8, 7.4, z - 13, pale);
			});
			// A tight round village, houses shoulder to shoulder.
			for (let i = 0; i < 11; i++) {
				if (i === 5) continue;
				const a = (i - 5) * 0.26;
				k.house(Math.sin(a) * 33, -14 - Math.cos(a) * 26, 7.2, 7, 5.2 + noise(i) * 2.6, -a, { eaves: i % 2 === 0 });
			}
			for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 1) k.house((i - 4) * 7.4, -80 - noise(i) * 6, 6.6, 7, 6.4 + noise(i + 2) * 2.6, 0);
			k.tree(-7.2, -30, 2.4, 1.9);
			k.tree(8, -31, 2.6, 2.1);
		},
	},
	{
		id: 'bozouls', name: 'Bozouls', note: 'Au fond du canyon', hills: 0xf4f2dc,
		build(k) {
			const rock = [0xf2e6cc, 0xe3d3b2, 0xfff6e0].map((c, i) => k.stone('cliff', [0xdccba6, 0xc9b48b, 0xe4d7b8][i], c)), green = k.mat(0x7f9c50);
			// The horseshoe, in beds of pale limestone, a ledge between two beds.
			const N = 64, TOP = 12, LAYERS = 5, edge = (i: number, l: number) => 49 + l * 1.5 + (noise(i * 1.3 + l * 7) - 0.5) * 3.6 + Math.sin(i * 0.5) * 1.6;
			const at = (i: number, r: number, y: number): V3 => { const a = (i / N - 0.5) * 3.6; return [Math.sin(a) * r, y, -12 - Math.cos(a) * r]; };
			const sheet = (m: THREE.Material, quads: [V3, V3, V3, V3, number, number, number, number][]) => {
				const g = new THREE.BufferGeometry(), pos: number[] = [], uv: number[] = [];
				for (const [a, b, c, d, u0, u1, v0, v1] of quads) {
					pos.push(...a, ...b, ...c, ...a, ...c, ...d);
					uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
				}
				g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
				g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
				g.computeVertexNormals();
				k.put(g, m, 0, 0, 0);
			};
			for (let l = 0; l < LAYERS; l++) {
				const y0 = (l / LAYERS) * TOP, y1 = ((l + 1) / LAYERS) * TOP, quads: [V3, V3, V3, V3, number, number, number, number][] = [];
				for (let i = 0; i < N; i++) {
					const u = i * 0.34, v = y0 / 8;
					quads.push([at(i, edge(i, l), y0), at(i + 1, edge(i + 1, l), y0), at(i + 1, edge(i + 1, l), y1), at(i, edge(i, l), y1), u, u + 0.34, v, v + (y1 - y0) / 8]);
					quads.push([at(i, edge(i, l), y1), at(i + 1, edge(i + 1, l), y1), at(i + 1, edge(i + 1, l + 1), y1), at(i, edge(i, l + 1), y1), u, u + 0.34, v, v + 0.1]);
				}
				sheet(rock[l % 3], quads);
			}
			sheet(green, Array.from({ length: N }, (_, i) => [at(i, edge(i, LAYERS), TOP), at(i + 1, edge(i + 1, LAYERS), TOP), at(i + 1, 88, TOP + 2), at(i, 88, TOP + 2), 0, 0, 0, 0]));
			for (let i = 3; i < N - 3; i += 2) {
				// Small, in groups, and none behind the church.
				if (i % 10 > 5 || (i > 29 && i < 38)) continue;
				const [x, y, z] = at(i, 64 + noise(i) * 7, TOP);
				k.house(x, z, 4.6, 5, 3 + noise(i + 2) * 1.4, -(i / N - 0.5) * 3.6, { y, eaves: i % 4 > 1 });
			}
			// Woods at the foot of the cliffs, and bushes on their edge.
			for (let i = 0; i < 40; i++) { const [x, , z] = at(noise(i) * N, 42 + noise(i + 0.4) * 5, 0), r = 1.3 + noise(i + 0.8) * 2.2; k.crowns.push([x, r * 0.8, z, r]); }
			// A dark wooded hollow on each side of the spur.
			for (const e of [-1, 1]) for (let i = 0; i < 24; i++) { const r = 1.6 + noise(i + e * 9) * 1.8, c = (noise(i * 3.1) - 0.5) * 9, up = noise(i * 1.7); k.woods.push([-6.5 + e * 20.5 + c, 1 + up * 8, -47 - up * 8 + Math.abs(c) * 0.3, r]); }
			for (let i = 0; i < 20; i++) { const [x, , z] = at(noise(i + 50) * N, 57.5, 0); k.crowns.push([x, TOP + 0.4, z, 1 + noise(i) * 0.7]); }
			// The Dourdou, then the spur: a wall of rock nearly as high as the plateau, with the old village on top.
			water(k, 70, 4, 0, -24);
			const z = -42, pink = k.stone('ashlar', 0xc9a48f, 0xfff4e2), Y = 7.2;
			for (let l = 0; l < 4; l++) {
				const r = 9.2 - l * 0.45, g = spread(new THREE.CylinderGeometry(r - 0.15, r, Y / 4 + 0.05, 13), 2 * Math.PI * r * 0.45, 0.8);
				k.put(facets(g), rock[l % 3], -6.5, (l + 0.5) * (Y / 4), z - 3, [0, l * 0.5, 0]).scale.set(1.75, 1, 0.9);
			}
			for (let i = 0; i < 17; i++) { const r = 0.8 + noise(i + 9) ** 2 * 2; if (i % 5 !== 3) k.crowns.push([-23 + i * 2.05 + noise(i + 2), r * 0.7, z + 6.6 - Math.abs(i - 8) * 0.35 + noise(i), r]); }
			for (let i = 0; i < 7; i++) k.crowns.push([-16.5 + i * 3.6, Y + 0.2, z + 3.7 - Math.abs(i - 3) * 0.5, 0.7]);
			// To the left, so that the close-up of the skittles does not hide it on a phone.
			k.frame(-4.5, 0, 0, 0, () => {
				// Sainte-Fauste seen from its choir: a round apse with its chapels, and the square tower behind.
				const cx = 4, cz = z - 1.5;
				k.box(5.2, 5, 9, pink, cx, Y, cz - 5);
				k.gable(5.2, 2.6, 9, k.roof, cx, Y + 5, cz - 5, pink);
				k.tower(2.3, 4.2, pink, cx, Y, cz);
				k.spike(2.6, 1.7, k.roof, cx, Y + 4.2, cz, 20);
				for (const s of [-1, 0, 1]) { k.tower(0.95, 2.3, pink, cx + s * 2.1, Y, cz + 1.9 - Math.abs(s) * 1.1, 14); k.spike(1.15, 0.9, k.roof, cx + s * 2.1, Y + 2.3, cz + 1.9 - Math.abs(s) * 1.1, 14); }
				for (const s of [-1, 1]) k.arch(0.5, 1.1, k.glass, cx + s * 1.05, Y + 2.7, cz + 2.06, k.trim);
				k.box(3.3, 4, 3.3, pink, cx, Y + 5, cz - 4);
				k.box(3.6, 0.2, 3.6, k.trim, cx, Y + 8.9, cz - 4);
				for (const s of [-1, 1]) k.arch(0.7, 1.5, k.louvre, cx + s * 0.75, Y + 7, cz - 2.33, k.trim);
				k.spike(1.95, 3.4, k.roof, cx, Y + 9, cz - 4);
				// The long convent beside it.
				k.box(10.5, 5.6, 5, pink, -7.6, Y, z - 3);
				k.gable(5, 2.3, 10.5, k.roof, -7.6, Y + 5.6, z - 3, pink, Math.PI / 2);
				for (const y of [0.7, 2.3, 4]) for (let i = 0; i < 6; i++) k.window(0.55, 0.9, -11.8 + i * 1.68, Y + y, z - 0.5);
			});
			k.house(-19, -19, 6.5, 7, 5.2, 0.5, { eaves: true });
			k.house(20, -18, 6.5, 7, 5.4, -0.5);
			k.house(-28, 8, 7, 8, 5.2, 1.4);
			k.house(28, 9, 7, 8, 6.2, -1.5, { eaves: true });
		},
	},
	{
		id: 'laguiole', name: 'Laguiole', note: 'Le taureau de l’Aubrac', hills: 0xf2dca2,
		build(k) {
			sides(k);
			// The village climbs its hill to Saint-Matthieu.
			const R = 40, D = 30, TOP = 7.2, zc = -64, up = (x: number, z: number) => TOP * Math.sqrt(Math.max(0, 1 - (x / R) ** 2 - ((z - zc) / D) ** 2));
			k.put(new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), k.mat(0x8b9a55), 0, -0.1, zc).scale.set(R, TOP, D);
			for (const [row, z] of [-37, -44, -52].entries()) for (let i = 0; i < 8; i++) {
				const x = (i - 3.5) * 7.6 + (row % 2) * 3;
				// The middle opens on the church.
				if (Math.abs(x) < (row === 2 ? 7.5 : 5)) continue;
				k.house(x, z, 7, 6, (4.4 + noise(i + row * 9) * 1.6) * [1, 0.85, 0.66][row], -x * 0.012 + (noise(i + row * 5) - 0.5) * 0.3, { y: up(x, z), eaves: (i + row) % 3 > 0 });
			}
			// The church: a pale rendered tower with its clock under twin openings, a tall slate spire between four pinnacles.
			const coat = k.stone('plaster', 0xc9b3a0, 0xf6ddca), brick = k.mat(0x8c4b3a), z = -64, y = up(0, z) - 0.6, t = 4.6, th = 10.4;
			// To the left, so that the close-up of the skittles does not hide it on a phone.
			k.frame(-4, 0, 0, 0, () => {
				k.box(t, th, t, coat, 1.2, y, z);
				k.box(t + 0.35, 0.3, t + 0.35, k.trim, 1.2, y + th, z);
				for (const s of [-1, 1]) { k.arch(0.95, 1.9, k.louvre, 1.2 + s * 0.68, y + 7.9, z + t / 2 + 0.02, brick); for (const e of [-1, 1]) { k.box(0.6, 1, 0.6, coat, 1.2 + s * 2.15, y + th, z + e * 2.15); k.spike(0.45, 2, k.roof, 1.2 + s * 2.15, y + th + 1, z + e * 2.15); } }
				k.put(new THREE.CircleGeometry(0.72, 28), k.mat(0xf6f3ea), 1.2, y + 7.2, z + t / 2 + 0.09);
				k.put(new THREE.TorusGeometry(0.72, 0.07, 8, 28), k.glass, 1.2, y + 7.2, z + t / 2 + 0.1);
				k.box(0.06, 0.55, 0.04, k.glass, 1.2, y + 7.2, z + t / 2 + 0.12);
				k.box(0.4, 0.06, 0.04, k.glass, 1.4, y + 7.17, z + t / 2 + 0.12);
				for (const wy of [1.4, 3.8]) k.box(0.34, 0.9, 0.06, k.glass, 1.2, y + wy, z + t / 2 + 0.02);
				k.spike(2.35, 7.4, k.roof, 1.2, y + th + 0.3, z, 8);
				k.box(0.08, 1.4, 0.08, k.glass, 1.2, y + th + 7.5, z);
				// Low roofs gathered at its foot.
				for (const [hx, hz, h] of [[-5.2, -54, 2.3], [1.6, -52.5, 1.9], [6.4, -55, 2.5]]) k.house(hx, hz, 5.4, 4.6, h, hx * 0.03, { y: up(hx, hz), eaves: hx > 0 });
				// The choir, lower, on its left.
				k.tower(3, 5.2, coat, -3.6, y, z - 1, 8);
				k.spike(3.3, 2.6, k.roof, -3.6, y + 5.2, z - 1, 8);
				for (const s of [-1, 1]) k.arch(0.6, 2.4, k.glass, -3.6 + s * 0.6, y + 1.7, z + 1.8, k.trim);
				k.box(7.5, 5.4, 12, coat, -1, y, z - 8);
				k.gable(7.5, 3.6, 12, k.roof, -1, y + 5.4, z - 8, coat);
			});
			for (const [x, tz] of [[-9, -33], [10, -34], [-20, -31], [21, -32]]) k.tree(x, tz, 2, 1.7, up(x, tz));
			// The bronze bull on its block of basalt columns.
			const bx = 4.4, bz = -9.5, column = k.mat(0x4b4846, { flatShading: true }), bronze = k.mat(0x6a5138, { metalness: 0.55, roughness: 0.45 });
			for (let c = -4; c <= 4; c++) for (let r = -1; r <= 1; r++) { const h = 1.75 + noise(c * 3 + r) * 0.16; k.put(new THREE.CylinderGeometry(0.25, 0.25, h, 6), column, bx + c * 0.42, h / 2, bz + r * 0.37 + (c % 2 ? 0.18 : 0)); }
			// One skin from rump to muzzle: [x, y, half height, half width] at each rib; then legs, horns, ears and tail.
			k.frame(bx, 1.85, bz, 0.25, () => {
				const ribs: number[][] = [[1.42, 1.3, 0.05, 0.05], [1.36, 1.26, 0.3, 0.24], [1.1, 1.18, 0.47, 0.41], [0.7, 1.13, 0.48, 0.43], [0.2, 1.08, 0.5, 0.46], [-0.25, 1.1, 0.55, 0.48], [-0.6, 1.2, 0.62, 0.47], [-0.9, 1.27, 0.58, 0.38], [-1.15, 1.3, 0.47, 0.29], [-1.38, 1.29, 0.35, 0.22], [-1.56, 1.24, 0.27, 0.21], [-1.72, 1.13, 0.22, 0.18], [-1.88, 0.98, 0.17, 0.14], [-2, 0.87, 0.13, 0.13], [-2.06, 0.83, 0.03, 0.04]];
				k.put(loft(ribs.map(([x, y, h, w]) => [x, y, 0, h, w]), 'x'), bronze, 0, 0, 0);
				for (const e of [-1, 1]) {
					k.put(loft([[-0.66, 1.15, e * 0.24, 0.26, 0.16], [-0.68, 0.82, e * 0.26, 0.17, 0.13], [-0.7, 0.48, e * 0.25, 0.1, 0.09], [-0.69, 0.42, e * 0.25, 0.1, 0.09], [-0.68, 0.14, e * 0.25, 0.065, 0.06], [-0.71, 0.08, e * 0.25, 0.09, 0.08], [-0.73, 0, e * 0.25, 0.11, 0.09]], 'y'), bronze, 0, 0, 0);
					k.put(loft([[0.98, 1.2, e * 0.22, 0.34, 0.19], [1, 0.86, e * 0.27, 0.24, 0.15], [1.1, 0.55, e * 0.26, 0.12, 0.09], [1.16, 0.45, e * 0.26, 0.1, 0.08], [1.08, 0.14, e * 0.26, 0.065, 0.06], [1.04, 0.08, e * 0.26, 0.09, 0.08], [1.01, 0, e * 0.26, 0.11, 0.09]], 'y'), bronze, 0, 0, 0);
					// The Aubrac's lyre: out, forward, then up.
					const horn = new THREE.CatmullRomCurve3([[-1.5, 1.44, 0.13], [-1.56, 1.47, 0.34], [-1.72, 1.56, 0.5], [-1.74, 1.78, 0.52], [-1.66, 1.96, 0.6]].map(([x, y, z]) => new THREE.Vector3(x, y, z * e)));
					const g = new THREE.TubeGeometry(horn, 18, 0.055, 8), at = g.attributes.position, mid = new THREE.Vector3();
					for (let i = 0; i < at.count; i++) { const t = Math.floor(i / 9) / 18, thin = 1 - t * 0.85; horn.getPointAt(t, mid); at.setXYZ(i, mid.x + (at.getX(i) - mid.x) * thin, mid.y + (at.getY(i) - mid.y) * thin, mid.z + (at.getZ(i) - mid.z) * thin); }
					k.put(g, bronze, 0, 0, 0);
					k.put(new THREE.SphereGeometry(0.15, 12, 8), bronze, -1.42, 1.31, e * 0.33, [e * 0.35, 0, 0]).scale.set(0.6, 0.45, 1);
				}
				k.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.3, 1.52, 0], [1.44, 1.45, 0], [1.47, 1.1, 0.02], [1.42, 0.55, 0.05]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 16, 0.035, 7), bronze, 0, 0, 0);
				k.put(new THREE.SphereGeometry(0.075, 10, 8), bronze, 1.41, 0.48, 0.05).scale.y = 2;
			});
		},
	},
	{
		id: 'rodez', name: 'Rodez', note: 'La cathédrale rose', hills: 0xffffff,
		build(k) {
			sides(k);
			const pink = k.stone('ashlar', 0xa47c6d, 0xe9d8d6), pale = k.stone('ashlar', 0xbd9a88, 0xfff2ea), z = -64, X = 4.5;
			const pinnacle = (x: number, y: number, pz: number, h: number, r = 0.28) => { k.box(r * 1.7, h * 0.5, r * 1.7, pale, x, y, pz); k.spike(r, h * 0.5, pale, x, y + h * 0.5, pz); };
			// The west front: bare as a rampart below; above, the rose and a Renaissance church front set on the roof.
			k.box(13.8, 11, 30, pink, X, 0, z - 16);
			// The aisle closes the view between the nave and the bell tower.
			k.box(5, 8.4, 16, pink, X - 8.6, 0, z - 15);
			k.box(5.3, 0.3, 16.4, pale, X - 8.6, 8.3, z - 15);
			k.gable(8, 4.4, 30, k.roof, X, 11, z - 16.5, pink);
			k.box(5.6, 13.6, 2.6, pink, X, 0, z - 0.9);
			for (const y of [6.8, 13.5]) k.box(5.9, 0.28, 3, pale, X, y, z - 0.9);
			k.put(new THREE.CircleGeometry(1.95, 36), k.glass, X, 10.2, z + 0.43);
			for (const r of [0.55, 1.25, 1.98]) k.put(new THREE.TorusGeometry(r, r > 1.9 ? 0.2 : 0.07, 8, 36), pale, X, 10.2, z + 0.46);
			for (let i = 0; i < 12; i++) k.put(new THREE.BoxGeometry(0.07, 1.45, 0.07), pale, X + Math.sin((i * Math.PI) / 6) * 1.25, 10.2 + Math.cos((i * Math.PI) / 6) * 1.25, z + 0.46, [0, 0, (-i * Math.PI) / 6]);
			k.window(0.8, 1.2, X, 4, z + 0.42);
			k.box(4.3, 1.9, 1, pale, X, 13.7, z - 0.4);
			k.box(4.6, 0.18, 1.2, pink, X, 15.5, z - 0.4);
			k.box(2.9, 1.5, 0.9, pale, X, 15.7, z - 0.4);
			k.gable(3.1, 0.9, 0.9, pale, X, 17.2, z - 0.4, pale, 0, 0.05);
			for (const a of [-1.5, -0.5, 0.5, 1.5]) k.arch(0.5, 1.2, k.louvre, X + a, 14.05, z + 0.13);
			for (const a of [-0.7, 0.7]) k.arch(0.5, 1, k.louvre, X + a, 15.95, z + 0.08);
			for (const s of [-1, 1]) { pinnacle(X + s * 2.55, 13.7, z, 4.6, 0.36); pinnacle(X + s * 1.75, 15.7, z - 0.4, 2); }
			pinnacle(X, 18, z - 0.4, 1.4, 0.2);
			// The left tower never finished, with its round turret; the right one rises above it.
			k.box(5.5, 12, 5, pink, X - 5.6, 0, z - 1.4);
			k.box(5.8, 0.3, 5.3, pale, X - 5.6, 11.8, z - 1.4);
			k.spike(2.4, 2.1, k.roof, X - 6.1, 12.1, z - 1.6);
			k.tower(0.8, 6.4, pink, X - 2.9, 7.2, z + 1);
			k.spike(0.95, 1.7, k.roof, X - 2.9, 13.6, z + 1, 20);
			k.box(5.3, 15, 5, pink, X + 5.5, 0, z - 1.4);
			for (const y of [6.8, 11, 14.4]) k.box(5.6, 0.3, 5.3, pale, X + 5.5, y, z - 1.4);
			k.box(6, 0.5, 5.7, pale, X + 5.5, 14.8, z - 1.4);
			k.spike(2.8, 2.5, k.roof, X + 5.5, 15.1, z - 1.4);
			k.arch(1, 2.7, k.louvre, X + 5.5, 7.4, z + 1.12, pale);
			k.arch(1, 2.5, k.louvre, X + 5.5, 11.5, z + 1.12, pale);
			for (const [sx, h] of [[-8.1, 11.5], [-5.6, 9], [-2.75, 13.2], [2.75, 13.2], [8, 14]]) { k.box(0.75, h, 1.1, pink, X + sx, 0, z + 1.2); k.box(0.95, 0.25, 1.3, pale, X + sx, h * 0.55, z + 1.2); }
			for (const s of [-1, 1]) k.arch(0.9, 2.8, k.glass, X + s * 2.1, 3.6, z + 0.42, pale);
			// The bell tower stands by itself on the left: half of it a plain square shaft, then three storeys of lace, and the Virgin.
			const x = -9.1, tz = z - 7;
			k.box(6.8, 10.6, 6.8, pink, x, 0, tz);
			k.box(7.3, 0.35, 7.3, pale, x, 10.5, tz);
			for (const wy of [3, 7]) k.box(0.3, 1.3, 0.06, k.glass, x, wy, tz + 3.42);
			const storey = (half: number, y: number, h: number, openings: number, sides: number) => {
				if (sides === 4) k.box(half * 2, h, half * 2, pale, x, y, tz); else k.tower(half / Math.cos(Math.PI / 8), h, pale, x, y, tz, 8);
				for (let f = 0; f < sides; f++) k.frame(x, 0, tz, (f * Math.PI * 2) / sides, () => {
					for (let o = 0; o < openings; o++) k.arch(sides === 4 ? 1.1 : 0.58, h * 0.76, k.louvre, (o - (openings - 1) / 2) * (sides === 4 ? 1.9 : 0.84), y + 0.35, half + 0.03, pink);
					// The balustrade.
					const edge = sides === 4 ? half * 2 : half * 0.83;
					for (let b = 0; b <= 6; b++) k.box(0.13, 0.55, 0.13, k.trim, (b / 6 - 0.5) * edge, y + h + 0.2, half + 0.1);
					k.box(edge + 0.2, 0.14, 0.22, k.trim, 0, y + h + 0.75, half + 0.1);
				});
				if (sides === 4) k.box(half * 2 + 0.5, 0.25, half * 2 + 0.5, pink, x, y + h, tz); else k.tower(half * 1.16, 0.25, pink, x, y + h, tz, 8);
			};
			storey(2.9, 10.8, 4.4, 2, 4);
			storey(2.35, 15.4, 3.6, 2, 8);
			storey(1.85, 19.2, 2.6, 2, 8);
			for (const s of [-1, 1]) for (const e of [-1, 1]) {
				k.tower(0.66, 8.2, pale, x + s * 2.8, 10.8, tz + e * 2.8, 8);
				pinnacle(x + s * 2.8, 19, tz + e * 2.8, 2.8, 0.46);
				pinnacle(x + s * 1.75, 19.2, tz + e * 1.75, 3.4, 0.32);
			}
			k.tower(0.8, 1.3, pale, x, 21.9, tz, 8);
			const virgin = k.mat(0xe2d6bf);
			k.put(new THREE.ConeGeometry(0.42, 1.7, 12), virgin, x, 24, tz);
			k.put(new THREE.SphereGeometry(0.2, 10, 8), virgin, x, 24.9, tz);
			for (const [row, rz] of [-36, -46, -55].entries()) for (let i = 0; i < 10; i++) {
				const hx = (i - 4.5) * 7.3 + (row % 2) * 3.4;
				// The square before the cathedral stays open.
				if (Math.abs(hx) > 16.5) k.house(hx, rz - noise(i) * 2, 7, 7, 5.4 + row * 0.9 + noise(i + row * 5) * 2.4, 0, { eaves: i % 3 > 0 });
			}
			k.put(new THREE.PlaneGeometry(32, 44), k.mat(0xbfb2a0), 0, 0.015, -42, [-Math.PI / 2, 0, 0]);
			for (let i = 0; i < 6; i++) k.tree(-7 + i * 4, -56.5, 1.9, 1.35);
		},
	},
];

const WALLS: Record<PlaceId, [Stuff, number, number][]> = {
	espalion: [['rubble', 0xb9a58c, 0xffffff], ['plaster', 0xd6c9b4, 0xffffff], ['rubble', 0xc7b190, 0xffecd0], ['plaster', 0xe0cfb2, 0xfff0d8]],
	'saint-come': [['rubble', 0xc6ac88, 0xfff0d6], ['plaster', 0xe0d2b6, 0xfff2dc], ['rubble', 0xb9a080, 0xffffff]],
	bozouls: [['plaster', 0xe0d2b0, 0xfff4dc], ['rubble', 0xd2bd94, 0xfff0d2], ['plaster', 0xd9b9a2, 0xffe0cc]],
	laguiole: [['plaster', 0xded8cc, 0xffffff], ['rubble', 0x8f8882, 0xb9b4b0], ['plaster', 0xc9bfb0, 0xe6ddd2], ['plaster', 0xeeeae0, 0xffffff]],
	rodez: [['plaster', 0xe2d3b8, 0xfff0da], ['ashlar', 0xcf9f8a, 0xffffff], ['plaster', 0xd9c2a4, 0xf4d8bc], ['rubble', 0xc2ad93, 0xffffff]],
};

let pattern: THREE.Texture | null = null;
export function buildPlace(place: Place): THREE.Group {
	const slate = (tint: number) => wear(new THREE.MeshStandardMaterial({ color: 0x69717a, roughness: 0.85, side: THREE.DoubleSide }), 'lauze', tint);
	const warm = place.id === 'laguiole' || place.id === 'bozouls';
	const kit = new Kit((pattern ??= masonry()), WALLS[place.id], slate(warm ? 0xc9c6c2 : 0xb4c0d0), slate(0x76808f));
	place.build(kit);
	return kit.bake();
}
