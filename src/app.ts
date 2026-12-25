import * as THREE from 'three';
import { SOURCES } from './data/sources.ts';
import { loadFigure, type Opening, type Part } from './figure/figure.ts';
import { chance, createSwarm, GULLET, LIPS, LIVER, ride, road, soak, spot, within } from './figure/grains.ts';
import { createCupful, createPool, createSpill, createStream, createSweat } from './figure/liquid.ts';
import { NECK, onlyInside } from './figure/shaders.ts';
import { createStudio } from './figure/studio.ts';
import { createLife, DRINKS, type Drink, type News } from './play/life.ts';
import { ORGANS } from './play/organs.ts';
import { createSound } from './play/sound.ts';
import type { Body } from './sim/body.ts';
import { vitals, type Vitals } from './sim/vitals.ts';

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
// The opening shot: he stands whole, feet and all, so the paper floor and the shadow he casts on it are seen.
// The camera is 24 degrees tall, so this distance puts his 17 units of height across most of the screen.
const PORTRAIT = { x: 0, y: 7.25, far: 49, turn: -0.2, tilt: 0.05 };
// Where the game is played: the open trunk fills the frame, and the head with its cut stays in.
const HOME = { ...PORTRAIT, y: 11.9, far: 26 };
// A phone is short of width, not of height, so there the close shot goes nearer and crops the thighs.
// The frame widens this distance again by 1.18 on a tall screen.
const NEAR = { ...HOME, far: 23 };
const close = () => (innerWidth / innerHeight < 0.8 ? NEAR : HOME);
// The opening shot is held this long, then the camera comes in by itself.
const INTRO = 2.4;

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
// The drink stops at the water line in the stomach, not under it.
const sip = createStream(GULLET, 0.095, SWALLOW, () => (stomach.mesh.visible ? stomach.level() : -1e3));
// Between the lips and the open chest it runs behind closed skin, where nothing may show.
onlyInside(sip.mesh.material);
// Where the drink leaves the glass: in front of his mouth and a little above it.
const LIP: [number, number, number] = [0.22, 14.72, 1.98];
// The one stretch of the pour that hangs in the room. Without it the glass stands at his face and
// nothing is seen to leave it. It starts a little inside the glass and ends inside his mouth, so
// it is seen to come out of the one and go into the other.
const pour = createStream(road([0.25, 14.77, 2.03], [0.16, 14.66, 1.86], [0.06, 14.57, 1.68]), 0.055, 0.22, undefined, true);
const sips = [pour, sip];
const drips = [
  createStream(road([0.5, 10.25, 1.15], [0.36, 9.6, 1.1], [0.42, 8.8, 1.0], [0.16, 8.2, 0.95]), 0.035, 1),
  createStream(road([-0.5, 10.25, 1.15], [-0.36, 9.6, 1.1], [-0.42, 8.8, 1.0], [-0.16, 8.2, 0.95]), 0.035, 1),
];
for (const d of drips) {
  d.color.set(0xe3b53a);
  d.drip();
}
figure.group.add(stomach.mesh, bladder.mesh, sip.mesh, ...drips.map((d) => d.mesh));
// The pour hangs between the rim and his lips. Both of those ride on the head, so it has to as well.
pour.mesh.position.copy(NECK).negate();
figure.head.add(pour.mesh);
const sweat = createSweat(figure);
const spill = createSpill(figure);

