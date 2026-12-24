import { advance, catchFlu, DAY, hourOfDay, newBody, type Body, type MealId } from '../sim/body.ts';
import { vitals, type Vitals } from '../sim/vitals.ts';
import { virusCount } from './organs.ts';
import type { Fact } from './sources.ts';

export const SYMPTOMS_AT = 0.1;
const NO_VIRUS = -1;

export interface Peak {
  value: number;
  t: number;
}

// Everything a goal or a debrief needs to remember. Times are body minutes.
export interface Stats {
  startT: number;
  restCo: number;
  restMuscle: number;
  coffees: number;
  slept: boolean;
  firstCoffeeT: number | null;
  mealT: number | null;
  meal: MealId | null;
  caffeine: Peak;
  lift: { feel: number; perform: number };
  glucose: Peak;
  glucoseBackT: number | null;
  hr: number;
  rr: number;
  co: number;
  muscle: number;
  lactate: number;
  lowPerform: number;
  fluT: number | null;
  symptomsT: number | null;
  fever: Peak;
  hottest: number;
  virus: Peak;
  alarm: number;
}

const freshFlu = () => ({
  symptomsT: null,
  fever: { value: 0, t: 0 },
  hottest: 0,
  virus: { value: NO_VIRUS, t: 0 },
  alarm: 0,
});

export function newStats(b: Body): Stats {
  const v = vitals(b);
  return {
    startT: b.t,
    restCo: v.co,
    restMuscle: v.shares.muscle,
    coffees: 0,
    slept: false,
    firstCoffeeT: null,
    mealT: null,
    meal: null,
    caffeine: { value: 0, t: b.t },
    lift: { feel: 0, perform: 0 },
    glucose: { value: 0, t: b.t },
    glucoseBackT: null,
    hr: v.hr,
    rr: v.rr,
    co: v.co,
    muscle: v.shares.muscle,
    lactate: v.lactate,
    lowPerform: v.perform,
    fluT: null,
    ...freshFlu(),
  };
}

export function markFlu(s: Stats, t: number): void {
  Object.assign(s, freshFlu(), { fluT: t });
}

const raise = (p: Peak, value: number, t: number) => {
  if (value > p.value) {
    p.value = value;
    p.t = t;
  }
};

export function track(s: Stats, b: Body, v: Vitals): void {
  if (b.caffBlood > s.caffeine.value) {
    raise(s.caffeine, b.caffBlood, b.t);
    const without = vitals({ ...b, caffBlood: 0 });
    s.lift = { feel: v.feel - without.feel, perform: v.perform - without.perform };
  }
  if (s.mealT !== null) {
    raise(s.glucose, v.glucose, b.t);
    if (s.glucoseBackT === null && s.glucose.value > 105 && v.glucose < 100) s.glucoseBackT = b.t;
  }
  s.hr = Math.max(s.hr, v.hr);
  s.rr = Math.max(s.rr, v.rr);
  s.co = Math.max(s.co, v.co);
  s.muscle = Math.max(s.muscle, v.shares.muscle);
  s.lactate = Math.max(s.lactate, v.lactate);
  s.lowPerform = Math.min(s.lowPerform, v.perform);
  if (s.fluT !== null && b.flu) {
    if (s.symptomsT === null && v.cytokine > SYMPTOMS_AT) s.symptomsT = b.t;
    raise(s.virus, v.virusLog, b.t);
    raise(s.fever, v.fever, b.t);
    s.hottest = Math.max(s.hottest, v.temp);
    s.alarm = Math.max(s.alarm, v.cytokine);
  }
}

export interface Context {
  b: Body;
  v: Vitals;
  s: Stats;
}

export interface Line {
  label: string;
  value: string;
  note: string;
}

export interface Mission {
  id: string;
  title: string;
  brief: string;
  hint: string;
  start(): Body;
  // The body eats, sleeps and uses the restroom by itself.
  routine?: boolean;
  // Set when the player must live through every hour, so the routine never runs, even at 1 day/s.
  noRoutine?: boolean;
  goals: { text: string; done(c: Context): boolean }[];
  failed?(c: Context): string | null;
  debrief(c: Context): Line[];
  facts: Fact[];
}

