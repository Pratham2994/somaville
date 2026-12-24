import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Route, Vitals } from '../sim/vitals.ts';
import { HEART_PORTS, PALETTE } from './layout.ts';
import { dots } from './organs/shapes.ts';
import { beat, pulse } from './rhythm.ts';

type P = readonly [number, number, number];

interface Road {
  // Colour follows oxygen, so the pulmonary artery is blue and the pulmonary veins are coral.
  rich: boolean;
  // A coral road leaves its join at the start, a blue road reaches it at the end.
  join?: Road;
  points: THREE.Vector3[];
}

// A stretch with no tube of its own: cells spread out through an organ, or cross a heart chamber.
interface Bed {
  via: P[];
  spread: number;
  oxygen: number;
  speed: number;
  glow: number;
}

interface Loop {
  route: Route;
  weight: number;
  seconds: number;
}

const RED = 3500;
const WHITE = 120;
const WHITE_FLU = 420;
const SAMPLES = 420;
const STRIDE = 6; // x, y, z, spread, oxygen, glow
const STEP = 0.06;
const REST_CO = 5;
const MOTES = 260;
// About what one strong cup leaves in the blood, in mg.
const FULL_CAFFEINE = 100;

const bed = (spread: number, ...via: P[]): Bed => ({ via, spread, oxygen: 0, speed: 0.28, glow: 1 });
const flip = (x: number, pts: P[]) => pts.map(([a, b, c]): P => [a * x, b, c]);

function nearest(points: THREE.Vector3[], to: THREE.Vector3): number {
  let best = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].distanceToSquared(to) < points[best].distanceToSquared(to)) best = i;
  }
  return best;
}

function smooth(points: THREE.Vector3[]): THREE.Vector3[] {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return curve.getSpacedPoints(Math.max(2, Math.ceil(curve.getLength() / STEP)));
}

