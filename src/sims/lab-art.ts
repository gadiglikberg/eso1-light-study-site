// Shared drawing kit for the lab canvases (materials, beam, mirror, mirror puzzles, shadow).
// Illustrated devices (laser pointer, torch, stands), glowing light, room backdrops,
// success bursts and an animation loop that pauses when the canvas is off-screen.
import { addStyle } from '../ui';

// Canvas fonts follow docs/DESIGN.md: Space Mono for labels/readouts, Bricolage for titles and big numbers,
// Atkinson for sentences. The families are loaded by the page's @font-face rules.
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
/** Inline label on a canvas: a square tag (solid black block, 2 px rule, mono uppercase), never a rounded pill. */
export type TagOpts = { fill?: string; border?: string; upper?: boolean; font?: string; pad?: number };
export function pill(c: C2, text: string, x: number, y: number, color: string = TEXT, align: CanvasTextAlign = 'center', size = 13, weight = 700, o: TagOpts = {}) {
  c.save();
  // Mono labels are uppercase; formula-like labels ("i = 40°") keep their case so the symbols stay right.
  const upper = o.upper ?? !/[=]/.test(text);
  const t = upper ? text.toUpperCase() : text;
  c.font = `${weight} ${size}px ${o.font ?? MONO}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  const ls = (c as C2 & { letterSpacing?: string });
  if ('letterSpacing' in c && !o.font) ls.letterSpacing = `${(size * 0.05).toFixed(1)}px`;
  const wd = c.measureText(t).width;
  const pad = o.pad ?? Math.round(size * 0.55);
  let x0 = align === 'center' ? x - wd / 2 : align === 'left' ? x : x - wd;
  // keep the label inside the canvas (labels are drawn in CSS pixel space)
  const cw = c.canvas.clientWidth || c.canvas.width;
  x0 = Math.max(4 + pad, Math.min(x0, cw - wd - 4 - pad));
  const bh = Math.round(size * 1.75), bx = Math.round(x0 - pad) + 1, by = Math.round(y - bh / 2) + 1;
  c.fillStyle = o.fill ?? '#0b0c10'; c.fillRect(bx, by, Math.round(wd + pad * 2), bh);
  c.strokeStyle = o.border ?? color; c.lineWidth = 2; c.strokeRect(bx, by, Math.round(wd + pad * 2), bh);
  c.fillStyle = color; c.fillText(t, x0, y + 1.5);
  c.restore();
}
/** "Not to scale" (or another note) in small mono text on a black tag with a grey rule. */
export function smallNote(c: C2, text: string, x: number, y: number, align: CanvasTextAlign = 'right') {
  pill(c, text, x, y, MUTED, align, 12, 700, { border: LINE });
}
/** Big announcement block (level title, solved): solid colour block, ink text in the display face. */
export function bigTag(c: C2, text: string, x: number, y: number, fill: string, size = 22, ink = '#14110f') {
  pill(c, text, x, y, ink, 'center', size, 800, { fill, border: '#0b0c10', font: DISPLAY, upper: false, pad: Math.round(size * 0.6) });
}

// ---------------- backgrounds ----------------
/** Back wall of the dark lab: neutral charcoal, faint halftone dot screen like a printed plate. */
export function drawWall(c: C2, x: number, y: number, w: number, h: number, seed = 7, top = '#111216', bottom = '#191a1f') {
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, top); g.addColorStop(1, bottom);
  c.fillStyle = g; c.fillRect(x, y, w, h);
  const r = rng(seed);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  // halftone screen
  c.fillStyle = 'rgba(255,255,255,0.028)';
  for (let py = y + 2; py < y + h; py += 6) for (let px = x + ((py / 6) % 2 ? 3 : 0); px < x + w; px += 6) c.fillRect(px, py, 1.2, 1.2);
  // faint vertical plaster streaks, drawn like ink hatching
  for (let i = 0; i < w / 90; i++) {
    const sx = x + r() * w;
    c.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.08})`; c.fillRect(sx, y, 1, h);
  }
  c.restore();
}