const mins = (from: number, to: number) => `${Math.round(to - from)} min`;
const days = (from: number, to: number) => `day ${((to - from) / DAY).toFixed(1)}`;
const points = (x: number) => `${Math.round(x * 100)} points`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export const clock = (t: number) => {
  const m = Math.floor(hourOfDay(t) * 60 + 1e-6);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

function peakVirusWithoutShot(): number {
  const b = newBody(9);
  catchFlu(b);
  let top = NO_VIRUS;
  for (let h = 0; h < 5 * 24; h++) {
    advance(b, 60);
    top = Math.max(top, vitals(b).virusLog);
  }
  return top;
}

export const MISSIONS: Mission[] = [
  {
    id: 'coffee',
    title: 'Morning coffee',
    brief: 'It is 07:00 after a short night. Wake the city up and see what coffee really does.',
    hint: 'Drink a coffee, then speed up the clock to 10 min/s.',
    start: () => newBody(7, 0.28),
    goals: [
      { text: 'Drink a coffee', done: ({ s }) => s.coffees > 0 },
      { text: 'Watch caffeine in the blood pass 70 mg', done: ({ s }) => s.caffeine.value >= 70 },
      { text: 'Reach 14:00', done: ({ b, s }) => b.t - s.startT >= 7 * 60 },
    ],
    debrief({ b, s }) {
      const toBed = ((23 - hourOfDay(b.t) + 24) % 24) * 60;
      const left = (b.caffBlood + b.caffGut) * 0.5 ** (toBed / 300);
      return [
        { label: 'Most caffeine in the blood', value: `${Math.round(s.caffeine.value)} mg`, note: `At ${clock(s.caffeine.t)}, ${mins(s.firstCoffeeT ?? s.startT, s.caffeine.t)} after the first cup.` },
        { label: 'Still there at 23:00', value: `${Math.round(left)} mg`, note: 'If you drink no more. Half of it leaves about every 5 hours.' },
        { label: 'How awake you felt', value: `+${points(s.lift.feel)}`, note: 'The lift from caffeine at its peak.' },
        { label: 'How well you performed', value: `+${points(s.lift.perform)}`, note: 'A smaller lift. Coffee hides tiredness, it does not remove it.' },
      ];
    },
    facts: [
      { text: 'The half-life of caffeine is about 5 hours, but it runs from 1.5 to 9.5 hours in different people.', source: 'caffeine' },
      { text: '400 mg of caffeine taken 6 hours before bed cut sleep by more than an hour.', source: 'caffeineSleep' },
    ],
  },
  {
    id: 'sugar',
    title: 'Sugar rush',
    brief: 'Noon. Toast and juice is mostly fast sugar. Follow it from the foundry to the blood and out again.',
    hint: 'Open Meal and pick Toast and juice. Then try 10 min/s.',
    start: () => newBody(12, 0.2),
    goals: [
      { text: 'Eat toast and juice', done: ({ s }) => s.meal === 'quick' },
      { text: 'See blood sugar pass 120 mg/dL', done: ({ s }) => s.glucose.value >= 120 },
      { text: 'See it fall back under 100', done: ({ s }) => s.glucoseBackT !== null },
      { text: 'Reach 3 hours after the meal', done: ({ b, s }) => s.mealT !== null && b.t - s.mealT >= 180 },
    ],
    debrief({ v, s }) {
      const from = s.mealT ?? s.startT;
      return [
        { label: 'Highest blood sugar', value: `${Math.round(s.glucose.value)} mg/dL`, note: 'Healthy adults in studies reach about 126 to 143.' },
        { label: 'Time to the top', value: mins(from, s.glucose.t), note: 'Studies of mixed meals find 45 to 70 minutes. Juice is quicker here.' },
        { label: 'Back under 100', value: mins(from, s.glucoseBackT ?? s.glucose.t), note: 'Insulin told muscle, fat and liver to take the sugar in.' },
        { label: '3 hours after', value: `${Math.round(v.glucose)} mg/dL`, note: v.glucose <= 100 ? 'Inside the healthy band of 70 to 100.' : 'Still a little high. Give it more time.' },
      ];
    },
    facts: [
      { text: 'After a meal, healthy blood sugar goes back to its start level in 2 to 3 hours.', source: 'glucoseA' },
      { text: 'Fatty food can stay in the stomach for 6 hours or more. Try the burger next and compare the curve.', source: 'stomach' },
    ],
  },
  {
    id: 'bus',
    title: 'Catch the bus',
    brief: '08:30. The bus is leaving. Run for it and watch the city move its blood to the Power Grid.',
    hint: 'Press Run and keep the clock at 1 min/s. It is over fast.',
    start: () => newBody(8.5, 0.12),
    goals: [
      { text: 'Get the heart to 150 bpm', done: ({ s }) => s.hr >= 150 },
      { text: 'Breathe more than 30 times a minute', done: ({ s }) => s.rr > 30 },
      { text: 'Rest until the heart is under 90 bpm', done: ({ b, v, s }) => s.hr >= 150 && b.runLeft <= 0 && v.hr < 90 },
    ],
    debrief: ({ s }) => [
      { label: 'Top heart rate', value: `${Math.round(s.hr)} bpm`, note: 'It drops fast when you stop, then slowly settles.' },
      { label: 'Blood pumped', value: `${(s.co / s.restCo).toFixed(1)} times rest`, note: 'Most adults reach 4 to 5 times rest in hard exercise.' },
      { label: 'Blood going to muscle', value: pct(s.muscle), note: `It was ${pct(s.restMuscle)} before the run.` },
      { label: 'Highest lactate', value: `${s.lactate.toFixed(1)} mmol/L`, note: 'In a hard run muscles burn sugar very fast, and lactate builds up. It is a fuel too, not just a waste.' },
    ],
    facts: [
      { text: 'Creatine phosphate, the quickest muscle fuel, is gone after about 15 seconds.', source: 'muscle' },
      { text: 'Your brain gets the same blood supply, about 750 mL a minute, on the sofa and in a sprint.', source: 'flow' },
    ],
  },
  {
    id: 'allnighter',
    title: 'All-nighter',
    brief: '22:00 after a long day. Keep the city awake until 07:00. Coffee is allowed.',
    hint: 'Stay awake. Watch the gap between how awake you feel and how you perform.',
    noRoutine: true,
    // A body that woke at 07:00.
    start: () => ({ ...newBody(22, 0.6), awakeMin: 15 * 60 }),
    goals: [
      { text: 'Stay awake past 02:00', done: ({ b, s }) => !s.slept && b.t - s.startT >= 4 * 60 },
      { text: 'Stay awake until 07:00', done: ({ b, s }) => !s.slept && b.t - s.startT >= 9 * 60 },
    ],
    failed: ({ s }) => (s.slept ? 'You slept, so this mission is over. Try it again to see the full night.' : null),
    debrief: ({ v, s }) => [
      { label: 'Time awake', value: `${Math.round(v.awakeHours)} hours`, note: `Like roughly ${v.bac.toFixed(2)}% blood alcohol for your reactions.` },
      { label: 'Lowest performance', value: pct(s.lowPerform), note: `You felt ${pct(v.feel)} awake at the end.` },
      { label: 'Coffee', value: `${s.coffees} ${s.coffees === 1 ? 'cup' : 'cups'}`, note: s.coffees ? `About ${s.coffees * 95} mg of caffeine. It hid the pressure for a while.` : 'None. You did it the hard way.' },
      { label: 'Sleep pressure', value: pct(v.sleepPressure), note: 'It rose all night. Only sleep brings it down.' },
    ],
    facts: [
      { text: '17 hours awake slows you down like about 0.05% blood alcohol. 24 hours is like about 0.10%.', source: 'awake' },
      { text: 'Sleep pressure falls much faster in sleep than it builds up while you are awake.', source: 'sleepPressure' },
    ],
  },
  {
    id: 'flu',
    title: 'Flu season',
    brief: 'One virus gets past the gates. Watch the invasion, the alarm and the win.',
    hint: 'Catch the flu, then use 1 hr/s. The body eats and sleeps by itself.',
    routine: true,
    start: () => newBody(9),
    goals: [
      { text: 'Catch the flu', done: ({ s }) => s.fluT !== null },
      { text: 'See the virus load reach its peak', done: ({ v, s }) => s.symptomsT !== null && v.virusLog < s.virus.value - 0.1 },
      { text: 'Recover: alarm signals back under 2%', done: ({ v, s }) => s.alarm > SYMPTOMS_AT && v.cytokine < 0.02 },
    ],
    debrief({ s }) {
      const from = s.fluT ?? s.startT;
      return [
        { label: 'You began to feel ill', value: days(from, s.symptomsT ?? from), note: 'Real symptoms start after about 2 days (1 to 4).' },
        { label: 'Virus at its peak', value: days(from, s.virus.t), note: `About ${virusCount(s.virus.value)} per mL.` },
        { label: 'Highest temperature', value: `${s.hottest.toFixed(1)} °C`, note: `Up to ${s.fever.value.toFixed(1)} °C above normal for the hour.` },
        { label: 'Top heart rate', value: `${Math.round(s.hr)} bpm`, note: 'Fever speeds up the heart, even in bed.' },
      ];
    },
    facts: [
      { text: 'You can pass flu on 1 day before you feel ill, and for 5 to 7 days after.', source: 'fluSpread' },
      { text: 'Most people get better in a few days to under 2 weeks.', source: 'fluSymptoms' },
    ],
  },
  {
    id: 'shot',
    title: 'Shot in the arm',
    brief: 'Train the guards first, then let the same virus in. Compare the two fights.',
    hint: 'Get the flu shot, then use 1 day/s. The body eats and sleeps by itself.',
    routine: true,
    start: () => newBody(9),
    goals: [
      { text: 'Get the flu shot', done: ({ b }) => b.vaccinatedAt !== null },
      { text: 'Wait 14 days for the guards to train', done: ({ b }) => b.vaccinatedAt !== null && b.t - b.vaccinatedAt >= 14 * DAY },
      { text: 'Then catch the flu', done: ({ b, s }) => b.vaccinatedAt !== null && s.fluT !== null && s.fluT - b.vaccinatedAt >= 14 * DAY },
      { text: 'See it fizzle for 10 days', done: ({ b, s }) => b.vaccinatedAt !== null && s.fluT !== null && s.fluT - b.vaccinatedAt >= 14 * DAY && b.t - s.fluT >= 10 * DAY },
    ],
    debrief({ s }) {
      const without = peakVirusWithoutShot();
      return [
        { label: 'Peak virus with the shot', value: `${virusCount(s.virus.value)} per mL`, note: 'The trained guards kept it down.' },
        { label: 'Peak virus without it', value: `${virusCount(without)} per mL`, note: `About ${Number((10 ** (without - s.virus.value)).toPrecision(2))} times more, in the same body.` },
        { label: 'Alarm signals', value: pct(s.alarm), note: s.symptomsT === null ? 'Too low to feel ill.' : 'Enough to feel ill for a while.' },
        { label: 'A fair warning', value: 'Real shots leak more', note: 'Vaccinated people can still get flu. The game vaccine works better than a real one.' },
      ];
    },
    facts: [
      { text: 'Antibodies need about 2 weeks after a flu shot to protect you.', source: 'fluShot' },
      { text: 'The second meeting with a germ gets a faster, stronger response. A vaccine is a practice meeting.', source: 'tCells' },
    ],
  },
];
