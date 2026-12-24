import { drinkWater, eat, goToSleep, hourOfDay, useRestroom, wake, type Body } from '../sim/body.ts';

// Keeps the body alive while days fly by: three meals, water, the restroom, and sleep from 23:00 to 07:00.
export function liveRoutine(b: Body, before: number): void {
  const from = hourOfDay(before);
  const to = hourOfDay(b.t);
  const passed = (h: number) => (from <= to ? from < h && h <= to : from < h || h <= to);

  if (b.asleep) {
    if (passed(7)) wake(b);
    return;
  }
  if (passed(23)) return goToSleep(b);
  if (passed(7.5) || passed(12.5) || passed(19)) eat(b, 'balanced');
  if (passed(10) || passed(16)) drinkWater(b);
  if (b.bladder > 300 || passed(22.5)) useRestroom(b);
}
