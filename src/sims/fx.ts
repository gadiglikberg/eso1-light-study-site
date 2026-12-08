// Small motion kit for the card activities (sources, report, lightpath).
// Field-manual motion: snappy and mechanical (80-260 ms, ease-out), things slide, snap and stamp.
// Only light gets a burst (flat yellow rays), and only inside a scene. Everything here is decorative: no game state.
import { addStyle } from '../ui';

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

addStyle('fx', `
  .fx-layer{position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden}
  .fx-ray{position:absolute;left:0;top:0;height:4px;background:#ffcf33;border:1px solid #14110f;transform-origin:0 50%}
  .fx-clone{position:fixed;margin:0;z-index:61;pointer-events:none;transform-origin:0 0}
`);

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** A flash of light: flat yellow rays shoot out from a point (client coordinates) and retract. No blur, no glow. */
export function burst(x: number, y: number, opts: { colors?: string[]; count?: number; spread?: number; ring?: boolean } = {}) {
  if (reducedMotion() || typeof document === 'undefined') return;
  const colors = opts.colors || ['#ffcf33'];
  const count = Math.min(16, Math.max(6, Math.round((opts.count ?? 12) / 2)));
  const spread = opts.spread ?? 90;
  const layer = document.createElement('div'); layer.className = 'fx-layer'; document.body.append(layer);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 360, len = spread * (i % 2 ? 0.45 : 0.7), r0 = spread * 0.28;
    const ray = document.createElement('i'); ray.className = 'fx-ray';
    Object.assign(ray.style, { width: len + 'px', background: colors[i % colors.length] });
    layer.append(ray);
    const at = (d: number, sx: number) => `translate(${x}px,${y - 2}px) rotate(${a}deg) translateX(${d}px) scaleX(${sx})`;
    ray.animate([
      { transform: at(r0 * 0.5, 0.05), opacity: 1 },
      { transform: at(r0, 1), opacity: 1, offset: 0.45 },
      { transform: at(r0 + len * 0.6, 0.05), opacity: 1 },
    ], { duration: 340, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
  }
  setTimeout(() => layer.remove(), 420);
}

/** Burst centred on an element. */
export function burstOn(node: Element, opts?: Parameters<typeof burst>[2]) {
  const r = node.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, opts);
}

/** Slide a copy of `node` in a straight line to the rectangle `to` (client coords) and snap it there.
 *  The original is hidden during the move. */
export async function flyTo(node: HTMLElement, to: DOMRect | { left: number; top: number; width: number; height: number }, opts: { duration?: number; rotate?: number; opacity?: number } = {}) {
  if (reducedMotion()) return;
  const from = node.getBoundingClientRect();
  if (!from.width || !from.height) return;
  const clone = node.cloneNode(true) as HTMLElement;
  clone.classList.add('fx-clone');
  Object.assign(clone.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
  clone.removeAttribute('id');
  document.body.append(clone);
  node.style.visibility = 'hidden';
  const sx = to.width / from.width, sy = to.height / from.height;
  const dx = to.left - from.left, dy = to.top - from.top;
  const dur = Math.min(opts.duration ?? 260, 280);
  const anim = clone.animate([
    { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
    { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy}) rotate(${opts.rotate ?? 0}deg)`, opacity: opts.opacity ?? 1 },
  ], { duration: dur, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
  await Promise.race([anim.finished.catch(() => undefined), wait(dur + 150)]);
  clone.remove();
  node.style.visibility = '';
}

/** Slide an element in from a rectangle (client coords) to where it now is. */
export function flyIn(node: HTMLElement, from: DOMRect | null, opts: { duration?: number; rotate?: number } = {}) {
  if (reducedMotion() || !from) return;
  const to = node.getBoundingClientRect();
  if (!to.width) return;
  const sx = from.width / to.width, sy = from.height / to.height;
  node.animate([
    { transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${sx},${sy}) rotate(${opts.rotate ?? 0}deg)`, transformOrigin: '0 0' },
    { transform: 'translate(0,0) scale(1) rotate(0deg)', transformOrigin: '0 0' },
  ], { duration: Math.min(opts.duration ?? 200, 220), easing: 'cubic-bezier(.2,.8,.2,1)' });
}

/** A short, hard horizontal shake (wrong answer). */
export function shake(node: Element) {
  if (reducedMotion()) return;
  node.animate([
    { transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(8px)' },
    { transform: 'translateX(-5px)' }, { transform: 'translateX(0)' },
  ], { duration: 260, easing: 'steps(4, end)' });
}

/** A quick knock (scale up and back) for counters. */
export function pop(node: Element, scale = 1.15) {
  if (reducedMotion()) return;
  node.animate([{ transform: 'scale(1)' }, { transform: `scale(${scale})` }, { transform: 'scale(1)' }], { duration: 140, easing: 'ease-out' });
}

/** Rubber-stamp a node onto the page: it drops from large to its resting size in one hard hit.
 *  `rot` is the final rotation in degrees (the CSS should set the same rotation). */
export function stampIn(node: Element, rot = -4) {
  if (reducedMotion()) return;
  node.animate([
    { transform: `rotate(${rot}deg) scale(1.9)`, opacity: 0 },
    { transform: `rotate(${rot}deg) scale(1.9)`, opacity: 1, offset: 0.01 },
    { transform: `rotate(${rot}deg) scale(.94)`, opacity: 1, offset: 0.75 },
    { transform: `rotate(${rot}deg) scale(1)`, opacity: 1 },
  ], { duration: 150, easing: 'ease-in' });
}
