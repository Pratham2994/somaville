import { clock as clockText, MISSIONS, markFlu, newStats, SYMPTOMS_AT, track, type Action, type Mission, type Stats, type Step, type VitalId } from './data/missions.ts';
import * as sim from './sim/body.ts';
import { vitals, type Vitals } from './sim/vitals.ts';
import { createDispatch } from './ui/dispatch.ts';
import { get, html, setText } from './ui/dom.ts';
import { createClock, createToolbar, createVitals, type Change } from './ui/hud.ts';
import { createInspector } from './ui/inspector.ts';
import { createLabels, type Bounds } from './ui/labels.ts';
import { createCard, openBoard, openDebrief, openIntro, openSources } from './ui/missions.ts';
import { liveRoutine } from './ui/routine.ts';
import { createHeartbeat } from './ui/sound.ts';
import { createToasts } from './ui/toasts.ts';
import type { World } from './world/api.ts';
import { ORGAN_IDS, SPOTS, type OrganId } from './world/layout.ts';
import { tickRhythm } from './world/rhythm.ts';

const HOUR_SPEED = 60;
const DAY_SPEED = 1440;
const FEW_LABELS: OrganId[] = ['brain', 'heart', 'lungs', 'stomach', 'liver'];
const CHANGE_HOLD_MS = 5000;
// An open drawer always leaves this much height for the body.
const PHONE_BODY_PX = 230;
const MAX_BACKLOG = 3;
// Goals and the daily routine are checked at least this often, even when days fly by.
const CHUNK_MIN = 5;

const canvas = get<HTMLCanvasElement>(document, '#city');
const ui = get(document, '#ui');
const phone = matchMedia('(max-width: 899px)');
const sideways = matchMedia('(max-width: 899px) and (max-height: 500px) and (orientation: landscape)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let body = sim.newBody(7, 0.1);
let v = vitals(body);
let stats: Stats = newStats(body);
let mission: Mission | null = null;
let done: boolean[] = [];
let reported = false;
let speed = 1;
let resumeSpeed = 1;
let selected: OrganId | null = null;
let autoLife = true;
// Which vitals and actions are on screen. null means all, as in Free play.
let shown: { vitals: Set<VitalId>; actions: Set<Action> } | null = null;
let labelMode: 'few' | 'all' | 'off' = 'few';
let hovered: OrganId | null = null;
// After an action, a twin body lives on without it, so the panel shows only what the action changed.
let watch: (Change & { twin: sim.Body; end: number; heldAt: number | null }) | null = null;
const finished = new Set<string>();
const warned = new Set<string>();

const header = html('<header><div class="brand"><h1>Somaville</h1><p>A city inside you</p></div></header>');
ui.append(header);
const clock = createClock(header, setSpeed, () => {
  autoLife = !autoLife;
  clock.setAuto(autoLife);
});
const sound = createHeartbeat();
const labels = createLabels(get(document, '#labels'), select);
const toolbar = createToolbar(
  header,
  {
    labels: () => {
      labelMode = labelMode === 'few' ? 'all' : labelMode === 'all' ? 'off' : 'few';
      showLabels();
    },
    sound: () => (sound.toggle(), sound.on),
    view: () => {
      select(null);
      world.resetView();
    },
    sources: () => openSources(ui),
  },
  sound.on,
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
const toast = createToasts(dock);
// On a phone this line shares its place with the toasts, so neither covers the body.
const tip = html('<p class="step"></p>');
dock.prepend(tip);

const tabs = [...dock.querySelectorAll<HTMLButtonElement>('[data-tab]')];
function setDrawer(name: string | undefined) {
  ui.dataset.drawer = name ?? '';
  for (const t of tabs) t.setAttribute('aria-pressed', String(t.dataset.tab === name));
}
for (const t of tabs) {
  t.onclick = () => setDrawer(ui.dataset.drawer === t.dataset.tab ? undefined : t.dataset.tab);
}

// No 3D: fixed label anchors on a flat body, for ?noworld and for the moment before the city has loaded.
const flatWorld: World = {
  update: (now, dt) => tickRhythm(now.hr, now.rr, dt),
  select() {},
  swallow() {},
  onHover() {},
  onPick: (cb) => canvas.addEventListener('click', () => cb(null)),
  labelAnchors: () =>
    ORGAN_IDS.map((id) => {
      const unit = Math.min(canvas.clientHeight / 21, canvas.clientWidth / 12);
      const [x, y] = SPOTS[id].pos;
      return { id, x: canvas.clientWidth / 2 + x * unit, y: canvas.clientHeight / 2 - y * unit, visible: true };
    }),
  resetView() {},
  reset() {},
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
    world.onHover((id) => {
      if (id === hovered) return;
      hovered = id;
      showLabels();
    });
    if (selected) world.select(selected);
  } catch (error) {
    console.error(error);
    toast('The 3D city could not start. It needs WebGL 2. The panels still work.');
  }
}

function showLabels() {
  let ids: readonly OrganId[] = labelMode === 'off' ? [] : labelMode === 'few' ? (mission?.labels ?? FEW_LABELS) : ORGAN_IDS;
  if (phone.matches && ids.length > 5) ids = FEW_LABELS;
  toolbar.setLabels(ids.length === ORGAN_IDS.length ? 'all' : ids.length ? String(ids.length) : 'off');
  if (ids.length && selected && !ids.includes(selected)) ids = [...(phone.matches ? ids.slice(0, 4) : ids), selected];
  // The glass is under the mouse almost everywhere, so it does not count as a hover.
  if (ids.length && hovered && hovered !== 'skin' && !ids.includes(hovered)) ids = [...ids, hovered];
  labels.show(ids);
}
phone.addEventListener('change', showLabels);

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
  showLabels();
  inspector.show(id, v);
}