function buildNetwork() {
  const tubes: { rich: THREE.BufferGeometry[]; poor: THREE.BufferGeometry[] } = { rich: [], poor: [] };
  const reach = new Map<Road, number>();

  function road(rich: boolean, radius: number, pts: P[], join?: Road): Road {
    const ctrl = pts.map((p) => new THREE.Vector3(...p));
    let start = 0;
    if (join) {
      const end = rich ? 0 : ctrl.length - 1;
      const at = nearest(join.points, ctrl[end]);
      ctrl[end] = join.points[at].clone();
      start = reach.get(join)! + at * STEP;
    }
    const points = smooth(ctrl);
    const made = { rich, join, points };
    reach.set(made, start);

    const rings = Math.ceil(points.length / 2);
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, rings, radius, 8);
    const { position, normal } = geo.attributes;
    const dist = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / 9) / rings;
      dist[i] = start + t * points.length * STEP;
      if (!join) continue;
      const thin = -0.45 * radius * (rich ? t : 1 - t);
      position.setXYZ(
        i,
        position.getX(i) + normal.getX(i) * thin,
        position.getY(i) + normal.getY(i) * thin,
        position.getZ(i) + normal.getZ(i) * thin,
      );
    }
    geo.deleteAttribute('uv');
    geo.setAttribute('aDist', new THREE.BufferAttribute(dist, 1));
    (rich ? tubes.rich : tubes.poor).push(geo);
    return made;
  }

  const { aortaRoot, venaCavaTop, venaCavaBottom, toLungs, fromLungs } = HEART_PORTS;
  const aorta = road(true, 0.1, [
    aortaRoot, [0.6, 3.85, 0.15], [0.42, 4.15, -0.15], [0.35, 3.75, -0.55], [0.3, 2.8, -0.75],
    [0.22, 1.4, -0.75], [0.17, 0, -0.7], [0.14, -1.2, -0.6], [0.05, -2.1, -0.45],
  ]);
  const cavaLow = road(false, 0.11, [
    [-0.12, -2.15, -0.45], [-0.25, -1.2, -0.6], [-0.3, 0, -0.68], [-0.32, 1.1, -0.5], venaCavaBottom,
  ]);
  const cavaTop = road(false, 0.1, [[-0.35, 4.7, 0], [-0.38, 4.1, 0.1], venaCavaTop]);

  const portal = road(false, 0.065, [
    [-0.05, -1.6, 0.5], [-0.15, -0.9, 0.45], [-0.25, -0.35, 0.5], [-0.5, 0.1, 0.6], [-0.95, 0.4, 0.45],
  ]);
  const hepaticVein = road(false, 0.06, [[-1.3, 0.95, 0.1], [-0.8, 1.35, 0.05], [-0.3, 1.5, 0]], cavaLow);
  const hepaticArtery = road(true, 0.045, [[0.2, 1.05, -0.75], [-0.1, 1.15, -0.2], [-0.6, 0.95, 0.3], [-1, 0.7, 0.4]], aorta);
  const gastricArtery = road(true, 0.045, [[0.2, 1.1, -0.75], [0.55, 1.4, -0.3], [0.95, 1.2, 0]], aorta);
  const gastricVein = road(false, 0.045, [[1, 0, 0.55], [0.4, -0.25, 0.6], [-0.2, -0.45, 0.5]], portal);
  const spleenArtery = road(true, 0.045, [[0.2, 0.9, -0.75], [1.1, 1, -0.75], [2, 0.95, -0.35]], aorta);
  const spleenVein = road(false, 0.045, [[2, 0.5, -0.3], [1, 0.05, -0.5], [0.2, -0.45, 0.1], [-0.15, -0.6, 0.45]], portal);
  const gutArtery = road(true, 0.055, [[0.15, -0.5, -0.65], [0.3, -0.75, -0.2], [0.35, -1.05, 0.45], [0.3, -1.7, 0.7]], aorta);
  const colonArtery = road(true, 0.045, [[0.15, -1, -0.6], [0.9, -0.75, -0.3], [1.6, -0.9, 0.15]], aorta);
  const colonVein = road(false, 0.045, [[-1.6, -0.9, 0.2], [-0.9, -0.65, 0.5], [-0.2, -0.75, 0.45]], portal);

  const coronary = road(true, 0.04, [aortaRoot, [0.95, 3.2, 0.7], [1, 2.75, 0.98], [0.85, 2.2, 0.95]], aorta);
  const coronaryVein = road(false, 0.04, [[0.5, 2, 0.95], [0.25, 2.4, 1], [0, 2.8, 0.75], [-0.1, 2.75, 0.5]]);

  const intoLiver = [portal, bed(0.6, [-1.3, 0.35, 0.3], [-1.7, 0.6, 0.1], [-1.35, 0.85, 0.1]), hepaticVein, cavaLow];
  const systemic: { route: Route; weight: number; path: (Road | Bed)[] }[] = [
    { route: 'heart', weight: 1, path: [aorta, coronary, bed(0.2, [0.75, 1.95, 0.85]), coronaryVein] },
    { route: 'gi', weight: 0.25, path: [aorta, gastricArtery, bed(0.35, [1.3, 0.9, 0.3], [1.35, 0.3, 0.4]), gastricVein, ...intoLiver] },
    { route: 'gi', weight: 0.5, path: [aorta, gutArtery, bed(0.55, [0.8, -1.7, 0.6], [0.4, -2.2, 0.6], [-0.7, -1.9, 0.6]), ...intoLiver] },
    { route: 'gi', weight: 0.25, path: [aorta, colonArtery, bed(0.25, [1.65, -1.6, 0.2], [0.9, -0.5, 0.5], [-1.5, -0.6, 0.3]), colonVein, ...intoLiver] },
    { route: 'other', weight: 0.4, path: [aorta, hepaticArtery, bed(0.6, [-1.4, 0.5, 0.3], [-1.7, 0.7, 0.1]), hepaticVein, cavaLow] },
    { route: 'other', weight: 0.25, path: [aorta, spleenArtery, bed(0.2, [2.1, 0.8, -0.2]), spleenVein, ...intoLiver] },
  ];
  const pulmonary: (Road | Bed)[][] = [];
  const toBrain: THREE.Vector3[][] = [];

  for (const x of [1, -1]) {
    const leg = road(true, 0.065, flip(x, [
      [0, -2.1, -0.45], [0.6, -2.85, -0.2], [1.6, -3.45, 0.5], [2.4, -4.4, 0.6], [2.42, -6.2, 0.5], [2.25, -7.6, 0.4], [2.05, -8.9, 0.3],
    ]), aorta);
    const legVein = road(false, 0.065, flip(x, [
      [1.35, -8.9, 0.3], [1.25, -7.6, 0.6], [1.22, -6.3, 0.7], [1.15, -4.7, 0.75], [0.95, -3.7, 0.5], [0.4, -2.85, -0.2], [0, -2.15, -0.45],
    ]), cavaLow);
    const arm = road(true, 0.055, flip(x, [
      [0.3, 4.15, -0.15], [1.2, 4.6, 0], [2.5, 4.62, 0.05], [3.35, 4.2, 0.4], [3.8, 2.8, 0.7], [4.1, 1.1, 0.7], [4.4, -0.5, 0.65], [4.75, -2, 0.45], [4.95, -2.7, 0.3],
    ]), aorta);
    const armVein = road(false, 0.055, flip(x, [
      [4.8, -2.8, 0.3], [4.55, -2, 0.4], [4.15, -0.5, 0.45], [3.8, 1.1, 0.5], [3.42, 2.8, 0.5], [3.05, 3.85, 0.35], [2.3, 4.3, 0.15], [1.1, 4.4, 0.15], [-0.35, 4.6, 0],
    ]), cavaTop);
    const carotid = road(true, 0.055, flip(x, [[0.25, 4.15, -0.15], [0.3, 4.8, 0.05], [0.3, 5.8, 0.15], [0.35, 6.7, 0.1]]), aorta);
    const arch = aorta.points.slice(0, nearest(aorta.points, carotid.points[0]));
    const dome = flip(x, [[0.4, 7.3, 0.25], [0.5, 7.9, 0.3]]).map((p) => new THREE.Vector3(...p));
    toBrain.push(new THREE.CatmullRomCurve3([...arch, ...carotid.points, ...dome]).getSpacedPoints(SAMPLES));
    const jugular = road(false, 0.055, flip(x, [[0.7, 6.75, -0.2], [0.56, 5.9, -0.05], [0.5, 5.2, 0], [-0.35, 4.65, 0]]), cavaTop);
    const face = road(true, 0.04, flip(x, [[0.3, 6, 0.15], [0.65, 6.4, 0.6], [1, 6.95, 0.75], [1.12, 7.6, 0.6]]), carotid);
    const faceVein = road(false, 0.04, flip(x, [[1.25, 7.5, 0.2], [1.1, 6.8, 0.2], [0.6, 6.2, 0]]), jugular);
    const chest = road(true, 0.04, flip(x, [[2.5, 4.6, 0.05], [2.45, 4, 0.55], [2.2, 3, 0.75], [2.05, 1.8, 0.75]]), arm);
    const flank = road(false, 0.04, flip(x, [[2.05, 0.6, 0.75], [2, -0.7, 0.75], [2.15, -2, 0.7], [1.9, -3.2, 0.7], [1.1, -4.3, 0.7]]), legVein);
    const renal = road(true, 0.055, flip(x, [[0, 0, -0.7], [0.6, -0.02, -0.85], [1, -0.12, -0.85]]), aorta);
    const renalVein = road(false, 0.055, flip(x, [[1, -0.35, -0.8], [0.6, -0.32, -0.8], [0, -0.3, -0.68]]), cavaLow);

    systemic.push(
      { route: 'brain', weight: 0.5, path: [aorta, carotid, bed(0.55, ...flip(x, [[0.4, 7.3, 0.2], [0.35, 8.1, 0.2], [0.75, 7.6, -0.2]])), jugular, cavaTop] },
      { route: 'kidney', weight: 0.5, path: [aorta, renal, bed(0.25, ...flip(x, [[1.2, 0.05, -0.85], [1.35, -0.25, -0.85], [1.15, -0.45, -0.8]])), renalVein, cavaLow] },
      { route: 'skin', weight: 0.35, path: [aorta, arm, chest, bed(0.2, ...flip(x, [[2.1, 1.2, 0.75]])), flank, legVein, cavaLow] },
      { route: 'skin', weight: 0.15, path: [aorta, carotid, face, bed(0.15, ...flip(x, [[1.2, 7.8, 0.4]])), faceVein, jugular, cavaTop] },
      { route: 'muscle', weight: 0.08, path: [aorta, arm, bed(0.25, ...flip(x, [[3.85, 2.4, 0.6], [3.85, 1.7, 0.6], [3.65, 2.1, 0.55]])), armVein, cavaTop] },
      { route: 'muscle', weight: 0.08, path: [aorta, arm, bed(0.2, ...flip(x, [[4.6, -0.7, 0.55], [4.4, -1.4, 0.5]])), armVein, cavaTop] },
      { route: 'muscle', weight: 0.2, path: [aorta, leg, bed(0.6, ...flip(x, [[2.2, -4.7, 0.6], [1.8, -5.6, 0.6], [1.4, -5.1, 0.7]])), legVein, cavaLow] },
      { route: 'muscle', weight: 0.14, path: [aorta, leg, bed(0.4, ...flip(x, [[2.1, -7.3, 0.5], [1.75, -7.9, 0.5], [1.4, -7.5, 0.6]])), legVein, cavaLow] },
    );
    // The marrow district sits in one thigh, the bladder between the legs.
    systemic.push(x < 0
      ? { route: 'other', weight: 0.2, path: [aorta, leg, bed(0.2, [-1.65, -4.4, 0.2], [-1.55, -5.4, 0.2], [-1.45, -5, 0.3]), legVein, cavaLow] }
      : { route: 'other', weight: 0.15, path: [aorta, leg, bed(0.22, [0.35, -2.95, 0.2], [0.1, -3.1, 0.4]), legVein, cavaLow] });

    const toLung = road(false, 0.07, x > 0
      ? [toLungs, [0.4, 3.65, 0.3], [0.95, 3.65, 0.1], [1.4, 3.45, 0.1]]
      : [toLungs, [-0.2, 3.7, 0.25], [-0.9, 3.65, 0.1], [-1.4, 3.45, 0.1]]);
    const fromLung = road(true, 0.06, x > 0
      ? [[1.5, 2.75, 0], [1.25, 2.95, 0], fromLungs]
      : [[-1.4, 2.75, 0], [-0.8, 2.95, -0.25], [0.2, 3.1, -0.35], fromLungs]);
    pulmonary.push([
      { via: [[-0.05, 2.7, 0.4], [0.15, 2.1, 0.55]], spread: 0.12, oxygen: 0, speed: 0.8, glow: 0 },
      toLung,
      // Every loop crosses the lungs, so full glow here would burn out to white.
      { ...bed(0.58, ...flip(x, [[1.3, 3.65, 0.1], [1.45, 3, 0.25], [1.4, 2.35, 0.1]])), oxygen: 1, glow: 0.3 },
      fromLung,
      { via: [[0.95, 2.7, 0.2], [0.8, 2.15, 0.35]], spread: 0.12, oxygen: 1, speed: 0.8, glow: 0 },
    ]);
  }

  const loops: Loop[] = [];
  const samples = new Float32Array(systemic.length * 2 * SAMPLES * STRIDE);
  for (const s of systemic) {
    for (const lung of pulmonary) {
      const time = trace([...s.path, ...lung], samples.subarray(loops.length * SAMPLES * STRIDE));
      // Long loops take longer, but less than their length says, so the feet do not look frozen.
      loops.push({ route: s.route, weight: s.weight / 2, seconds: 12 * Math.sqrt(time / 32) });
    }
  }
  return { loops, samples, toBrain, rich: mergeGeometries(tubes.rich), poor: mergeGeometries(tubes.poor) };
}

