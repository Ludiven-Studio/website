/**
 * QUILLES DE HUIT — the people, built from simple shapes. A body is only a handful of points (pelvis, lean, hands, feet):
 * elbows and knees are solved from them, so a pose is a short line and any two poses blend into a clean move.
 * A person faces -z, with +x on their right. Each starts in simple shapes and takes its realistic body (body.ts) once loaded.
 */
import * as THREE from 'three';
import { Body, loadBody } from './body';

export interface Look {
	name: string; club: string; skin: number; hair: number; shirt: string; stripe: string; trousers: number;
	hat?: 'beret' | 'cap'; hatColor?: number; long?: boolean; moustache?: boolean; grey?: boolean; girth?: number; height?: number;
	/** The realistic body, in public/prototypes/quilles-de-huit/people. */
	file: string;
}
type P3 = [number, number, number];
export interface Pose { hips: P3; lean: number; twist: number; handL: P3; handR: P3; footL: P3; footR: P3; look: number }

export const PLAYERS: Look[] = [
	{ file: 'firmin', name: 'Firmin', club: 'Les Bérets du Lévézou', skin: 0xe0a882, hair: 0x8d8d8d, shirt: '#1f4e8c', stripe: '#f4f1e6', trousers: 0x1b2436, moustache: true, girth: 1.18 },
	{ file: 'maelle', name: 'Maëlle', club: 'Les Lentilles de l’Aubrac', skin: 0xf0c19c, hair: 0x8a3f1d, shirt: '#b3262e', stripe: '#ffd24a', trousers: 0x23252b, long: true, girth: 0.88, height: 0.96 },
	{ file: 'bastien', name: 'Bastien', club: 'Le Quillou Ruthénois', skin: 0xc98a62, hair: 0x2a1c14, shirt: '#e8b21c', stripe: '#7d1420', trousers: 0x7d1420, girth: 1.02, height: 1.04 },
	{ file: 'odette', name: 'Odette', club: 'Les Dames du Lot', skin: 0xefc6a6, hair: 0xd9d6cf, shirt: '#2f7d4f', stripe: '#ffffff', trousers: 0x1d2a26, long: true, girth: 1.05, height: 0.94 },
];
export const REFEREE: Look = { file: 'arbitre', name: "L'arbitre", club: '', skin: 0xd9a27c, hair: 0x3a2a1e, shirt: '#f3f3f3', stripe: '#111111', trousers: 0x1e2230, hat: 'cap', hatColor: 0x1e2230 };
export const CROWD: Look[] = [
	{ file: 'public-1', name: '', club: '', skin: 0xe3b08c, hair: 0x4b3524, shirt: '#7a8f5a', stripe: '#7a8f5a', trousers: 0x4a4038, hat: 'beret', hatColor: 0x33251c, moustache: true },
	{ file: 'public-2', name: '', club: '', skin: 0xf2c9a8, hair: 0xc99a3f, shirt: '#d98a4e', stripe: '#d98a4e', trousers: 0x5d6b82, long: true, girth: 0.9 },
	{ file: 'public-3', name: '', club: '', skin: 0xa86d48, hair: 0x1b1512, shirt: '#4f9bb0', stripe: '#4f9bb0', trousers: 0x2f3440 },
	{ file: 'public-4', name: '', club: '', skin: 0xecbd99, hair: 0xe5e2dc, shirt: '#8c6fa8', stripe: '#8c6fa8', trousers: 0x6a5c50, long: true, height: 0.92 },
	{ file: 'public-5', name: '', club: '', skin: 0xd8a07a, hair: 0x5a3b22, shirt: '#c9c2a8', stripe: '#c9c2a8', trousers: 0x37414f, hat: 'cap', hatColor: 0x9c3b32, girth: 1.15 },
	{ file: 'public-3', name: '', club: '', skin: 0xf0c5a2, hair: 0x7a4a26, shirt: '#e06b7a', stripe: '#e06b7a', trousers: 0x3c4a66, height: 0.72, girth: 0.8 },
];

