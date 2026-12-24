// The markup always comes from this codebase, never from a user, so innerHTML is safe here.
export function html<T extends HTMLElement = HTMLElement>(markup: string): T {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as T;
}

export function get<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

// Readouts refresh 10 times a second. Skipping equal values keeps the browser from doing layout for nothing.
export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export function foldTip(button: HTMLElement, tip: HTMLElement): void {
  button.onclick = () => {
    tip.hidden = !tip.hidden;
    button.setAttribute('aria-expanded', String(!tip.hidden));
  };
}
