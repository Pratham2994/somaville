import { advance, eat, goToSleep, hourOfDay, newBody, startRun, useRestroom, wake, type Body } from '../sim/body.ts';
import { vitals, type Vitals } from '../sim/vitals.ts';

export const DRINKS = {
  water: { color: 0x8fcbe6, caffeine: 0, sugar: 0 },
  coffee: { color: 0x4a2a18, caffeine: 95, sugar: 0 },
  juice: { color: 0xf39a2c, caffeine: 0, sugar: 26 },
} as const;
export type Drink = keyof typeof DRINKS;

const CUP_ML = 240;
const POUR_ML = 85;
const FULL_ML = 1500;
const FOOD_COLOR = 0x9a6a3c;
const MEMORY = 3 * 1440;

type Mix = Record<Drink | 'food', number>;
interface Moment {
  body: Body;
  mix: Mix;
}

interface Event {
  id: string;
  when(b: Body, v: Vitals): boolean;
  // It can be told again once this is true.
  again(b: Body, v: Vitals): boolean;
  text: string;
}

const EVENTS: Event[] = [
  { id: 'caffeine', when: (b) => b.caffBlood > 6, again: (b) => b.caffBlood < 2, text: 'The caffeine passes into his blood. His heart sends it everywhere.' },
  { id: 'awake', when: (b) => b.caffBlood > 60, again: (b) => b.caffBlood < 30, text: 'In the brain, caffeine blocks the tiredness signal. He feels awake, but the tiredness is still there.' },
  { id: 'jitter', when: (b) => b.caffBlood > 280, again: (b) => b.caffBlood < 200, text: 'That is more than three cups at once. He will sleep badly tonight.' },
  { id: 'half', when: (b) => b.caffBlood < 40 && b.caffBlood > 35 && b.caffGut < 1, again: (b) => b.caffBlood > 80, text: 'Hours later, much of the coffee is still in him. Half of it goes about every 5 hours.' },
  { id: 'sugar', when: (_, v) => v.glucose > 112, again: (_, v) => v.glucose < 95, text: 'Sugar rushes into his blood. The pancreas answers with insulin, so muscles and liver take it in.' },
  { id: 'water', when: (b) => b.waterExcess > 550, again: (b) => b.waterExcess < 100, text: 'More water than he needs. The kidneys send it straight on to the bladder.' },
  { id: 'urge', when: (b) => b.bladder > 300, again: (b) => b.bladder < 100, text: 'His bladder is past 300 mL. He really has to go.' },
  { id: 'run', when: (b) => b.hr > 140, again: (b) => b.hr < 95, text: 'His heart now pumps about four times as much. Most of the extra blood goes to the muscles.' },
  { id: 'tired', when: (b) => !b.asleep && b.sleepPressure > 0.62, again: (b) => b.sleepPressure < 0.4, text: 'He has been awake for a long time. Only sleep clears this.' },
  { id: 'badsleep', when: (b) => b.asleep && b.caffBlood > 45, again: (b) => !b.asleep, text: 'He sleeps, but with caffeine in his brain. The tiredness clears more slowly.' },
];

const solids = ({ stomach: s }: Body) => s.carb + s.fat + s.prot;

export function createLife() {
  let now: Moment = { body: newBody(9, 0.2), mix: { water: 0, coffee: 0, juice: 0, food: 0 } };
  let past: Moment[] = [];
  const told = new Set<string>();
  let outflow = 0;

  const volume = () => now.body.stomach.water + solids(now.body) * 1.5;
  const rouse = () => now.body.asleep && wake(now.body);

  function events(): string | null {
    const v = vitals(now.body);
    let text: string | null = null;
    for (const e of EVENTS) {
      if (told.has(e.id)) {
        if (e.again(now.body, v)) told.delete(e.id);
      } else if (e.when(now.body, v)) {
        told.add(e.id);
        text ??= e.text;
      }
    }
    return text;
  }

  return {
    get body() {
      return now.body;
    },
    // How full the stomach is, 0 to 1, and the colour of what is in it.
    fill: () => Math.min(1, volume() / FULL_ML),
    blend(): [number, number][] {
      return [...(Object.keys(DRINKS) as Drink[]).map((d): [number, number] => [DRINKS[d].color, now.mix[d]]), [FOOD_COLOR, now.mix.food]];
    },
    // 0 to 1: how much liquid the stomach has just passed on to the gut.
    outflow: () => outflow,
    // Returns false when no more goes in.
    pour(drink: Drink, seconds: number): boolean {
      if (volume() >= FULL_ML) return false;
      rouse();
      const ml = POUR_ML * seconds;
      const { caffeine, sugar } = DRINKS[drink];
      now.body.stomach.water += ml;
      now.body.stomach.carb += (sugar * ml) / CUP_ML;
      now.body.caffGut += (caffeine * ml) / CUP_ML;
      now.mix[drink] += ml;
      return true;
    },
    meal(): boolean {
      if (volume() + 500 > FULL_ML) return false;
      rouse();
      const before = volume();
      eat(now.body, 'balanced');
      now.mix.food += volume() - before;
      return true;
    },
    run() {
      rouse();
      if (now.body.runLeft > 0) now.body.runLeft = 0;
      else startRun(now.body, 12);
    },
    sleep() {
      if (now.body.asleep) wake(now.body);
      else goToSleep(now.body);
    },
    restroom: () => useRestroom(now.body),
    live(minutes: number): string | null {
      let left = minutes;
      while (left > 0) {
        const chunk = Math.min(1, left);
        if (past.length === 0 || now.body.t - past[past.length - 1].body.t >= 1) {
          past.push(structuredClone(now));
          if (past.length > MEMORY) past = past.slice(MEMORY / 10);
        }
        const before = volume();
        advance(now.body, chunk);
        const share = before > 0.5 ? volume() / before : 0;
        for (const k of Object.keys(now.mix) as (keyof Mix)[]) now.mix[k] *= share;
        outflow += (Math.min(1, (before - volume()) / chunk / 14) - outflow) * Math.min(1, chunk * 0.6);
        left -= chunk;
      }
      return events();
    },
    // Goes back by about this many minutes. Returns false at the beginning.
    rewind(minutes: number): boolean {
      const goal = now.body.t - minutes;
      while (past.length > 0 && now.body.t > goal) now = past.pop()!;
      told.clear();
      const v = vitals(now.body);
      for (const e of EVENTS) if (e.when(now.body, v)) told.add(e.id);
      return past.length > 0;
    },
    clock() {
      const m = Math.floor(hourOfDay(now.body.t) * 60 + 1e-6);
      const h = Math.floor(m / 60);
      return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
    },
  };
}
export type Life = ReturnType<typeof createLife>;