const FEET: Pick<Pose, 'footL' | 'footR'> = { footL: [-0.14, 0, 0], footR: [0.14, 0, 0.05] };
export const POSES = {
	idle: { hips: [0, 0.93, 0], lean: 0.03, twist: 0, handL: [-0.32, 0.82, -0.04], handR: [0.32, 0.82, -0.04], ...FEET, look: 0 },
	/** The skittle held flat in the left hand, across the path of the ball; the ball hangs in the right. */
	ready: { hips: [0, 0.88, 0], lean: 0.24, twist: -0.1, handL: [-0.27, 0.8, -0.5], handR: [0.25, 0.72, -0.05], footL: [-0.15, 0, -0.3], footR: [0.17, 0, 0.3], look: 0 },
	back: { hips: [0.02, 0.86, 0.1], lean: 0.34, twist: -0.55, handL: [-0.27, 0.8, -0.5], handR: [0.33, 0.95, 0.68], footL: [-0.15, 0, -0.3], footR: [0.17, 0, 0.34], look: 0 },
	strike: { hips: [0, 0.79, -0.14], lean: 0.38, twist: 0.14, handL: [-0.27, 0.8, -0.5], handR: [0.1, 0.9, -0.34], footL: [-0.15, 0, -0.34], footR: [0.15, 0.06, 0.46], look: 0 },
	after: { hips: [0, 0.9, -0.12], lean: 0.1, twist: 0.3, handL: [-0.42, 0.95, -0.25], handR: [0.1, 1.32, -0.55], footL: [-0.15, 0, -0.3], footR: [0.17, 0.06, 0.32], look: 0 },
	ball: { hips: [0, 0.86, 0], lean: 0.3, twist: -0.1, handL: [-0.2, 0.72, -0.42], handR: [0.18, 0.7, -0.3], footL: [-0.15, 0, -0.3], footR: [0.17, 0, 0.3], look: 0 },
	ballBack: { hips: [0.02, 0.78, 0.08], lean: 0.5, twist: -0.5, handL: [-0.38, 0.75, -0.35], handR: [0.33, 0.9, 0.66], footL: [-0.15, 0, -0.34], footR: [0.17, 0, 0.4], look: 0 },
	/** The ball leaves low, the free arm wide; then the back leg flies up, as on every photo of a throw. */
	ballGo: { hips: [0, 0.68, -0.1], lean: 0.74, twist: 0.12, handL: [-0.66, 0.92, 0], handR: [0.16, 0.5, -0.5], footL: [-0.15, 0, -0.36], footR: [0.16, 0.14, 0.62], look: -0.3 },
	ballAfter: { hips: [-0.04, 0.84, -0.18], lean: 0.5, twist: 0.25, handL: [-0.68, 1.12, 0.05], handR: [0.12, 1.1, -0.66], footL: [-0.13, 0, -0.34], footR: [0.02, 0.4, 0.6], look: -0.15 },
	joy: { hips: [0, 0.97, 0], lean: -0.08, twist: 0, handL: [-0.38, 1.88, -0.1], handR: [0.38, 1.9, -0.1], ...FEET, look: 0.15 },
	sad: { hips: [0, 0.9, 0], lean: 0.24, twist: 0, handL: [-0.13, 1.5, -0.3], handR: [0.3, 0.8, -0.06], ...FEET, look: -0.35 },
	clapA: { hips: [0, 0.93, 0], lean: 0.05, twist: 0, handL: [-0.16, 1.2, -0.34], handR: [0.16, 1.2, -0.34], ...FEET, look: 0 },
	clapB: { hips: [0, 0.94, 0], lean: 0.05, twist: 0, handL: [-0.03, 1.24, -0.36], handR: [0.03, 1.24, -0.36], ...FEET, look: 0 },
	watch: { hips: [0, 0.93, 0], lean: 0.06, twist: 0, handL: [-0.06, 1.13, -0.22], handR: [0.08, 1.08, -0.24], ...FEET, look: 0 },
	note: { hips: [0, 0.93, 0], lean: 0.08, twist: 0, handL: [-0.1, 1.12, -0.34], handR: [0.08, 1.18, -0.32], ...FEET, look: -0.25 },
} satisfies Record<string, Pose>;
export type PoseId = keyof typeof POSES;

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const blend = (a: Pose, b: Pose, k: number): Pose => ({
	hips: mix3(a.hips, b.hips, k), lean: mix(a.lean, b.lean, k), twist: mix(a.twist, b.twist, k), look: mix(a.look, b.look, k),
	handL: mix3(a.handL, b.handL, k), handR: mix3(a.handR, b.handR, k), footL: mix3(a.footL, b.footL, k), footR: mix3(a.footR, b.footR, k),
});

