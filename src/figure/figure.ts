import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PARTS = [
  'skin', 'shorts', 'eyes', 'brain', 'esophagus', 'stomach', 'smallgut', 'largegut', 'liver', 'gallbladder', 'pancreas',
  'kidneys', 'bladder', 'heart', 'lungs', 'airway', 'arteries', 'veins', 'bones',
] as const;
export type Part = (typeof PARTS)[number];

// The colours of a painted teaching model. A part only wears its colour while the story talks about it.
const PAINT: Record<Part, number> = {
  skin: 0xffffff, shorts: 0xffffff, eyes: 0xffffff, brain: 0xf3a6b4, esophagus: 0xe88f7d, stomach: 0xe9695a, smallgut: 0xf5a57f, largegut: 0xd98262,
  liver: 0x9c3b30, gallbladder: 0x6f9a3c, pancreas: 0xf2c566, kidneys: 0xa8423f, bladder: 0xf4d35e, heart: 0xd5312e, lungs: 0xf0a3a0,
  airway: 0xf6e7d4, arteries: 0xd5312e, veins: 0x3f62b5, bones: 0xfbf4e6,
};

export const MAX_OPENINGS = 8;

// A pill-shaped cut through the skin, in body units.
export interface Opening {
  from: THREE.Vector3;
  to: THREE.Vector3;
  radius: number;
}

export interface Figure {
  group: THREE.Group;
  parts: Record<Part, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>;
  openings: Opening[];
  // 0 leaves a part in the colour of the paper, 1 paints it.
  paint(part: Part, amount: number): void;
  setPaper(color: THREE.Color): void;
  // True where the skin is cut away in front of this point.
  isOpen(p: THREE.Vector3): boolean;
  // 0 to 1. Blood in the skin over the big muscles, and heat in all of it.
  flush(amount: number, dt: number): void;
  fever(amount: number, dt: number): void;
}

const cutHead = /* glsl */ `
uniform vec3 uFrom[${MAX_OPENINGS}];
uniform vec3 uTo[${MAX_OPENINGS}];
uniform float uRadius[${MAX_OPENINGS}];
uniform vec3 uLip;
uniform vec2 uBlush;
varying vec3 vBody;
float toOpening(vec3 p) {
  float best = 1e3;
  for (int i = 0; i < ${MAX_OPENINGS}; i++) {
    if (uRadius[i] <= 0.0) continue;
    vec3 pa = p - uFrom[i];
    vec3 ba = uTo[i] - uFrom[i];
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    // Depth does not count, so the cut keeps its outline on a curved belly. Only the front is cut.
    vec2 d = (pa - ba * h).xy;
    best = min(best, length(d) - uRadius[i]);
  }
  return best;
}`;

