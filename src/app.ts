import * as THREE from 'three';
import { loadFigure, type Opening, type Part } from './figure/figure.ts';
import { createSwarm, GULLET, ride, road, spot, within } from './figure/grains.ts';
import { createPool, createStream } from './figure/liquid.ts';
import { createStudio } from './figure/studio.ts';
import { createLife, DRINKS, type Drink } from './play/life.ts';
import { ORGANS } from './play/organs.ts';
import { createSound } from './play/sound.ts';
import { vitals } from './sim/vitals.ts';

const FEET = 0.78;
// Body minutes in each real second.
const PACE = 1;
// Holding a time button starts at this pace and doubles every second, up to the limit.
const FAST = 25;
const FASTEST = 420;
// From here on, days fly by, and he looks after himself.
const ALONE = 100;
// One tap pours one cup. Holding pours on.
const CUP_SECONDS = 2.8;
const SWALLOW = 0.9;
const HOME = { x: 0, y: 10.75, far: 31, turn: -0.2, tilt: 0.05 };

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = $<HTMLCanvasElement>('#stage');
const say = $('.say');
const card = $('.organ');

async function open() {
  try {
    const studio = createStudio(canvas);
    return { studio, figure: await loadFigure('./body.glb') };
  } catch (error) {
    say.textContent = 'The body could not load. Check your connection and reload the page. The game also needs a browser with WebGL 2.';
    say.classList.add('on');
    throw error;
  }
}
const { studio, figure } = await open();
studio.scene.add(figure.group);
const life = createLife();
const sound = createSound();

const cuts: Record<string, { opening: Opening; radius: number }> = {};
for (const [name, [x1, y1, x2, y2, radius]] of Object.entries({
  throat: [0.05, 12.6, 0.05, 13.7, 0.38],
  body: [0.05, 9.85, 0.05, 12.7, 1.2],
  low: [0.05, 8.95, 0.05, 9.85, 1.16],
  // Above the eyes, so he keeps his face.
  thigh: [0.9, 4.9, 0.95, 6.15, 0.42],
  calf: [0.92, 2.1, 0.92, 3.2, 0.3],
  arm: [-2.22, 10.9, -1.98, 12.0, 0.25],
  head: [0, 16.05, 0, 16.05, 0.66],
} as Record<string, [number, number, number, number, number]>)) {
  const opening = { from: spot(x1, y1, 0), to: spot(x2, y2, 0), radius: 0 };
  cuts[name] = { opening, radius };
  figure.openings.push(opening);
}

const stomach = createPool(figure.parts.stomach.geometry, 0.035);
const bladder = createPool(figure.parts.bladder.geometry, 0.03);
bladder.color.set(0xe3b53a);
const sip = createStream(GULLET, 0.07, SWALLOW, [14.72, 14.1]);
const drips = [
  createStream(road([0.5, 10.25, 1.15], [0.36, 9.6, 1.1], [0.42, 8.8, 1.0], [0.16, 8.2, 0.95]), 0.035, 1),
  createStream(road([-0.5, 10.25, 1.15], [-0.36, 9.6, 1.1], [-0.42, 8.8, 1.0], [-0.16, 8.2, 0.95]), 0.035, 1),
];
for (const d of drips) {
  d.color.set(0xe3b53a);
  d.drip();
}
figure.group.add(stomach.mesh, bladder.mesh, sip.mesh, ...drips.map((d) => d.mesh));

const cup = new THREE.Group();
{
  const wall = [[0, 0], [0.2, 0], [0.245, 0.03], [0.3, 0.52], [0.275, 0.52], [0.22, 0.06], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y));
  const glaze = new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.3, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.LatheGeometry(wall, 40), glaze);
  body.castShadow = true;
  cup.add(body);
  cup.position.set(0.84, 14.56, 2.3);
  cup.rotation.z = 1.18;
  cup.scale.setScalar(0);
  figure.group.add(cup);
}

