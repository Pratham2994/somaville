import { clock, SYMPTOMS_AT, type Action, type VitalId } from '../data/missions.ts';
import { TIPS, virusCount } from '../data/organs.ts';
import type { Body } from '../sim/body.ts';
import type { Vitals } from '../sim/vitals.ts';
import { foldTip, get, html, setText } from './dom.ts';
import { ICONS } from './icons.ts';

// Body minutes per real second.
export const SPEEDS = [
  { value: 0, label: 'Pause', short: '' },
  { value: 1, label: '1 min/s', short: '1 min' },
  { value: 10, label: '10 min/s', short: '10 min' },
  { value: 60, label: '1 hr/s', short: '1 hr' },
  { value: 1440, label: '1 day/s', short: '1 day' },
];

export function createClock(root: HTMLElement, onSpeed: (value: number) => void, onAuto: () => void) {
  const el = html(`<section class="clock panel" aria-label="Clock">
    <div class="time"><span class="sky">${ICONS.sun}${ICONS.moon}</span><span class="day"></span> <b class="hour"></b></div>
    <button class="auto" aria-pressed="true" title="From 1 hr/s up, the body eats, sleeps and uses the restroom by itself"><i></i>Auto life</button>
    <div class="speeds" role="group" aria-label="Speed: body time per real second">
      ${SPEEDS.map((s) => `<button data-speed="${s.value}" aria-label="${s.label}" title="${s.value ? `${s.label}: body time per real second` : 'Pause (Space)'}">${s.value ? `<span class="wide">${s.label}</span><span class="narrow">${s.short}</span>` : ICONS.pause}</button>`).join('')}
    </div>
    <p class="routine" hidden>The body eats, sleeps and uses the restroom by itself.</p>
  </section>`);
  root.append(el);
  const day = get(el, '.day');
  const hour = get(el, '.hour');
  const routine = get(el, '.routine');
  const auto = get(el, '.auto');
  auto.onclick = onAuto;
  const buttons = [...el.querySelectorAll<HTMLButtonElement>('[data-speed]')];
  for (const b of buttons) b.onclick = () => onSpeed(Number(b.dataset.speed));

  return {
    // null in missions, where the mission decides.
    setAuto(on: boolean | null) {
      auto.hidden = on === null;
      auto.setAttribute('aria-pressed', String(on));
    },
    cue(target: Action | number | null) {
      for (const b of buttons) b.classList.toggle('cue', Number(b.dataset.speed) === target);
    },
    update(b: Body, v: Vitals, routineOn: boolean) {
      setText(day, `Day ${v.day + 1}`);
      setText(hour, clock(b.t));
      el.classList.toggle('night', v.hour < 6 || v.hour >= 19);
      routine.hidden = !routineOn;
    },
    setSpeed(value: number) {
      for (const b of buttons) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === value));
    },
  };
}

interface Row {
  id: VitalId;
  label: string;
  unit: string;
  tone: string;
  // The number in the units on screen.
  read(v: Vitals): number;
  digits?: number;
  // 0..1 along the bar.
  fill(v: Vitals): number;
  warn?(v: Vitals): boolean;
  band?: [number, number];
  ticks?: number[];
  key?: string;
  sick?: boolean;
  tip: string;
}

// What the last action changed: the body now, and the same body without the action.
export interface Change {
  now: Vitals;
  without: Vitals;
}

const span = (x: number, lo: number, hi: number) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
const pct = (x: number) => String(Math.round(x * 100));

const ROWS: Row[] = [
  { id: 'hr', label: 'Heart rate', unit: 'bpm', tone: 'coral', read: (v) => v.hr, fill: (v) => span(v.hr, 40, 190), tip: 'bpm means heartbeats per minute.' },
  { id: 'rr', label: 'Breathing', unit: 'per min', tone: 'teal', read: (v) => v.rr, fill: (v) => span(v.rr, 0, 50), tip: 'How many breaths you take in a minute.' },
  { id: 'glucose', label: 'Blood sugar', unit: 'mg/dL', tone: 'amber', read: (v) => v.glucose, fill: (v) => span(v.glucose, 50, 170), band: [span(70, 50, 170), span(100, 50, 170)], tip: `${TIPS.mgdl} The green band is the healthy level between meals: 70 to 100.` },
  { id: 'caffeine', label: 'Caffeine in blood', unit: 'mg', tone: 'amber', read: (v) => v.caffeine, fill: (v) => span(v.caffeine, 0, 300), tip: 'It climbs while the coffee is absorbed, then slowly falls.' },
  { id: 'pressure', label: 'Tiredness built up', unit: '%', tone: 'violet', read: (v) => v.sleepPressure * 100, fill: (v) => v.sleepPressure, tip: TIPS.tired },
  { id: 'feel', label: 'Feels awake', unit: '%', tone: 'amber', read: (v) => v.feel * 100, fill: (v) => v.feel, tip: 'How awake you think you are. Coffee lifts this most.' },
  { id: 'perform', label: 'Actually performing', unit: '%', tone: 'mint', read: (v) => v.perform * 100, fill: (v) => v.perform, tip: 'How well you really react and think. Coffee lifts this only a little.' },
  { id: 'temp', label: 'Core temperature', unit: '°C', tone: 'coral', read: (v) => v.temp, digits: 1, fill: (v) => span(v.temp, 35.5, 40), warn: (v) => v.fever > 1 && v.cytokine > SYMPTOMS_AT, tip: 'The temperature deep inside your body. It moves a little between day and night.' },
  { id: 'bladder', label: 'Bladder', unit: 'mL', tone: 'teal', read: (v) => v.bladder, fill: (v) => span(v.bladder, 0, 650), ticks: [150 / 650, 300 / 650], key: 'urge at 150, urgent at 300', warn: (v) => v.bladder > 300, tip: 'How much urine the bladder holds. The two marks show the first urge and when it gets hard to hold.' },
  { id: 'virus', label: 'Virus', unit: 'per mL', tone: 'virus', read: (v) => v.virusLog, fill: (v) => span(v.virusLog, 0, 6), sick: true, tip: 'Each step along the bar is 10 times more virus.' },
  { id: 'alarm', label: 'Body alarm', unit: '%', tone: 'warn', read: (v) => v.cytokine * 100, fill: (v) => v.cytokine, sick: true, tip: TIPS.alarm },
];

