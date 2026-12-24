import type { Figure } from '../figure/figure.ts';
import { createSwarm, LOOPS, ride } from '../figure/grains.ts';
import { advance, newBody, startRun } from '../sim/body.ts';
import { vitals, type Vitals } from '../sim/vitals.ts';
import type { Props, Story } from './story.ts';

const REST = 1;
const RUN = 5;
const STEP = 0.05;
const END = REST + RUN;

const run: Vitals[] = [];
{
  const b = newBody(8.5, 0.12);
  for (let t = 0; t <= END + STEP / 2; t += STEP) {
    if (b.runLeft <= 0 && t >= REST - STEP / 2) startRun(b, RUN + 1);
    run.push(vitals(b));
    advance(b, STEP);
  }
}
const at = (t: number) => run[Math.min(run.length - 1, Math.round(t / STEP))];

function atEffort(percent: number): Vitals {
  const b = newBody(8.5, 0.12);
  b.exertion = percent / 100;
  b.hr = 72 + 1.18 * percent;
  return vitals(b);
}
const toMuscle = (v: Vitals) => Math.round(v.shares.muscle * 100);
const TRUTH = toMuscle(run[run.length - 1]);

function drops(figure: Figure): Props {
  let v = run[0];
  let time = 0;
  let hidden = true;
  // The flow gets faster, so the way travelled is added up. Speed times time would make the drops jump.
  const swarm = createSwarm(figure, { color: 0xc3141f, radius: 0.075, throughSkin: true }, (i, goal) => {
    const rank = ((i * 61) % 100) + 0.5;
    const muscle = v.shares.muscle * 100;
    const brain = muscle + v.shares.brain * 100;
    ride(goal, i, time, rank < muscle ? LOOPS.legs : rank < brain ? LOOPS.brain : LOOPS.belly);
    return hidden ? 0 : 1;
  });
  return {
    update({ phase, t, choice }, seconds, dt) {
      hidden = phase === 'ask' || phase === 'keep' || phase === 'list';
      v = phase === 'change' ? atEffort(choice) : at(t);
      time += dt * (v.co / 5.2) ** 0.8;
      swarm.update(seconds, dt);
      figure.flush(hidden ? 0 : Math.max(0, (v.shares.muscle - 0.2) / 0.5), dt);
    },
    remove() {
      swarm.remove();
      figure.flush(0, 1);
    },
  };
}

export const bus: Story = {
  id: 'bus',
  title: 'The run for the bus',
  paper: '#86c5e8',
  ink: '#0c2436',
  question: 'You sprint for the bus. Of every 100 drops of blood, how many go to your muscles?',
  guess: { min: 0, max: 100, step: 1, start: 0, show: (v) => ({ big: String(v), small: 'of 100 drops' }), ends: ['None', 'All of it'] },
  counted: true,
  cuts: {
    chest: [0.05, 11, 0.05, 12.7, 1.18],
    belly: [0.05, 9.75, 0.05, 11, 1.18],
    throat: [0.05, 12.6, 0.05, 14.3, 0.42],
    head: [0, 15.6, 0, 15.6, 0.78],
  },
  beats: [
    { at: 0, text: 'You stand still. Your blood is shared out. The muscles get only 20 drops of 100.', open: ['throat', 'chest', 'belly', 'head'], paint: ['heart', 'brain', 'smallgut', 'kidneys'], view: [0, 8.2, 41, -0.16] },
    { at: REST, text: 'Run! Your muscles call for oxygen. The heart beats faster and sends out much more blood.', open: ['chest'], paint: ['heart'], view: [0, 11.4, 22, 0.14] },
    { at: REST + 1, text: 'Look at the legs. Most of the extra blood goes to your muscles. Your gut gets a smaller share, because digesting can wait.', open: ['belly', 'chest'], paint: ['smallgut', 'largegut', 'kidneys', 'stomach'], view: [0, 8, 27, -0.12] },
    { at: REST + 3, text: 'Your brain has fewer of the 100 drops now. But the heart pumps 4 times more, so the brain gets the same amount as before.', open: ['head', 'throat', 'chest'], paint: ['brain', 'heart'], view: [0, 8.2, 41, 0.14] },
  ],
  end: END,
  clock: (t) => `${Math.round(at(t).hr)} heartbeats a minute`,
  truth: TRUTH,
  answer: (guess) => ({
    title: `${TRUTH} of 100 go to your muscles.`,
    text: `You said ${guess}. ${Math.abs(TRUTH - guess) <= 6 ? 'Very close.' : guess < TRUTH ? 'It is more than that.' : 'Not quite that much.'} At rest it is 20. And the heart now pumps about 4 times as much blood in total.`,
  }),
  change: {
    button: 'Let me try another speed',
    ask: 'Change how hard you go. Watch where the drops move.',
    scale: { min: 0, max: 100, step: 5, start: 85, show: (v) => ({ big: v === 0 ? 'Rest' : v < 40 ? 'Walk' : v < 70 ? 'Jog' : v < 95 ? 'Run' : 'All out', small: '' }), ends: ['Rest', 'All out'] },
    result(effort) {
      const v = atEffort(effort);
      return { value: toMuscle(v), t: 0, text: `${toMuscle(v)} drops of 100 go to the muscles, and ${Math.round((v.shares.gi + v.shares.kidney) * 100)} to the gut and kidneys.` };
    },
  },
  keep: {
    title: 'When you run, your heart pumps 4 times more, and your muscles get most of the extra.',
    text: 'Your gut waits for its share until you rest. Your brain gets about 750 mL a minute the whole time.',
    sources: ['flow', 'cardiac'],
  },
  props: drops,
};
