import * as THREE from 'three';
import type { Swallow } from './api.ts';
import { dots, seeded } from './organs/shapes.ts';

const DROPS = 90;
// Body units.
const TRAIL = 1.5;
const SPLASH_S = 0.9;

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const DOWN = [v3(0, 6.45, 0.85), v3(0, 6.15, 0.4), v3(0.05, 5.2, 0.15), v3(0.25, 3.5, -0.2), v3(0.4, 2.05, -0.15), v3(0.7, 1.4, 0.05), v3(1.3, 0.75, 0.35)];
// The way blood really goes from the gut to the brain: portal vein, liver, right heart, one lung, left heart, neck artery.
const TO_BRAIN = [
  v3(1.1, 0.1, 0.45), v3(0.4, -0.7, 0.6), v3(0.5, -1.7, 0.7), v3(-0.2, -1.3, 0.6), v3(-0.25, -0.35, 0.6), v3(-1.2, 0.5, 0.5),
  v3(-0.8, 1.35, 0.2), v3(-0.3, 2.1, 0.3), v3(0.1, 2.5, 0.6), v3(0.15, 3.3, 0.5), v3(0.95, 3.6, 0.2), v3(1.45, 3, 0.3), v3(0.95, 2.95, 0.2),
  v3(0.8, 2.4, 0.4), v3(0.6, 3.4, 0.3), v3(0.45, 4.15, 0), v3(0.3, 5.2, 0.1), v3(0.35, 6.7, 0.15), v3(0.3, 7.6, 0.3),
];

const TO_STOMACH = new THREE.CatmullRomCurve3(DOWN, false, 'centripetal');

const LOOK: Record<Swallow, { color: number; seconds: number; path: THREE.CatmullRomCurve3 }> = {
  coffee: { color: 0xffb347, seconds: 8, path: new THREE.CatmullRomCurve3([...DOWN, ...TO_BRAIN], false, 'centripetal') },
  water: { color: 0x5cc8ff, seconds: 1.8, path: TO_STOMACH },
  meal: { color: 0xff8a4a, seconds: 2.4, path: TO_STOMACH },
};

// A glowing mouthful that travels through the body in a few seconds, so an action is seen in the city at once.
export function createGulp() {
  const points = dots(new Float32Array(DROPS * 3), 0.62, new THREE.Color());
  points.renderOrder = 6;
  // It must stay in sight behind towers and vessels.
  points.material.depthTest = false;
  points.visible = false;
  const rand = seeded(29);
  const drift = Array.from({ length: DROPS }, () => v3(rand() - 0.5, rand() - 0.5, rand() - 0.5));
  const at = points.geometry.attributes.position;
  const shade = points.geometry.attributes.color;
  const spot = new THREE.Vector3();
  const head = new THREE.Vector3();
  let look = LOOK.water;
  let age = Infinity;

  return {
    points,
    // Where the front of the mouthful is, for a camera that follows it.
    head,
    start(kind: Swallow) {
      look = LOOK[kind];
      points.material.color.set(look.color).multiplyScalar(2);
      age = 0;
    },
    stop() {
      age = Infinity;
    },
    // Returns true while the mouthful is on its way.
    update(dt: number): boolean {
      age += dt;
      const splash = (age - look.seconds) / SPLASH_S;
      points.visible = splash < 1;
      if (!points.visible) return false;
      const length = look.path.getLength();
      const front = (age / look.seconds) * length;
      look.path.getPointAt(Math.min(1, front / length), head);
      for (let i = 0; i < DROPS; i++) {
        const back = (i / DROPS) ** 1.5;
        const along = (front - back * TRAIL) / length;
        look.path.getPointAt(THREE.MathUtils.clamp(along, 0, 1), spot);
        spot.addScaledVector(drift[i], 0.12 + 0.2 * back + 1.6 * Math.max(0, splash));
        at.setXYZ(i, spot.x, spot.y, spot.z);
        const glow = along < 0 ? 0 : (1 - 0.8 * back) * (1 - Math.max(0, splash));
        shade.setXYZ(i, glow, glow, glow);
      }
      at.needsUpdate = true;
      shade.needsUpdate = true;
      return splash < 0;
    },
  };
}
