import * as THREE from 'three';
import { SOURCES } from './data/sources.ts';
import { loadFigure, PARTS, type Opening, type Part } from './figure/figure.ts';
import { createStudio } from './figure/studio.ts';
import { bus } from './stories/bus.ts';
import { coffee } from './stories/coffee.ts';
import { flu } from './stories/flu.ts';
import { juice } from './stories/juice.ts';
import { night } from './stories/night.ts';
import type { Beat, Moment, Props, Scale, Story } from './stories/story.ts';

const STORIES: Story[] = [coffee, bus, juice, night, flu];
const BEAT_SECONDS = 5;
const STEPS = 1000;
// The feet of the figure stand at 0 in the studio and at -0.78 in the anatomy set.
const FEET = 0.78;
const CLOSED: Beat = { at: 0, text: '', open: [], paint: [], view: [0, 8.2, 41, -0.16] };

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const page = $('#page');
// Words beside the figure, or under it.
const wide = matchMedia('(min-width: 900px), (orientation: landscape)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

async function open() {
  try {
    const studio = createStudio($<HTMLCanvasElement>('#stage'));
    return { studio, figure: await loadFigure('./body.glb') };
  } catch (error) {
    page.innerHTML = '<p class="say">The body could not load. Check your connection and reload the page. The game also needs a browser with WebGL 2.</p>';
    throw error;
  }
}
const { studio, figure } = await open();
studio.scene.add(figure.group);

let story = STORIES[0];
let props: Props | null = null;
const moment: Moment = { phase: 'ask', t: 0, choice: 0 };
let beat = CLOSED;
let guess = 0;
let playTo: number | null = null;
let watched = 0;
const cuts = new Map<string, { opening: Opening; radius: number }>();

function setStory(next: Story) {
  props?.remove();
  story = next;
  props = story.props(figure);
  const paper = new THREE.Color(story.paper);
  document.documentElement.style.setProperty('--paper', story.paper);
  document.documentElement.style.setProperty('--ink', story.ink);
  studio.setPaper(paper);
  figure.setPaper(paper);
  cuts.clear();
  figure.openings.length = 0;
  for (const [name, [x1, y1, x2, y2, radius]] of Object.entries(story.cuts)) {
    const opening = { from: new THREE.Vector3(x1, y1, 0), to: new THREE.Vector3(x2, y2, 0), radius: 0 };
    cuts.set(name, { opening, radius });
    figure.openings.push(opening);
  }
  guess = story.guess.start;
  ask();
}

const tray = (extra = '') => `<div class="tray ${extra}" aria-hidden="true">${'<i></i>'.repeat(100)}</div>`;
function fillTray(full: number, mark = -1) {
  page.querySelectorAll('.tray i').forEach((dot, i) => {
    dot.classList.toggle('full', i < full);
    dot.classList.toggle('guessed', mark > 0 && i < mark);
  });
}

const dial = (scale: Scale, value: number, label: string, kind: string) => `
  <div class="dial ${kind}">
    <p class="value"><b></b> <span></span></p>
    <input type="range" min="${scale.min}" max="${scale.max}" step="${scale.step}" value="${value}" aria-label="${label}" />
    <div class="ends"><span>${scale.ends[0]}</span><span>${scale.ends[1]}</span></div>
  </div>`;

function bindDial(scale: Scale, onChange: (value: number) => void) {
  const input = page.querySelector<HTMLInputElement>('.dial input')!;
  const update = () => {
    const { big, small } = scale.show(+input.value);
    page.querySelector('.value b')!.textContent = big;
    page.querySelector('.value span')!.textContent = small;
    input.setAttribute('aria-valuetext', `${big} ${small}`);
    input.style.setProperty('--at', String((+input.value - scale.min) / (scale.max - scale.min)));
    onChange(+input.value);
  };
  input.oninput = update;
  update();
}

// Opens the step the player was on, for the way back from the list.
let resume: () => void = ask;
const STEPS_OF: Partial<Record<Moment['phase'], () => void>> = { ask, watch, answer, change, keep };

function show(phase: Moment['phase'], markup: string) {
  resume = STEPS_OF[phase] ?? resume;
  moment.phase = phase;
  page.dataset.phase = phase;
  page.innerHTML = markup;
  page.querySelector<HTMLElement>('h1, h2, .go')?.focus({ preventScroll: true });
  page.scrollTop = 0;
}
const go = (then: () => void) => (page.querySelector<HTMLButtonElement>('.go')!.onclick = then);

function ask() {
  beat = CLOSED;
  moment.t = 0;
  playTo = null;
  show('ask', `
    <h1 tabindex="-1">${story.question}</h1>
    <div class="answerer">${story.counted ? tray() : ''}${dial(story.guess, guess, 'Your guess', 'plain')}</div>
    <button class="go">That is my guess</button>`);
  const button = page.querySelector<HTMLButtonElement>('.go')!;
  bindDial(story.guess, (value) => {
    guess = value;
    button.disabled = value === story.guess.start;
    button.textContent = button.disabled ? 'Drag to guess' : 'That is my guess';
    fillTray(value);
  });
  button.onclick = watch;
}

function watch() {
  show('watch', `
    <p class="clock" aria-live="off"></p>
    <p class="say" aria-live="polite"></p>
    <input class="time" type="range" min="0" max="${STEPS}" value="0" aria-label="Move time" />
    <button class="go">Next</button>`);
  const time = page.querySelector<HTMLInputElement>('.time')!;
  watched = 0;
  time.oninput = () => {
    playTo = null;
    seek((+time.value / STEPS) * story.beats.length);
  };
  go(() => {
    const next = Math.floor(watched + 1e-6) + 1;
    if (watched >= story.beats.length - 0.001) answer();
    else if (playTo !== null || watched % 1 > 0.001) seek(Math.min(next, story.beats.length)), (playTo = next < story.beats.length ? next + 1 : null);
    else playTo = next;
  });
  seek(0);
  playTo = 1;
}

// Every beat gets the same length of the strip, or the first busy hour would be a sliver of it.
function seek(at: number) {
  const { beats, end } = story;
  watched = Math.min(at, beats.length);
  const i = Math.min(beats.length - 1, Math.floor(watched));
  beat = beats[i];
  moment.t = beat.at + ((beats[i + 1]?.at ?? end) - beat.at) * (watched - i);
  const say = page.querySelector('.say')!;
  if (say.textContent !== beat.text) say.textContent = beat.text;
  page.querySelector('.clock')!.textContent = story.clock(moment.t);
  const time = page.querySelector<HTMLInputElement>('.time')!;
  time.value = String((watched / beats.length) * STEPS);
  time.style.setProperty('--at', String(watched / beats.length));
  time.setAttribute('aria-valuetext', story.clock(moment.t));
  page.querySelector('.go')!.textContent = watched >= beats.length ? 'See how close I was' : 'Next';
}

// Both values on the scale of the guess.
function line() {
  const { min, max, show: say } = story.guess;
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  const mark = (v: number, name: string, kind: string) => `<i class="${kind}" style="--at:${at(v)}"></i><p class="${kind}" style="--at:${at(v)}"><b>${say(v).big}</b> ${name}</p>`;
  return `<div class="line">${mark(story.truth, 'the truth', 'truth')}${mark(guess, 'your guess', 'mine')}</div>`;
}

function answer() {
  const { title, text } = story.answer(guess);
  moment.t = story.answerAt ?? story.end;
  show('answer', `
    <h2 tabindex="-1">${title}</h2>
    ${story.counted ? `${tray('big')}<p class="key"><span><i class="full"></i> The truth</span><span><i class="guessed"></i> Your guess</span></p>` : line()}
    <p class="say">${text}</p>
    <button class="go">${story.change.button}</button>`);
  fillTray(story.truth, guess);
  go(change);
}

function change() {
  const c = story.change;
  show('change', `
    <h2 tabindex="-1">${c.ask}</h2>
    ${c.names ? `<div class="names" role="group" aria-label="${c.ask}">${c.names.map((name) => `<button aria-pressed="false">${name}</button>`).join('')}</div>` : `<div class="answerer">${story.counted ? tray() : ''}${dial(c.scale, c.scale.start, c.ask, story.id === 'coffee' ? 'cup' : 'plain')}</div>`}
    <p class="say" aria-live="polite"></p>
    <button class="go">What should I remember?</button>`);
  const names = page.querySelectorAll<HTMLButtonElement>('.names button');
  const pick = (value: number) => {
    names.forEach((b, i) => b.setAttribute('aria-pressed', String(i === value)));
    const r = c.result(value);
    moment.choice = value;
    moment.t = r.t;
    page.querySelector('.say')!.textContent = r.text;
    fillTray(r.value);
  };
  if (c.names) {
    names.forEach((b, i) => (b.onclick = () => pick(i)));
    pick(c.scale.start);
  } else bindDial(c.scale, pick);
  go(keep);
}

function keep() {
  const k = story.keep;
  beat = CLOSED;
  show('keep', `
    <h2 tabindex="-1">${k.title}</h2>
    <p class="say">${k.text}</p>
    <p class="sources">From ${k.sources.map((s) => `<a href="${SOURCES[s].url}" target="_blank" rel="noopener">${SOURCES[s].cite}</a>`).join(' and ')}. A game for learning, not medical advice.</p>
    <button class="go">Next question</button>`);
  go(() => setStory(STORIES[(STORIES.indexOf(story) + 1) % STORIES.length]));
}

function list() {
  const back = resume;
  beat = CLOSED;
  playTo = null;
  show('list', `<h2 tabindex="-1">Pick a question</h2><ul>${STORIES.map((s) => `<li><button style="--dot:${s.paper}"${s === story ? ' aria-current="true"' : ''}>${s.title}</button></li>`).join('')}</ul>
    <button class="go">Back</button>
    <p class="sources">Body: <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html" target="_blank" rel="noopener">BodyParts3D</a>, © The Database Center for Life Science, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Made smaller, with shorts, eyes and the outside of the lungs added.</p>`);
  go(back);
  page.querySelectorAll<HTMLButtonElement>('li button').forEach((b, i) => (b.onclick = () => setStory(STORIES[i])));
}
$('.all').onclick = list;

const HEADER = 54;
const room = { top: 0, bottom: innerHeight };
const view = { x: CLOSED.view[0], y: CLOSED.view[1], far: CLOSED.view[2], turn: CLOSED.view[3] };
const painted = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>;

function draw(dt: number) {
  const ease = calm.matches ? 1 : 1 - Math.exp(-dt * 2.6);
  for (const [name, { opening, radius }] of cuts) {
    opening.radius += ((beat.open.includes(name) ? radius : -0.35) - opening.radius) * ease;
  }
  for (const part of PARTS) {
    const goal = beat.paint.includes(part) ? 1 : 0;
    if (Math.abs(goal - painted[part]) < 0.002) continue;
    painted[part] += (goal - painted[part]) * ease;
    figure.paint(part, painted[part]);
  }
  for (const part of PARTS) figure.parts[part].visible = part !== 'bones' && !beat.lift?.includes(part);
  const [x, y, far, turn] = beat.view;
  view.x += (x - view.x) * ease;
  view.y += (y - view.y) * ease;
  view.far += (far - view.far) * ease;
  view.turn += (turn - view.turn) * ease;

  const w = innerWidth;
  const h = innerHeight;
  // The words take the left of a wide screen and the bottom of a tall one. The figure stands in the middle of the rest.
  const bottom = wide.matches ? h : page.getBoundingClientRect().top + 30;
  const top = wide.matches ? 0 : HEADER;
  room.top += (top - room.top) * ease;
  room.bottom += (bottom - room.bottom) * ease;
  studio.camera.setViewOffset(w, h, wide.matches ? -w * 0.215 : 0, h / 2 - (room.top + room.bottom) / 2, w, h);
  const far2 = (view.far * h) / Math.max(120, room.bottom - room.top);
  const eye = view.y + FEET;
  studio.camera.position.set(view.x + Math.sin(view.turn) * far2, eye + far2 * 0.03, Math.cos(view.turn) * far2);
  studio.camera.lookAt(view.x, eye, 0);
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (playTo !== null) {
    const next = Math.min(playTo, watched + dt / BEAT_SECONDS);
    // Stop just before the next beat, so its words come only when the player asks for them.
    seek(next >= playTo && playTo < story.beats.length ? playTo - 1e-4 : next);
    if (next >= playTo) playTo = null;
  }
  draw(dt);
  props?.update(moment, now / 1000, dt);
  studio.render();
  requestAnimationFrame(frame);
}

addEventListener('resize', studio.resize);
studio.resize();
setStory(story);
document.body.classList.add('ready');
requestAnimationFrame(frame);
