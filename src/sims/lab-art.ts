// Shared drawing kit for the lab canvases (materials, beam, mirror, mirror puzzles, shadow).
// Plain dark room, simple flat devices, realistic glowing light, plain labels,
// and an animation loop that pauses when the canvas is off-screen.

// Canvas fonts follow docs/DESIGN.md: labels in Atkinson. The families are loaded by the page's @font-face rules.
export const MONO = 'SpaceMono, "Courier New", monospace';
export const DISPLAY = 'Bricolage, "Arial Black", sans-serif';
export const BODY = 'Atkinson, Verdana, sans-serif';
/** @deprecated kept for old callers: the body face. */
export const FONT = BODY;
// Dark-context palette (inside .sim)
export const TEXT = '#f2efe6', MUTED = '#a9a595', LINE = '#3b3d47', LINE2 = '#55586a', YELLOW = '#ffcf33', CYAN = '#7fd4ff', GOOD = '#5fe39a', BAD = '#ff6f61';
type C2 = CanvasRenderingContext2D;

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
export const easeOut = (x: number) => { const t = Math.max(0, Math.min(1, x)); return 1 - (1 - t) ** 3; };

/** Small seeded random generator, so textures look the same every redraw. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** requestAnimationFrame loop that pauses while the element is off-screen. */
export function animLoop(target: Element, frame: (t: number, dt: number) => void) {
  let raf = 0, last = 0, visible = true, running = true;
  const tick = (now: number) => {
    raf = 0; if (!running) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
    frame(now / 1000, dt);
    if (visible && running) raf = requestAnimationFrame(tick);
  };
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => {
    visible = es.some(e => e.isIntersecting);
    if (visible && running && !raf) { last = 0; raf = requestAnimationFrame(tick); }
  }) : null;
  io?.observe(target);
  raf = requestAnimationFrame(tick);
  return { stop() { running = false; cancelAnimationFrame(raf); io?.disconnect(); } };
}

/** An offscreen layer in device pixels, drawn in CSS pixel units. Used to cache static art. */
export function layer(w: number, h: number, draw: (c: C2) => void): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
  const c = cv.getContext('2d')!; c.setTransform(dpr, 0, 0, dpr, 0, 0); draw(c);
  return cv;
}

// ---------------- light ----------------
/** Soft round glow, added to what is below. */
export function bloom(c: C2, x: number, y: number, r: number, rgb: string, a: number) {
  if (r <= 0 || a <= 0) return;
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.22, `rgba(${rgb},${a * 0.55})`);
  g.addColorStop(0.55, `rgba(${rgb},${a * 0.16})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.restore();
}

/** A laser-like glowing polyline: wide faint halo, then brighter layers, then a hot core. */
export function glowPath(c: C2, pts: { x: number; y: number }[], rgb = '255,59,59', k = 1, alpha = 1, core = '255,225,220') {
  if (pts.length < 2 || alpha <= 0) return;
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  for (const [wd, al] of [[26, 0.035], [15, 0.07], [8, 0.16], [4.2, 0.45]] as const) {
    c.strokeStyle = `rgba(${rgb},${al * alpha})`; c.lineWidth = wd * k; c.stroke();
  }
  c.strokeStyle = `rgba(${core},${0.95 * alpha})`; c.lineWidth = 1.6 * k; c.stroke();
  c.restore();
}

// ---------------- labels ----------------
/** Options kept for old callers; labels are always the plain style now. */
export type TagOpts = { fill?: string; border?: string; upper?: boolean; font?: string; pad?: number };
/**
 * Plain label in the picture: sentence case, Atkinson 600, small, light text on a subtle dark backing with 4 px corners.
 * `color` sets the text colour (light text by default).
 */
export function pill(c: C2, text: string, x: number, y: number, color: string = TEXT, align: CanvasTextAlign = 'center', size = 13, _weight = 600, _o: TagOpts = {}) {
  c.save();
  size = Math.min(size, 14);
  c.font = `600 ${size}px ${BODY}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  const wd = c.measureText(text).width, pad = 6;
  let x0 = align === 'center' ? x - wd / 2 : align === 'left' ? x : x - wd;
  // keep the label inside the canvas (labels are drawn in CSS pixel space)
  const cw = c.canvas.clientWidth || c.canvas.width;
  x0 = Math.max(4 + pad, Math.min(x0, cw - wd - 4 - pad));
  const bh = Math.round(size * 1.6);
  c.fillStyle = 'rgba(16,17,22,0.78)';
  c.beginPath(); c.roundRect(Math.round(x0 - pad), Math.round(y - bh / 2), Math.round(wd + pad * 2), bh, 4); c.fill();
  c.fillStyle = color; c.fillText(text, x0, y + 0.5);
  c.restore();
}

// ---------------- backgrounds ----------------
/** Back wall of the dark room: one flat colour. */
export function drawWall(c: C2, x: number, y: number, w: number, h: number, _seed = 7, top = '#121318', _bottom?: string) {
  c.fillStyle = top; c.fillRect(x, y, w, h);
}