// Walks a closed loop of roads and beds and writes samples at equal time steps, so a cell only needs one phase number.
function trace(path: (Road | Bed)[], out: Float32Array): number {
  const raw: number[][] = [];
  const times: number[] = [];
  let at = (path[0] as Road).points[0];
  let oxygen = 1;
  let time = 0;
  const push = (p: THREE.Vector3, speed: number, spread: number, o2: number, glow: number) => {
    time += p.distanceTo(at) / speed;
    at = p;
    raw.push([p.x, p.y, p.z, spread, o2, glow]);
    times.push(time);
  };

  path.forEach((part, i) => {
    const next = path[(i + 1) % path.length];
    if ('points' in part) {
      const { points } = part;
      const a = nearest(points, at);
      let b = points.length - 1;
      if ('via' in next) b = nearest(points, new THREE.Vector3(...next.via[0]));
      else if (part.rich || part.join !== next) b = nearest(points, next.points[0]);
      for (let k = a; k <= b; k++) push(points[k], 1, 0.035, oxygen, 0);
      return;
    }
    const via = part.via.map((p) => new THREE.Vector3(...p));
    const exits = (next as Road).points;
    // The loop closes on the aorta root, every other bed drains into the closest point of the next road.
    const exit = i === path.length - 1 ? exits[0] : exits[nearest(exits, via[via.length - 1])];
    const points = smooth([at.clone(), ...via, exit]);
    const from = oxygen;
    points.forEach((p, k) => {
      const t = k / (points.length - 1);
      const swell = Math.sin(Math.PI * t);
      push(p, 1 + (part.speed - 1) * swell, 0.035 + part.spread * swell, from + (part.oxygen - from) * THREE.MathUtils.smoothstep(t, 0.2, 0.8), part.glow * swell);
    });
    oxygen = part.oxygen;
  });

  let k = 1;
  for (let s = 0; s < SAMPLES; s++) {
    const t = (s / (SAMPLES - 1)) * time;
    while (k < times.length - 1 && times[k] < t) k++;
    const f = (t - times[k - 1]) / (times[k] - times[k - 1] || 1);
    for (let c = 0; c < STRIDE; c++) out[s * STRIDE + c] = raw[k - 1][c] + (raw[k][c] - raw[k - 1][c]) * f;
  }
  return time;
}

