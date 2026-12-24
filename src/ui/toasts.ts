import { html } from './dom.ts';

export function createToasts(root: HTMLElement) {
  const box = html('<div class="toasts" role="status" aria-live="polite"></div>');
  root.prepend(box);
  const show = (text: string) => {
    for (const old of [...box.children]) if (old.textContent === text) old.remove();
    if (box.children.length > 1) box.firstElementChild?.remove();
    const toast = html('<p class="toast"></p>');
    toast.textContent = text;
    box.append(toast);
    // About 60 ms per letter is a slow reading pace.
    setTimeout(() => toast.remove(), 2500 + text.length * 60);
  };
  return Object.assign(show, { clear: () => box.replaceChildren() });
}
