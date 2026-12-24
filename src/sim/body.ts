import { FLU, fluOver, naturalImmunity, newFlu, stepFlu, type Flu } from './flu.ts';

export const DAY = 1440;

export interface Meal {
  name: string;
  carb: number;
  fat: number;
  prot: number;
  water: number;
}

export const MEALS = {
  quick: { name: 'Toast and juice', carb: 60, fat: 4, prot: 6, water: 250 },
  balanced: { name: 'Rice, chicken and veg', carb: 70, fat: 20, prot: 30, water: 300 },
  feast: { name: 'Burger, fries and shake', carb: 110, fat: 60, prot: 45, water: 400 },
} satisfies Record<string, Meal>;

export type MealId = keyof typeof MEALS;

export interface Body {
  t: number;
  asleep: boolean;
  awakeMin: number;
  sleepRun: number;
  sleepPressure: number;
  caffGut: number;
  caffBlood: number;
  stomach: { carb: number; fat: number; prot: number; water: number };
  gutCarb: number;
  si: number;
  li: number;
  glucose: number;
  insulin: number;
  liverGlycogen: number;
  exertion: number;
  exertionHeat: number;
  runLeft: number;
  hr: number;
  rr: number;
  lactate: number;
  temp: number;
  waterExcess: number;
  bladder: number;
  urineRate: number;
  flu: Flu | null;
  fluStart: number;
  vaccinatedAt: number | null;
}

export const GLUCOSE_BASE = 88;
const KA_CAFF = 0.1;
const KE_CAFF = Math.LN2 / 300;
const TAU_WAKE = 18.18 * 60;
const TAU_SLEEP = 4.2 * 60;
const C50_CAFF = 150;

export function hourOfDay(t: number): number {
  return (((t % DAY) + DAY) % DAY) / 60;
}

export function circTemp(h: number): number {
  return 36.85 + 0.35 * Math.cos((2 * Math.PI * (h - 17.5)) / 24);
}

export function circAlert(h: number): number {
  return Math.cos((2 * Math.PI * (h - 16.5)) / 24);
}

export function caffeineBlock(mg: number): number {
  return mg / (mg + C50_CAFF);
}

export function vaccineImmunity(b: Body): number {
  if (b.vaccinatedAt === null) return 0;
  return 0.8 * Math.min(1, Math.max(0, (b.t - b.vaccinatedAt) / (14 * DAY)));
}

export function newBody(startHour = 7, sleepPressure = 0.1): Body {
  const h = hourOfDay(startHour * 60);
  return {
    t: startHour * 60,
    asleep: false,
    awakeMin: (((startHour - 7) % 24) + 24) % 24 * 60,
    sleepRun: 0,
    sleepPressure,
    caffGut: 0,
    caffBlood: 0,
    stomach: { carb: 0, fat: 0, prot: 0, water: 0 },
    gutCarb: 0,
    si: 0,
    li: 30,
    glucose: GLUCOSE_BASE,
    insulin: 6,
    liverGlycogen: 70,
    exertion: 0,
    exertionHeat: 0,
    runLeft: 0,
    hr: 72,
    rr: 14,
    lactate: 1,
    temp: circTemp(h),
    waterExcess: 0,
    bladder: 120,
    urineRate: 1,
    flu: null,
    fluStart: 0,
    vaccinatedAt: null,
  };
}