/** Lab bench seen slightly from above: top surface between yBack and yFront, then the front edge. Ink line work on the edges. */
export function drawTable(c: C2, x0: number, x1: number, yBack: number, yFront: number, yBottom: number, seed = 3) {
  const top = c.createLinearGradient(0, yBack, 0, yFront);
  top.addColorStop(0, '#24252b'); top.addColorStop(1, '#1b1c21');
  c.fillStyle = top; c.fillRect(x0, yBack, x1 - x0, yFront - yBack);
  // grain of the laminate: thin ink strokes
  const r = rng(seed);
  c.save(); c.beginPath(); c.rect(x0, yBack, x1 - x0, yFront - yBack); c.clip();
  for (let i = 0; i < 18; i++) {
    const y = yBack + r() * (yFront - yBack);
    c.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.3)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x0, y);
    for (let x = x0; x <= x1; x += 40) c.lineTo(x, y + Math.sin(x * 0.01 + i) * 1.2);
    c.stroke();
  }
  c.restore();
  // back edge where bench meets wall: a hard ink line
  c.fillStyle = '#000'; c.fillRect(x0, yBack - 1, x1 - x0, 2);
  // front edge: a 2 px rule, then the dark face
  c.fillStyle = '#55586a'; c.fillRect(x0, yFront, x1 - x0, 2);
  c.fillStyle = '#0e0f12'; c.fillRect(x0, yFront + 2, x1 - x0, yBottom - yFront - 2);
  // hatching on the front face
  c.save(); c.beginPath(); c.rect(x0, yFront + 2, x1 - x0, yBottom - yFront - 2); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.035)'; c.lineWidth = 1;
  for (let x = x0 - (yBottom - yFront); x < x1; x += 7) { c.beginPath(); c.moveTo(x, yBottom); c.lineTo(x + (yBottom - yFront), yFront); c.stroke(); }
  c.restore();
}

