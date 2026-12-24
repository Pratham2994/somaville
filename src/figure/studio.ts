import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface Studio {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setPaper(color: THREE.Color): void;
  render(): void;
  resize(): void;
}

// A photo studio: one sheet of coloured paper that runs from the floor up the back wall, and one big soft key light.
export function createStudio(canvas: HTMLCanvasElement): Studio {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const background = new THREE.Color();
  scene.background = background;
  // Something soft for wet organs to reflect.
  const light = new THREE.PMREMGenerator(renderer);
  scene.environment = light.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);

  const key = new THREE.DirectionalLight(0xfff3e4, 1.75);
  key.position.set(-14, 26, 20);
  key.target.position.set(0, 9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 12, bottom: -12, near: 5, far: 70 });
  const fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.5);
  scene.add(key, key.target, fill);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 }));
  floor.receiveShadow = true;
  scene.add(floor);

  return {
    scene,
    camera,
    setPaper(color) {
      background.copy(color);
      // Light bounces off the paper, so the shadows on the body take its colour.
      fill.groundColor.copy(color);
      floor.material.color.copy(color).multiplyScalar(0.25);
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