/** Bench: a flat top between yBack and yFront, then a flat front face down to yBottom. */
export function drawTable(c: C2, x0: number, x1: number, yBack: number, yFront: number, yBottom: number, _seed = 3) {
  c.fillStyle = '#1e1f25'; c.fillRect(x0, yBack, x1 - x0, yFront - yBack);
  c.fillStyle = '#34363f'; c.fillRect(x0, yFront, x1 - x0, 1.5);
  c.fillStyle = '#0f1014'; c.fillRect(x0, yFront + 1.5, x1 - x0, yBottom - yFront - 1.5);
}

/** Flat elliptical contact shadow under an object resting on a surface. */
export function contactShadow(c: C2, x: number, y: number, rx: number, ry: number, a = 0.45) {
  c.save(); c.fillStyle = `rgba(0,0,0,${a})`;
  c.beginPath(); c.ellipse(x, y, rx * 0.8, ry * 0.7, 0, 0, Math.PI * 2); c.fill(); c.restore();
}

// ---------------- stands and devices (flat shapes) ----------------
const METAL = '#5d5f68', DARK = '#2c2e35';

/** A vertical rod, as in a lab stand. */
export function drawRod(c: C2, x: number, yTop: number, yBase: number, r = 4) {
  c.fillStyle = METAL; c.fillRect(x - r, yTop, r * 2, yBase - yTop);
}
/** Flat base plate of a stand. */
export function drawBase(c: C2, x: number, y: number, w: number, depth: number) {
  c.fillStyle = DARK; c.beginPath(); c.roundRect(x - w / 2, y - depth * 0.6, w, depth * 0.6 + 4, 3); c.fill();
}

/** Laser pointer. (x, y) is the lens; the body points back along -angle. L is the total length. */
export function drawLaser(c: C2, x: number, y: number, ang: number, L: number, on: boolean, _t = 0) {
  const r = Math.max(4, L * 0.085);
  c.save(); c.translate(x, y); c.rotate(ang);
  c.fillStyle = '#3a3c44'; c.beginPath(); c.roundRect(-L, -r, L, r * 2, r * 0.6); c.fill();
  c.fillStyle = '#7a7c85'; c.fillRect(-L * 0.12, -r, L * 0.1, r * 2);
  c.fillStyle = '#e63b2e'; c.fillRect(-L * 0.45, -r - 2, L * 0.1, 2);
  c.fillStyle = on ? '#ffd0d0' : '#3a0b10';
  c.beginPath(); c.ellipse(0, 0, Math.max(1.5, r * 0.18), r * 0.5, 0, 0, Math.PI * 2); c.fill();
  c.restore();
  if (on) { bloom(c, x, y, r * 6, '255,59,59', 0.9); bloom(c, x, y, r * 1.8, '255,220,220', 0.9); }
}

/** Torch (flashlight): flat grey body and a wider head. (x, y) is the centre of the lens; L is the length. */
export function drawTorch(c: C2, x: number, y: number, ang: number, L: number, on: boolean, _t = 0) {
  const r = L * 0.11, R = L * 0.22;
  c.save(); c.translate(x, y); c.rotate(ang);
  c.fillStyle = '#4a4c55'; c.beginPath(); c.roundRect(-L, -r, L * 0.75, r * 2, 3); c.fill();
  c.fillStyle = '#6b6d76';
  c.beginPath(); c.moveTo(-L * 0.3, -r); c.lineTo(-L * 0.06, -R); c.lineTo(0, -R); c.lineTo(0, R); c.lineTo(-L * 0.06, R); c.lineTo(-L * 0.3, r); c.closePath(); c.fill();
  const lr = R * 0.9, lw = Math.max(3, R * 0.28);
  c.fillStyle = on ? '#fff6cf' : '#2a2b31';
  c.beginPath(); c.ellipse(0, 0, lw, lr, 0, 0, Math.PI * 2); c.fill();
  c.restore();
  if (on) { bloom(c, x, y, R * 5, '255,224,138', 0.75); bloom(c, x, y, R * 1.6, '255,250,230', 0.9); }
}

/** Small stand under a device: a rod down to a flat foot on the table. */
export function drawDeviceStand(c: C2, x: number, yDevice: number, yTable: number, size: number) {
  drawRod(c, x, yDevice, yTable - size * 0.1, Math.max(2, size * 0.07));
  c.fillStyle = DARK; c.beginPath(); c.ellipse(x, yTable - size * 0.06, size * 0.7, size * 0.16, 0, 0, Math.PI * 2); c.fill();
}

// ---------------- task completion ----------------
/**
 * Wrap a task list so that completing a task calls `onNew` the first time.
 * The shared mission bar gives the feedback (it flashes green), so nothing else is shown here.
 */
export function celebrating(
  tasks: { el: HTMLElement; complete(id: string): void },
  _list: { id: string; label: string }[],
  ctx: { isDone(id: string): boolean },
  _wrap: () => HTMLElement,
  onNew?: (id: string) => void,
) {
  return (id: string) => {
    const fresh = !ctx.isDone(id);
    tasks.complete(id);
    if (fresh) onNew?.(id);
  };
}
