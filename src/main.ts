import { MISSIONS, markFlu, newStats, SYMPTOMS_AT, track, type Mission, type Stats } from './data/missions.ts';
import * as sim from './sim/body.ts';
import { vitals, type Vitals } from './sim/vitals.ts';
import { createDispatch, type Action } from './ui/dispatch.ts';
import { get, html, setText } from './ui/dom.ts';
import { createClock, createToolbar, createVitals } from './ui/hud.ts';
import { createInspector } from './ui/inspector.ts';
import { createLabels, type Bounds } from './ui/labels.ts';
import { createCard, openBoard, openDebrief, openIntro, openSources } from './ui/missions.ts';
import { liveRoutine } from './ui/routine.ts';
import { createHeartbeat } from './ui/sound.ts';
import { createToasts } from './ui/toasts.ts';
import type { World } from './world/api.ts';
import { ORGAN_IDS, SPOTS, type OrganId } from './world/layout.ts';
import { tickRhythm } from './world/rhythm.ts';

const DAY_SPEED = 1440;
const MAX_BACKLOG = 3;
// Goals and the daily routine are checked at least this often, even when days fly by.
const CHUNK_MIN = 5;

const canvas = get<HTMLCanvasElement>(document, '#city');
const ui = get(document, '#ui');
const phone = matchMedia('(max-width: 899px)');

let body = sim.newBody(7, 0.28);
let v = vitals(body);
let stats: Stats = newStats(body);
let mission: Mission | null = null;
let done: boolean[] = [];
let reported = false;
let speed = 1;
let resumeSpeed = 1;
let selected: OrganId | null = null;
const finished = new Set<string>();
const warned = new Set<string>();

const header = html('<header><div class="brand"><h1>Somaville</h1><p>A city inside you</p></div></header>');
ui.append(header);
const clock = createClock(header, setSpeed);
const sound = createHeartbeat();
const labels = createLabels(get(document, '#labels'), select);
createToolbar(
  header,
  {
    labels: () => labels.toggle(),
    sound: () => (sound.toggle(), sound.on),
    view: () => {
      select(null);
      world.resetView();
    },
    sources: () => openSources(ui),
  },
  { labels: true, sound: sound.on },
);
const left = html('<div class="sidebar"></div>');
ui.append(left);
const vitalsPanel = createVitals(left, () => openSources(ui));
const card = createCard(left, () => openBoard(ui, finished, mission, startMission), () => startMission(mission));
const inspector = createInspector(ui, () => select(null), () => openSources(ui));
const dock = html(`<div class="dock"><div class="tabs">
  <button data-tab="mission">Mission<small></small></button><button data-tab="vitals">Vitals<small></small></button>
</div></div>`);
ui.append(dock);
const dispatch = createDispatch(dock, act, eat);
const toast = createToasts(ui);

const tabs = [...dock.querySelectorAll<HTMLButtonElement>('[data-tab]')];
function setDrawer(name: string | undefined) {
  ui.dataset.drawer = name ?? '';
  for (const t of tabs) t.setAttribute('aria-pressed', String(t.dataset.tab === name));
}
for (const t of tabs) {
  t.onclick = () => {
    const open = ui.dataset.drawer === t.dataset.tab && !selected;
    if (selected) select(null);
    setDrawer(open ? undefined : t.dataset.tab);
  };
}

// No 3D: fixed label anchors on a flat body, for ?noworld and for the moment before the city has loaded.
const flatWorld: World = {
  update: (now, dt) => tickRhythm(now.hr, now.rr, dt),
  select() {},
  onPick: (cb) => canvas.addEventListener('click', () => cb(null)),
  labelAnchors: () =>
    ORGAN_IDS.map((id) => {
      const unit = Math.min(canvas.clientHeight / 21, canvas.clientWidth / 12);
      const [x, y] = SPOTS[id].pos;
      return { id, x: canvas.clientWidth / 2 + x * unit, y: canvas.clientHeight / 2 - y * unit, visible: true };
    }),
  resetView() {},
  resize() {},
};
let world = flatWorld;
if (new URLSearchParams(location.search).has('noworld')) flatWorld.onPick(select);
else loadWorld();

async function loadWorld() {
  try {
    const { createWorld } = await import('./world/index.ts');
    world = createWorld(canvas);
    world.onPick(select);
    if (selected) world.select(selected);
  } catch (error) {
    console.error(error);
    toast('The 3D city could not start. It needs WebGL 2. The panels still work.');
  }
}

