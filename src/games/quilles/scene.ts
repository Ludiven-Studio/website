// QUILLES DE HUIT — the light, the hills, the trees, the crowd and the gear in play; the fields come from ground.ts, the village from places.ts.
import * as THREE from 'three';
import { BONNE, SETS, ballGeometry, skittleGeometry } from './gear';
import { buildGround } from './ground';
import { BARRIER, GABARIT_D, GABARIT_L, LEFT, PIN_H, RIGHT, SPOTS, type Field, type Vec, type View } from './physics';
import { buildPlace, type Place } from './places';
import { CROWD, Person, REFEREE, type PoseId } from './people';
import { foliage, wear } from './stuff';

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

export interface Village {
	setPlace(place: Place): void;
	scene: THREE.Scene;
	gabarit: THREE.Group;
	quille: THREE.Object3D;
	boule: THREE.Object3D;
	referee: Person;
	/** The guide's arrow over the bonne. */
	pointer: THREE.Mesh;
	crowd: Person[];
	/** Players of the next fields: they keep to their own game. */
	neighbours: Person[];
	arc: { show(pts: Vec[] | null, color: number): void };
	draw(f: Field | null): void;
	/** Stands the skittles up again, `k` from 0 to 1. */
	rise(k: number): void;
	dust(at: Vec, power: number): void;
	update(dt: number): void;
}