/** Darken the corners (the room is dark; this is scene lighting, not UI). */
export function vignette(c: C2, w: number, h: number, k = 0.55) {
  const g = c.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.hypot(w, h) * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${k})`);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}

/** Flat elliptical contact shadow under an object resting on a surface. */
export function contactShadow(c: C2, x: number, y: number, rx: number, ry: number, a = 0.55) {
  c.save(); c.fillStyle = `rgba(0,0,0,${a})`;
  c.beginPath(); c.ellipse(x + rx * 0.08, y, rx * 0.8, ry * 0.7, 0, 0, Math.PI * 2); c.fill(); c.restore();
}

// ---------------- metal helpers ----------------
function metal(c: C2, y0: number, y1: number, tone: 'steel' | 'dark' | 'chrome' = 'steel') {
  const g = c.createLinearGradient(0, y0, 0, y1);
  const s = tone === 'chrome'
    ? ['#2a2b30', '#f5f3ec', '#a3a29c', '#4d4e54', '#17181c']
    : tone === 'dark' ? ['#141519', '#5d5e64', '#2e2f35', '#1d1e23', '#0c0d10']
      : ['#1c1d22', '#d6d4cc', '#8a8984', '#34353b', '#141519'];
  [0, 0.28, 0.45, 0.75, 1].forEach((o, i) => g.addColorStop(o, s[i]));
  return g;
}

/** A vertical chrome rod with a heavy base, as in a lab clamp stand. */
export function drawRod(c: C2, x: number, yTop: number, yBase: number, r = 4) {
  const g = c.createLinearGradient(x - r, 0, x + r, 0);
  g.addColorStop(0, '#2a2b30'); g.addColorStop(0.35, '#eeece4'); g.addColorStop(0.6, '#8f8e88'); g.addColorStop(1, '#1e1f24');
  c.fillStyle = g; c.fillRect(x - r, yTop, r * 2, yBase - yTop);
  c.strokeStyle = '#000'; c.lineWidth = 1; c.strokeRect(x - r, yTop, r * 2, yBase - yTop);
}
/** Heavy rectangular base plate seen slightly from above. */
export function drawBase(c: C2, x: number, y: number, w: number, depth: number) {
  contactShadow(c, x, y + 3, w * 0.7, depth * 0.9, 0.6);
  c.fillStyle = '#131418'; c.fillRect(x - w / 2, y - depth * 0.6, w, depth * 0.6 + 6);
  c.strokeStyle = '#000'; c.lineWidth = 1.5; c.strokeRect(x - w / 2, y - depth * 0.6, w, depth * 0.6 + 6);
  c.fillStyle = '#3e3f45'; c.beginPath();
  c.moveTo(x - w / 2 + 6, y - depth); c.lineTo(x + w / 2 + 2, y - depth); c.lineTo(x + w / 2, y - depth * 0.55); c.lineTo(x - w / 2, y - depth * 0.55); c.closePath(); c.fill();
  c.strokeStyle = '#000'; c.stroke();
  c.fillStyle = 'rgba(242,239,230,0.35)'; c.fillRect(x - w / 2, y - depth * 0.55, w, 1);
}

// ---------------- devices ----------------
/**
 * Laser pointer. (x, y) is the lens; the body points back along -angle. L is the total length.
 * `on` lights the lens. When off, a tiny red standby light glows on the body.
 */
export function drawLaser(c: C2, x: number, y: number, ang: number, L: number, on: boolean, t = 0) {
  const r = Math.max(4, L * 0.085);
  c.save(); c.translate(x, y); c.rotate(ang);
  // hard offset shadow
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.roundRect(-L + r * 0.5, -r + r * 0.9, L * 0.98, r * 2, r); c.fill();
  // body
  c.fillStyle = metal(c, -r, r, 'dark'); c.beginPath(); c.roundRect(-L, -r, L * 0.86, r * 2, r); c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke();
  // knurled grip
  c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 1;
  for (let i = 0; i < 7; i++) { const gx = -L * 0.82 + i * L * 0.035; c.beginPath(); c.moveTo(gx, -r * 0.95); c.lineTo(gx, r * 0.95); c.stroke(); }
  c.strokeStyle = 'rgba(242,239,230,0.2)';
  for (let i = 0; i < 7; i++) { const gx = -L * 0.82 + i * L * 0.035 + 1; c.beginPath(); c.moveTo(gx, -r * 0.9); c.lineTo(gx, r * 0.2); c.stroke(); }
  // end cap
  c.fillStyle = metal(c, -r, r, 'chrome'); c.beginPath(); c.roundRect(-L, -r * 0.92, L * 0.05, r * 1.84, r * 0.3); c.fill();
  // front collar and nose
  c.fillStyle = metal(c, -r * 1.08, r * 1.08, 'chrome'); c.beginPath(); c.rect(-L * 0.16, -r * 1.08, L * 0.13, r * 2.16); c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 1.2; c.stroke();
  c.fillStyle = metal(c, -r * 0.8, r * 0.8, 'steel');
  c.beginPath(); c.moveTo(-L * 0.035, -r * 0.95); c.lineTo(0, -r * 0.62); c.lineTo(0, r * 0.62); c.lineTo(-L * 0.035, r * 0.95); c.closePath(); c.fill(); c.stroke();
  // pocket clip
  c.strokeStyle = '#d6d4cc'; c.lineWidth = Math.max(1.2, r * 0.22); c.lineCap = 'butt';
  c.beginPath(); c.moveTo(-L * 0.93, -r - 1); c.lineTo(-L * 0.62, -r - 1); c.stroke();
  // push button: laser red
  c.fillStyle = on ? '#9c2117' : '#e63b2e'; c.fillRect(-L * 0.42, -r - (on ? 1 : 2.5), L * 0.1, 3 + (on ? 0 : 1.5));
  // specular line
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = Math.max(1, r * 0.25);
  c.beginPath(); c.moveTo(-L * 0.95, -r * 0.45); c.lineTo(-L * 0.2, -r * 0.45); c.stroke();
  // lens
  c.fillStyle = on ? '#ffd0d0' : '#3a0b10';
  c.beginPath(); c.ellipse(0, 0, Math.max(1.5, r * 0.18), r * 0.48, 0, 0, Math.PI * 2); c.fill();
  c.restore();
  if (on) { bloom(c, x, y, r * 6, '255,59,59', 0.9); bloom(c, x, y, r * 1.8, '255,220,220', 0.9); }
  else {
    // standby light near the back (a real light, so it may glow)
    const p = 0.55 + 0.45 * Math.sin(t * 2.4);
    const bx = x - Math.cos(ang) * L * 0.27 - Math.sin(ang) * -r * 0.15, by = y - Math.sin(ang) * L * 0.27 + Math.cos(ang) * -r * 0.15;
    c.fillStyle = `rgba(255,70,60,${0.6 + 0.4 * p})`; c.beginPath(); c.arc(bx, by, Math.max(1.6, r * 0.2), 0, Math.PI * 2); c.fill();
    bloom(c, bx, by, r * 1.6, '255,59,59', 0.45 * p);
  }
}

/** Torch (flashlight): torch-yellow body with ink outline, steel head. (x, y) is the centre of the lens; L is the length. */
export function drawTorch(c: C2, x: number, y: number, ang: number, L: number, on: boolean, t = 0) {
  const r = L * 0.11, R = L * 0.22;
  c.save(); c.translate(x, y); c.rotate(ang);
  // hard offset shadow
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(-L + r * 0.5, -r + r * 0.8, L * 0.7, r * 2);
  // body: flat yellow with one darker band for form
  c.fillStyle = '#ffcf33'; c.fillRect(-L, -r, L * 0.72, r * 2);
  c.fillStyle = '#d9a514'; c.fillRect(-L, r * 0.35, L * 0.72, r * 0.65);
  c.strokeStyle = '#0b0c10'; c.lineWidth = 2; c.strokeRect(-L, -r, L * 0.72, r * 2);
  // rubber grip ribs
  c.fillStyle = '#14110f';
  for (let i = 0; i < 6; i++) c.fillRect(-L * 0.86 + i * L * 0.06, -r, L * 0.025, r * 2);
  // tail cap
  c.fillStyle = '#14110f'; c.fillRect(-L * 1.01, -r * 1.05, L * 0.07, r * 2.1);
  c.strokeStyle = '#55586a'; c.lineWidth = 1; c.strokeRect(-L * 1.01, -r * 1.05, L * 0.07, r * 2.1);
  // switch
  c.fillStyle = '#14110f'; c.fillRect(-L * 0.5, -r - 3, L * 0.1, 4);
  c.fillStyle = on ? '#e63b2e' : '#55586a'; c.fillRect(-L * 0.485, -r - 2.6, L * 0.07, 2);
  // flared neck
  c.fillStyle = metal(c, -R, R, 'steel');
  c.beginPath(); c.moveTo(-L * 0.3, -r); c.lineTo(-L * 0.08, -R); c.lineTo(-L * 0.08, R); c.lineTo(-L * 0.3, r); c.closePath(); c.fill();
  c.strokeStyle = '#0b0c10'; c.lineWidth = 2; c.stroke();
  // bezel
  c.fillStyle = metal(c, -R * 1.04, R * 1.04, 'chrome'); c.fillRect(-L * 0.09, -R * 1.04, L * 0.09, R * 2.08);
  c.strokeStyle = '#0b0c10'; c.lineWidth = 2; c.strokeRect(-L * 0.09, -R * 1.04, L * 0.09, R * 2.08);
  // lens face (seen at an angle)
  const lr = R * 0.9, lw = Math.max(3, R * 0.28);
  if (on) {
    const lg = c.createRadialGradient(0, 0, 0, 0, 0, lr);
    lg.addColorStop(0, '#fffdf0'); lg.addColorStop(0.45, '#fff0b0'); lg.addColorStop(1, '#ffcf33');
    c.fillStyle = lg;
  } else c.fillStyle = '#2a2b31';
  c.beginPath(); c.ellipse(0, 0, lw, lr, 0, 0, Math.PI * 2); c.fill();
  if (!on) { c.strokeStyle = '#55586a'; c.lineWidth = 1; c.beginPath(); c.ellipse(0, 0, lw * 0.6, lr * 0.55, 0, 0, Math.PI * 2); c.stroke(); }
  c.restore();
  if (on) { bloom(c, x, y, R * 5, '255,224,138', 0.75); bloom(c, x, y, R * 1.6, '255,250,230', 0.9); }
  void t;
}

/** Small lab stand under a device: rod down to a round base on the table. */
export function drawDeviceStand(c: C2, x: number, yDevice: number, yTable: number, size: number) {
  contactShadow(c, x, yTable + 2, size * 1.1, size * 0.28, 0.6);
  drawRod(c, x, yDevice, yTable - size * 0.12, Math.max(2.5, size * 0.09));
  c.fillStyle = '#3e3f45'; c.beginPath(); c.ellipse(x, yTable - size * 0.06, size * 0.8, size * 0.2, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = 'rgba(242,239,230,0.3)'; c.fillRect(x - size * 0.6, yTable - size * 0.16, size * 1.2, 1);
  // cradle
  c.fillStyle = '#2a2b31'; c.fillRect(x - size * 0.35, yDevice - 2, size * 0.7, size * 0.22);
  c.strokeStyle = '#000'; c.lineWidth = 1.5; c.strokeRect(x - size * 0.35, yDevice - 2, size * 0.7, size * 0.22);
}

// ---------------- particles and success ----------------
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; rgb: string };
type Ring = { x: number; y: number; life: number; max: number; r: number; rgb: string };
/** Burst of light particles (drawn with additive blending). */
export class Sparks {
  ps: Spark[] = []; rings: Ring[] = [];
  burst(x: number, y: number, rgb = '255,207,51', n = 46, speed = 160) {
    this.rings.push({ x, y, life: 0, max: 0.8, r: speed * 0.55, rgb });
    if (reducedMotion()) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.9);
      this.ps.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.6 + Math.random() * 0.7, r: 1 + Math.random() * 2.2, rgb: Math.random() < 0.3 ? '255,255,240' : rgb });
    }
  }
  get active() { return this.ps.length > 0 || this.rings.length > 0; }
  step(dt: number) {
    for (const p of this.ps) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2.2 * dt; p.vy = p.vy * (1 - 2.2 * dt) + 40 * dt; }
    for (const r of this.rings) r.life += dt;
    this.ps = this.ps.filter(p => p.life < p.max); this.rings = this.rings.filter(r => r.life < r.max);
  }
  draw(c: C2) {
    if (!this.active) return;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      const k = r.life / r.max;
      c.strokeStyle = `rgba(${r.rgb},${0.7 * (1 - k)})`; c.lineWidth = 3 * (1 - k) + 0.5;
      c.beginPath(); c.arc(r.x, r.y, 6 + r.r * easeOut(k), 0, Math.PI * 2); c.stroke();
    }
    for (const p of this.ps) {
      const k = 1 - p.life / p.max;
      c.fillStyle = `rgba(${p.rgb},${k})`; c.beginPath(); c.arc(p.x, p.y, p.r * (0.6 + k * 0.6), 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
}

const TICK_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" fill="#5fe39a" stroke="#0b0c10" stroke-width="2"/><path d="M5.5 12.5l4.2 4.2 8.6-9.4" fill="none" stroke="#0b0c10" stroke-width="3" stroke-linecap="square"/></svg>';

function labStyles() {
  addStyle('lab-art', `
    .lab-art-toast{position:absolute;left:50%;top:14px;z-index:3;display:flex;gap:10px;align-items:center;width:max-content;max-width:min(92%,520px);
      padding:7px 14px 7px 8px;background:#0b0c10;border:3px solid #5fe39a;outline:1px solid #0b0c10;color:#f2efe6;
      font-family:var(--font);font-size:.92rem;line-height:1.25;pointer-events:none;opacity:0;
      transform:translate(-50%,0) rotate(-3.5deg) scale(1.35);transition:opacity .1s ease-out,transform .14s ease-out}
    .lab-art-toast.show{opacity:1;transform:translate(-50%,0) rotate(-3.5deg) scale(1)}
    .lab-art-toast b{font-family:var(--mono);font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:#5fe39a;white-space:nowrap;font-size:.95rem}
    .lab-art-toast svg{flex:none}
    @media (max-width:600px){.lab-art-toast{font-size:.84rem;top:10px}}
    .tasks li.lab-art-just{animation:lab-art-pop .6s steps(3,end)}
    .tasks li.lab-art-just::before{animation:lab-art-tick .14s ease-out}
    @keyframes lab-art-pop{0%{background:#2b2408;box-shadow:-6px 0 0 #2b2408}100%{background:transparent;box-shadow:none}}
    @keyframes lab-art-tick{0%{transform:scale(1.9) rotate(-14deg)}100%{transform:none}}
    @media (prefers-reduced-motion: reduce){.lab-art-toast,.tasks li.lab-art-just,.tasks li.lab-art-just::before{animation:none!important;transition:none!important}}
  `);
}

/** Show a short "task done" badge over the canvas. */
export function celebrate(wrap: HTMLElement, label: string) {
  labStyles();
  const t = document.createElement('div');
  t.className = 'lab-art-toast'; t.setAttribute('role', 'status');
  t.innerHTML = TICK_SVG;
  const b = document.createElement('b'); b.textContent = 'Task done.';
  const s = document.createElement('span'); s.textContent = label;
  t.append(b, s); wrap.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => t.classList.remove('show'), 2600);
  setTimeout(() => t.remove(), 3000);
}

/**
 * Wrap a task list so that completing a task for the first time shows the badge,
 * animates the tick in the list and calls `onNew` (for a canvas burst).
 */
export function celebrating(
  tasks: { el: HTMLElement; complete(id: string): void },
  list: { id: string; label: string }[],
  ctx: { isDone(id: string): boolean },
  wrap: () => HTMLElement,
  onNew?: (id: string) => void,
) {
  labStyles();
  return (id: string) => {
    const fresh = !ctx.isDone(id);
    tasks.complete(id);
    if (!fresh) return;
    const i = list.findIndex(t => t.id === id);
    const li = tasks.el.querySelectorAll('li')[i];
    if (li) { li.classList.remove('lab-art-just'); void (li as HTMLElement).offsetWidth; li.classList.add('lab-art-just'); }
    celebrate(wrap(), list[i]?.label ?? '');
    onNew?.(id);
  };
}