function setSpeed(value: number) {
  if (value > 0) resumeSpeed = value;
  speed = value;
  clock.setSpeed(value);
}

function select(id: OrganId | null) {
  if (id === selected) return;
  selected = id;
  ui.classList.toggle('inspecting', id !== null);
  world.select(id);
  labels.select(id);
  inspector.show(id, v);
}

function startMission(m: Mission | null) {
  mission = m;
  body = m ? m.start() : sim.newBody(7, 0.1);
  v = vitals(body);
  stats = newStats(body);
  done = m ? m.goals.map(() => false) : [];
  reported = false;
  warned.clear();
  card.show(m);
  setDrawer('mission');
  select(null);
  setSpeed(1);
  refresh();
}

const routineOn = () => mission?.routine === true || (speed === DAY_SPEED && !mission?.noRoutine);

function act(id: Exclude<Action, 'meal'>) {
  if (speed === 0) setSpeed(resumeSpeed);
  switch (id) {
    case 'coffee':
      sim.drinkCoffee(body);
      stats.coffees++;
      stats.firstCoffeeT ??= body.t;
      toast(
        stats.coffees === 4
          ? 'Four cups is about 380 mg. In one study, 400 mg taken 6 hours before bed cut sleep by more than an hour.'
          : 'Caffeine reaches its peak in your blood in about 40 minutes. It blocks the tiredness signal, it does not remove it.',
      );
      break;
    case 'water':
      sim.drinkWater(body);
      toast('Water leaves the stomach fast. The kidneys send what you do not need to the bladder.');
      break;
    case 'run':
      sim.startRun(body, 5);
      if (speed > 1) setSpeed(1);
      toast('Muscles call for oxygen. The heart speeds up and sends them most of the blood. The run takes 5 minutes.');
      break;
    case 'sleep':
      if (body.asleep) {
        sim.wake(body);
        toast('Awake again. Look at sleep pressure: it only falls while you sleep.');
      } else {
        sim.goToSleep(body);
        stats.slept = true;
        toast('Asleep. The heart slows, the body cools and sleep pressure falls. Speed up the clock to pass the night.');
      }
      break;
    case 'restroom':
      sim.useRestroom(body);
      warned.delete('bladder');
      toast('Empty. The kidneys start to fill it again at once, about 1 mL a minute at rest.');
      break;
    case 'flu':
      sim.catchFlu(body);
      markFlu(stats, body.t);
      warned.delete('ill');
      toast(
        sim.vaccineImmunity(body) > 0.5
          ? 'The virus is in, but the guards know its face already.'
          : 'The virus is in. You feel fine now. Symptoms usually start after about 2 days.',
      );
      break;
    case 'shot':
      sim.vaccinate(body);
      toast('The guards now train on a harmless sample. Full protection takes about 2 weeks.');
      break;
  }
  refresh();
}

function eat(id: sim.MealId) {
  if (speed === 0) setSpeed(resumeSpeed);
  sim.eat(body, id);
  if (stats.mealT === null || (mission?.id === 'sugar' && stats.meal !== 'quick')) {
    stats.mealT = body.t;
    stats.meal = id;
    stats.glucose = { value: 0, t: body.t };
    stats.glucoseBackT = null;
  }
  toast(
    {
      quick: 'Mostly fast sugar and little fat, so it leaves the stomach quickly. Watch blood sugar climb.',
      balanced: 'Fat and protein slow the stomach down, so the sugar arrives more gently.',
      feast: 'A lot of fat keeps this in the stomach for hours. Blood sugar stays up for longer.',
    }[id],
  );
  refresh();
}

function warnOnce(key: string, when: boolean, text: string) {
  if (!when || warned.has(key)) return;
  warned.add(key);
  toast(text);
}

