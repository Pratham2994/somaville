import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, advance, catchFlu, drinkCoffee, drinkWater, eat, goToSleep, newBody, startRun, vaccinate } from '../src/sim/body.ts';
import { ROUTES, vitals } from '../src/sim/vitals.ts';

const within = (x: number, lo: number, hi: number, what: string) => assert.ok(x >= lo && x <= hi, `${what}: ${x} not in ${lo}..${hi}`);

test('caffeine peaks in 30 to 45 min and halves in about 5 h', () => {
  const b = newBody(7);
  drinkCoffee(b);
  let peak = 0;
  let peakAt = 0;
  for (let m = 1; m <= 600; m++) {
    advance(b, 1);
    if (b.caffBlood > peak) [peak, peakAt] = [b.caffBlood, m];
  }
  within(peakAt, 30, 45, 'peak minute');
  const left = b.caffBlood / peak;
  within(left, 0.2, 0.3, 'fraction left 9 h after the peak is about 2^-1.8');
});

test('sleep pressure follows the two-process time constants', () => {
  const b = newBody(7, 0.09);
  advance(b, 17 * 60);
  within(vitals(b).bac, 0.045, 0.065, 'alcohol-equivalent at 17 h awake');
  advance(b, 7 * 60);
  within(vitals(b).bac, 0.09, 0.12, 'alcohol-equivalent at 24 h awake');
  goToSleep(b);
  advance(b, 8 * 60);
  assert.ok(b.sleepPressure < 0.15, 'eight hours of sleep clears most of the pressure');
});

test('caffeine hides tiredness more than it fixes it', () => {
  const tired = newBody(3, 0.7);
  const wired = newBody(3, 0.7);
  wired.caffBlood = 200;
  const a = vitals(tired);
  const c = vitals(wired);
  assert.ok(c.feel - a.feel > 2 * (c.perform - a.perform), 'felt gain is more than twice the real gain');
  assert.equal(a.sleepPressure, c.sleepPressure);
});

test('caffeine before bed costs about an hour of sleep', () => {
  const clean = newBody(7, 0.09);
  const coffee = newBody(7, 0.09);
  advance(clean, 16 * 60);
  advance(coffee, 16 * 60);
  coffee.caffBlood = 175;
  goToSleep(clean);
  goToSleep(coffee);
  advance(clean, 8 * 60);
  advance(coffee, 8 * 60);
  const hoursLost = (4.2 * Math.log(coffee.sleepPressure / clean.sleepPressure));
  within(hoursLost, 0.7, 1.5, 'sleep hours lost');
});

test('a meal lifts glucose by 30 to 60 mg/dL and it comes back within 4 h', () => {
  for (const id of ['quick', 'balanced', 'feast'] as const) {
    const b = newBody(12, 0.3);
    eat(b, id);
    let peak = 0;
    for (let m = 1; m <= 300; m++) {
      advance(b, 1);
      peak = Math.max(peak, b.glucose);
    }
    within(peak - 88, 30, 60, `${id} rise`);
    within(b.glucose, 80, 100, `${id} glucose after 5 h`);
  }
});

test('a fatty meal empties the stomach more slowly', () => {
  const quick = newBody(12);
  const feast = newBody(12);
  eat(quick, 'quick');
  eat(feast, 'feast');
  advance(quick, 120);
  advance(feast, 120);
  const left = (b: typeof quick) => b.stomach.carb + b.stomach.fat + b.stomach.prot;
  assert.ok(left(feast) / 215 > left(quick) / 70);
});

test('a run lifts heart rate to 150 to 185 and shifts blood to muscle', () => {
  const b = newBody(8.5);
  const rest = vitals(b);
  startRun(b, 5);
  let peakHr = 0;
  let share = 0;
  let co = 0;
  for (let s = 0; s < 300; s += 5) {
    advance(b, 5 / 60);
    const v = vitals(b);
    peakHr = Math.max(peakHr, v.hr);
    share = Math.max(share, v.shares.muscle);
    co = Math.max(co, v.co);
  }
  within(peakHr, 150, 185, 'peak heart rate');
  within(co / rest.co, 3, 5, 'cardiac output multiple');
  assert.ok(share > 0.6 && rest.shares.muscle < 0.25, 'muscle share jumps from about 21% to over 60%');
  advance(b, 25);
  within(b.hr, 60, 85, 'heart rate 25 min after');
});

