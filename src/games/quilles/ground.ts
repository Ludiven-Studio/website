/**
 * QUILLES DE HUIT — three fields side by side, after photos of real meetings: fine grey gravel worn by the game, dusty
 * chalk, rough boards between the fields, old railway sleepers behind, and the bags nobody puts away.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SETS, ballGeometry, skittleGeometry } from './gear';
import { BACK, BALL_R, BARRIER, LEFT, PIN_H, PIN_R, RIGHT, SPOTS } from './physics';
import { wear } from './stuff';

const noise = (n: number): number => { const s = Math.sin(n * 91.7 + 4.3) * 43758.5453; return s - Math.floor(s); };
const WIDTH = RIGHT - LEFT, MID = (LEFT + RIGHT) / 2, LONG = 30, SIDE = 7, FULL = WIDTH + 2 * SIDE + 1.6, MID_Z = BARRIER + LONG / 2;
/** How far each field is shifted from ours. */
const FIELDS = [0, -WIDTH, WIDTH];

function draw(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = w; cv.height = h;
	paint(cv.getContext('2d')!);
	const t = new THREE.CanvasTexture(cv);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}

/** What the game leaves on the gravel: dust beaten out round each skittle, the groove of the balls, footprints on the lines. */
function wornMap(): THREE.CanvasTexture {
	const W = 1024, H = Math.round((W * LONG) / FULL), k = W / FULL;
	return draw(W, H, (g) => {
		const spot = (x: number, z: number, rx: number, rz: number, rgb: string, a: number) => {
			g.save();
			g.translate((x - MID + FULL / 2) * k, (z - BARRIER) * k);
			g.scale(rx * k, rz * k);
			const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
			s.addColorStop(0, `rgba(${rgb},${a})`);
			s.addColorStop(0.55, `rgba(${rgb},${a * 0.6})`);
			s.addColorStop(1, `rgba(${rgb},0)`);
			g.fillStyle = s;
			g.fillRect(-1, -1, 2, 2);
			g.restore();
		};
		const PALE = '232,222,200', DARK = '104,92,76';
		for (let i = 0; i < 130; i++) spot(MID + (noise(i) - 0.5) * FULL, BARRIER + noise(i + 0.37) * LONG, 0.5 + noise(i + 0.7) * 1.9, 0.5 + noise(i + 0.9) * 1.6, i % 2 ? PALE : DARK, 0.1 + noise(i * 1.3) * 0.1);
		FIELDS.forEach((dx, f) => {
			// The « rigole », worn by the balls in front of the outer row, then on through the skittles.
			for (let i = 0; i < 26; i++) spot(-0.9 + dx + (noise(i + f) - 0.5) * 0.5, 2.3 - i * 0.2, 0.24 + noise(i * 3 + f) * 0.2, 0.34, DARK, 0.15);
			SPOTS.forEach((s, i) => {
				spot(s.x + dx, s.z, 0.42 + noise(i + f) * 0.2, 0.36 + noise(i * 2 + f) * 0.2, PALE, 0.75);
				for (let j = 0; j < 9; j++) spot(s.x + dx + (noise(i * 9 + j + f) - 0.5) * 1.1, s.z + (noise(i * 7 + j * 3 + f) - 0.5) * 1.1, 0.03 + noise(j + i) * 0.05, 0.08 + noise(j * 5 + i) * 0.12, j % 3 ? DARK : PALE, 0.2);
			});
			for (const z of [1.5, 5, 10, 15, 20]) for (let j = 0; j < 26; j++) spot(MID + dx + (noise(j + z) - 0.5) * 2.6, z + 0.35 + noise(j * 3 + z) * 0.9, 0.04 + noise(j) * 0.03, 0.09 + noise(j * 7) * 0.07, j % 2 ? DARK : PALE, 0.2);
		});
	});
}

/** Chalk laid by hand on gravel: grains at the edges, gaps where people walk. */
const chalkMap = () => draw(1024, 32, (g) => {
	g.fillStyle = '#f7f4ea';
	for (let i = 0; i < 5200; i++) {
		const x = noise(i) * 1024, off = (noise(i * 1.7) + noise(i * 2.9) + noise(i * 3.7)) / 1.5 - 1, thin = 0.5 + 0.5 * Math.sin((x / 1024) * Math.PI * 6 + Math.sin((x / 1024) * Math.PI * 10) * 2);
		g.globalAlpha = 0.35 + noise(i * 4.1) * 0.6 * (0.45 + thin * 0.55);
		g.fillRect(x, 16 + off * 15, 2 + noise(i * 5.3) * 5, 1.5 + noise(i * 6.1) * 2.5);
	}
});

const banner = (words: string, ground: string, ink: string) => draw(1024, 256, (g) => {
	g.fillStyle = ground;
	g.fillRect(0, 0, 1024, 256);
	g.fillStyle = ink;
	g.fillRect(0, 14, 1024, 8);
	g.fillRect(0, 234, 1024, 8);
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	let size = 124;
	do g.font = `800 ${(size -= 4)}px system-ui, sans-serif`; while (g.measureText(words).width > 940);
	g.fillText(words, 512, 132);
});

