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
  // Alcohol in grams, on its way from the stomach through the small intestine into the blood.
  etohStomach: number;
  etohGut: number;
  etohBlood: number;
  // The most alcohol he has had in him during this sleep, so the night can break up after it goes.
  sleepDrunk: number;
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
  // How well his defence remembers an earlier flu, 0 to 1. It fades over months.
  fluMemory: number;
  lastFluEnd: number | null;
}

export const GLUCOSE_BASE = 88;
const KA_CAFF = 0.1;
const KE_CAFF = Math.LN2 / 300;
const TAU_WAKE = 18.18 * 60;
const TAU_SLEEP = 4.2 * 60;
const C50_CAFF = 150;

// Alcohol spreads through all of his body water: 70 kg at 0.68 L/kg is 47.6 L, which is 476 dL,
// so grams divided by this give blood alcohol in g per 100 mL (Jones 2011, range 0.4 to 0.8 L/kg).
export const BODY_WATER = 476;
// One glass in the game is 240 mL of 5% beer. 240 x 0.05 x 0.789 g/mL is 9.5 g of alcohol.
export const BEER_G = 9.5;
// The liver clears alcohol at a near steady rate: 15 mg per 100 mL an hour for moderate drinkers,
// and 15 to 20 when he is not fasting (Jones 2010). The game reads food in the stomach as not fasting.
// The enzyme stops being saturated at 2 to 10 mg per 100 mL, so the last of the alcohol goes slower.
const ETOH_FASTED = 0.015 / 60;
const ETOH_FED = 0.018 / 60;
const ETOH_KM = 0.002;
// Through the stomach wall, which takes up a little alcohol itself (OpenStax 23.4).
const KA_ETOH_WALL = 0.0035;
// Out of the stomach, and then taken up fast in the small intestine. Food holds the drink back.
// The two times are fitted so the model matches Mitchell 2014: 0.5 g/kg of beer on an empty
// stomach peaks at about 50 mg per 100 mL, about an hour after the glass.
const ETOH_EMPTY = 16;
const KA_ETOH_GUT = Math.LN2 / 6;
// Part of it is broken down before it ever reaches the rest of the body (first pass).
const ETOH_REACHES = 0.88;
// 0.05 g per 100 mL of blood alcohol costs about as much performance as 17 hours awake
// (Dawson and Reid 1997). This slope puts the two together in the model.
export const PERFORM_PER_BAC = 8.1;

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

// Blood alcohol in grams per 100 mL. Four glasses of the game's beer take him to about 0.045.
export function bloodAlcohol(b: Body): number {
  return b.etohBlood / BODY_WATER;
}

// What is left of an earlier flu. Half of it is gone after about 90 days.
export function remembered(b: Body): number {
  if (b.lastFluEnd === null) return 0;
  return b.fluMemory * 0.5 ** ((b.t - b.lastFluEnd) / (90 * DAY));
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
    etohStomach: 0,
    etohGut: 0,
    etohBlood: 0,
    sleepDrunk: 0,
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
    fluMemory: 0,
    lastFluEnd: null,
  };
}

