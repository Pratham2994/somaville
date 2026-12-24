import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PARTS = [
  'skin', 'shorts', 'eyes', 'brain', 'esophagus', 'stomach', 'smallgut', 'largegut', 'liver', 'gallbladder', 'pancreas',
  'kidneys', 'bladder', 'heart', 'lungs', 'airway', 'arteries', 'veins', 'muscles',
] as const;
export type Part = (typeof PARTS)[number];

// Muted, natural colours. Only the blood is strong, so the eye finds it.
const PAINT: Record<Part, number> = {
  skin: 0xdcae90, shorts: 0xe4e0d8, eyes: 0xf6f1ea, brain: 0xe3aeb0, esophagus: 0xc98a7c, stomach: 0xe8a596, smallgut: 0xe3a68f, largegut: 0xcf917c,
  liver: 0x8e4034, gallbladder: 0x7f8f4a, pancreas: 0xe3c07c, kidneys: 0x9b4a44, bladder: 0xeec9a8, heart: 0xb93a34, lungs: 0xe6b3ad,
  airway: 0xefe3d3, arteries: 0xc4362f, veins: 0x4a5f9c, muscles: 0xb4483d,
};
// You see through the walls of these, to the liquid in them.
const CLEAR: Partial<Record<Part, number>> = { stomach: 1, bladder: 1 };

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
  // True where the skin is cut away in front of this point.
  isOpen(p: THREE.Vector3): boolean;
  // beat and breath run from 0 to 1 and back. flush is blood in the skin over the big muscles, asleep closes the eyes.
  live(state: { beat: number; breath: number; flush: number; fever: number; asleep: boolean }, dt: number): void;
  // The colour of what runs through the gut, and how much of it, 0 to 1.
  wet(color: THREE.Color, amount: number, now: number): void;
}

const cutHead = /* glsl */ `
uniform vec3 uFrom[${MAX_OPENINGS}];
uniform vec3 uTo[${MAX_OPENINGS}];
uniform float uRadius[${MAX_OPENINGS}];
uniform vec3 uLip;
uniform float uBlush;
uniform float uFever;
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
      .replace('#include <common>', '#include <common>\nvarying vec3 vBody;\nuniform float uBreath;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBody = position;
// The chest rises with the breath.
float chest = exp(-pow((position.y - 12.3) / 1.1, 2.0)) * smoothstep(1.9, 1.3, abs(position.x)) * step(0.9, position.z);
transformed.z += 0.075 * uBreath * chest;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBody;\n${cutHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // The arms hang further back than the chest.
        float cut = vBody.z > (abs(vBody.x) > 1.5 ? uBack - 0.5 : uBack) ? toOpening(vBody) : 1e3;
        if (cut < 0.0) discard;
        // Thighs, calves and upper arms.
        float limb = smoothstep(7.6, 6.2, vBody.y) * smoothstep(0.2, 1.4, vBody.y) + smoothstep(1.5, 1.9, abs(vBody.x)) * smoothstep(9.6, 10.6, vBody.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.07, 0.07), clamp(uBlush * limb, 0.0, 1.0) * 0.42);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.2, 0.1), uFever * 0.3);
        // Cheeks.
        float cheek = exp(-pow(length((vec3(abs(vBody.x), vBody.yz) - vec3(0.42, 14.95, 1.55)) * vec3(1.0, 1.0, 0.7)) / 0.26, 2.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.12, 0.1), cheek * (0.12 + 0.5 * uBlush));
        diffuseColor.rgb = mix(uLip, diffuseColor.rgb, smoothstep(0.034, 0.046, cut));`)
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