function startMission(m: Mission | null) {
  mission = m;
  body = m ? m.start() : sim.newBody(7, 0.1);
  v = vitals(body);
  stats = newStats(body);
  done = m ? m.goals.map(() => false) : [];
  reported = false;
  watch = null;
  toast.clear();
  warned.clear();
  const upTo = m ? MISSIONS.slice(0, MISSIONS.indexOf(m) + 1) : null;
  shown = upTo && {
    vitals: new Set(upTo.flatMap((x) => x.adds.vitals)),
    actions: new Set(upTo.flatMap((x) => x.adds.actions)),
  };
  reveal();
  world.reset();
  labelMode = 'few';
  showLabels();
  clock.setAuto(m ? null : autoLife);
  card.show(m);
  setDrawer(m ? 'mission' : undefined);
  select(null);
  setSpeed(1);
  refresh();
}

function reveal() {
  vitalsPanel.reveal(shown?.vitals ?? null);
  dispatch.reveal(shown?.actions ?? null);
}

const routineOn = () =>
  mission ? mission.routine === true || (speed === DAY_SPEED && !mission.noRoutine) : autoLife && speed >= HOUR_SPEED;

// Call before the action. minutes is how long its effect takes to show.
function watchChange(minutes: number) {
  const twin = watch && watch.heldAt === null ? watch.twin : structuredClone(body);
  watch = { now: v, without: vitals(twin), twin, end: body.t + minutes, heldAt: null };
  if (ui.dataset.drawer === 'mission') setDrawer('vitals');
}

function liveTwin(minutes: number) {
  if (!watch || watch.heldAt !== null) return;
  sim.advance(watch.twin, minutes);
  watch.now = v;
  watch.without = vitals(watch.twin);
  if (body.t >= watch.end) watch.heldAt = performance.now();
}

