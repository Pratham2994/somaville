import * as THREE from 'three';

export interface GlassOptions {
  rim?: number;
  base?: number;
  power?: number;
}

const vertex = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform float uRim;
uniform float uBase;
uniform float uPower;
uniform float uPulse;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), uPower);
  vec3 col = uColor * (0.5 + 1.6 * f) + uColor * uPulse;
  gl_FragColor = vec4(col, clamp(uBase + f * uRim + uPulse * 0.15, 0.0, 1.0));
}`;

// A see-through shell that glows at its edges. uPulse (0..1) adds a brief flash, used for heartbeats and highlights.
export function glassMaterial(color: THREE.ColorRepresentation, o: GlassOptions = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uRim: { value: o.rim ?? 0.7 },
      uBase: { value: o.base ?? 0.07 },
      uPower: { value: o.power ?? 2.4 },
      uPulse: { value: 0 },
    },
  });
}
