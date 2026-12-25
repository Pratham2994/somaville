import * as THREE from 'three';
import type { Figure } from './figure.ts';
import { road } from './grains.ts';
import { INSIDE_LIGHT, onlyInside, uniforms as figureUniforms } from './shaders.ts';

// The studio key light, in body space. Shaders turn it into view space themselves.
const KEY = 'normalize((viewMatrix * vec4(-0.5, 0.7, 0.6, 0.0)).xyz)';

// The drink is the one thing the player watches, so it must sit in the same light as the organ
// holding it. These shaders light themselves, so they take the cut's falloff by hand.
const openings = () => ({ uFrom: figureUniforms.uFrom, uTo: figureUniforms.uTo, uRadius: figureUniforms.uRadius });

// Drops and trickles sit on the skin, so they must disappear over a cut.
function onlySkin(mat: THREE.Material) {
  mat.transparent = true;
  mat.depthWrite = false;
  mat.stencilWrite = true;
  mat.stencilRef = 0;
  mat.stencilFunc = THREE.NotEqualStencilFunc;
}

// The same scatter every time, so time can run backwards.
const chance = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
const cycle = (x: number) => x - Math.floor(x);

// Liquid that stands in an organ: the organ's own shape, a little smaller, cut off at the water line.
// You look through it, so it is drawn twice: the far wall first, then the near wall over it.
export function createPool(organ: THREE.BufferGeometry, inset: number) {
  organ.computeBoundingBox();
  const { min, max } = organ.boundingBox!;
  const uniforms = {
    uColor: { value: new THREE.Color() },
    uLevel: { value: min.y },
    uTilt: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uInset: { value: inset },
  };
  const wall = (front: boolean) =>
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...openings() },
      transparent: true,
      depthWrite: false,
      side: front ? THREE.FrontSide : THREE.BackSide,
      vertexShader: /* glsl */ `
        uniform float uInset;
        varying vec3 vAt;
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          vAt = position - normal * uInset;
          vec4 mv = modelViewMatrix * vec4(vAt, 1.0);
          vN = normalize(normalMatrix * normal);
          vEye = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        ${INSIDE_LIGHT}
        uniform vec3 uColor;
        uniform float uLevel;
        uniform vec2 uTilt;
        uniform float uTime;
        varying vec3 vAt;
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          float ax = vAt.x * 16.0 + uTime * 4.5;
          float az = vAt.z * 21.0 - uTime * 3.6;
          float line = uLevel + dot(vAt.xz, uTilt) + 0.008 * sin(ax) + 0.006 * sin(az);
          float below = line - vAt.y;
          if (below < 0.0) discard;

          vec3 e = normalize(vEye);
          vec3 key = ${KEY};
          // Light that has come far through the drink loses more of itself, so the top is thin and bright and the bottom is deep.
          // The drink keeps its own colour: white mixed in would only turn it grey.
          float far = 1.0 - exp(-below * 3.4);
          vec3 col = uColor * mix(1.85, 0.62, far);
          float alpha = mix(0.42, 0.97, far);

          if (gl_FrontFacing) {
            col *= 0.86 + 0.30 * max(dot(normalize(vN), key), 0.0);
          } else {
            // The far wall is seen through the surface, which is tilted by the slosh and dented by the ripples.
            // From level with the drink you see no surface at all, so the shimmer comes only as you look down on it.
            vec3 up = normalize((viewMatrix * vec4(-(0.128 * cos(ax) + uTilt.x), 1.0, -(0.126 * cos(az) + uTilt.y), 0.0)).xyz);
            float look = dot(e, up);
            float sheen = smoothstep(0.02, 0.45, look);
            col = mix(col, vec3(0.90, 0.95, 1.0), 0.3 * sheen * pow(1.0 - look, 3.0));
            col += sheen * 0.7 * pow(max(dot(reflect(-e, up), key), 0.0), 70.0);
            alpha = mix(alpha, 1.0, 0.5);
          }
          // The first finger of the drink is where the light gets in.
          col += uColor * 0.7 * (1.0 - smoothstep(0.0, 0.09, below));
          // Water climbs the wall it stands in, and that line catches the light.
          float edge = 1.0 - smoothstep(0.0, 0.024, below);
          col = mix(col, mix(uColor * 2.4, vec3(1.0), 0.25), edge * 0.85);
          gl_FragColor = vec4(col * roomLight(vAt), max(alpha, edge));
          #include <colorspace_fragment>
        }`,
    });

  const mesh = new THREE.Mesh(organ, wall(false));
  const near = new THREE.Mesh(organ, wall(true));
  mesh.renderOrder = 1;
  near.renderOrder = 2;
  mesh.add(near);
  mesh.visible = false;
  let level = 0;
  let slosh = 0;
  let speed = 0;
  return {
    mesh,
    color: uniforms.uColor.value,
    // The height of the water line, in body units.
    level: () => uniforms.uLevel.value,
    splash(force: number) {
      speed += force;
    },
    // fill is 0 to 1 of the volume. The organ is narrow at the bottom, so the line rises fast at first.
    update(fill: number, now: number, dt: number) {
      level += (fill - level) * (1 - Math.exp(-dt * 5));
      speed += (-60 * slosh - 2.2 * speed) * dt;
      slosh += speed * dt;
      mesh.visible = level > 0.004;
      uniforms.uLevel.value = min.y + inset + (max.y - min.y - inset * 2) * level ** 0.55;
      uniforms.uTilt.value.set(slosh, slosh * 0.4);
      uniforms.uTime.value = now;
    },
  };
}