function act(id: Exclude<Action, 'meal'>) {
  if (speed === 0) setSpeed(resumeSpeed);
  switch (id) {
    case 'coffee':
      watchChange(45);
      sim.drinkCoffee(body);
      stats.coffees++;
      // The first cup of the first mission gets the camera. Later cups must not take it away from the player.
      const follow = mission?.id === 'coffee' && stats.coffees === 1;
      if (follow) {
        select(null);
        setDrawer(undefined);
      }
      world.swallow('coffee', follow && !calm.matches);
      stats.firstCoffeeT ??= body.t;
      toast(
        stats.coffees === 4
          ? 'Four cups is about 380 mg. In one study, 400 mg taken 6 hours before bed cut sleep by more than an hour.'
          : 'Follow the gold to the brain. There caffeine takes the places where tiredness would dock. Tiredness built up does not fall.',
      );
      break;
    case 'water':
      watchChange(45);
      sim.drinkWater(body);
      world.swallow('water', false);
      toast('Watch Bladder. Water leaves the stomach fast, and the kidneys send on what you do not need.');
      break;
    case 'run':
      watchChange(5);
      sim.startRun(body, 5);
      if (speed > 1) setSpeed(1);
      toast('Watch Heart rate and Breathing. The muscles call for oxygen and get most of the blood. The run takes 5 minutes.');
      break;
    case 'sleep':
      watchChange(30);
      if (body.asleep) {
        sim.wake(body);
        toast('Awake again. Watch Tiredness built up: it only falls while you sleep.');
      } else {
        sim.goToSleep(body);
        stats.slept = true;
        toast('Asleep. Watch Heart rate and Tiredness built up fall. Speed up the clock to pass the night.');
      }
      break;
    case 'restroom':
      watchChange(1);
      sim.useRestroom(body);
      warned.delete('bladder');
      toast.clear();
      toast('Empty. The kidneys start to fill it again at once, about 1 mL a minute at rest.');
      break;
    case 'flu':
      sim.catchFlu(body);
      markFlu(stats, body.t);
      warned.delete('ill');
      warned.delete('fever');
      toast(
        sim.vaccineImmunity(body) > 0.5
          ? 'The virus is in, but the guards know its face already.'
          : 'The virus is in. Watch Virus climb first. Symptoms usually start after about 2 days.',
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
  watchChange(50);
  sim.eat(body, id);
  world.swallow('meal', false);
  if (stats.mealT === null || (mission?.id === 'sugar' && stats.meal !== 'quick')) {
    stats.mealT = body.t;
    stats.meal = id;
    stats.glucose = { value: 0, t: body.t };
    stats.glucoseBackT = null;
  }
  toast(
    {
      quick: 'Watch Blood sugar climb. This is mostly fast sugar with little fat, so it leaves the stomach quickly.',
      balanced: 'Watch Blood sugar. Fat and protein slow the stomach down, so the sugar arrives more gently.',
      feast: 'Watch Blood sugar stay up for longer. A lot of fat keeps this meal in the stomach for hours.',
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
    const did = routine ? liveRoutine(body, before) : null;
    // At 1 day/s the body acts many times a second, too fast to read.
    if (did && !mission && speed < DAY_SPEED) toast(`Auto life: at ${clockText(body.t)} the body ${did}.`);
    v = vitals(body);
    liveTwin(chunk);
    track(stats, body, v);
    minutes -= chunk;
    if (stats.feverT !== null && !warned.has('fever')) {
      const slow = speed > 10;
      warnOnce('fever', true, slow ? 'Your fever has started. The clock is now at 10 min/s so you can watch.' : 'Your fever has started.');
      if (slow) {
        setSpeed(10);
        minutes = 0;
      }
    }
    if (!mission) continue;
    const now = { b: body, v, s: stats };
    mission.goals.forEach((g, i) => (done[i] ||= g.done(now)));
    if (!reported && done.every(Boolean)) {
      report(mission);
      break;
    }
  }
  if (routine) return;
  if (wasAsleep && !body.asleep) toast('You woke up by yourself. Tiredness built up is low again.');
  warnOnce('bladder', body.bladder > 300, 'The bladder is past 300 mL. Most people find it hard to hold from here. Restroom empties it.');
}

function report(m: Mission) {
  reported = true;
  finished.add(m.id);
  refresh();
  openDebrief(ui, m, { b: body, v, s: stats }, startMission);
}

function nextStep(): Step {
  if (!mission) return { text: 'Try any action, or pick a district to see what it does in real life.' };
  if (reported) return { text: 'Mission done. Keep playing, or open Missions for the next one.' };
  return mission.next({ b: body, v, s: stats });
}

// Readable text needs about 10 updates a second, not 60.
function refresh() {
  const sick = body.flu !== null;
  if (shown && v.bladder > 300 && !shown.actions.has('restroom')) {
    shown.vitals.add('bladder');
    shown.actions.add('restroom');
    reveal();
  }
  if (watch?.heldAt && performance.now() - watch.heldAt > CHANGE_HOLD_MS) watch = null;
  let hidden = 0;
  if (v.block > 0.02) {
    const without: Vitals = vitals({ ...body, caffBlood: 0 });
    hidden = v.feel - without.feel - (v.perform - without.perform);
  }
  clock.update(body, v, mission !== null && routineOn());
  vitalsPanel.update(v, sick, hidden, watch);
  inspector.update(v);
  dispatch.update(body);
  const step = nextStep();
  card.update(done, reported ? null : (mission?.failed?.({ b: body, v, s: stats }) ?? null), step.text);
  setText(tip, step.text);
  // A speed needs no highlight once the clock runs that fast.
  let cue = typeof step.press === 'number' && speed >= step.press ? null : (step.press ?? null);
  if (cue === null && v.bladder > 300 && !body.asleep && !routineOn()) cue = 'restroom';
  clock.cue(cue);
  dispatch.cue(cue);
  setText(get(tabs[0], 'small'), mission ? `${done.filter(Boolean).length} of ${done.length} goals` : 'Free play');
  setText(get(tabs[1], 'small'), `${(v.feel * 100).toFixed(0)}% awake`);
  warnOnce('ill', v.cytokine > SYMPTOMS_AT, 'The alarm is up. Fever and aches come mostly from your own defence, not from the virus.');
  fitCanvas();
  area = labelArea();
}

// On a phone the city sits between the header and the open drawer. On a desktop it fills the window.
let stageBox = '';
function fitCanvas() {
  const open = selected ? inspector.el : ui.dataset.drawer ? left : dock;
  // The drawer sits on the dock, so the dock height must be set before the drawer is measured.
  const top = Math.round(header.getBoundingClientRect().bottom);
  if (phone.matches) {
    ui.style.setProperty('--dock', `${dock.offsetHeight + 24}px`);
    ui.style.setProperty('--drawer', `${dock.getBoundingClientRect().top - top - PHONE_BODY_PX}px`);
  }
  const height = Math.round(open.getBoundingClientRect().top) - top;
  let box = phone.matches ? `--stage-top: ${top}px; --stage-height: ${height}px` : '';
  if (sideways.matches) {
    const from = ui.dataset.drawer && !selected ? left.getBoundingClientRect().right : 0;
    box = `--stage-left: ${from}px; --stage-width: ${innerWidth / 2 - from}px; --stage-height: ${innerHeight}px`;
  }
  if (box === stageBox) return;
  stageBox = box;
  document.body.style.cssText = box;
}

let area: Bounds = { left: 0, right: 0, top: 0, bottom: 0, gap: 36, oneSide: false };
function labelArea(): Bounds {
  const w = innerWidth;
  if (phone.matches) return { left: 106, right: canvas.clientWidth - 106, top: 0, bottom: canvas.clientHeight, gap: 44, oneSide: false };
  const reach = canvas.clientHeight * 0.25 + 36;
  const labelWidth = 212;
  const rightEdge = selected ? w - 372 : w - 16;
  const panelEdge = left.getBoundingClientRect().right;
  const column = panelEdge + labelWidth;
  // The arms reach about 0.22 of the height to each side.
  const oneSide = column > w / 2 - canvas.clientHeight * 0.22;
  const right = Math.min(w / 2 + reach, rightEdge - labelWidth);
  // Next to an open inspector the column would land on the body. Equal edges hide it.
  return {
    oneSide,
    left: !oneSide ? Math.max(w / 2 - reach, column) : right < w / 2 ? right : panelEdge,
    right,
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