function shirtMap(l: Look): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = 512; cv.height = 256;
	const g = cv.getContext('2d')!;
	g.fillStyle = l.shirt;
	g.fillRect(0, 0, 512, 256);
	if (l.stripe !== l.shirt) {
		g.fillStyle = l.stripe;
		g.fillRect(0, 118, 512, 34);
		g.fillRect(0, 0, 512, 12);
		if (l.club) {
			g.font = '900 96px system-ui, sans-serif';
			g.textAlign = 'center';
			g.textBaseline = 'middle';
			g.lineWidth = 12;
			g.strokeStyle = l.shirt;
			// The lathe starts at the back: 12 is the Aveyron's number.
			for (const x of [0, 512]) { g.strokeText('12', x, 134); g.fillText('12', x, 134); }
		}
	}
	const t = new THREE.CanvasTexture(cv);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
	return t;
}

const UP = new THREE.Vector3(0, 1, 0);
const lathe = (pts: [number, number][], seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const UPPER_ARM = 0.3, FOREARM = 0.28, THIGH = 0.45, SHIN = 0.45;

export class Person {
	readonly group = new THREE.Group();
	/** Ends of the arms: what is held hangs there. */
	readonly gripL = new THREE.Object3D();
	readonly gripR = new THREE.Object3D();
	private torso = new THREE.Group();
	private head = new THREE.Group();
	private limbs: Record<'armL' | 'armR' | 'legL' | 'legR', { a: THREE.Object3D; b: THREE.Object3D; end: THREE.Object3D }>;
	private pelvis: THREE.Mesh;
	private now: Pose = POSES.idle;
	private from: Pose = POSES.idle;
	private to: Pose = POSES.idle;
	private k = 1;
	private secs = 0.3;
	private clock = Math.random() * 9;
	private body: Body | null = null;

	constructor(readonly look: Look) {
		const girth = look.girth ?? 1, mat = (color: number, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
		const skin = mat(look.skin, 0.65), cloth = mat(look.trousers), hair = mat(look.hair, 0.9), shoe = mat(0x2c2622, 0.6);
		const shirt = new THREE.MeshStandardMaterial({ map: shirtMap(look), roughness: 0.85 }), sleeve = mat(Number(`0x${look.shirt.slice(1)}`), 0.85);
		const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, at: P3 = [0, 0, 0], scale: P3 = [1, 1, 1]) => {
			const mesh = new THREE.Mesh(geo, m);
			mesh.position.set(...at);
			mesh.scale.set(...scale);
			mesh.castShadow = true;
			to.add(mesh);
			return mesh;
		};
		// Torso, from the belt (0) to the neck.
		const body = add(this.torso, lathe([[0.135, -0.06], [0.15, 0], [0.155, 0.12], [0.17, 0.28], [0.185, 0.4], [0.17, 0.48], [0.1, 0.545], [0.055, 0.56]], 28), shirt, [0, 0, 0], [1.08 * girth, 1, 0.74 * girth]);
		body.rotation.y = 0;
		for (const s of [-1, 1]) add(this.torso, new THREE.SphereGeometry(0.062, 16, 12), sleeve, [s * 0.178 * Math.sqrt(girth), 0.435, 0]);
		add(this.torso, new THREE.CylinderGeometry(0.05, 0.058, 0.12, 14), skin, [0, 0.58, 0]);
		this.pelvis = add(this.group, new THREE.SphereGeometry(0.145, 20, 14), cloth, [0, 0, 0], [1.02 * girth, 0.85, 0.76 * girth]);

		// Head: a little larger than life, so a face reads from the back line.
		add(this.head, new THREE.SphereGeometry(0.135, 28, 22), skin, [0, 0.12, 0], [0.92, 1.1, 0.98]);
		add(this.head, new THREE.SphereGeometry(0.026, 12, 10), skin, [0, 0.105, -0.137], [0.9, 1, 1.2]);
		for (const s of [-1, 1]) {
			add(this.head, new THREE.SphereGeometry(0.022, 12, 10), mat(0xffffff, 0.4), [s * 0.05, 0.145, -0.112], [1, 1.1, 0.6]);
			add(this.head, new THREE.SphereGeometry(0.0125, 10, 8), mat(0x22170f, 0.3), [s * 0.049, 0.144, -0.126], [1, 1.15, 0.6]);
			const brow = add(this.head, new THREE.CapsuleGeometry(0.007, 0.036, 4, 8), hair, [s * 0.05, 0.186, -0.12]);
			brow.rotation.z = Math.PI / 2 - s * 0.15;
			add(this.head, new THREE.SphereGeometry(0.03, 12, 10), skin, [s * 0.126, 0.12, 0.005], [0.5, 1, 0.8]);
		}
		const mouth = add(this.head, new THREE.TorusGeometry(0.03, 0.006, 6, 14, Math.PI), mat(0x9a4a3c), [0, 0.066, -0.122]);
		mouth.rotation.set(0.25, 0, Math.PI);
		if (look.moustache) for (const s of [-1, 1]) {
			const m = add(this.head, new THREE.CapsuleGeometry(0.014, 0.045, 4, 8), hair, [s * 0.03, 0.078, -0.136]);
			m.rotation.z = Math.PI / 2 + s * 0.3;
		}
		add(this.head, new THREE.SphereGeometry(0.143, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, [0, 0.135, 0.014], [0.95, 1.08, 1]).rotation.x = 0.35;
		if (look.long) {
			add(this.head, new THREE.SphereGeometry(0.1, 18, 14), hair, [0, 0.1, 0.085], [1.2, 1.35, 0.8]);
			if (!look.hat) add(this.head, new THREE.CapsuleGeometry(0.035, 0.16, 6, 12), hair, [0, 0.03, 0.17]).rotation.x = -0.25;
		}
		if (look.hat) {
			const felt = mat(look.hatColor ?? 0x222222, 0.95);
			if (look.hat === 'beret') {
				const b = add(this.head, new THREE.SphereGeometry(0.175, 26, 14), felt, [0.025, 0.24, 0.012], [1, 0.32, 1]);
				b.rotation.z = -0.16;
				add(this.head, new THREE.CylinderGeometry(0.006, 0.008, 0.03, 8), felt, [0.03, 0.305, 0.012]);
			} else {
				add(this.head, new THREE.SphereGeometry(0.148, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), felt, [0, 0.175, 0.005], [0.96, 0.8, 1]);
				add(this.head, new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20), felt, [0, 0.185, -0.13], [0.95, 1, 0.9]);
			}
		}
		this.torso.add(this.head);
		this.head.position.y = 0.6;
		this.group.add(this.torso);

		const limb = (l1: number, l2: number, r: [number, number, number], m1: THREE.Material, m2: THREE.Material) => {
			const a = new THREE.Group(), b = new THREE.Group(), end = new THREE.Group();
			// Each segment runs up its own +y, from its root.
			add(a, new THREE.CylinderGeometry(r[1], r[0], l1, 14), m1, [0, l1 / 2, 0]);
			add(a, new THREE.SphereGeometry(r[1] * (m1 === m2 ? 1.02 : 1.14), 14, 10), m1, [0, l1, 0]);
			add(b, new THREE.CylinderGeometry(r[2], r[1], l2, 14), m2, [0, l2 / 2, 0]);
			this.group.add(a, b, end);
			return { a, b, end };
		};
		const arm = () => {
			const l = limb(UPPER_ARM, FOREARM, [0.058, 0.046, 0.034], sleeve, skin);
			add(l.end, new THREE.SphereGeometry(0.046, 14, 10), skin, [0, 0, 0], [0.9, 1.15, 0.8]);
			return l;
		};
		const leg = () => {
			const l = limb(THIGH, SHIN, [0.088 * Math.sqrt(girth), 0.062, 0.05], cloth, cloth);
			add(l.end, new THREE.CapsuleGeometry(0.046, 0.14, 6, 12), shoe, [0, 0.045, -0.05]).rotation.x = Math.PI / 2;
			return l;
		};
		this.limbs = { armL: arm(), armR: arm(), legL: leg(), legR: leg() };
		this.limbs.armL.end.add(this.gripL);
		this.limbs.armR.end.add(this.gripR);
		this.group.scale.setScalar(look.height ?? 1);
		this.apply(POSES.idle);
	}

	/** Puts the realistic body on; the simple one stays if it does not come. */
	async dress(): Promise<void> {
		const model = await loadBody(this.look.file), body = new Body(model, this.gripL, this.gripR);
		for (const o of [...this.group.children]) o.visible = false;
		this.group.scale.setScalar(1);
		this.group.add(body.root, this.gripL, this.gripR);
		if (this.look.hat === 'beret') {
			const felt = new THREE.MeshStandardMaterial({ color: this.look.hatColor, roughness: 0.95 });
			const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 28, 14), felt), tail = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.028, 8), felt);
			b.scale.set(1, 0.34, 1.04);
			b.position.set(0.02, -0.012, 0.01);
			b.rotation.z = -0.14;
			tail.position.set(0.024, 0.05, 0.01);
			b.castShadow = true;
			body.crown.add(b, tail);
		}
		this.body = body;
		this.apply(this.now);
	}

	/** Moves to a pose in `secs`. */
	go(id: PoseId, secs = 0.3): void {
		this.from = this.now;
		this.to = POSES[id];
		this.secs = Math.max(0.01, secs);
		this.k = 0;
	}

	update(dt: number, ease: 'smooth' | 'whip' = 'smooth'): void {
		this.clock += dt;
		this.k = Math.min(1, this.k + dt / this.secs);
		const k = ease === 'whip' ? this.k * this.k : this.k * this.k * (3 - 2 * this.k);
		const p = blend(this.from, this.to, k), breath = Math.sin(this.clock * 1.7) * 0.006;
		this.apply({ ...p, hips: [p.hips[0] + Math.sin(this.clock * 0.6) * 0.006, p.hips[1] + breath, p.hips[2]] });
	}

	/** What the hand holds, in the world. */
	gripAt(side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3 {
		return (side === 'L' ? this.gripL : this.gripR).getWorldPosition(out);
	}

	private apply(p: Pose): void {
		this.now = p;
		if (this.body) return this.body.pose(p);
		this.pelvis.position.set(...p.hips);
		this.torso.position.set(p.hips[0], p.hips[1] + 0.04, p.hips[2]);
		this.torso.rotation.set(-p.lean, -p.twist, 0, 'YXZ');
		this.head.rotation.set(p.lean * 0.85 + p.look, p.twist * 0.8, 0);
		this.torso.updateMatrix();
		const g = Math.sqrt(this.look.girth ?? 1);
		const at = (x: number, y: number) => new THREE.Vector3(x, y, 0).applyMatrix4(this.torso.matrix);
		this.bend(this.limbs.armL, at(-0.18 * g, 0.44), p.handL, UPPER_ARM, FOREARM, new THREE.Vector3(-0.5, -0.7, 0.55));
		this.bend(this.limbs.armR, at(0.18 * g, 0.44), p.handR, UPPER_ARM, FOREARM, new THREE.Vector3(0.5, -0.7, 0.55));
		const hip = (s: number) => new THREE.Vector3(p.hips[0] + s * 0.085 * g, p.hips[1] - 0.03, p.hips[2]);
		this.bend(this.limbs.legL, hip(-1), [p.footL[0], p.footL[1] + 0.07, p.footL[2]], THIGH, SHIN, new THREE.Vector3(-0.12, 0, -1));
		this.bend(this.limbs.legR, hip(1), [p.footR[0], p.footR[1] + 0.07, p.footR[2]], THIGH, SHIN, new THREE.Vector3(0.12, 0, -1));
		for (const l of [this.limbs.legL, this.limbs.legR]) {
			l.end.quaternion.identity();
			l.end.position.y -= 0.07;
		}
	}

	/** Two bones from `root` to `tip`, the joint pushed towards `hint`; a tip out of reach is brought back. */
	private bend(l: { a: THREE.Object3D; b: THREE.Object3D; end: THREE.Object3D }, root: THREE.Vector3, tip: P3, l1: number, l2: number, hint: THREE.Vector3): void {
		const dir = new THREE.Vector3(...tip).sub(root), d = Math.min(l1 + l2 - 0.002, Math.max(0.08, dir.length()));
		dir.normalize();
		const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
		const side = hint.clone().addScaledVector(dir, -hint.dot(dir)).normalize();
		const joint = root.clone().addScaledVector(dir, along).addScaledVector(side, out), end = root.clone().addScaledVector(dir, d);
		l.a.position.copy(root);
		l.a.quaternion.setFromUnitVectors(UP, joint.clone().sub(root).normalize());
		l.b.position.copy(joint);
		l.b.quaternion.setFromUnitVectors(UP, end.clone().sub(joint).normalize());
		l.end.position.copy(end);
		l.end.quaternion.copy(l.b.quaternion);
	}
}
