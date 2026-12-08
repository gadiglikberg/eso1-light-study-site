import type { SimMount } from '../types';
import { el, stage2d, choice, taskList, shuffle, addStyle } from '../ui';
import { reflect, v, norm, clamp } from '../physics';
import {
  BODY, TEXT, animLoop, layer, bloom, glowPath, pill, drawWall, drawTable, drawRod, drawBase,
  drawLaser, drawTorch, drawDeviceStand, celebrating, reducedMotion,
} from './lab-art';

type Kind = 'transparent' | 'translucent' | 'opaque' | 'reflector';
type Card = { kind: Kind; name: string; label: string };
type Light = 'laser' | 'torch';

const CARDS: Record<Kind, Card> = {
  transparent: { kind: 'transparent', name: 'Clear plastic', label: 'Transparent' },
  translucent: { kind: 'translucent', name: 'Tracing paper', label: 'Semi-transparent' },
  opaque: { kind: 'opaque', name: 'Thick cardboard', label: 'Opaque' },
  reflector: { kind: 'reflector', name: 'Mirror card', label: 'Reflector' },
};
const DEFS: Record<Kind, string> = {
  transparent: 'Transparent: lets light pass through easily.',
  translucent: 'Semi-transparent (translucent): lets part of the light pass through.',
  opaque: 'Opaque: does not let light pass through.',
  reflector: 'Reflector (mirror): light does not pass through. It changes direction and goes back.',
};
const CATS = ['Transparent', 'Semi-transparent', 'Opaque', 'Reflector'];
const TILT = 16; // degrees; every card sits at the same slight tilt so none looks different
const K = { x: -0.45, y: -0.3 }; // screen shift for one unit of depth into the room (we look from the front left)

type Seg = { ax: number; ay: number; bx: number; by: number; alpha: number; d0: number; len: number; diffuse?: boolean };