// He drinks from a glass, so the drink itself is what the player sees, whichever one they picked.
// The glass is lifted and tipped to his mouth, which is what reads as a man taking a drink.
const CUP_H = 0.46;
const CUP_R = 0.195;
const cup = new THREE.Group();
const cupful = createCupful(CUP_R * 0.7, CUP_H - 0.08);
const UP = new THREE.Vector3(0, 1, 0);
// Along the glass, from base to rim. A man brings a glass up in front of his face, so the base
// stands forward of the rim as well as out to his left. Laid flat across the cheek instead, the
// glass read as a dark patch stuck on him from every angle.
const TIPPED = new THREE.Vector3(-0.4, 0.86, -0.31).normalize();
const RESTING = new THREE.Vector3(-0.14, 0.97, -0.2).normalize();
// The pour leaves the low side of the rim, so the base stands a glass back along it and a radius
// up the other way. Placing the glass by that point keeps the pour where the drink really leaves it.
const AT_LIPS = new THREE.Vector3()
  .copy(UP)
  .addScaledVector(TIPPED, -UP.dot(TIPPED))
  .normalize()
  .multiplyScalar(CUP_R)
  .add(spot(...LIP))
  .addScaledVector(TIPPED, -CUP_H)
  // The glass hangs off the head, so it keeps the rim at his mouth however he turns.
  .sub(NECK);
// Where the hand waits between drinks: down at the collarbone and out in front of him.
const HELD_LOW = AT_LIPS.clone().add(new THREE.Vector3(0.22, -1.05, 0.34));
const tip = { on: new THREE.Quaternion().setFromUnitVectors(UP, TIPPED), off: new THREE.Quaternion().setFromUnitVectors(UP, RESTING) };
const glass = new THREE.MeshStandardMaterial({ color: 0xeef2f1, roughness: 0.08, side: THREE.DoubleSide, transparent: true, depthWrite: false });
// A flat wash of white read as a card taped to his face. Real glass is seen only where you look
// along it: the rim, and the walls that turn away from you.
glass.customProgramCacheKey = () => 'tumbler';
glass.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    '#include <color_fragment>\n    diffuseColor.a *= 0.06 + 1.5 * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);',
  );
};
{
  const wall = [[0, 0], [0.19, 0], [0.203, 0.03], [0.216, 0.3], [CUP_R, CUP_H], [0.202, CUP_H], [0.192, 0.3], [0.172, 0.07], [0, 0.055]].map(([x, y]) => new THREE.Vector2(x, y));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(wall, 40), glass);
  // Two walls of glass over a drink would wash it out, so the drink is laid over the near wall.
  // At this size the tint a real glass puts on what stands behind it is not worth the cost.
  shell.renderOrder = 11;
  cupful.mesh.renderOrder = 12;
  // It stands on the floor of the glass, which is thicker than the wall.
  cupful.mesh.position.y = 0.07;
  cup.add(shell, cupful.mesh);
  cup.visible = false;
  figure.head.add(cup);
}