function reason(v: Vitals, sick: boolean): string | null {
  // The same weights as the Feels awake score in vitals.ts.
  const tired = 0.7 * v.sleepPressure * (1 - 0.75 * v.block);
  const ill = 0.3 * v.cytokine;
  if (!v.asleep && v.feel < 0.3 && tired >= ill) return 'Feels awake is low because tiredness has built up since you last slept. Only sleep clears it.';
  if (v.cytokine > SYMPTOMS_AT) return `Feels awake is ${v.feel < 0.3 ? 'low' : 'lower'} because your body sends alarm signals that make you tired and achy.`;
  if (sick) return 'No symptoms now, because the body alarm is quiet.';
  return null;
}

export function createVitals(root: HTMLElement, onSource: () => void) {
  const el = html(`<section class="vitals panel" aria-label="Vitals"><div class="rows">
    ${ROWS.map((r) => `<div class="row tone-${r.tone}" data-row="${r.id}">
      <button class="about" aria-expanded="false" title="${r.tip}"><span class="label">${r.label}${ICONS.info}</span><em class="delta" hidden></em><span class="value"><b></b> <span class="unit">${r.unit}</span></span></button>
      <div class="bar">${r.band ? `<i class="band" style="left:${r.band[0] * 100}%;right:${(1 - r.band[1]) * 100}%"></i>` : ''}<i class="fill"></i>${(r.ticks ?? []).map((t) => `<i class="tick" style="left:${t * 100}%"></i>`).join('')}</div>
      ${r.key ? `<p class="key">${r.key}</p>` : ''}<p class="tip" hidden>${r.tip}</p>
    </div>`).join('')}
    </div>
    <p class="why" hidden></p>
    <p class="hides" hidden></p>
    <p class="awake" hidden><span></span> <button class="link">Source</button></p>
  </section>`);
  root.append(el);
  const rows = ROWS.map((r) => {
    const row = get(el, `[data-row="${r.id}"]`);
    foldTip(get(row, '.about'), get(row, '.tip'));
    return { ...r, row, text: get(row, 'b'), bar: get(row, '.fill'), delta: get(row, '.delta') };
  });
  const why = get(el, '.why');
  const hides = get(el, '.hides');
  const awake = get(el, '.awake');
  const awakeText = get(awake, 'span');
  get(awake, 'button').onclick = onSource;
  let shown: Set<VitalId> | null = null;

  return {
    // null shows every row.
    reveal(ids: Set<VitalId> | null) {
      shown = ids;
    },
    // hidden is how many points of tiredness caffeine covers up without fixing.
    update(v: Vitals, sick: boolean, hidden: number, change: Change | null) {
      for (const r of rows) {
        r.row.hidden = r.sick ? !sick : shown !== null && !shown.has(r.id);
        setText(r.text, r.id === 'virus' ? virusCount(v.virusLog) : r.read(v).toFixed(r.digits ?? 0));
        r.bar.style.transform = `scaleX(${r.fill(v).toFixed(3)})`;
        r.row.classList.toggle('alert', r.warn?.(v) ?? false);
        const by = change && !r.sick ? Number((r.read(change.now) - r.read(change.without)).toFixed(r.digits ?? 0)) : 0;
        r.delta.hidden = by === 0;
        r.row.classList.toggle('changed', by !== 0);
        setText(r.delta, by > 0 ? `▲ +${by}` : `▼ -${-by}`);
      }
      const because = reason(v, sick);
      why.hidden = because === null;
      setText(why, because ?? '');
      hides.hidden = hidden < 0.02;
      setText(hides, `Caffeine hides about ${pct(hidden)} points of tiredness.`);
      awake.hidden = v.bac <= 0;
      setText(awakeText, `Awake ${Math.floor(v.awakeHours)} h: like roughly ${v.bac.toFixed(2)}% blood alcohol.`);
    },
  };
}

export function createToolbar(
  root: HTMLElement,
  on: { labels(): void; sound(): boolean; view(): void; sources(): void },
  soundOn: boolean,
) {
  const el = html(`<nav class="toolbar panel" aria-label="View">
    <button data-tool="labels" title="Change how many labels you see (L)">${ICONS.tag}<span>Labels</span></button>
    <button data-tool="sound" aria-pressed="${soundOn}" title="Heartbeat sound">${ICONS.sound}<span>Sound</span></button>
    <button data-tool="view" title="Show the whole body">${ICONS.body}<span class="wide">Whole body</span><span class="narrow">Body</span></button>
    <button data-tool="sources" title="All sources">${ICONS.book}<span>Sources</span></button>
  </nav>`);
  root.append(el);
  const button = (name: string) => get(el, `[data-tool="${name}"]`);
  button('labels').onclick = on.labels;
  button('sound').onclick = () => button('sound').setAttribute('aria-pressed', String(on.sound()));
  button('view').onclick = on.view;
  button('sources').onclick = on.sources;

  return {
    setLabels(count: string) {
      setText(get(button('labels'), 'span'), `Labels: ${count}`);
      button('labels').setAttribute('aria-pressed', String(count !== 'off'));
    },
  };
}