// Where the drink lands: a heap of drink with a crown of drops that jump and fall back.
// It always turns to face you, because the player looks at the pool from the side, where a flat ring would be one thin line.
function createSplash(color: THREE.Color, uTime: { value: number }, uAt: { value: THREE.Vector3 }) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.78).translate(0, 0.31, 0),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uTime, uAt, ...openings() },
      // Like the pool it breaks on: no stencil, so the skin in front of it hides it by depth alone.
      transparent: true,
      depthWrite: false,
      depthTest: true,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          // The plane is pushed up so that its own origin, and so vAt zero, stands on the water line.
          vAt = position.xy;
          gl_Position = projectionMatrix * (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(position.x, position.y, 0.0, 0.0));
        }`,
      fragmentShader: /* glsl */ `
        ${INSIDE_LIGHT}
        uniform vec3 uColor;
        uniform float uTime;
        uniform vec3 uAt;
        varying vec2 vAt;
        float blob(vec2 d, float r) { return smoothstep(r, 0.0, length(d)); }
        void main() {
          // The heap of drink standing where the stream digs in.
          float a = blob(vAt * vec2(1.0, 1.5), 0.22);
          // The wave it pushes out over the water. That wave is seen almost edge on, so it is a flat lens.
          a = max(a, blob(vAt * vec2(0.52, 3.4), 0.24) * 0.8);
          // Drops that leap off it and fall back.
          for (int k = 0; k < 8; k++) {
            float f = float(k);
            // The phases are scattered, not stepped, or the drops line up as one streak.
            float hop = fract(uTime * 1.6 + f * 0.37);
            vec2 d = vAt - vec2((f - 3.5) * 0.058 * (0.5 + 1.8 * hop), 0.07 + 1.4 * hop * (1.0 - hop));
            a += blob(d, 0.06 - 0.024 * hop) * (1.0 - hop);
          }
          gl_FragColor = vec4(mix(uColor * 2.6, vec3(1.0), 0.62) * roomLight(uAt), min(a, 1.0));
          #include <colorspace_fragment>
        }`,
    }),
  );
  // Over the stream, so the drink is seen to break on the pool.
  mesh.renderOrder = 10;
  mesh.visible = false;
  return mesh;
}

// Liquid that runs along a path, with a front and an end of its own.
// surface tells it where the pool it falls into stands, so it stops at the water line instead of running on under it.
// inAir is for the pour between the glass and his mouth: it hangs in the room, so nothing shades it.
export function createStream(path: THREE.Curve<THREE.Vector3>, radius: number, seconds: number, surface?: () => number, inAir = false) {
  const uniforms = {
    uColor: { value: new THREE.Color() },
    uFront: { value: 0 },
    uEnd: { value: 0 },
    uTime: { value: 0 },
    uDrops: { value: 0 },
    uLine: { value: -1e3 },
  };
  const geometry = new THREE.TubeGeometry(path, 90, radius, 10);
  // Twice: once solid, where nothing stands in front of it, and once faint, so you can still follow it behind an organ.
  const look = (fade: number) =>
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...openings(), uFade: { value: fade } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uFront;
        uniform float uEnd;
        uniform float uDrops;
        varying vec3 vN;
        varying float vFat;
        varying vec3 vAt;
        varying vec3 vEye;
        void main() {
          vAt = position;
          // A falling drink picks up speed, so it is fat where it leaves the lip and thin further down,
          // and the swell travels with it instead of standing still.
          float wave = (0.74 + 0.30 * sin(uv.x * 21.0 - uTime * 9.5) * sin(uv.x * 8.0 - uTime * 4.1)) * mix(1.12, 0.70, uv.x);
          // Drops that slide down a thin pipe, for the ureters.
          float ride = fract(uv.x * 3.0 - uTime * 0.4);
          float bead = 0.26 + 0.74 * exp(-pow((ride - 0.5) / 0.13, 2.0));
          // Both ends taper to a round nose: a square cut reads as a pipe, not a drink.
          float nose = sqrt(clamp((uFront - uv.x) / 0.03, 0.0, 1.0)) * sqrt(clamp((uv.x - uEnd) / 0.03, 0.0, 1.0));
          vFat = mix(wave, bead, uDrops) * nose;
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position - normal * ${radius.toFixed(4)} * (1.0 - vFat), 1.0);
          vEye = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        ${INSIDE_LIGHT}
        uniform vec3 uColor;
        uniform float uLine;
        uniform float uFade;
        varying vec3 vN;
        varying float vFat;
        varying vec3 vAt;
        varying vec3 vEye;
        void main() {
          if (vFat < 0.02) discard;
          // The drink ends in the pool, not under it.
          float under = uLine - vAt.y;
          if (under > 0.03) discard;
          vec3 n = normalize(vN);
          vec3 e = normalize(vEye);
          vec3 key = ${KEY};
          vec3 col = uColor * (0.6 + 0.95 * max(dot(n, key), 0.0) + 0.25 * n.y);
          // Almost everything you see on a dark drink is light thrown back off it, not its own colour.
          // Without this, coffee is a black line. The swell of the wave is what the light rides on,
          // so the shine travels down the stream as the drink does.
          float wet = 0.35 + 1.15 * smoothstep(0.55, 1.1, vFat);
          float round = 1.0 - abs(dot(n, e));
          col += mix(vec3(0.84, 0.86, 0.88), uColor * 5.0, 0.3) * pow(round, 3.4) * 0.6 * wet;
          col += vec3(1.0) * pow(max(dot(reflect(-e, n), key), 0.0), 34.0) * 1.5 * wet;
          gl_FragColor = vec4(col * ${inAir ? '1.0' : 'roomLight(vAt)'}, uFade * smoothstep(0.03, -0.01, under));
          #include <colorspace_fragment>
        }`,
    });

  const mesh = new THREE.Mesh(geometry, look(1));
  mesh.renderOrder = 9;
  const trace = new THREE.Mesh(geometry, look(0.42));
  onlyInside(trace.material);
  trace.renderOrder = 8;
  mesh.add(trace);
  mesh.visible = false;

  const uAt = { value: new THREE.Vector3() };
  const splash = createSplash(uniforms.uColor.value, uniforms.uTime, uAt);
  mesh.add(splash);
  // Where the drink lands: where the path meets the water line, or the end of the path when the pool stands lower.
  const steps = path.getSpacedPoints(60);
  const pooled = typeof surface === 'function';
  const lands = (line: number) => {
    const i = steps.findIndex((p) => p.y <= line);
    if (i === 0) return null;
    const p = i < 0 ? steps[steps.length - 1] : steps[i];
    splash.position.set(p.x, i < 0 ? p.y : line, p.z);
    uAt.value.copy(splash.position);
    return i < 0 ? 1 : i / (steps.length - 1);
  };

  let front = 2;
  let end = 2;
  let on = false;
  return {
    mesh,
    color: uniforms.uColor.value,
    // True once the liquid has reached the far end.
    arrived: () => on && front >= 1,
    set(flowing: boolean) {
      if (flowing && !on) {
        front = 0;
        end = 0;
      }
      on = flowing;
    },
    // Thin drops that never stop, for the way from kidney to bladder.
    drip() {
      uniforms.uDrops.value = 1;
      front = 1.05;
      end = -0.05;
      on = true;
    },
    update(now: number, dt: number) {
      front = Math.min(1.05, front + dt / seconds);
      if (!on) end = Math.min(1.1, end + dt / seconds);
      uniforms.uFront.value = front;
      uniforms.uEnd.value = on && !uniforms.uDrops.value ? -0.05 : end;
      uniforms.uTime.value = now;
      mesh.visible = end < front;
      // With no pool to fall into, nothing stops the stream and nothing breaks on it.
      const line = pooled ? surface!() : -1e3;
      uniforms.uLine.value = line;
      const at = lands(line);
      splash.visible = pooled && at !== null && on && front > at && !uniforms.uDrops.value;
    },
  };
}

