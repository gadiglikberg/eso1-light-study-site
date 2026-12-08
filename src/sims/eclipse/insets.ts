// The two 2D inset views: the sky from your place, and the Moon's phase seen from the Earth.
import { ECL, SUN, sunHiddenAt, norm3, sub3, dot3, clamp, type V3 } from '../../physics';
import { cross3, scale3, add3, moonAlbedo, type GroundView } from './model';
import { canvasTag } from '../sky-view';

type C2 = CanvasRenderingContext2D;
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t);
const rgb = (c: number[], a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

// fixed little star patterns (deterministic)
const STARS = Array.from({ length: 46 }, (_, i) => { const s = Math.sin(i * 12.9898) * 43758.5453; const t = Math.sin(i * 78.233) * 12543.123; return [s - Math.floor(s), t - Math.floor(t), (i % 5) / 5]; });

function drawStars(c: C2, w: number, h: number, alpha: number, count = STARS.length) {
  if (alpha <= 0.01) return;
  for (let i = 0; i < count; i++) {
    const [x, y, b] = STARS[i];
    c.fillStyle = `rgba(235,240,255,${alpha * (0.45 + 0.55 * b)})`;
    c.beginPath(); c.arc(x * w, y * h, 0.6 + b * 0.9, 0, Math.PI * 2); c.fill();
  }
}

/** "From your place on Earth": Sun and Moon discs at their true relative angular sizes. */
export function drawGround(c: C2, w: number, h: number, g: GroundView) {
  c.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2;
  const scale = Math.min(w, h) / 2 / 0.19;          // pixels per radian (zoomed in)
  const night = g.sunAlt < -g.sunR;
  const hidden = night ? 1 : g.hidden;
  const b = 1 - hidden;                              // sky brightness follows the sunlight that gets through
  const low = clamp(1 - g.sunAlt / 0.5, 0, 1);       // the sky is warmer when the Sun is low
  const dayTop = mix([46, 112, 205], [70, 110, 170], low * 0.6), dayLow = mix([150, 196, 238], [245, 170, 110], low * 0.8);
  const nTop = [4, 7, 20], nLow = [12, 18, 40];
  const top = mix(nTop, dayTop, b), bot = mix(nLow, dayLow, b);
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, rgb(top)); sky.addColorStop(1, rgb(bot));
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  drawStars(c, w, h, night ? 1 : clamp((0.03 - b) / 0.03, 0, 1) * 0.9, night ? STARS.length : 12);

  const total = !night && g.hidden >= 0.999;
  const sr = g.sunR * scale, mr = g.moonR * scale;
  const mx = cx + g.dx * scale, my = cy - g.dy * scale;
  if (!night) {
    // corona, only seen when the bright disc is completely covered
    if (total) {
      const cor = c.createRadialGradient(cx, cy, sr * 0.9, cx, cy, sr * 3.2);
      cor.addColorStop(0, 'rgba(255,250,235,0.95)'); cor.addColorStop(0.25, 'rgba(220,230,255,0.45)'); cor.addColorStop(1, 'rgba(200,215,255,0)');
      c.fillStyle = cor; c.beginPath(); c.arc(cx, cy, sr * 3.2, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(cx, cy); c.strokeStyle = 'rgba(235,240,255,0.25)';
      for (let i = 0; i < 18; i++) { const a = i * 0.349 + 0.2 * Math.sin(i * 3.1), L = sr * (1.6 + 0.9 * ((i * 7) % 5) / 5); c.lineWidth = 1.2; c.beginPath(); c.moveTo(Math.cos(a) * sr, Math.sin(a) * sr); c.quadraticCurveTo(Math.cos(a + 0.08) * L * 0.7, Math.sin(a + 0.08) * L * 0.7, Math.cos(a + 0.05) * L, Math.sin(a + 0.05) * L); c.stroke(); }
      c.restore();
    } else {
      const glow = c.createRadialGradient(cx, cy, sr * 0.8, cx, cy, sr * 4);
      glow.addColorStop(0, `rgba(255,245,215,${0.75 * b})`); glow.addColorStop(1, 'rgba(255,245,215,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(cx, cy, sr * 4, 0, Math.PI * 2); c.fill();
    }
    // the Sun's disc
    const sg = c.createRadialGradient(cx, cy, 0, cx, cy, sr);
    sg.addColorStop(0, '#fffdf4'); sg.addColorStop(0.75, '#fff3c8'); sg.addColorStop(1, '#ffd37a');
    c.fillStyle = sg; c.beginPath(); c.arc(cx, cy, sr, 0, Math.PI * 2); c.fill();
    // the Moon's dark disc (its near side gets no sunlight); only when it is near the Sun in the sky
    const near = g.sep < 1.2;
    if (near) {
    c.fillStyle = total ? '#05060a' : rgb(mix(top, [0, 0, 0], 0.55));
    c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.fill();
    c.setLineDash([3, 3]); c.strokeStyle = 'rgba(200,215,255,0.55)'; c.lineWidth = 1;
    c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    // a very thin ring of Sun is still bright: keep it visible
    if (g.moonR < g.sunR && g.sep + g.moonR <= g.sunR) {
      c.strokeStyle = '#fff3c8'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, sr - 0.5, 0, Math.PI * 2); c.stroke();
    }
    }
    // the Moon is somewhere else in the sky: point to it
    const off = Math.hypot(mx - cx, my - cy);
    if ((mx < -mr || mx > w + mr || my < -mr || my > h + mr) && near && g.moonAlt > 0 && off > 0) {
      const ux = (mx - cx) / off, uy = (my - cy) / off;
      const k = Math.min((w / 2 - 22) / Math.abs(ux || 1e-9), (h / 2 - 22) / Math.abs(uy || 1e-9));
      const ax = cx + ux * k, ay = cy + uy * k;
      c.fillStyle = '#f2efe6'; c.strokeStyle = '#000'; c.lineWidth = 2; c.lineJoin = 'miter'; c.beginPath();
      c.moveTo(ax + ux * 11, ay + uy * 11); c.lineTo(ax - uy * 7, ay + ux * 7); c.lineTo(ax + uy * 7, ay - ux * 7); c.closePath(); c.stroke(); c.fill();
      canvasTag(c, 'Moon', clamp(ax - ux * 34, 32, w - 32), clamp(ay - uy * 22, 14, h - 14), { align: 'center' });
    }
  }
  // the ground (horizon), seen when the Sun is low or set
  const hy = cy + g.sunAlt * scale;
  if (hy < h) {
    const gb = night ? 0.15 : 0.2 + 0.8 * b;
    const gcol = mix([6, 10, 12], [30, 52, 32], gb);
    c.fillStyle = rgb(gcol); c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) c.lineTo(x, hy - 3 - 4 * Math.sin(x * 0.035) - 3 * Math.sin(x * 0.11 + 1));
    c.lineTo(w, h); c.closePath(); c.fill();
  }
  c.textBaseline = 'alphabetic';
  if (night) {
    c.fillStyle = '#f2efe6'; c.textAlign = 'center'; c.font = '800 18px Bricolage, "Arial Black", sans-serif';
    c.fillText('It is night at your place.', cx, cy - 8);
    c.font = '14px Atkinson, Verdana, sans-serif'; c.fillStyle = '#a9a595';
    c.fillText('Click the day side of the Earth.', cx, cy + 14);
  }
  canvasTag(c, 'Zoomed view', w - 6, h - 6, { align: 'right', base: 'bottom', kind: 'muted' });
}

