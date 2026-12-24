import { MISSIONS, type Context, type Mission } from '../data/missions.ts';
import { SOURCE_IDS, SOURCES } from '../data/sources.ts';
import { get, html, setText } from './dom.ts';
import { ICONS } from './icons.ts';
import { factMarkup } from './inspector.ts';

export function createCard(root: HTMLElement, onBoard: () => void, onRestart: () => void) {
  const el = html(`<section class="card panel" aria-label="Mission">
    <h2></h2><p class="brief"></p><ul></ul><p class="hint"></p><p class="fail" hidden></p>
    <div class="buttons"><button class="button board">Missions</button><button class="link restart">Restart</button></div>
  </section>`);
  root.append(el);
  get(el, '.board').onclick = onBoard;
  get(el, '.restart').onclick = onRestart;
  const list = get(el, 'ul');
  const fail = get(el, '.fail');
  let goals: HTMLElement[] = [];

  return {
    el,
    show(m: Mission | null) {
      setText(get(el, 'h2'), m?.title ?? 'Free play');
      setText(get(el, '.brief'), m?.brief ?? 'No goals. Try anything and watch what the city does.');
      setText(get(el, '.hint'), m?.hint ?? 'Click a district to see what it does in real life.');
      list.innerHTML = m ? m.goals.map((g) => `<li>${ICONS.check}<span>${g.text}</span></li>`).join('') : '';
      list.hidden = !m;
      goals = [...list.querySelectorAll('li')];
      fail.hidden = true;
    },
    update(done: boolean[], failure: string | null) {
      goals.forEach((g, i) => g.classList.toggle('done', done[i]));
      fail.hidden = failure === null;
      setText(fail, failure ?? '');
    },
  };
}

function open(root: HTMLElement, name: string, label: string, body: string, onDismiss?: () => void) {
  const el = html<HTMLDialogElement>(`<dialog class="${name}" aria-label="${label}">${body}</dialog>`);
  root.append(el);
  el.addEventListener('close', () => {
    el.remove();
    // An empty returnValue means Esc or the close button, not a choice.
    if (!el.returnValue) onDismiss?.();
  });
  el.showModal();
  return el;
}

const CLOSE = `<button class="close" aria-label="Close">${ICONS.close}</button>`;

function choose(el: HTMLDialogElement, selector: string, then: () => void) {
  get(el, selector).onclick = () => {
    el.close('chosen');
    then();
  };
}

export function openIntro(root: HTMLElement, onStart: () => void, onFree: () => void) {
  const el = open(root, 'intro', 'Welcome', `
    <h1>Somaville</h1>
    <p>Your body is a city that never closes. Give it coffee, a meal, a run or the flu, and find out why it reacts.</p>
    <p class="fine">A game for learning, not medical advice.</p>
    <div class="buttons"><button class="button primary start" autofocus>Start with a coffee</button><button class="link free">Free play</button></div>`, onFree);
  choose(el, '.start', onStart);
  choose(el, '.free', onFree);
}

export function openBoard(root: HTMLElement, finished: Set<string>, current: Mission | null, onPick: (m: Mission | null) => void) {
  const el = open(root, 'board', 'Missions', `${CLOSE}
    <h2>Missions</h2>
    <ul>${MISSIONS.map((m) => `<li><button data-mission="${m.id}"${m === current ? ' aria-current="true"' : ''}>
      <b>${m.title}</b><span>${m.brief}</span><em>${finished.has(m.id) ? `${ICONS.check} Done` : m === current ? 'Playing' : ''}</em></button></li>`).join('')}
      <li><button class="free"${current ? '' : ' aria-current="true"'}><b>Free play</b><span>No goals. A fresh body at 07:00, and every action is yours.</span><em></em></button></li></ul>`);
  get(el, '.close').onclick = () => el.close();
  for (const m of MISSIONS) choose(el, `[data-mission="${m.id}"]`, () => onPick(m));
  choose(el, '.free', () => onPick(null));
}

export function openDebrief(root: HTMLElement, m: Mission, c: Context, onNext: (m: Mission | null) => void) {
  const next = MISSIONS[MISSIONS.indexOf(m) + 1] ?? null;
  const el = open(root, 'debrief', 'City report', `
    <h2>City report: ${m.title}</h2>
    <dl>${m.debrief(c).map((l) => `<div><dt>${l.label}</dt><dd>${l.value}</dd><dd class="note">${l.note}</dd></div>`).join('')}</dl>
    <h3>Worth telling a friend</h3>
    ${m.facts.map((f) => `<p>${factMarkup(f)}</p>`).join('')}
    <div class="buttons"><button class="button primary next" autofocus>${next ? `Next: ${next.title}` : 'Free play'}</button><button class="link keep">Keep playing</button></div>`);
  choose(el, '.next', () => onNext(next));
  get(el, '.keep').onclick = () => el.close();
}

export function openSources(root: HTMLElement) {
  const el = open(root, 'sources', 'All sources', `${CLOSE}
    <h2>All sources</h2>
    <p>Every number comes from these pages or from the body model that runs on them. A few are choices made for the game: caffeine per cup (95 mg), how strongly it hides tiredness, the length of the run, the scores "Feels awake", "Actually performing", alarm signals and defence readiness, the first dose of flu and how well the vaccine works. Virus load counts infectious units per mL of nose fluid.</p>
    <p>Somaville is for learning. It is not medical advice.</p>
    <ol>${SOURCE_IDS.map((id) => `<li><a href="${SOURCES[id].url}" target="_blank" rel="noopener">${SOURCES[id].cite}</a></li>`).join('')}</ol>`);
  get(el, '.close').onclick = () => el.close();
}