function cuttable(mat: THREE.MeshStandardMaterial, uniforms: Record<string, THREE.IUniform>) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBody;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${cutHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cut = vBody.z > uBack ? toOpening(vBody) : 1e3;
        if (cut < 0.0) discard;
        // Thighs, calves and upper arms.
        float limb = smoothstep(7.6, 6.2, vBody.y) * smoothstep(0.2, 1.4, vBody.y) + smoothstep(1.5, 1.9, abs(vBody.x)) * smoothstep(9.6, 10.6, vBody.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.07, 0.07), clamp(uBlush.x * limb, 0.0, 1.0) * 0.72);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.12, 0.05), uBlush.y * 0.55);
        diffuseColor.rgb = mix(uLip, diffuseColor.rgb, smoothstep(0.05, 0.065, cut));`)
      .replace('uniform vec3 uLip;', 'uniform vec3 uLip;\nuniform float uBack;');
  };
}

// Light the shorts as one plain tube of cloth, so no fold or shape shows.
function smoothCloth(geo: THREE.BufferGeometry) {
  const { position, normal } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / 2.4;
    const z = position.getZ(i) - 1;
    const long = Math.hypot(x, z) || 1;
    normal.setXYZ(i, x / long, 0, z / long);
  }
}

export async function loadFigure(url: string): Promise<Figure> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const group = new THREE.Group();
  const paper = new THREE.Color();
  const painted = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>;
  const openings: Opening[] = [];
  const uniforms = {
    uFrom: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
    uTo: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
    uRadius: { value: new Array<number>(MAX_OPENINGS).fill(0) },
    uLip: { value: new THREE.Color(0xffffff) },
    uBack: { value: 0 },
    uBlush: { value: new THREE.Vector2() },
  };

  const parts = {} as Figure['parts'];
  // The scanned eyeballs are 17 thin layers. Two smooth balls in the same place read better.
  const eyes = mergeGeometries([-0.31, 0.31].map((x) => new THREE.SphereGeometry(0.125, 24, 16).translate(x, 15.18, 1.52)));
  for (const part of PARTS) {
    const geo = part === 'eyes' ? eyes : (gltf.scene.getObjectByName(part) as THREE.Mesh).geometry;
    geo.computeVertexNormals();
    if (part === 'shorts') smoothCloth(geo);
    const mat = new THREE.MeshStandardMaterial({ roughness: part === 'skin' ? 0.85 : 0.5 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = part === 'skin' || part === 'shorts';
    // The closed skin would throw the organs into the dark.
    mesh.receiveShadow = mesh.castShadow;
    parts[part] = mesh;
    group.add(mesh);
  }
  cuttable(parts.skin.material, uniforms);
  // The body cavity: the inside of the skin, seen through an opening.
  const cavity = new THREE.Mesh(parts.skin.geometry, new THREE.MeshStandardMaterial({ side: THREE.BackSide, roughness: 1 }));
  cavity.receiveShadow = true;
  const still = { ...uniforms, uBlush: { value: new THREE.Vector2() } };
  cuttable(cavity.material, still);
  cuttable(parts.shorts.material, still);
  group.add(cavity);

  const box = new THREE.Box3().setFromObject(parts.skin);
  uniforms.uBack.value = (box.min.z + box.max.z) / 2;
  group.position.set(0, -box.min.y, 0);

  parts.skin.onBeforeRender = () => {
    for (let i = 0; i < MAX_OPENINGS; i++) {
      const o = openings[i];
      uniforms.uRadius.value[i] = o?.radius ?? 0;
      if (!o) continue;
      uniforms.uFrom.value[i].copy(o.from);
      uniforms.uTo.value[i].copy(o.to);
    }
  };

  const near = new THREE.Vector3();
  const segment = new THREE.Line3();

  const tint = (part: Part) => {
    const { color } = parts[part].material;
    if (part === 'skin' || part === 'eyes') color.copy(paper).lerp(new THREE.Color(0xffffff), 0.12);
    else if (part === 'shorts') color.copy(paper).lerp(new THREE.Color(0xffffff), 0.7);
    else color.copy(paper).multiplyScalar(0.8).lerp(new THREE.Color(PAINT[part]), painted[part]);
  };

  return {
    group,
    parts,
    openings,
    paint(part, amount) {
      painted[part] = amount;
      tint(part);
    },
    flush(amount, dt) {
      uniforms.uBlush.value.x += (amount - uniforms.uBlush.value.x) * Math.min(1, dt * 3);
    },
    fever(amount, dt) {
      uniforms.uBlush.value.y += (amount - uniforms.uBlush.value.y) * Math.min(1, dt * 3);
    },
    isOpen(p) {
      return openings.some((o) => {
        segment.set(o.from, o.to).closestPointToPoint(p, true, near);
        return Math.hypot(p.x - near.x, p.y - near.y) < o.radius;
      });
    },
    setPaper(color) {
      paper.copy(color);
      cavity.material.color.copy(color).multiplyScalar(0.42);
      PARTS.forEach(tint);
    },
  };
}
