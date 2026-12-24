import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

// A tapered open rod between two points.
export function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, sides = 6): THREE.BufferGeometry {
  const dir = b.clone().sub(a);
  const length = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.divideScalar(length));
  return new THREE.CylinderGeometry(rb, ra, length, sides, 1, true)
    .translate(0, length / 2, 0)
    .applyQuaternion(q)
    .translate(a.x, a.y, a.z);
}

export function tube(points: THREE.Vector3[], radius: number, segments = 24, sides = 6, closed = false): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), segments, radius, sides, closed);
}

let glowDot: THREE.DataTexture | undefined;

// Soft round lights. The color attribute dims single points, material.color dims them all.
export function dots(positions: Float32Array, size: number, color: THREE.Color): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  if (!glowDot) {
    const n = 32;
    const px = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      const r = Math.hypot((i % n) - n / 2 + 0.5, Math.floor(i / n) - n / 2 + 0.5) / (n / 2);
      px.fill(Math.round(255 * Math.max(0, 1 - r) ** 1.4), i * 4, i * 4 + 4);
    }
    glowDot = new THREE.DataTexture(px, n, n);
    glowDot.magFilter = THREE.LinearFilter;
    glowDot.minFilter = THREE.LinearFilter;
    glowDot.needsUpdate = true;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(positions.length).fill(1), 3));
  const mat = new THREE.PointsMaterial({
    size,
    color,
    map: glowDot,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

// The same body every time it loads.
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}
