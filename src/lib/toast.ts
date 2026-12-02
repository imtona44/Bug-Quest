/** How long a toast stays up (ms). */
export const TOAST_MS = 1200;
/** The live region is emptied, then refilled this much later, so a repeated text is announced again. */
const REANNOUNCE_MS = 50;

let hideTimer: number | undefined;
let announceTimer: number | undefined;

function liveRegion(): HTMLElement {
  let live = document.querySelector<HTMLElement>('.toast-live');
  if (!live) {
    live = document.createElement('div');
    live.className = 'toast-live sr-only';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    document.body.append(live);
  }
  return live;
}

/** A pixel label for 1.2 s, plus a polite announcement. `at` is a viewport point to float above. */
export function toast(text: string, at?: { x: number; y: number }): void {
  document.querySelector('.toast')?.remove();
  window.clearTimeout(hideTimer);
  const el = document.createElement('div');
  el.className = at ? 'toast pixel' : 'toast pixel toast-home';
  el.setAttribute('aria-hidden', 'true'); // the live region speaks it, once
  el.textContent = text;
  document.body.append(el);
  if (at) {
    // Centre on the point, then keep the whole label inside the viewport.
    const w = el.offsetWidth;
    const vw = document.documentElement.clientWidth;
    const left = Math.max(8, Math.min(at.x - w / 2, vw - w - 8));
    el.style.left = `${left}px`;
    el.style.top = `${Math.max(8, at.y - 40)}px`;
  }
  hideTimer = window.setTimeout(() => el.remove(), TOAST_MS);

  const live = liveRegion();
  live.textContent = '';
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => {
    live.textContent = text;
  }, REANNOUNCE_MS);
}
