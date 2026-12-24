import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrganFactory } from '../api.ts';
import { glassMaterial } from '../glass.ts';
import { PALETTE } from '../layout.ts';

function softDot(): THREE.DataTexture {
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const d = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 15.5;
    px.fill(255, i * 4, i * 4 + 3);
    px[i * 4 + 3] = 255 * Math.max(0, 1 - d) ** 1.4;
  }
  const tex = new THREE.DataTexture(px, n, n);
  tex.needsUpdate = true;
  return tex;
}

const DOT = softDot();

export function dotMaterial(color: THREE.Color, size: number): THREE.PointsMaterial {
  return new THREE.PointsMaterial({
    color,
    size,
    map: DOT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const STEPS = 400;

// Glowing dots that travel along one or more paths. Density changes how many are on the road, not how fast they go.
export class Flow {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly tracks: Float32Array[];
  private readonly offset: Float32Array;
  private readonly at: THREE.BufferAttribute;
  // Starts at 1 because the first frame can arrive with a tiny negative dt.
  private phase = 1;

  constructor(paths: THREE.Curve<THREE.Vector3>[], count: number, color: THREE.Color, size: number, spread = 0) {
    this.tracks = paths.map((p) => new Float32Array(p.getSpacedPoints(STEPS).flatMap((q) => [q.x, q.y, q.z])));
    this.offset = Float32Array.from({ length: count * 3 }, (_, i) => Math.sin(i * 12.9898) * spread);
    this.at = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.BufferGeometry().setAttribute('position', this.at);
    this.points = new THREE.Points(geo, dotMaterial(color, size));
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  // step is the share of the path covered this frame, density is 0..1.
  move(step: number, density: number): void {
    this.phase += step;
    const n = Math.round(this.at.count * Math.min(1, Math.max(0, density)));
    this.points.geometry.setDrawRange(0, n);
    this.points.visible = n > 0;
    const k = this.tracks.length;
    const out = this.at.array;
    for (let i = 0; i < n; i++) {
      const track = this.tracks[i % k];
      // Golden-ratio spacing keeps the dots even for any draw count.
      const s = ((Math.floor(i / k) * 0.618034 + (i % k) * 0.37 + this.phase) % 1) * STEPS;
      const j = Math.floor(s);
      const f = s - j;
      for (let c = 0; c < 3; c++) {
        const a = track[j * 3 + c];
        out[i * 3 + c] = a + (track[j * 3 + 3 + c] - a) * f + this.offset[i * 3 + c];
      }
    }
    this.at.needsUpdate = true;
  }
}

const SUN = new THREE.Vector3(-0.4, 0.8, 0.5).normalize();

// The stage has no lights, so solid parts carry their shading in vertex colours.
export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const base = new THREE.Color(color);
  const n = new THREE.Vector3();
  const normal = g.getAttribute('normal');
  const colors = new Float32Array(normal.count * 3);
  for (let i = 0; i < normal.count; i++) {
    const l = 0.35 + 0.65 * Math.max(0, n.fromBufferAttribute(normal, i).dot(SUN));
    colors.set([base.r * l, base.g * l, base.b * l], i * 3);
  }
  return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export function solid(parts: THREE.BufferGeometry[]): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
}

const TURNS = 11;

// Hairpin rows that swap between a front and a back layer. At 1 unit per 10 cm the path is about 3.5 m, near the 3 m of a living gut.
function coil(): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [new THREE.Vector3(-0.1, -0.45, 0.1), new THREE.Vector3(-0.75, -0.5, 0.2)];
  const per = 7;
  const rowHalf = (row: number) => 1.12 * Math.sqrt(1 - (1.5 * (row / (TURNS - 1) - 0.45)) ** 2 * 0.6);
  for (let row = 0; row < TURNS; row++) {
    const v = row / (TURNS - 1);
    const half = rowHalf(row);
    const dir = row % 2 ? -1 : 1;
    for (let i = 0; i < per; i++) {
      const u = (i / (per - 1)) * 2 - 1;
      const sway = 0.1 * Math.sin(u * 5.2 + row * 0.42);
      const z = row % 2 ? 0.0 : 0.52;
      pts.push(
        new THREE.Vector3(
          dir * u * half,
          -0.85 - 1.6 * v + sway - 0.06 * u,
          z + 0.13 * Math.cos(u * 1.5) * (row % 2 ? -1 : 1) + 0.04 * Math.sin(u * 5 + row),
        ),
      );
    }
    if (row === TURNS - 1) continue;
    // One extra point outside each end rounds the hairpin.
    const last = pts[pts.length - 1];
    pts.push(new THREE.Vector3(dir * (Math.max(half, rowHalf(row + 1)) + 0.13), last.y - 0.07, 0.26));
  }
  pts.push(new THREE.Vector3(-1.5, -2.25, 0.15));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

const RADIUS = 0.145;
const VILLI = 1100;

function villi(path: THREE.Curve<THREE.Vector3>): THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const geo = paint(new THREE.ConeGeometry(0.014, 0.055, 4).translate(0, 0.0275, 0), 0xffffff);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), VILLI);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const perRing = 5;
  const rings = VILLI / perRing;
  const frames = path.computeFrenetFrames(rings, false);
  for (let i = 0; i < VILLI; i++) {
    const ring = Math.floor(i / perRing);
    const a = ((i % perRing) / perRing) * Math.PI * 2 + ring * 0.6;
    const inward = frames.normals[ring].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[ring], Math.sin(a));
    const at = path.getPointAt(ring / rings).addScaledVector(inward, -RADIUS * 0.95);
    mesh.setMatrixAt(i, m.compose(at, q.setFromUnitVectors(up, inward), one));
  }
  mesh.frustumCulled = false;
  return mesh;
}

export const create: OrganFactory = () => {
  const group = new THREE.Group();
  const path = coil();
  path.arcLengthDivisions = 1200;

  const glass = glassMaterial(PALETTE.tint.gut, { rim: 0.65, base: 0.17, power: 1.7 });
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(path, 800, RADIUS, 10), glass);
  pipe.renderOrder = 3;
  const coreMat = new THREE.MeshBasicMaterial();
  const core = new THREE.Mesh(new THREE.TubeGeometry(path, 800, 0.022, 5), coreMat);
  const docks = villi(path);
  const cargo = new Flow([path], 260, new THREE.Color(1.8, 0.85, 0.22), 0.28, 0.045);
  group.add(core, docks, cargo.points, pipe);

  const idle = new THREE.Color(0.2, 0.055, 0.03);
  const busy = new THREE.Color(0.95, 0.27, 0.09);
  const dockIdle = new THREE.Color(0.5, 0.24, 0.17);
  const dockBusy = new THREE.Color(1.5, 0.7, 0.25);
  return {
    group,
    pickables: [pipe],
    update(v, time, dt) {
      const a = v.gutActivity;
      coreMat.color.lerpColors(idle, busy, a);
      docks.material.color.lerpColors(dockIdle, dockBusy, a * (0.85 + 0.15 * Math.sin(time * 3)));
      cargo.move(dt * (0.006 + 0.03 * a), 0.12 + 0.88 * a);
    },
    setSelected(on) {
      glass.uniforms.uPulse.value = on ? 0.3 : 0;
    },
  };
};