export async function loadFigure(url: string): Promise<Figure> {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const group = new THREE.Group();
  const openings: Opening[] = [];
  const uniforms = {
    uFrom: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
    uTo: { value: Array.from({ length: MAX_OPENINGS }, () => new THREE.Vector3()) },
    uRadius: { value: new Array<number>(MAX_OPENINGS).fill(0) },
    uLip: { value: new THREE.Color(0xefd3c0) },
    uBack: { value: 0 },
    uBlush: { value: 0 },
    uBreath: { value: 0 },
    uFever: { value: 0 },
  };

  const parts = {} as Figure['parts'];
  // The scanned eyeballs are 17 thin layers. Two smooth balls in the same place read better.
  const eyes = mergeGeometries([-0.31, 0.31].map((x) => {
    const ball = new THREE.SphereGeometry(0.125, 64, 48).rotateX(Math.PI / 2);
    const at = ball.getAttribute('position');
    const paint = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const out = at.getZ(i) > 0 ? Math.hypot(at.getX(i), at.getY(i)) : 1;
      paint.set(out < 0.022 ? [0.02, 0.015, 0.012] : out < 0.054 ? [0.16, 0.085, 0.04] : [1, 1, 1], i * 3);
    }
    return ball.setAttribute('color', new THREE.BufferAttribute(paint, 3)).translate(x, 15.18, 1.52);
  }));
  // The scan has an empty, flat bladder. A ball of 100 mL can grow.
  const ball = new THREE.SphereGeometry(0.288, 40, 30);
  ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.getAttribute('position').count * 3).fill(1), 3));
  for (const part of PARTS) {
    const geo = part === 'eyes' ? eyes : part === 'bladder' ? ball : unpack(gltf.scene.getObjectByName(part) as THREE.Mesh);
    geo.computeVertexNormals();
    if (part === 'shorts') smoothCloth(geo);
    const outside = part === 'skin' || part === 'shorts' || part === 'eyes';
    if (part !== 'eyes' && part !== 'bladder') warmShade(geo, outside ? 0.5 : 0.62);
    const mat = new THREE.MeshStandardMaterial({
      color: PAINT[part],
      vertexColors: true,
      roughness: part === 'skin' ? 0.62 : outside ? 0.95 : 0.36,
      envMapIntensity: outside ? 0.35 : 0.75,
      transparent: part in CLEAR,
      opacity: CLEAR[part] ?? 1,
      depthWrite: !(part in CLEAR),
    });
    const mesh = new THREE.Mesh(geo, mat);
    if (part in CLEAR) mesh.renderOrder = 3;
    mesh.castShadow = part === 'skin' || part === 'shorts';
    // The closed skin would throw the organs into the dark.
    mesh.receiveShadow = mesh.castShadow;
    parts[part] = mesh;
    group.add(mesh);
  }
  cuttable(parts.skin.material, uniforms);
  // The body cavity: the inside of the skin, seen through an opening.
  const cavity = new THREE.Mesh(parts.skin.geometry, new THREE.MeshStandardMaterial({ side: THREE.BackSide, roughness: 1, color: 0x8a4f42 }));
  cavity.receiveShadow = true;
  const still = { ...uniforms, uBlush: { value: 0 }, uFever: { value: 0 } };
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

  // Each time the heart beats, a wave of brighter blood runs out along the vessels.
  const flow = { uBeat: { value: 0 }, uWet: { value: 0 }, uDye: { value: new THREE.Color() }, uTime: { value: 0 }, uWork: uniforms.uBlush };
  const patch = (part: Part, code: string, before = '') => {
    // three.js shares a program between materials whose patch has the same source text, and these all do.
    parts[part].material.customProgramCacheKey = () => part;
    parts[part].material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, flow);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBody;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBody;\nuniform float uBeat;\nuniform float uWork;\nuniform float uWet;\nuniform vec3 uDye;\nuniform float uTime;\n' + before)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${code}`);
    };
  };
  patch('arteries', 'diffuseColor.rgb *= 0.85 + 1.1 * exp(-9.0 * fract(uBeat - 0.14 * distance(vBody, vec3(0.2, 12.4, 1.2)))) ;');
  // Muscle fibres run along the limb, and they fill with blood.
  // They lie so close to the skin that they would poke out, so they only show inside a cut of their own.
  patch('muscles', `
    if (toOpening(vBody) > 0.0 || (abs(vBody.x) < 1.4 && vBody.y > 6.9)) discard;
    float fibre = sin(vBody.x * 130.0 + 6.0 * sin(vBody.y * 1.7)) * sin(vBody.z * 110.0 + 5.0 * sin(vBody.y * 2.1));
    diffuseColor.rgb *= 0.92 + 0.1 * fibre;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.02, 0.02), 0.55 * uWork * (0.6 + 0.4 * exp(-5.0 * fract(uBeat - 0.1 * abs(vBody.y - 12.4)))));`, cutHead);
  patch('smallgut', `
    float wave = 0.5 + 0.5 * sin(vBody.y * 7.0 + vBody.x * 5.0 * sin(vBody.y * 9.0) + uTime * 1.6);
    float reach = smoothstep(10.7 - 2.7 * uWet - 0.5, 10.7 - 2.7 * uWet + 0.3, vBody.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, uDye, 0.75 * min(1.0, uWet * 3.0) * reach * (0.45 + 0.55 * wave));`);

  // Glassy walls: thin where you look straight through, solid at the edge.
  const glass = `
    float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
    diffuseColor.a = mix(0.16, 0.92, pow(edge, 1.7));`;
  patch('stomach', glass);
  patch('bladder', glass);
  // The left end of the liver lies over the stomach. It is cut off, like in a teaching model, so the liquid stays in sight.
  patch('liver', `
    float slice = vBody.x + 0.25 * (vBody.y - 11.0) - 0.02;
    if (slice > 0.0) discard;
    if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.36, 0.1, 0.075);`);
  parts.liver.material.side = THREE.DoubleSide;

  const around = (part: Part) => {
    const { geometry } = parts[part];
    geometry.computeBoundingBox();
    return geometry.boundingBox!.getCenter(new THREE.Vector3());
  };
  const heart = around('heart');
  const lungs = around('lungs');
  const swell = (part: Part, middle: THREE.Vector3, size: number) => {
    parts[part].scale.setScalar(size);
    parts[part].position.copy(middle).multiplyScalar(1 - size);
  };
  const lids = mergeGeometries([-0.31, 0.31].map((x) => new THREE.SphereGeometry(0.132, 32, 24).translate(x, 15.18, 1.52)));
  const lid = new THREE.Mesh(lids, new THREE.MeshStandardMaterial({ color: new THREE.Color(PAINT.skin).multiplyScalar(0.82), roughness: 0.7 }));
  lid.visible = false;
  let blink = 3;
  group.add(lid);

  const near = new THREE.Vector3();
  const segment = new THREE.Line3();

  return {
    group,
    parts,
    openings,
    isOpen(p) {
      return openings.some((o) => {
        segment.set(o.from, o.to).closestPointToPoint(p, true, near);
        return Math.hypot(p.x - near.x, p.y - near.y) < o.radius;
      });
    },
    live({ beat, breath, flush, fever, asleep }, dt) {
      flow.uBeat.value = beat;
      const squeeze = Math.exp(-(((beat % 1) - 0.1) ** 2) / 0.006) + 0.5 * Math.exp(-(((beat % 1) - 0.34) ** 2) / 0.006);
      swell('heart', heart, 1 - 0.07 * squeeze);
      swell('lungs', lungs, 1 + 0.045 * breath);
      uniforms.uBreath.value = breath;
      uniforms.uBlush.value += (flush - uniforms.uBlush.value) * Math.min(1, dt * 1.5);
      uniforms.uFever.value += (fever - uniforms.uFever.value) * Math.min(1, dt * 1.5);
      blink -= dt;
      if (blink < -0.11) blink = 2 + Math.random() * 4;
      lid.visible = asleep || blink < 0;
    },
    wet(color, amount, now) {
      flow.uDye.value.copy(color);
      flow.uWet.value = amount;
      flow.uTime.value = now;
    },
  };
}
