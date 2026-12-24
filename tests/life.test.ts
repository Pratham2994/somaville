import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLife } from '../src/play/life.ts';

const cup = (life: ReturnType<typeof createLife>, drink: 'water' | 'coffee' | 'juice') => {
  for (let s = 0; s < 240 / 85; s += 0.05) life.pour(drink, 0.05);
};

test('one cup of coffee brings one cup of caffeine', () => {
  const life = createLife();
  cup(life, 'coffee');
  assert.ok(Math.abs(life.body.caffGut - 95) < 3, `${life.body.caffGut} mg`);
});

test('the stomach stops taking drinks when it is full', () => {
  const life = createLife();
  let took = 0;
  while (life.pour('water', 0.1) && took < 1000) took++;
  assert.ok(took < 1000);
  assert.ok(life.fill() >= 1);
  assert.equal(life.meal(), false);
});

test('what is in the stomach keeps the colours of what went in, and leaves with it', () => {
  const life = createLife();
  cup(life, 'coffee');
  cup(life, 'juice');
  const total = () => life.blend().reduce((sum, [, ml]) => sum + ml, 0);
  assert.ok(Math.abs(total() - 480) < 15);
  life.live(180);
  assert.ok(total() < 60, `${total()} mL of colour left`);
});

test('going back in time returns the same body', () => {
  const life = createLife();
  life.live(30);
  const before = structuredClone(life.body);
  cup(life, 'coffee');
  life.live(200);
  life.rewind(life.body.t - before.t);
  assert.ok(Math.abs(life.body.t - before.t) <= 1);
  assert.ok(life.body.caffBlood < 1);
  assert.ok(Math.abs(life.body.bladder - before.bladder) < 5);
});

test('rewinding past the start stops at the start', () => {
  const life = createLife();
  life.live(10);
  assert.equal(life.rewind(500), false);
  assert.ok(life.body.t >= 9 * 60);
});

test('an event is told once, and again only after it has passed', () => {
  const life = createLife();
  cup(life, 'coffee');
  const told: string[] = [];
  for (let m = 0; m < 600; m++) {
    const text = life.live(1);
    if (text) told.push(text);
  }
  assert.equal(new Set(told).size, told.length);
  assert.ok(told.some((t) => t.includes('caffeine')));
});

test('flu makes him ill after about two days, and then he recovers', () => {
  const life = createLife();
  life.flu();
  const at: Record<string, number> = {};
  for (let h = 0; h < 14 * 24; h++) {
    const text = life.live(60);
    if (text) at[text] ??= h;
  }
  const ill = Object.entries(at).find(([t]) => t.includes('feels ill'));
  const well = Object.entries(at).find(([t]) => t.includes('defence has won'));
  assert.ok(ill && ill[1] > 30 && ill[1] < 70, `ill after ${ill?.[1]} h`);
  assert.ok(well && well[1] > ill[1]);
});
