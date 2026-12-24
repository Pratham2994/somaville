import type { Vitals } from '../sim/vitals.ts';
import type { OrganId } from '../world/layout.ts';
import type { Fact } from './sources.ts';

export interface Readout {
  label: string;
  value: string;
  unit?: string;
  tip?: string;
}

export interface Organ {
  cityName: string;
  realName: string;
  inCity: string;
  inLife: string;
  facts: Fact[];
  simplified: string;
  readouts(v: Vitals): Readout[];
}

export const TIPS = {
  tired: 'Adenosine builds up while you are awake. Sleep clears it.',
  alarm: 'How loud the signals are that your white cells send when they fight a germ. They cause much of the fever and ache.',
  mgdl: 'mg/dL means milligrams of sugar in a decilitre (100 mL) of blood.',
};

const pct = (x: number) => String(Math.round(x * 100));

export const virusCount = (log: number) => {
  if (log < 0) return 'under 1';
  const n = 10 ** log;
  return (n < 100 ? Math.round(n) : Number(n.toPrecision(2))).toLocaleString('en-US');
};

export const ORGANS: Record<OrganId, Organ> = {
  brain: {
    cityName: 'Control Tower',
    realName: 'Brain',
    inCity: 'The tower watches the whole city and sends the orders. Its lights dim as tiredness builds up.',
    inLife: 'Your brain reads signals from the body and decides what to do. While you are awake, a chemical called adenosine builds up and makes you sleepy. Caffeine sits in the same sockets and blocks that signal for a while.',
    facts: [
      { text: 'Your brain has about 86 billion nerve cells, and about as many other cells.', source: 'neurons' },
      { text: 'At rest the brain gets about 13% of your blood. In hard exercise its supply in mL per minute stays the same.', source: 'flow' },
      { text: 'In mice, sleep speeds up the clearing of waste from the brain.', source: 'brainWaste' },
      { text: 'Room light before bed made melatonin, the night signal, start later in 99% of people tested.', source: 'light' },
    ],
    simplified: 'One number stands for alertness here. A real brain has many kinds of attention, and people react to caffeine and lost sleep very differently.',
    readouts: (v) => [
      { label: 'Feels awake', value: pct(v.feel), unit: '%' },
      { label: 'Actually performing', value: pct(v.perform), unit: '%' },
      { label: 'Tiredness built up', value: pct(v.sleepPressure), unit: '%', tip: TIPS.tired },
      { label: 'Tiredness signal blocked', value: pct(v.block), unit: '%' },
    ],
  },
  lungs: {
    cityName: 'Air Terminal',
    realName: 'Lungs',
    inCity: 'Oxygen arrives here and boards the red cells. Used air, full of carbon dioxide, leaves on the same trip.',
    inLife: 'Each breath fills millions of tiny air sacs called alveoli. Oxygen crosses their thin walls into the blood. You breathe faster in a run mainly to get rid of the extra carbon dioxide.',
    facts: [
      { text: 'Your lungs hold about 480 million tiny air sacs.', source: 'alveoli' },
      { text: 'An adult at rest breathes 12 to 18 times a minute.', source: 'breathing' },
      { text: 'Spread flat, the air sacs would cover about 100 to 140 square metres. Estimates vary.', source: 'alveoli' },
    ],
    simplified: 'The game tracks how often you breathe, not how deep each breath is.',
    readouts: (v) => [
      { label: 'Breathing', value: v.rr.toFixed(0), unit: 'per min' },
      { label: 'Oxygen in blood', value: v.spo2.toFixed(0), unit: '%' },
    ],
  },
  heart: {
    cityName: 'Pump Station',
    realName: 'Heart',
    inCity: 'Two pumps work side by side. One sends blood on the short loop to the lungs, the other sends it round the whole city.',
    inLife: 'Your heart is a muscle about the size of your fist. When muscles need more oxygen it beats faster and pushes more blood with each beat.',
    facts: [
      { text: 'In hard exercise the heart pumps 4 to 5 times more blood than at rest. In top athletes it is 7 to 8 times.', source: 'cardiac' },
      { text: 'The left side has a much thicker wall than the right, because it pushes blood round the long loop.', source: 'heart' },
      { text: 'At rest, one trip round the body takes about a minute.', source: 'cardiac' },
      { text: 'At a resting pace, your heart moves about 7,500 litres of blood in a day (worked out from 5 litres a minute).', source: 'cardiac' },
    ],
    simplified: 'This is one average adult. Your own resting and top heart rates depend on age, fitness and genes.',
    readouts: (v) => [
      { label: 'Heart rate', value: v.hr.toFixed(0), unit: 'bpm' },
      { label: 'Blood per beat', value: v.sv.toFixed(0), unit: 'mL' },
      { label: 'Total output', value: v.co.toFixed(1), unit: 'L/min' },
    ],
  },
  liver: {
    cityName: 'Warehouse and Refinery',
    realName: 'Liver',
    inCity: 'Food from the docks comes here first. Sugar goes into storage, then out again when the city runs low.',
    inLife: 'The liver packs spare sugar into a store called glycogen. Between meals it breaks the store down and keeps blood sugar steady. It also makes bile, which helps you digest fat.',
    facts: [
      { text: 'The liver makes about a litre of bile a day. The gallbladder can make it up to 10 times stronger.', source: 'liver' },
      { text: 'Without food, the liver nearly empties its sugar store in 12 to 24 hours.', source: 'glycogen' },
      { text: 'A large vein carries blood from the gut straight to the liver, so it meets your food first.', source: 'liver' },
    ],
    simplified: 'The liver does many more jobs than this. The game shows only its sugar store. Estimates of how much it holds vary.',
    readouts: (v) => [
      { label: 'Stored sugar', value: v.glycogen.toFixed(0), unit: 'g' },
      { label: 'Blood sugar', value: v.glucose.toFixed(0), unit: 'mg/dL', tip: TIPS.mgdl },
    ],
  },
  stomach: {
    cityName: 'Acid Foundry',
    realName: 'Stomach',
    inCity: 'Meals drop into a vat of acid, get churned to a soup, and leave through a small gate.',
    inLife: 'The stomach mixes food with strong acid and lets it out bit by bit. Fat slows this down, so a burger stays longer than toast. A lower pH means a stronger acid.',
    facts: [
      { text: 'Your stomach replaces its own lining every 3 to 6 days.', source: 'stomach' },
      { text: 'A meal leaves the stomach in 2 to 4 hours. A fatty one can stay 6 hours or more.', source: 'stomach' },
    ],
    simplified: 'The game blends each meal into carbs, fat, protein and water. Real food leaves in a less even way.',
    readouts: (v) => [
      { label: 'Fullness', value: pct(v.stomachFill), unit: '%' },
      { label: 'Acid', value: v.stomachPh.toFixed(1), unit: 'pH' },
    ],
  },
  pancreas: {
    cityName: 'Dispatch Depot',
    realName: 'Pancreas',
    inCity: 'When sugar rises in the blood, the depot sends out insulin couriers. They tell the city to take the sugar in.',
    inLife: 'The pancreas senses blood sugar and releases insulin. Insulin tells muscle and fat cells to take sugar in, and tells the liver to store it. The pancreas also sends digestive juice to the gut.',
    facts: [
      { text: 'Muscle and fat need insulin to take in sugar after a meal. The brain does not.', source: 'pancreas' },
      { text: 'The pancreas makes more than a litre of digestive juice a day.', source: 'liver' },
    ],
    simplified: 'The game shows insulin only. A real pancreas also uses other hormones, such as glucagon, which raises blood sugar.',
    readouts: (v) => [
      { label: 'Insulin', value: (v.insulin / 6).toFixed(1), unit: 'x resting level' },
      { label: 'Blood sugar', value: v.glucose.toFixed(0), unit: 'mg/dL', tip: TIPS.mgdl },
    ],
  },
  gut: {
    cityName: 'Absorption Docks',
    realName: 'Small intestine',
    inCity: 'Food barges unload here. The walls are covered in tiny piers that move the cargo into the blood.',
    inLife: 'Most of your food enters the blood here. Folds and tiny fingers called villi give the wall a huge surface.',
    facts: [
      { text: 'The inside of your gut covers about 32 square metres, half a badminton court. Old textbooks said a whole tennis court.', source: 'gutArea' },
      { text: 'The small intestine is about 3 metres long in a living person. After death it relaxes to twice that.', source: 'intestines' },
      { text: 'Your body holds about 1.3 bacteria for each human cell. The famous 10 to 1 is wrong.', source: 'cells' },
    ],
    simplified: 'The game follows sugar closely. Fat, protein and vitamins take their own routes in a real gut.',
    readouts: (v) => [{ label: 'Absorbing', value: pct(v.gutActivity), unit: '%' }],
  },
  colon: {
    cityName: 'Water Reclaim',
    realName: 'Large intestine',
    inCity: 'The last stop for food. The plant takes back water and salts, and billions of bacteria eat what is left.',
    inLife: 'The large intestine takes back water and dries out the waste. Bacteria here break down fibre that you cannot digest.',
    facts: [
      { text: 'Food stays in the large intestine for 12 to 24 hours.', source: 'intestines' },
      { text: 'Your body carries about 38 trillion bacteria. You have about 30 trillion cells of your own.', source: 'cells' },
      { text: 'A meal takes 24 to 72 hours to go all the way through.', source: 'stomach' },
    ],
    simplified: 'The game does not follow waste through the colon hour by hour. The number shows how busy digestion is overall.',
    readouts: (v) => [
      { label: 'Digestion at work', value: pct(v.digest), unit: '%' },
      { label: 'Usual stay', value: '12 to 24', unit: 'hours' },
    ],
  },
  kidneys: {
    cityName: 'Water Works',
    realName: 'Kidneys',
    inCity: 'The works filter the blood all day, keep the good parts, and send the rest down to the reservoir.',
    inLife: 'Kidneys clean the blood and control how much water you keep. Drink a lot and they make more urine. Sweat a lot and they save water.',
    facts: [
      { text: 'Kidneys filter about 150 to 180 litres a day, and 99% goes straight back to the blood.', source: 'urine' },
      { text: 'Each kidney has about a million tiny filters.', source: 'kidneys' },
    ],
    simplified: 'Only water is tracked here. Real kidneys also balance salt, acid and blood pressure.',
    readouts: (v) => [
      { label: 'Share of blood', value: pct(v.shares.kidney), unit: '%' },
      { label: 'Making urine', value: v.urineRate.toFixed(1), unit: 'mL/min' },
      { label: 'Filtering (usual)', value: 'about 105 to 125', unit: 'mL/min' },
    ],
  },
  bladder: {
    cityName: 'Reservoir',
    realName: 'Bladder',
    inCity: 'The reservoir fills drop by drop. When the walls stretch, an alarm goes to the Control Tower.',
    inLife: 'The bladder is a stretchy bag of muscle. Stretch sensors in its wall tell the brain how full it is.',
    facts: [
      { text: 'You feel the first urge at about 150 mL. By 300 to 400 mL it is hard to hold.', source: 'bladder' },
      { text: 'A full bladder can hold about 500 to 600 mL.', source: 'bladder' },
    ],
    simplified: 'The game stops filling at 650 mL and nothing leaks. Your body would not be so polite.',
    readouts: (v) => [
      { label: 'Filled', value: v.bladder.toFixed(0), unit: 'mL' },
      { label: 'Urge', value: v.bladder < 150 ? 'Fine' : v.bladder <= 300 ? 'Need to go' : 'Urgent' },
    ],
  },
  muscle: {
    cityName: 'Power Grid',
    realName: 'Muscles',
    inCity: 'The grid sleeps until you move. Then it pulls in most of the blood and lights up.',
    inLife: 'Muscles turn sugar and fat into movement and heat. In a hard run they burn sugar very fast, and lactate builds up.',
    facts: [
      { text: 'At rest, muscles get about 1.2 litres of blood a minute. In the hardest exercise it is about 12.5 litres.', source: 'flow' },
      { text: 'Their quickest fuel, creatine phosphate, lasts about 15 seconds. Then they need another one.', source: 'muscle' },
      { text: 'Muscles need energy to let go as well as to pull. That is why a body goes stiff after death.', source: 'muscle' },
    ],
    simplified: 'People often call lactate "muscle acid", but lactate is not the acid, and it is also a fuel. It does not cause the soreness you feel the next day.',
    readouts: (v) => [
      { label: 'Share of blood', value: pct(v.shares.muscle), unit: '%' },
      { label: 'Lactate', value: v.lactate.toFixed(1), unit: 'mmol/L' },
    ],
  },
  marrow: {
    cityName: 'Cell Factory and Frame',
    realName: 'Bones',
    inCity: 'The steel frame holds the city up. Inside it, a factory builds new blood cells without a break.',
    inLife: 'Bones carry your weight. The soft marrow inside them makes red cells, white cells and platelets.',
    facts: [
      { text: 'Marrow makes more than 2 million red cells every second.', source: 'redCells' },
      { text: 'A red cell throws out its own nucleus and lives for up to 120 days.', source: 'redCells' },
      { text: 'About 90% of your cells belong to the blood family.', source: 'cells' },
    ],
    simplified: 'The factory runs at one fixed speed here. A real one speeds up after blood loss or at high altitude.',
    readouts: () => [
      { label: 'Red cells made (usual)', value: 'over 2 million', unit: 'per second' },
      { label: 'Red cell life (usual)', value: 'up to 120', unit: 'days' },
    ],
  },
  immune: {
    cityName: 'Guard Posts',
    realName: 'Immune system',
    inCity: 'Guards wait at posts all over the city. When a virus gets in, they raise the alarm and learn its face.',
    inLife: 'White cells find and kill invaders. Their alarm signals, called cytokines, cause much of the fever and ache of flu. A vaccine lets the guards train before the real attack.',
    facts: [
      { text: 'The second time a germ comes, the response is faster and stronger.', source: 'tCells' },
      { text: 'Only about 2% of T cells in training pass the test and leave the thymus.', source: 'tCells' },
      { text: 'Neutrophils, the first guards to arrive, are 50 to 70% of your white cells.', source: 'whiteCells' },
      { text: 'A flu shot needs about 2 weeks before it protects you.', source: 'fluShot' },
    ],
    simplified: 'One virus model stands in for a whole immune system. The vaccine in the game works better than real flu shots do.',
    readouts: (v) => [
      { label: 'Body alarm', value: pct(v.cytokine), unit: '%', tip: TIPS.alarm },
      { label: 'Virus load', value: v.virusLog < 0 ? 'none' : virusCount(v.virusLog), unit: v.virusLog < 0 ? undefined : 'per mL' },
      { label: 'Defence readiness', value: pct(v.immunity), unit: '%' },
    ],
  },
  skin: {
    cityName: 'Glass Walls',
    realName: 'Skin',
    inCity: 'The walls keep water in and the outside out. When the city gets hot, warm blood runs to the glass and heat escapes.',
    inLife: 'Skin is your barrier and your radiator. To cool down, the body sends more blood to it and sweats. In a fever the brain sets a higher target, so you feel cold while you heat up.',
    facts: [
      { text: 'Skin gets about 0.5 litres of blood a minute at rest. In the hardest exercise it gets about 1.9 litres.', source: 'flow' },
      { text: 'Each degree C of fever adds about 8.5 beats a minute to your heart rate.', source: 'fever' },
      { text: 'A flu fever usually lasts 3 to 4 days.', source: 'fluSymptoms' },
    ],
    simplified: 'Flu fever is shorter in the game than in life. The game has no weather. Real skin also reacts to hot and cold air, clothes and wind.',
    readouts: (v) => [
      { label: 'Core temperature', value: v.temp.toFixed(1), unit: '°C' },
      { label: 'Above normal', value: v.fever.toFixed(1), unit: '°C' },
      { label: 'Share of blood', value: pct(v.shares.skin), unit: '%' },
    ],
  },
};
