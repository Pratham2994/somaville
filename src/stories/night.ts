import type { Figure } from '../figure/figure.ts';
import { chance, createSwarm } from '../figure/grains.ts';
import { advance, newBody } from '../sim/body.ts';
import { vitals } from '../sim/vitals.ts';
import type { Props, Story } from './story.ts';

const TRUTH = 17;
const LONGEST = 24;
// Tiredness for each hour awake, from a full night of sleep.
const tired: number[] = [];
{
  const b = newBody(7, 0.05);
  for (let h = 0; h <= LONGEST; h++) {
    tired.push(vitals(b).sleepPressure);
    advance(b, 60);
  }
}
const hourNow = (awake: number) => {
  const h = (7 + awake) % 24;
  return h === 0 ? 'midnight' : h === 12 ? 'noon' : h < 12 ? `${h} am` : `${h - 12} pm`;
};

function tiredness(figure: Figure): Props {
  let level = 0;
  const swarm = createSwarm(figure, { color: 0xffd23f, radius: 0.05 }, (i, goal) => {
    // Spread over the front of the brain, on a flattened ball.
    const across = (chance(i, 2) - 0.5) * 1.9;
    const up = (chance(i, 3) - 0.42) * 1.9;
    goal.set(0.6 * Math.sin(across), 15.55 + 0.5 * Math.sin(up), 1.55 - 0.25 * Math.abs(Math.sin(across)));
    return i < level ? 1 : 0;
  });
  return {
    update({ phase, t, choice }, seconds, dt) {
      const awake = phase === 'change' ? choice : t / 60;
      level = phase === 'ask' || phase === 'keep' || phase === 'list' ? 0 : Math.round(tired[Math.min(LONGEST, Math.round(awake))] * 100);
      swarm.update(seconds, dt);
    },
    remove: swarm.remove,
  };
}

const HEAD = { open: ['head'], view: [0, 15.1, 12, 0.18] as [number, number, number, number] };

export const night: Story = {
  id: 'night',
  title: 'The long day',
  paper: '#33509f',
  ink: '#fff3d6',
  question: 'You wake up at 7 am. After how many hours awake do you react like someone who has been drinking?',
  guess: { min: 6, max: 40, step: 1, start: 6, show: (v) => ({ big: String(v), small: 'hours awake' }), ends: ['6 hours', '40 hours'] },
  cuts: { head: [0, 15.6, 0, 15.6, 0.78] },
  beats: [
    { at: 0, text: 'The yellow grains are tiredness. You slept well, so your brain has only a few.', paint: ['brain'], ...HEAD },
    { at: 120, text: 'Every hour awake leaves a few more. Work, rest or play, it makes no difference.', paint: ['brain'], ...HEAD, view: [0, 15.2, 10, -0.16] },
    { at: 600, text: 'By evening there are many. But your body clock pushes back, and it keeps you going.', paint: ['brain'], ...HEAD, view: [0, 14.6, 16, 0.1] },
    { at: 840, text: 'Late at night the clock stops helping. Now you feel them all, and you react more slowly.', paint: ['brain'], ...HEAD, view: [0, 15.2, 10, 0.16] },
  ],
  end: TRUTH * 60,
  clock: (t) => `${hourNow(Math.round(t / 60))}, ${Math.round(t / 60)} h awake`,
  truth: TRUTH,
  answer: (guess) => ({
    title: 'After about 17 hours. That is only midnight.',
    text: `You said ${guess}. ${Math.abs(guess - TRUTH) <= 2 ? 'Very close.' : guess > TRUTH ? 'It comes sooner than that.' : 'You have a little longer than that.'} Your reactions are then like those of someone with 0.05% alcohol in their blood.`,
  }),
  change: {
    button: 'Let me stay up longer',
    ask: 'Stay up longer. When would you stop driving?',
    scale: { min: 1, max: LONGEST, step: 1, start: TRUTH, show: (h) => ({ big: hourNow(h), small: `${h} h awake` }), ends: ['8 am', '7 am, next day'] },
    result(h) {
      const text =
        h < 14 ? 'You are fine. The tiredness is still low.' : h < TRUTH ? 'It builds up. Time to think about bed.' : h < LONGEST ? 'You react like someone with 0.05% alcohol in their blood, and it gets worse from here.' : 'Now it is like about 0.10%. You would not let a friend drive like this.';
      return { value: h, t: h * 60, text };
    },
  },
  keep: {
    title: 'Awake since 7? At midnight you drive like someone who has been drinking.',
    text: 'Coffee hides the feeling, but the tiredness stays. Only sleep clears it, and it clears much faster than it built up.',
    sources: ['awake', 'sleepPressure'],
  },
  props: tiredness,
};
