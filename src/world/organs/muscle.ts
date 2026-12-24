import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE } from '../layout.ts';
import { taper, vessel } from './stomach.ts';

// The spine of a fibre runs from A to B. aBundle places its muscle around the limb, aStrand places it in that muscle.
// Strands spread at the belly and gather at the ends, which draws tendons for free.
const vertex = /* glsl */ `
attribute vec3 aA;
attribute vec3 aB;
attribute vec3 aBundle;
attribute vec3 aStrand;
attribute vec3 aLook;
varying float vT;
varying float vSeed;
varying float vShow;
varying float vFace;
void main() {
  float t = position.y;
  float belly = pow(sin(3.14159 * pow(t, aLook.z)), 0.75);
  vec3 axis = normalize(aB - aA);
  vec3 side = normalize(cross(axis, vec3(0.0, 0.0, 1.0)));
  vec3 front = cross(side, axis);
  float r = 0.017 * (0.55 + 0.45 * belly);
  vec3 p = mix(aA, aB, t) + aBundle * (0.55 + 0.45 * belly) + aStrand * (0.22 + 0.78 * belly);
  p += (side * position.x + front * position.z) * r;
  vec3 n = normalize(side * position.x + front * position.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vFace = abs(dot(normalize(normalMatrix * n), normalize(-mv.xyz)));
  vT = t;
  vSeed = aLook.x;
  vShow = aLook.y;
  gl_Position = projectionMatrix * mv;
}`;

const fragment = /* glsl */ `
uniform float uWork;
uniform float uBurn;
uniform float uPhase;
uniform float uBoost;
varying float vT;
varying float vSeed;
varying float vShow;
varying float vFace;
void main() {
  float ends = smoothstep(0.0, 0.13, vT) * smoothstep(1.0, 0.87, vT);
  vec3 red = mix(vec3(0.42, 0.075, 0.045), vec3(0.85, 0.16, 0.035), uWork);
  vec3 hot = mix(red, vec3(1.15, 0.42, 0.13), uBurn);
  vec3 col = mix(vec3(0.42, 0.33, 0.25), hot, ends) * (0.45 + 0.55 * vFace) * (0.7 + 0.6 * vSeed);
  float d = fract(uPhase * (0.7 + 0.6 * vSeed) + vSeed * 13.0 - vT);
  float spark = exp(-d * 55.0) * step(fract(vSeed * 57.0), 0.22 + 0.6 * uWork);
  col += vec3(2.2, 1.15, 0.45) * spark * (0.55 + 0.9 * uWork);
  float a = (0.42 + 0.25 * uWork + 0.4 * spark) * vShow;
  // At rest the districts lead. The first effort brings the fibres up.
  float awake = mix(0.27, 1.0, smoothstep(0.0, 0.35, uWork));
  gl_FragColor = vec4(col * uBoost * awake, a * mix(0.7, 1.0, awake));
}`;

interface Bundle {
  from: [number, number, number];
  to: [number, number, number];
  at: [number, number];
  size: number;
  strands: number;
  show: number;
  // Below 1 the belly sits nearer the start, as in a calf.
  belly?: number;
}

interface Limb {
  from: [number, number, number];
  to: [number, number, number];
  wide: number;
  deep: number;
  strands: number;
  belly: number;
}

const LIMBS: Limb[] = [
  { from: [1.75, -3.1, 0], to: [1.75, -6.6, 0], wide: 0.56, deep: 0.5, strands: 15, belly: 0.85 },
  { from: [1.75, -6.6, 0], to: [1.65, -9.0, 0], wide: 0.4, deep: 0.36, strands: 12, belly: 0.65 },
  { from: [3.45, 4.1, 0], to: [4.2, 1.2, 0], wide: 0.27, deep: 0.28, strands: 11, belly: 0.9 },
  { from: [4.2, 1.2, 0], to: [4.8, -2.2, 0], wide: 0.23, deep: 0.24, strands: 10, belly: 0.6 },
];

