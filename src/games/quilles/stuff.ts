/**
 * QUILLES DE HUIT — what the villages and the field are made of: pictures of stone, slate, cliff, plaster, leaves, gravel and wood (drawn for the game,
 * they repeat without a seam). Until a picture is there, or if it never comes, the plain colour or the drawn stones show.
 */
import * as THREE from 'three';

export type Stuff = 'rubble' | 'ashlar' | 'lauze' | 'cliff' | 'plaster' | 'leaves' | 'gravel' | 'sleepers' | 'pine' | 'beech' | 'walnut';
const noise = (n: number): number => { const s = Math.sin(n * 57.3 + 2.9) * 43758.5453; return s - Math.floor(s); };
const loader = new THREE.TextureLoader(), pictures = new Map<Stuff, Promise<THREE.Texture>>();

function picture(name: Stuff): Promise<THREE.Texture> {
	let p = pictures.get(name);
	if (!p) {
		p = loader.loadAsync(`/prototypes/quilles-de-huit/stuff/${name}.webp`).then((t) => {
			t.colorSpace = THREE.SRGBColorSpace;
			t.wrapS = t.wrapT = THREE.RepeatWrapping;
			t.anisotropy = 8;
			return t;
		});
		pictures.set(name, p);
	}
	return p;
}

/** `plain` is the colour while there is no picture, `tint` the one that multiplies it. */
export function wear(m: THREE.MeshStandardMaterial, name: Stuff, tint: number): THREE.MeshStandardMaterial {
	picture(name).then((t) => {
		m.map = t;
		m.color.set(tint);
		m.needsUpdate = true;
	}, () => undefined);
	return m;
}

const leafy: (THREE.MeshStandardMaterial | undefined)[] = [], core = [0x3f6429, 0x24391f].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));

/** Crowns of trees and bushes, [x, y, z, radius] each: a dark heart, and tufts of leaves round it lit as one ball. */
export function foliage(crowns: [number, number, number, number][], tufts = 20, dark = false): THREE.Group {
	const which = dark ? 1 : 0;
	let leaves = leafy[which];
	if (!leaves) {
		const m = (leaves = leafy[which] = new THREE.MeshStandardMaterial({ color: dark ? 0x7d9284 : 0xffffff, roughness: 1, side: THREE.DoubleSide, alphaTest: 0.5, visible: false }));
		// One normal for both faces, or half of the tufts would be dark.
		m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n\tnormal = normalize( vNormal );'); };
		picture('leaves').then((t) => { m.map = t; m.visible = true; m.needsUpdate = true; }, () => undefined);
	}
	const g = new THREE.Group(), pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
	const hearts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), core[which], crowns.length), m4 = new THREE.Matrix4();
	const out = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
	crowns.forEach(([x, y, z, r], i) => {
		hearts.setMatrixAt(i, m4.makeScale(r * 0.74, r * 0.68, r * 0.74).setPosition(x, y, z));
		for (let k = 0; k < tufts; k++) {
			// Spread evenly over the ball, a little less below.
			const h = 1 - ((k + 0.5) / tufts) * 1.75, t = k * 2.4 + i, ring = Math.sqrt(Math.max(0, 1 - h * h)), size = r * (0.62 + noise(i * 31 + k) * 0.28);
			out.set(Math.cos(t) * ring, h, Math.sin(t) * ring);
			a.set(noise(k + i) - 0.5, noise(k * 3 + i) - 0.5, noise(k * 7 + i) - 0.5).cross(out).normalize();
			b.crossVectors(out, a).normalize();
			// Tilted, so that none is seen flat from everywhere.
			b.addScaledVector(out, (noise(i + k * 5) - 0.5) * 1.3).normalize();
			c.set(x, y, z).addScaledVector(out, r * 0.72);
			const first = pos.length / 3;
			for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
				const px = c.x + (a.x * u + b.x * v) * size, py = c.y + (a.y * u + b.y * v) * size, pz = c.z + (a.z * u + b.z * v) * size;
				pos.push(px, py, pz);
				n.set(px - x, py - y + r * 0.35, pz - z).normalize();
				nor.push(n.x, n.y, n.z);
				uv.push((u + 1) / 2, (v + 1) / 2);
			}
			index.push(first, first + 1, first + 2, first, first + 2, first + 3);
		}
	});
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
	geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	geo.setIndex(index);
	g.add(hearts, new THREE.Mesh(geo, leaves));
	return g;
}
