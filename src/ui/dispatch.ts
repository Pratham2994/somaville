import type { Action } from '../data/missions.ts';
import { MEALS, type Body, type MealId } from '../sim/body.ts';
import { get, html, setText } from './dom.ts';
import { ICONS } from './icons.ts';

const ACTIONS: { id: Action; label: string; short?: string; icon: string }[] = [
  { id: 'coffee', label: 'Coffee', icon: ICONS.coffee },
  { id: 'water', label: 'Water', icon: ICONS.water },
  { id: 'meal', label: 'Meal', icon: ICONS.meal },
  { id: 'run', label: 'Run for the bus', short: 'Run', icon: ICONS.run },
  { id: 'sleep', label: 'Sleep', icon: ICONS.moon + ICONS.sun },
  { id: 'restroom', label: 'Restroom', icon: ICONS.restroom },
  { id: 'flu', label: 'Catch flu', icon: ICONS.virus },
  { id: 'shot', label: 'Flu shot', icon: ICONS.syringe },
];

// Returns why an action makes no sense now, or null when it is allowed.
export function blocked(id: Action, b: Body): string | null {
  if (id === 'sleep') return null;
  if (id === 'flu') return b.flu ? 'You already have the flu' : null;
  if (b.asleep) return 'Wake up first';
  if (id === 'run' && b.runLeft > 0) return 'Already running';
  if (id === 'restroom' && b.bladder < 30) return 'The bladder is empty';
  if (id === 'shot' && b.vaccinatedAt !== null) return 'You already had the shot';
  return null;
}

export function createDispatch(root: HTMLElement, onAction: (id: Exclude<Action, 'meal'>) => void, onMeal: (id: MealId) => void) {
  const el = html(`<section class="dispatch panel" aria-label="Actions">
    ${ACTIONS.map((a, i) => `<button data-action="${a.id}">${a.icon}<span class="name">${a.short ? `<span class="wide">${a.label}</span><span class="narrow">${a.short}</span>` : a.label}</span><kbd>${i + 1}</kbd></button>`).join('')}
    <div class="menu panel" role="group" aria-label="Pick a meal" hidden>
      ${Object.entries(MEALS).map(([id, m], i) => `<button data-meal="${id}"><kbd>${i + 1}</kbd><span>${m.name}<small>${m.carb} g carbs, ${m.fat} g fat</small></span></button>`).join('')}
    </div>
  </section>`);
  root.append(el);
  const menu = get(el, '.menu');
  const mealButton = get(el, '[data-action="meal"]');
  const buttons = ACTIONS.map((a) => ({ id: a.id, el: get<HTMLButtonElement>(el, `[data-action="${a.id}"]`) }));
  const sleepName = get(el, '[data-action="sleep"] .name');
  const meals = [...menu.querySelectorAll<HTMLButtonElement>('[data-meal]')];

  function setMenu(open: boolean) {
    menu.hidden = !open;
    mealButton.setAttribute('aria-expanded', String(open));
  }
  setMenu(false);

  for (const b of buttons) {
    b.el.onclick = () => {
      if (b.id === 'meal') return setMenu(Boolean(menu.hidden));
      setMenu(false);
      onAction(b.id);
    };
  }
  for (const m of meals) {
    m.onclick = () => {
      setMenu(false);
      onMeal(m.dataset.meal as MealId);
    };
  }
  addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target as Node) && !mealButton.contains(e.target as Node)) setMenu(false);
  });

  return {
    // null shows every action.
    reveal(ids: Set<Action> | null) {
      for (const b of buttons) b.el.hidden = ids !== null && !ids.has(b.id);
      el.style.setProperty('--columns', String(Math.min(4, buttons.filter((b) => !b.el.hidden).length)));
    },
    cue(target: Action | number | null) {
      for (const b of buttons) b.el.classList.toggle('cue', b.id === target);
    },
    update(b: Body) {
      for (const { id, el: button } of buttons) {
        const why = blocked(id, b);
        button.disabled = why !== null;
        button.title = why ?? '';
      }
      if (b.asleep) setMenu(false);
      el.classList.toggle('asleep', b.asleep);
      setText(sleepName, b.asleep ? 'Wake' : 'Sleep');
    },
    // Number keys pick a meal while the menu is open.
    press(n: number) {
      const button = menu.hidden ? buttons[n - 1]?.el : meals[n - 1];
      if (!button?.hidden) button?.click();
    },
    closeMenu() {
      if (menu.hidden) return false;
      setMenu(false);
      return true;
    },
  };
}
