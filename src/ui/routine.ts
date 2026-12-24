import { drinkWater, eat, goToSleep, hourOfDay, useRestroom, wake, type Body } from '../sim/body.ts';

// Keeps the body alive while days fly by: three meals, water, the restroom, and sleep from 23:00 to 07:00.
// Returns what it did, in words, or null.
export function liveRoutine(b: Body, before: number): string | null {
  const from = hourOfDay(before);
  const to = hourOfDay(b.t);
  const passed = (h: number) => (from <= to ? from < h && h <= to : from < h || h <= to);

  if (b.asleep) {
    if (!passed(7)) return null;
    wake(b);
    return 'woke up';
  }
  if (passed(23)) {
    goToSleep(b);
    return 'went to sleep';
  }
  const did: string[] = [];
  if (passed(7.5) || passed(12.5) || passed(19)) {
    eat(b, 'balanced');
    did.push('ate a meal');
  }
  if (passed(10) || passed(16)) {
    drinkWater(b);
    did.push('drank water');
  }
  if (b.bladder > 300 || passed(22.5)) {
    useRestroom(b);
    did.push('used the restroom');
  }
  return did.join(' and ') || null;
}