// What the grains show, and one grain for each: 1.5 mg of caffeine, 1 g of sugar, 2 g of food, 0.2 g of alcohol.
let time = 0;
const ETOH_G = 0.2;
// How many grains of alcohol the liver has in its hands at any moment. It works at its own steady
// pace, so this many are drawn in whether he has had one beer or five.
const DRAIN = 10;
const LIVER_AT = spot(...LIVER);
const MOUTH = spot(...LIPS);
const inStomach = (i: number) => within(i, 2, [0.15, 10.72, 1.5], [0.85, 11.15, 1.6]);
const inGut = (i: number) => within(i, 5, [-0.65, 8.9, 1.75], [0.75, 10.3, 1.75]);
const virusLog = () => (life.body.flu && life.body.flu.V > 1 ? Math.log10(life.body.flu.V) : -1);
// Draws the last grains of a pile into the liver and lets them go out there. band is how many are
// on their way in at once, which is the whole difference between the two drinks: it follows the
// pile for caffeine, and it never changes for alcohol.
function intoLiver(goal: THREE.Vector3, i: number, pile: number, band: number) {
  const taken = Math.min(1, Math.max(0, (i - pile + band) / band));
  if (taken === 0) return Math.min(1, pile - i);
  // Quick in, then a long wait on the liver itself, so the knot of grains it is working on
  // is the thing you see, and not the way they got there.
  goal.lerp(LIVER_AT, taken ** 0.35);
  goal.x += 0.1 * (chance(i, 30) - 0.5) * taken;
  goal.y += 0.14 * (chance(i, 31) - 0.5) * taken;
  goal.z += 0.1 * (chance(i, 32) - 0.5) * taken;
  return Math.min(1, pile - i) * (1 - 0.7 * taken);
}
const swarms = [
  createSwarm(figure, { color: 0x3a1f12, count: 220, radius: 0.04 }, (i, goal) => {
    const blood = life.body.caffBlood / 1.5;
    const waiting = (life.body.caffGut / 1.5) * 0.5;
    // Caffeine that is still in the drink stays in the stomach, and moves on as the stomach empties.
    const held = waiting * Math.min(1, life.body.stomach.water / 120);
    if (i >= blood) {
      goal.copy(i < blood + held ? inStomach(i + 700) : inGut(i));
      return i < blood + waiting ? 1 : 0;
    }
    ride(goal, i, time);
    return intoLiver(goal, i, blood, blood * 0.09);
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
    return i < (s.fat + s.prot + s.carb) / 2 && life.mix().food > 4 ? 1 : 0;
  }),
  // Alcohol dissolves in water, so it does not ride the blood the way caffeine does: it sits in
  // every part of him that holds water, and the only way out is through the liver.
  createSwarm(figure, { color: 0x4fb2a4, count: 200, radius: 0.032, enter: MOUTH }, (i, goal) => {
    const b = life.body;
    const blood = b.etohBlood / ETOH_G;
    const gut = blood + b.etohGut / ETOH_G;
    const all = gut + b.etohStomach / ETOH_G;
    if (i >= all) return 0;
    // It leaves the stomach with the rest of the drink, is taken up in the gut, and then it is
    // in all of him at once.
    if (i >= blood) {
      goal.copy(i >= gut ? inStomach(i + 900) : inGut(i + 900));
      return 1;
    }
    soak(goal, i, time);
    return intoLiver(goal, i, blood, DRAIN);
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

const view = { ...PORTRAIT };
const goal = { ...PORTRAIT };
let intro = INTRO;
// Once the player has moved the camera, it is theirs: the opening move does not take it back.
let taken = false;
let picked: Part | null = null;

function pick(part: Part | null) {
  picked = part && ORGANS[part] ? part : null;
  card.hidden = !picked;
  figure.glow(picked);
  if (!picked) {
    const { x, y, far } = close();
    Object.assign(goal, { x, y, far });
    return;
  }
  const organ = ORGANS[picked]!;
  $('.organ h2').textContent = organ.name;
  $('.organ .text').textContent = organ.text;
  [goal.x, goal.y, goal.far] = organ.view;
}

const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const back = new Map<THREE.Object3D, Part>((Object.keys(ORGANS) as Part[]).map((p) => [figure.parts[p], p]));
const here = new THREE.Vector3();
// Every organ under the pointer, from the front back. It skips what is hidden, and what is cut away.
function organsAt(x: number, y: number): Part[] {
  pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  ray.setFromCamera(pointer, studio.camera);
  const found: Part[] = [];
  for (const hit of ray.intersectObjects([...back.keys()].filter((m) => m.visible), false)) {
    const part = back.get(hit.object)!;
    figure.group.worldToLocal(here.copy(hit.point));
    if (figure.isOpen(here) && figure.isThere(part, here) && !found.includes(part)) found.push(part);
  }
  return found;
}

// Organs lie behind each other, so a second tap in the same place goes one deeper.
// The camera moves to the organ it picks, so the first tap's stack is kept for the next ones.
let tapped = { x: -1e3, y: -1e3, deep: 0, stack: [] as Part[] };
function tap(x: number, y: number) {
  const again = picked !== null && tapped.stack.length > 1 && Math.hypot(x - tapped.x, y - tapped.y) < 30;
  const stack = again ? tapped.stack : organsAt(x, y);
  if (stack.length === 0) {
    tapped.stack = [];
    pick(null);
    return;
  }
  tapped = { x, y, deep: again ? (tapped.deep + 1) % stack.length : 0, stack };
  pick(stack[tapped.deep]);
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
    if (e.pointerType === 'mouse') canvas.style.cursor = organsAt(e.clientX, e.clientY).length > 0 ? 'pointer' : 'grab';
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
    taken = true;
    goal.turn = THREE.MathUtils.clamp(goal.turn - dx * 0.006, -1.15, 1.15);
    goal.y = THREE.MathUtils.clamp(goal.y + (dy * goal.far * 0.42) / innerHeight, 3, 15.6);
  }
});
const lift = (e: PointerEvent) => {
  if (fingers.size === 1 && moved <= 6 && e.type === 'pointerup') tap(e.clientX, e.clientY);
  fingers.delete(e.pointerId);
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
const zoom = (by: number) => ((taken = true), (goal.far = THREE.MathUtils.clamp(goal.far * by, 6, 56)));
canvas.addEventListener('wheel', (e) => (e.preventDefault(), zoom(Math.exp(e.deltaY * 0.0011))), { passive: false });
$('.organ .close').onclick = () => pick(null);

const guide = $('.guide');
let guideOpen = false;
const showGuide = (on: boolean) => {
  guideOpen = on;
  guide.hidden = !on;
  $('.about').setAttribute('aria-expanded', String(on));
};
$('.guide .cites').innerHTML = Object.values(SOURCES)
  .map(({ cite, url }) => `<li><a href="${url}" target="_blank" rel="noopener">${cite}</a></li>`)
  .join('');
// One panel at a time: the About notes take the place of an organ card.
$('.about').onclick = () => (pick(null), showGuide(!guideOpen));
$('.guide .close').onclick = () => showGuide(false);

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (guideOpen) showGuide(false);
  else pick(null);
});

