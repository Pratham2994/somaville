import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE } from '../layout.ts';
import { breath } from '../rhythm.ts';
import { dots, limb, seeded } from './shapes.ts';

const SPLIT = new THREE.Vector3(0, 4.2, 0);
const ALVEOLI = 2000;
const VIRUSES = 200;

const groove = (d: number) => Math.exp(-(d * d) / 0.0035);

// Turns a unit sphere direction into a point on one lung. side -1 is screen-left (three lobes), 1 is screen-right (two lobes, heart notch).
function onLung(p: THREE.Vector3, side: -1 | 1): THREE.Vector3 {
  const h = Math.hypot(p.x, p.z) || 1;
  const ring = (1 - Math.abs(p.y) ** 2.8) ** 0.45;
  const taper = 1 - 0.36 * ((p.y + 1) / 2) ** 2.2;
  let out = (p.x / h) * ring * side;
  const front = (p.z / h) * ring;
  const inner = Math.max(0, -out);
  if (out < 0) out *= 0.82;
  let y = p.y;
  if (y < -0.5) y += 0.3 * (1 - ring) * ((-y - 0.5) / 0.5);

  const oblique = y + 0.3 + 0.55 * front - 0.12 * out;
  const level = y - 0.12 + 0.05 * front;
  let cut = groove(oblique);
  if (side < 0 && oblique > 0) cut = Math.max(cut, groove(level) * Math.min(1, oblique * 6));
  const r = taper * (1 - 0.13 * cut);

  const [centre, half] = side < 0 ? [1.16, 1.0] : [1.38, 0.82];
  let x = centre + out * half * r;
  if (side > 0) x += 0.62 * inner * Math.exp(-((y + 0.38) ** 2) / 0.12) * (0.6 + 0.4 * Math.max(0, front));
  return p.set(x * side, 2.95 + y * 1.42, 0.05 + front * 0.82 * r);
}

function lungGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 72, 64);
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    onLung(p.fromBufferAttribute(pos, i), side);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Splits the air sacs in two again and again, and runs a pipe to the middle of each half, so the tree fills its lobe.
function grow(sacs: THREE.Vector3[], from: THREE.Vector3, radius: number, depth: number, pipes: THREE.BufferGeometry[], joints: THREE.Vector3[]): void {
  const mid = new THREE.Vector3();
  for (const s of sacs) mid.addScaledVector(s, 1 / sacs.length);
  const end = from.clone().lerp(mid, depth === 0 ? 0.9 : 0.55);
  pipes.push(limb(from, end, radius, radius * 0.74, depth > 4 ? 7 : 4));
  joints.push(end);
  if (depth === 0) {
    for (const s of sacs) s.lerp(end, 0.4);
    return;
  }
  const box = new THREE.Box3().setFromPoints(sacs).getSize(new THREE.Vector3());
  const axis = box.x > box.y && box.x > box.z ? 'x' : box.y > box.z ? 'y' : 'z';
  sacs.sort((a, b) => a[axis] - b[axis]);
  const half = sacs.length >> 1;
  grow(sacs.slice(0, half), end, radius * 0.74, depth - 1, pipes, joints);
  grow(sacs.slice(half), end, radius * 0.74, depth - 1, pipes, joints);
}