const decay = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function step(b: Body, dt: number): void {
  const h = hourOfDay(b.t);
  const cy = b.flu?.cytokine ?? 0;
  const st = b.stomach;

  const solids = st.carb + st.fat + st.prot;

  const moved = KA_CAFF * b.caffGut * dt;
  b.caffGut -= moved;
  b.caffBlood += moved - KE_CAFF * b.caffBlood * dt;
  const block = caffeineBlock(b.caffBlood);

  // Alcohol leaves the stomach with the rest of the drink, and a meal holds it back (Mitchell 2014).
  const kStomach = KA_ETOH_WALL + Math.LN2 / (ETOH_EMPTY + 1.2 * st.fat + 0.3 * solids);
  const leaving = b.etohStomach * decay(kStomach, dt);
  b.etohStomach -= leaving;
  const throughWall = leaving * (KA_ETOH_WALL / kStomach);
  b.etohGut += leaving - throughWall;
  const absorbed = b.etohGut * decay(KA_ETOH_GUT, dt);
  b.etohGut -= absorbed;
  b.etohBlood += (throughWall + absorbed) * ETOH_REACHES;
  const bac = bloodAlcohol(b);
  const clearing = (solids > 1 ? ETOH_FED : ETOH_FASTED) * (bac / (bac + ETOH_KM));
  b.etohBlood = Math.max(0, b.etohBlood - clearing * BODY_WATER * dt);
  // Alcohol scaled so 1 is about 0.05 g per 100 mL, the dose most of the studies used.
  const drunk = Math.min(1, bac / 0.05);

  if (b.asleep) {
    b.sleepDrunk = Math.max(b.sleepDrunk, bac);
    // He drops into deep sleep while the alcohol is in him, then the rest of the night breaks up
    // and clears less than a sober night would (Ebrahim 2013).
    const after = Math.min(1, b.sleepDrunk / 0.05) * (1 - drunk);
    b.sleepPressure -= (b.sleepPressure / TAU_SLEEP) * (1 - 0.36 * block) * (1 + 0.4 * drunk - 0.6 * after) * dt;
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
  // Alcohol opens the skin vessels and starts sweat, so his core runs about 0.3 C cooler (Yoda 2005).
  const tempGoal = circ + 1.6 * b.exertionHeat + 1.8 * cy - 0.3 * drunk - (b.asleep ? 0.2 : 0);
  b.temp += (tempGoal - b.temp) * decay(1 / 35, dt);
  const fever = Math.max(b.temp - circ, 0);

  // Any dose of alcohol lifts the resting rate by about 5 beats a minute, and more does not lift it
  // much further (Cochrane 2020: 5.1, 4.6 and 5.8 beats for low, medium and high doses).
  const base = (b.asleep ? 54 : 72) + 4 * block + 5 * Math.min(1, bac / 0.025);
  const hrGoal = base + (190 - base) * b.exertion + 8.5 * fever + 0.008 * Math.max(-b.waterExcess, 0);
  b.hr += (hrGoal - b.hr) * decay(hrGoal > b.hr ? 1 / 0.5 : 1 / 2.5, dt);
  const rrGoal = (b.asleep ? 12 : 14) + 30 * b.exertion + 2 * fever + 0.8 * (b.lactate - 1);
  b.rr += (rrGoal - b.rr) * decay(1 / 0.5, dt);

  const sweat = 18 * b.exertion * b.exertion + 0.5 * fever;
  // Alcohol holds back the hormone that tells the kidneys to keep water, so he makes more urine
  // (Hobson and Maughan 2010). The effect is small next to the water the beer itself brings.
  const urine = clamp(1 + 0.009 * b.waterExcess + 55 * bac, 0.25, 14) * (b.asleep ? 0.5 : 1) * (1 - 0.4 * b.exertion);
  b.urineRate = urine;
  b.bladder = Math.min(650, b.bladder + urine * dt);
  b.waterExcess += (-(urine - 1) - sweat - (b.asleep ? 0.5 : 0)) * dt;

  if (b.flu) {
    const days = (b.t - b.fluStart) / DAY;
    stepFlu(b.flu, dt, Math.max(naturalImmunity(days), vaccineImmunity(b), remembered(b)));
    if (days > 3 && fluOver(b.flu)) {
      b.flu = null;
      b.fluMemory = 1;
      b.lastFluEnd = b.t;
    }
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

export function drinkBeer(b: Body): void {
  b.etohStomach += BEER_G;
  b.stomach.water += 240;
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
  b.sleepDrunk = 0;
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
  // A remembered defence stops most of the dose at the door.
  const through = 1 - remembered(b);
  b.flu = newFlu();
  b.flu.V *= Math.max(0.02, through);
  b.fluStart = b.t;
}

export function vaccinate(b: Body): void {
  b.vaccinatedAt = b.t;
}

export { FLU };