test('blood shares always add up to 1', () => {
  const b = newBody(8);
  for (const e of [0, 0.3, 0.6, 0.9]) {
    b.exertion = e;
    const sum = ROUTES.reduce((s, r) => s + vitals(b).shares[r], 0);
    within(sum, 0.999, 1.001, 'share sum');
  }
});

test('flu: symptoms near day 2, virus peak near day 3, fever lasts days, then gone', () => {
  const b = newBody(9);
  catchFlu(b);
  let onset = -1;
  let peakAt = 0;
  let peak = 0;
  let feverHours = 0;
  for (let h = 1; h <= 14 * 24; h++) {
    advance(b, 60);
    const d = h / 24;
    if (b.flu) {
      if (onset < 0 && b.flu.cytokine > 0.15) onset = d;
      if (b.flu.V > peak) [peak, peakAt] = [b.flu.V, d];
    }
    if (vitals(b).fever > 0.8) feverHours++;
  }
  within(onset, 1.5, 2.5, 'symptom onset day');
  within(peakAt, 2, 3.5, 'virus peak day');
  within(feverHours / 24, 1, 4, 'days of real fever');
  assert.equal(b.flu, null, 'infection cleared by day 14');
});

test('a shot two weeks earlier makes the flu fizzle', () => {
  const sick = newBody(9);
  const shot = newBody(9);
  vaccinate(shot);
  advance(shot, 14 * DAY);
  catchFlu(sick);
  catchFlu(shot);
  let sickPeak = 0;
  let shotPeak = 0;
  let shotCyto = 0;
  for (let h = 0; h < 10 * 24; h++) {
    advance(sick, 60);
    advance(shot, 60);
    sickPeak = Math.max(sickPeak, sick.flu?.V ?? 0);
    shotPeak = Math.max(shotPeak, shot.flu?.V ?? 0);
    shotCyto = Math.max(shotCyto, shot.flu?.cytokine ?? 0);
  }
  assert.ok(sickPeak / shotPeak > 50, 'virus peak is at least 50 times lower');
  assert.ok(shotCyto < 0.1, 'no symptoms');
});

test('a shot given today does not help in the first days', () => {
  const b = newBody(9);
  vaccinate(b);
  catchFlu(b);
  advance(b, 3 * DAY);
  assert.ok((b.flu?.cytokine ?? 0) > 0.5);
});

test('water makes the kidneys speed up and fills the bladder', () => {
  const b = newBody(9);
  b.bladder = 0;
  advance(b, 60);
  const base = b.urineRate;
  for (let i = 0; i < 3; i++) drinkWater(b);
  advance(b, 45);
  assert.ok(b.urineRate > 4 * base);
});

test('sweat without drinking makes dark, scarce urine', () => {
  const b = newBody(9);
  for (let i = 0; i < 4; i++) {
    startRun(b, 10);
    advance(b, 30);
  }
  const v = vitals(b);
  assert.ok(v.urineRate < 0.6 && v.urineDark > 0.7);
});

test('a long fast empties the liver store without crashing glucose', () => {
  const b = newBody(8);
  advance(b, 20 * 60);
  assert.equal(b.liverGlycogen, 0);
  within(b.glucose, 70, 95, 'fasting glucose');
});

test('zero or negative time changes nothing and never makes NaN', () => {
  const b = newBody(9);
  eat(b, 'quick');
  advance(b, 30);
  const before = JSON.stringify(b);
  advance(b, 0);
  advance(b, -5);
  assert.equal(JSON.stringify(b), before);
});
