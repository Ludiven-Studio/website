/**
 * QUILLES DE HUIT — five places of the Aveyron that have a club, each around its landmark. Landmarks are about a third
 * to half of their real size, so they fit in the sky behind the skittles; their proportions follow the published facts.
 * The field looks towards -z. Everything of a place is merged by material: a handful of draw calls on a phone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
interface HouseOptions { y?: number; wall?: number; balcony?: boolean }

export class Kit {
	readonly root = new THREE.Group();
	readonly glass = this.mat(0x2d3640, { roughness: 0.35 });
	readonly wood = this.mat(0x7a5233);
	private at = this.root;
	private count = 0;
	private shutters = [0x6d8da3, 0x8b3a34, 0x55744f, 0x7c6a58].map((c) => this.mat(c));
	private walls: THREE.Material[];

	constructor(private stoneMap: THREE.Texture, walls: number[], readonly roof: THREE.Material) {
		this.walls = walls.map((c) => this.stone(c));
	}

	mat(color: number, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
		return new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, ...o });
	}
	stone(color: number): THREE.MeshStandardMaterial { return this.mat(color, { map: this.stoneMap, roughness: 1 }); }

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
			uv.setXY(i, (uv.getX(i) * u) / 3.2, (uv.getY(i) * v) / 3.2);
		}
		return this.put(geo, m, x, y + h / 2, z, [0, turn, 0]);
	}
	/** A ridge roof along z, sitting on `y`. */
	gable(w: number, rise: number, d: number, m: THREE.Material, x: number, y: number, z: number, turn = 0): void {
		const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(0, rise), new THREE.Vector2(w / 2, 0)]);
		const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
		g.translate(0, 0, -d / 2);
		this.put(g, m, x, y, z, [0, turn, 0]);
	}
	/** A square hipped roof, or a round one with more sides. */
	spike(r: number, h: number, m: THREE.Material, x: number, y: number, z: number, sides = 4): void {
		this.put(new THREE.ConeGeometry(sides === 4 ? r * Math.SQRT2 : r, h, sides), m, x, y + h / 2, z, [0, sides === 4 ? Math.PI / 4 : 0, 0]);
	}
	/** A pointed or round-headed window on a wall facing the field. */
	arch(w: number, h: number, m: THREE.Material, x: number, y: number, z: number): void {
		const s = new THREE.Shape();
		s.moveTo(-w / 2, 0);
		s.lineTo(-w / 2, h - w * 0.8);
		s.quadraticCurveTo(-w / 2, h - w * 0.2, 0, h);
		s.quadraticCurveTo(w / 2, h - w * 0.2, w / 2, h - w * 0.8);
		s.lineTo(w / 2, 0);
		this.put(new THREE.ShapeGeometry(s, 8), m, x, y, z);
	}

	/** A village house, its front towards +z before the turn. */
	house(x: number, z: number, w: number, d: number, h: number, turn = 0, o: HouseOptions = {}): void {
		const i = this.count++, g = new THREE.Group(), wall = this.walls[(o.wall ?? i) % this.walls.length], rise = w * 0.55;
		g.position.set(x, o.y ?? 0, z);
		g.rotation.y = turn;
		this.root.add(g);
		this.at = g;
		// The walls go down below the ground, for the houses on a slope.
		this.box(w, h + 3, d, wall, 0, -3, 0);
		this.gable(w + 0.6, rise, d + 0.5, this.roof, 0, h, 0);
		this.box(0.5, 1.3, 0.5, wall, w * 0.22, h + rise * 0.45, d * 0.2);
		const shutter = this.shutters[i % this.shutters.length];
		for (let f = 0; f < Math.floor(h / 2.6); f++) for (const wx of [-w * 0.25, w * 0.25]) {
			if (f === 0 && wx < 0) { this.box(0.95, 2, 0.08, shutter, wx, 0, d / 2); continue; }
			this.box(0.75, 1.1, 0.08, this.glass, wx, 1.05 + f * 2.6, d / 2);
			for (const s of [-1, 1]) this.box(0.36, 1.15, 0.1, shutter, wx + s * 0.58, 1.02 + f * 2.6, d / 2 + 0.03);
		}
		if (o.balcony) for (let y = 2.6; y < h - 1; y += 2.6) {
			this.box(w * 0.94, 0.14, 1.2, this.wood, 0, y, d / 2 + 0.6);
			this.box(w * 0.94, 0.09, 0.09, this.wood, 0, y + 0.95, d / 2 + 1.15);
			for (let p = 0; p <= 8; p++) this.box(0.08, 0.95, 0.08, this.wood, (p / 8 - 0.5) * w * 0.9, y, d / 2 + 1.15);
		}
		this.at = this.root;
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
		return out;
	}
}

