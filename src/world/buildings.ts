import * as THREE from 'three';
import { PALETTE } from './layout.ts';

export interface CityOptions {
  count: number;
  // True when the organ-local point is inside the organ volume.
  inside: (x: number, y: number, z: number) => boolean;
  min: [number, number, number];
  max: [number, number, number];
  tint: THREE.ColorRepresentation;
  glow?: THREE.ColorRepresentation;
  seed?: number;
  width?: [number, number];
  fill?: [number, number];
  density?: number;
}

const vertex = /* glsl */ `
attribute float aSeed;
varying vec3 vWorld; // organ-local, so windows stay put when the district moves
varying vec3 vNormal;
varying float vSeed;
void main() {
  vec4 lp = instanceMatrix * vec4(position, 1.0);
  vWorld = lp.xyz;
  vNormal = normalize(mat3(instanceMatrix) * normal);
  vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * lp;
}`;

const fragment = /* glsl */ `
uniform vec3 uTint;
uniform vec3 uGlow;
uniform float uActivity;
uniform float uTime;
uniform float uDensity;
uniform float uBoost;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 n = normalize(vNormal);
  float wall = 1.0 - step(0.5, abs(n.y));
  float u = abs(n.x) > 0.5 ? vWorld.z : vWorld.x;
  vec2 cell = vec2(u, vWorld.y) * uDensity;
  vec2 id = floor(cell);
  vec2 f = fract(cell);
  float h = hash(id + vSeed * 37.0);
  float lit = step(h, clamp(uActivity, 0.05, 1.0));
  float flick = 0.78 + 0.22 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
  float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75);
  float diff = 0.3 + 0.7 * max(dot(n, normalize(vec3(-0.4, 0.8, 0.5))), 0.0);
  vec3 col = uTint * diff * 0.55;
  col += uGlow * win * wall * lit * flick * (1.5 + 1.3 * hash(id + 3.1)) * uBoost;
  col += uGlow * 0.18 * (1.0 - wall) * step(0.9, n.y) * uActivity * uBoost;
  gl_FragColor = vec4(col, 1.0);
}`;

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// A little downtown that fills an organ volume: towers rise from the floor of the volume to part of its height.
export class City {
  readonly mesh: THREE.InstancedMesh;
  private readonly mat: THREE.ShaderMaterial;

  constructor(o: CityOptions) {
    const rand = rng(o.seed ?? 7);
    const [w0, w1] = o.width ?? [0.07, 0.16];
    const [f0, f1] = o.fill ?? [0.3, 0.9];
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const seeds = new Float32Array(o.count);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        uTint: { value: new THREE.Color(o.tint) },
        uGlow: { value: new THREE.Color(o.glow ?? PALETTE.window) },
        uActivity: { value: 0.4 },
        uTime: { value: 0 },
        uDensity: { value: o.density ?? 26 },
        uBoost: { value: 1 },
      },
    });
    const mesh = new THREE.InstancedMesh(geo, this.mat, o.count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);
    let placed = 0;
    for (let tries = 0; placed < o.count && tries < o.count * 40; tries++) {
      const x = o.min[0] + rand() * (o.max[0] - o.min[0]);
      const z = o.min[2] + rand() * (o.max[2] - o.min[2]);
      let lo = Infinity;
      let hi = -Infinity;
      const steps = 24;
      for (let i = 0; i <= steps; i++) {
        const y = o.min[1] + ((o.max[1] - o.min[1]) * i) / steps;
        if (o.inside(x, y, z)) {
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
      }
      if (hi <= lo) continue;
      const w = w0 + rand() * (w1 - w0);
      const h = Math.max(0.05, (hi - lo) * (f0 + rand() * (f1 - f0)));
      q.setFromAxisAngle(yAxis, (rand() - 0.5) * 0.5);
      m.compose(new THREE.Vector3(x, lo, z), q, new THREE.Vector3(w, h, w * (0.8 + rand() * 0.5)));
      mesh.setMatrixAt(placed, m);
      seeds[placed] = rand();
      placed++;
    }
    mesh.count = placed;
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    this.mesh = mesh;
  }

  // 0 is a sleepy district with a few lights on, 1 is every window lit.
  setActivity(a: number): void {
    this.mat.uniforms.uActivity.value = a;
  }

  setBoost(b: number): void {
    this.mat.uniforms.uBoost.value = b;
  }

  tick(time: number): void {
    this.mat.uniforms.uTime.value = time;
  }
}
