import * as THREE from 'three';
import type { Vitals } from '../sim/vitals.ts';
import type { LabelAnchor, OrganFactory, OrganView, World } from './api.ts';
import { createGulp } from './gulp.ts';
import { ORGAN_IDS, SPOTS, type OrganId } from './layout.ts';
import { tickRhythm } from './rhythm.ts';
import { createShell } from './shell.ts';
import { createStage } from './stage.ts';

type Blood = { group: THREE.Object3D; update(v: Vitals, time: number, dt: number): void };

const organFiles = import.meta.glob<{ create?: OrganFactory }>('./organs/*.ts', { eager: true });
const bloodFiles = import.meta.glob<{ createBlood?: () => Blood }>('./blood.ts', { eager: true });

const DRAG_PX = 5;
const CLOSEST = 7;
const FOLLOW_DISTANCE = 17;
// A tower behind thin glass wins the click over the glass, so the heart stays clickable through a lung.
const GLASS_PENALTY = 1;
const SLOW_FRAME = 0.03;
const SLOW_FRAMES = 120;

export function createWorld(canvas: HTMLCanvasElement): World {
  const stage = createStage(canvas);
  const { renderer, camera, scene } = stage;

  const views = new Map<OrganId, OrganView>();
  const organPickables: THREE.Object3D[] = [];
  for (const id of ORGAN_IDS) {
    const view = organFiles[`./organs/${id}.ts`]?.create?.();
    if (!view) continue;
    for (const object of view.pickables) object.traverse((o) => (o.userData.organ = id));
    view.group.userData.organ = id;
    organPickables.push(...view.pickables);
    views.set(id, view);
    scene.add(view.group);
  }

  const shell = createShell();
  for (const object of shell.pickables) object.userData.organ = 'skin';
  scene.add(shell.group);

  const blood = bloodFiles['./blood.ts']?.createBlood?.();
  if (blood) scene.add(blood.group);

  const gulp = createGulp();
  scene.add(gulp.points);
  let following = false;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const hits: THREE.Intersection[] = [];

  function pick(clientX: number, clientY: number): OrganId | null {
    const box = canvas.getBoundingClientRect();
    pointer.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    hits.length = 0;
    raycaster.intersectObjects(organPickables, true, hits);
    let organ: OrganId | null = null;
    let nearest = Infinity;
    for (const { object, distance } of hits) {
      const glass = ((object as THREE.Mesh).material as THREE.Material).transparent;
      const depth = distance + (glass ? GLASS_PENALTY : 0) - (object.userData.headStart ?? 0);
      if (depth >= nearest) continue;
      nearest = depth;
      organ = object.userData.organ;
    }
    if (organ) return organ;
    return raycaster.intersectObjects(shell.pickables, true).length ? 'skin' : null;
  }

  const pickCallbacks: ((id: OrganId | null) => void)[] = [];
  let onHover: (id: OrganId | null) => void = () => {};
  const down = { x: 0, y: 0, moved: true };
  const hover = { x: 0, y: 0, stale: false };

  // Without a new goal the stage would keep pulling the view back to the mouthful.
  function letGo() {
    if (following) stage.focus(stage.controls.target, stage.controls.getDistance());
    following = false;
  }
  canvas.addEventListener('wheel', letGo, { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    letGo();
    down.x = e.clientX;
    down.y = e.clientY;
    // A second finger is a pinch, so the whole gesture stops counting as a click.
    down.moved = !e.isPrimary || e.button !== 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_PX) down.moved = true;
    hover.x = e.clientX;
    hover.y = e.clientY;
    hover.stale = e.pointerType === 'mouse' && e.buttons === 0;
  });
  canvas.addEventListener('pointerleave', () => {
    hover.stale = false;
    onHover(null);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down.moved || !e.isPrimary) return;
    const id = pick(e.clientX, e.clientY);
    for (const cb of pickCallbacks) cb(id);
  });

  let selected: OrganId | null = null;
  const target = new THREE.Vector3();

  function select(id: OrganId | null) {
    following = false;
    if (selected) views.get(selected)?.setSelected?.(false);
    selected = id;
    if (id) views.get(id)?.setSelected?.(true);
    if (!id || id === 'skin') {
      stage.resetView();
      return;
    }
    const { pos, size } = SPOTS[id];
    // The stage keeps its zoom limit at 1.5 times the home distance.
    const home = stage.controls.maxDistance / 1.5;
    stage.focus(target.set(...pos), THREE.MathUtils.clamp(Math.max(size[0], size[1]) * 1.9 + 4, CLOSEST, home));
  }

  let frameTime = 1 / 60;
  let slowFrames = 0;
  let reduced = false;

  function resize() {
    stage.resize();
    if (reduced) renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
    // The home distance depends on the canvas shape, so refit the body when nothing is in focus.
    if (!selected || selected === 'skin') stage.resetView();
  }
  new ResizeObserver(resize).observe(canvas);

  function guardFrameRate(dt: number) {
    if (reduced) return;
    frameTime += (dt - frameTime) * 0.05;
    slowFrames = frameTime > SLOW_FRAME ? slowFrames + 1 : 0;
    if (slowFrames < SLOW_FRAMES) return;
    reduced = true;
    stage.setBloom(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
  }

  const anchors: LabelAnchor[] = ORGAN_IDS.map((id) => ({ id, x: 0, y: 0, visible: false }));
  const spot = new THREE.Vector3();

  return {
    update(v, dt) {
      tickRhythm(v.hr, v.rr, dt);
      for (const view of views.values()) view.update(v, stage.time, dt);
      shell.update(v, stage.time, dt);
      blood?.update(v, stage.time, dt);
      if (hover.stale) {
        hover.stale = false;
        const over = pick(hover.x, hover.y);
        canvas.style.cursor = over ? 'pointer' : '';
        onHover(over);
      }
      const travelling = gulp.update(dt);
      if (following && travelling) stage.focus(gulp.head, FOLLOW_DISTANCE);
      else if (following) {
        following = false;
        stage.resetView();
      }
      guardFrameRate(dt);
      stage.render(dt);
    },
    select,
    swallow(kind, follow) {
      gulp.start(kind);
      if (following) stage.resetView();
      following = follow;
    },
    onHover(cb) {
      onHover = cb;
    },
    onPick(cb) {
      pickCallbacks.push(cb);
    },
    labelAnchors() {
      for (const anchor of anchors) {
        const { pos, anchor: touch = pos } = SPOTS[anchor.id];
        spot.set(...touch).applyMatrix4(camera.matrixWorldInverse);
        anchor.visible = spot.z < 0;
        spot.applyMatrix4(camera.projectionMatrix);
        anchor.x = (spot.x * 0.5 + 0.5) * canvas.clientWidth;
        anchor.y = (0.5 - spot.y * 0.5) * canvas.clientHeight;
      }
      return anchors;
    },
    resetView() {
      following = false;
      stage.resetView();
    },
    reset() {
      gulp.stop();
      following = false;
      stage.resetView();
    },
    resize,
  };
}