export function buildGround(): THREE.Group {
	const all = new THREE.Group();
	const std = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...o });
	const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = false) => {
		const o = new THREE.Mesh(geo, m);
		o.position.set(x, y, z);
		o.castShadow = cast;
		o.receiveShadow = true;
		all.add(o);
		return o;
	};
	const flat = (w: number, d: number, tileX = 1, tileZ = 1) => {
		const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.getAttribute('uv');
		for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tileX, uv.getY(i) * tileZ);
		return g;
	};
	const box = (w: number, h: number, d: number, x: number, y: number, z: number, uv?: (x: number, y: number, z: number) => [number, number]) => {
		const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), at = g.getAttribute('position'), map = g.getAttribute('uv');
		if (uv) for (let i = 0; i < at.count; i++) map.setXY(i, ...uv(at.getX(i), at.getY(i), at.getZ(i)));
		return g;
	};

	// ---------- Gravel ----------
	add(flat(FULL, LONG, FULL / 2, LONG / 2), wear(std(0xc2baa8, { roughness: 1 }), 'gravel', 0xded2ba), MID, 0, MID_Z);
	add(flat(FULL, LONG), std(0xffffff, { map: wornMap(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), MID, 0.001, MID_Z);
	const chalk = std(0xffffff, { map: chalkMap(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), lines: THREE.BufferGeometry[] = [];
	chalk.map!.wrapS = THREE.RepeatWrapping;
	for (const dx of FIELDS) for (const z of [BACK, 5, 10, 15, 20]) lines.push(flat(WIDTH, 0.06, 1.5).translate(MID + dx, 0, z));
	for (const x of [LEFT - WIDTH, LEFT, RIGHT, RIGHT + WIDTH]) lines.push(flat(LONG - 1.5, 0.055, 7).rotateY(Math.PI / 2).translate(x, 0, MID_Z + 0.75));
	add(mergeGeometries(lines)!, chalk, 0, 0.003, 0);
	for (const z of [5, 10, 15, 20]) {
		const text = draw(128, 64, (g) => { g.fillStyle = '#fffdf5'; g.font = '800 46px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(`${z} m`, 64, 48); });
		add(flat(0.7, 0.35), new THREE.MeshBasicMaterial({ map: text, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), RIGHT - 0.5, 0.004, z + 0.3);
	}
	add(mergeGeometries(FIELDS.flatMap((dx) => SPOTS.map((s) => box(0.08, 0.004, 0.08, s.x + dx, 0.002, s.z))))!, std(0x6f6a63, { metalness: 0.5, roughness: 0.6 }));

	// ---------- Boards between the fields, sleepers behind ----------
	const edges = [LEFT - WIDTH - 0.03, LEFT - 0.03, RIGHT + 0.03, RIGHT + WIDTH + 0.03], boards: THREE.BufferGeometry[] = [], irons: THREE.BufferGeometry[] = [];
	edges.forEach((x, e) => {
		for (const k of [0, 1]) {
			const from = noise(e * 2 + k);
			boards.push(box(0.05, 0.25, 2.24, x, 0.125, BARRIER + 1.125 + k * 2.25, (_, y, z) => [z * 0.7 + from, y * 0.9 + from]));
			for (const z of [0.35, 1.9]) for (const s of [-1, 1]) irons.push(box(0.008, 0.29, 0.038, x + s * 0.03, 0.145, BARRIER + k * 2.25 + z), box(0.014, 0.02, 0.02, x + s * 0.032, 0.2, BARRIER + k * 2.25 + z), box(0.014, 0.02, 0.02, x + s * 0.032, 0.09, BARRIER + k * 2.25 + z));
		}
	});
	add(mergeGeometries(boards)!, wear(std(0xa9835a), 'pine', 0xd9b48c), 0, 0, 0, true);
	add(mergeGeometries(irons)!, std(0xa7abad, { metalness: 0.5, roughness: 0.55 }));
	const sleepers: THREE.BufferGeometry[] = [], count = Math.ceil(FULL / 0.25);
	for (let i = 0; i < count; i++) {
		const x = MID - FULL / 2 + (i + 0.5) * 0.25, h = 0.96 + noise(i) * 0.1, d = 0.16 + noise(i + 0.5) * 0.03, shift = Math.floor(noise(i * 3) * 7);
		sleepers.push(box(0.251, h, d, x, h / 2, BARRIER - d / 2, (px, y, z) => [(px - x + 0.125) / 1.75 + (z > BARRIER - 0.01 ? 0 : 0.02) + shift / 7, y / 1.75 + noise(i * 5)]));
	}
	add(mergeGeometries(sleepers)!, wear(std(0x5d544b), 'sleepers', 0xe6dccf), 0, 0, 0, true);

	// ---------- Rails and banners ----------
	const rail: THREE.BufferGeometry[] = [], cloth: [string, string, string][] = [['Quilles de huit', '#f4f1e6', '#1f4e8c'], ['Aveyron', '#b3262e', '#ffd24a'], ['Sport d’ici', '#1f4e8c', '#f4f1e6']];
	for (const s of [-1, 1]) {
		const x = MID + s * (WIDTH / 2 + SIDE);
		for (const y of [0.55, 1]) rail.push(box(0.05, 0.05, LONG, x, y, MID_Z));
		for (let z = 0; z <= 10; z++) rail.push(box(0.06, 1, 0.06, x, 0.5, BARRIER + z * 3));
		cloth.forEach(([words, ground, ink], i) => {
			const b = add(new THREE.PlaneGeometry(2.8, 0.7), std(0xffffff, { map: banner(words, ground, ink), side: THREE.DoubleSide }), x - s * 0.04, 0.56, -2.3 + ((i + (s > 0 ? 1 : 0)) % 3) * 3);
			b.rotation.y = (-s * Math.PI) / 2;
		});
	}
	add(mergeGeometries(rail)!, std(0xb9bfc4, { metalness: 0.5, roughness: 0.5 }), 0, 0, 0, true);

	// ---------- The next fields' skittles, some down, and what lies about ----------
	const wood = (tint: number) => wear(std(0xcfb48e, { vertexColors: true, roughness: 0.7 }), 'beech', tint), lying = new THREE.Matrix4();
	FIELDS.slice(1).forEach((dx, f) => {
		const down = f ? [7, 5] : [8, 4, 3], geo = skittleGeometry(SETS[f + 1]);
		add(mergeGeometries(SPOTS.map((s) => (down.includes(s.n)
			? geo.clone().applyMatrix4(lying.makeRotationZ(Math.PI / 2)).rotateY(noise(s.n + f) * 6).translate(s.x + dx - 0.25, PIN_R, s.z - 0.3)
			: geo.clone().translate(s.x + dx, PIN_H / 2, s.z))))!, wood(0xead6b8), 0, 0, 0, true);
	});
	const played = skittleGeometry(), walnut = wear(std(0x6f5340, { vertexColors: true, roughness: 0.8 }), 'walnut', 0xe0c8b0);
	// Two skittles crossed and a pair of balls, out of the way behind the last board on each side.
	const spares: THREE.BufferGeometry[] = [], balls: THREE.BufferGeometry[] = [];
	for (const [x, z, turn] of [[RIGHT + 0.5, 2.4, 0.5], [LEFT - 0.55, 3.1, 2.2]]) {
		spares.push(played.clone().rotateZ(Math.PI / 2).rotateY(turn).translate(x, PIN_R, z), played.clone().rotateZ(Math.PI / 2 - 0.11).rotateY(turn + 1).translate(x + 0.05, PIN_R * 2.4, z + 0.05));
		balls.push(ballGeometry(40, 30).rotateX(0.7).rotateZ(0.5).translate(x + 0.45, BALL_R, z + 0.3), ballGeometry(40, 30).rotateX(-0.4).rotateY(2).rotateZ(-0.9).translate(x + 0.34, BALL_R, z - 0.12));
	}
	add(mergeGeometries(spares)!, wood(0xd3ac7c), 0, 0, 0, true);
	add(mergeGeometries(balls)!, walnut, 0, 0, 0, true);
	// Sports bags, half empty.
	([[RIGHT + 0.42, 1.2, 0x24324f, 0.2], [LEFT - 0.45, 1.7, 0xa8222b, -0.3], [RIGHT + 5.5, 2.6, 0x3c3f44, 1.2]] as const).forEach(([x, z, color, turn]) => {
		const half: [number, number][] = [[0, 0.25], [0.1, 0.245], [0.122, 0.22], [0.13, 0.14], [0.128, 0.05]];
		const g = new THREE.LatheGeometry([...half.map(([r, y]) => new THREE.Vector2(r, -y)), ...half.reverse().map(([r, y]) => new THREE.Vector2(r, y))], 20).rotateX(Math.PI / 2), at = g.getAttribute('position');
		// It sinks in the middle and lies flat on the ground.
		for (let i = 0; i < at.count; i++) { const y = at.getY(i), z = at.getZ(i); at.setY(i, Math.max(-0.085, y * (y > 0 ? 0.72 + z * z * 3 : 0.9) + Math.sin(z * 24 + at.getX(i) * 9) * 0.008)); }
		g.computeVertexNormals();
		const strap = new THREE.TorusGeometry(0.11, 0.009, 6, 16, Math.PI).rotateY(Math.PI / 2).translate(0.02, 0.05, 0);
		add(mergeGeometries([g, strap])!, std(color, { roughness: 0.85 }), x, 0.085, z, true).rotation.y = turn;
	});
	return all;
}
