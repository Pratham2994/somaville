import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface Studio {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setPaper(color: THREE.Color): void;
  render(): void;
  resize(): void;
}

// Where his feet meet the paper. app.ts stands him here.
const GROUND = 0;

const WARM = new THREE.Color(0xfff0dd);
const hue = new THREE.Color();

// The cove: paper lies flat under his feet, curves up and stands all around him,
// so there is no corner and no edge whichever way he is turned.
function cove(): THREE.LatheGeometry {
  const flat = 15;
  const bend = 3.6;
  const line = [new THREE.Vector2(0, GROUND)];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    line.push(new THREE.Vector2(flat + bend * Math.sin(a), GROUND + bend * (1 - Math.cos(a))));
  }
  line.push(new THREE.Vector2(flat + bend, GROUND + 38));
  return new THREE.LatheGeometry(line, 56);
}

// Dark in the corners, and a grain fine enough to break the banding on so much flat paper.
const finishShader = {
  vertex: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.86);
      float corner = 1.0 - 0.22 * smoothstep(0.03, 0.26, dot(d, d));
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(vec3(corner + (grain - 0.5) * 0.014), 1.0);
    }`,
};

// The dark that gathers where he touches the paper. A cast shadow alone leaves him floating.
const contactShader = {
  vertex: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec2 vUv;
    void main() {
      gl_FragColor = vec4(vec3(1.0 - 0.5 * (1.0 - smoothstep(0.12, 0.5, length(vUv - 0.5)))), 1.0);
    }`,
};

export function createStudio(canvas: HTMLCanvasElement): Studio {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Neutral keeps the paper and the skin at their own colour and only rolls off the brightest light.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.98;

  const scene = new THREE.Scene();
  const background = new THREE.Color();
  scene.background = background;
  // Something soft for wet organs to reflect.
  const room = new THREE.PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);

  const key = new THREE.DirectionalLight(0xfff0dd, 2.1);
  key.position.set(-7, 26, 19);
  key.target.position.set(0, 9.5, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.radius = 9;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 12, bottom: -12, near: 5, far: 70 });
  // Cool and from behind, to draw a line down his edge and lift him off the paper.
  const rim = new THREE.DirectionalLight(0xd7e6f2, 1.8);
  rim.position.set(14, 12, -12);
  rim.target.position.set(0, 11, 0);
  // A low card in front, the colour of the paper, to open the shadow side.
  const bounce = new THREE.DirectionalLight(0xffffff, 0.5);
  bounce.position.set(6, 1, 14);
  bounce.target.position.set(0, 10, 0);
  const sky = new THREE.HemisphereLight(0xe6eef5, 0xffffff, 0.22);
  // In front of the open chest, clear of the body. Stood inside the cut it touched the liver and
  // burned it white; from out here the same falloff crosses the whole cavity instead of one organ.
  const inside = new THREE.PointLight(0xffe0c8, 7, 16, 2);
  inside.position.set(-0.5, 12.9, 4.6);
  scene.add(key, key.target, rim, rim.target, bounce, bounce.target, sky, inside);

  // Only the far side of the cove is drawn, so the near side never comes between him and the camera.
  const paper = new THREE.MeshStandardMaterial({ roughness: 0.96, side: THREE.BackSide, envMapIntensity: 0.3 });
  const sweep = new THREE.Mesh(cove(), paper);
  sweep.receiveShadow = true;
  scene.add(sweep);

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 2.8).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ vertexShader: contactShader.vertex, fragmentShader: contactShader.fragment, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false }),
  );
  contact.position.set(0, GROUND + 0.01, 0.6);
  scene.add(contact);

  const finish = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: finishShader.vertex, fragmentShader: finishShader.fragment, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthTest: false, depthWrite: false }),
  );
  finish.frustumCulled = false;
  finish.renderOrder = 999;
  scene.add(finish);

  return {
    scene,
    camera,
    setPaper(color) {
      // Paper takes a lot of light, so it is mixed darker than its colour to keep it off white.
      paper.color.copy(color).multiplyScalar(0.6);
      // Beyond the paper is only the dark of the room, which no view should reach.
      background.copy(color).multiplyScalar(0.72);
      // Light bounces off the paper, so the shadows on the body take its colour.
      sky.groundColor.copy(color);
      bounce.color.copy(color);
      // The paper carries the hour, so the lamps follow it: bright and warm by day,
      // low and the colour of the room at night. Only its brightness says which it is.
      const noon = THREE.MathUtils.smoothstep(color.r * 0.3 + color.g * 0.6 + color.b * 0.1, 0.34, 0.68);
      hue.copy(color).multiplyScalar(1 / Math.max(color.r, color.g, color.b, 1e-4));
      key.intensity = 0.95 + 1.25 * noon;
      key.color.copy(hue).lerp(WARM, 0.4 + 0.4 * noon);
      rim.intensity = 1.0 + 0.9 * noon;
      bounce.intensity = 0.3 + 0.25 * noon;
      inside.intensity = 3.0 + 4.5 * noon;
    },
    render: () => renderer.render(scene, camera),
    resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
  };
}
