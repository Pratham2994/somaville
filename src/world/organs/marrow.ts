import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { dots, limb, seeded, tube } from './shapes.ts';

const SPARKS = 200;
const THIGH_X = Math.abs(SPOTS.marrow.pos[0]);
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function knob(at: THREE.Vector3, r: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, 12, 8).translate(at.x, at.y, at.z);
}

function bone(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry[] {
  const mid = a.clone().lerp(b, 0.5);
  return [limb(a, mid, r * 1.25, r * 0.85, 10), limb(mid, b, r * 0.85, r * 1.25, 10), knob(a, r * 1.6), knob(b, r * 1.6)];
}

const RIB_WIDTH = [1.15, 1.6, 1.95, 2.15, 2.27, 2.33, 2.33, 2.28, 2.15, 1.95];

function sideOfFrame(s: -1 | 1): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  RIB_WIDTH.forEach((w, i) => {
    const reach = (i < 7 ? 0.95 : 0.95 - (i - 6) * 0.11) * Math.PI;
    const arc = Array.from({ length: 12 }, (_, k) => {
      const a = (k / 11) * reach;
      return v3(s * w * Math.sin(a), 4.6 - i * 0.33 - 0.85 * (a / Math.PI) ** 1.4 * (0.5 + i * 0.06), -1.0 * Math.cos(a));
    });
    parts.push(tube(arc, 0.036, 26, 5));
  });

  const elbow = v3(s * 4.2, 0.75, 0);
  const wrist = v3(s * 4.85, -2.3, 0);
  parts.push(tube([v3(s * 0.2, 4.45, 0.95), v3(s * 1.5, 4.75, 0.75), v3(s * 3.4, 4.5, 0.1)], 0.055, 16, 6));
  parts.push(...bone(v3(s * 3.6, 4.3, 0), elbow, 0.12));
  parts.push(limb(elbow, wrist, 0.085, 0.06), limb(v3(s * 4.36, 0.65, 0.12), v3(s * 4.98, -2.3, 0.05), 0.06, 0.08), knob(wrist, 0.12));
  for (let f = 0; f < 5; f++) {
    const x = s * (4.8 + f * 0.1);
    const tip = f === 0 ? v3(s * 4.62, -2.85, 0.15) : v3(s * (4.86 + f * 0.11), -3.2 - (f === 2 || f === 3 ? 0.1 : 0), 0);
    parts.push(limb(v3(x, -2.42, 0), tip, 0.035, 0.022, 5));
  }

  const knee = v3(s * 1.7, -6.6, 0);
  const ankle = v3(s * 1.7, -8.85, -0.1);
  parts.push(limb(v3(s * 0.95, -2.75, -0.1), v3(s * 1.5, -3.25, 0), 0.14, 0.16, 8));
  parts.push(knob(v3(s * THIGH_X, -3.35, 0), 0.32), knob(v3(s * THIGH_X, -6.55, 0), 0.32));
  parts.push(new THREE.CylinderGeometry(0.29, 0.29, 3.2, 20, 1, true).translate(s * THIGH_X, -4.95, 0));
  parts.push(knob(v3(s * 1.66, -6.68, 0.28), 0.14));
  parts.push(...bone(v3(knee.x, -6.95, 0), ankle, 0.13), limb(v3(s * 1.95, -7.0, 0), v3(s * 1.92, -8.8, -0.1), 0.05, 0.05));
  for (let t = 0; t < 4; t++) parts.push(limb(v3(s * (1.62 + t * 0.07), -8.95, 0), v3(s * (1.45 + t * 0.2), -9.35, 0.85), 0.06, 0.035, 5));
  parts.push(limb(ankle, v3(s * 1.7, -9.3, -0.4), 0.13, 0.11, 8));

  parts.push(tube([v3(s * 0.25, -2.0, -0.95), v3(s * 0.95, -1.55, -0.8), v3(s * 1.75, -1.75, -0.2), v3(s * 1.85, -2.2, 0.25)], 0.1, 20, 8));
  parts.push(tube([v3(s * 0.25, -2.3, -0.9), v3(s * 1.0, -2.6, -0.45), v3(s * 0.85, -3.05, 0.2), v3(0, -3.12, 0.58)], 0.085, 20, 7));
  parts.push(tube([v3(s * 0.9, -2.85, 0.0), v3(s * 0.8, -3.45, -0.2), v3(s * 0.35, -3.5, 0.15), v3(s * 0.15, -3.15, 0.5)], 0.065, 16, 6));
  parts.push(limb(v3(s * 1.8, -2.15, 0.2), v3(s * 0.98, -2.75, 0), 0.08, 0.13, 7));
  parts.push(tube([v3(s * 1.05, 6.85, -0.15), v3(s * 0.95, 6.35, 0.05), v3(s * 0.55, 6.08, 0.65), v3(0, 6.02, 0.85)], 0.05, 18, 6));
  return parts;
}