// What the grains show, and one grain for each: 1.5 mg of caffeine, 1 g of sugar, 2 g of food.
let time = 0;
const MOUTH = spot(0, 14.72, 1.7);
const inStomach = (i: number) => within(i, 2, [0.15, 10.72, 1.5], [0.85, 11.15, 1.6]);
const inGut = (i: number) => within(i, 5, [-0.65, 8.9, 1.75], [0.75, 10.3, 1.75]);
const virusLog = () => (life.body.flu && life.body.flu.V > 1 ? Math.log10(life.body.flu.V) : -1);
const swarms = [
  createSwarm(figure, { color: 0x3a1f12, count: 220, radius: 0.04 }, (i, goal) => {
    const blood = life.body.caffBlood / 1.5;
    if (i < blood) ride(goal, i, time);
    else goal.copy(inGut(i));
    return i < blood + (life.body.caffGut / 1.5) * 0.5 ? 1 : 0;
  }),
  createSwarm(figure, { color: 0xfffaf0, count: 120, radius: 0.04 }, (i, goal) => {
    const blood = Math.max(0, life.body.glucose - 90) * 1.1;
    if (i < blood) ride(goal, i + 501, time);
    else goal.copy(inGut(i + 200));
    return i < blood + life.body.gutCarb ? 1 : 0;
  }),
  createSwarm(figure, { color: 0xa9793f, count: 70, radius: 0.07, enter: MOUTH }, (i, goal) => {
    const s = life.body.stomach;
    goal.copy(inStomach(i + 400));
    return i < (s.fat + s.prot + s.carb) / 2 && life.blend()[3][1] > 4 ? 1 : 0;
  }),
];

swarms.push(
  createSwarm(figure, { color: 0x6d4a8c, count: 130, radius: 0.075, spiky: true }, (i, goal) => {
    // The first ones sit in the windpipe, the rest in the two lungs, beside the heart.
    if (i < 14) goal.copy(within(i, 2, [-0.08, 12.75, 1.5], [0.14, 13.6, 1.5]));
    else if (i % 2) goal.copy(within(i, 2, [0.72, 11.9, 1.6], [1.0, 12.9, 1.6]));
    else goal.copy(within(i, 2, [-0.98, 11.9, 1.6], [-0.36, 13.1, 1.6]));
    const load = virusLog();
    return load > -1 && i < Math.max(2, 130 * (load / 5.4) ** 2.2) ? 1 : 0;
  }),
);

const view = { ...HOME };
const goal = { ...HOME };
let picked: Part | null = null;

function pick(part: Part | null) {
  picked = part && ORGANS[part] ? part : null;
  card.hidden = !picked;
  if (!picked) {
    Object.assign(goal, { x: HOME.x, y: HOME.y, far: HOME.far });
    return;
  }
  const organ = ORGANS[picked]!;
  $('.organ h2').textContent = organ.name;
  $('.organ .text').textContent = organ.text;
  [goal.x, goal.y, goal.far] = organ.view;
}

const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const inside = (Object.keys(ORGANS) as Part[]).map((p) => figure.parts[p]);
const back = (o: THREE.Object3D) => (Object.keys(figure.parts) as Part[]).find((p) => figure.parts[p] === o)!;
function organAt(x: number, y: number): Part | null {
  pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  ray.setFromCamera(pointer, studio.camera);
  const p = new THREE.Vector3();
  for (const hit of ray.intersectObjects(inside, false)) if (figure.isOpen(figure.group.worldToLocal(p.copy(hit.point)))) return back(hit.object);
  return null;
}

// One finger turns him, two fingers or the wheel come closer, a tap picks an organ.
const fingers = new Map<number, { x: number; y: number }>();
let moved = 0;
let spread = 0;
const apart = () => {
  const [a, b] = [...fingers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 1) moved = 0;
  if (fingers.size === 2) spread = apart();
});
canvas.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) {
    if (e.pointerType === 'mouse') canvas.style.cursor = organAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
    return;
  }
  const dx = e.clientX - f.x;
  const dy = e.clientY - f.y;
  f.x = e.clientX;
  f.y = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  if (fingers.size === 2) {
    const now = apart();
    zoom(spread / now);
    spread = now;
  } else if (moved > 6) {
    goal.turn = THREE.MathUtils.clamp(goal.turn - dx * 0.006, -1.15, 1.15);
    goal.y = THREE.MathUtils.clamp(goal.y + (dy * goal.far * 0.42) / innerHeight, 3, 15.6);
  }
});
const lift = (e: PointerEvent) => {
  if (fingers.size === 1 && moved <= 6 && e.type === 'pointerup') pick(organAt(e.clientX, e.clientY));
  fingers.delete(e.pointerId);
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
const zoom = (by: number) => (goal.far = THREE.MathUtils.clamp(goal.far * by, 6, 46));
canvas.addEventListener('wheel', (e) => (e.preventDefault(), zoom(Math.exp(e.deltaY * 0.0011))), { passive: false });
$('.organ .close').onclick = () => pick(null);
addEventListener('keydown', (e) => e.key === 'Escape' && pick(null));

let quiet = 0;
function tell(text: string, seconds = 3 + text.length * 0.055) {
  say.textContent = text;
  say.classList.add('on');
  quiet = performance.now() + seconds * 1000;
}

// Runs while the button is held. A key press or a screen reader click counts as one tap.
function hold(button: HTMLElement, start: () => void, stop: () => void) {
  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    button.setPointerCapture(e.pointerId);
    start();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, stop);
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}

