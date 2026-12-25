import * as THREE from 'three';
import type { Figure } from './figure.ts';
import { onlyInside } from './shaders.ts';

export type At = [number, number, number];
export const spot = (...p: At) => new THREE.Vector3(...p);
export const road = (...p: At[]) => new THREE.CatmullRomCurve3(p.map((q) => spot(...q)), false, 'centripetal');
// The same scatter every time.
export const chance = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
export const within = (i: number, k: number, lo: At, hi: At) =>
  spot(...([0, 1, 2].map((a) => lo[a] + (hi[a] - lo[a]) * chance(i, k + a)) as At));

const HEART: At = [0.2, 12.3, 1.35];
// Ways round the body, in anatomy units (10 cm). They follow the big vessels loosely and stay inside the openings.
export const LOOPS = {
  brain: [
    road(HEART, [0.1, 13.1, 1.1], [0.32, 13.9, 1], [0.3, 14.8, 0.9], [0.4, 15.5, 1.1], [0.1, 15.9, 1.25], [0.35, 15.7, 1], [-0.2, 15.6, 1.2], [-0.4, 15.4, 1], [-0.32, 14.6, 0.9], [-0.3, 13.8, 0.95], [-0.15, 13, 1.05], HEART),
    road(HEART, [0.1, 13.1, 1.1], [-0.32, 13.9, 1], [-0.3, 14.8, 0.9], [-0.45, 15.6, 1.1], [-0.1, 16, 1.2], [-0.3, 15.8, 1.1], [0.25, 15.5, 1.2], [0.35, 15.2, 1], [0.3, 14.4, 0.9], [0.2, 13.4, 1], HEART),
  ],
  belly: [
    road(HEART, [0.15, 13, 0.9], [0.1, 12, 0.6], [0.05, 10.7, 0.9], [0.62, 10.35, 1], [0.1, 10.1, 1], [-0.2, 11, 1], [-0.1, 12, 1.1], HEART),
    road(HEART, [0.15, 13, 0.9], [0.1, 12, 0.6], [0.05, 10.7, 0.9], [-0.62, 10.35, 1], [-0.3, 9.4, 1.5], [0.4, 9.2, 1.6], [-0.4, 10.9, 1.3], [-0.1, 12, 1.1], HEART),
  ],
};
// Where the lips are. The pour starts at the cup's lip, just above it, so from every angle the drink goes into the mouth.
export const LIPS: At = [0, 14.6, 1.66];
// The way down ends inside the stomach, not at its door, so the drink always reaches the pool. The stream cuts itself off at the water line.
export const GULLET = road([0.14, 14.66, 1.76], [0.05, 14.6, 1.66], [0.01, 14.52, 1.5], [0, 14.4, 1.15], [0.02, 13.8, 0.75], [0.05, 12.4, 0.8], [0.15, 11.4, 1.1], [0.5, 11.2, 1.35], [0.6, 10.78, 1.42], [0.63, 10.47, 1.45]);
const ALL = [...LOOPS.brain, ...LOOPS.belly];

// Moves goal along a way round the body. Every grain has its own place and pace on it.
export function ride(goal: THREE.Vector3, i: number, now: number, loops = ALL, pace = 1) {
  // The way round must stay between 0 and 1 even when time runs backwards, or the curve is asked for a point it has not got.
  const at = (chance(i, 8) + now * pace * (0.05 + 0.03 * chance(i, 9))) % 1;
  loops[i % loops.length].getPointAt(at < 0 ? at + 1 : at, goal);
  goal.x += 0.22 * (chance(i, 10) - 0.5);
  goal.y += 0.22 * (chance(i, 11) - 0.5);
}

// The front face of the part of the liver that is not cut away.
export const LIVER: At = [-0.62, 11.15, 1.5];