let quiet = 0;
let shownAt = 0;
let said: string | null = null;
const waiting: News[] = [];

function tell(text: string, seconds = 3 + text.length * 0.055, id: string | null = null) {
  say.textContent = text;
  say.classList.add('on');
  said = id;
  shownAt = performance.now();
  quiet = shownAt + seconds * 1000;
}

// News takes its turn, so no line is cut off while it is still being read.
function queue(news: News) {
  if (performance.now() < quiet) {
    if (waiting.length < 3) waiting.push(news);
  } else tell(news.text, undefined, news.id);
}

// Pressing anything is an answer to whatever the screen is saying, so the line steps aside
// and what the press itself causes is told instead of waiting its turn.
function acted() {
  quiet = Math.min(quiet, performance.now() + 600);
}

function hush() {
  waiting.length = 0;
  said = null;
  quiet = 0;
  say.classList.remove('on');
}

function keepUp() {
  const t = performance.now();
  // A line whose cause has gone, after a rewind for example, does not stay.
  if (said && t - shownAt > 2000 && !life.holds(said)) quiet = 0;
  if (t < quiet) return;
  while (waiting.length > 0) {
    const next = waiting.shift()!;
    if (life.holds(next.id)) return tell(next.text, undefined, next.id);
  }
  say.classList.remove('on');
  said = null;
}

// Runs while the button is held, by pointer or by the space or enter key.
// A screen reader click, which has no pointer and no key behind it, counts as one tap.
function hold(button: HTMLElement, start: () => void, stop: () => void) {
  let byKey = false;
  // Every button drives the same few globals, so a button that is not holding must never stop
  // anything. Pressing one button blurs the last one, and that blur would undo the new press.
  let holding = false;
  const begin = () => {
    holding = true;
    start();
  };
  const end = () => {
    if (!holding) return;
    holding = false;
    stop();
  };
  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    // Capture keeps the hold alive when the finger slides off the button. Some browsers
    // refuse it for a pointer that is already gone, and the button still gets its pointerup.
    try {
      button.setPointerCapture(e.pointerId);
    } catch {
      // Nothing to do: the hold works without it.
    }
    begin();
  });
  button.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) begin();
    byKey = true;
  });
  button.addEventListener('click', (e) => {
    // A key press and a mouse click both end in a click event. Neither is a new tap.
    if (e.detail !== 0 || byKey) {
      byKey = false;
      return;
    }
    begin();
    end();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) button.addEventListener(type, end);
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}

