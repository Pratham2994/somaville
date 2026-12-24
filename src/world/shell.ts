import * as THREE from 'three';
import type { Vitals } from '../sim/vitals.ts';
import { glassMaterial } from './glass.ts';
import { BODY_OUTLINE, PALETTE } from './layout.ts';

const DEPTH = 3;
const BEVEL = 0.2;
const FLUSH = new THREE.Color(PALETTE.artery);
const FEVER = new THREE.Color(0xff7208);

// Extrude gives every facet its own normal. Smooth the walls, but keep the flat caps apart or their long triangles streak.
function smoothWalls(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const caps = geo.groups[0].count;
  const pos = geo.getAttribute('position');
  const normal = geo.getAttribute('normal');
  const sums = new Map<string, THREE.Vector3>();
  const keys: string[] = [];
  const n = new THREE.Vector3();
  for (let i = caps; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    keys.push(key);
    n.fromBufferAttribute(normal, i);
    const sum = sums.get(key);
    if (sum) sum.add(n);
    else sums.set(key, n.clone());
  }
  for (const sum of sums.values()) sum.normalize();
  keys.forEach((key, i) => {
    const s = sums.get(key)!;
    normal.setXYZ(caps + i, s.x, s.y, s.z);
  });
  return geo;
}

export function createShell(): {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  update(v: Vitals, time: number, dt: number): void;
} {
  const right = BODY_OUTLINE.map(([x, y]) => new THREE.Vector3(x, y, 0));
  const left = BODY_OUTLINE.slice(1, -1).reverse().map(([x, y]) => new THREE.Vector3(-x, y, 0));
  let outline = new THREE.CatmullRomCurve3([...right, ...left], true, 'centripetal').getSpacedPoints(560).slice(0, -1);
  // The spline still turns sharply at the sparse control points. Averaging neighbours rounds the head, hands and feet.
  for (let pass = 0; pass < 20; pass++) {
    outline = outline.map((p, i) => p.clone().multiplyScalar(2).add(outline.at(i - 1)!).add(outline[(i + 1) % outline.length]).divideScalar(4));
  }

  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: DEPTH - BEVEL * 2,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelOffset: -BEVEL,
    bevelSegments: 4,
  });
  geo.translate(0, 0, BEVEL - DEPTH / 2);

  const glass = glassMaterial(PALETTE.tint.skin, { rim: 0.22, base: 0.02, power: 1.7 });
  // Added light only, so the glass never dims the organs behind it.
  glass.blending = THREE.AdditiveBlending;
  const body = new THREE.Mesh(smoothWalls(geo), glass);

  const loop = new THREE.BufferGeometry().setFromPoints(outline);
  const z = DEPTH / 2 - BEVEL;
  const contour = (depth: number, opacity: number) => {
    const mat = new THREE.LineBasicMaterial({ transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    const line = new THREE.LineLoop(loop, mat);
    line.position.z = depth;
    return line;
  };
  const front = contour(z, 0.5);
  const back = contour(-z, 0.35);

  const group = new THREE.Group();
  group.add(back, body, front);

  const cool = new THREE.Color(PALETTE.tint.skin).offsetHSL(0, 0.12, -0.12);
  const color = glass.uniforms.uColor.value as THREE.Color;
  let fever = 0;
  let flush = 0;

  return {
    group,
    pickables: [body],
    update(v, time, dt) {
      const k = 1 - Math.exp(-dt * 2);
      fever += (THREE.MathUtils.clamp(v.fever / 2, 0, 1) - fever) * k;
      // Skin gets about 9 percent of the blood at rest and about 16 percent in mild exercise.
      flush += (THREE.MathUtils.clamp((v.shares.skin - 0.09) / 0.07, 0, 1) - flush) * k;
      color.copy(cool).lerp(FLUSH, flush * 0.3).lerp(FEVER, Math.min(1, fever * 1.3));
      glass.uniforms.uPulse.value = fever * (0.18 + 0.14 * Math.sin(time * 1.3));
      front.material.color.copy(color).multiplyScalar(0.75 + fever * 0.9);
      back.material.color.copy(color).multiplyScalar(0.8);
    },
  };
}
