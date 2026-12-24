import * as THREE from 'three';
import type { OrganFactory } from '../api.ts';
import { City } from '../buildings.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE, SPOTS } from '../layout.ts';
import { dotMaterial, paint, solid } from './gut.ts';

type Radius = (t: number) => number;

// A tube whose radius changes along the way. Let the radius reach 0 at an end to close it.
export function vessel(path: THREE.Curve<THREE.Vector3>, segments: number, radius: Radius, sides = 20): THREE.BufferGeometry {
  const { normals, binormals } = path.computeFrenetFrames(segments, false);
  const pos: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= segments; j++) {
    const c = path.getPointAt(j / segments);
    const r = radius(j / segments);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const n = -Math.cos(a) * r;
      const b = Math.sin(a) * r;
      pos.push(
        c.x + n * normals[j].x + b * binormals[j].x,
        c.y + n * normals[j].y + b * binormals[j].y,
        c.z + n * normals[j].z + b * binormals[j].z,
      );
      if (j === segments) continue;
      const next = (i + 1) % sides;
      const [p, q, s, t] = [j * sides + i, (j + 1) * sides + i, (j + 1) * sides + next, j * sides + next];
      index.push(p, q, t, q, s, t);
    }
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function insideVessel(path: THREE.Curve<THREE.Vector3>, radius: Radius, scale: number) {
  const n = 30;
  const balls = Array.from({ length: n + 1 }, (_, i) => ({ c: path.getPointAt(i / n), r: radius(i / n) * scale }));
  return (x: number, y: number, z: number) =>
    balls.some(({ c, r }) => (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2 < r * r);
}

// Blends between [t, radius] stops and rounds off both ends.
export function taper(stops: [number, number][], capStart: number, capEnd: number): Radius {
  const cap = (d: number, len: number) => (d >= len ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / len) ** 2)));
  return (t) => {
    const i = Math.max(1, stops.findIndex(([at]) => at >= t));
    const [t0, r0] = stops[i - 1];
    const [t1, r1] = stops[i];
    return THREE.MathUtils.lerp(r0, r1, THREE.MathUtils.smoothstep(t, t0, t1)) * cap(t, capStart) * cap(1 - t, capEnd);
  };
}

const worldVertex = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * wp;
  vWorld = wp.xyz;
  vNormal = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

// Cut at a moving water line. A plain clipping plane would be flat, this one ripples. The far wall, seen from inside, stands in for the surface.
const liquidFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uLevel;
uniform float uTime;
uniform float uRipple;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float line = uLevel + uRipple * (sin(vWorld.x * 11.0 + uTime * 2.1) + sin(vWorld.z * 9.0 - uTime * 1.7));
  float below = line - vWorld.y;
  if (below < 0.0) discard;
  float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
  float foam = exp(-below * 45.0);
  float caustic = 0.5 + 0.5 * sin(vWorld.x * 14.0 + sin(vWorld.y * 17.0 + uTime) * 1.6 + uTime * 0.6);
  vec3 col = uColor * (0.32 + 0.35 * exp(-below * 2.5) + 0.12 * caustic + 0.4 * rim * rim);
  col += uColor * foam * 0.7;
  float a = gl_FrontFacing ? 0.5 + 0.25 * rim : 0.35;
  gl_FragColor = vec4(col, clamp(a + foam * 0.5, 0.0, 1.0));
}`;

export function liquid(geo: THREE.BufferGeometry, ripple: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    vertexShader: worldVertex,
    fragmentShader: liquidFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Two passes, so the far wall is always painted before the near one.
    forceSinglePass: false,
    uniforms: {
      uColor: { value: new THREE.Color() },
      uLevel: { value: 0 },
      uTime: { value: 0 },
      uRipple: { value: ripple },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  return mesh;
}

const mucusFragment = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
  float a = vWorld.y * 26.0 + sin(vWorld.x * 13.0 + uTime * 0.7) * 1.5;
  float scales = smoothstep(0.72, 1.0, sin(a) * sin(vWorld.x * 26.0 + vWorld.z * 18.0 + floor(a / 3.14159) * 1.57));
  float sweep = pow(0.5 + 0.5 * sin(vWorld.y * 3.0 - vWorld.x * 2.0 - uTime * 1.3), 6.0);
  float glow = rim * rim * (0.35 + 0.65 * sweep) + scales * (0.12 + 0.7 * sweep);
  gl_FragColor = vec4(vec3(0.55, 1.25, 1.05) * glow, glow);
}`;