let pouring: Drink | null = null;
let held = false;
let until = 0;
// He turns his head away until this moment, when he will take no more.
let awayUntil = 0;
const onTheWay: { drink: Drink; at: number; seconds: number }[] = [];
function stopPour() {
  pouring = null;
  held = false;
  onTheWay.length = 0;
  for (const s of sips) s.set(false);
}
function startPour(drink: Drink) {
  // Taps of the same drink add up instead of starting the cup again.
  const again = pouring === drink;
  pouring = drink;
  held = true;
  acted();
  until = (again ? Math.max(until, time) : time) + CUP_SECONDS;
  if (again) return;
  cupful.color.set(DRINKS[drink].look);
  for (const s of sips) {
    s.color.set(DRINKS[drink].look);
    s.set(false);
    s.set(true);
  }
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-drink]')) {
  const drink = button.dataset.drink as Drink;
  hold(button, () => startPour(drink), () => (held = false));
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
// Leave the page with a button still down, and time would run on by itself.
addEventListener('blur', () => {
  wind(0);
  held = false;
});

function refuse() {
  awayUntil = time + 1.8;
  tell('He is full. Let some of it go down first.');
}

$('.meal').onclick = () => {
  acted();
  if (life.meal()) tell('A plate of rice, chicken and vegetables. This takes hours, not minutes.');
  else refuse();
};
$('.run').onclick = () => (acted(), life.run());
$('.sleep').onclick = () => (acted(), life.sleep());
$('.sound').onclick = (e) => (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(sound.toggle()));
$('.flu').onclick = () => (acted(), life.flu());
// A near empty bladder says so. A button that goes dim with no reason only looks broken.
$('.restroom').onclick = () => {
  acted();
  if (life.restroom() < 60) tell('Almost nothing to pass. His kidneys are still filling the bladder.');
};

function pourOn(dt: number) {
  if (pouring && !held && time >= until) {
    pouring = null;
    for (const s of sips) s.set(false);
  }
  // The drink is on its way down the gullet, so a swallow lands a moment after the cup tips.
  if (pouring) onTheWay.push({ drink: pouring, at: time + SWALLOW, seconds: dt });
  while (onTheWay.length > 0 && onTheWay[0].at <= time) {
    const drop = onTheWay.shift()!;
    if (life.pour(drop.drink, drop.seconds)) {
      stomach.splash(dt * 1.4 * Math.sin(time * 9));
      continue;
    }
    stopPour();
    refuse();
  }
}

const DAY = new THREE.Color(0xd3dcd8);
const DUSK = new THREE.Color(0xdccfc6);
const NIGHT = new THREE.Color(0x93a3ad);
const paper = DAY.clone();
const sky = new THREE.Color();
let beat = 0;
let breath = 0;
// The jog: where he is in the stride, and how much of it shows. About 1.4 strides a second,
// which is the pace of an easy run. It eases in and out so he never snaps into the step.
const STRIDE = 8.9;
let stride = 0;
let runs = 0;
// How far the glass has come up to his mouth, 0 to 1.
let raised = 0;
const cupUp = new THREE.Vector3();
const turned = new THREE.Quaternion();

const { clamp, smoothstep } = THREE.MathUtils;

