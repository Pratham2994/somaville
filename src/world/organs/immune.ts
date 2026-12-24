import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE } from '../layout.ts';
import { dots, seeded } from './shapes.ts';

const CELLS = 220;
const STEPS = 100;
const THYMUS = new THREE.Vector3(0, 4.4, 0.55);
const SPLEEN = new THREE.Vector3(2.15, 0.8, -0.2);
const NODES = [
  [0.8, 5.5, 0.15],
  [2.9, 3.4, 0.1],
  [1.0, -3.2, 0.3],
].flatMap(([x, y, z]) => [new THREE.Vector3(-x, y, z), new THREE.Vector3(x, y, z)]);
const [NECK_L, NECK_R, ARM_L, ARM_R, GROIN_L, GROIN_R] = NODES;

function thymusGeometry(): THREE.BufferGeometry {
  return mergeGeometries(
    [-1, 1].map((side) => {
      const lobe = new THREE.SphereGeometry(1, 28, 24);
      const pos = lobe.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const lumps = 1 + 0.06 * Math.sin(y * 9) * Math.sin(pos.getX(i) * 7 + pos.getZ(i) * 5);
        pos.setXYZ(i, pos.getX(i) * 0.2 * (1 - 0.35 * y) * lumps, y * 0.42, pos.getZ(i) * 0.14 * lumps);
      }
      lobe.computeVertexNormals();
      return lobe.rotateZ(side * 0.32).translate(THYMUS.x + side * 0.21, THYMUS.y, THYMUS.z);
    }),
  );
}

function spleenGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // The hollow side of the bean faces the stomach.
    pos.setXYZ(i, pos.getX(i) * 0.33 - 0.2 * y * y, y * 0.62, pos.getZ(i) * 0.36);
  }
  geo.computeVertexNormals();
  return geo.translate(0.08, 0, 0).rotateZ(-0.25);
}

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const tint = PALETTE.tint.immune;

  const organMat = glassMaterial(tint, { rim: 0.85, base: 0.2, power: 1.7 });
  const thymus = new THREE.Mesh(thymusGeometry(), organMat);
  const spleen = new THREE.Mesh(spleenGeometry(), organMat);
  spleen.position.copy(SPLEEN);
  thymus.renderOrder = spleen.renderOrder = 2;
  group.add(thymus, spleen);

  const pill = (x: number, y: number, turn: number, size: number) => new THREE.CapsuleGeometry(0.1 * size, 0.13 * size, 5, 12).rotateZ(turn).translate(x, y, 0);
  const cluster = mergeGeometries([pill(0, 0, 0.3, 1), pill(0.17, -0.19, -0.5, 0.7), pill(-0.15, -0.21, 0.9, 0.62)]);
  const nodeMat = glassMaterial(new THREE.Color(tint).multiplyScalar(1.1), { rim: 0.7, base: 0.3, power: 1.5 });
  const nodes = NODES.map((at) => {
    const node = new THREE.Mesh(cluster, nodeMat);
    node.position.copy(at);
    group.add(node);
    return node;
  });
  const coreColor = new THREE.Color(tint);
  const cores = dots(new Float32Array(NODES.flatMap((n) => [n.x, n.y - 0.06, n.z])), 1, coreColor.clone());
  group.add(cores);

  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const routes = [
    [NECK_L, v3(-0.5, 5.0, 0.4), THYMUS, v3(0.5, 5.0, 0.4), NECK_R],
    [ARM_L, v3(-2.2, 4.3, 0.5), v3(-1, 4.7, 0.6), THYMUS],
    [ARM_R, v3(2.2, 4.3, 0.5), v3(1, 4.7, 0.6), THYMUS],
    [ARM_R, v3(2.7, 2.2, 0.2), SPLEEN],
    [SPLEEN, v3(2.2, -0.6, 0), v3(1.9, -2, 0.2), GROIN_R],
    [ARM_L, v3(-2.6, 1.8, 0.2), v3(-2.3, -0.6, 0.1), v3(-1.9, -2.2, 0.2), GROIN_L],
    [GROIN_L, v3(0, -3.5, 0.4), GROIN_R],
  ].map((points) => new THREE.CatmullRomCurve3(points));
  const lanes = routes.map((r) => r.getSpacedPoints(STEPS));
  const vesselMat = glassMaterial(tint, { rim: 0.2, base: 0.12, power: 1.5 });
  group.add(new THREE.Mesh(mergeGeometries(routes.map((r) => new THREE.TubeGeometry(r, 40, 0.022, 5))), vesselMat));

  const rand = seeded(97);
  const guards = Array.from({ length: CELLS }, (_, i) => ({
    lane: lanes[i % lanes.length],
    start: rand(),
    pace: (0.6 + rand() * 0.8) * (rand() < 0.5 ? -1 : 1),
    wide: 0.03 + rand() * 0.11,
    phase: rand() * 6.28,
  }));
  const cells = dots(new Float32Array(CELLS * 3), 0.36, new THREE.Color(PALETTE.white).lerp(coreColor, 0.45).multiplyScalar(1.8));
  group.add(cells);
  let walked = 0;

  const city = new City({
    count: 60,
    inside: (x, y, z) => ((x + 0.02) / 0.24) ** 2 + (y / 0.52) ** 2 + (z / 0.28) ** 2 < 1,
    min: [-0.28, -0.52, -0.28],
    max: [0.28, 0.52, 0.28],
    tint,
    width: [0.035, 0.075],
    fill: [0.25, 0.85],
    density: 36,
    seed: 5,
  });
  city.mesh.position.copy(SPLEEN);
  group.add(city.mesh);

  let selected = 0;
  return {
    group,
    pickables: [thymus, spleen, city.mesh, ...nodes],
    setSelected(on) {
      selected = on ? 0.25 : 0;
    },
    update(v, time, dt) {
      const alarm = v.cytokine;
      const throb = alarm * 0.12 * Math.sin(time * 3);
      for (const node of nodes) node.scale.setScalar(1 + 0.9 * alarm);
      nodeMat.uniforms.uPulse.value = 0.05 + 0.25 * alarm + throb + selected;
      organMat.uniforms.uPulse.value = 0.18 * alarm + selected;
      cores.material.size = 2 + 1.6 * alarm;
      cores.material.color.copy(coreColor).multiplyScalar(0.35 + 0.35 * alarm + throb);

      walked += dt * (0.035 + 0.13 * alarm);
      const out = cells.geometry.attributes.position;
      const count = Math.round(110 + (CELLS - 110) * alarm);
      cells.geometry.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
        const g = guards[i];
        const along = THREE.MathUtils.euclideanModulo(g.start + walked * g.pace, 1) * STEPS;
        const k = Math.floor(along);
        const a = g.lane[k];
        const b = g.lane[k + 1];
        const f = along - k;
        const wobble = g.phase + time * 0.9;
        out.setXYZ(
          i,
          a.x + (b.x - a.x) * f + g.wide * Math.sin(wobble),
          a.y + (b.y - a.y) * f + g.wide * Math.cos(wobble * 0.8),
          a.z + (b.z - a.z) * f + g.wide * Math.sin(wobble * 0.6),
        );
      }
      out.needsUpdate = true;

      city.setActivity(0.4 + 0.6 * alarm);
      city.tick(time);
    },
  };
};
