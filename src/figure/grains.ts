import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Figure } from './figure.ts';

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
export const GULLET = road([0.4, 14.83, 2.2], [0.18, 14.86, 2.04], [0.01, 14.7, 1.72], [0, 14.5, 1.1], [0.02, 13.8, 0.75], [0.05, 12.4, 0.8], [0.15, 11.4, 1.1], [0.5, 11.2, 1.35], [0.6, 10.78, 1.42]);
const ALL = [...LOOPS.brain, ...LOOPS.belly];

// Moves goal along a way round the body. Every grain has its own place and pace on it.
export function ride(goal: THREE.Vector3, i: number, now: number, loops = ALL, pace = 1) {
  loops[i % loops.length].getPointAt((chance(i, 8) + now * pace * (0.05 + 0.03 * chance(i, 9))) % 1, goal);
  goal.x += 0.22 * (chance(i, 10) - 0.5);
  goal.y += 0.22 * (chance(i, 11) - 0.5);
}

// A ball with knobs, the way a flu virus is usually drawn.
function spikes(radius: number): THREE.BufferGeometry {
  const parts = [new THREE.IcosahedronGeometry(radius * 0.72, 2)];
  const at = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
  const seen = new Set<string>();
  for (let i = 0; i < at.count; i++) {
    const p = spot(at.getX(i), at.getY(i), at.getZ(i));
    const key = p.toArray().map((x) => x.toFixed(2)).join();
    if (!seen.has(key)) parts.push(new THREE.IcosahedronGeometry(radius * 0.24, 1).translate(...p.multiplyScalar(radius * 0.86).toArray()));
    seen.add(key);
  }
  return mergeGeometries(parts);
}

// place sets where grain i wants to be and returns its size, 0 to 1. It must depend only on the moment, so time can run both ways.
export function createSwarm(
  figure: Figure,
  look: { color: number; count: number; radius: number; enter?: THREE.Vector3; spiky?: boolean },
  place: (i: number, goal: THREE.Vector3) => number,
) {
  const mesh = new THREE.InstancedMesh(
    look.spiky ? spikes(look.radius) : new THREE.SphereGeometry(look.radius, 12, 8),
    new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.35, depthTest: false, transparent: true }),
    look.count,
  );
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  figure.group.add(mesh);

  const grains = Array.from({ length: look.count }, () => ({ at: spot(0, 14.72, 1.75), size: 0 }));
  const goal = new THREE.Vector3();
  const m = new THREE.Matrix4();
  return {
    update(now: number, dt: number) {
      const follow = 1 - Math.exp(-dt * 5);
      grains.forEach((g, i) => {
        let size = place(i, goal);
        if (size > 0 && g.size < 0.01 && look.enter) g.at.copy(look.enter);
        // A grain that waits still moves a little.
        goal.y += 0.03 * Math.sin(now * 1.7 + i);
        g.at.lerp(goal, follow);
        if (!figure.isOpen(g.at)) size = 0;
        g.size += (size - g.size) * follow;
        m.makeScale(g.size, g.size, g.size).setPosition(g.at);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
