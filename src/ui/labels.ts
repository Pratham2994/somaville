import { ORGANS } from '../data/organs.ts';
import type { LabelAnchor } from '../world/api.ts';
import { ORGAN_IDS, SPOTS, type OrganId } from '../world/layout.ts';
import { html } from './dom.ts';

// left and right are the inner edges of the two label columns, where the leader lines start.
export interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  gap: number;
  // No room for a left column, so every label goes to the right.
  oneSide: boolean;
}

const MIN_GAP = 30;
const SVG = 'http://www.w3.org/2000/svg';

export function createLabels(root: HTMLElement, onPick: (id: OrganId) => void) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  root.append(svg);

  const labels = ORGAN_IDS.map((id) => {
    const { realName, cityName } = ORGANS[id];
    const button = html(`<button class="tag"><b>${realName}</b><span>, ${cityName}</span></button>`);
    const line = document.createElementNS(SVG, 'polyline');
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('r', '2.5');
    const group = document.createElementNS(SVG, 'g');
    group.append(line, dot);
    svg.append(group);
    root.append(button);
    button.onclick = () => onPick(id);
    button.onpointerenter = () => group.classList.add('hot');
    button.onpointerleave = () => group.classList.remove('hot');
    return { id, side: SPOTS[id].side, button, group, line, dot, ax: 0, ay: 0, y: NaN, goal: 0, shown: false, wanted: true };
  });
  type Label = (typeof labels)[number];
  const byId = new Map(labels.map((l) => [l.id, l]));
  let sides: Label[][] = [];
  let oneSide: boolean | undefined;

  // Push labels down until none overlap, then back up from the bottom edge.
  function spread(list: Label[], top: number, bottom: number, gap: number) {
    list.sort((a, b) => a.ay - b.ay);
    let floor = top;
    for (const l of list) {
      if (!l.shown) continue;
      l.goal = Math.max(l.ay, floor);
      floor = l.goal + gap;
    }
    let ceiling = bottom;
    for (let i = list.length - 1; i >= 0; i--) {
      const l = list[i];
      if (!l.shown) continue;
      l.goal = Math.min(l.goal, ceiling);
      ceiling = l.goal - gap;
    }
  }

  return {
    show(ids: readonly OrganId[]) {
      for (const l of labels) l.wanted = ids.includes(l.id);
      root.classList.toggle('off', ids.length === 0);
    },
    select(id: OrganId | null) {
      root.classList.toggle('has-selection', id !== null);
      root.classList.toggle('spotlight', id !== null && id !== 'skin');
      for (const l of labels) {
        l.button.classList.toggle('selected', l.id === id);
        l.group.classList.toggle('selected', l.id === id);
      }
    },
    update(anchors: LabelAnchor[], area: Bounds, dt: number) {
      if (root.classList.contains('off')) return;
      if (oneSide !== area.oneSide) {
        oneSide = area.oneSide;
        for (const l of labels) l.side = oneSide ? 'right' : SPOTS[l.id].side;
        sides = [labels.filter((l) => l.side === 'left'), labels.filter((l) => l.side === 'right')];
      }
      const top = area.top + area.gap / 2;
      const bottom = area.bottom - area.gap / 2;
      const gap = Math.min(area.gap, (bottom - top) / Math.max(1, ...sides.map((side) => side.filter((l) => l.wanted).length - 1)));
      const fits = gap >= MIN_GAP && area.right > area.left;
      for (const a of anchors) {
        const l = byId.get(a.id)!;
        l.ax = a.x;
        l.ay = a.y;
        l.shown = l.wanted && fits && a.visible && a.y > area.top - 40 && a.y < area.bottom + 40 && a.x > area.left - 60 && a.x < area.right + 60;
      }
      for (const side of sides) spread(side, top, bottom, gap);
      const ease = 1 - Math.exp(-dt * 14);
      for (const l of labels) {
        l.button.hidden = !l.shown;
        l.group.style.display = l.shown ? '' : 'none';
        if (!l.shown) {
          l.y = NaN;
          continue;
        }
        l.y = Number.isNaN(l.y) ? l.goal : l.y + (l.goal - l.y) * ease;
        const left = l.side === 'left';
        const x = left ? area.left : area.right;
        const y = l.y.toFixed(1);
        l.button.style.transform = `translate(${x}px, ${y}px) translate(${left ? '-100%' : '0'}, -50%)`;
        const from = left ? x + 6 : x - 6;
        const elbow = left ? from + 14 : from - 14;
        l.line.setAttribute('points', `${from},${y} ${elbow},${y} ${l.ax.toFixed(1)},${l.ay.toFixed(1)}`);
        l.dot.setAttribute('cx', l.ax.toFixed(1));
        l.dot.setAttribute('cy', l.ay.toFixed(1));
      }
    },
  };
}
