import { Color } from 'three';
import { BEER_G, advance, catchFlu, eat, goToSleep, hourOfDay, newBody, startRun, useRestroom, wake, type Body } from '../sim/body.ts';
import { vitals, type Vitals } from '../sim/vitals.ts';

// look is the colour of the stream from the cup. dye and strength are how the liquid takes light away:
// a dark, strong drink still colours a stomach full of water, and water hardly colours anything.
export const DRINKS = {
  water: { look: 0xbfe3f2, dye: 0xeaf6fb, strength: 0.07, caffeine: 0, sugar: 0, alcohol: 0 },
  coffee: { look: 0x3a2014, dye: 0x241208, strength: 2.6, caffeine: 95, sugar: 0, alcohol: 0 },
  juice: { look: 0xf0a02c, dye: 0xf0860c, strength: 1.5, caffeine: 0, sugar: 26, alcohol: 0 },
  // 240 mL of 5% beer carries 9.5 g of alcohol. Beer is clearer than juice, so it dyes less.
  beer: { look: 0xe2a829, dye: 0xd79412, strength: 0.95, caffeine: 0, sugar: 0, alcohol: BEER_G },
} as const;
export type Drink = keyof typeof DRINKS;

const CUP_ML = 240;
const POUR_ML = 85;
// He stops here. Water leaves the stomach fast, so a higher limit can never be reached.
const FULL_ML = 1200;
// The bladder holds no more than this.
const WET_ML = 640;
// The shorts dry out over this many body minutes.
const DRY_MIN = 120;
const MEMORY = 3 * 1440;

type Stuff = Drink | 'food';
const FOOD = { dye: 0x97673a, strength: 1.1 };
const STUFF = [...(Object.keys(DRINKS) as Drink[]), 'food'] as Stuff[];

// How much light each thing takes out of each colour, per part of the mixture.
const DENSITY: Record<Stuff, [number, number, number]> = Object.fromEntries(
  STUFF.map((k) => {
    const { dye, strength } = k === 'food' ? FOOD : DRINKS[k];
    const c = new Color(dye);
    return [k, [c.r, c.g, c.b].map((x) => -Math.log(Math.max(x, 2e-3)) * strength)];
  }),
) as Record<Stuff, [number, number, number]>;

type Mix = Record<Stuff, number>;
interface Moment {
  body: Body;
  mix: Mix;
  // How wet the shorts are, 0 to 1.
  stain: number;
}

export interface News {
  id: string;
  text: string;
}

interface Event {
  id: string;
  when(b: Body, v: Vitals): boolean;
  // It can be told again once this is true.
  again(b: Body, v: Vitals): boolean;
  text: string;
  // Worth telling even while days fly by.
  slow?: boolean;
}

const EVENTS: Event[] = [
  { id: 'caffeine', when: (b) => b.caffBlood > 6, again: (b) => b.caffBlood < 2, text: 'The caffeine passes into his blood. His heart sends it everywhere.' },
  { id: 'awake', when: (b) => b.caffBlood > 60, again: (b) => b.caffBlood < 30, text: 'In the brain, caffeine blocks the tiredness signal. He feels awake, but the tiredness is still there.' },
  { id: 'jitter', when: (b) => b.caffBlood > 280, again: (b) => b.caffBlood < 200, text: 'That is more than three cups at once. It will keep his tiredness hidden into the evening.' },
  { id: 'half', when: (b) => b.caffBlood < 40 && b.caffBlood > 35 && b.caffGut < 1, again: (b) => b.caffBlood > 80, text: 'Hours later, much of the coffee is still in him. Half of it goes about every 5 hours.' },
  { id: 'alcohol', when: (_, v) => v.bac > 0.004, again: (_, v) => v.bac < 0.001, text: 'The alcohol passes into his blood. It spreads through all the water in his body.' },
  {
    id: 'steady',
    when: (_, v) => v.bac > 0.025,
    again: (_, v) => v.bac < 0.005,
    text: 'The liver clears the alcohol at a steady rate. Nothing he takes makes it go faster.',
    slow: true,
  },
  { id: 'sugar', when: (_, v) => v.glucose > 112, again: (_, v) => v.glucose < 95, text: 'Sugar rushes into his blood. The pancreas answers with insulin, so muscle and fat take it in.' },
  { id: 'water', when: (b) => b.waterExcess > 550, again: (b) => b.waterExcess < 100, text: 'More water than he needs. The kidneys send it straight on to the bladder.' },
  { id: 'urge', when: (b) => b.bladder > 300, again: (b) => b.bladder < 100, text: 'His bladder is past 300 mL. He really has to go.' },
  { id: 'run', when: (b) => b.hr > 140, again: (b) => b.hr < 95, text: 'His heart now pumps three to four times as much. Most of the extra blood goes to the muscles.' },
  { id: 'tired', when: (b) => !b.asleep && b.sleepPressure > 0.62, again: (b) => b.sleepPressure < 0.4, text: 'He has been awake for a long time. Only sleep clears this.' },
  { id: 'land', when: (b) => b.flu !== null, again: (b) => b.flu === null, text: 'A few viruses land in his airways. He feels nothing yet. Let some days pass.', slow: true },
  { id: 'many', when: (_, v) => v.virusLog > 3.6 && v.cytokine < 0.1, again: (b) => b.flu === null, text: 'The viruses multiply in his cells. He can already pass them on, and he does not know it.', slow: true },
  { id: 'ill', when: (_, v) => v.cytokine > 0.12, again: (b) => b.flu === null, text: 'Now he feels ill. The heat and the aches come mostly from his own defence, not from the virus.', slow: true },
  { id: 'better', when: (b, v) => b.flu !== null && v.cytokine < 0.04 && b.t - b.fluStart > 3 * 1440, again: (b) => b.flu === null, text: 'The fever is over and he feels better. The last of the virus takes some days more.', slow: true },
  // The body keeps the memory only once the virus is gone, so this is told the minute that happens.
  { id: 'well', when: (b) => b.flu === null && b.lastFluEnd !== null, again: (b) => b.flu !== null, text: 'The last virus is gone. His defence knows it now, so the next one will be milder.', slow: true },
  { id: 'badsleep', when: (b) => b.asleep && b.caffBlood > 45, again: (b) => !b.asleep, text: 'He sleeps, but with caffeine in his brain. The tiredness clears more slowly.' },
];