// How he holds himself. Tiredness drags the head and the lids down, caffeine lifts both,
// fever shakes him, and a full bladder presses his knees together.
function carriage(body: Body, v: Vitals, fever: number) {
  // About 5 mm at the worst of a fever, fast and not quite regular.
  const shiver = 0.05 * Math.max(0, (fever - 0.3) / 0.7) * (Math.sin(time * 26) + 0.5 * Math.sin(time * 41)) * 0.67;
  const knees = smoothstep(body.bladder, 380, 600);
  // Drinking: the head turns to the glass on his left and tips back, and comes down again after.
  const toGlass = 0.14 * raised;
  const tipBack = -0.3 * raised;
  // The shader spreads the wet patch from this, so a full 1 would soak the whole garment.
  const stain = life.stain() * 0.6;
  if (body.asleep) return { eyes: 0, nod: 0.4 + tipBack, turn: 0.14 + toGlass, knees: knees * 0.4, shiver, stain };
  const heavy = smoothstep(v.sleepPressure, 0.4, 0.95);
  // One cup blocks about a third of the tiredness signal. On the face that third has to read
  // as awake again, so it counts more than it measures. Above the lids it only widens the eyes a little.
  const lift = Math.min(1, v.block * 2.4);
  const droop = Math.max(0, heavy - lift);
  return {
    eyes: clamp(0.9 - 0.8 * droop + 0.1 * lift, 0, 1),
    nod: 0.32 * droop * (0.6 + 0.4 * Math.sin(time * 0.6)) - 0.1 * lift + tipBack,
    turn: (time < awayUntil ? -0.5 : 0) + toGlass,
    knees,
    shiver,
    stain,
  };
}

function draw(dt: number) {
  const { body } = life;
  const v = vitals(body);

  // The clock runs fast for the body, but a heart and a breath keep the pace they have in life.
  beat += (dt * v.hr) / 60;
  breath += (dt * v.rr) / 60;
  const running = body.runLeft > 0;
  const chest = 0.5 - 0.5 * Math.cos(breath * Math.PI * 2);
  const fever = Math.min(1, v.fever / 1.6);
  sound.update(beat, chest, pouring !== null, life.fill());
  // Running drives blood to the muscle, alcohol opens the skin. Either one shows as a flush.
  const flush = Math.max(0, (v.shares.muscle - 0.2) / 0.5, Math.min(1, v.bac / 0.05) * 0.8);
  runs += ((running && !calm.matches ? 1 : 0) - runs) * (1 - Math.exp(-dt * 3));
  if (runs > 0.002) stride = (stride + dt * STRIDE) % (Math.PI * 2);
  figure.live({ beat, breath: chest, flush, fever, stride, run: runs, ...carriage(body, v, fever) }, dt);
  sweat.update(Math.min(1, fever * 0.9 + body.exertion), time, dt);
  spill.update(life.stain() > 0.92, time, dt);

  stomach.color.copy(life.tint());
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
  for (const s of sips) s.update(time, dt);
  // Urine comes in drops, quicker when the kidneys have more to do.
  // The gut lies in front of the kidneys and the pancreas, so it moves aside to show them.
  const aside = picked === 'kidneys' || picked === 'bladder' || picked === 'pancreas';
  figure.hideGut(aside, dt);
  for (const d of drips) d.update(time * Math.min(4, 0.4 + body.urineRate * 0.5), dt);
  for (const d of drips) d.mesh.visible = aside && picked !== 'pancreas';
  for (const s of swarms) s.update(time, dt);

  // A run opens his arm and both legs, so the camera goes back to the whole man until he stops.
  // It is the player's as soon as they move it, and then it stays where they put it.
  const shot = running ? PORTRAIT : close();
  if (!taken && !picked && intro <= 0) Object.assign(goal, { y: shot.y, far: shot.far });

  const ease = 1 - Math.exp(-dt * 3);
  raised += ((pouring ? 1 : 0) - raised) * (1 - Math.exp(-dt * 7));
  cup.visible = raised > 0.015;
  if (cup.visible) {
    cup.position.lerpVectors(HELD_LOW, AT_LIPS, raised);
    cup.quaternion.slerpQuaternions(tip.off, tip.on, raised);
    glass.opacity = raised;
    cupful.update(cupUp.set(0, 1, 0).applyQuaternion(turned.copy(cup.quaternion).invert()), raised);
  }
  const open: Record<string, boolean> = {
    throat: true,
    body: true,
    low: body.bladder > 150 || picked === 'bladder' || picked === 'kidneys',
    thigh: running || picked === 'muscles',
    calf: running || picked === 'muscles',
    arm: running || picked === 'muscles',
    head: body.caffBlood > 5 || v.bac > 0.004 || body.asleep || body.sleepPressure > 0.6 || picked === 'brain',
  };
  for (const [name, { opening, radius }] of Object.entries(cuts)) opening.radius += ((open[name] ? radius : -0.35) - opening.radius) * ease;

  const day = Math.cos(((v.hour - 13) / 24) * Math.PI * 2);
  sky.copy(NIGHT).lerp(DUSK, THREE.MathUtils.smoothstep(day, -0.75, -0.1)).lerp(DAY, THREE.MathUtils.smoothstep(day, -0.1, 0.45));
  paper.lerp(sky, 1 - Math.exp(-dt * 1.5));
  studio.setPaper(paper);
  document.documentElement.style.setProperty('--paper', `#${paper.getHexString()}`);

  // The opening move is a slow push in. Moves the player asks for are quick.
  const glide = calm.matches ? 1 : 1 - Math.exp(-dt * (intro > -2.6 && !taken ? 1.15 : 3.4));
  for (const k of ['x', 'y', 'far', 'turn', 'tilt'] as const) view[k] += (goal[k] - view[k]) * glide;
  const tall = innerWidth / innerHeight < 0.8;
  const far = view.far * (tall ? 1.18 : 1);
  const eye = view.y + FEET;
  // The buttons take the bottom, so he stands a little higher than the middle.
  studio.camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (tall ? 0.07 : 0.045), innerWidth, innerHeight);
  studio.camera.position.set(view.x + Math.sin(view.turn) * far, eye + far * view.tilt, Math.cos(view.turn) * far);
  studio.camera.lookAt(view.x, eye, 0);
  // Both feet are down where the stride turns over, so the bounce is at nothing there and his
  // feet keep the floor. It stays small because the whole-man shot leaves barely a finger's
  // width over his head, and a higher bounce takes the top of his skull off the frame.
  figure.group.position.y = FEET + 0.08 * runs * Math.sin(stride) ** 2;

  document.body.classList.toggle('wide', view.far > 34);
  hud(body, v, running);
  keepUp();
}

