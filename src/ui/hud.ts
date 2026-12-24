import { clock } from '../data/missions.ts';
import { virusCount } from '../data/organs.ts';
import type { Body } from '../sim/body.ts';
import type { Vitals } from '../sim/vitals.ts';
import { get, html, setText } from './dom.ts';
import { ICONS } from './icons.ts';

// Body minutes per real second.
export const SPEEDS = [
  { value: 0, label: 'Pause', short: '' },
  { value: 1, label: '1 min/s', short: '1 min' },
  { value: 10, label: '10 min/s', short: '10 min' },
  { value: 60, label: '1 hr/s', short: '1 hr' },
  { value: 1440, label: '1 day/s', short: '1 day' },
];

export function createClock(root: HTMLElement, onSpeed: (value: number) => void) {
  const el = html(`<section class="clock panel" aria-label="Clock">
    <div class="time"><span class="sky">${ICONS.sun}${ICONS.moon}</span><span class="day"></span> <b class="hour"></b></div>
    <div class="speeds" role="group" aria-label="Speed: body time per real second">
      ${SPEEDS.map((s) => `<button data-speed="${s.value}" aria-label="${s.label}" title="${s.value ? `${s.label}: body time per real second` : 'Pause (Space)'}">${s.value ? `<span class="wide">${s.label}</span><span class="narrow">${s.short}</span>` : ICONS.pause}</button>`).join('')}
    </div>
    <p class="routine" hidden>The body eats, sleeps and uses the restroom by itself.</p>
  </section>`);
  root.append(el);
  const day = get(el, '.day');
  const hour = get(el, '.hour');
  const routine = get(el, '.routine');
  const buttons = [...el.querySelectorAll<HTMLButtonElement>('[data-speed]')];
  for (const b of buttons) b.onclick = () => onSpeed(Number(b.dataset.speed));

  return {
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
  id: string;
  label: string;
  unit: string;
  tone: string;
  value(v: Vitals): string;
  // 0..1 along the bar.
  fill(v: Vitals): number;
  warn?(v: Vitals): boolean;
  band?: [number, number];
  ticks?: number[];
  sick?: boolean;
  title?: string;
}

const span = (x: number, lo: number, hi: number) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
const pct = (x: number) => String(Math.round(x * 100));

const ROWS: Row[] = [
  { id: 'hr', label: 'Heart rate', unit: 'bpm', tone: 'coral', value: (v) => v.hr.toFixed(0), fill: (v) => span(v.hr, 40, 190) },
  { id: 'rr', label: 'Breathing', unit: 'per min', tone: 'teal', value: (v) => v.rr.toFixed(0), fill: (v) => span(v.rr, 0, 50) },
  { id: 'glucose', label: 'Blood sugar', unit: 'mg/dL', tone: 'amber', value: (v) => v.glucose.toFixed(0), fill: (v) => span(v.glucose, 50, 170), band: [span(70, 50, 170), span(100, 50, 170)], title: 'The green band is the healthy level between meals: 70 to 100 mg/dL' },
  { id: 'caffeine', label: 'Caffeine in blood', unit: 'mg', tone: 'amber', value: (v) => v.caffeine.toFixed(0), fill: (v) => span(v.caffeine, 0, 300) },
  { id: 'pressure', label: 'Sleep pressure', unit: '%', tone: 'violet', value: (v) => pct(v.sleepPressure), fill: (v) => v.sleepPressure, title: 'How strongly your body asks for sleep. Only sleep brings it down.' },
  { id: 'feel', label: 'Feels awake', unit: '%', tone: 'amber', value: (v) => pct(v.feel), fill: (v) => v.feel },
  { id: 'perform', label: 'Actually performing', unit: '%', tone: 'mint', value: (v) => pct(v.perform), fill: (v) => v.perform },
  { id: 'temp', label: 'Core temperature', unit: '°C', tone: 'coral', value: (v) => v.temp.toFixed(1), fill: (v) => span(v.temp, 35.5, 40), warn: (v) => v.fever > 1 && v.cytokine > 0.1 },
  { id: 'bladder', label: 'Bladder', unit: 'mL', tone: 'teal', value: (v) => v.bladder.toFixed(0), fill: (v) => span(v.bladder, 0, 650), ticks: [150 / 650, 300 / 650], warn: (v) => v.bladder > 300, title: 'Marks: first urge at 150 mL, hard to hold from 300 mL' },
  { id: 'virus', label: 'Virus', unit: 'per mL', tone: 'virus', value: (v) => virusCount(v.virusLog), fill: (v) => span(v.virusLog, 0, 6), sick: true, title: 'Each step along the bar is 10 times more virus' },
  { id: 'alarm', label: 'Alarm signals', unit: '%', tone: 'warn', value: (v) => pct(v.cytokine), fill: (v) => v.cytokine, sick: true },
];

export function createVitals(root: HTMLElement, onSource: () => void) {
  const el = html(`<section class="vitals panel" aria-label="Vitals"><div class="rows">
    ${ROWS.map((r) => `<div class="row tone-${r.tone}" data-row="${r.id}"${r.title ? ` title="${r.title}"` : ''}>
      <span class="label">${r.label}</span><span class="value"><b></b> ${r.unit}</span>
      <div class="bar">${r.band ? `<i class="band" style="left:${r.band[0] * 100}%;right:${(1 - r.band[1]) * 100}%"></i>` : ''}<i class="fill"></i>${(r.ticks ?? []).map((t) => `<i class="tick" style="left:${t * 100}%"></i>`).join('')}</div>
    </div>`).join('')}
    </div>
    <p class="hides" hidden></p>
    <p class="awake" hidden><span></span> <button class="link">Source</button></p>
  </section>`);
  root.append(el);
  const rows = ROWS.map((r) => {
    const row = get(el, `[data-row="${r.id}"]`);
    return { ...r, row, text: get(row, 'b'), bar: get(row, '.fill') };
  });
  const hides = get(el, '.hides');
  const awake = get(el, '.awake');
  const awakeText = get(awake, 'span');
  get(awake, 'button').onclick = onSource;

  return {
    el,
    // hidden is how many points of tiredness caffeine covers up without fixing.
    update(v: Vitals, sick: boolean, hidden: number) {
      for (const r of rows) {
        if (r.sick) r.row.hidden = !sick;
        setText(r.text, r.value(v));
        r.bar.style.transform = `scaleX(${r.fill(v).toFixed(3)})`;
        r.row.classList.toggle('alert', r.warn?.(v) ?? false);
      }
      hides.hidden = hidden < 0.02;
      setText(hides, `Caffeine hides about ${pct(hidden)} points of tiredness.`);
      awake.hidden = v.awakeHours <= 12;
      setText(awakeText, `Awake ${Math.floor(v.awakeHours)} h: like roughly ${v.bac.toFixed(2)}% blood alcohol.`);
    },
  };
}

export function createToolbar(
  root: HTMLElement,
  on: { labels(): boolean; sound(): boolean; view(): void; sources(): void },
  start: { labels: boolean; sound: boolean },
) {
  const el = html(`<nav class="toolbar panel" aria-label="View">
    <button data-tool="labels" aria-pressed="${start.labels}" title="Labels (L)">${ICONS.tag}<span>Labels</span></button>
    <button data-tool="sound" aria-pressed="${start.sound}" title="Heartbeat sound">${ICONS.sound}<span>Sound</span></button>
    <button data-tool="view" title="Show the whole body">${ICONS.body}<span>Whole body</span></button>
    <button data-tool="sources" title="All sources">${ICONS.book}<span>Sources</span></button>
  </nav>`);
  root.append(el);
  const button = (name: string) => get(el, `[data-tool="${name}"]`);
  button('labels').onclick = () => button('labels').setAttribute('aria-pressed', String(on.labels()));
  button('sound').onclick = () => button('sound').setAttribute('aria-pressed', String(on.sound()));
  button('view').onclick = on.view;
  button('sources').onclick = on.sources;
}