// The drink standing in the glass he lifts. The glass tips, the drink does not: its surface is a
// plane that stays level in the room, which is the whole difference between a vessel and a lump.
export function createCupful(radius: number, height: number) {
  const uniforms = {
    uColor: { value: new THREE.Color() },
    // Which way is up, in the glass's own space, and how far up the surface stands along it.
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uLevel: { value: 0 },
    uFade: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.92, height, 28, 1).translate(0, height / 2, 0),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vAt;
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          vAt = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vEye = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec3 uUp;
        uniform float uLevel;
        uniform float uFade;
        varying vec3 vAt;
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          float below = uLevel - dot(vAt, uUp);
          if (below < 0.0) discard;
          vec3 n = normalize(vN);
          vec3 e = normalize(vEye);
          float far = 1.0 - exp(-below * 5.0);
          vec3 col = uColor * mix(1.7, 0.72, far) * (0.6 + 0.55 * max(dot(n, ${KEY}), 0.0));
          col += vec3(1.0) * pow(max(dot(reflect(-e, n), ${KEY}), 0.0), 36.0) * 0.6;
          // The waterline is the one edge of a drink that always catches the room.
          float line = 1.0 - smoothstep(0.0, 0.028, below);
          col = mix(col, mix(uColor * 2.2, vec3(1.0), 0.3), line * 0.9);
          // A pale drink lets the room through it, a dark one keeps it.
          float dense = 0.56 + 0.44 * (1.0 - dot(uColor, vec3(0.3, 0.5, 0.2)));
          gl_FragColor = vec4(col, uFade * max(min(dense, 1.0), line));
          #include <colorspace_fragment>
        }`,
    }),
  );
  return {
    mesh,
    color: uniforms.uColor.value,
    // up is the room's up turned into the glass's space. fade takes the drink away with the glass.
    update(up: THREE.Vector3, fade: number) {
      const steep = Math.max(0.2, up.y);
      // The surface climbs to the lip as the glass tips, and never over it.
      const high = Math.max(0.12, height * 0.97 - radius * Math.sqrt(1 - steep * steep) / steep);
      uniforms.uUp.value.copy(up);
      uniforms.uLevel.value = high * steep;
      uniforms.uFade.value = fade;
    },
  };
}

// Drops of sweat on the skin: they swell, run down and dry up. wet is 0 to 1.
export function createSweat(figure: Figure) {
  const spots = figure.sweatSpots;
  const count = Math.min(34, spots.length);
  // Clear water, not a pearl: you see the skin through the middle, and the light gathers round the edge.
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 10, 7),
    new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vEye = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          vec3 n = normalize(vN);
          float rim = pow(1.0 - max(dot(n, normalize(vEye)), 0.0), 2.6);
          float key = pow(max(dot(n, ${KEY}), 0.0), 60.0);
          gl_FragColor = vec4(vec3(0.80, 0.85, 0.90) * (0.34 + 0.90 * rim) + key * 1.4, 0.17 + 0.48 * rim + 0.7 * key);
          #include <colorspace_fragment>
        }`,
    }),
    count,
  );
  onlySkin(mesh.material);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  figure.group.add(mesh);

  // One spot each, spread over the forehead, the temples and the chest.
  const drops = Array.from({ length: count }, (_, i) => {
    const at = spots[Math.floor((i * spots.length) / count)];
    // Push it clear of the skin, away from the middle of the body.
    const out = new THREE.Vector3(at.x, 0, at.z - 0.55).normalize().multiplyScalar(0.022);
    return { at, out, period: 3.6 + 3.4 * chance(i, 1), phase: chance(i, 2), size: 0.7 + 0.7 * chance(i, 3) };
  });
  const put = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const still = new THREE.Quaternion();
  return {
    update(wet: number, now: number, _dt: number) {
      mesh.visible = wet > 0.02;
      if (!mesh.visible) return;
      drops.forEach((d, i) => {
        const life = cycle(now / d.period + d.phase);
        const grown = Math.min(1, life / 0.12) * (1 - THREE.MathUtils.smoothstep(life, 0.76, 1));
        const run = Math.max(0, life - 0.3) ** 2 * 1.3;
        const size = i < wet * count ? d.size * grown : 0;
        put.copy(d.at).add(d.out);
        put.y -= run;
        // A drop that runs leaves its round shape behind.
        scale.set(size, size * (1 + 2.2 * Math.min(0.5, run)), size * 0.55);
        mesh.setMatrixAt(i, m.compose(figure.posed(put), still, scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// A thin trickle down the inside of a thigh, when he waits too long.
export function createSpill(figure: Figure) {
  // Down the inside of his left thigh, a finger clear of the skin, starting under the hem of the shorts.
  const path = road([0.50, 6.62, 1.66], [0.52, 6.05, 1.69], [0.50, 5.45, 1.59], [0.50, 4.95, 1.58], [0.47, 4.45, 1.47]);
  const uniforms = { uTime: { value: 0 }, uFront: { value: 0 } };
  const pose = figureUniforms.uPose;
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(path, 40, 0.040, 10),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uFront;
        varying vec3 vN;
        varying vec3 vEye;
        varying float vFat;
        void main() {
          float ride = fract(uv.x * 2.2 - uTime * 0.55);
          float bead = 0.40 + 0.60 * exp(-pow((ride - 0.5) / 0.17, 2.0));
          // It gathers as it runs, and the front hangs as the heaviest drop of all.
          float grow = 0.55 + 0.70 * uv.x;
          float head = 1.0 + 0.85 * exp(-pow((uFront - 0.07 - uv.x) / 0.05, 2.0));
          vFat = min(1.5, bead * grow * head) * smoothstep(0.0, 0.1, uFront - uv.x) * smoothstep(0.0, 0.08, uv.x);
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position - normal * 0.040 * (1.0 - vFat), 1.0);
          vEye = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vEye;
        varying float vFat;
        void main() {
          if (vFat < 0.06) discard;
          vec3 n = normalize(vN);
          vec3 e = normalize(vEye);
          float key = max(dot(n, ${KEY}), 0.0);
          // Wet, not painted on: a pale amber body with a lit side and a shaded one, and a sheen that runs down it.
          float sheen = pow(max(dot(reflect(-e, n), ${KEY}), 0.0), 26.0);
          vec3 col = vec3(0.86, 0.74, 0.42) * (0.34 + 1.05 * key) + vec3(1.0, 0.99, 0.94) * sheen * 1.2;
          // Thinner where it curves away, but not so thin that the lit side, which is an edge, is lost.
          float round = smoothstep(0.0, 0.55, max(dot(n, e), 0.0));
          gl_FragColor = vec4(col, 0.52 + 0.42 * round);
          #include <colorspace_fragment>
        }`,
    }),
  );
  onlySkin(mesh.material);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  figure.group.add(mesh);

  const anchor = new THREE.Vector3(0.5, 5.3, 1.58);
  const put = new THREE.Vector3();
  let front = 0;
  return {
    update(leaking: boolean, now: number, dt: number) {
      front += ((leaking ? 1.05 : -0.05) - front) * (1 - Math.exp(-dt * (leaking ? 1.6 : 3)));
      uniforms.uFront.value = front;
      uniforms.uTime.value = now;
      mesh.visible = front > 0.02;
      // The trickle rides the leg: the shiver through posed(), and the knees that press together, which posed() leaves out.
      const knee = Math.exp(-(((anchor.y - 4.2) / 1.9) ** 2)) * pose.value.z;
      mesh.position.set(figure.posed(put.copy(anchor)).x - anchor.x - 0.24 * knee, 0, 0.22 * knee);
    },
  };
}