export function buildVillage(): Village {
	const scene = new THREE.Scene();
	scene.fog = new THREE.Fog(0xc3d2d6, 45, 300);
	const std = (color: number | string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
	const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T => { o.position.set(x, y, z); scene.add(o); return o; };
	const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, cast = true) => {
		const b = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z);
		b.castShadow = cast;
		b.receiveShadow = true;
		return b;
	};

	// ---------- Light ----------
	scene.add(new THREE.HemisphereLight(0xdcecff, 0x8d8673, 1.15));
	const sun = add(new THREE.DirectionalLight(0xfff6e6, 2.75), 15, 22, MID_Z + 11);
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
		ridge(300, 26, [2, 5, 9], '#a9bcc8');
		ridge(338, 22, [3, 7, 11], '#9db2a6');
		const at = ridge(378, 20, [2, 6, 13], '#8da57a');
		for (let i = 0; i < 130; i++) {
			const x = noise(i * 7.7) * W, y = at(x) + 8 + noise(i) * 60;
			g.fillStyle = ['#64815a', '#718f64', '#5a7753'][i % 3];
			g.beginPath();
			g.ellipse(x, y, 7 + noise(i + 0.2) * 11, 5 + noise(i + 0.7) * 7, 0, 0, 7);
			g.fill();
		}
		ridge(446, 8, [4, 9], '#7d9a62');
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
	const xMid = (LEFT + RIGHT) / 2;
	scene.add(buildGround());

	// ---------- The place behind, built when first chosen ----------
	const built = new Map<string, THREE.Group>();
	const signFace = new THREE.MeshBasicMaterial({ toneMapped: false }), signBoard = add(new THREE.Group(), LEFT - 0.3, 0.35, BARRIER - 2);
	const face = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.7), signFace), tin = std(0x9aa1a6, { metalness: 0.5, roughness: 0.5 });
	face.position.set(0, 1.5, 0.03);
	signBoard.add(face);
	for (const [w, h, d, x, y] of [[2.1, 0.7, 0.04, 0, 1.5], [0.06, 2.2, 0.06, -0.7, 0.75], [0.06, 2.2, 0.06, 0.7, 0.75]]) {
		const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tin);
		m.position.set(x, y, y === 1.5 ? 0 : -0.05);
		m.castShadow = true;
		signBoard.add(m);
	}
	/** The sign at the entrance of a French town: black on white, red border. */
	const signMap = (name: string) => canvas(768, 256, (g) => {
		g.fillStyle = '#c8202b';
		g.fillRect(0, 0, 768, 256);
		g.fillStyle = '#ffffff';
		g.beginPath();
		g.roundRect(24, 24, 720, 208, 22);
		g.fill();
		g.fillStyle = '#111111';
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		let size = 132;
		do g.font = `700 ${(size -= 4)}px Arial, Helvetica, sans-serif`; while (g.measureText(name).width > 670);
		g.fillText(name, 384, 134);
	});
	const setPlace = (place: Place): void => {
		signFace.map?.dispose();
		signFace.map = signMap(place.name);
		signFace.needsUpdate = true;
		if (!built.has(place.id)) { const g = buildPlace(place); built.set(place.id, g); scene.add(g); }
		for (const [id, g] of built) g.visible = id === place.id;
		(back.material as THREE.MeshBasicMaterial).color.set(place.hills);
	};
	const bark = std(0x7a6a55), crowns: [number, number, number, number][] = [];
	[[-13, -7], [-14.5, 2], [-13.5, 11], [-15, 20], [13.5, -7], [14.5, 3], [13.8, 13], [15, 22], [-6, 32], [6, 33], [14, 30], [-15, 30]].forEach(([x, z], i) => {
		const s = 0.85 + noise(i) * 0.55;
		const t = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.25 * s, 3.4, 9), bark), x, 1.7, z);
		t.castShadow = true;
		for (let k = 0; k < 5; k++) crowns.push([x + Math.cos(k * 1.26) * (k ? 1.15 : 0) * s, 3.9 * s + (k ? 0 : 1) + noise(i + k) * 0.5, z + Math.sin(k * 1.26) * (k ? 1.15 : 0) * s, (1.25 + noise(i * 5 + k) * 0.45) * s]);
	});
	// A tall plane tree by the rail: its shade reaches the field, as at most grounds.
	const plane = add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 7, 12), bark), RIGHT + 8.3, 3.5, 7.5);
	plane.castShadow = true;
	for (let k = 0; k < 9; k++) crowns.push([RIGHT + 8 + Math.cos(k * 2.4) * (k ? 1.5 + k * 0.16 : 0), 7.6 + noise(k) * 1.6, 7.3 + Math.sin(k * 2.4) * (k ? 1.5 + k * 0.16 : 0), 1.25 + noise(k + 0.3) * 0.5]);
	const trees = foliage(crowns, 18);
	for (const o of trees.children) o.castShadow = true;
	scene.add(trees);
	// Bunting over the back of the field.
	const flags = [0x1f4e8c, 0xffd24a, 0xb3262e, 0xffffff].map((c) => std(c, { side: THREE.DoubleSide })), tri = new THREE.BufferGeometry();
	tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0], 3));
	tri.computeVertexNormals();
	for (let i = 0; i < 40; i++) {
		const k = i / 39, sag = Math.sin(k * Math.PI) * 0.9;
		add(new THREE.Mesh(tri, flags[i % 4]), xMid + (k - 0.5) * 19, 4.3 - sag, BARRIER - 1);
	}
	for (const x of [-9.5, 9.5]) box(0.09, 4.4, 0.09, bark, xMid + x, 2.2, BARRIER - 1);

	// ---------- People around ----------
	// By twos and threes along the rails.
	const neighbours: Person[] = [];
	const crowd = Array.from({ length: 14 }, (_, i) => {
		const p = new Person(CROWD[[0, 2, 4, 1, 2, 0, 3, 4, 0, 5, 2, 3, 4, 0][i]]), s = i % 2 ? 1 : -1, n = Math.floor(i / 2);
		add(p.group, s > 0 ? RIGHT + 7.6 + noise(i * 3) * 0.5 : LEFT - 7.6 - noise(i * 3) * 0.5, 0, [-2.6, -1.9, 1.4, 2.1, 2.9, 7.2, 8][n] + noise(i) * 0.25);
		p.group.rotation.y = (s > 0 ? Math.PI / 2 : -Math.PI / 2) + (noise(i + 0.5) - 0.5) * 0.7;
		p.go(i % 3 ? 'watch' : 'idle', 0.01);
		return p;
	});
	// The next fields are played on too.
	([[1, xMid + 5.4, 5.4, 0, 'ready'], [3, xMid + 7.5, -0.6, 2.2, 'watch'], [3, xMid - 6.6, 5.5, 0, 'ball'], [1, xMid - 5, 0.7, -2, 'idle']] as [number, number, number, number, PoseId][]).forEach(([who, x, z, turn, pose]) => {
		const p = new Person(CROWD[who]);
		add(p.group, x, 0, z);
		p.group.rotation.y = turn;
		p.go(pose, 0.01);
		neighbours.push(p);
	});
	const referee = new Person(REFEREE);
	referee.go('note', 0.01);
	const card = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.012), std(0xf7efd8));
	card.position.set(0.06, 0.04, -0.03);
	referee.gripL.add(card);
	scene.add(referee.group);

	// ---------- The gear ----------
	const beech = wear(std(0xdcc4a0, { vertexColors: true, roughness: 0.7 }), 'beech', 0xf0dcc0), pinGeo = skittleGeometry(SETS[0]), bonneGeo = skittleGeometry(BONNE);
	const pins = SPOTS.map((s) => {
		const m = add(new THREE.Mesh(s.n === 2 ? bonneGeo : pinGeo, beech), s.x, PIN_H / 2, s.z);
		m.castShadow = m.receiveShadow = true;
		return { n: s.n, m, x: s.x, z: s.z, from: new THREE.Vector3(), q: new THREE.Quaternion() };
	});
	// The played skittle has no paint, and darkens in the hands.
	const quille = add(new THREE.Mesh(skittleGeometry(), wear(std(0xb58a5c, { vertexColors: true, roughness: 0.6 }), 'beech', 0xc79a68)));
	quille.castShadow = true;
	const boule = add(new THREE.Mesh(ballGeometry(), wear(std(0x6f5340, { vertexColors: true, roughness: 0.75 }), 'walnut', 0xe8cdb4)));
	boule.castShadow = true;

	const gabarit = add(new THREE.Group()), iron = std(0x3f3d3b, { metalness: 0.4, roughness: 0.6 });
	for (const [w, d, x, z] of [[GABARIT_L, 0.04, 0, 0], [0.04, GABARIT_D, -GABARIT_L / 2, GABARIT_D / 2], [0.04, GABARIT_D, GABARIT_L / 2, GABARIT_D / 2]]) {
		const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), iron);
		b.position.set(x, 0.006, z);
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
		const m = add(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd8cfbd, transparent: true, opacity: 0, depthWrite: false })));
		m.visible = false;
		return { m, age: 9, v: new THREE.Vector3(), size: 0.1 };
	});
	let nextPuff = 0;

	const place = (o: THREE.Object3D, v: View) => {
		o.position.set(v.x, v.y, v.z);
		o.quaternion.set(v.q.x, v.q.y, v.q.z, v.q.w);
	};
	return {
		setPlace, scene, gabarit, quille, boule, referee, pointer, crowd, neighbours,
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
