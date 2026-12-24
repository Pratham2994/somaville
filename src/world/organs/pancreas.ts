import * as THREE from 'three';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { Flow, paint, solid } from './gut.ts';
import { insideVessel, taper, vessel } from './stomach.ts';

const LANES = 12;
const FASTING_INSULIN = 6;
// Insulin rise that fills every launch lane. A normal meal reaches about this much in the sim.
const BUSY_RISE = 30;

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(...SPOTS.pancreas.pos);
  group.add(body);

  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const path = new THREE.CatmullRomCurve3([v3(-0.72, -0.3, 0.12), v3(-0.62, -0.04, 0.1), v3(-0.1, 0.05, 0), v3(0.5, 0.08, -0.05), v3(1.12, 0.26, -0.1)]);
  const radius = taper([[0, 0.24], [0.22, 0.25], [0.5, 0.18], [1, 0.12]], 0.12, 0.08);
  const glass = glassMaterial(PALETTE.tint.pancreas, { rim: 0.95, base: 0.08, power: 1.9 });
  // Small bumps along the wall give the lobed look of a gland.
  const shell = new THREE.Mesh(vessel(path, 90, (t) => radius(t) * (1 + 0.07 * Math.sin(t * 60)), 16), glass);
  shell.renderOrder = 4;
  // Invisible, but the raycaster still hits it. A thin gland needs a fatter click target.
  const grip = new THREE.Mesh(vessel(path, 24, (t) => radius(t) * 1.5, 8), new THREE.MeshBasicMaterial());
  grip.visible = false;
  grip.userData.headStart = 2;
  const city = new City({
    count: 130,
    inside: insideVessel(path, radius, 0.7),
    min: [-0.95, -0.5, -0.3],
    max: [1.15, 0.4, 0.35],
    tint: PALETTE.tint.pancreas,
    seed: 5,
    width: [0.04, 0.08],
    fill: [0.4, 1],
    density: 40,
  });

  const lanes: THREE.Curve<THREE.Vector3>[] = [];
  const tubes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < LANES; i++) {
    const u = i / (LANES - 1);
    const from = path.getPointAt(0.12 + 0.8 * u);
    from.y -= radius(0.12 + 0.8 * u) * 0.8;
    const out = (u - 0.45) * 2;
    const front = i % 2 ? 0.7 : 0.25;
    lanes.push(new THREE.QuadraticBezierCurve3(from, from.clone().add(v3(out * 0.25, -0.12, front)), from.clone().add(v3(out * 1.1, -1.3 - 0.35 * Math.sin(i * 2.3), front * 1.4))));
    tubes.push(paint(new THREE.CylinderGeometry(0.03, 0.045, 0.1, 6).translate(from.x, from.y, from.z), 0xe6b45c));
  }
  const vials = new Flow(lanes, 96, new THREE.Color(0.4, 1.7, 1.25), 0.27);
  const ports = solid(tubes);
  body.add(city.mesh, ports, vials.points, shell, grip);

  return {
    group,
    pickables: [shell, city.mesh, grip],
    update(v, time, dt) {
      const rate = THREE.MathUtils.clamp((v.insulin - FASTING_INSULIN) / BUSY_RISE, 0, 1);
      city.tick(time);
      city.setActivity(0.35 + 0.65 * rate);
      ports.material.color.setScalar(0.7 + 1.3 * rate * (0.7 + 0.3 * Math.sin(time * 6)));
      vials.move(dt * 0.3, rate);
    },
    setSelected(on) {
      glass.uniforms.uPulse.value = on ? 0.3 : 0;
      city.setBoost(on ? 1.4 : 1);
    },
  };
};