let pouring: Drink | null = null;
let held = false;
let until = 0;
const onTheWay: { drink: Drink; at: number; seconds: number }[] = [];
function startPour(drink: Drink) {
  pouring = drink;
  held = true;
  quiet = Math.min(quiet, performance.now() + 600);
  until = time + CUP_SECONDS;
  sip.color.set(DRINKS[drink].color);
  sip.set(false);
  sip.set(true);
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-drink]')) {
  const drink = button.dataset.drink as Drink;
  hold(button, () => startPour(drink), () => (held = false));
  button.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    startPour(drink);
    held = false;
  });
}

// -1 back, 0 as usual, 1 fast.
let winding = 0;
let woundAt = 0;
const wind = (way: number) => {
  if (winding !== way) woundAt = time;
  winding = way;
};
hold($('.back'), () => wind(-1), () => wind(0));
hold($('.fast'), () => wind(1), () => wind(0));
$('.back').onkeydown = $('.fast').onkeydown = (e) => {
  if (e.key === ' ' || e.key === 'Enter') wind((e.currentTarget as HTMLElement).className === 'back' ? -1 : 1);
};
$('.back').onkeyup = $('.fast').onkeyup = () => wind(0);

$('.meal').onclick = () => {
  if (life.meal()) tell('A plate of rice, chicken and vegetables. This takes hours, not minutes.');
  else tell('He is full. Let some of it go down first.');
};
$('.run').onclick = () => life.run();
$('.sleep').onclick = () => life.sleep();
$('.sound').onclick = (e) => (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(sound.toggle()));
$('.flu').onclick = () => life.flu();
$('.restroom').onclick = () => life.restroom();

function pourOn(dt: number) {
  if (pouring && !held && time >= until) {
    pouring = null;
    sip.set(false);
  }
  if (pouring) onTheWay.push({ drink: pouring, at: time + SWALLOW, seconds: dt });
  while (onTheWay.length > 0 && onTheWay[0].at <= time) {
    const drop = onTheWay.shift()!;
    if (life.pour(drop.drink, drop.seconds)) {
      stomach.splash(dt * 1.4 * Math.sin(time * 9));
      continue;
    }
    onTheWay.length = 0;
    pouring = null;
    sip.set(false);
    tell('He is full. Let some of it go down first.');
  }
}

const DAY = new THREE.Color(0xd3dcd8);
const DUSK = new THREE.Color(0xdccfc6);
const NIGHT = new THREE.Color(0x93a3ad);
const paper = DAY.clone();
const sky = new THREE.Color();
const dye = new THREE.Color();
const part = new THREE.Color();
let beat = 0;
let breath = 0;

