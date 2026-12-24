import type { Part } from '../figure/figure.ts';
import type { Body } from '../sim/body.ts';
import type { Vitals } from '../sim/vitals.ts';

export interface Organ {
  name: string;
  now(b: Body, v: Vitals): string;
  text: string;
  // Height and distance of the close view, in body units.
  view: [number, number, number];
}

const ml = (x: number) => `${Math.round(x / 10) * 10} mL`;

export const ORGANS: Partial<Record<Part, Organ>> = {
  brain: {
    name: 'Brain',
    now: (b, v) =>
      b.asleep ? 'Asleep, and clearing the tiredness' : `Feels ${Math.round(v.feel * 100)}% awake, reacts at ${Math.round(v.perform * 100)}%`,
    text: 'Tiredness builds up here every hour he is awake. Caffeine hides it. Only sleep clears it.',
    view: [0, 15.3, 11],
  },
  heart: {
    name: 'Heart',
    now: (_, v) => `${Math.round(v.hr)} beats and ${v.co.toFixed(1)} litres a minute`,
    text: 'As big as a fist. At rest it moves all of his blood round about once a minute.',
    view: [0.1, 12.3, 12],
  },
  lungs: {
    name: 'Lungs',
    now: (_, v) => `${Math.round(v.rr)} breaths a minute`,
    text: 'About 480 million tiny air sacs. Here the blood picks up oxygen.',
    view: [0, 12.4, 14],
  },
  airway: { name: 'Windpipe', now: (_, v) => `${Math.round(v.rr)} breaths a minute`, text: 'It splits again and again, down to the air sacs in the lungs.', view: [0, 13, 13] },
  esophagus: { name: 'Gullet', now: () => 'Mouth to stomach', text: 'Its muscles push each swallow down, so he can drink even when he lies flat.', view: [0, 13, 13] },
  stomach: {
    name: 'Stomach',
    now: (b) => `${ml(b.stomach.water + (b.stomach.carb + b.stomach.fat + b.stomach.prot) * 1.5)} inside`,
    text: 'Drinks run through quickly. A meal takes 2 to 4 hours, and fat makes it slower.',
    view: [0.3, 11, 10],
  },
  smallgut: {
    name: 'Small intestine',
    now: (b) => (b.gutCarb > 1 ? `Taking in ${Math.round(b.gutCarb)} g of sugar` : b.si > 1 ? `Working on ${Math.round(b.si)} g of food` : 'Resting'),
    text: 'About 3 metres, folded up. Nearly all of what he eats and drinks passes into his blood here.',
    view: [0, 9.8, 11],
  },
  largegut: { name: 'Large intestine', now: (b) => (b.li > 1 ? `${Math.round(b.li)} g on the slow way out` : 'Empty'), text: 'What is left stays here for 12 to 24 hours, while the last water is taken back.', view: [0, 9.8, 12] },
  liver: {
    name: 'Liver',
    now: (b, v) => (v.bac > 0.002 ? `Clearing alcohol, ${Math.round(v.bac * 1000)} mg/dL left in his blood` : `${Math.round(b.liverGlycogen)} g of sugar in store`),
    text: 'It clears the caffeine and the alcohol, and it keeps sugar for later. Alcohol goes at a steady rate, whatever he does.',
    view: [-0.2, 11.2, 11],
  },
  gallbladder: {
    name: 'Gallbladder',
    now: (b) => (b.stomach.fat > 1 ? 'Sending bile out for the fat' : 'Waiting for fat'),
    text: 'It stores bile from the liver and makes it up to 10 times stronger.',
    view: [-0.3, 10.8, 9],
  },
  pancreas: { name: 'Pancreas', now: (_, v) => `Blood sugar ${Math.round(v.glucose)} mg/dL`, text: 'When blood sugar goes up, it sends out insulin. Then muscle and fat can take the sugar in.', view: [0.1, 10.5, 9] },
  kidneys: { name: 'Kidneys', now: (_, v) => `Making ${v.urineRate.toFixed(1)} mL of urine a minute`, text: 'They filter about 180 litres a day and give 99% of it back.', view: [0, 10.3, 11] },
  bladder: { name: 'Bladder', now: (b) => `${ml(b.bladder)} inside`, text: 'He feels the first urge at about 150 mL. From 300 mL it is hard to hold.', view: [0, 8.6, 10] },
  muscles: { name: 'Muscles', now: (_, v) => `${Math.round(v.shares.muscle * 100)}% of his blood goes here`, text: 'At rest they get about 20% of the blood. In a hard run it is more than two thirds.', view: [0.4, 5.6, 22] },
  arteries: { name: 'Arteries', now: (_, v) => `${v.co.toFixed(1)} litres a minute`, text: 'They carry blood away from the heart. The bright wave is one heartbeat.', view: [0, 12.2, 16] },
  veins: { name: 'Veins', now: (_, v) => `${v.co.toFixed(1)} litres a minute`, text: 'They bring the blood back to the heart.', view: [0, 12.2, 16] },
};
