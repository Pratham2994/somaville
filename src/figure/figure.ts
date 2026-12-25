import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createFace } from './face.ts';
import { CODE, dress, mark, MAX_OPENINGS, NECK, shadowOf, uniforms } from './shaders.ts';

export const PARTS = [
  'skin', 'shorts', 'brain', 'esophagus', 'stomach', 'smallgut', 'largegut', 'liver', 'gallbladder', 'pancreas',
  'kidneys', 'bladder', 'heart', 'lungs', 'airway', 'arteries', 'veins', 'muscles',
] as const;
export type Part = (typeof PARTS)[number];

// Muted, natural colours. Only the blood is strong, so the eye finds it.
const PAINT: Record<Part, number> = {
  skin: 0xdcae90, shorts: 0xe4e0d8, brain: 0xd0a9a3, esophagus: 0xc08274, stomach: 0xe0a192, smallgut: 0xd79e8a, largegut: 0xc58a77,
  liver: 0x6d3327, gallbladder: 0x76854a, pancreas: 0xd9b776, kidneys: 0x8b3f37, bladder: 0xe6c3a4, heart: 0xad352f, lungs: 0xc69691,
  airway: 0xe6dac9, arteries: 0xb8322c, veins: 0x44568f, muscles: 0xa54036,
};
// How wet each part looks. A real organ has a broad, soft sheen, never a mirror highlight,
// so none of them goes far below a half.
const GLOSS: Record<Part, number> = {
  skin: 0.62, shorts: 0.95, brain: 0.54, esophagus: 0.55, stomach: 0.34, smallgut: 0.52, largegut: 0.54,
  liver: 0.52, gallbladder: 0.52, pancreas: 0.66, kidneys: 0.6, bladder: 0.42, heart: 0.64, lungs: 0.62,
  airway: 0.56, arteries: 0.56, veins: 0.58, muscles: 0.62,
};
// You see through the walls of these, to the liquid in them.
const GLASS: Part[] = ['stomach', 'bladder'];
const OUTSIDE: Part[] = ['skin', 'shorts'];

// A pill-shaped cut through the skin, in body units.
export interface Opening {
  from: THREE.Vector3;
  to: THREE.Vector3;
  radius: number;
}

export interface Mood {
  beat: number;
  // 0 to 1 and back.
  breath: number;
  // 0 to 1 each.
  flush: number;
  fever: number;
  // How far the eyes are open, 0 to 1.
  eyes: number;
  // Radians: forward, and to his left.
  nod: number;
  turn: number;
  knees: number;
  shiver: number;
  // Where he is in the stride, in radians, and how much of the jog shows, 0 to 1.
  stride: number;
  run: number;
  stain: number;
}