function draw(dt: number) {
  const { body } = life;
  const v = vitals(body);

  // The clock runs fast for the body, but a heart and a breath keep the pace they have in life.
  beat += (dt * v.hr) / 60;
  breath += (dt * v.rr) / 60;
  const running = body.runLeft > 0;
  const chest = 0.5 - 0.5 * Math.cos(breath * Math.PI * 2);
  sound.update(beat, chest, pouring !== null, life.fill());
  figure.live({ beat, breath: chest, flush: Math.max(0, (v.shares.muscle - 0.2) / 0.5), fever: Math.min(1, v.fever / 1.6), asleep: body.asleep }, dt);

  dye.setRGB(0, 0, 0);
  let sum = 0;
  for (const [color, amount] of life.blend()) {
    dye.add(part.set(color).multiplyScalar(amount));
    sum += amount;
  }
  if (sum > 1) stomach.color.copy(dye.multiplyScalar(1 / sum));
  stomach.update(life.fill(), time, dt);
  if (running) stomach.splash(dt * 3 * Math.sin(time * 14));
  // A full bladder grows like a ball and comes up in front of the gut.
  const swell = Math.cbrt(Math.max(30, body.bladder) / 100);
  for (const mesh of [figure.parts.bladder, bladder.mesh]) {
    mesh.scale.setScalar(swell);
    mesh.position.set(0, 7.92 + 0.288 * swell, 1.05 + 0.3 * swell);
  }
  bladder.update(0.8, time, dt);
  figure.wet(stomach.color, life.outflow(), time);
  sip.update(time, dt);
  // Urine comes in drops, quicker when the kidneys have more to do.
  // The gut lies in front of the kidneys and the pancreas, so it moves aside to show them.
  const aside = picked === 'kidneys' || picked === 'bladder' || picked === 'pancreas';
  figure.parts.smallgut.visible = figure.parts.largegut.visible = !aside;
  for (const d of drips) d.update(time * Math.min(4, 0.4 + body.urineRate * 0.5), dt);
  for (const d of drips) d.mesh.visible = aside && picked !== 'pancreas';
  for (const s of swarms) s.update(time, dt);

  const ease = 1 - Math.exp(-dt * 3);
  cup.scale.setScalar(cup.scale.x + ((pouring ? 1 : 0) - cup.scale.x) * (1 - Math.exp(-dt * 9)));
  const open: Record<string, boolean> = {
    throat: true,
    body: true,
    low: body.bladder > 150 || picked === 'bladder' || picked === 'kidneys',
    thigh: running || picked === 'muscles',
    calf: running || picked === 'muscles',
    arm: running || picked === 'muscles',
    head: body.caffBlood > 5 || body.asleep || body.sleepPressure > 0.6 || picked === 'brain',
  };
  for (const [name, { opening, radius }] of Object.entries(cuts)) opening.radius += ((open[name] ? radius : -0.35) - opening.radius) * ease;

  const day = Math.cos(((v.hour - 13) / 24) * Math.PI * 2);
  sky.copy(NIGHT).lerp(DUSK, THREE.MathUtils.smoothstep(day, -0.75, -0.1)).lerp(DAY, THREE.MathUtils.smoothstep(day, -0.1, 0.45));
  paper.lerp(sky, 1 - Math.exp(-dt * 1.5));
  studio.setPaper(paper);
  document.documentElement.style.setProperty('--paper', `#${paper.getHexString()}`);

  const glide = calm.matches ? 1 : 1 - Math.exp(-dt * 3.4);
  for (const k of ['x', 'y', 'far', 'turn', 'tilt'] as const) view[k] += (goal[k] - view[k]) * glide;
  const tall = innerWidth / innerHeight < 0.8;
  const far = view.far * (tall ? 1.18 : 1);
  const eye = view.y + FEET;
  // The buttons take the bottom, so he stands a little higher than the middle.
  studio.camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (tall ? 0.07 : 0.045), innerWidth, innerHeight);
  studio.camera.position.set(view.x + Math.sin(view.turn) * far, eye + far * view.tilt, Math.cos(view.turn) * far);
  studio.camera.lookAt(view.x, eye, 0);
  figure.group.position.y = FEET + (running && !calm.matches ? 0.1 * Math.abs(Math.sin(time * 8)) : 0);

  $('.clock').textContent = life.clock();
  $('.day').textContent = `Day ${Math.floor(body.t / 1440) + 1}`;
  $('.run').setAttribute('aria-pressed', String(running));
  $('.sleep').setAttribute('aria-pressed', String(body.asleep));
  $('.sleep span').textContent = body.asleep ? 'Wake' : 'Sleep';
  $('.flu').setAttribute('aria-pressed', String(body.flu !== null));
  $('.restroom').hidden = body.bladder < 200;
  if (picked) $('.organ .now').textContent = ORGANS[picked]!.now(body, v);
  if (performance.now() > quiet) say.classList.remove('on');
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  time += dt;
  const pace = winding ? Math.min(FASTEST, FAST * 2 ** (time - woundAt)) : PACE;
  if (winding < 0) {
    pouring = null;
    onTheWay.length = 0;
    sip.set(false);
    if (!life.rewind(pace * dt)) tell('This is where his day began.', 2);
  } else {
    pourOn(dt);
    const news = life.live(pace * dt, pace > ALONE);
    if (news) tell(news);
  }
  draw(dt);
  studio.render();
  requestAnimationFrame(frame);
}

addEventListener('resize', studio.resize);
studio.resize();
if (import.meta.env.DEV) Object.assign(window, { life });
document.body.classList.add('ready');
tell('Give him something to drink. Hold the button to keep pouring.', 7);
requestAnimationFrame(frame);