function virusGeometry(): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(0.6, 1);
  const knobs = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const parts = [ball];
  const seen = new Set<string>();
  const p = new THREE.Vector3();
  for (let i = 0; i < knobs.count; i++) {
    p.fromBufferAttribute(knobs, i);
    const key = p.toArray().map((n) => n.toFixed(2)).join();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(new THREE.OctahedronGeometry(0.2, 0).translate(p.x, p.y, p.z));
  }
  return mergeGeometries(parts);
}

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  // Everything below the split swells away from the split, so the pipes stay joined to the windpipe.
  const swell = new THREE.Group();
  swell.position.copy(SPLIT);
  const inner = new THREE.Group();
  inner.position.copy(SPLIT).negate();
  swell.add(inner);
  group.add(swell);

  const glass = glassMaterial(PALETTE.tint.lungs, { rim: 0.75, base: 0.045, power: 2.1 });
  const shell = new THREE.Mesh(mergeGeometries([lungGeometry(-1), lungGeometry(1)]), glass);
  shell.renderOrder = 2;
  inner.add(shell);

  const rand = seeded(41);
  const pipes: THREE.BufferGeometry[] = [];
  const joints: THREE.Vector3[] = [];
  const sacs: THREE.Vector3[] = [];
  for (const side of [-1, 1] as const) {
    const own = Array.from({ length: ALVEOLI / 2 }, () => {
      const p = new THREE.Vector3(rand() - 0.5, rand() * 2 - 1, rand() - 0.5);
      const flat = Math.sqrt(1 - p.y * p.y) / Math.hypot(p.x, p.z);
      p.set(p.x * flat, p.y * 0.97, p.z * flat);
      const axis = new THREE.Vector3(side < 0 ? -1.15 : 1.45, 2.95 + p.y * 1.3, 0.05);
      return onLung(p, side).lerp(axis, 1 - 0.93 * Math.sqrt(rand()));
    });
    sacs.push(...own);
    const root = new THREE.Vector3(side * 0.62, 3.62, -0.05);
    pipes.push(limb(SPLIT, root, 0.13, 0.105, 9));
    grow(own, root, 0.1, 7, pipes, joints);
  }
  const airMat = glassMaterial(new THREE.Color(PALETTE.tint.lungs).multiplyScalar(1.0), { rim: 0.2, base: 0.8, power: 1.4 });
  airMat.depthWrite = true;
  inner.add(new THREE.Mesh(mergeGeometries(pipes), airMat));

  const trachea = [limb(new THREE.Vector3(0, 5.9, 0), SPLIT, 0.12, 0.13, 10)];
  for (let i = 0; i < 13; i++) trachea.push(new THREE.TorusGeometry(0.145, 0.024, 5, 16).rotateX(Math.PI / 2).translate(0, 5.86 - i * 0.125, 0));
  const windpipe = new THREE.Mesh(mergeGeometries(trachea), airMat);
  group.add(windpipe);

  const sacColor = new THREE.Color(PALETTE.tint.lungs).lerp(new THREE.Color(PALETTE.white), 0.25);
  const alveoli = dots(new Float32Array(sacs.flatMap((s) => s.toArray())), 0.26, sacColor.clone());
  inner.add(alveoli);

  const domeGeo = new THREE.SphereGeometry(1, 48, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(2.3, 0.6, 1.15);
  const domeMat = glassMaterial(PALETTE.artery, { rim: 0.16, base: 0.03, power: 2.4 });
  domeMat.side = THREE.DoubleSide;
  const dome = new THREE.Mesh(domeGeo, domeMat);
  group.add(dome);

  const virusHomes = Array.from({ length: VIRUSES }, () => {
    const home = joints[Math.floor(rand() ** 1.6 * joints.length)].clone();
    return home.add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() * 0.7 - 0.1).multiplyScalar(0.2));
  });
  const viruses = new THREE.InstancedMesh(virusGeometry(), new THREE.MeshBasicMaterial({ color: PALETTE.virus }), VIRUSES);
  viruses.count = 0;
  viruses.frustumCulled = false;
  inner.add(viruses);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const spin = new THREE.Vector3(0.6, 0.7, 0.38).normalize();

  const city = new City({
    count: 100,
    // The right-hand strip stops at the heart notch.
    inside: (x, y, z) => (x < 0 || x > 1.28) && ((Math.abs(x) - 1.35) / 0.68) ** 2 + (y / 1.16) ** 2 + (z / 0.66) ** 2 < 1,
    min: [-2, -1.4, -0.66],
    max: [2, 1.1, 0.66],
    tint: PALETTE.tint.lungs,
    width: [0.05, 0.11],
    fill: [0.05, 0.24],
    seed: 21,
  });
  city.mesh.position.set(0, 2.95, 0.05);
  group.add(city.mesh);

  let selected = 0;
  return {
    group,
    pickables: [shell, windpipe, city.mesh],
    setSelected(on) {
      selected = on ? 0.18 : 0;
    },
    update(v, time) {
      const air = breath();
      const oxygen = 1 - 0.14 * Math.max(0, 98 - v.spo2);
      swell.scale.set(1 + 0.045 * air, 1 + 0.09 * air, 1 + 0.06 * air);
      dome.position.y = 1.0 - 0.16 * air;
      dome.scale.y = 1 - 0.2 * air;
      glass.uniforms.uPulse.value = 0.07 * air + selected;
      airMat.uniforms.uPulse.value = 0.35 * air * oxygen;
      alveoli.material.color.copy(sacColor).multiplyScalar((0.22 + 0.6 * air) * oxygen);

      viruses.count = Math.round(VIRUSES * THREE.MathUtils.clamp(v.virusLog / 5.5, 0, 1));
      for (let i = 0; i < viruses.count; i++) {
        const drift = time * 0.7 + i * 2.4;
        at.copy(virusHomes[i]);
        at.x += 0.04 * Math.sin(drift);
        at.y += 0.04 * Math.cos(drift * 0.8);
        q.setFromAxisAngle(spin, drift);
        viruses.setMatrixAt(i, m.compose(at, q, size.setScalar(0.035 + (i % 5) * 0.006)));
      }
      viruses.instanceMatrix.needsUpdate = true;

      city.setActivity(Math.min(1, v.rr / 45 + 0.25));
      city.setBoost(oxygen);
      city.tick(time);
    },
  };
};
