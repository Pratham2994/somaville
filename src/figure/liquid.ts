import * as THREE from 'three';

// Liquid that stands in an organ: the organ's own shape, a little smaller, cut off at the water line.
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
  const mesh = new THREE.Mesh(
    organ,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms,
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
        uniform vec3 uColor;
        uniform float uLevel;
        uniform vec2 uTilt;
        uniform float uTime;
        varying vec3 vAt;
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          float line = uLevel + dot(vAt.xz, uTilt) + 0.008 * sin(vAt.x * 16.0 + uTime * 5.0) + 0.006 * sin(vAt.z * 21.0 - uTime * 4.0);
          float below = line - vAt.y;
          if (below < 0.0) discard;
          vec3 n = normalize(vN);
          vec3 e = normalize(vEye);
          vec3 col;
          // The far wall seen from above stands in for the flat surface.
          if (!gl_FrontFacing) col = uColor * 1.25 + 0.1;
          else {
            float light = 0.62 + 0.38 * max(dot(n, normalize(vec3(-0.5, 0.7, 0.6))), 0.0);
            float shine = pow(max(dot(reflect(-e, n), normalize(vec3(-0.5, 0.7, 0.6))), 0.0), 40.0);
            col = uColor * light + 0.55 * shine;
            col = mix(uColor * 1.35 + 0.16, col, smoothstep(0.0, 0.035, below));
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.visible = false;
  let level = 0;
  let slosh = 0;
  let speed = 0;
  return {
    mesh,
    color: uniforms.uColor.value,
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

// Liquid that runs along a path, with a front and an end of its own.
// hidden is a stretch, from one height down to another, where the liquid is behind skin.
export function createStream(path: THREE.Curve<THREE.Vector3>, radius: number, seconds: number, hidden: [number, number] = [0, 0]) {
  const uniforms = {
    uColor: { value: new THREE.Color() },
    uFront: { value: 0 },
    uEnd: { value: 0 },
    uTime: { value: 0 },
    uDrops: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(path, 90, radius, 10),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uFront;
        uniform float uEnd;
        uniform float uDrops;
        varying float vAlong;
        varying vec3 vN;
        varying float vBody;
        varying float vHigh;
        void main() {
          vHigh = position.z > 1.8 ? 99.0 : position.y;
          vAlong = uv.x;
          float wave = 0.82 + 0.18 * sin(uv.x * 46.0 - uTime * 15.0) * sin(uv.x * 19.0 - uTime * 9.0);
          float drops = smoothstep(0.1, 0.7, sin(uv.x * 40.0 - uTime * 6.0));
          float ends = smoothstep(0.0, 0.035, uFront - uv.x) * smoothstep(0.0, 0.035, uv.x - uEnd);
          vBody = mix(wave, drops, uDrops) * ends;
          vN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position - normal * ${radius.toFixed(4)} * (1.0 - vBody), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlong;
        varying vec3 vN;
        varying float vBody;
        varying float vHigh;
        void main() {
          if (vBody < 0.06 || (vHigh < ${hidden[0].toFixed(2)} && vHigh > ${hidden[1].toFixed(2)})) discard;
          float light = 0.7 + 0.3 * vN.y + 0.35 * pow(max(dot(normalize(vN), normalize(vec3(-0.5, 0.5, 0.8))), 0.0), 18.0);
          gl_FragColor = vec4(uColor * light, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.renderOrder = 9;
  mesh.visible = false;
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
    },
  };
}