const clockText = $('.clock');
const dayText = $('.day');
const runButton = $('.run');
const sleepButton = $('.sleep');
const sleepLabel = $('.sleep span');
const fluButton = $('.flu');
const organNow = $('.organ .now');

function hud(body: Body, v: Vitals, running: boolean) {
  clockText.textContent = life.clock();
  dayText.textContent = `Day ${Math.floor(body.t / 1440) + 1}`;
  runButton.setAttribute('aria-pressed', String(running));
  sleepButton.setAttribute('aria-pressed', String(body.asleep));
  sleepLabel.textContent = body.asleep ? 'Wake' : 'Sleep';
  fluButton.setAttribute('aria-pressed', String(body.flu !== null));
  if (picked) organNow.textContent = ORGANS[picked]!.now(body, v);
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  time += dt;
  // The whole man is held for a beat, then the camera comes in to where the inside can be read.
  // The first line waits for that, so nothing sits on the opening picture.
  const opening = intro > 0;
  intro -= dt;
  if (opening && intro <= 0 && said === null) tell('Give him something to drink. Hold the button to keep pouring.', 7);
  const pace = winding ? Math.min(FASTEST, FAST * 2 ** (time - woundAt)) : PACE;
  if (winding < 0) {
    stopPour();
    hush();
    if (!life.rewind(pace * dt)) tell('This is where his day began.', 2);
  } else {
    pourOn(dt);
    const news = life.live(pace * dt, pace > ALONE);
    if (news) queue(news);
  }
  draw(dt);
  studio.render();
  requestAnimationFrame(frame);
}

addEventListener('resize', studio.resize);
studio.resize();
if (import.meta.env.DEV) Object.assign(window, { figure, life, organsAt, pick, goal });
document.body.classList.add('ready');
requestAnimationFrame(frame);
