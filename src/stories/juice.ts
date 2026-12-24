import type { Figure } from '../figure/figure.ts';
import { createSwarm, GULLET, ride, within } from '../figure/grains.ts';
import { advance, newBody } from '../sim/body.ts';
import type { Props, Story } from './story.ts';

const NORMAL = 100;
const LONG = 330;
const SUGAR = 60;
// The same sugar on every plate, so only the fat and protein differ.
const PLATES = [
  { name: 'Toast and juice', fat: 4, prot: 6, note: 'High and short.' },
  { name: 'Add cheese and egg', fat: 25, prot: 20, note: 'The fat slows the stomach. The top is lower, but it lasts longer.' },
  { name: 'Add a big fry-up', fat: 60, prot: 40, note: 'The same sugar, but it leaves the stomach so slowly that the top is low and long.' },
];

function digest({ fat, prot }: (typeof PLATES)[number]) {
  const b = newBody(8, 0.1);
  b.stomach = { carb: SUGAR, fat, prot, water: 250 };
  const stomach: number[] = [];
  const gut: number[] = [];
  const blood: number[] = [];
  for (let m = 0; m <= LONG; m++) {
    stomach.push(b.stomach.carb / SUGAR);
    gut.push(b.gutCarb / SUGAR);
    blood.push(b.glucose);
    advance(b, 1);
  }
  const top = blood.indexOf(Math.max(...blood));
  return { stomach, gut, blood, top, back: blood.findIndex((g, m) => m > top && g < NORMAL) };
}
const runs = PLATES.map(digest);
const TRUTH = Math.round(runs[0].back / 5) * 5;
const span = (m: number) => {
  const h = Math.floor(m / 60);
  const rest = Math.round(m % 60);
  return h === 0 ? `${rest} min` : rest === 0 ? `${h} h` : `${h} h ${rest} min`;
};

function sugar(figure: Figure): Props {
  let run = runs[0];
  let t = 0;
  let time = 0;
  let hidden = true;
  const swarm = createSwarm(figure, { color: 0xffffff, radius: 0.07 }, (i, goal) => {
    const rank = (i + 0.5) / 100;
    const waiting = run.stomach[t];
    const inGut = run.gut[t];
    if (t < 3 && !hidden) GULLET.getPointAt(Math.min(1, Math.max(0, t / 3 - rank * 0.4)), goal);
    else if (rank > 1 - waiting) {
      goal.copy(within(i, 2, [0.15, 10.75, 1.55], [0.9, 11.2, 1.55]));
      // While the stomach is lifted out, its sugar goes with it.
      if (!figure.parts.stomach.visible) return 0;
    }
    else if (rank > 1 - waiting - inGut) goal.copy(within(i, 5, [-0.65, 8.8, 1.75], [0.75, 10.3, 1.75]));
    // The blood holds more grains the higher its sugar is. The rest has gone into the cells.
    else if (rank > 1 - waiting - inGut - Math.max(0, run.blood[t] - 88) / 90) ride(goal, i, time);
    else {
      goal.copy(within(i, 12, [-0.85, 10.85, 1.8], [0.05, 11.55, 1.8]));
      return 0;
    }
    return hidden ? 0 : 1;
  });
  return {
    update({ phase, t: minute, choice }, seconds, dt) {
      hidden = phase === 'ask' || phase === 'keep' || phase === 'list';
      run = runs[phase === 'change' ? choice : 0];
      t = Math.min(LONG, Math.round(minute));
      time = seconds;
      swarm.update(seconds, dt);
    },
    remove: swarm.remove,
  };
}

export const juice: Story = {
  id: 'juice',
  title: 'The sugar rush',
  paper: '#f492ad',
  ink: '#3d0a1e',
  question: 'You have toast and juice. How long until your blood sugar is back to normal?',
  guess: { min: 0, max: 360, step: 5, start: 0, show: (v) => ({ big: span(v), small: '' }), ends: ['Right away', '6 hours'] },
  cuts: {
    throat: [0.05, 12.6, 0.05, 14.3, 0.42],
    belly: [0.05, 9.75, 0.05, 11, 1.18],
    chest: [0.05, 11, 0.05, 12.7, 1.18],
    head: [0, 15.6, 0, 15.6, 0.78],
  },
  beats: [
    { at: 0, text: 'Down it goes. The white grains are the sugar in your breakfast.', open: ['throat', 'chest', 'belly'], paint: ['esophagus', 'stomach'], view: [0, 12.2, 21, -0.18] },
    { at: 8, text: 'There is little fat in it, so the stomach lets it go quickly. The gut passes the sugar into your blood.', open: ['belly'], paint: ['stomach', 'smallgut'], view: [0, 10.4, 15, 0.12] },
    { at: 30, text: 'Here is the top of the rush. The pancreas, behind your stomach, has noticed. It sends out insulin.', open: ['belly', 'chest'], paint: ['pancreas'], lift: ['stomach', 'largegut', 'liver', 'gallbladder'], view: [0, 10.8, 14, -0.1] },
    { at: 60, text: 'Insulin tells your muscles, fat and liver to take the sugar in. Slowly, the blood clears.', open: ['throat', 'chest', 'belly', 'head'], paint: ['liver', 'heart', 'arteries'], view: [0, 12.4, 23, -0.2] },
  ],
  end: TRUTH,
  clock: (t) => `${span(t)} after breakfast`,
  truth: TRUTH,
  answer: (guess) => ({
    title: `About ${span(TRUTH)}.`,
    text: `You said ${span(guess)}. ${Math.abs(guess - TRUTH) <= 20 ? 'Very close.' : guess < TRUTH ? 'The rush is quick to start and slow to end.' : 'A healthy body is faster than that.'} In studies, healthy people take 2 to 3 hours.`,
  }),
  change: {
    button: 'What if I add fat?',
    ask: 'Same toast, same juice. Now add fat. What happens to the sugar?',
    scale: { min: 0, max: 2, step: 1, start: 0, show: (v) => ({ big: PLATES[v].name, small: '' }), ends: ['', ''] },
    names: PLATES.map((p) => p.name),
    result(i) {
      return { value: runs[i].back, t: 90, text: `Here you are after 90 minutes. Back to normal after ${span(Math.round(runs[i].back / 5) * 5)}. ${PLATES[i].note}` };
    },
  },
  keep: {
    title: 'Fat slows your stomach. The same sugar then makes a lower, longer rush.',
    text: 'Fatty food can stay in the stomach for 6 hours or more. This is a healthy body. With diabetes it works differently.',
    sources: ['fatMeal', 'stomach', 'glucoseA'],
  },
  props: sugar,
};
