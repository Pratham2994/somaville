import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const FOV = 32;
// Half the height in view, in body units. A wide window leaves room for the clock above and the dock below.
// On a phone (below the page's 900 px breakpoint) the page already keeps the canvas clear of both.
const DESKTOP_WIDTH = 900;
const DESKTOP = { halfHeight: 12.9, y: -0.6 };
const PHONE = { halfHeight: 11.8, y: -0.3 };
const BLOOM_FAR = 0.85;
const BLOOM_NEAR = 0.4;

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  time: number;
  render(dt: number): void;
  resize(): void;
  focus(target: THREE.Vector3, distance: number): void;
  resetView(): void;
  setBloom(on: boolean): void;
  setPixelRatioCap(cap: number): void;
}

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const skyFragment = /* glsl */ `
varying vec3 vDir;
void main() {
  float t = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 low = vec3(0.002, 0.008, 0.012);
  vec3 mid = vec3(0.008, 0.03, 0.042);
  vec3 high = vec3(0.002, 0.007, 0.012);
  vec3 col = mix(low, mid, smoothstep(0.1, 0.48, t));
  col = mix(col, high, smoothstep(0.5, 0.95, t));
  gl_FragColor = vec4(col, 1.0);
}`;

const floorFragment = /* glsl */ `
varying vec3 vDir;
void main() {
  float r = length(vDir.xz);
  float edge = smoothstep(1.0, 0.55, r);
  float glow = exp(-r * r * 2.2) * edge;
  float rings = 0.5 + 0.5 * sin(r * 26.0);
  float ring = smoothstep(0.95, 1.0, rings) * exp(-r * 3.0) * 0.3 * edge;
  vec3 col = vec3(0.04, 0.22, 0.27) * glow * 0.5 + vec3(0.08, 0.45, 0.5) * ring;
  gl_FragColor = vec4(col, clamp(glow * 0.7 + ring, 0.0, 1.0));
}`;

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(120, 24, 16),
    new THREE.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, side: THREE.BackSide, depthWrite: false }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position / 13.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: floorFragment,
      transparent: true,
      depthWrite: false,
    }),
  );
  floor.position.y = -10.2;
  floor.renderOrder = -5;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = THREE.MathUtils.degToRad(62);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(108);
  controls.minAzimuthAngle = THREE.MathUtils.degToRad(-55);
  controls.maxAzimuthAngle = THREE.MathUtils.degToRad(55);
  controls.minDistance = 4;
  controls.maxDistance = 60;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.7;

  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }),
  );
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), BLOOM_FAR, 0.65, 0.78);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const home = { target: new THREE.Vector3(0, DESKTOP.y, 0), distance: 40 };
  const goal = { target: home.target.clone(), distance: home.distance };
  let moving = false;
  let pixelCap = 1.75;

  const stage: Stage = {
    renderer,
    scene,
    camera,
    controls,
    time: 0,
    resize() {
      const w = canvas.clientWidth || 1;
      const h = canvas.clientHeight || 1;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelCap));
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      camera.aspect = w / h;
      const halfFov = THREE.MathUtils.degToRad(FOV / 2);
      const frame = w < DESKTOP_WIDTH ? PHONE : DESKTOP;
      const fitH = frame.halfHeight / Math.tan(halfFov);
      const fitW = 6.4 / Math.tan(halfFov) / Math.min(camera.aspect, 1.2);
      home.distance = Math.max(fitH, fitW);
      controls.maxDistance = home.distance * 1.5;
      const atHome = goal.target.equals(home.target);
      home.target.y = frame.y;
      if (atHome) {
        goal.target.copy(home.target);
        goal.distance = home.distance;
      }
      camera.updateProjectionMatrix();
    },
    focus(target, distance) {
      goal.target.copy(target);
      goal.distance = distance;
      moving = true;
    },
    resetView() {
      goal.target.copy(home.target);
      goal.distance = home.distance;
      moving = true;
    },
    setBloom(on) {
      bloom.enabled = on;
    },
    setPixelRatioCap(cap) {
      pixelCap = cap;
      stage.resize();
    },
    render(dt) {
      stage.time += dt;
      if (moving) {
        const k = 1 - Math.exp(-dt * 4.5);
        controls.target.lerp(goal.target, k);
        const offset = camera.position.clone().sub(controls.target);
        const d = THREE.MathUtils.lerp(offset.length(), goal.distance, k);
        camera.position.copy(controls.target).add(offset.setLength(d));
        if (controls.target.distanceTo(goal.target) < 0.01 && Math.abs(d - goal.distance) < 0.05) moving = false;
      }
      controls.update();
      const far = THREE.MathUtils.smoothstep(controls.getDistance() / home.distance, 0.25, 0.8);
      bloom.strength = THREE.MathUtils.lerp(BLOOM_NEAR, BLOOM_FAR, far);
      composer.render(dt);
    },
  };

  camera.position.set(0, 1.2, 40);
  controls.target.copy(home.target);
  stage.resize();
  camera.position.set(0, 1.2, home.distance);
  goal.distance = home.distance;
  return stage;
}