function live(minutes: number) {
  const routine = routineOn();
  const wasAsleep = body.asleep;
  while (minutes > 0) {
    const chunk = Math.min(minutes, CHUNK_MIN);
    const before = body.t;
    sim.advance(body, chunk);
    if (routine) liveRoutine(body, before);
    v = vitals(body);
    track(stats, body, v);
    minutes -= chunk;
    if (!mission) continue;
    const now = { b: body, v, s: stats };
    mission.goals.forEach((g, i) => (done[i] ||= g.done(now)));
    if (!reported && done.every(Boolean)) {
      report(mission);
      break;
    }
  }
  if (routine) return;
  if (wasAsleep && !body.asleep) toast('You woke up by yourself. Sleep pressure is low again.');
  warnOnce('bladder', body.bladder > 300, 'The reservoir is past 300 mL. Most people find it hard to hold from here.');
}

function report(m: Mission) {
  reported = true;
  finished.add(m.id);
  refresh();
  openDebrief(ui, m, { b: body, v, s: stats }, startMission);
}

// Readable text needs about 10 updates a second, not 60.
function refresh() {
  const sick = body.flu !== null;
  let hidden = 0;
  if (v.block > 0.02) {
    const without: Vitals = vitals({ ...body, caffBlood: 0 });
    hidden = v.feel - without.feel - (v.perform - without.perform);
  }
  clock.update(body, v, routineOn());
  vitalsPanel.update(v, sick, hidden);
  inspector.update(v);
  dispatch.update(body);
  card.update(done, reported ? null : (mission?.failed?.({ b: body, v, s: stats }) ?? null));
  setText(get(tabs[0], 'small'), mission ? `${done.filter(Boolean).length} of ${done.length} goals` : 'Free play');
  setText(get(tabs[1], 'small'), `${v.hr.toFixed(0)} bpm, sugar ${v.glucose.toFixed(0)}`);
  warnOnce('ill', v.cytokine > SYMPTOMS_AT, 'The alarm is up. Fever and aches come mostly from your own defence, not from the virus.');
  fitCanvas();
  area = labelArea();
}

// On a phone the city sits between the header and the open drawer. On a desktop it fills the window.
let stageBox = '';
function fitCanvas() {
  const open = selected ? inspector.el : ui.dataset.drawer ? left : dock;
  const top = Math.round(header.getBoundingClientRect().bottom);
  const height = Math.round(open.getBoundingClientRect().top) - top;
  const box = phone.matches ? `--stage-top: ${top}px; --stage-height: ${height}px` : '';
  if (box === stageBox) return;
  stageBox = box;
  document.body.style.cssText = box;
}

let area: Bounds = { left: 0, right: 0, top: 0, bottom: 0, gap: 36 };
function labelArea(): Bounds {
  const w = innerWidth;
  if (phone.matches) return { left: 106, right: w - 106, top: 0, bottom: canvas.clientHeight, gap: 44 };
  const reach = canvas.clientHeight * 0.25 + 36;
  const labelWidth = 200;
  const rightEdge = selected ? w - 372 : w - 16;
  return {
    left: Math.max(w / 2 - reach, left.getBoundingClientRect().right + labelWidth),
    right: Math.min(w / 2 + reach, rightEdge - labelWidth),
    top: 64,
    bottom: dock.getBoundingClientRect().top,
    gap: 36,
  };
}

addEventListener('click', (e) => {
  // After a mouse click, drop focus so Space pauses the clock and does not press the same button again.
  if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
});
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.key === ' ' && !(e.target as Element).closest('button, a, summary')) {
    e.preventDefault();
    setSpeed(speed === 0 ? resumeSpeed : 0);
  } else if (e.key === 'Escape') {
    if (!dispatch.closeMenu()) select(null);
  } else if (e.key >= '1' && e.key <= '8') dispatch.press(Number(e.key));
  else if (e.key.toLowerCase() === 'l') get(header, '[data-tool="labels"]').click();
});

let last = performance.now();
let sinceRefresh = 0;
function frame(now: number) {
  const dt = Math.max(0, (now - last) / 1000);
  last = now;
  const reading = document.querySelector('dialog[open]') !== null;
  if (!reading && speed > 0) live(Math.min(dt, MAX_BACKLOG) * speed);
  const smooth = Math.min(dt, 0.1);
  world.update(v, smooth);
  sound.tick(!reading && speed > 0);
  labels.update(world.labelAnchors(), area, smooth);
  sinceRefresh += dt;
  if (sinceRefresh > 0.1) {
    sinceRefresh = 0;
    refresh();
  }
  requestAnimationFrame(frame);
}

startMission(null);
openIntro(ui, () => startMission(MISSIONS[0]), () => startMission(null));
requestAnimationFrame(frame);