function spine(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 25; i++) {
    const y = 5.4 - (i * 8) / 24;
    const r = 0.13 + i * 0.0055;
    parts.push(new THREE.CylinderGeometry(r, r, 0.2, 10).translate(0, y, -1));
    parts.push(limb(v3(-r * 2, y, -1.1), v3(r * 2, y, -1.1), 0.035, 0.035, 5), limb(v3(0, y, -1.1), v3(0, y - 0.1, -1.38), 0.05, 0.025, 5));
  }
  return parts;
}

export const create: OrganFactory = () => {
  const group = new THREE.Group();

  const frameMat = glassMaterial(PALETTE.tint.marrow, { rim: 0.16, base: 0.02, power: 1.6 });
  // Only an outline: a full glass skull would fog the brain.
  const skull = new THREE.TorusGeometry(1, 0.03, 6, 72).scale(1.28, 1.24, 1).translate(0, 7.66, 0);
  const sternum = new THREE.CapsuleGeometry(0.13, 1.7, 4, 10).scale(1.1, 1, 0.5).translate(0, 3.35, 1.02);
  const frame = new THREE.Mesh(mergeGeometries([skull, sternum, ...spine(), ...sideOfFrame(-1), ...sideOfFrame(1)]), frameMat);
  frame.renderOrder = -1;
  // The ribs cross the lungs and must not take their clicks.
  frame.userData.headStart = -2;
  group.add(frame);

  const rods: [THREE.Vector3, THREE.Vector3][] = [
    [v3(0, 2.6, 1.02), v3(0, 4.1, 1.02)],
    ...[-1, 1].flatMap((s): [THREE.Vector3, THREE.Vector3][] => [
      [v3(s * THIGH_X, -6.4, 0), v3(s * THIGH_X, -3.45, 0)],
      [v3(s * 0.95, -1.56, -0.8), v3(s * 1.72, -1.75, -0.22)],
    ]),
  ];
  const red = new THREE.Color(PALETTE.artery);
  const coreMat = glassMaterial(red.clone().lerp(new THREE.Color(PALETTE.window), 0.35).multiplyScalar(1.3), { rim: 0.2, base: 0.8, power: 1.3 });
  const cores = new THREE.Mesh(mergeGeometries(rods.map(([a, b], i) => {
    // Thinner in the breastbone, which sits in front of the heart.
    const r = i === 0 ? 0.04 : 0.075;
    return limb(a, b, r, r, 10);
  })), coreMat);
  cores.userData.headStart = 1.2;
  group.add(cores);

  const city = new City({
    count: 90,
    inside: (x, y, z) => {
      const r = Math.hypot(Math.abs(x) - THIGH_X, z);
      return r < 0.25 && r > 0.1 && z < 0.09 && Math.abs(y) < 1.5;
    },
    min: [-THIGH_X - 0.24, -1.5, -0.24],
    max: [THIGH_X + 0.24, 1.5, 0.24],
    tint: 0x8a4a3a,
    width: [0.04, 0.075],
    fill: [0.08, 0.75],
    density: 30,
    seed: 3,
  });
  city.mesh.position.y = -4.95;
  city.setActivity(0.55);
  group.add(city.mesh);

  const rand = seeded(13);
  const births = Array.from({ length: SPARKS }, (_, i) => {
    // Most sparks come from the thigh bones, where the factory is on show.
    const [a, b] = rods[[1, 3, 1, 3, 0, 2, 4][i % 7]];
    const turn = rand() * Math.PI * 2;
    return { from: a.clone().lerp(b, rand()), dx: Math.cos(turn), dz: Math.sin(turn), start: rand() };
  });
  const sparks = dots(new Float32Array(SPARKS * 3), 0.42, red.clone().multiplyScalar(2));
  group.add(sparks);

  let selected = 0;
  return {
    group,
    pickables: [frame, cores, city.mesh],
    setSelected(on) {
      selected = on ? 1 : 0;
    },
    update(_v, time) {
      frameMat.uniforms.uPulse.value = 0.35 * selected;
      coreMat.uniforms.uPulse.value = 0.15 + 0.12 * Math.sin(time * 1.3) + 0.4 * selected;
      const at = sparks.geometry.attributes.position;
      const shade = sparks.geometry.attributes.color;
      for (let i = 0; i < SPARKS; i++) {
        const s = births[i];
        const age = (s.start + time * 0.22) % 1;
        const out = 0.08 + 0.55 * age;
        at.setXYZ(i, s.from.x + s.dx * out, s.from.y + 0.7 * age * age, s.from.z + s.dz * out);
        const glow = Math.min(1, age * 8) * (1 - age);
        shade.setXYZ(i, glow, glow, glow);
      }
      at.needsUpdate = true;
      shade.needsUpdate = true;
      city.tick(time);
    },
  };
};
