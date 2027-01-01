/**
 * QUILLES DE HUIT — a realistic body (Microsoft Rocketbox, MIT) that follows the same poses as the simple people: a few
 * points (hips, hands, feet), elbows and knees solved on the body's own measures. Everything is worked out in the
 * person's space, facing -z, from how each bone lies at rest; the hierarchy only receives the result.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Pose } from './people';

const DIR = '/prototypes/quilles-de-huit/people/';
const files = new Map<string, Promise<THREE.Object3D>>();

/** The model of a file, each time a new body on shared geometry and maps. */
export async function loadBody(file: string): Promise<THREE.Object3D> {
	let f = files.get(file);
	if (!f) {
		f = new GLTFLoader().loadAsync(`${DIR}${file}.glb`).then((g) => g.scene);
		files.set(file, f);
		f.catch(() => files.delete(file));
	}
	return clone(await f);
}

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
interface Joint { bone: THREE.Object3D; parent: Joint | null; at: THREE.Vector3; rest: THREE.Quaternion; off: THREE.Vector3; lay: THREE.Quaternion; p: THREE.Vector3; q: THREE.Quaternion }

export class Body {
	readonly root = new THREE.Group();
	/** The top of the head, for a hat; its parent is the head's bone. */
	readonly crown = new THREE.Object3D();
	private joints = new Map<string, Joint>();
	private order: Joint[] = [];
	private hipsOff = V();
	private thighOff: THREE.Vector3[] = [];
	private ankle: number;
	private legs: number;

