// QUILLES DE HUIT — the village ground: beaten earth, chalk lines, straw bales, the crowd, and the Aubrac behind.
import * as THREE from 'three';
import { BACK, BALL_R, BARRIER, GABARIT_D, GABARIT_L, LEFT, PIN_H, PIN_R, RIGHT, SPOTS, type Field, type Vec, type View } from './physics';
import { CROWD, Person, REFEREE } from './people';

/** Same picture at each load. */
const noise = (n: number): number => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const MID_Z = 11;

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = w; cv.height = h;
	draw(cv.getContext('2d')!);
	const t = new THREE.CanvasTexture(cv);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}

const grain = (base: string, dark: string, light: string, size = 512) => canvas(size, size, (g) => {
	g.fillStyle = base;
	g.fillRect(0, 0, size, size);
	for (let i = 0; i < 5200; i++) {
		g.globalAlpha = 0.1 + noise(i) * 0.25;
		g.fillStyle = noise(i + 0.3) < 0.5 ? dark : light;
		const r = 0.6 + noise(i + 0.6) * 2.4;
		g.fillRect(noise(i * 1.7) * size, noise(i * 2.3) * size, r, r);
	}
	g.globalAlpha = 1;
});

/** Turned beech: flat foot, a waist, the rounded head the rules ask for. */
export function skittleGeometry(): THREE.LatheGeometry {
	const r = PIN_R, h = PIN_H;
	const pts: [number, number][] = [[0, 0], [r * 0.98, 0], [r, 0.02], [r, h * 0.5], [r * 0.94, h * 0.66], [r * 0.76, h * 0.76], [r * 0.7, h * 0.81], [r * 0.86, h * 0.87], [r * 0.9, h * 0.92], [r * 0.74, h * 0.97], [r * 0.4, h * 0.995], [0, h]];
	return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y - h / 2)), 24);
}

function woodMap(base: string, line: string): THREE.CanvasTexture {
	return canvas(128, 256, (g) => {
		g.fillStyle = base;
		g.fillRect(0, 0, 128, 256);
		g.strokeStyle = line;
		for (let i = 0; i < 46; i++) {
			g.globalAlpha = 0.12 + noise(i) * 0.3;
			g.lineWidth = 0.6 + noise(i + 0.5) * 1.6;
			const x = noise(i * 3.1) * 128;
			g.beginPath();
			g.moveTo(x, 0);
			g.bezierCurveTo(x + 6 * noise(i), 90, x - 6 * noise(i + 1), 170, x, 256);
			g.stroke();
		}
	});
}

export interface Village {
	scene: THREE.Scene;
	gabarit: THREE.Group;
	quille: THREE.Object3D;
	boule: THREE.Object3D;
	referee: Person;
	/** The guide's arrow over the bonne. */
	pointer: THREE.Mesh;
	crowd: Person[];
	arc: { show(pts: Vec[] | null, color: number): void };
	draw(f: Field | null): void;
	/** Stands the skittles up again, `k` from 0 to 1. */
	rise(k: number): void;
	dust(at: Vec, power: number): void;
	update(dt: number): void;
}

