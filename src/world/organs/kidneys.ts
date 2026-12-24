import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { Flow, paint, solid } from './gut.ts';
import { puff } from './liver.ts';

const LOBE_X = 0.95;
const FILTERS = 26;
// mL per minute that fills every drip slot. Rest is about 1.
const HEAVY_FLOW = 6;

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const [cx, cy, cz] = SPOTS.kidneys.pos;
  const body = new THREE.Group();
  body.position.set(cx, cy, cz);
  group.add(body);

  // Drawn for the screen-right kidney: the notch faces the middle of the body.
  const bean = puff([[-0.12, 0.0], [-0.22, 0.2], [-0.2, 0.44], [0.04, 0.55], [0.3, 0.38], [0.39, 0], [0.3, -0.38], [0.04, -0.55], [-0.2, -0.44], [-0.22, -0.2]], 0.3);
  const inBean = (x: number, y: number, z: number) => bean.inside(Math.abs(x) - LOBE_X, y, z, 0.88);
  const mirrored = bean.geo.clone().rotateY(Math.PI).translate(-LOBE_X, 0, 0);
  const glass = glassMaterial(0xd8627c, { rim: 1, base: 0.08, power: 1.9 });
  const shells = new THREE.Mesh(mergeGeometries([bean.geo.translate(LOBE_X, 0, 0), mirrored]), glass);
  shells.renderOrder = 3;

  const city = new City({
    count: 240,
    inside: inBean,
    min: [-1.4, -0.55, -0.3],
    max: [1.4, 0.55, 0.3],
    tint: PALETTE.tint.kidneys,
    glow: 0xffa06a,
    seed: 17,
    width: [0.06, 0.12],
    fill: [0.25, 0.75],
    density: 34,
  });

  // Filter knots sit in the outer layer, as the real ones do.
  const knots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.028, 1), new THREE.MeshBasicMaterial(), FILTERS);
  const m = new THREE.Matrix4();
  for (let i = 0; i < FILTERS; i++) {
    const side = i % 2 ? 1 : -1;
    const a = (Math.floor(i / 2) / (FILTERS / 2 - 1) - 0.5) * 3.3;
    knots.setMatrixAt(i, m.setPosition(side * (LOBE_X + 0.04 + Math.cos(a) * 0.25), Math.sin(a) * 0.42, 0.12));
  }
  knots.frustumCulled = false;
  body.add(city.mesh, knots, shells);

  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const ureters = [-1, 1].map((s) => new THREE.CatmullRomCurve3([
    v3(s * 0.82, cy - 0.02, cz), v3(s * 0.62, cy - 0.35, cz), v3(s * 0.6, -1.4, cz + 0.05), v3(s * 0.58, -2.2, -0.55), v3(s * 0.26, -2.8, 0.05),
  ]));
  const tubes = new THREE.Mesh(
    mergeGeometries(ureters.map((u) => new THREE.TubeGeometry(u, 40, 0.05, 8))),
    glassMaterial(PALETTE.tint.bladder, { rim: 0.8, base: 0.12, power: 1.5 }),
  );
  tubes.renderOrder = 3;
  const funnels = solid(ureters.map((u) => paint(new THREE.ConeGeometry(0.1, 0.2, 8).rotateX(Math.PI).translate(...u.getPointAt(0.04).toArray()), 0xe9d27a)));
  const drips = new Flow(ureters, 84, new THREE.Color(2.1, 1.65, 0.45), 0.3);
  group.add(tubes, funnels, drips.points);

  const cool = new THREE.Color(0.7, 0.16, 0.14);
  const hot = new THREE.Color(1.9, 0.5, 0.32);
  return {
    group,
    pickables: [shells, city.mesh],
    update(v, time, dt) {
      const blood = Math.min(1, v.shares.kidney / 0.22);
      city.tick(time);
      city.setActivity(Math.min(1, 0.12 + 0.6 * blood + 0.05 * v.urineRate));
      knots.material.color.lerpColors(cool, hot, blood * (0.75 + 0.25 * Math.sin(time * 2)));
      drips.move(dt * 0.16, v.urineRate / HEAVY_FLOW);
    },
    setSelected(on) {
      glass.uniforms.uPulse.value = on ? 0.3 : 0;
      city.setBoost(on ? 1.4 : 1);
    },
  };
};