/** "The Moon seen from Earth": every pixel is shaded with the model's sunlight and Earth's shadow. */
export function drawPhase(c: C2, w: number, h: number, moon: V3, dpr: number, buf: { canvas?: HTMLCanvasElement; albedo?: Float32Array }) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#05060a'; c.fillRect(0, 0, w, h); // black space behind the Moon (flat)
  drawStars(c, w, h, 0.6, 20);
  const R = Math.min(w, h) * 0.36;
  const n = Math.max(8, Math.round(R * 2 * dpr));
  const cv = buf.canvas || (buf.canvas = document.createElement('canvas'));
  if (cv.width !== n || !buf.albedo) {
    cv.width = n; cv.height = n;
    // the Moon always shows us the same face, so its map in this picture never changes: compute it once
    buf.albedo = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const sx = ((i + 0.5) / n) * 2 - 1, sy = 1 - ((j + 0.5) / n) * 2, r2 = sx * sx + sy * sy;
      if (r2 <= 1) buf.albedo[j * n + i] = moonAlbedo([sx, sy, Math.sqrt(1 - r2)]);
    }
  }
  const alb = buf.albedo;
  const ic = cv.getContext('2d')!;
  const img = ic.createImageData(n, n);
  // view from the Earth's centre: f towards the Moon, screen up = north (+y), right = f x up
  const f = norm3(moon);
  let up = sub3([0, 1, 0], scale3(f, f[1])); up = norm3(up);
  const right = norm3(cross3(f, up)), towardEarth = scale3(f, -1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const sx = ((i + 0.5) / n) * 2 - 1, sy = 1 - ((j + 0.5) / n) * 2;
    const r2 = sx * sx + sy * sy;
    if (r2 > 1) continue;
    const sz = Math.sqrt(1 - r2);
    const nw = add3(add3(scale3(right, sx), scale3(up, sy)), scale3(towardEarth, sz));
    const P = add3(moon, scale3(nw, ECL.moonR));
    const L = norm3(sub3(SUN, P));
    const ndl = Math.max(0, dot3(nw, L));
    // same surface law as the 3D Moon shader: mix(ndl, 2 ndl / (ndl + ndv), 0.55)
    const shade = ndl * 0.45 + 0.55 * (2 * ndl / (ndl + Math.max(sz, 0.05) + 1e-3));
    const hid = sunHiddenAt(P, SUN, ECL.sunR, [0, 0, 0], ECL.earthR);
    const al = alb[j * n + i];
    const red = clamp((hid - 0.55) / 0.45, 0, 1); const redS = red * red * (3 - 2 * red);
    let rr = al * shade * (1 - hid) * 1.15 + al * redS * 0.62 * (0.25 + 0.75 * ndl) * 0.55;
    let gg = al * shade * (1 - hid) * 1.13 + al * redS * 0.17 * (0.25 + 0.75 * ndl) * 0.55;
    let bb = al * shade * (1 - hid) * 1.08 + al * redS * 0.06 * (0.25 + 0.75 * ndl) * 0.55;
    rr = Math.pow(1 - Math.exp(-rr * 1.6), 1 / 2.2); gg = Math.pow(1 - Math.exp(-gg * 1.6), 1 / 2.2); bb = Math.pow(1 - Math.exp(-bb * 1.6), 1 / 2.2);
    const edge = clamp((1 - Math.sqrt(r2)) * n * 0.5, 0, 1);
    const k = (j * n + i) * 4;
    img.data[k] = rr * 255; img.data[k + 1] = gg * 255; img.data[k + 2] = bb * 255; img.data[k + 3] = 255 * edge;
  }
  ic.putImageData(img, 0, 0);
  // faint outline so the Moon can be found even when its lit side faces away
  c.strokeStyle = 'rgba(160,175,210,0.35)'; c.setLineDash([3, 4]); c.lineWidth = 1;
  c.beginPath(); c.arc(w / 2, h / 2, R + 1.5, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  c.drawImage(cv, w / 2 - R, h / 2 - R, R * 2, R * 2);
}