export function buildVillage(): Village {
	const scene = new THREE.Scene();
	scene.fog = new THREE.Fog(0xb9cfb0, 60, 320);
	const std = (color: number | string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
	const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T => { o.position.set(x, y, z); scene.add(o); return o; };
	const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, cast = true) => {
		const b = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z);
		b.castShadow = cast;
		b.receiveShadow = true;
		return b;
	};

	// ---------- Light ----------
	scene.add(new THREE.HemisphereLight(0xdcecff, 0x8a7a55, 1.35));
	const sun = add(new THREE.DirectionalLight(0xfff0d2, 2.7), 15, 22, MID_Z + 11);
	sun.target.position.set(0, 0, MID_Z - 1);
	scene.add(sun.target);
	sun.castShadow = true;
	sun.shadow.mapSize.set(2048, 2048);
	Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 4, far: 60 });
	sun.shadow.bias = -0.0004;
	sun.shadow.normalBias = 0.02;

	// ---------- Sky and hills ----------
	const sky = add(new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, map: canvas(16, 512, (g) => {
		const s = g.createLinearGradient(0, 0, 0, 300);
		s.addColorStop(0, '#3f86c9'); s.addColorStop(0.6, '#93c2e4'); s.addColorStop(0.86, '#dcebef');
		g.fillStyle = s;
		g.fillRect(0, 0, 16, 512);
	}) })), 0, 0, MID_Z);
	sky.renderOrder = -2;
	const W = 2048, H = 512;
	const hills = canvas(W, H, (g) => {
		// Clouds first, then ridge over ridge: the Aubrac's round, treeless tops, then pastures with hedges.
		for (let c = 0; c < 9; c++) for (let k = 0; k < 9; k++) {
			g.fillStyle = `rgba(255,255,255,${0.1 + noise(c * 9 + k) * 0.16})`;
			g.beginPath();
			g.ellipse(((c + noise(c)) * W) / 9 + (k - 4) * 15, 70 + noise(c + 0.4) * 110 - Math.sin((k / 8) * Math.PI) * 14, 22 + noise(k + c) * 26, 9 + noise(k * 3 + c) * 8, 0, 0, 7);
			g.fill();
		}
		const ridge = (y: number, amp: number, f: number[], color: string) => {
			g.fillStyle = color;
			g.beginPath();
			g.moveTo(0, H);
			const at = (x: number) => y - f.reduce((n, k, i) => n + (Math.sin((x / W) * Math.PI * 2 * k + y + i) * amp) / (i + 1), 0);
			for (let x = 0; x <= W; x += 8) g.lineTo(x, at(x));
			g.lineTo(W, H);
			g.fill();
			return at;
		};
		ridge(300, 26, [2, 5, 9], '#9db7c4');
		ridge(338, 22, [3, 7, 11], '#8fae8e');
		const at = ridge(378, 20, [2, 6, 13], '#7fa45f');
		for (let i = 0; i < 130; i++) {
			const x = noise(i * 7.7) * W, y = at(x) + 8 + noise(i) * 60;
			g.fillStyle = ['#4f7a3d', '#5f8c48', '#436b36'][i % 3];
			g.beginPath();
			g.ellipse(x, y, 7 + noise(i + 0.2) * 11, 5 + noise(i + 0.7) * 7, 0, 0, 7);
			g.fill();
		}
		ridge(446, 8, [4, 9], '#6f9a4c');
	});
	hills.wrapS = THREE.RepeatWrapping;
	hills.repeat.x = 2;
	const back = add(new THREE.Mesh(new THREE.CylinderGeometry(105, 105, 58, 64, 1, true), new THREE.MeshBasicMaterial({ map: hills, side: THREE.BackSide, transparent: true, fog: false })), 0, 21, MID_Z);
	back.renderOrder = -1;

	// ---------- Ground ----------
	const grass = grain('#7f9c50', '#64803c', '#9db868');
	grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
	grass.repeat.set(60, 60);
	const lawn = add(new THREE.Mesh(new THREE.CircleGeometry(108, 48), std(0xffffff, { map: grass, roughness: 1 })), 0, -0.02, MID_Z);
	lawn.rotation.x = -Math.PI / 2;
	lawn.receiveShadow = true;
	const earth = grain('#c69a66', '#a67b4a', '#dcb684');
	earth.wrapS = earth.wrapT = THREE.RepeatWrapping;
	const L = 30, zMid = BARRIER + L / 2, xMid = (LEFT + RIGHT) / 2;
	// Two fields side by side, as at a real meeting: ours and the neighbour's.
	earth.repeat.set(5, 9);
	for (const x of [xMid, xMid - 6.1, xMid + 6.1]) {
		const f = add(new THREE.Mesh(new THREE.PlaneGeometry(6, L), std(x === xMid ? 0xffffff : 0xeee2d2, { map: earth, roughness: 1 })), x, 0, zMid);
		f.rotation.x = -Math.PI / 2;
		f.receiveShadow = true;
	}
	const chalk = new THREE.MeshStandardMaterial({ color: 0xfbf8ef, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, transparent: true, opacity: 0.85 });
	const line = (w: number, d: number, x: number, z: number) => {
		const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), chalk), x, 0.004, z);
		m.rotation.x = -Math.PI / 2;
		m.receiveShadow = true;
	};
	for (const x of [LEFT, RIGHT]) line(0.06, L - 1.5, x, zMid + 0.75);
	for (const z of [BACK, 5, 10, 15, 20]) line(RIGHT - LEFT, 0.07, xMid, z);
	for (const z of [5, 10, 15, 20]) {
		const text = canvas(128, 64, (g) => { g.fillStyle = '#fffdf5'; g.font = '800 46px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(`${z} m`, 64, 48); });
		const m = add(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), new THREE.MeshBasicMaterial({ map: text, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -3 })), RIGHT - 0.5, 0.006, z + 0.3);
		m.rotation.x = -Math.PI / 2;
	}
	const steel = std(0x8b9298, { metalness: 0.7, roughness: 0.4 });
	for (const s of SPOTS) box(0.08, 0.004, 0.08, steel, s.x, 0.002, s.z, false);

	// ---------- Around the field ----------
	const plank = std(0xffffff, { map: woodMap('#a9764a', '#6e4526') });
	for (const x of [LEFT - 0.03, RIGHT + 0.03]) box(0.06, 0.25, 4.5, plank, x, 0.125, BARRIER + 2.25);
	const straw = grain('#dcb75c', '#a9822f', '#f4dd94', 256), bale = std(0xffffff, { map: straw, roughness: 1 });
	for (let i = -6; i < 8; i++) for (let r = 0; r < 2; r++) {
		const b = box(1.16, 0.5, 0.55, bale, xMid + (i - 0.5 + (r ? 0.5 : 0)) * 1.2, 0.25 + r * 0.5, BARRIER - 0.3);
		b.rotation.y = (noise(i * 3 + r) - 0.5) * 0.06;
	}
	const rail = std(0xb9bfc4, { metalness: 0.5, roughness: 0.5 });
	for (const x of [LEFT - 7, RIGHT + 7]) {
		for (const y of [0.55, 1]) box(0.05, 0.05, L, rail, x, y, zMid);
		for (let z = 0; z <= 10; z++) box(0.06, 1, 0.06, rail, x, 0.5, BARRIER + z * 3);
	}

	// ---------- The village: schist walls, steep grey roofs, a bell tower ----------
	const stone = (tint: string) => {
		const t = canvas(256, 256, (g) => {
			g.fillStyle = tint;
			g.fillRect(0, 0, 256, 256);
			for (let r = 0; r < 16; r++) for (let c = 0; c < 9; c++) {
				const n = noise(r * 9 + c);
				g.fillStyle = `rgba(${n < 0.5 ? '60,48,38' : '255,244,224'},${0.08 + n * 0.16})`;
				g.fillRect(c * 30 - (r % 2) * 14 + 1, r * 16 + 1, 27, 14);
			}
		});
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		t.repeat.set(2, 2);
		return std(0xffffff, { map: t, roughness: 1 });
	};
	const walls = [stone('#b8a488'), stone('#a89378'), stone('#c9b698')], slate = std(0x59616b, { roughness: 0.75, flatShading: true });
	const shutter = [std(0x6d8da3), std(0x8b3a34), std(0x55744f)], glass = std(0x2d3640, { roughness: 0.3 });
	const house = (x: number, z: number, w: number, d: number, h: number, turn: number, i: number) => {
		const g = add(new THREE.Group(), x, 0, z);
		g.rotation.y = turn;
		const part = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => {
			const o = new THREE.Mesh(geo, m);
			o.position.set(px, py, pz);
			g.add(o);
			return o;
		};
		part(new THREE.BoxGeometry(w, h, d), walls[i % 3], 0, h / 2, 0);
		const top = w * 0.5, roof = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.3, 0), new THREE.Vector2(0, top), new THREE.Vector2(w / 2 + 0.3, 0)]);
		part(new THREE.ExtrudeGeometry(roof, { depth: d + 0.5, bevelEnabled: false }), slate, 0, h, -d / 2 - 0.25);
		part(new THREE.BoxGeometry(0.5, 1.3, 0.5), walls[(i + 1) % 3], w * 0.22, h + top * 0.85, d * 0.2);
		for (let f = 0; f < Math.floor(h / 2.6); f++) for (const wx of [-w * 0.25, w * 0.25]) {
			if (f === 0 && wx < 0) { part(new THREE.BoxGeometry(0.95, 2, 0.08), shutter[(i + 1) % 3], wx, 1, d / 2); continue; }
			part(new THREE.BoxGeometry(0.75, 1.1, 0.06), glass, wx, 1.6 + f * 2.6, d / 2);
			for (const s of [-1, 1]) part(new THREE.BoxGeometry(0.36, 1.15, 0.07), shutter[i % 3], wx + s * 0.58, 1.6 + f * 2.6, d / 2 + 0.03);
		}
	};
	[[-17, -14, 7, 7, 5.4, 0.2], [-9, -19, 6.4, 7, 7.4, 0.05], [9.5, -19, 7, 8, 5.6, -0.1], [17.5, -14, 6, 7, 7.6, -0.35], [25, -6, 7, 8, 5.2, -0.8], [-25, -5, 7, 7, 5.6, 0.9], [-29, 9, 7, 8, 5.2, 1.4], [29, 9, 7, 8, 7.2, -1.5]].forEach(([x, z, w, d, h, t], i) => house(x, z, w, d, h, t, i));
	box(4.4, 13, 4.4, walls[1], 0.6, 6.5, -24, false);
	const spire = add(new THREE.Mesh(new THREE.ConeGeometry(3.5, 7.5, 4), slate), 0.6, 16.7, -24);
	spire.rotation.y = Math.PI / 4;
	box(1, 2, 4.6, glass, 0.6, 10.6, -24, false);
	const leaf = [std(0x5f8f3e, { flatShading: true }), std(0x4c7a35, { flatShading: true }), std(0x76a34a, { flatShading: true })], bark = std(0x6b5440);
	const blob = new THREE.IcosahedronGeometry(1, 1);
	[[-13, -7], [-14.5, 2], [-13.5, 11], [-15, 20], [13.5, -7], [14.5, 3], [13.8, 13], [15, 22], [-6, 32], [6, 33], [14, 30], [-15, 30]].forEach(([x, z], i) => {
		const s = 1 + noise(i) * 0.35;
		const t = add(new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.26 * s, 3, 9), bark), x, 1.5, z);
		t.castShadow = true;
		for (let k = 0; k < 5; k++) {
			const b = add(new THREE.Mesh(blob, leaf[(i + k) % 3]), x + Math.cos(k * 1.26) * (k ? 1.1 : 0) * s, 3.9 * s + (k ? 0 : 0.9) + noise(i + k) * 0.5, z + Math.sin(k * 1.26) * (k ? 1.1 : 0) * s);
			b.scale.setScalar((1.25 + noise(i * 5 + k) * 0.45) * s);
			b.castShadow = true;
		}
	});
	// Bunting over the back of the field.
	const flags = [0x1f4e8c, 0xffd24a, 0xb3262e, 0xffffff].map((c) => std(c, { side: THREE.DoubleSide })), tri = new THREE.BufferGeometry();
	tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0], 3));
	tri.computeVertexNormals();
	for (let i = 0; i < 40; i++) {
		const k = i / 39, sag = Math.sin(((k * 2) % 1) * Math.PI) * 0.6;
		add(new THREE.Mesh(tri, flags[i % 4]), xMid + (k - 0.5) * 19, 3.5 - sag, BARRIER - 1);
	}
	for (const x of [-9.5, 0, 9.5]) box(0.09, 3.6, 0.09, plank, xMid + x, 1.8, BARRIER - 1);

	// ---------- People around ----------
	const crowd = Array.from({ length: 14 }, (_, i) => {
		const p = new Person(CROWD[(i * 5 + (i > 6 ? 2 : 0)) % CROWD.length]), s = i % 2 ? 1 : -1, n = Math.floor(i / 2);
		add(p.group, s > 0 ? RIGHT + 7.6 : LEFT - 7.6, 0, -2.6 + n * 2.3 + noise(i) * 0.9);
		p.group.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
		p.go(i % 3 ? 'watch' : 'idle', 0.01);
		return p;
	});
	const referee = new Person(REFEREE);
	referee.go('note', 0.01);
	const card = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.012), std(0xf7efd8));
	card.position.set(0.06, 0.04, -0.03);
	referee.gripL.add(card);
	scene.add(referee.group);

	// ---------- The gear ----------
	const pinGeo = skittleGeometry(), beech = std(0xffffff, { map: woodMap('#e9c795', '#a9783f'), roughness: 0.55 });
	const key = std(0xffffff, { map: woodMap('#f0b67a', '#a65a2a'), roughness: 0.5 }), band = std(0xc2272d, { roughness: 0.6 });
	const pins = SPOTS.map((s) => {
		const m = add(new THREE.Mesh(pinGeo, s.n === 2 ? key : beech), s.x, PIN_H / 2, s.z);
		m.castShadow = m.receiveShadow = true;
		if (s.n === 2) {
			// The bonne wears a red ring, so a beginner knows it; the real one is like the others.
			const ring = new THREE.Mesh(new THREE.CylinderGeometry(PIN_R * 1.06, PIN_R * 1.06, 0.07, 24, 1, true), band);
			ring.position.y = 0.05;
			m.add(ring);
		}
		return { n: s.n, m, x: s.x, z: s.z, from: new THREE.Vector3(), q: new THREE.Quaternion() };
	});
	const quille = add(new THREE.Mesh(pinGeo, std(0xffffff, { map: woodMap('#c98a4b', '#6f3d18'), roughness: 0.5 })));
	quille.castShadow = true;
	const boule = add(new THREE.Group());
	const walnut = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 32, 24), std(0xffffff, { map: woodMap('#7a4b2c', '#3a2012'), roughness: 0.4 }));
	walnut.castShadow = true;
	boule.add(walnut);
	// The hand hole and its grip.
	const hole = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.075, 6, 12), std(0x1b0f08));
	hole.position.y = BALL_R - 0.016;
	hole.rotation.z = Math.PI / 2;
	boule.add(hole);

	const gabarit = add(new THREE.Group()), iron = std(0xe7e2d4, { metalness: 0.3, roughness: 0.5 });
	for (const [w, d, x, z] of [[GABARIT_L, 0.04, 0, 0], [0.04, GABARIT_D, -GABARIT_L / 2, GABARIT_D / 2], [0.04, GABARIT_D, GABARIT_L / 2, GABARIT_D / 2]]) {
		const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), iron);
		b.position.set(x, 0.018, z);
		b.castShadow = true;
		gabarit.add(b);
	}

	const pointer = add(new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 20), new THREE.MeshBasicMaterial({ color: 0xffd83d })));
	pointer.rotation.x = Math.PI;
	pointer.visible = false;

	// ---------- Aim and dust ----------
	const DOTS = 30, dot = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthTest: true }), DOTS);
	dot.frustumCulled = false;
	dot.visible = false;
	scene.add(dot);
	const halo = add(new THREE.Mesh(new THREE.RingGeometry(0.17, 0.23, 36), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })));
	halo.rotation.x = -Math.PI / 2;
	halo.visible = false;
	const mtx = new THREE.Matrix4();
	const puffs = Array.from({ length: 26 }, () => {
		const m = add(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd9bb8d, transparent: true, opacity: 0, depthWrite: false })));
		m.visible = false;
		return { m, age: 9, v: new THREE.Vector3(), size: 0.1 };
	});
	let nextPuff = 0;

	const place = (o: THREE.Object3D, v: View) => {
		o.position.set(v.x, v.y, v.z);
		o.quaternion.set(v.q.x, v.q.y, v.q.z, v.q.w);
	};
	return {
		scene, gabarit, quille, boule, referee, pointer, crowd,
		arc: {
			show(pts, color) {
				dot.visible = halo.visible = !!pts;
				if (!pts) return;
				(dot.material as THREE.MeshBasicMaterial).color.set(color);
				(halo.material as THREE.MeshBasicMaterial).color.set(color);
				for (let i = 0; i < DOTS; i++) {
					const f = ((i + 1) / DOTS) * (pts.length - 1), a = pts[Math.floor(f)], b = pts[Math.min(pts.length - 1, Math.floor(f) + 1)], k = f - Math.floor(f);
					const s = 0.55 + (i / DOTS) * 0.9;
					dot.setMatrixAt(i, mtx.makeScale(s, s, s).setPosition(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k));
				}
				dot.instanceMatrix.needsUpdate = true;
				const end = pts[pts.length - 1];
				halo.position.set(end.x, 0.012, end.z);
			},
		},
		draw(f) {
			if (!f) return;
			const v = f.views();
			for (const p of v.pins) place(pins.find((x) => x.n === p.n)!.m, p);
			if (v.quille) place(quille, v.quille);
			if (v.boule) place(boule, v.boule);
		},
		rise(k) {
			for (const p of pins) {
				if (k === 0) { p.from.copy(p.m.position); p.q.copy(p.m.quaternion); continue; }
				const e = k * k * (3 - 2 * k);
				p.m.position.set(p.from.x + (p.x - p.from.x) * e, p.from.y + (PIN_H / 2 - p.from.y) * e + Math.sin(e * Math.PI) * (p.q.w > 0.99 ? 0 : 0.35), p.from.z + (p.z - p.from.z) * e);
				p.m.quaternion.copy(p.q).slerp(new THREE.Quaternion(), e);
			}
		},
		dust(at, power) {
			for (let i = 0; i < 5; i++) {
				const p = puffs[nextPuff++ % puffs.length], a = noise(nextPuff) * 6.3;
				p.age = 0;
				p.size = 0.05 + Math.min(0.14, power * 0.02);
				p.m.visible = true;
				p.m.position.set(at.x, 0.05, at.z);
				p.v.set(Math.cos(a) * 0.7, 0.5 + noise(nextPuff + 0.5) * 0.5, Math.sin(a) * 0.7);
			}
		},
		update(dt) {
			for (const p of puffs) {
				if (!p.m.visible) continue;
				p.age += dt;
				p.m.position.addScaledVector(p.v, dt);
				p.v.multiplyScalar(1 - 2.2 * dt);
				p.m.scale.setScalar(p.size * (1 + p.age * 4));
				(p.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.45 * (1 - p.age / 0.9));
				if (p.age > 0.9) p.m.visible = false;
			}
		},
	};
}