// Boxes of body water, with the share of grains each one holds. Each box sits inside one of the
// cuts, so a grain is not wasted behind skin, and the limb boxes only show while a leg or the arm is open.
const WATER: { share: number; lo: At; hi: At }[] = [
  { share: 0.64, lo: [-0.95, 9.3, 0.7], hi: [1.0, 12.5, 1.78] },
  { share: 0.15, lo: [-0.4, 15.55, 0.75], hi: [0.4, 16.2, 1.5] },
  { share: 0.08, lo: [-0.25, 12.7, 0.8], hi: [0.33, 13.6, 1.25] },
  { share: 0.05, lo: [0.6, 5.05, 0.7], hi: [1.25, 6.0, 1.4] },
  { share: 0.03, lo: [0.7, 2.2, 0.7], hi: [1.14, 3.1, 1.3] },
  { share: 0.05, lo: [-2.3, 11.05, 0.7], hi: [-1.95, 11.85, 1.2] },
];

// Where grain i of a dissolved thing waits. It does not travel the way a grain in the blood does:
// it is in all of his water at once, and only drifts.
export function soak(goal: THREE.Vector3, i: number, now: number) {
  let left = chance(i, 19);
  let box = WATER[0];
  for (const w of WATER) {
    box = w;
    if (left < w.share) break;
    left -= w.share;
  }
  const { lo, hi } = box;
  goal.set(
    lo[0] + (hi[0] - lo[0]) * chance(i, 20) + 0.05 * Math.sin(now * 0.43 + i),
    lo[1] + (hi[1] - lo[1]) * chance(i, 21),
    lo[2] + (hi[2] - lo[2]) * chance(i, 22) + 0.05 * Math.cos(now * 0.37 + i * 1.7),
  );
}

// A ball with knobs, the way a flu virus is usually drawn. It is one skin that grows outwards into twelve knobs,
// never a heap of balls: grains carry no depth test, so faces that lie over each other would flatten the shape.
function spikes(radius: number): THREE.BufferGeometry {
  const corner = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
  const knobs: THREE.Vector3[] = [];
  for (let i = 0; i < corner.count; i++) {
    const p = spot(corner.getX(i), corner.getY(i), corner.getZ(i)).normalize();
    if (!knobs.some((k) => k.dot(p) > 0.99)) knobs.push(p);
  }
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const at = geo.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).normalize();
    const near = knobs.reduce((best, k) => Math.max(best, p.dot(k)), 0);
    p.multiplyScalar(radius * (0.62 + 0.38 * near ** 12)).toArray(at.array as Float32Array, i * 3);
  }
  geo.computeVertexNormals();
  return geo;
}

// place sets where grain i wants to be and returns its size, 0 to 1. It must depend only on the moment, so time can run both ways.
export function createSwarm(
  figure: Figure,
  look: { color: number; count: number; radius: number; enter?: THREE.Vector3; spiky?: boolean },
  place: (i: number, goal: THREE.Vector3) => number,
) {
  const mesh = new THREE.InstancedMesh(
    look.spiky ? spikes(look.radius) : new THREE.SphereGeometry(look.radius, 12, 8),
    new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.35 }),
    look.count,
  );
  onlyInside(mesh.material);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  figure.group.add(mesh);

  const grains = Array.from({ length: look.count }, () => ({ at: spot(...LIPS), put: new THREE.Vector3(), size: 0, here: false }));
  const order = grains.map((_, i) => i);
  const deep = new Float32Array(look.count);
  const goal = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const mv = new THREE.Matrix4();

  // Grains carry no depth test, so the one drawn last wins. The far ones go first.
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const e = mv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld).elements;
    for (const i of order) {
      const { x, y, z } = grains[i].put;
      deep[i] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    order.sort((a, b) => deep[a] - deep[b]);
    order.forEach((i, slot) => {
      const g = grains[i];
      mesh.setMatrixAt(slot, m.makeScale(g.size, g.size, g.size).setPosition(g.put));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    update(now: number, dt: number) {
      const follow = 1 - Math.exp(-dt * 5);
      grains.forEach((g, i) => {
        let size = place(i, goal);
        // One jump to the way in, on the frame the grain arrives. It may not wait for its own
        // size, because the mouth lies behind closed skin, where no grain is ever allowed to grow.
        if (size > 0 && !g.here && look.enter) g.at.copy(look.enter);
        g.here = size > 0;
        // A grain that waits still moves a little.
        goal.y += 0.03 * Math.sin(now * 1.7 + i);
        g.at.lerp(goal, follow);
        if (!figure.isOpen(g.at)) size = 0;
        g.size += (size - g.size) * follow;
        figure.posed(g.put.copy(g.at));
      });
    },
  };
}
