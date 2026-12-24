import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { beat, pulse } from '../rhythm.ts';
import { dots, tube } from './shapes.ts';

const TILT = THREE.MathUtils.degToRad(20);
const CARS = 36;

// Bends a unit sphere into a heart: broad shoulders with a dip between them, narrowing to the tip.
function toHeart(p: THREE.Vector3): THREE.Vector3 {
  const { x, y, z } = p;
  const width = 1 + 0.3 * y - 0.12 * y * y;
  const dip = 0.16 * Math.exp(-(x * x) / 0.05) * Math.max(y, 0);
  return p.set(x * width * 0.8, (y - dip) * 0.95, z * width * 0.68);
}

// A ventricle cut open at the front, so the thickness of its wall shows.
function openChamber(radius: number, height: number, wall: number, at: [number, number, number]) {
  const profile: THREE.Vector2[] = [];
  const side = (r: number, h: number, t: number) => new THREE.Vector2(r * Math.sqrt(1 - t ** 3), height / 2 - h * t);
  for (let i = 0; i <= 12; i++) profile.push(side(radius, height, i / 12));
  for (let i = 12; i >= 0; i--) profile.push(side(radius - wall, height - wall * 1.3, i / 12));
  profile.push(profile[0].clone());
  const gap = 1.05;
  const face = () => new THREE.ShapeGeometry(new THREE.Shape(profile));
  return {
    wall: new THREE.LatheGeometry(profile, 28, gap, Math.PI * 2 - gap * 2).translate(...at),
    cut: mergeGeometries([face().rotateY(gap - Math.PI / 2), face().rotateY(-gap - Math.PI / 2)]).translate(...at),
  };
}

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const [cx, cy, cz] = SPOTS.heart.pos;
  const muscle = new THREE.Group();
  muscle.position.set(cx, cy, cz);
  muscle.rotation.z = TILT;
  group.add(muscle);

  const shellGeo = new THREE.SphereGeometry(1, 56, 40);
  const pos = shellGeo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    toHeart(p.fromBufferAttribute(pos, i));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  shellGeo.computeVertexNormals();
  const glass = glassMaterial(PALETTE.tint.heart, { rim: 0.95, base: 0.14, power: 1.8 });
  const shell = new THREE.Mesh(shellGeo, glass);
  shell.renderOrder = 2;
  muscle.add(shell);

  const wallMat = glassMaterial(PALETTE.tint.heart, { rim: 0.25, base: 0.75, power: 1.6 });
  wallMat.side = THREE.DoubleSide;
  wallMat.depthWrite = true;
  const chambers = [openChamber(0.34, 1.02, 0.17, [0.26, -0.22, 0.02]), openChamber(0.27, 0.78, 0.045, [-0.32, -0.1, 0.12])];
  const cutMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.artery).lerp(new THREE.Color(PALETTE.white), 0.25).multiplyScalar(0.75), side: THREE.DoubleSide });
  muscle.add(new THREE.Mesh(mergeGeometries(chambers.map((c) => c.wall)), wallMat), new THREE.Mesh(mergeGeometries(chambers.map((c) => c.cut)), cutMat));

  const core = (color: number, r: [number, number, number], at: [number, number, number]) => {
    const mat = glassMaterial(new THREE.Color(color).multiplyScalar(color === PALETTE.vein ? 0.75 : 1.3), { rim: 0.1, base: 0.9, power: 1.2 });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3).scale(...r), mat);
    mesh.position.set(...at);
    mesh.renderOrder = 1;
    muscle.add(mesh);
    return { mesh, mat };
  };
  // The body's right side carries used blood (cool), the left side carries fresh blood (coral).
  const ventricles = [core(PALETTE.artery, [0.12, 0.34, 0.12], [0.26, -0.18, 0.02]), core(PALETTE.vein, [0.18, 0.28, 0.17], [-0.32, -0.06, 0.12])];
  const atria = [core(PALETTE.artery, [0.2, 0.17, 0.19], [0.3, 0.5, -0.05]), core(PALETTE.vein, [0.22, 0.19, 0.2], [-0.37, 0.47, 0.05])];

  const onSurface = (x: number, y: number, z: number) => toHeart(new THREE.Vector3(x, y, z).normalize()).multiplyScalar(1.02);
  const loop = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return onSurface(Math.cos(a), 0.28 + 0.12 * Math.cos(a), Math.sin(a));
  });
  const down = (x: number, z: number) => Array.from({ length: 9 }, (_, i) => onSurface(x * (1 - i / 12), 0.3 - i * 0.14, z * (1 - i / 11)));
  const roads = [new THREE.CatmullRomCurve3(loop, true), new THREE.CatmullRomCurve3(down(-0.05, 1)), new THREE.CatmullRomCurve3(down(0.95, 0.35)), new THREE.CatmullRomCurve3(down(-0.9, 0.5))];
  const roadMat = glassMaterial(new THREE.Color(PALETTE.artery).multiplyScalar(1.1), { rim: 0.2, base: 0.8 });
  const road = new THREE.Mesh(
    mergeGeometries([
      new THREE.TubeGeometry(roads[0], 72, 0.018, 6, true),
      ...roads.slice(1).map((r) => tube(r.points, 0.013, 20, 5)),
    ]),
    roadMat,
  );
  road.renderOrder = 3;
  muscle.add(road);

  const lanes = roads.map((r) => r.getSpacedPoints(80));
  const cars = dots(new Float32Array(CARS * 3), 0.24, new THREE.Color(PALETTE.window).multiplyScalar(2));
  cars.renderOrder = 4;
  muscle.add(cars);
  let travelled = 0;

  // The town stands still while the walls beat, or its windows would crawl.
  const cos = Math.cos(TILT);
  const sin = Math.sin(TILT);
  const city = new City({
    count: 110,
    inside: (x, y, z) => {
      const lx = x * cos + y * sin;
      const ly = y * cos - x * sin;
      const w = 0.7 * (1 + 0.3 * ly);
      const nearChamber = Math.hypot(lx - 0.26, z) < 0.34 || Math.hypot(lx + 0.32, z - 0.12) < 0.29;
      return !nearChamber && z < 0.3 - 0.9 * Math.max(0, ly + 0.45) && (lx / w) ** 2 + (ly / 0.85) ** 2 + (z / (w * 0.85)) ** 2 < 1;
    },
    min: [-0.8, -0.9, -0.6],
    max: [0.8, 0.5, 0.6],
    tint: PALETTE.tint.heart,
    width: [0.04, 0.085],
    fill: [0.15, 0.6],
    density: 34,
  });
  city.mesh.position.set(cx, cy, cz);
  group.add(city.mesh);

  let selected = 0;
  return {
    group,
    pickables: [shell, city.mesh],
    setSelected(on) {
      selected = on ? 0.2 : 0;
    },
    update(v, time, dt) {
      const squeeze = pulse();
      // The atria push just before the main beat.
      const atrial = Math.exp(-((beat() - 0.9) ** 2) / 0.002);
      muscle.scale.setScalar(1 + 0.06 * squeeze);
      glass.uniforms.uPulse.value = squeeze * 0.6 + selected;
      wallMat.uniforms.uPulse.value = squeeze * 0.25;
      for (const c of ventricles) {
        c.mat.uniforms.uPulse.value = squeeze * 1.6;
        c.mesh.scale.setScalar(1 - 0.16 * squeeze);
      }
      for (const c of atria) {
        c.mat.uniforms.uPulse.value = atrial * 1.3;
        c.mesh.scale.setScalar(1 - 0.16 * atrial);
      }
      // dt can be slightly negative on the first frame, hence the modulo below.
      travelled += (dt * v.hr) / 900;
      const at = cars.geometry.attributes.position;
      for (let i = 0; i < CARS; i++) {
        const lane = lanes[i % 2 ? 0 : 1 + ((i / 2) % 3)];
        const spot = lane[Math.floor(THREE.MathUtils.euclideanModulo(i * 0.618 + travelled, 1) * 80)];
        at.setXYZ(i, spot.x, spot.y, spot.z);
      }
      at.needsUpdate = true;
      city.setActivity(Math.max(0.3, v.hr / 190));
      city.setBoost(0.85 + 0.35 * squeeze);
      city.tick(time);
    },
  };
};