export const mount: SimMount = (root, ctx) => {
  addStyle('materials', `
    .materials-ctrls{margin:12px 0 0;align-items:flex-end}.materials-ctrls button{min-height:44px}
    .materials-ctrls .ctl{min-width:0}
    .materials-read{margin:10px 0 0}
    .materials-sort{margin:16px 0 0;border-top:1px solid var(--line);padding-top:6px}
    .materials-row{display:flex;gap:8px 14px;align-items:center;padding:6px 0}
    .materials-name{min-width:84px;font-weight:700}
    .materials-name .good,.materials-name .bad{margin-left:6px}
    .materials-opts{display:flex;gap:8px;flex-wrap:wrap}
    .materials-opts button{min-height:40px;padding:6px 12px}
    .materials-row select{display:none;flex:1;min-height:44px;font:inherit;border-radius:6px;border:1.5px solid #55586a;padding:6px 8px}
    .materials-check{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:8px 0 0}
    .materials-check button{min-height:44px}
    .materials-check .good{color:var(--good)} .materials-check .bad{color:var(--bad)}
    .materials-row .good{color:var(--good)} .materials-row .bad{color:var(--bad)}
    .materials-defs{margin:6px 0 0;padding-left:18px} .materials-defs li{margin:4px 0}
    @media (max-width:700px){.materials-opts{display:none}.materials-row select{display:block}.materials-name{min-width:72px}
      .materials-ctrls .ctl{flex:1 1 100%}.materials-ctrls .ctl .row{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
      .materials-ctrls .ctl .row button{padding:8px 2px}}
  `);
  const order = shuffle<Kind>(['transparent', 'translucent', 'opaque', 'reflector']);
  let sel = -1; // -1 = no card
  let light: Light = 'laser';
  let revealed = false;
  const fired = new Set<number>();
  let showing = false;
  let t0 = 0, firing = false, finishTimer = 0, tNow = 0, flashAt = -1e9;
  const reduced = reducedMotion();

  const TASKS = [
    { id: 'materials-tested', label: 'Fire the light at all four cards.' },
    { id: 'materials-classified', label: 'Classify all four cards correctly.' },
  ];
  const tasks = taskList(ctx, TASKS);
  root.append(tasks.el);

  const st = stage2d(root, root.clientWidth < 560 ? 0.82 : 1.8, 520);
  const { canvas, ctx: g } = st;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A light aimed at a card, with a wall behind it.');

  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap, id => { if (id === 'materials-tested') showSort(); });

  const geom = () => {
    const W = st.w, H = st.h, narrow = W < 520;
    const yT = H * 0.8, Dz = H * 0.2;
    const yBack = yT + K.y * Dz, yFront = yT - K.y * Dz;
    const y0 = H * (narrow ? 0.5 : 0.46);
    const L = clamp(W * 0.15, 78, 160);
    const lx = W * 0.04 + L;
    const cx = W * (narrow ? 0.53 : 0.5);
    const clen = H * (narrow ? 0.36 : 0.42), cw = H * (narrow ? 0.26 : 0.32);
    const wx = W * (narrow ? 0.87 : 0.88);
    const corner = wx + K.x * Dz, front = wx - K.x * Dz;
    return { W, H, narrow, yT, Dz, yBack, yFront, y0, L, lx, cx, clen, cw, wx, corner, front };
  };
  type Geo = ReturnType<typeof geom>;

  // ----- static room (flat back wall, side wall, bench), cached per size -----
  let bg: HTMLCanvasElement | null = null, bgKey = '';
  function backdrop(G: Geo) {
    const key = `${G.W}x${G.H}`;
    if (bg && bgKey === key) return bg;
    bgKey = key;
    bg = layer(G.W, G.H, c => {
      const { W, H, yBack, yFront, corner, front } = G;
      drawWall(c, 0, 0, corner, yBack + 2);
      // side wall (the wall the light lands on), seen at an angle
      c.beginPath(); c.moveTo(corner, -2); c.lineTo(front, -2); c.lineTo(front, yFront); c.lineTo(corner, yBack); c.closePath();
      c.fillStyle = '#1b1c22'; c.fill();
      // end of the wall, facing us
      c.fillStyle = '#0f1014'; c.fillRect(front, 0, W - front, H);
      // bench
      c.save(); c.beginPath(); c.moveTo(0, yBack); c.lineTo(corner, yBack); c.lineTo(front, yFront); c.lineTo(front, H); c.lineTo(0, H); c.closePath(); c.clip();
      drawTable(c, 0, front, yBack, yFront, H);
      c.restore();
    });
    return bg;
  }

  function build(): { segs: Seg[]; total: number; cardHit: number; wallHit: number; wallStr: number } {
    const { y0, lx, cx, wx, L } = geom();
    const kind = sel < 0 ? null : order[sel];
    const segs: Seg[] = [];
    const add = (ax: number, ay: number, bx: number, by: number, alpha: number, diffuse = false) => {
      const len = Math.hypot(bx - ax, by - ay);
      const d0 = segs.length ? segs[segs.length - 1].d0 + segs[segs.length - 1].len : 0;
      segs.push({ ax, ay, bx, by, alpha, d0, len, diffuse });
    };
    let cardHit = -1, wallHit = -1, wallStr = 0;
    const sx = lx + (light === 'torch' ? 0 : 1);
    void L;
    if (!kind) { add(sx, y0, wx, y0, 1); wallHit = segs[0].len; wallStr = 1; }
    else {
      add(sx, y0, cx, y0, 1); cardHit = segs[0].len;
      if (kind === 'transparent') { add(cx, y0, wx, y0, 0.92); wallHit = cardHit + segs[1].len; wallStr = 0.92; }
      else if (kind === 'translucent') { add(cx, y0, wx, y0, 0.3, true); wallHit = cardHit + segs[1].len; wallStr = 0.32; }
      else if (kind === 'reflector') {
        const tr = TILT * Math.PI / 180;
        const n = v(-Math.cos(tr), -Math.sin(tr));
        const r = norm(reflect(v(1, 0), n));
        // run the reflected beam until it leaves the picture
        const tt = Math.min(r.x < 0 ? (cx + 40) / -r.x : 1e9, r.y < 0 ? (y0 + 40) / -r.y : 1e9);
        add(cx, y0, cx + r.x * tt, y0 + r.y * tt, 0.85);
      }
    }
    const total = segs.length ? segs[segs.length - 1].d0 + segs[segs.length - 1].len : 0;
    return { segs, total, cardHit, wallHit, wallStr };
  }

  // Torch beam is wide and spreads from the lens; laser is a thin line.
  const lensHalf = () => geom().L * 0.2;
  const widthAt = (d: number) => light === 'torch' ? 2 * lensHalf() + d * 0.16 : 3;

  function cone(ax: number, ay: number, ex: number, ey: number, wa: number, wb: number, rgb: string, alpha: number) {
    const len = Math.hypot(ex - ax, ey - ay) || 1, ux = (ex - ax) / len, uy = (ey - ay) / len, px = -uy, py = ux;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const k = 1.35 - i * 0.105, a = 0.026;
      g.beginPath();
      g.moveTo(ax + px * wa * k / 2, ay + py * wa * k / 2); g.lineTo(ex + px * wb * k / 2, ey + py * wb * k / 2);
      g.lineTo(ex - px * wb * k / 2, ey - py * wb * k / 2); g.lineTo(ax - px * wa * k / 2, ay - py * wa * k / 2); g.closePath();
      g.fillStyle = `rgba(${rgb},${a * alpha})`; g.fill();
    }
    g.restore();
  }

  function drawBeamSeg(s: Seg, upto: number) {
    const reach = Math.max(0, Math.min(upto - s.d0, s.len));
    if (reach <= 0) return;
    const ux = (s.bx - s.ax) / s.len, uy = (s.by - s.ay) / s.len;
    const ex = s.ax + ux * reach, ey = s.ay + uy * reach;
    const laser = light === 'laser', rgb = laser ? '255,59,59' : '255,224,138';
    if (s.diffuse) {
      // tracing paper scatters the light: a wide, dim fan of light, with a weak core
      const spread = 0.6 * reach;
      const G = geom();
      g.save(); g.globalCompositeOperation = 'lighter';
      g.beginPath(); g.rect(0, 0, G.wx, G.yT); g.clip();
      const fan = g.createRadialGradient(s.ax, s.ay, 0, s.ax, s.ay, Math.max(1, reach * 1.05));
      const fc = laser ? '255,90,80' : '255,230,170';
      fan.addColorStop(0, `rgba(${fc},0.32)`); fan.addColorStop(0.35, `rgba(${fc},0.12)`); fan.addColorStop(1, `rgba(${fc},0.03)`);
      g.fillStyle = fan;
      g.beginPath(); g.moveTo(s.ax, s.ay - 4); g.quadraticCurveTo(s.ax + reach * 0.5, s.ay - spread * 0.55, ex, ey - spread);
      g.lineTo(ex, ey + spread); g.quadraticCurveTo(s.ax + reach * 0.5, s.ay + spread * 0.55, s.ax, s.ay + 4); g.closePath(); g.fill();
      g.restore();
      if (laser) glowPath(g, [{ x: s.ax, y: s.ay }, { x: ex, y: ey }], rgb, 0.8, 0.28);
      else cone(s.ax, s.ay, ex, ey, widthAt(s.d0) * 0.6, widthAt(s.d0 + reach) * 0.9, rgb, 0.3);
      return;
    }
    if (laser) glowPath(g, [{ x: s.ax, y: s.ay }, { x: ex, y: ey }], rgb, 1, Math.min(1, s.alpha + 0.08));
    else cone(s.ax, s.ay, ex, ey, widthAt(s.d0), widthAt(s.d0 + reach), rgb, s.alpha * 1.6);
    // bright head while the light is still travelling
    if (reach < s.len && firing) bloom(g, ex, ey, laser ? 18 : widthAt(s.d0 + reach) * 0.7, laser ? '255,140,120' : '255,236,180', 0.8);
  }

  // card geometry: s runs up the card, z runs into the room
  function cardPt(G: Geo, s: number, z: number, dy = 0) {
    const tr = TILT * Math.PI / 180;
    return { x: G.cx + Math.sin(tr) * s + K.x * z, y: G.y0 - Math.cos(tr) * s + K.y * z + dy };
  }

  function cardPath(G: Geo, squash: number, dy: number) {
    const hs = G.clen / 2, hz = G.cw / 2 * squash;
    const a = cardPt(G, -hs, -hz, dy), b = cardPt(G, hs, -hz, dy), c = cardPt(G, hs, hz, dy), d = cardPt(G, -hs, hz, dy);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath();
    return [a, b, c, d];
  }

  /** Put the drawing into the card's own plane: x along the card width (towards us), y down the card. */
  function inCardPlane(G: Geo, squash: number, dy: number) {
    const tr = TILT * Math.PI / 180;
    const o = cardPt(G, 0, 0, dy);
    g.transform(-K.x * squash, -K.y * squash, -Math.sin(tr), Math.cos(tr), o.x, o.y);
  }

  function drawCard(G: Geo, kind: Kind, idx: number, known: boolean) {
    const hs = G.clen / 2, hz = G.cw / 2;
    const pts = cardPath(G, 1, 0);
    g.save(); g.clip();
    g.save(); inCardPlane(G, 1, 0);
    if (!known) {
      // mystery card: plain grey with its number
      g.fillStyle = '#3a3c44'; g.fillRect(-hz, -hs, 2 * hz, 2 * hs);
      g.fillStyle = TEXT; g.font = `700 ${Math.round(Math.min(hz * 1.1, 44))}px ${BODY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(idx + 1), 0, -hs * 0.5);
    } else {
      g.fillStyle = kind === 'transparent' ? 'rgba(160,210,255,.16)' : kind === 'translucent' ? 'rgba(236,234,224,.72)' : kind === 'opaque' ? '#8a5a30' : '#d9dbe0';
      g.fillRect(-hz, -hs, 2 * hz, 2 * hs);
    }
    g.restore(); g.restore();
    if (known && kind === 'transparent') {
      g.strokeStyle = 'rgba(200,235,255,.7)'; g.lineWidth = 1.5;
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke();
    }
  }

  function drawClamp(G: Geo) {
    const top = cardPt(G, G.clen / 2, 0);
    const zr = G.cw / 2 + 18, ay = top.y - 12;
    const rx = top.x + K.x * zr, ry = ay + K.y * zr;
    const baseY = G.yT + K.y * zr;
    drawBase(g, rx, baseY + 4, Math.max(46, G.W * 0.07), Math.max(14, G.H * 0.035));
    drawRod(g, rx, ry - 20, baseY, Math.max(2.5, G.W * 0.003));
    // arm towards us and a small jaw that holds the card
    g.strokeStyle = '#5d5f68'; g.lineWidth = 4; g.lineCap = 'butt'; g.beginPath(); g.moveTo(rx, ry); g.lineTo(top.x, ay); g.stroke();
    g.fillStyle = '#5d5f68'; g.fillRect(top.x - 8, ay - 6, 16, 20);
  }

  /** Light landing on the wall: an ellipse in the plane of the wall. */
  function wallSpot(G: Geo, r: number, rgb: string, a: number, core = 0) {
    g.save();
    g.beginPath(); g.moveTo(G.corner, -2); g.lineTo(G.front, -2); g.lineTo(G.front, G.yFront); g.lineTo(G.corner, G.yBack); g.closePath(); g.clip();
    g.translate(G.wx, G.y0); g.transform(K.x / 0.54, K.y / 0.54, 0, 1, 0, 0); g.scale(0.62, 1);
    bloom(g, 0, 0, r * 2.2, rgb, a * 0.25);
    bloom(g, 0, 0, r, rgb, a);
    if (core > 0) bloom(g, 0, 0, Math.max(4, r * 0.18), '255,245,240', core);
    g.restore();
  }
  function tablePool(x: number, y: number, rx: number, rgb: string, a: number) {
    g.save(); g.translate(x, y); g.scale(1, 0.22); bloom(g, 0, 0, rx, rgb, a); g.restore();
  }

  function draw() {
    const G = geom(), { W, H, y0, lx, cx, wx, L } = G;
    const b = build();
    g.drawImage(backdrop(G), 0, 0, W, H);
    const kind = sel < 0 ? null : order[sel];
    const laser = light === 'laser', rgb = laser ? '255,59,59' : '255,224,138';
    const shown = firing ? Math.max(0, (tNow - t0) / 1000) * W * (reduced ? 6 : 1.15) : (showing ? 1e9 : -1);
    const on = shown >= 0;

    // dim room light
    if (on) {
      bloom(g, (lx + Math.min(shown + lx, wx)) / 2, y0, W * 0.38, rgb, laser ? 0.05 : 0.09);
      tablePool(lx + W * 0.12, G.yT, W * 0.2, rgb, laser ? 0.05 : 0.16);
    }

    // light source on its stand
    drawDeviceStand(g, lx - L * 0.45, y0 + (laser ? L * 0.09 : L * 0.11), G.yT, Math.max(18, L * 0.3));
    if (laser) drawLaser(g, lx, y0, 0, L, on);
    else drawTorch(g, lx, y0, 0, L * 0.95, on);
    if (on && tNow - flashAt < 200) bloom(g, lx, y0, L * 0.9, laser ? '255,90,80' : '255,236,180', 0.5 * (1 - (tNow - flashAt) / 200));

    // clamp stand and card
    drawClamp(G);
    if (kind) drawCard(G, kind, sel, revealed);

    // beams
    if (on) {
      for (const sg of b.segs) drawBeamSeg(sg, shown);
      // what happens at the card
      if (b.cardHit >= 0 && shown >= b.cardHit && kind) {
        const hot = laser ? '255,80,70' : '255,224,138';
        if (kind === 'translucent') {
          g.save(); cardPath(G, 1, 0); g.clip();
          bloom(g, cx, y0, G.clen * 0.75, laser ? '255,120,100' : '255,236,180', 0.55);
          bloom(g, cx, y0, G.clen * 0.3, '255,250,240', 0.6);
          g.restore();
          bloom(g, cx, y0, G.clen * 0.55, laser ? '255,110,90' : '255,230,160', 0.25);
        } else if (kind === 'opaque') {
          g.save(); cardPath(G, 1, 0); g.clip(); bloom(g, cx - 2, y0, laser ? G.clen * 0.25 : G.clen * 0.45, hot, laser ? 0.6 : 0.75); g.restore();
          bloom(g, cx - 3, y0, laser ? H * 0.09 : H * 0.14, hot, 0.85);
          bloom(g, cx - 3, y0, laser ? H * 0.03 : H * 0.05, '255,220,200', 0.9);
          bloom(g, cx - 3, y0, laser ? 6 : 12, '255,250,245', 1);
        } else if (kind === 'reflector') {
          bloom(g, cx - 3, y0, laser ? H * 0.08 : H * 0.12, hot, 0.85);
          bloom(g, cx - 3, y0, laser ? H * 0.025 : H * 0.045, '255,230,225', 0.9);
          bloom(g, cx - 3, y0, laser ? 6 : 10, '255,255,255', 1);
        } else {
          bloom(g, cx, y0, laser ? 14 : 30, laser ? '255,140,140' : '255,240,200', 0.35);
          g.save(); cardPath(G, 1, 0); g.clip(); bloom(g, cx, y0, G.clen * 0.4, laser ? '255,140,140' : '255,240,200', 0.12); g.restore();
        }
      }
      if (b.wallHit >= 0 && shown >= b.wallHit) {
        const k = clamp((shown - b.wallHit) / 60, 0, 1);
        const diffuse = kind === 'translucent';
        if (!laser) {
          wallSpot(G, H * (diffuse ? 0.34 : 0.24), rgb, (diffuse ? 0.32 : 0.75) * b.wallStr * 1.6 * k, diffuse ? 0 : 0.35 * k);
          tablePool(wx - H * 0.05, G.yT + 4, H * 0.3, rgb, (diffuse ? 0.08 : 0.16) * k);
        } else if (diffuse) {
          wallSpot(G, H * 0.26, '255,70,60', 0.38 * k);
        } else {
          wallSpot(G, H * 0.09, rgb, 0.85 * b.wallStr * k, k);
          bloom(g, wx, y0, H * 0.3, '255,59,59', 0.09 * k);
          tablePool(wx - H * 0.04, G.yT + 4, H * 0.16, '255,59,59', 0.06 * k);
        }
      }
    }

    // labels
    const lab = sel < 0 ? 'No card' : revealed && kind ? `Card ${sel + 1}: ${CARDS[kind].name}` : `Card ${sel + 1}`;
    const cardTop = cardPt(G, G.clen / 2, 0);
    pill(g, laser ? 'Laser pointer' : 'Torch', lx - L * 0.5, y0 - L * 0.32 - 16, TEXT, 'center', 13);
    pill(g, 'Wall', (G.corner + G.front) / 2, Math.max(18, H * 0.06), TEXT, 'center', 13);
    pill(g, lab, cx, Math.max(18, cardTop.y - 36), TEXT, 'center', 13);
    if (kind === 'reflector' && b.cardHit >= 0 && shown >= b.cardHit && b.segs[1]) {
      const s2 = b.segs[1];
      if (shown > s2.d0 + Math.min(s2.len, W) * 0.35) {
        // above the reflected beam, a little way back towards the light
        const ux = (s2.bx - s2.ax) / s2.len, uy = (s2.by - s2.ay) / s2.len, d = (W * 0.2) / Math.abs(ux || 1);
        pill(g, 'Light goes back', s2.ax + ux * d, s2.ay + uy * d - 20, TEXT, 'center', 13);
      }
    }
  }

  // ----- controls: pick a card, fire -----
  const readout = el('p', { class: 'materials-read', 'aria-live': 'polite' }, 'Pick a card, then fire. Watch the wall.');
  const cardChoice = choice<string>('Card in the holder',
    order.map((_, i) => ({ value: String(i), label: `Card ${i + 1}` })), '-1',
    x => { sel = +x; reset(); draw(); });
  const cardBtns = [...cardChoice.el.querySelectorAll('button')];
  const cardName = (i: number) => (revealed ? `Card ${i + 1}: ${CARDS[order[i]].name}` : `Card ${i + 1}`) + (fired.has(i) ? ' ✓' : '');
  const lightChoice = choice<Light>('Light', [{ value: 'laser', label: 'Laser pointer' }, { value: 'torch', label: 'Torch' }], 'laser', x => { light = x; fireBtn.textContent = lbl(); reset(); draw(); });
  const lbl = () => light === 'laser' ? 'Fire the laser' : 'Switch on the torch';
  const fireBtn = el('button', { type: 'button', class: 'primary', onclick: () => fire() }, lbl());

  function finish() {
    if (!firing) return;
    firing = false;
    const kind = sel < 0 ? null : order[sel];
    const txt = !kind ? 'all of it' : kind === 'transparent' ? 'almost all' : kind === 'translucent' ? 'some' : 'none';
    readout.textContent = `Light reaching the wall: ${txt}.`;
    tNow = performance.now(); draw();
    if (kind) { fired.add(sel); cardBtns[sel].textContent = cardName(sel); }
    if (order.every((_, i) => fired.has(i))) complete('materials-tested');
  }
  function fire() {
    clearTimeout(finishTimer);
    showing = true; firing = true;
    t0 = performance.now(); tNow = t0; flashAt = t0;
    readout.textContent = 'Light reaching the wall: ...';
    const b = build();
    const dur = (b.total + 40) / (st.w * (reduced ? 6 : 1.15)) * 1000;
    finishTimer = window.setTimeout(finish, dur + 50);
  }
  function reset() {
    clearTimeout(finishTimer); firing = false; showing = false;
    readout.textContent = sel < 0 ? 'Pick a card, then fire. Watch the wall.' : 'Now fire the light. Watch the wall.';
  }

  // ----- classifier: one row of choices per card (a select on phones) -----
  const picked: (string | null)[] = order.map(() => null);
  const rows = order.map((_, i) => {
    const mark = el('span');
    const btns = CATS.map(c => el('button', { type: 'button', onclick: () => pick(i, c) }, c));
    const select = el('select', { 'aria-label': `Card ${i + 1}` }, el('option', { value: '' }, 'Choose...'), ...CATS.map(c => el('option', { value: c }, c)));
    select.addEventListener('change', () => pick(i, select.value || null));
    const row = el('div', { class: 'materials-row' }, el('span', { class: 'materials-name' }, `Card ${i + 1}`, mark), el('div', { class: 'materials-opts' }, ...btns), select);
    return { row, btns, select, mark };
  });
  function pick(i: number, c: string | null) {
    picked[i] = c;
    rows[i].btns.forEach(b => b.classList.toggle('on', b.textContent === c));
    rows[i].select.value = c ?? '';
    rows[i].mark.textContent = ''; rows[i].mark.className = '';
    result.textContent = '';
  }
  const result = el('span', { 'aria-live': 'polite' });
  const checkBtn = el('button', { type: 'button', onclick: () => checkSort() }, 'Check');
  const defs = el('details', { class: 'more', style: { display: 'none' } }, el('summary', {}, 'What the four words mean'),
    el('ul', { class: 'materials-defs small' }, ...(['transparent', 'translucent', 'opaque', 'reflector'] as Kind[]).map(k => el('li', {}, DEFS[k]))),
    el('p', { class: 'small muted' }, 'Medium: the material light travels through. Vacuum: no material at all.'));
  const sortBox = el('div', { class: 'materials-sort', style: { display: 'none' } },
    ...rows.map(r => r.row), el('div', { class: 'materials-check' }, checkBtn, result), defs);

  function checkSort() {
    let right = 0;
    order.forEach((k, i) => {
      const ok = picked[i] === CARDS[k].label; right += ok ? 1 : 0;
      rows[i].mark.textContent = ok ? '✓' : '✗'; rows[i].mark.className = ok ? 'good' : 'bad';
    });
    if (right === order.length) {
      result.className = 'good'; result.textContent = '✓ All four are right.';
      complete('materials-classified');
      revealed = true;
      cardBtns.forEach((b, i) => (b.textContent = cardName(i)));
      defs.style.display = '';
      draw();
    } else {
      result.className = 'bad'; result.textContent = `✗ ${right} of 4 right. Fire at the ✗ cards again.`;
    }
  }
  function showSort() {
    sortBox.style.display = '';
    // one yellow button at a time: once the cards are tested, Check becomes the main button
    fireBtn.classList.remove('primary'); checkBtn.classList.add('primary');
  }

  root.append(
    el('div', { class: 'controls materials-ctrls' }, cardChoice.el, fireBtn),
    readout,
    el('details', { class: 'more' }, el('summary', {}, 'More controls'), lightChoice.el),
    sortBox,
  );
  if (ctx.isDone('materials-tested')) showSort();

  // the loop only draws while the light is travelling
  const loop = animLoop(canvas, () => { if (firing || performance.now() - flashAt < 300) { tNow = performance.now(); draw(); } });
  st.onResize(() => { tNow = performance.now(); draw(); });
  document.fonts?.ready.then(() => draw());
  return () => { loop.stop(); clearTimeout(finishTimer); st.destroy(); };
};