/** The houses on both sides of the field, the same plan everywhere: the middle stays open on the landmark. */
function sides(k: Kit): void {
	[[-18, -15, 7, 7, 5.4, 0.35], [18.5, -15, 7, 7, 7.6, -0.35], [-26, -5, 7, 7, 5.6, 0.9], [26, -6, 7, 8, 5.2, -0.8], [-29, 9, 7, 8, 5.2, 1.4], [29, 9, 7, 8, 7.2, -1.5]].forEach(([x, z, w, d, h, t]) => k.house(x, z, w, d, h, t));
}

function water(k: Kit, w: number, d: number, x: number, z: number): void {
	k.put(new THREE.PlaneGeometry(w, d), k.mat(0x5d93a3, { roughness: 0.25, metalness: 0.15 }), x, 0.02, z, [-Math.PI / 2, 0, 0]);
	const shine = k.mat(0xa9cdd4, { roughness: 0.3 });
	for (let i = 0; i < 26; i++) k.put(new THREE.PlaneGeometry(2 + noise(i) * 4, 0.14), shine, x + (noise(i + 0.3) - 0.5) * (w - 7), 0.05, z + (noise(i + 0.7) - 0.5) * (d - 2), [-Math.PI / 2, 0, 0]);
}

export const PLACES: Place[] = [
	{
		id: 'espalion', name: 'Espalion', note: 'Le Pont-Vieux, sur le Lot', hills: 0xffffff,
		build(k) {
			sides(k);
			const red = k.stone(0xbd7160), dark = k.stone(0xa8604f);
			water(k, 44, 52, 0, -42);
			k.box(44, 0.7, 0.8, dark, 0, 0, -16);
			// Four pointed arches, in the proportions of the real spans: 12.6, 15.5, 12.55 and 8.2 m.
			const spans = [8.2, 12.55, 15.5, 12.6].map((s) => s * 0.72), pier = 2.3, length = spans.reduce((a, b) => a + b) + pier * 5;
			const shape = new THREE.Shape();
			shape.moveTo(-length / 2, 0);
			shape.lineTo(-length / 2, 5.6);
			shape.quadraticCurveTo(0, 9.4, length / 2, 5.6);
			shape.lineTo(length / 2, 0);
			let x = -length / 2 + pier;
			for (const s of spans) {
				const top = 1 + s * 0.47, hole = new THREE.Path();
				hole.moveTo(x, 0.01);
				hole.lineTo(x, 1);
				hole.quadraticCurveTo(x + s * 0.08, top * 0.82, x + s / 2, top);
				hole.quadraticCurveTo(x + s * 0.92, top * 0.82, x + s, 1);
				hole.lineTo(x + s, 0.01);
				shape.holes.push(hole);
				x += s + pier;
			}
			const geo = new THREE.ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false, curveSegments: 14 }), uv = geo.attributes.uv;
			for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * 0.3);
			k.put(geo, red, 0, 0, -50);
			// Cutwaters before the three piers in the river.
			x = -length / 2 + pier;
			for (const s of spans.slice(0, 3)) { x += s + pier; k.put(new THREE.CylinderGeometry(1.25, 1.35, 4.4, 4), dark, x - pier / 2, 2.2, -45.9); }
			// The Vieux-Palais: Renaissance, with its turrets, right over the water.
			const palace = k.stone(0xcf9a80), px = 20, pz = -36;
			k.box(7.5, 9.5, 8, palace, px, 0, pz);
			k.put(new THREE.ConeGeometry(5.9, 5.4, 4), k.roof, px, 12.2, pz, [0, Math.PI / 4, 0]);
			for (const s of [-1, 1]) {
				k.put(new THREE.CylinderGeometry(1.15, 1.15, 6.4, 16), palace, px + s * 3.7, 7.4, pz + 4);
				k.put(new THREE.ConeGeometry(1.15, 1.6, 16), palace, px + s * 3.7, 3.4, pz + 4, [Math.PI, 0, 0]);
				k.spike(1.45, 3.4, k.roof, px + s * 3.7, 10.6, pz + 4, 16);
			}
			for (const y of [1.6, 4.4, 7]) for (const wx of [-1.5, 1.5]) { k.box(1.3, 1.7, 0.1, k.glass, px + wx, y, pz + 4.03); k.box(0.1, 1.7, 0.16, palace, px + wx, y, pz + 4.05); k.box(1.3, 0.1, 0.16, palace, px + wx, y + 1, pz + 4.05); }
			// The old tanneries, their wooden galleries over the river.
			for (let i = 0; i < 4; i++) k.house(-24, -25 - i * 6.4, 6, 6, 6.2 + (i % 2) * 2, 1.15, { balcony: true });
			for (let i = 0; i < 7; i++) k.house(-24 + i * 8 + noise(i) * 2, -72 - noise(i + 3) * 5, 6.5, 7, 6 + noise(i + 5) * 3.5, 0.1);
			k.house(27, -48, 7, 7, 7, -0.5);
		},
	},
	{
		id: 'saint-come', name: 'Saint-Côme-d’Olt', note: 'Le clocher tordu', hills: 0xffffff,
		build(k) {
			sides(k);
			const pale = k.stone(0xd2bd9c), z = -56;
			k.box(6, 11.5, 6, pale, 0, 0, z);
			for (const s of [-1, 1]) for (const e of [-1, 1]) k.box(1, 9.4, 1, pale, s * 3, 0, z + e * 3);
			k.box(6.6, 0.4, 6.6, pale, 0, 11.4, z);
			k.arch(1.5, 3, k.glass, -1.3, 7.2, z + 3.05);
			k.arch(1.5, 3, k.glass, 1.3, 7.2, z + 3.05);
			k.arch(1.9, 3.4, k.wood, 0, 0, z + 3.06);
			// The spire turns from left to right as it rises, its eight ribs standing out so the twist shows from afar.
			const H = 10.5, spire = new THREE.ConeGeometry(3.7, H, 16, 30), p = spire.attributes.position;
			for (let i = 0; i < p.count; i++) {
				const a = ((p.getY(i) + H / 2) / H) * 1.9, rib = Math.round(Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI / 8)) % 2 ? 0.74 : 1, x = p.getX(i) * rib, pz = p.getZ(i) * rib;
				p.setXYZ(i, x * Math.cos(a) + pz * Math.sin(a), p.getY(i), pz * Math.cos(a) - x * Math.sin(a));
			}
			k.put(spire, k.roof, 0, 11.8 + H / 2, z);
			k.box(0.1, 1.3, 0.1, k.glass, 0, 22.2, z);
			k.box(9.5, 7, 20, pale, 0, 0, z - 13);
			k.gable(10.4, 4.6, 20.4, k.roof, 0, 7, z - 13);
			// A tight round village, houses shoulder to shoulder.
			for (let i = 0; i < 11; i++) {
				if (i === 5) continue;
				const a = (i - 5) * 0.26;
				k.house(Math.sin(a) * 33, -14 - Math.cos(a) * 28, 6.8, 7, 5.2 + noise(i) * 2.6, -a);
			}
			for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 1) k.house((i - 4) * 7.4, -60 - noise(i) * 6, 6.6, 7, 6.4 + noise(i + 2) * 2.6, 0);
		},
	},
	{
		id: 'bozouls', name: 'Bozouls', note: 'Au fond du canyon', hills: 0xf4f2dc,
		build(k) {
			const rock = [0xdccba6, 0xc9b48b, 0xe4d7b8].map((c) => k.mat(c, { flatShading: true })), green = k.mat(0x86a458), bush = k.mat(0x5f8a40, { flatShading: true });
			// The horseshoe, in beds of pale limestone.
			const N = 64, TOP = 11, LAYERS = 6, edge = (i: number, l: number) => 46 + l * 0.9 + (noise(i * 1.3 + l * 7) - 0.5) * 2.4 + Math.sin(i * 0.5) * 1.6;
			const at = (i: number, r: number, y: number): V3 => { const a = (i / N - 0.5) * 3.6; return [Math.sin(a) * r, y, -12 - Math.cos(a) * r]; };
			const quad = (list: number[], a: V3, b: V3, c: V3, d: V3) => list.push(...a, ...b, ...c, ...a, ...c, ...d);
			const sheet = (list: number[], m: THREE.Material) => {
				const g = new THREE.BufferGeometry();
				g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
				g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((list.length / 3) * 2).fill(0), 2));
				g.computeVertexNormals();
				k.put(g, m, 0, 0, 0);
			};
			for (let l = 0; l < LAYERS; l++) {
				const face: number[] = [], y0 = (l / LAYERS) * TOP, y1 = ((l + 1) / LAYERS) * TOP;
				for (let i = 0; i < N; i++) {
					quad(face, at(i, edge(i, l), y0), at(i + 1, edge(i + 1, l), y0), at(i + 1, edge(i + 1, l), y1), at(i, edge(i, l), y1));
					quad(face, at(i, edge(i, l), y1), at(i + 1, edge(i + 1, l), y1), at(i + 1, edge(i + 1, l + 1), y1), at(i, edge(i, l + 1), y1));
				}
				sheet(face, rock[l % 3]);
			}
			const cap: number[] = [];
			for (let i = 0; i < N; i++) quad(cap, at(i, edge(i, LAYERS), TOP), at(i + 1, edge(i + 1, LAYERS), TOP), at(i + 1, 88, TOP + 2), at(i, 88, TOP + 2));
			sheet(cap, green);
			for (let i = 4; i < N - 4; i += 3) { const [x, y, z] = at(i, 56 + noise(i) * 4, TOP); k.house(x, z, 6.4, 7, 5 + noise(i + 2) * 2.4, -(i / N - 0.5) * 3.6, { y }); }
			for (let i = 0; i < 46; i++) { const [x, , z] = at(noise(i) * N, 42 + noise(i + 0.4) * 3.5, 0); k.put(new THREE.IcosahedronGeometry(0.9 + noise(i + 0.8) * 1.3, 1), bush, x, 0.6, z); }
			// The Dourdou, and Sainte-Fauste in red sandstone on its spur.
			water(k, 70, 4, 0, -24);
			const z = -40, red = k.stone(0xb9604e);
			for (let l = 0; l < 4; l++) k.put(new THREE.CylinderGeometry(11.5 - l * 1.1, 12.4 - l * 1.1, 1.3, 11), rock[l % 3], 1, 0.65 + l * 1.3, z - 2, [0, l * 0.4, 0]);
			k.box(5.6, 4.6, 11, red, 1, 5.2, z - 5);
			k.gable(6.4, 2.6, 11.4, k.roof, 1, 9.8, z - 5);
			k.box(5.8, 6.6, 4.6, red, 1, 5.2, z + 2.2);
			k.spike(3.3, 2.5, k.roof, 1, 11.8, z + 2.2);
			k.arch(1.7, 2.7, k.wood, 1, 5.2, z + 4.54);
			for (const s of [-1, 1]) k.arch(0.9, 1.8, k.glass, 1 + s * 1.2, 9.2, z + 4.54);
			k.house(-19, -19, 6.5, 7, 5.2, 0.5);
			k.house(20, -18, 6.5, 7, 5.4, -0.5);
			k.house(-28, 8, 7, 8, 5.2, 1.4);
			k.house(28, 9, 7, 8, 6.2, -1.5);
		},
	},
	{
		id: 'laguiole', name: 'Laguiole', note: 'Le taureau de l’Aubrac', hills: 0xf2dca2,
		build(k) {
			sides(k);
			// The village climbs its hill to Saint-Matthieu.
			const R = 40, D = 30, TOP = 9, zc = -64, up = (x: number, z: number) => TOP * Math.sqrt(Math.max(0, 1 - (x / R) ** 2 - ((z - zc) / D) ** 2));
			k.put(new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), k.mat(0x93a258), 0, -0.1, zc).scale.set(R, TOP, D);
			for (const [row, z] of [-37, -44, -52].entries()) for (let i = 0; i < 8; i++) {
				const x = (i - 3.5) * 7.6 + (row % 2) * 3;
				// A street opens on the church.
				if (Math.abs(x) < (row === 2 ? 7 : 5)) continue;
				k.house(x, z, 6.6, 6, 4.6 + noise(i + row * 9) * 2, -x * 0.012, { y: up(x, z) });
			}
			const basalt = k.stone(0x77706b), z = -60, y = up(0, z) - 0.4;
			k.box(7, 5.6, 14, basalt, 0, y, z - 6);
			k.gable(7.8, 4, 14.4, k.roof, 0, y + 5.6, z - 6);
			k.box(4, 8.4, 4, basalt, 0, y, z + 2.5);
			k.spike(2.3, 4, k.roof, 0, y + 8.4, z + 2.5);
			for (const s of [-1, 1]) k.arch(0.9, 1.9, k.glass, s * 0.95, y + 5.6, z + 4.54);
			// The bronze bull on its block of basalt columns.
			const bx = 4.4, bz = -9.5, column = k.mat(0x4b4846, { flatShading: true }), bronze = k.mat(0x6a5138, { metalness: 0.55, roughness: 0.45 });
			for (let c = -4; c <= 4; c++) for (let r = -1; r <= 1; r++) { const h = 1.75 + noise(c * 3 + r) * 0.16; k.put(new THREE.CylinderGeometry(0.25, 0.25, h, 6), column, bx + c * 0.42, h / 2, bz + r * 0.37 + (c % 2 ? 0.18 : 0)); }
			const part = (r: number, sx: number, sy: number, sz: number, px: number, py: number, pz = 0, tilt = 0) => k.put(new THREE.SphereGeometry(r, 20, 14), bronze, bx + px, 1.85 + py, bz + pz, [0, 0, tilt]).scale.set(sx, sy, sz);
			const bar = (r0: number, r1: number, l: number, px: number, py: number, pz: number, tilt: V3 = [0, 0, 0]) => k.put(new THREE.CylinderGeometry(r0, r1, l, 10), bronze, bx + px, 1.85 + py, bz + pz, tilt);
			part(0.5, 2.1, 0.98, 0.95, 0.1, 1.15); // barrel
			part(0.5, 1.15, 1.2, 1.02, -0.62, 1.25, 0, -0.2); // shoulders and hump
			part(0.45, 1.05, 1.05, 0.95, 0.85, 1.18); // rump
			part(0.34, 1.35, 1, 0.9, -1.25, 1.28, 0, 0.35); // neck
			part(0.25, 1.25, 1.05, 0.95, -1.65, 1.1, 0, 0.75); // head
			part(0.16, 1, 0.9, 1, -1.86, 0.88);
			for (const s of [-1, 1]) {
				bar(0.13, 0.075, 0.85, -0.68, 0.42, s * 0.26);
				bar(0.15, 0.075, 0.85, 0.98, 0.42, s * 0.26);
				for (const px of [-0.68, 0.98]) k.box(0.24, 0.1, 0.17, bronze, bx + px - 0.03, 1.85, bz + s * 0.26);
				// The Aubrac's lyre: out, then up.
				bar(0.045, 0.06, 0.34, -1.55, 1.4, s * 0.32, [s * 1.35, 0, 0]);
				bar(0.012, 0.045, 0.38, -1.6, 1.6, s * 0.5, [s * 0.25, 0, 0.15]);
			}
			bar(0.03, 0.045, 0.95, 1.36, 0.85, 0, [0, 0, 0.06]);
			part(0.08, 1, 1.5, 1, 1.38, 0.34);
		},
	},
	{
		id: 'rodez', name: 'Rodez', note: 'La cathédrale rose', hills: 0xffffff,
		build(k) {
			sides(k);
			const pink = k.stone(0xc98672), deep = k.stone(0xb26f5d), z = -66;
			// The west front: bare as a rampart, a rose window between two towers.
			k.box(13, 11.5, 30, pink, 5, 0, z - 15);
			k.gable(10, 4.4, 29, k.roof, 5, 11.5, z - 15.4);
			for (const s of [-1, 1]) { k.box(3.6, s < 0 ? 13 : 14.2, 3.8, deep, 5 + s * 4.9, 0, z + 0.6); k.box(4, 0.35, 4.2, pink, 5 + s * 4.9, s < 0 ? 13 : 14.2, z + 0.6); }
			k.put(new THREE.CircleGeometry(1.9, 28), k.glass, 5, 7.6, z + 0.06);
			k.put(new THREE.TorusGeometry(1.95, 0.2, 8, 28), deep, 5, 7.6, z + 0.08);
			for (let i = 0; i < 6; i++) k.box(0.1, 3.8, 0.1, pink, 5, 5.7, z + 0.1).rotation.z = (i * Math.PI) / 6;
			k.gable(5.6, 2.6, 0.5, pink, 5, 11.5, z - 0.2);
			// The great tower: square, then eight-sided between its turrets, flat on top, the Virgin over all. North of the nave: on the left.
			const x = -7.5, tz = z - 5;
			k.box(7, 9.6, 7, deep, x, 0, tz);
			k.box(7.5, 0.4, 7.5, pink, x, 9.5, tz);
			k.box(6.4, 4.4, 6.4, pink, x, 9.8, tz);
			for (const s of [-1, 0, 1]) k.arch(1.1, 3.3, k.glass, x + s * 1.9, 10.3, tz + 3.24);
			for (const s of [-1, 1]) for (const e of [-1, 1]) {
				k.put(new THREE.CylinderGeometry(0.62, 0.7, 9.4, 8), deep, x + s * 2.75, 16.6, tz + e * 2.75);
				k.spike(0.8, 2, pink, x + s * 2.75, 21.2, tz + e * 2.75, 8);
				k.box(0.9, 9.6, 0.9, pink, x + s * 3.4, 0, tz + e * 3.4);
			}
			k.put(new THREE.CylinderGeometry(2.6, 2.75, 4, 8), pink, x, 16.2, tz, [0, Math.PI / 8, 0]);
			k.put(new THREE.CylinderGeometry(3, 3, 0.35, 8), deep, x, 18.3, tz, [0, Math.PI / 8, 0]);
			k.put(new THREE.CylinderGeometry(2.35, 2.5, 3.4, 8), pink, x, 20.1, tz, [0, Math.PI / 8, 0]);
			k.put(new THREE.CylinderGeometry(2.85, 2.6, 0.5, 8), deep, x, 22, tz, [0, Math.PI / 8, 0]);
			k.arch(1.1, 3, k.glass, x, 14.7, tz + 2.58);
			k.arch(0.95, 2.6, k.glass, x, 18.8, tz + 2.36);
			k.put(new THREE.CylinderGeometry(0.55, 0.7, 1.3, 8), pink, x, 22.9, tz);
			const virgin = k.mat(0xe9dfca);
			k.put(new THREE.ConeGeometry(0.4, 1.6, 10), virgin, x, 24.3, tz);
			k.put(new THREE.SphereGeometry(0.2, 10, 8), virgin, x, 25.1, tz);
			for (const [row, rz] of [-36, -46, -55].entries()) for (let i = 0; i < 10; i++) {
				const hx = (i - 4.5) * 7.3 + (row % 2) * 3.4;
				// The square before the cathedral stays open.
				if (Math.abs(hx) > 15) k.house(hx, rz - noise(i) * 2, 6.9, 7, 4.6 + row * 0.7 + noise(i + row * 5) * 2.4, 0);
			}
			k.put(new THREE.PlaneGeometry(29, 44), k.mat(0xcdbba2), 0, 0.015, -42, [-Math.PI / 2, 0, 0]);
		},
	},
];

const WALLS: Record<PlaceId, number[]> = {
	espalion: [0xd6b996, 0xcfa78c, 0xe0cfb2], 'saint-come': [0xd8c6a4, 0xc6ac88, 0xe4d6bb], bozouls: [0xe0d2b0, 0xd2bd94, 0xc98f78],
	laguiole: [0x8f8882, 0xa39a90, 0xd9cfbd], rodez: [0xd9c2a4, 0xcf9f8a, 0xe2d3b8],
};

let pattern: THREE.Texture | null = null;
export function buildPlace(place: Place): THREE.Group {
	const roof = new THREE.MeshStandardMaterial({ color: place.id === 'laguiole' ? 0x7d7a73 : 0x59616b, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
	const kit = new Kit((pattern ??= masonry()), WALLS[place.id], roof);
	place.build(kit);
	return kit.bake();
}