	constructor(model: THREE.Object3D, private gripL: THREE.Object3D, private gripR: THREE.Object3D) {
		model.rotation.y = Math.PI;
		this.root.add(model);
		this.root.updateMatrixWorld(true);
		const inverse = this.root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), s = V();
		let top = 0;
		model.traverse((o) => {
			if (o instanceof THREE.SkinnedMesh) {
				o.castShadow = true;
				o.frustumCulled = false;
				o.geometry.computeBoundingBox();
				const mat = o.material as THREE.MeshStandardMaterial;
				mat.metalness = 0;
				if (mat.transparent || mat.alphaTest) { mat.transparent = false; mat.alphaTest = 0.45; mat.side = THREE.DoubleSide; }
				return;
			}
			const name = o.name.replace(/^Bip01[_ ]?/, '').replace(/[_ ]/g, '');
			if (!(o as THREE.Bone).isBone) return;
			const j: Joint = { bone: o, parent: null, at: V(), rest: Q(), off: o.position.clone(), lay: Q(), p: V(), q: Q() };
			m.multiplyMatrices(inverse, o.matrixWorld).decompose(j.at, j.rest, s);
			for (const k of this.order) if (k.bone === o.parent) j.parent = k;
			this.joints.set(name, j);
			this.order.push(j);
		});
		top = this.j('Head').at.y + 0.19;
		const hips = this.j('LThigh').at.clone().add(this.j('RThigh').at).multiplyScalar(0.5);
		this.hipsOff.subVectors(this.j('Pelvis').at, hips);
		this.thighOff = ['L', 'R'].map((k) => this.j(`${k}Thigh`).at.clone().sub(hips));
		this.ankle = this.j('RFoot').at.y;
		this.legs = this.j('RThigh').at.y / 0.9;
		// The turn that lays each limb straight down at rest: from there it is aimed by one short turn.
		const lay = (a: string, b: string) => this.j(a).lay.setFromUnitVectors(this.j(b).at.clone().sub(this.j(a).at).normalize(), DOWN).multiply(this.j(a).rest);
		for (const k of ['L', 'R']) {
			lay(`${k}UpperArm`, `${k}Forearm`);
			lay(`${k}Forearm`, `${k}Hand`);
			const f = this.j(`${k}Forearm`), h = this.j(`${k}Hand`);
			h.lay.setFromUnitVectors(h.at.clone().sub(f.at).normalize(), DOWN).multiply(h.rest);
			lay(`${k}Thigh`, `${k}Calf`);
			lay(`${k}Calf`, `${k}Foot`);
			this.close(k);
		}
		const head = this.j('Head');
		this.crown.position.set(0, top - head.at.y, 0).applyQuaternion(head.rest.clone().invert());
		this.crown.quaternion.copy(head.rest).invert();
		head.bone.add(this.crown);
	}

	private j(name: string): Joint {
		const j = this.joints.get(name);
		if (!j) throw new Error(`no bone ${name}`);
		return j;
	}

	/** Closes the fingers, each joint about the axis across the finger and the palm. */
	private close(k: string): void {
		if (!this.joints.has(`${k}Finger2`)) return;
		const hand = this.j(`${k}Hand`).at, along = this.j(`${k}Finger2`).at.clone().sub(hand).normalize(), thumb = this.j(`${k}Finger0`).at.clone().sub(hand).normalize();
		const palm = V().crossVectors(along, thumb).normalize();
		if (palm.y > 0) palm.negate(); // at rest the arms are out, the palms down
		for (let f = 0; f <= 4; f++) for (const seg of ['', '1', '2']) {
			const j = this.joints.get(`${k}Finger${f}${seg}`);
			if (!j) continue;
			const axis = V().crossVectors(f ? along : thumb, palm).normalize().applyQuaternion(j.rest.clone().invert());
			j.bone.quaternion.multiply(Q().setFromAxisAngle(axis, f ? 0.75 : 0.3));
		}
	}

	pose(p: Pose): void {
		const lean = Q().setFromEuler(new THREE.Euler(-p.lean, -p.twist, 0, 'YXZ')), half = Q().setFromAxisAngle(UP, -p.twist * 0.35), one = Q();
		const part = (k: number) => one.clone().slerp(lean, k);
		const hips = V().set(p.hips[0], p.hips[1] * this.legs, p.hips[2]);
		const turn = new Map<string, THREE.Quaternion>([
			['Pelvis', half], ['Spine', half.clone().slerp(lean, 0.45)], ['Spine1', part(0.75)], ['Spine2', lean], ['Neck', lean.clone().slerp(one, 0.3)],
			['Head', lean.clone().multiply(Q().setFromEuler(new THREE.Euler(p.lean * 0.85 + p.look, p.twist * 0.8, 0)))],
		]);
		const limb = (k: string, tip: THREE.Vector3, names: [string, string, string], hint: THREE.Vector3) => {
			const a = this.j(k + names[0]), b = this.j(k + names[1]), c = this.j(k + names[2]), l1 = b.off.length(), l2 = c.off.length();
			const dir = tip.clone().sub(a.p), d = Math.min(l1 + l2 - 0.002, Math.max(0.1, dir.length()));
			dir.normalize();
			const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
			const side = hint.addScaledVector(dir, -hint.dot(dir)).normalize();
			const first = dir.clone().multiplyScalar(along).addScaledVector(side, out), second = dir.clone().multiplyScalar(d).sub(first).normalize();
			first.normalize();
			return { first, second };
		};
		const aim = new Map<string, THREE.Quaternion>();
		const swing = (base: THREE.Quaternion, dir: THREE.Vector3) => {
			// From hanging down in the body's own frame, by the shortest turn.
			const local = dir.clone().applyQuaternion(base.clone().invert());
			return base.clone().multiply(Q().setFromUnitVectors(DOWN, local));
		};
		for (const j of this.order) {
			const name = j.bone.name.replace(/^Bip01[_ ]?/, '').replace(/[_ ]/g, ''), k = name[0], up = j.parent;
			if (name.includes('Finger')) continue;
			if (up) j.p.copy(j.off).applyQuaternion(up.q).add(up.p);
			else j.p.copy(this.hipsOff).applyQuaternion(half).add(hips);
			const own = turn.get(name);
			if (own) j.q.copy(own).multiply(j.rest);
			else if (name.endsWith('UpperArm')) {
				const h = k === 'L' ? p.handL : p.handR, s = k === 'L' ? -1 : 1, tip = V().set(...h);
				// The pose gives the middle of the fist: the wrist is a little short of it.
				tip.addScaledVector(tip.clone().sub(j.p).normalize(), -0.06);
				const { first, second } = limb(k, tip, ['UpperArm', 'Forearm', 'Hand'], V().set(0.5 * s, -0.7, 0.55));
				const q1 = swing(lean, first);
				aim.set(`${k}Forearm`, swing(q1, second));
				j.q.copy(q1).multiply(j.lay);
			} else if (name.endsWith('Forearm') || name.endsWith('Calf')) j.q.copy(aim.get(name)!).multiply(j.lay);
			else if (name.endsWith('Hand')) {
				const q = aim.get(`${k}Forearm`)!, grip = k === 'L' ? this.gripL : this.gripR;
				j.q.copy(q).multiply(j.lay);
				const dir = DOWN.clone().applyQuaternion(q);
				grip.position.copy(j.p).addScaledVector(dir, 0.085);
				grip.quaternion.setFromUnitVectors(UP, dir);
			} else if (name.endsWith('Thigh')) {
				const s = k === 'L' ? 0 : 1, f = s ? p.footR : p.footL;
				// The thighs hang from the spine in this skeleton: put back under the hips.
				j.p.copy(this.thighOff[s]).applyQuaternion(half).add(hips);
				const { first, second } = limb(k, V().set(f[0], f[1] + this.ankle, f[2] + 0.06), ['Thigh', 'Calf', 'Foot'], V().set(s ? 0.12 : -0.12, 0, -1));
				const q1 = swing(half, first);
				aim.set(`${k}Calf`, swing(q1, second));
				j.q.copy(q1).multiply(j.lay);
			} else if (name.endsWith('Foot')) j.q.copy(Q().setFromAxisAngle(V().set(1, 0, 0), -Math.min(0.9, (k === 'L' ? p.footL : p.footR)[1] * 9))).multiply(j.rest);
			else if (up) j.q.copy(up.q).multiply(up.rest.clone().invert()).multiply(j.rest); // it follows
			const world = up ? up.q.clone().invert() : this.base();
			j.bone.quaternion.copy(world).multiply(j.q);
			if (up) j.bone.position.copy(j.p).sub(up.p).applyQuaternion(world);
			else j.bone.position.copy(j.bone.parent!.worldToLocal(this.root.localToWorld(j.p.clone())));
		}
	}

	/** From the person's space into that of what holds the skeleton. */
	private base(): THREE.Quaternion {
		const q = Q(), r = Q();
		this.order[0].bone.parent!.getWorldQuaternion(q);
		this.root.getWorldQuaternion(r);
		return q.invert().multiply(r);
	}
}
