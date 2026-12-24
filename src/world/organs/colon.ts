import * as THREE from 'three';
import type { OrganFactory } from '../api.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE } from '../layout.ts';
import { Flow, paint, solid } from './gut.ts';
import { vessel } from './stomach.ts';

const TAPS = 34;

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const path = new THREE.CatmullRomCurve3(
    [
      v3(-1.6, -2.55, 0.15), v3(-1.72, -2.1, 0.12), v3(-1.76, -1.3, 0.08), v3(-1.72, -0.65, 0.05), v3(-1.4, -0.42, 0.12),
      v3(-0.6, -0.56, 0.3), v3(0.2, -0.62, 0.35), v3(1.0, -0.5, 0.2), v3(1.55, -0.32, 0.02), v3(1.78, -0.7, 0.0),
      v3(1.78, -1.5, 0.05), v3(1.68, -2.2, 0.1), v3(1.25, -2.62, 0.15), v3(0.75, -2.5, 0.05), v3(0.35, -2.55, -0.15), v3(0.1, -2.85, -0.3),
    ],
    false,
    'centripetal',
  );
  const bulges = 38;
  const radius = (t: number) => {
    const cap = Math.min(1, Math.sqrt(t / 0.02), Math.sqrt((1 - t) / 0.02));
    return cap * (0.13 + 0.075 * Math.sqrt(Math.abs(Math.sin(t * Math.PI * bulges)))) * (1.12 - 0.3 * t);
  };
  const glass = glassMaterial(PALETTE.tint.colon, { rim: 0.95, base: 0.1, power: 1.7 });
  const pipe = new THREE.Mesh(vessel(path, bulges * 8, radius, 14), glass);
  pipe.renderOrder = 3;

  const cuffs = solid(
    Array.from({ length: bulges - 1 }, (_, i) => {
      const t = (i + 1) / bulges;
      const ring = new THREE.TorusGeometry(radius(t) + 0.008, 0.014, 5, 16);
      ring.lookAt(path.getTangentAt(t));
      return paint(ring.translate(...path.getPointAt(t).toArray()), 0xb98458);
    }),
  );

  const taps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 8, 6), new THREE.MeshBasicMaterial(), TAPS);
  const m = new THREE.Matrix4();
  for (let i = 0; i < TAPS; i++) {
    const t = (i + 1.5) / bulges;
    const side = path.getTangentAt(t).cross(v3(0, 0, 1)).normalize();
    // Taps face away from the coil, on the outer edge of the frame.
    taps.setMatrixAt(i, m.setPosition(path.getPointAt(t).addScaledVector(side, -radius(t) - 0.03)));
    taps.setColorAt(i, new THREE.Color());
  }
  taps.frustumCulled = false;
  const cargo = new Flow([path], 80, new THREE.Color(1.15, 0.62, 0.26), 0.55, 0.03);
  group.add(cuffs, taps, cargo.points, pipe);

  const dry = new THREE.Color(0.08, 0.28, 0.36);
  const wet = new THREE.Color(0.5, 1.7, 2.1);
  const c = new THREE.Color();
  return {
    group,
    pickables: [pipe],
    update(v, time, dt) {
      for (let i = 0; i < TAPS; i++) taps.setColorAt(i, c.lerpColors(dry, wet, (0.5 + 0.5 * Math.sin(time * 0.8 - i * 0.55)) ** 3));
      taps.instanceColor!.needsUpdate = true;
      cargo.move(dt * (0.004 + 0.004 * v.digest), 0.7 + 0.3 * v.digest);
    },
    setSelected(on) {
      glass.uniforms.uPulse.value = on ? 0.3 : 0;
    },
  };
};