const decay = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function step(b: Body, dt: number): void {
  const h = hourOfDay(b.t);
  const cy = b.flu?.cytokine ?? 0;
  const st = b.stomach;

  const moved = KA_CAFF * b.caffGut * dt;
  b.caffGut -= moved;
  b.caffBlood += moved - KE_CAFF * b.caffBlood * dt;
  const block = caffeineBlock(b.caffBlood);

  if (b.asleep) {
    b.sleepPressure -= (b.sleepPressure / TAU_SLEEP) * (1 - 0.36 * block) * dt;
    b.sleepRun += dt;
    b.runLeft = 0;
    if (b.sleepRun > 600 || b.sleepPressure < 0.04) wake(b);
  } else {
    b.sleepPressure += ((1 - b.sleepPressure) / (TAU_WAKE / (1 + 1.5 * cy))) * dt;
    b.awakeMin += dt;
  }

  const ks = Math.LN2 / (28 + 1.2 * st.fat);
  const f = decay(ks, dt);
  const mc = st.carb * f;
  const mf = st.fat * f;
  const mp = st.prot * f;
  st.carb -= mc;
  st.fat -= mf;
  st.prot -= mp;
  b.gutCarb += mc;
  b.si += mc + mf + mp;
  const water = st.water * decay(Math.LN2 / 12, dt);
  st.water -= water;
  b.waterExcess += water;
  const flow = b.si * decay(1 / 70, dt);
  b.si -= flow;
  b.li += flow;
  b.li -= b.li * decay(1 / 600, dt);

  const takenUp = b.gutCarb * decay(1 / 38, dt);
  b.gutCarb -= takenUp;
  const ra = (takenUp * 1000 * 0.9) / dt;

  const e = b.exertion;
  const insulinGoal = 6 + 0.7 * Math.max(b.glucose - GLUCOSE_BASE, 0);
  b.insulin += (insulinGoal - b.insulin) * decay(1 / 8, dt);
  const kClear = 0.01 + 0.0013 * (b.insulin - 6) + 0.03 * e;
  const supply = b.liverGlycogen > 0 ? 1 : 0.88;
  const egp = 0.01 * GLUCOSE_BASE * supply * Math.max(0.1, 1 - 0.012 * (b.insulin - 6)) * (1 + 2.5 * e);
  b.glucose += (egp + ra / 85 - kClear * b.glucose) * dt;
  b.liverGlycogen = clamp(b.liverGlycogen + (0.19 * (takenUp) - 0.085 * dt * (b.asleep ? 0.8 : 1)), 0, 120);

  if (b.runLeft > 0) b.runLeft -= dt;
  const goal = b.runLeft > 0 ? 0.85 : 0;
  b.exertion += (goal - e) * decay(goal > e ? 1 / 0.4 : 1 / 1.5, dt);
  b.exertionHeat += (b.exertion - b.exertionHeat) * decay(1 / 10, dt);
  const made = 3.5 * Math.max(b.exertion - 0.55, 0) / 0.45;
  b.lactate += (made - (b.lactate - 1) / 12) * dt;

  const circ = circTemp(h);
  const tempGoal = circ + 1.6 * b.exertionHeat + 1.8 * cy - (b.asleep ? 0.2 : 0);
  b.temp += (tempGoal - b.temp) * decay(1 / 35, dt);
  const fever = Math.max(b.temp - circ, 0);

  const base = (b.asleep ? 54 : 72) + 4 * block;
  const hrGoal = base + (190 - base) * b.exertion + 8.5 * fever + 0.008 * Math.max(-b.waterExcess, 0);
  b.hr += (hrGoal - b.hr) * decay(hrGoal > b.hr ? 1 / 0.5 : 1 / 2.5, dt);
  const rrGoal = (b.asleep ? 12 : 14) + 30 * b.exertion + 2 * fever + 0.8 * (b.lactate - 1);
  b.rr += (rrGoal - b.rr) * decay(1 / 0.5, dt);

  const sweat = 18 * b.exertion * b.exertion + 0.5 * fever;
  const urine = clamp(1 + 0.009 * b.waterExcess, 0.25, 14) * (b.asleep ? 0.5 : 1) * (1 - 0.4 * b.exertion);
  b.urineRate = urine;
  b.bladder = Math.min(650, b.bladder + urine * dt);
  b.waterExcess += (-(urine - 1) - sweat - (b.asleep ? 0.5 : 0)) * dt;

  if (b.flu) {
    const days = (b.t - b.fluStart) / DAY;
    stepFlu(b.flu, dt, Math.max(naturalImmunity(days), vaccineImmunity(b)));
    if (days > 3 && fluOver(b.flu)) b.flu = null;
  }

  b.t += dt;
}

export function advance(b: Body, minutes: number): void {
  if (!(minutes > 0)) return;
  const n = Math.max(1, Math.ceil(minutes / 0.5));
  const dt = minutes / n;
  for (let i = 0; i < n; i++) step(b, dt);
}

export function drinkCoffee(b: Body): void {
  b.caffGut += 95;
  b.stomach.water += 240;
}

export function drinkWater(b: Body): void {
  b.stomach.water += 330;
}

export function eat(b: Body, id: MealId): void {
  const m = MEALS[id];
  b.stomach.carb += m.carb;
  b.stomach.fat += m.fat;
  b.stomach.prot += m.prot;
  b.stomach.water += m.water;
}

export function startRun(b: Body, minutes = 5): void {
  if (!b.asleep) b.runLeft = minutes;
}

export function goToSleep(b: Body): void {
  b.asleep = true;
  b.sleepRun = 0;
  b.runLeft = 0;
}

export function wake(b: Body): void {
  if (b.sleepRun >= 180) b.awakeMin = 0;
  b.asleep = false;
}

export function useRestroom(b: Body): void {
  b.bladder = 0;
}

export function catchFlu(b: Body): void {
  if (b.flu) return;
  b.flu = newFlu();
  b.fluStart = b.t;
}

export function vaccinate(b: Body): void {
  b.vaccinatedAt = b.t;
}

export { FLU };