export interface Figure {
  group: THREE.Group;
  // Turns and nods with him on the neck. Anything held to his mouth belongs in here.
  head: THREE.Group;
  parts: Record<Part, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>;
  openings: Opening[];
  // Points on the closed skin, for sweat.
  sweatSpots: THREE.Vector3[];
  // True where the skin is cut away in front of this point.
  isOpen(p: THREE.Vector3): boolean;
  // False for the piece of liver that is cut off.
  isThere(part: Part, p: THREE.Vector3): boolean;
  // Moves a point of the resting body to where it is now.
  posed(p: THREE.Vector3): THREE.Vector3;
  live(mood: Mood, dt: number): void;
  // The colour of what runs through the gut, and how much of it, 0 to 1.
  wet(color: THREE.Color, amount: number, now: number): void;
  // Lets the gut dissolve, to show what lies behind it.
  hideGut(hidden: boolean, dt: number): void;
  glow(part: Part | null): void;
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

// The baked shade, warm in the folds like light that has passed through skin.
function warmShade(geo: THREE.BufferGeometry, depth: number) {
  const baked = geo.getAttribute('color');
  const shade = new Float32Array(baked.count * 3);
  for (let i = 0; i < baked.count; i++) {
    const s = 1 - depth * (1 - baked.getX(i) ** 0.55);
    shade.set([s ** 0.72, s ** 1.12, s ** 1.2], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
}

// The file keeps positions as small whole numbers. The shaders need them in body units.
function unpack({ geometry, matrixWorld }: THREE.Mesh): THREE.BufferGeometry {
  const packed = geometry.getAttribute('position');
  const position = new Float32Array(packed.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < packed.count; i++) p.fromBufferAttribute(packed, i).applyMatrix4(matrixWorld).toArray(position, i * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  // The loader measured the packed numbers.
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// The scan has an empty, flat bladder. A ball of 100 mL can grow.
function ball(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.288, 40, 30);
  return geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(1), 3));
}

export async function loadFigure(url: string): Promise<Figure> {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const group = new THREE.Group();
  const openings: Opening[] = [];
  const parts = {} as Figure['parts'];

  for (const part of PARTS) {
    const outside = OUTSIDE.includes(part);
    const glass = GLASS.includes(part);
    const geo = part === 'bladder' ? ball() : unpack(gltf.scene.getObjectByName(part) as THREE.Mesh);
    geo.computeVertexNormals();
    if (part === 'shorts') smoothCloth(geo);
    if (part !== 'bladder') warmShade(geo, outside ? 0.5 : 0.8);
    const mat = new THREE.MeshStandardMaterial({
      color: PAINT[part],
      vertexColors: true,
      roughness: GLOSS[part],
      // The studio has a bright room for an environment. Inside a body almost none of it
      // arrives, and at 1 it washed every organ out to paper.
      envMapIntensity: outside ? 0.35 : 0.3,
      transparent: glass,
      depthWrite: !glass,
      side: part === 'liver' ? THREE.DoubleSide : THREE.FrontSide,
      emissive: PAINT[part],
      emissiveIntensity: 0,
    });
    // The bladder is a ball built at the origin and carried to the pelvis by its mesh, so it is
    // the one part whose vertices are not body units.
    dress(mat, glass ? 'glass' : part in CODE ? (part as keyof typeof CODE) : 'plain', false, part !== 'bladder');
    if (!glass) mark(mat, outside);
    const mesh = new THREE.Mesh(geo, mat);
    if (glass) mesh.renderOrder = 3;
    mesh.castShadow = outside;
    // Every lamp in the studio stands in front of him, and the organs lie packed against the
    // front wall, so a shadow of one on another always falls behind what you can see.
    // roomLight in the shader does that work instead.
    mesh.receiveShadow = outside;
    if (outside) mesh.customDepthMaterial = shadowOf();
    // The pose moves points beyond the resting bounds.
    mesh.frustumCulled = false;
    parts[part] = mesh;
    group.add(mesh);
  }

  // The body cavity: the inside of the skin, seen through an opening.
  // Dark and dry. At the standard environment strength of 1 it caught the whole room and
  // turned pale, which left the organs sitting on paper instead of inside a man.
  const lining = new THREE.MeshStandardMaterial({ side: THREE.BackSide, roughness: 1, color: 0x56281f, envMapIntensity: 0.3 });
  dress(lining, 'cavity', true);
  mark(lining, false);
  const cavity = new THREE.Mesh(parts.skin.geometry, lining);
  // It is the other face of the skin, which is the only thing that casts here, so a shadow
  // on it could only be the skin's own, landing where it already lies.
  cavity.receiveShadow = false;
  cavity.frustumCulled = false;
  group.add(cavity);

  const box = parts.skin.geometry.boundingBox!;
  uniforms.uBack.value = (box.min.z + box.max.z) / 2;
  group.position.y = -box.min.y;

  const face = createFace(new THREE.Color(PAINT.skin));
  group.add(face.head);

  const sweatSpots: THREE.Vector3[] = [];
  {
    const { position, normal } = parts.skin.geometry.attributes;
    for (let i = 0; i < position.count; i += 7) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const forehead = y > 15.42 && y < 15.95 && z > 1.35;
      // Clear of the opening in his chest on one side and of the swing of the arm on the other:
      // a drop takes its place from posed(), which knows nothing of the jog.
      const chest = y > 11.5 && y < 13.6 && Math.abs(x) > 1.28 && Math.abs(x) < 1.5 && z > 1.2;
      const temple = y > 14.6 && y < 15.4 && Math.abs(x) > 0.5 && z > 0.9 && z < 1.6;
      if ((forehead || chest || temple) && normal.getZ(i) > 0.25) sweatSpots.push(new THREE.Vector3(x, y, z));
    }
  }

  const around = (part: Part) => parts[part].geometry.boundingBox!.getCenter(new THREE.Vector3());
  const heart = around('heart');
  const lungs = around('lungs');
  const swell = (part: Part, middle: THREE.Vector3, size: number) => {
    parts[part].scale.setScalar(size);
    parts[part].position.copy(middle).multiplyScalar(1 - size);
  };

  const near = new THREE.Vector3();
  const segment = new THREE.Line3();
  const turned = new THREE.Euler(0, 0, 0, 'YXZ');
  const pose = uniforms.uPose.value;
  let lit: Part | null = null;

  return {
    group,
    head: face.head,
    parts,
    openings,
    sweatSpots,
    isOpen(p) {
      return openings.some((o) => {
        segment.set(o.from, o.to).closestPointToPoint(p, true, near);
        return Math.hypot(p.x - near.x, p.y - near.y) < o.radius;
      });
    },
    isThere: (part, p) => part !== 'liver' || p.x + 0.25 * (p.y - 11) - 0.02 <= 0,
    posed(p) {
      const k = THREE.MathUtils.smoothstep(p.y, 13.5, 14.35);
      if (k > 0) p.sub(NECK).applyEuler(turned.set(pose.x * k, pose.y * k, 0)).add(NECK);
      p.x += pose.w * (0.4 + 0.6 * THREE.MathUtils.smoothstep(p.y, 2, 14));
      return p;
    },
    live(mood, dt) {
      const soft = 1 - Math.exp(-dt * 1.5);
      const quick = 1 - Math.exp(-dt * 4);
      uniforms.uBeat.value = mood.beat;
      uniforms.uBreath.value = mood.breath;
      const at = mood.beat % 1;
      const squeeze = Math.exp(-((at - 0.1) ** 2) / 0.006) + 0.5 * Math.exp(-((at - 0.34) ** 2) / 0.006);
      swell('heart', heart, 1 - 0.07 * squeeze);
      swell('lungs', lungs, 1 + 0.045 * mood.breath);
      uniforms.uBlush.value += (mood.flush - uniforms.uBlush.value) * soft;
      uniforms.uFever.value += (mood.fever - uniforms.uFever.value) * soft;
      uniforms.uStain.value += (mood.stain - uniforms.uStain.value) * soft;
      pose.x += (mood.nod - pose.x) * quick;
      pose.y += (mood.turn - pose.y) * quick;
      pose.z += (mood.knees - pose.z) * quick;
      pose.w = mood.shiver;
      uniforms.uRun.value.set(mood.stride, mood.run);
      face.head.rotation.set(pose.x, pose.y, 0);
      face.head.position.set(NECK.x + pose.w, NECK.y, NECK.z);
      face.look(mood.eyes, dt);

      for (let i = 0; i < MAX_OPENINGS; i++) {
        const o = openings[i];
        uniforms.uRadius.value[i] = o?.radius ?? 0;
        if (!o) continue;
        uniforms.uFrom.value[i].copy(o.from);
        uniforms.uTo.value[i].copy(o.to);
      }
    },
    wet(color, amount, now) {
      uniforms.uDye.value.copy(color);
      uniforms.uWet.value = amount;
      uniforms.uTime.value = now;
    },
    hideGut(hidden, dt) {
      uniforms.uGone.value += ((hidden ? 1.02 : 0) - uniforms.uGone.value) * (1 - Math.exp(-dt * 5));
      const visible = uniforms.uGone.value < 0.99;
      parts.smallgut.visible = visible;
      parts.largegut.visible = visible;
    },
    glow(part) {
      if (lit) parts[lit].material.emissiveIntensity = 0;
      lit = part;
      if (lit) parts[lit].material.emissiveIntensity = 0.22;
    },
  };
}
