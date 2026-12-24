import * as THREE from 'three';
import { chance, createSwarm, GULLET, ride, spot, within } from '../figure/grains.ts';
import type { Figure } from '../figure/figure.ts';
import { advance, drinkCoffee, newBody } from '../sim/body.ts';
import type { Moment, Props, Scale, Story } from './story.ts';

const CUP = 16;
const BED = 23;

const hourName = (h: number) => (h === 12 ? 'noon' : h < 12 ? `${h} am` : `${h - 12} pm`);

// How much of one cup is left after each minute. The hour of the cup does not change it.
const run = (() => {
  const b = newBody();
  drinkCoffee(b);
  const dose = b.caffGut;
  const gut: number[] = [];
  const total: number[] = [];
  for (let m = 0; m <= 16 * 60; m++) {
    gut.push(b.caffGut / dose);
    total.push((b.caffGut + b.caffBlood) / dose);
    advance(b, 1);
  }
  return { gut, total };
})();
const left = (cup: number) => Math.round(run.total[(BED - cup) * 60] * 100);

const SWALLOW = 2.5;
function grains(figure: Figure): Props {
  const plan = Array.from({ length: 100 }, (_, i) => {
    const share = 1 - (i + 0.5) / 100;
    const gone = run.total.findIndex((g) => g <= share);
    return {
      enters: run.gut.findIndex((g) => g <= share),
      gone: gone < 0 ? Infinity : gone,
      sip: chance(i, 1) * SWALLOW * 0.5,
      stomach: within(i, 2, [0.15, 10.75, 1.55], [0.9, 11.2, 1.55]),
      gut: within(i, 5, [-0.65, 8.8, 1.75], [0.75, 10.3, 1.75]),
      liver: within(i, 12, [-0.85, 10.85, 1.8], [0.05, 11.55, 1.8]),
    };
  });
  let moment: Moment = { phase: 'ask', t: 0, choice: 0 };
  let time = 0;
  const swarm = createSwarm(figure, { color: 0x3a1a0c }, (i, goal) => {
    const g = plan[i];
    const { phase, t } = moment;
    if (phase === 'ask' || phase === 'keep' || phase === 'list' || t <= 0) {
      goal.copy(spot(0, 14.72, 1.75));
      return 0;
    }
    if (t < g.sip + SWALLOW * 0.5) GULLET.getPointAt(THREE.MathUtils.clamp((t - g.sip) / (SWALLOW * 0.5), 0, 1), goal);
    else if (t < Math.max(3, g.enters * 0.45)) goal.copy(g.stomach);
    else if (t < Math.max(4, g.enters)) goal.copy(g.gut);
    else if (t < g.gone - 10) ride(goal, i, time);
    else goal.copy(g.liver);
    return t < g.gone ? 1 : 0;
  });
  return {
    update(now, seconds, dt) {
      moment = now;
      time = seconds;
      swarm.update(seconds, dt);
    },
    remove: swarm.remove,
  };
}

const outOf100: Scale = {
  min: 0,
  max: 100,
  step: 1,
  start: 0,
  show: (v) => ({ big: String(v), small: 'of 100 grains' }),
  ends: ['All gone', 'All still there'],
};

export const coffee: Story = {
  id: 'coffee',
  title: 'The 4 pm coffee',
  paper: '#f2b431',
  ink: '#2b1408',
  question: 'You drink a coffee at 4 pm. How much of its caffeine is still in you at 11 pm?',
  guess: outOf100,
  counted: true,
  cuts: {
    throat: [0.05, 12.6, 0.05, 14.3, 0.42],
    belly: [0.05, 9.75, 0.05, 11, 1.18],
    chest: [0.05, 11, 0.05, 12.7, 1.18],
    head: [0, 15.6, 0, 15.6, 0.78],
  },
  beats: [
    {
      at: 0,
      text: 'Down it goes. These 100 grains are all the caffeine in the cup.',
      open: ['throat', 'chest', 'belly'],
      paint: ['esophagus', 'stomach'],
      view: [0, 12.2, 21, -0.18],
    },
    {
      at: 4,
      text: 'Your gut lets the grains through its wall, into your blood.',
      open: ['belly'],
      paint: ['stomach', 'smallgut'],
      view: [0, 10.4, 15, 0.12],
    },
    {
      at: 25,
      text: 'After about 40 minutes, nearly all of it is in your blood. The heart sends it everywhere.',
      open: ['throat', 'chest', 'belly', 'head'],
      paint: ['heart', 'arteries'],
      view: [0, 12.6, 23, -0.12],
    },
    {
      at: 50,
      text: 'In the brain, it takes the seat of your tiredness signal. You feel awake. The tiredness is still there, waiting.',
      open: ['throat', 'head'],
      paint: ['brain', 'arteries'],
      view: [0, 14.9, 13, 0.2],
    },
    {
      at: 90,
      text: 'Your liver clears it, but slowly. Half is gone after about 5 hours.',
      open: ['throat', 'chest', 'belly', 'head'],
      paint: ['liver', 'arteries'],
      view: [0, 12.4, 23, -0.2],
    },
  ],
  end: (BED - CUP) * 60,
  clock(t) {
    const m = Math.round(CUP * 60 + t);
    return `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} pm`;
  },
  truth: left(CUP),
  answer(guess) {
    const real = left(CUP);
    const off = real - guess;
    return {
      title: `${real} of 100 are still there.`,
      text:
        Math.abs(off) <= 6
          ? `You said ${guess}. Very close. You go to bed on more than a third of a cup.`
          : `You said ${guess}. ${off > 0 ? 'It stays longer than that' : 'It leaves faster than that, but not fast'}. You go to bed on more than a third of a cup.`,
    };
  },
  change: {
    button: 'Can I do better?',
    ask: 'Move the cup. Can you go to bed with zero?',
    scale: { min: 7, max: 22, step: 1, start: CUP, show: (h) => ({ big: hourName(h), small: 'coffee' }), ends: ['7 am', '10 pm'] },
    result(cup) {
      const value = left(cup);
      const text =
        cup === 7
          ? `Even a 7 am coffee leaves ${value} grains at 11 pm. You cannot get to zero in one day.`
          : cup <= 12
            ? `${value} grains at 11 pm. Much better.`
            : cup <= 17
              ? `${value} grains at 11 pm.`
              : `${value} grains at 11 pm. Most of the cup goes to bed with you.`;
      return { value, t: (BED - cup) * 60, text };
    },
  },
  keep: {
    title: 'Half a coffee is still there 5 hours later.',
    text: 'For you it may be 2 hours or 9, because bodies differ. In one study, a large dose 6 hours before bed cost people more than an hour of sleep.',
    sources: ['caffeine', 'caffeineRange', 'caffeineSleep'],
  },
  props: grains,
};
