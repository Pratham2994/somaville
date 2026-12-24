import * as THREE from 'three';
import * as sim from '../sim/body.ts';
import { vitals } from '../sim/vitals.ts';
import type { OrganView } from '../world/api.ts';
import { ORGAN_IDS, SPOTS, type OrganId } from '../world/layout.ts';
import { tickRhythm } from '../world/rhythm.ts';
import { createStage } from '../world/stage.ts';

// Dev harness. Open /preview.html?only=heart to see one organ, or ?all=1 for everything that exists.
// window.preview exposes the body and actions so a script can drive it and take screenshots.
const params = new URLSearchParams(location.search);
const only = params.get('only');
const stage = createStage(document.getElementById('c') as HTMLCanvasElement);
const body = sim.newBody(Number(params.get('hour') ?? 8), 0.2);
const speed = Number(params.get('speed') ?? 1);

const files = import.meta.glob('../world/organs/*.ts', { eager: true }) as Record<string, { create?: () => OrganView }>;
const mods = import.meta.glob('../world/{shell,blood}.ts', { eager: true }) as Record<string, Record<string, unknown>>;

const views: OrganView[] = [];
const found: string[] = [];
for (const id of ORGAN_IDS) {
  if (only && only !== id) continue;
  const mod = files[`../world/organs/${id}.ts`];
  if (!mod?.create) continue;
  const view = mod.create();
  stage.scene.add(view.group);
  views.push(view);
  found.push(id);
}

type Extra = { group: THREE.Object3D; update(v: ReturnType<typeof vitals>, t: number, dt: number): void };
const extras: Extra[] = [];
if (!only || only === 'blood' || only === 'skin') {
  for (const [path, mod] of Object.entries(mods)) {
    const make = (mod.createShell ?? mod.createBlood) as (() => Extra) | undefined;
    if (!make) continue;
    if (only === 'blood' && !path.includes('blood')) continue;
    if (only === 'skin' && !path.includes('shell')) continue;
    const e = make();
    stage.scene.add(e.group);
    extras.push(e);
    found.push(path);
  }
}

if (only && only in SPOTS) {
  const s = SPOTS[only as OrganId];
  const dist = Math.max(s.size[0], s.size[1]) * 2.2 + 3;
  stage.focus(new THREE.Vector3(...s.pos), dist);
}

declare global {
  interface Window {
    preview: { body: sim.Body; sim: typeof sim; found: string[]; frames: number; stage: typeof stage };
  }
}
window.preview = { body, sim, found, frames: 0, stage };

let last = performance.now();
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  sim.advance(body, dt * speed);
  const v = vitals(body);
  tickRhythm(v.hr, v.rr, dt);
  for (const view of views) view.update(v, stage.time, dt);
  for (const e of extras) e.update(v, stage.time, dt);
  stage.render(dt);
  window.preview.frames++;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.addEventListener('resize', () => stage.resize());
