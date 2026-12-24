import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { tube } from './shapes.ts';

const DOCKS = 40;
const BLOCKS = 5;

function foldedDome(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 144, 96);
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const { x, y, z } = p;
    const ax = Math.abs(x);
    const bend = 1.5 * Math.sin(2.7 * y + 1.9 * z) + 1.2 * Math.sin(3.1 * z - 2.2 * ax + 1);
    const ridge = Math.abs(Math.sin(5.4 * ax + 4.6 * y + bend * 1.2) * 0.6 + Math.sin(6.2 * z - 5.2 * y + bend * 1.5) * 0.5);
    const split = Math.exp(-(x * x) / 0.006) * THREE.MathUtils.smoothstep(y, -0.5, 0.1);
    const r = 0.88 + 0.15 * Math.sqrt(ridge) - 0.17 * split;
    const flat = y < 0 ? 0.82 : 1;
    pos.setXYZ(i, x * r * 1.15, y * r * 0.95 * flat, z * r);
  }
  geo.computeVertexNormals();
  return geo;
}

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  group.position.set(...SPOTS.brain.pos);

  const glass = glassMaterial(PALETTE.tint.brain, { rim: 0.6, base: 0.02, power: 1.7 });
  const dome = new THREE.Mesh(foldedDome(), glass);
  dome.renderOrder = 2;
  group.add(dome);

  // One city per slab, so light can travel from slab to slab.
  const cities = Array.from({ length: BLOCKS }, (_, i) => {
    const x0 = -1 + (i * 2) / BLOCKS;
    const city = new City({
      count: i === 0 || i === BLOCKS - 1 ? 30 : 58,
      inside: (x, y, z) => (x / 1.0) ** 2 + (y / (y < 0 ? 0.66 : 0.82)) ** 2 + (z / 0.86) ** 2 < 1,
      min: [x0, -0.66, -0.86],
      max: [x0 + 2 / BLOCKS, 0.82, 0.86],
      tint: PALETTE.tint.brain,
      width: [0.07, 0.16],
      fill: [0.15, 0.95],
      density: 23,
      seed: 11 + i,
    });
    group.add(city.mesh);
    return { city, x: x0 + 1 / BLOCKS };
  });

  const crewMat = glassMaterial(PALETTE.vein, { rim: 0.0, base: 0.3, power: 1 });
  crewMat.blending = THREE.AdditiveBlending;
  const crew = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 20), crewMat);
  crew.renderOrder = 1;
  group.add(crew);

  const ringAt = (a: number, y = -0.66) => new THREE.Vector3(Math.sin(a) * 1.13, y, Math.cos(a) * 1.08);
  const cups: THREE.BufferGeometry[] = [tube(Array.from({ length: 32 }, (_, i) => ringAt((i / 32) * Math.PI * 2, -0.72)), 0.018, 96, 6, true)];
  const lamps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.043, 2), new THREE.MeshBasicMaterial(), DOCKS);
  const empty = new THREE.Color(PALETTE.tint.brain).multiplyScalar(0.1);
  for (let i = 0; i < DOCKS; i++) {
    const at = ringAt((i / DOCKS) * Math.PI * 2);
    cups.push(new THREE.CylinderGeometry(0.05, 0.03, 0.045, 8, 1, true).translate(at.x, at.y - 0.03, at.z));
    lamps.setMatrixAt(i, new THREE.Matrix4().setPosition(at));
    lamps.setColorAt(i, empty);
  }
  const ringMat = glassMaterial(PALETTE.tint.brain, { rim: 0.6, base: 0.4 });
  ringMat.side = THREE.DoubleSide;
  const ring = new THREE.Mesh(mergeGeometries(cups), ringMat);
  group.add(ring, lamps);

  const tired = new THREE.Color(PALETTE.vein).multiplyScalar(1.7);
  const coffee = new THREE.Color(PALETTE.window).multiplyScalar(1.9);
  const shade = new THREE.Color();
  const domeColor = glass.uniforms.uColor.value as THREE.Color;
  const domeCalm = domeColor.clone();
  const domeGold = new THREE.Color(PALETTE.window);

  let rest = 0;
  let selected = 0;
  return {
    group,
    pickables: [dome, ring, ...cities.map((c) => c.city.mesh)],
    setSelected(on) {
      selected = on ? 0.18 : 0;
    },
    update(v, time, dt) {
      // awakeHours is 0 only during sleep. Melatonin can read 1 while awake.
      const asleep = v.awakeHours === 0 ? 1 : 0;
      rest += (asleep - rest) * (1 - Math.exp(-dt * 1.6));

      const sweep = -1.5 + ((time * 0.22) % 1) * 3;
      const drift = 0.13 + 0.05 * Math.sin(time * 0.5);
      for (const { city, x } of cities) {
        const lit = Math.exp(-((x - sweep) ** 2) / 0.07);
        city.setActivity(THREE.MathUtils.lerp(Math.min(1, v.feel + 0.25 * v.block), drift + 0.6 * lit, rest));
        city.setBoost(THREE.MathUtils.lerp(0.55 + 0.45 * v.feel + 0.7 * v.block, 0.35 + 0.8 * lit, rest));
        city.tick(time);
      }
      const slice = Math.sqrt(Math.max(0, 1 - (sweep / 1.05) ** 2));
      crew.visible = rest > 0.02 && slice > 0;
      crew.position.x = sweep;
      crew.scale.set(0.09, 0.84 * slice + 0.001, 0.9 * slice + 0.001);
      crewMat.uniforms.uBase.value = 0.4 * rest;
      const swell = 0.5 + 0.5 * Math.sin(time * 1.8);
      domeColor.lerpColors(domeCalm, domeGold, Math.min(1, 1.6 * v.block) * (0.75 + 0.25 * swell));
      glass.uniforms.uPulse.value = 0.05 * v.feel * (1 - rest) + 0.28 * v.block * swell + selected;

      const gold = Math.round(DOCKS * v.block);
      const blue = Math.round(DOCKS * v.sleepPressure * (1 - 0.75 * v.block));
      const ease = 1 - Math.exp(-dt * 4);
      for (let i = 0; i < DOCKS; i++) {
        // 17 shares no factor with 40, so each kind spreads round the whole ring and the front alone shows the right mix.
        const rank = (i * 17) % DOCKS;
        lamps.getColorAt(i, shade);
        lamps.setColorAt(i, shade.lerp(rank < gold ? coffee : rank < gold + blue ? tired : empty, ease));
      }
      lamps.instanceColor!.needsUpdate = true;
    },
  };
};
