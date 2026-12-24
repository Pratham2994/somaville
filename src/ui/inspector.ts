import { ORGANS } from '../data/organs.ts';
import { SOURCE_IDS, SOURCES, type Fact } from '../data/sources.ts';
import type { Vitals } from '../sim/vitals.ts';
import type { OrganId } from '../world/layout.ts';
import { foldTip, get, html, setText } from './dom.ts';
import { ICONS } from './icons.ts';

export function factMarkup({ text, source }: Fact): string {
  const { cite, url } = SOURCES[source];
  const n = SOURCE_IDS.indexOf(source) + 1;
  return `${text} <a class="cite" href="${url}" target="_blank" rel="noopener" title="${cite}" aria-label="Source ${n}: ${cite}">[${n}]</a>`;
}

export function createInspector(root: HTMLElement, onClose: () => void, onSources: () => void) {
  const el = html(`<aside class="inspector panel" aria-label="Organ" hidden></aside>`);
  root.append(el);
  let shown: OrganId | null = null;
  let values: HTMLElement[] = [];

  return {
    el,
    show(id: OrganId | null, v: Vitals) {
      shown = id;
      el.hidden = !id;
      if (!id) return;
      const o = ORGANS[id];
      let fact = 0;
      el.innerHTML = `
        <button class="close" aria-label="Close">${ICONS.close}</button>
        <h2>${o.cityName}</h2>
        <p class="real">${o.realName}</p>
        <dl>${o.readouts(v).map((r) => `<div><dt>${r.tip ? `<button class="about" aria-expanded="false" title="${r.tip}">${r.label}${ICONS.info}</button>` : r.label}</dt><dd><b></b>${r.unit ? ` <span>${r.unit}</span>` : ''}</dd>${r.tip ? `<dd class="tip" hidden>${r.tip}</dd>` : ''}</div>`).join('')}</dl>
        <h3>In the city</h3><p>${o.inCity}</p>
        <h3>In real life</h3><p>${o.inLife}</p>
        <div class="fact"><h3>Did you know</h3><p></p><button class="link next">Another fact</button></div>
        <details><summary>What is simplified</summary><p>${o.simplified}</p></details>
        <button class="link all">All sources</button>`;
      const text = get(el, '.fact p');
      const next = get(el, '.next');
      text.innerHTML = factMarkup(o.facts[0]);
      next.hidden = o.facts.length < 2;
      next.onclick = () => {
        fact = (fact + 1) % o.facts.length;
        text.innerHTML = factMarkup(o.facts[fact]);
      };
      for (const b of el.querySelectorAll<HTMLElement>('.about')) foldTip(b, get(b.closest('div')!, '.tip'));
      get(el, '.close').onclick = onClose;
      get(el, '.all').onclick = onSources;
      values = [...el.querySelectorAll<HTMLElement>('dd b')];
      el.scrollTop = 0;
      this.update(v);
    },
    update(v: Vitals) {
      if (!shown) return;
      ORGANS[shown].readouts(v).forEach((r, i) => setText(values[i], r.value));
    },
  };
}
