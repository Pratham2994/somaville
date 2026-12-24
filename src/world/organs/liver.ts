import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { Flow, paint, solid } from './gut.ts';

export interface Puff {
  geo: THREE.BufferGeometry;
  inside(x: number, y: number, z: number, scale: number): boolean;
}

// Inflates a flat outline (drawn around the origin) into a solid with rounded edges, so the glass rim reads smoothly.
export function puff(outline: [number, number][], depth: number): Puff {
  const N = 256;
  const ring = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true).getPoints(600);
  const reach = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2 - Math.PI;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const best = ring.reduce((p, q) => (q.x * cos + q.y * sin) / q.length() > (p.x * cos + p.y * sin) / p.length() ? q : p);
    reach[i] = best.length();
  }
  const edge = (a: number) => {
    const s = ((a + Math.PI) / (Math.PI * 2)) * N;
    const i = Math.min(N - 1, Math.floor(s));
    return reach[i] + (reach[i + 1] - reach[i]) * (s - i);
  };
  const raw = new THREE.SphereGeometry(1, 144, 32).rotateX(Math.PI / 2);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const geo = mergeVertices(raw, 1e-4);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(y, x);
    const r = Math.min(1, Math.hypot(x, y)) ** 0.75 * edge(a);
    p.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, Math.sign(z) * Math.abs(z) ** 0.75 * depth);
  }
  geo.computeVertexNormals();
  return {
    geo,
    inside(x, y, z, scale) {
      const r = Math.hypot(x, y) / (edge(Math.atan2(y, x)) * scale);
      return r ** 2.67 + Math.abs(z / (depth * scale)) ** 2.67 < 1;
    },
  };
}

const COLS = 12;
const ROWS = 5;
const CRATES = COLS * ROWS;
// The sim caps the store at 120 g, the top of the published range.
const FULL_STORE = 120;

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(...SPOTS.liver.pos);
  group.add(body);

  const shape = puff(
    [[-1.12, -0.45], [-1.2, 0.05], [-1.02, 0.52], [-0.55, 0.78], [0.05, 0.72], [0.7, 0.62], [1.15, 0.5], [1.32, 0.33], [1.18, 0.15], [0.8, 0.0], [0.3, -0.2], [-0.3, -0.5], [-0.82, -0.75]],
    0.66,
  );
  const glass = glassMaterial(PALETTE.tint.liver, { rim: 0.95, base: 0.06, power: 2 });
  const shell = new THREE.Mesh(shape.geo, glass);
  shell.renderOrder = 4;

  const inStock = (x: number, z: number) => x > -1.02 && x < 0.28 && z > 0.16;
  const city = new City({
    count: 260,
    inside: (x, y, z) => !inStock(x, z) && shape.inside(x, y, z, 0.9),
    min: [-1.15, -0.75, -0.6],
    max: [1.35, 0.75, 0.6],
    tint: PALETTE.tint.liver,
    seed: 11,
    width: [0.09, 0.19],
    fill: [0.35, 0.92],
    density: 24,
  });

  const crateAt = (i: number) => new THREE.Vector3(-0.94 + (i % COLS) * 0.105, -0.26 + Math.floor(i / COLS) * 0.135, 0.36);
  const crates = new THREE.InstancedMesh(
    paint(new THREE.BoxGeometry(0.08, 0.09, 0.09), 0xffffff),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    CRATES,
  );
  const m = new THREE.Matrix4();
  for (let i = 0; i < CRATES; i++) crates.setMatrixAt(i, m.setPosition(crateAt(i)));
  const stocked = new THREE.Color();
  const empty = new THREE.Color(0.13, 0.07, 0.04);

  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) =>
    paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  const racks = Array.from({ length: ROWS }, (_, r) => box(1.3, 0.016, 0.14, -0.362, -0.316 + r * 0.135, 0.36, 0xa86a3c));
  const posts = [-1.0, -0.57, -0.15, 0.27].map((x) => box(0.018, 0.72, 0.14, x, 0.02, 0.36, 0x6d4326));
  const dock = [
    box(0.5, 0.05, 0.3, 0.62, -0.2, 0.2, 0x8a5a38),
    box(0.5, 0.04, 0.32, 0.62, 0.0, 0.18, 0xb5652f),
    ...[0.42, 0.62, 0.82].map((x) => box(0.12, 0.13, 0.03, x, -0.1, 0.3, 0x2f9fc0)),
  ];

  const bag = new THREE.Group();
  bag.position.set(-0.12, -0.62, 0.3);
  const sac = new THREE.SphereGeometry(0.17, 20, 16).scale(1, 1.35, 1);
  const bile = new THREE.MeshBasicMaterial({ vertexColors: true });
  const bagGlass = new THREE.Mesh(sac, glassMaterial(0xb8d64a, { rim: 0.9, base: 0.1, power: 1.8 }));
  bagGlass.renderOrder = 3;
  bag.add(new THREE.Mesh(paint(sac.clone().scale(0.78, 0.78, 0.78), 0xffffff), bile), bagGlass);
  const duct = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.12, -0.4, 0.3), new THREE.Vector3(0.25, -0.3, 0.25), new THREE.Vector3(0.75, -0.95, 0.1),
  );
  body.add(city.mesh, crates, solid([...racks, ...posts, ...dock, paint(new THREE.TubeGeometry(duct, 14, 0.022, 6), 0x86992f)]), bag, shell);

  const portal = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, -1.05, 0.2), new THREE.Vector3(-0.08, -0.6, -0.05), new THREE.Vector3(-0.45, -0.15, 0.15), new THREE.Vector3(-0.58, 0.3, 0.3),
  ]);
  const vein = new THREE.Mesh(new THREE.TubeGeometry(portal, 24, 0.075, 10), glassMaterial(PALETTE.vein, { rim: 0.8, base: 0.12, power: 1.6 }));
  vein.renderOrder = 3;
  const delivery = new Flow([portal], 26, new THREE.Color(0.5, 1.5, 2.0), 0.3, 0.025);
  group.add(vein, delivery.points);

  const bileRest = new THREE.Color(0.42, 0.5, 0.08);
  const bileFlow = new THREE.Color(1.3, 1.5, 0.25);
  let shown = -1;
  return {
    group,
    pickables: [shell, city.mesh, bagGlass],
    update(v, time, dt) {
      city.tick(time);
      city.setActivity(0.3 + 0.6 * v.digest);

      const lit = Math.round((v.glycogen / FULL_STORE) * CRATES);
      if (lit !== shown) {
        for (let i = 0; i < CRATES; i++) crates.setColorAt(i, i < lit ? stocked.setRGB(1.5, 0.62, 0.1).multiplyScalar(0.75 + 0.5 * ((i * 0.618) % 1)) : empty);
        crates.instanceColor!.needsUpdate = true;
        shown = lit;
      }

      const squeeze = v.digest > 0.3 ? 0.5 + 0.5 * Math.sin(time * 2.6) : 0;
      bag.scale.set(1 - 0.24 * squeeze, 1 - 0.12 * squeeze, 1 - 0.24 * squeeze);
      bile.color.lerpColors(bileRest, bileFlow, squeeze);
      delivery.move(dt * (0.1 + 0.35 * v.gutActivity), 0.25 + 0.75 * v.gutActivity);
    },
    setSelected(on) {
      glass.uniforms.uPulse.value = on ? 0.3 : 0;
      city.setBoost(on ? 1.4 : 1);
    },
  };
};