const WET: News = { id: 'wet', text: 'He could not hold it any longer. His bladder is empty now.' };

const solids = ({ stomach: s }: Body) => s.carb + s.fat + s.prot;

export function createLife() {
  let now: Moment = { body: newBody(9, 0.2), mix: { water: 0, coffee: 0, juice: 0, beer: 0, food: 0 }, stain: 0 };
  let past: Moment[] = [];
  const told = new Set<string>();
  const shade = new Color();
  let outflow = 0;
  let spilled = false;

  const volume = () => now.body.stomach.water + solids(now.body) * 1.5;
  const rouse = () => now.body.asleep && wake(now.body);

  // When days fly by he looks after himself: three meals, the restroom, and sleep from 11 pm to 7 am.
  function manage(before: number) {
    const { body } = now;
    const passed = (h: number) => Math.floor((before / 60 - h) / 24) < Math.floor((body.t / 60 - h) / 24);
    if (passed(23) && !body.asleep) goToSleep(body);
    if (passed(7)) rouse();
    // He gets up in the night when he has to.
    if (body.asleep) {
      if (body.bladder > 450) useRestroom(body);
      return;
    }
    if (passed(8) || passed(13) || passed(19)) serve();
    if (body.bladder > 320) useRestroom(body);
  }
  function serve(): boolean {
    if (volume() + 500 > FULL_ML) return false;
    const before = volume();
    eat(now.body, 'balanced');
    now.mix.food += volume() - before;
    return true;
  }

  // One piece of news at a time. The rest stay true and come in the next frames.
  function events(alone: boolean): News | null {
    if (spilled) {
      spilled = false;
      return WET;
    }
    const v = vitals(now.body);
    for (const e of EVENTS) {
      if (told.has(e.id)) {
        if (e.again(now.body, v)) told.delete(e.id);
        continue;
      }
      if (!e.when(now.body, v)) continue;
      told.add(e.id);
      if (e.slow || !alone) return { id: e.id, text: e.text };
    }
    return null;
  }

  return {
    get body() {
      return now.body;
    },
    // How full the stomach is, 0 to 1.
    fill: () => Math.min(1, volume() / FULL_ML),
    // What is in the stomach, in mL of each thing.
    mix: () => now.mix as Readonly<Mix>,
    // The colour of the liquid in him. Each thing takes light away, so one coffee still darkens a stomach of water.
    tint(): Color {
      let total = 0;
      for (const k of STUFF) total += now.mix[k];
      if (total < 1) return shade.setRGB(1, 1, 1);
      const d = [0, 0, 0];
      for (const k of STUFF) for (let c = 0; c < 3; c++) d[c] += (DENSITY[k][c] * now.mix[k]) / total;
      return shade.setRGB(Math.exp(-d[0]), Math.exp(-d[1]), Math.exp(-d[2]));
    },
    // 0 to 1: how much liquid the stomach has just passed on to the gut.
    outflow: () => outflow,
    // 0 to 1: how wet the front of his shorts is.
    stain: () => now.stain,
    // Returns false when no more goes in.
    pour(drink: Drink, seconds: number): boolean {
      if (volume() >= FULL_ML) return false;
      rouse();
      const ml = POUR_ML * seconds;
      const { caffeine, sugar, alcohol } = DRINKS[drink];
      now.body.stomach.water += ml;
      now.body.stomach.carb += (sugar * ml) / CUP_ML;
      now.body.caffGut += (caffeine * ml) / CUP_ML;
      now.body.etohStomach += (alcohol * ml) / CUP_ML;
      now.mix[drink] += ml;
      return true;
    },
    meal(): boolean {
      rouse();
      return serve();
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
    flu: () => catchFlu(now.body),
    // True while what caused this line is still the case, so a stale line can go.
    holds(id: string): boolean {
      if (id === WET.id) return now.stain > 0.4;
      const e = EVENTS.find((x) => x.id === id);
      return !e || e.when(now.body, vitals(now.body));
    },
    live(minutes: number, alone = false): News | null {
      let left = minutes;
      while (left > 0) {
        const chunk = Math.min(1, left);
        if (past.length === 0 || now.body.t - past[past.length - 1].body.t >= 1) {
          past.push(structuredClone(now));
          if (past.length > MEMORY) past = past.slice(MEMORY / 10);
        }
        const before = volume();
        const from = now.body.t;
        advance(now.body, chunk);
        const share = before > 0.5 ? volume() / before : 0;
        for (const k of STUFF) now.mix[k] *= share;
        outflow += (Math.min(1, (before - volume()) / chunk / 14) - outflow) * Math.min(1, chunk * 0.6);
        now.stain = Math.max(0, now.stain - chunk / DRY_MIN);
        if (alone) manage(from);
        if (now.body.bladder >= WET_ML) {
          useRestroom(now.body);
          now.stain = 1;
          spilled = true;
        }
        left -= chunk;
      }
      return events(alone);
    },
    // Goes back by about this many minutes. Returns false at the beginning.
    rewind(minutes: number): boolean {
      const goal = now.body.t - minutes;
      while (past.length > 0 && now.body.t > goal) now = past.pop()!;
      told.clear();
      spilled = false;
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
