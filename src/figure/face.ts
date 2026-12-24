import * as THREE from 'three';
import { mark, NECK } from './shaders.ts';

// The scanned head is open at the eyes: a slit 26 mm wide and 9 mm tall, centred on these points.
const EYES = [[-0.325, 15.18, 1.505], [0.312, 15.18, 1.505]].map(([x, y, z]) => new THREE.Vector3(x, y, z).sub(NECK));
// Wider than a real eyeball, so the ball fills the slit to its corners and no socket shows through.
const RADIUS = 0.145;
// How far the lid is turned. Back of this the slit is clear, forward of it the slit is skin.
const WIDE = -0.22;
// Shut leaves the lash line just inside the slit, so a closed eye still reads as an eye.
const SHUT = 0.38;

const { lerp, smoothstep } = THREE.MathUtils;
const WHITE = new THREE.Color(0xe9e2d6);
const LIMBUS = new THREE.Color(0x2a2018);
const IRIS = new THREE.Color(0x5b4027);
const PUPIL = new THREE.Color(0x0d0a08);

// One ball, painted: white, a dark rim, the iris, the pupil. Distance from the cornea's middle decides.
function eyeball(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(RADIUS, 48, 36).rotateX(Math.PI / 2);
  const at = geo.getAttribute('position');
  const paint = new Float32Array(at.count * 3);
  const shade = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const out = at.getZ(i) > 0 ? Math.hypot(at.getX(i), at.getY(i)) / RADIUS : 1;
    shade.copy(WHITE).lerp(LIMBUS, 1 - smoothstep(out, 0.44, 0.52));
    shade.lerp(IRIS, 1 - smoothstep(out, 0.3, 0.44));
    shade.lerp(PUPIL, 1 - smoothstep(out, 0.17, 0.21));
    shade.toArray(paint, i * 3);
  }
  return geo.setAttribute('color', new THREE.BufferAttribute(paint, 3));
}

// The lid: a cap that rides over the ball. Its edge is darker, the way a lash line is.
function lid(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(RADIUS * 1.05, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const at = geo.getAttribute('position');
  const paint = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const edge = 1 - smoothstep(at.getY(i) / (RADIUS * 1.05), 0, 0.22);
    paint.set([1 - 0.6 * edge, 1 - 0.66 * edge, 1 - 0.68 * edge], i * 3);
  }
  return geo.setAttribute('color', new THREE.BufferAttribute(paint, 3));
}

// Eyes and lids, on a head that turns around the neck. The scanned eyeballs are 17 thin layers, two smooth balls read better.
export function createFace(skin: THREE.Color) {
  const head = new THREE.Group();
  head.rotation.order = 'YXZ';
  head.position.copy(NECK);
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.24, envMapIntensity: 0.8 });
  const cover = new THREE.MeshStandardMaterial({ color: skin.clone().multiplyScalar(0.88), vertexColors: true, roughness: 0.68, side: THREE.DoubleSide });
  mark(white, true);
  mark(cover, true);
  const ball = eyeball();
  const cap = lid();
  const balls: THREE.Mesh[] = [];
  const lids: THREE.Mesh[] = [];
  for (const at of EYES) {
    const eye = new THREE.Mesh(ball, white);
    const over = new THREE.Mesh(cap, cover);
    eye.position.copy(at);
    over.position.copy(at);
    balls.push(eye);
    lids.push(over);
    head.add(eye, over);
  }

  let blink = 3;
  let open = 1;
  let glance = 2;
  const gaze = new THREE.Vector2();
  const drift = new THREE.Vector2();
  return {
    head,
    look(eyes: number, dt: number) {
      blink -= dt;
      if (blink < -0.12) blink = 1.6 + Math.random() * 4;
      glance -= dt;
      if (glance < 0) {
        glance = 1.5 + Math.random() * 3.5;
        drift.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.14);
      }
      gaze.lerp(drift, 1 - Math.exp(-dt * 14));
      open += (eyes - open) * (1 - Math.exp(-dt * 6));
      const wide = blink < 0 ? 0 : open;
      for (const over of lids) over.rotation.x = lerp(SHUT, WIDE, wide);
      // Heavy lids roll the eye up a little, as they do when a person is about to drop off. A blink is too short to move it.
      for (const eye of balls) eye.rotation.set(gaze.y - 0.24 * (1 - open), gaze.x, 0);
    },
  };
}
