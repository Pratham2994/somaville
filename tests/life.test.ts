import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLife } from '../src/play/life.ts';

type Life = ReturnType<typeof createLife>;

const cup = (life: Life, drink: 'water' | 'coffee' | 'juice') => {
  for (let s = 0; s < 240 / 85; s += 0.05) life.pour(drink, 0.05);
};
const inside = (life: Life) => Object.values(life.mix()).reduce((sum, ml) => sum + ml, 0);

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

test('pouring water without a stop makes him full, because the limit is under the balance', () => {
  const life = createLife();
  let full = false;
  // One second of pouring for each body minute, the way the game runs it.
  for (let s = 0; s < 60 && !full; s++) {
    full = !life.pour('water', 1);
    life.live(1);
  }
  assert.ok(full, `he never filled up: ${Math.round(life.body.stomach.water)} mL`);
});

test('what is in the stomach keeps the colours of what went in, and leaves with it', () => {
  const life = createLife();
  cup(life, 'coffee');
  cup(life, 'juice');
  assert.ok(Math.abs(inside(life) - 480) < 15);
  life.live(180);
  assert.ok(inside(life) < 60, `${inside(life)} mL of colour left`);
});

test('one coffee still colours a stomach of water brown, not grey', () => {
  const life = createLife();
  for (let s = 0; s < 900 / 85; s += 0.05) life.pour('water', 0.05);
  const clear = life.tint().clone();
  assert.ok(clear.r > 0.9 && clear.g > 0.9 && clear.b > 0.9, `water is not clear: ${clear.getHexString()}`);
  cup(life, 'coffee');
  const mixed = life.tint();
  assert.ok(mixed.r > mixed.g && mixed.g > mixed.b, `not brown: ${mixed.getHexString()}`);
  assert.ok(mixed.r < 0.5, `too pale: ${mixed.getHexString()}`);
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
  for (let m = 0; m < 240; m++) {
    const news = life.live(1);
    if (news) told.push(news.text);
  }
  assert.equal(new Set(told).size, told.length);
  assert.ok(told.some((t) => t.includes('caffeine')));
});

test('two events that come at once are both told, one after the other', () => {
  const life = createLife();
  cup(life, 'coffee');
  cup(life, 'coffee');
  cup(life, 'coffee');
  cup(life, 'coffee');
  const told = new Set<string>();
  for (let m = 0; m < 240; m++) {
    const news = life.live(1);
    if (news) told.add(news.id);
  }
  for (const id of ['caffeine', 'awake', 'jitter']) assert.ok(told.has(id), `${id} was lost`);
});

test('a line goes when its cause has gone', () => {
  const life = createLife();
  cup(life, 'coffee');
  while (life.body.caffBlood < 10) life.live(1);
  assert.equal(life.holds('caffeine'), true);
  life.rewind(200);
  assert.equal(life.holds('caffeine'), false);
});

test('he wets himself once the bladder is full, and the shorts dry out', () => {
  const life = createLife();
  let wet: string | null = null;
  for (let m = 0; m < 3000 && !wet; m++) {
    const news = life.live(1);
    if (news?.id === 'wet') wet = news.text;
  }
  assert.ok(wet, 'the bladder never spilled');
  assert.ok(life.body.bladder < 20, `${life.body.bladder} mL left`);
  assert.ok(life.stain() > 0.9);
  life.live(200);
  assert.equal(life.stain(), 0);
});

test('he never wets himself while he looks after himself', () => {
  const life = createLife();
  for (let h = 0; h < 48; h++) {
    const news = life.live(60, true);
    assert.notEqual(news?.id, 'wet');
  }
});

test('flu makes him ill after about two days, and the fever is over in a few days', () => {
  const life = createLife();
  life.flu();
  const at: Record<string, number> = {};
  for (let h = 0; h < 14 * 24; h++) {
    const news = life.live(60);
    if (news) at[news.id] ??= h;
  }
  assert.ok(at.ill > 30 && at.ill < 70, `ill after ${at.ill} h`);
  // CDC: the fever lasts 3 to 4 days. The virus itself takes longer to clear.
  assert.ok(at.better > at.ill && at.better < 24 * 6, `fever over after ${at.better} h`);
  assert.ok(at.well > at.better, `told about the memory after ${at.well} h`);
});

test('a second flu is milder, because his defence remembers it', () => {
  const life = createLife();
  const worst = () => {
    let top = 0;
    for (let h = 0; h < 12 * 24; h++) {
      life.live(60);
      top = Math.max(top, life.body.flu?.cytokine ?? 0);
    }
    return top;
  };
  life.flu();
  const first = worst();
  life.flu();
  const second = worst();
  assert.ok(second < first * 0.8, `first ${first.toFixed(2)}, second ${second.toFixed(2)}`);
});

test('the first glass of water says where the water goes, and the kidneys follow', () => {
  const life = createLife();
  cup(life, 'water');
  const told: string[] = [];
  for (let m = 0; m < 60; m++) {
    const news = life.live(1);
    if (news) told.push(news.id);
  }
  assert.ok(told.includes('water'), 'the first glass of water said nothing');
  assert.ok(told.includes('kidneys'), `the kidneys never spoke: ${life.body.waterExcess} mL spare`);
});

test('water leaves the gut its own colour, and coffee stains it', () => {
  const life = createLife();
  cup(life, 'water');
  for (let m = 0; m < 20; m++) life.live(1);
  const clear = life.outflow();
  const after = createLife();
  cup(after, 'coffee');
  for (let m = 0; m < 20; m++) after.live(1);
  assert.ok(clear < 0.02, `water stained the gut: ${clear}`);
  assert.ok(after.outflow() > 0.2, `coffee did not stain the gut: ${after.outflow()}`);
});

test('the line about his heart goes when the player puts him to sleep', () => {
  const life = createLife();
  life.run();
  for (let m = 0; m < 3; m++) life.live(1);
  assert.ok(life.holds('run'), 'the heart line never became true');
  life.sleep();
  assert.ok(!life.holds('run'), 'the heart line still held while he slept');
});

test('the organ hint comes once, after his first drink reaches him', () => {
  const life = createLife();
  cup(life, 'water');
  const told: string[] = [];
  for (let m = 0; m < 400; m++) {
    const news = life.live(1);
    if (news) told.push(news.id);
  }
  assert.equal(told.filter((id) => id === 'tap').length, 1, `the hint came ${told.filter((id) => id === 'tap').length} times`);
  assert.ok(told.indexOf('tap') > told.indexOf('water'), 'the hint pushed the line about his body back');
  assert.ok(life.holds('tap'), 'the hint can go stale while it waits');
});