function bundles(): Bundle[] {
  const list: Bundle[] = [];
  for (const { from, to, wide, deep, strands, belly } of LIMBS) {
    // Six muscles in a ring leave the middle of the limb open for the bone.
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      list.push({ from, to, at: [Math.cos(a) * wide, Math.sin(a) * deep], size: wide * 0.42, strands, show: 1, belly });
    }
  }
  for (let i = 0; i < 6; i++) {
    const y = 3.95 - i * 0.34;
    list.push({ from: [0.16, y, 1.12], to: [3.05, 3.95 - i * 0.1, 0.55], at: [0, 0.1], size: 0.13, strands: 8, show: 0.3, belly: 0.9 });
  }
  for (let row = 0; row < 4; row++) {
    const y = 1.55 - row * 0.98;
    list.push({ from: [0.38, y, 1.22], to: [0.38, y - 0.9, 1.22], at: [0, 0], size: 0.25, strands: 12, show: 0.2 });
  }
  return list;
}

function fibres(): THREE.InstancedBufferGeometry {
  const a: number[] = [];
  const b: number[] = [];
  const bundle: number[] = [];
  const strand: number[] = [];
  const look: number[] = [];
  for (const side of [1, -1]) {
    for (const s of bundles()) {
      for (let i = 0; i < s.strands; i++) {
        const r = Math.sqrt((i + 0.5) / s.strands) * s.size;
        const turn = i * 2.39996;
        a.push(s.from[0] * side, s.from[1], s.from[2]);
        b.push(s.to[0] * side, s.to[1], s.to[2]);
        bundle.push(s.at[0] * side, 0, s.at[1]);
        strand.push(Math.cos(turn) * r, 0, Math.sin(turn) * r);
        look.push(Math.abs(Math.sin(look.length * 12.9898) * 43758.5453) % 1, s.show, s.belly ?? 1);
      }
    }
  }
  const base = new THREE.CylinderGeometry(1, 1, 1, 4, 12, true).translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  for (const [name, data] of Object.entries({ aA: a, aB: b, aBundle: bundle, aStrand: strand, aLook: look })) {
    geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), 3));
  }
  geo.instanceCount = a.length / 3;
  return geo;
}

function sleeves(): THREE.BufferGeometry {
  return mergeGeometries(
    [1, -1].flatMap((side) =>
      LIMBS.map(({ from, to, wide }) => {
        const at = (p: [number, number, number]) => new THREE.Vector3(p[0] * side, p[1], p[2]);
        const r = wide * 1.5;
        return vessel(new THREE.LineCurve3(at(from), at(to)), 30, taper([[0, r * 0.75], [0.38, r], [1, r * 0.6]], 0.12, 0.12), 20);
      }),
    ),
  );
}

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    uniforms: { uWork: { value: 0 }, uBurn: { value: 0 }, uPhase: { value: 0 }, uBoost: { value: 1 } },
  });
  const mesh = new THREE.Mesh(fibres(), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const glass = glassMaterial(PALETTE.tint.muscle, { rim: 0.2, base: 0.01, power: 2.6 });
  const sleeve = new THREE.Mesh(sleeves(), glass);
  sleeve.renderOrder = 6;
  group.add(mesh, sleeve);

  return {
    group,
    pickables: [sleeve],
    update(v, _time, dt) {
      const work = THREE.MathUtils.clamp((v.shares.muscle - 0.21) / 0.49, 0, 1);
      mat.uniforms.uWork.value = work;
      mat.uniforms.uBurn.value = THREE.MathUtils.clamp((v.lactate - 2) / 8, 0, 1);
      mat.uniforms.uPhase.value += dt * (0.12 + 1.3 * work);
    },
    setSelected(on) {
      mat.uniforms.uBoost.value = on ? 1.5 : 1;
      glass.uniforms.uPulse.value = on ? 0.15 : 0;
    },
  };
};
