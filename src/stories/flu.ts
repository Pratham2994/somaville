import type { Figure } from '../figure/figure.ts';
import { createSwarm, within } from '../figure/grains.ts';
import { advance, catchFlu, DAY, newBody } from '../sim/body.ts';
import { vitals, type Vitals } from '../sim/vitals.ts';
import type { Props, Story } from './story.ts';

const HOURS = 8 * 24;
const FEEL_ILL = 0.1;

function infect(shot: boolean): Vitals[] {
  const b = newBody(9);
  if (shot) b.vaccinatedAt = b.t - 14 * DAY;
  catchFlu(b);
  return Array.from({ length: HOURS + 1 }, () => {
    const v = vitals(b);
    advance(b, 60);
    return v;
  });
}
const runs = [infect(false), infect(true)];
// The guess moves in steps of 6 hours, so the answer does too.
const TRUTH = Math.round(runs[0].findIndex((v) => v.cytokine > FEEL_ILL) / 6) * 6;
const PEAK = runs[0].reduce((best, v, h) => (v.virusLog > runs[0][best].virusLog ? h : best), 0);
const TOP = runs[0][PEAK].virusLog;
const HOTTEST = Math.max(...runs[0].map((v) => v.temp));

function viruses(figure: Figure): Props {
  let v = runs[0][0];
  let hidden = true;
  const swarm = createSwarm(figure, { color: 0x5b2a86, radius: 0.085, spiky: true }, (i, goal) => {
    // The first ones sit in the windpipe, the rest in the two lungs, beside the heart.
    if (i < 14) goal.copy(within(i, 2, [-0.08, 12.75, 1.5], [0.14, 13.6, 1.5]));
    else if (i % 2) goal.copy(within(i, 2, [0.78, 11.75, 1.6], [0.98, 12.7, 1.6]));
    else goal.copy(within(i, 2, [-0.95, 11.8, 1.6], [-0.42, 13, 1.6]));
    return !hidden && i < Math.max(1, 100 * Math.max(0, v.virusLog / TOP) ** 2.2) ? 1 : 0;
  });
  return {
    update({ phase, t, choice }, seconds, dt) {
      hidden = phase === 'ask' || phase === 'keep' || phase === 'list';
      v = runs[phase === 'change' ? choice : 0][Math.min(HOURS, Math.round(t / 60))];
      swarm.update(seconds, dt);
      figure.fever(hidden ? 0 : Math.min(1, v.fever / 1.6), dt);
    },
    remove() {
      swarm.remove();
      figure.fever(0, 1);
    },
  };
}

const AIR: { open: string[]; view: [number, number, number, number] } = { open: ['throat', 'chest'], view: [0, 12.9, 17, 0.14] };
const days = (h: number) => (h < 24 ? `${h} hours` : h % 24 === 0 ? `${h / 24} ${h === 24 ? 'day' : 'days'}` : `${Math.floor(h / 24)} d ${h % 24} h`);

export const flu: Story = {
  id: 'flu',
  title: 'The quiet days of flu',
  paper: '#9cc95f',
  ink: '#1c2a08',
  question: 'Someone with flu coughs next to you, and you catch it. When do you start to feel ill?',
  guess: { min: 0, max: 168, step: 6, start: 0, show: (v) => ({ big: days(v), small: 'later' }), ends: ['Right away', '7 days'] },
  cuts: { throat: [0.05, 12.6, 0.05, 14.3, 0.42], chest: [0.05, 11.4, 0.05, 12.7, 1.18] },
  beats: [
    { at: 0, text: 'A few viruses land in your airways. You feel nothing.', paint: ['airway'], ...AIR },
    { at: 10 * 60, text: 'Each one breaks into a cell and makes the cell build more viruses. You still feel fine.', paint: ['airway', 'lungs'], ...AIR, view: [0, 12.5, 13, -0.14] },
    { at: 26 * 60, text: 'Now there are very many. You can already pass it on, and you do not know it.', paint: ['airway', 'lungs'], ...AIR },
    { at: 40 * 60, text: 'Your body sounds the alarm. The heat and the aches come mostly from your own defence, not from the virus.', paint: ['airway', 'lungs'], ...AIR, view: [0, 11.6, 25, -0.12] },
  ],
  end: PEAK * 60,
  answerAt: TRUTH * 60,
  clock: (t) => `${days(Math.round(t / 60))} after the cough`,
  truth: TRUTH,
  answer: (guess) => ({
    title: 'After about 2 days.',
    text: `You said ${days(guess)}. ${Math.abs(guess - 48) <= 12 ? 'Very close.' : guess < 48 ? 'The virus is quiet for longer than that.' : 'It is faster than that.'} For real people it is 1 to 4 days, and they can pass it on 1 day before they feel ill.`,
  }),
  change: {
    button: 'What if I had the flu shot?',
    ask: 'Go back two weeks and get the flu shot. Same virus, same day.',
    scale: { min: 0, max: 1, step: 1, start: 0, show: (v) => ({ big: v ? 'With the shot' : 'No shot', small: '' }), ends: ['', ''] },
    names: ['No shot', 'Flu shot'],
    result: (shot) => ({
      value: shot,
      t: PEAK * 60,
      text: shot
        ? 'Your defence knows this virus already. It never gets going. Real shots leak more than this one, but they help.'
        : `Day 3, the worst of it. A fever of ${HOTTEST.toFixed(1)} °C.`,
    }),
  },
  keep: {
    title: 'You spread flu before you feel it.',
    text: 'And a flu shot is a practice fight. Your body needs about 2 weeks to learn from it, so get it before the season.',
    sources: ['fluSpread', 'fluAlarm', 'fluShot'],
  },
  props: viruses,
};
