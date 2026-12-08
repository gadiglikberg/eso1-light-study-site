// Small motion kit for the card activities (sources, report).
// Only short, plain feedback motion that the student causes: a card slides to where it goes, a wrong pick nudges.
// Everything here is decorative: no game state.
import { addStyle } from '../ui';

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

addStyle('fx', `.fx-clone{position:fixed;margin:0;z-index:61;pointer-events:none;transform-origin:0 0}`);

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Slide a copy of `node` in a straight line to the rectangle `to` (client coords).
 *  The original is hidden during the move. */
export async function flyTo(node: HTMLElement, to: DOMRect | { left: number; top: number; width: number; height: number }, opts: { duration?: number; opacity?: number } = {}) {
  if (reducedMotion()) return;
  const from = node.getBoundingClientRect();
  if (!from.width || !from.height) return;
  const clone = node.cloneNode(true) as HTMLElement;
  clone.classList.add('fx-clone');
  Object.assign(clone.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', transform: '' });
  clone.removeAttribute('id');
  document.body.append(clone);
  node.style.visibility = 'hidden';
  const sx = to.width / from.width, sy = to.height / from.height;
  const dx = to.left - from.left, dy = to.top - from.top;
  const dur = Math.min(opts.duration ?? 220, 240);
  const anim = clone.animate([
    { transform: 'translate(0,0) scale(1)', opacity: 1 },
    { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: opts.opacity ?? 1 },
  ], { duration: dur, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
  await Promise.race([anim.finished.catch(() => undefined), wait(dur + 150)]);
  clone.remove();
  node.style.visibility = '';
}

/** A small, quick sideways nudge for a wrong pick (under 200 ms). */
export function shake(node: Element) {
  if (reducedMotion()) return;
  node.animate([
    { transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' },
  ], { duration: 180, easing: 'ease-out' });
}