const BUBBLES = 90;

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const [cx, cy, cz] = SPOTS.stomach.pos;
  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const path = new THREE.CatmullRomCurve3([
    v3(0.2, 0.88, -0.05),
    v3(0.34, 0.45, 0),
    v3(0.27, -0.02, 0.05),
    v3(0.0, -0.36, 0.08),
    v3(-0.38, -0.5, 0.05),
    v3(-0.82, -0.42, 0),
  ]);
  const radius = taper([[0, 0.42], [0.22, 0.48], [0.55, 0.36], [0.85, 0.17], [1, 0.1]], 0.2, 0.02);

  const inside = insideVessel(path, radius, 0.86);
  const city = new City({
    count: 130,
    inside,
    min: [-0.7, -0.85, -0.45],
    max: [0.8, 0.85, 0.5],
    tint: 0x7d6a1e,
    glow: 0xffb52e,
    seed: 31,
    width: [0.08, 0.15],
    fill: [0.15, 0.65],
    density: 28,
  });

  const wall = vessel(path, 60, radius, 28);
  const glass = glassMaterial(PALETTE.tint.stomach, { rim: 0.85, base: 0.04, power: 2.2 });
  const shell = new THREE.Mesh(wall, glass);
  shell.renderOrder = 4;
  const vat = liquid(vessel(path, 60, (t) => radius(t) * 0.93, 28), 0.012);
  const mucusMat = new THREE.ShaderMaterial({
    vertexShader: worldVertex,
    fragmentShader: mucusFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
  });
  const mucus = new THREE.Mesh(vessel(path, 60, (t) => radius(t) * 0.97, 28), mucusMat);
  mucus.renderOrder = 3;

  const gullet = new THREE.QuadraticBezierCurve3(v3(-0.75, 1.55, -0.45), v3(-0.65, 0.95, -0.2), v3(-0.1, 0.62, 0));
  const pipes = solid([
    paint(new THREE.TubeGeometry(gullet, 16, 0.07, 8), 0x8d7a35),
    ...[0.15, 0.4, 0.65, 0.88].map((t) => {
      const ring = new THREE.TorusGeometry(0.085, 0.018, 6, 14);
      ring.lookAt(gullet.getTangent(t));
      return paint(ring.translate(...gullet.getPoint(t).toArray()), 0xd8c24a);
    }),
  ]);

  const gate = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 8, 28), new THREE.MeshBasicMaterial());
  gate.position.copy(path.getPointAt(0.97));
  gate.lookAt(gate.position.clone().add(path.getTangentAt(0.97)));

  // Each bubble keeps one column inside the sac and rises from its floor to the water line.
  const rand = (i: number) => Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
  const columns: { x: number; z: number; floor: number; top: number; seed: number }[] = [];
  for (let i = 1; columns.length < BUBBLES; i++) {
    const x = -0.65 + rand(i) * 1.4;
    const z = -0.4 + rand(i + 0.37) * 0.85;
    const ys = Array.from({ length: 30 }, (_, k) => -0.85 + k * 0.058).filter((y) => inside(x, y, z));
    if (ys.length > 1) columns.push({ x, z, floor: ys[0], top: ys[ys.length - 1], seed: rand(i + 0.71) });
  }
  const spots = new THREE.BufferAttribute(new Float32Array(BUBBLES * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const bubbles = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', spots), dotMaterial(new THREE.Color(1.5, 1.6, 0.6), 0.2));
  bubbles.frustumCulled = false;
  bubbles.renderOrder = 2;

  const body = new THREE.Group();
  body.position.set(cx, cy, cz);
  body.add(city.mesh, vat, bubbles, mucus, shell, pipes, gate);
  group.add(body);

  const acid = new THREE.Color(0.95, 1.15, 0.12);
  const chyme = new THREE.Color(0.85, 0.42, 0.13);
  const shut = new THREE.Color(0.45, 0.2, 0.08);
  const open = new THREE.Color(2.6, 1.3, 0.35);
  let churn = 0;
  return {
    group,
    pickables: [shell, city.mesh],
    update(v, time, dt) {
      const fill = v.stomachFill;
      const level = -0.62 + 1.32 * fill ** 0.8;
      city.tick(time);
      city.setActivity(0.2 + 0.8 * fill);
      const u = vat.material.uniforms;
      u.uTime.value = time;
      u.uLevel.value = cy + level;
      u.uRipple.value = 0.006 + 0.014 * fill;
      const c = THREE.MathUtils.clamp((v.stomachPh - 1.8) / 3.2, 0, 1);
      u.uColor.value.lerpColors(acid, chyme, c);
      bubbles.material.color.lerpColors(acid, chyme, c * 0.7).multiplyScalar(1.5);
      mucusMat.uniforms.uTime.value = time;

      churn += dt * (0.12 + 0.9 * fill);
      columns.forEach(({ x, z, floor, top, seed }, i) => {
        const rise = (churn * (0.6 + seed * 0.8) + seed * 7) % 1;
        const surface = Math.max(floor, Math.min(top, level));
        spots.setXYZ(i, x + 0.02 * Math.sin(rise * 14 + seed * 9), floor + (surface - floor) * rise, z);
      });
      spots.needsUpdate = true;

      const leaving = fill > 0.01 ? Math.max(0, Math.sin(time * 4)) ** 2 : 0;
      gate.material.color.lerpColors(shut, open, leaving);
      gate.scale.setScalar(1 + 0.18 * leaving);
    },
    setSelected(on) {
      glass.uniforms.uPulse.value = on ? 0.3 : 0;
      city.setBoost(on ? 1.4 : 1);
    },
  };
};
