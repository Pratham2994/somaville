import { bloodAlcohol, circAlert, caffeineBlock, circTemp, hourOfDay, remembered, vaccineImmunity, DAY, PERFORM_PER_BAC, type Body } from './body.ts';
import { naturalImmunity } from './flu.ts';

export type Route = 'muscle' | 'heart' | 'brain' | 'skin' | 'kidney' | 'gi' | 'other';

// mL/min at rest, mild exercise, maximal exercise (OpenStax A&P 2e, table 20.3).
const FLOW: Record<Route, [number, number, number]> = {
  muscle: [1200, 4500, 12500],
  heart: [250, 350, 750],
  brain: [750, 750, 750],
  skin: [500, 1500, 1900],
  kidney: [1100, 900, 600],
  gi: [1400, 1100, 600],
  other: [600, 400, 400],
};

export const ROUTES = Object.keys(FLOW) as Route[];

export interface Vitals {
  asleep: boolean;
  day: number;
  hour: number;
  hr: number;
  rr: number;
  sv: number;
  co: number;
  flows: Record<Route, number>;
  shares: Record<Route, number>;
  spo2: number;
  temp: number;
  fever: number;
  glucose: number;
  insulin: number;
  glycogen: number;
  caffeine: number;
  block: number;
  sleepPressure: number;
  feel: number;
  perform: number;
  awakeHours: number;
  // Real blood alcohol, g per 100 mL.
  bac: number;
  // Not alcohol: the blood alcohol that this many hours awake is said to feel like.
  tiredAsBac: number;
  lactate: number;
  bladder: number;
  urineRate: number;
  urineDark: number;
  hydration: number;
  stomachFill: number;
  stomachPh: number;
  digest: number;
  gutActivity: number;
  melatonin: number;
  virusLog: number;
  cytokine: number;
  immunity: number;
}

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

function lerpFlow(r: Route, e: number): number {
  const [a, m, x] = FLOW[r];
  return e < 0.5 ? a + (m - a) * (e / 0.5) : m + (x - m) * ((e - 0.5) / 0.5);
}

// How much blood alcohol this many hours awake is said to feel like. It is a comparison, not alcohol.
// Only the two published points (17 h is about 0.05, 24 h about 0.10) are used; nothing outside them.
function tiredAsBac(h: number): number {
  if (h < 17) return 0;
  return Math.min(0.1, 0.05 + ((h - 17) / 7) * 0.05);
}

export function vitals(b: Body): Vitals {
  const hour = hourOfDay(b.t);
  const e = b.exertion;
  const circ = circTemp(hour);
  const fever = Math.max(b.temp - circ, 0);
  const block = caffeineBlock(b.caffBlood);
  const bac = bloodAlcohol(b);
  const st = b.stomach;
  const solids = st.carb + st.fat + st.prot;
  const digest = clamp((solids + b.si) / 150);

  const sv = 72 + 58 * e;
  const co = (b.hr * sv) / 1000;

  const raw = {} as Record<Route, number>;
  for (const r of ROUTES) raw[r] = lerpFlow(r, e);
  // Alcohol opens the skin vessels, so more blood runs near the surface and he flushes (Yoda 2005).
  // How much is a game choice: the same step as 1 degree C of fever.
  raw.skin += 600 * fever + 600 * Math.min(1, bac / 0.05);
  raw.gi *= 1 + 0.5 * digest;
  // The brain keeps its own 750 mL/min; the other organs share what is left (OpenStax table 20.3).
  const coMl = co * 1000;
  const others = ROUTES.filter((r) => r !== 'brain');
  const otherSum = others.reduce((s, r) => s + raw[r], 0);
  const flows = {} as Record<Route, number>;
  const shares = {} as Record<Route, number>;
  flows.brain = Math.min(750, coMl * 0.5);
  for (const r of others) flows[r] = (raw[r] / otherSum) * (coMl - flows.brain);
  for (const r of ROUTES) shares[r] = flows[r] / coMl;

  const c = circAlert(hour);
  const sleepy = b.sleepPressure * (1 - 0.75 * block);
  // Alcohol takes far more off what he can do than off how he feels, and caffeine does not touch
  // the alcohol part of either (Marczinski and Fillmore 2014).
  const feel = clamp(0.85 + 0.18 * c - 0.7 * sleepy - 0.3 * (b.flu?.cytokine ?? 0) - 1.2 * bac);
  const perform = clamp(
    0.95 +
      0.1 * c -
      0.85 * b.sleepPressure * (1 - 0.25 * block) -
      PERFORM_PER_BAC * bac -
      0.015 * (b.lactate - 1) -
      0.25 * (b.flu?.cytokine ?? 0) -
      0.00008 * Math.max(-b.waterExcess, 0),
  );
  const awakeHours = b.asleep ? 0 : b.awakeMin / 60;

  const urine = b.urineRate;
  const melatonin = b.asleep ? 1 : hour >= 20.5 ? clamp((hour - 20.5) / 2.5) : hour < 6 ? 1 : clamp(1 - (hour - 6) / 2);

  return {
    asleep: b.asleep,
    day: Math.floor(b.t / DAY),
    hour,
    hr: b.hr,
    rr: b.rr,
    sv,
    co,
    flows,
    shares,
    spo2: 98 - 2.5 * (b.flu?.cytokine ?? 0) ** 2,
    temp: b.temp,
    fever,
    glucose: b.glucose,
    insulin: b.insulin,
    glycogen: b.liverGlycogen,
    caffeine: b.caffBlood,
    block,
    sleepPressure: b.sleepPressure,
    feel,
    perform,
    awakeHours,
    bac,
    tiredAsBac: tiredAsBac(awakeHours),
    lactate: b.lactate,
    bladder: b.bladder,
    urineRate: urine,
    urineDark: clamp(1.2 - 0.8 * urine),
    hydration: clamp(0.5 + b.waterExcess / 2000),
    stomachFill: clamp((solids + st.water * 0.5) / 400),
    stomachPh: 1.8 + 1.7 * clamp(solids / 120),
    digest,
    gutActivity: clamp((b.gutCarb + b.si * 0.3) / 60),
    melatonin,
    virusLog: b.flu && b.flu.V > 0 ? Math.log10(Math.max(b.flu.V, 0.1)) : -1,
    cytokine: b.flu?.cytokine ?? 0,
    immunity: Math.max(b.flu ? naturalImmunity((b.t - b.fluStart) / DAY) : 0, vaccineImmunity(b), remembered(b)),
  };
}