const tubeVertex = /* glsl */ `
attribute float aDist;
uniform float uBeat;
uniform float uWave;
varying vec3 vNormal;
varying vec3 vView;
varying float vWave;
void main() {
  // The pressure wave leaves the heart on each beat and fades on its way out.
  float behind = fract(uBeat - aDist * 0.045);
  vWave = uWave * exp(-behind * 7.0) * smoothstep(0.0, 0.04, behind) * exp(-aDist * 0.07);
  vec4 mv = modelViewMatrix * vec4(position + normal * 0.035 * vWave, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const tubeFragment = /* glsl */ `
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vView;
varying float vWave;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 1.8);
  gl_FragColor = vec4(uColor * (0.5 + 0.6 * rim + 0.9 * vWave), 0.16 + 0.34 * rim + 0.3 * vWave);
}`;

const cellVertex = /* glsl */ `
attribute vec2 aState;
attribute float aWhite;
uniform vec3 uRich;
uniform vec3 uPoor;
uniform vec3 uWhite;
uniform float uPulse;
uniform float uHeight;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // Close up, full-size cells pile into a white fog that hides the organ.
  float far = smoothstep(8.0, 32.0, -mv.z);
  float size = mix(0.4, 1.0, far) * mix(0.115, 0.145, aWhite) * (1.0 + 0.25 * aState.y);
  gl_PointSize = clamp(size * projectionMatrix[1][1] * uHeight * 0.5 / -mv.z, 2.0, 40.0);
  vec3 blood = mix(uPoor, uRich, aState.x) * (0.32 + 0.6 * aState.y + 0.35 * uPulse * aState.x);
  vColor = mix(blood, uWhite * 0.9, aWhite) * mix(0.45, 1.0, far);
}`;

const cellFragment = /* glsl */ `
varying vec3 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.15, r);
  gl_FragColor = vec4(vColor * a, a);
}`;

export function createBlood(): { group: THREE.Group; update(v: Vitals, time: number, dt: number): void } {
  const { loops, samples, toBrain, rich, poor } = buildNetwork();
  const group = new THREE.Group();

  const beatPhase = { value: 0 };
  for (const [geo, color, wave] of [[rich, PALETTE.artery, 1], [poor, PALETTE.vein, 0]] as const) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: tubeVertex,
      fragmentShader: tubeFragment,
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(color) }, uBeat: beatPhase, uWave: { value: wave } },
    });
    const tubes = new THREE.Mesh(geo, mat);
    // Every group sits at the origin, so three cannot sort see-through meshes by depth. Draw the roads after the organs.
    tubes.renderOrder = 1;
    group.add(tubes);
  }

  const total = RED + WHITE_FLU;
  const position = new Float32Array(total * 3);
  const state = new Float32Array(total * 2);
  const white = new Float32Array(total).fill(1, RED);
  const phase = new Float32Array(total);
  const pace = new Float32Array(total);
  const drift = new Float32Array(total * 3);
  const loopOf = new Uint8Array(total);
  const dir = new THREE.Vector3();
  for (let i = 0; i < total; i++) {
    phase[i] = Math.random();
    pace[i] = (i < RED ? 1 : 0.45) * (0.85 + 0.3 * Math.random());
    dir.randomDirection().multiplyScalar(Math.cbrt(Math.random())).toArray(drift, i * 3);
  }

  const geo = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage);
  const stateAttr = new THREE.BufferAttribute(state, 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', positionAttr);
  geo.setAttribute('aState', stateAttr);
  geo.setAttribute('aWhite', new THREE.BufferAttribute(white, 1));
  const cellMat = new THREE.ShaderMaterial({
    vertexShader: cellVertex,
    fragmentShader: cellFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRich: { value: new THREE.Color(PALETTE.artery) },
      uPoor: { value: new THREE.Color(PALETTE.vein) },
      uWhite: { value: new THREE.Color(PALETTE.white) },
      uPulse: { value: 0 },
      uHeight: { value: 900 },
    },
  });
  const cells = new THREE.Points(geo, cellMat);
  cells.frustumCulled = false;
  cells.renderOrder = 2;
  const buffer = new THREE.Vector2();
  cells.onBeforeRender = (renderer) => {
    cellMat.uniforms.uHeight.value = renderer.getDrawingBufferSize(buffer).y;
  };
  group.add(cells);

  const chance = new Float32Array(loops.length);
  function pick(): number {
    let r = Math.random();
    for (let i = 0; i < chance.length; i++) {
      r -= chance[i];
      if (r < 0) return i;
    }
    return chance.length - 1;
  }

  // Caffeine rides the same road as the blood: up the neck arteries, then out through the brain.
  const motes = dots(new Float32Array(MOTES * 3), 0.5, new THREE.Color(PALETTE.window));
  motes.renderOrder = 3;
  group.add(motes);
  const motePhase = Float32Array.from({ length: MOTES }, () => Math.random());

  let started = false;
  return {
    group,
    update(v, time, dt) {
      const p = pulse();
      beatPhase.value = beat();
      cellMat.uniforms.uPulse.value = p;

      for (let i = 0; i < loops.length; i++) chance[i] = v.shares[loops[i].route] * loops[i].weight;
      if (!started) {
        for (let i = 0; i < total; i++) loopOf[i] = pick();
        started = true;
      }

      // pulse() averages about 0.1 over a beat, so this surge keeps the mean speed at 1.
      // The power makes a run (4 times the output) look about 3 times faster.
      // A first animation frame can report a slightly negative dt, and cells must not run off the start of a loop.
      const speed = Math.max(0, dt) * (0.7 + 3 * p) * (v.co / REST_CO) ** 0.79;
      const count = RED + Math.round(WHITE + (WHITE_FLU - WHITE) * Math.min(1, v.cytokine));
      for (let i = 0; i < count; i++) {
        phase[i] += (speed * pace[i]) / loops[loopOf[i]].seconds;
        if (phase[i] >= 1) {
          phase[i] %= 1;
          loopOf[i] = pick();
        }
        const f = phase[i] * (SAMPLES - 1);
        const k = Math.floor(f);
        const t = f - k;
        const a = (loopOf[i] * SAMPLES + k) * STRIDE;
        const b = a + STRIDE;
        const spread = samples[a + 3] + (samples[b + 3] - samples[a + 3]) * t;
        const glow = samples[a + 5];
        for (let c = 0; c < 3; c++) {
          const wiggle = 0.05 * glow * Math.sin(time * 2.3 + i * 1.7 + c * 2.1);
          position[i * 3 + c] = samples[a + c] + (samples[b + c] - samples[a + c]) * t + drift[i * 3 + c] * spread + wiggle;
        }
        state[i * 2] = samples[a + 4];
        state[i * 2 + 1] = glow;
      }
      geo.setDrawRange(0, count);
      positionAttr.needsUpdate = true;
      stateAttr.needsUpdate = true;

      const dose = Math.min(1, v.caffeine / FULL_CAFFEINE);
      motes.visible = dose > 0.01;
      if (!motes.visible) return;
      const moteCount = Math.ceil(MOTES * dose);
      motes.geometry.setDrawRange(0, moteCount);
      motes.material.color.set(PALETTE.window).multiplyScalar(1 + 1.6 * dose);
      const moteAt = motes.geometry.attributes.position;
      const moteShade = motes.geometry.attributes.color;
      for (let i = 0; i < moteCount; i++) {
        const t = (motePhase[i] = (motePhase[i] + speed * pace[i] * 0.16) % 1);
        const at = toBrain[i % 2][Math.floor(t * SAMPLES)];
        const inBrain = THREE.MathUtils.smoothstep(t, 0.72, 1);
        const spread = 0.07 + 0.65 * inBrain;
        moteAt.setXYZ(i, at.x + drift[i * 3] * spread, at.y + drift[i * 3 + 1] * spread, at.z + drift[i * 3 + 2] * spread);
        const glow = Math.min(1, t * 10) * Math.min(1, (1 - t) * 6);
        moteShade.setXYZ(i, glow, glow, glow);
      }
      moteAt.needsUpdate = true;
      moteShade.needsUpdate = true;
    },
  };
}
