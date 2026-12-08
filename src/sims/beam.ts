import type { SimMount } from '../types';
import { el, stage2d, slider, choice, toggle, taskList, addStyle } from '../ui';
import { clamp } from '../physics';
import {
  TEXT, YELLOW, animLoop, layer, bloom, glowPath, pill, drawWall, drawTable, drawRod,
  drawLaser, drawTorch, drawDeviceStand, celebrating, reducedMotion, rng,
} from './lab-art';

type Kind = 'torch' | 'laser';
const N = 900;
const K = { x: -0.45, y: -0.3 }; // screen shift for one unit of depth into the room

export const mount: SimMount = (root, ctx) => {
  addStyle('beam', `.beam-ctrls{margin:12px 0 0}.beam-ctrls button{min-height:44px}
    .beam-read{margin:10px 0 0}
    @media (max-width:600px){.beam-ctrls .ctl{flex:1 1 100%}}`);
  const hash = new URLSearchParams(location.hash.split('/')[3] || '');
  let kind: Kind = hash.get('light') === 'laser' ? 'laser' : 'torch';
  let talc = clamp((+(hash.get('talc') ?? 0)) / 100, 0, 1);
  let showRay = hash.get('ray') === '1';
  const reduced = reducedMotion();

  const TASKS = [
    { id: 'beam-torch', label: 'Use the torch and add enough talc powder to see its beam.' },
    { id: 'beam-laser', label: 'Use the laser pointer and add enough talc powder to see its beam.' },
  ];
  const tasks = taskList(ctx, TASKS);
  root.append(tasks.el);
  const st = stage2d(root, root.clientWidth < 560 ? 1.0 : 1.9, 480);
  st.canvas.setAttribute('role', 'img');
  st.canvas.setAttribute('aria-label', 'A light source in a dark room points at a white board. Talc powder in the air makes the beam visible.');

  let lastTalc = talc, shakeUntil = 0;
  const sLight = choice<Kind>('Light', [{ value: 'torch', label: 'Torch' }, { value: 'laser', label: 'Laser pointer' }], kind, x => { kind = x; check(); });
  const sTalc = slider('Talc powder in the air', 0, 100, Math.round(talc * 100), 1, x => {
    talc = x / 100;
    if (talc > lastTalc) { sprinkle(talc - lastTalc); shakeUntil = performance.now() + 200; }
    lastTalc = talc; check();
  }, x => (x === 0 ? 'none' : x < 25 ? 'a little' : x < 60 ? 'some' : x < 85 ? 'a lot' : 'lots'));
  const tRay = toggle('Show the ray (model)', showRay, x => { showRay = x; });
  tRay.set(showRay);
  const rVis = el('p', { class: 'beam-read', 'aria-live': 'polite' });
  root.append(
    el('div', { class: 'controls beam-ctrls' }, sLight.el, sTalc.el),
    rVis,
    el('details', { class: 'more' }, el('summary', {}, 'More controls'), el('div', { class: 'row' }, tRay.el)),
    el('p', { class: 'small muted' }, 'We only see light when it hits something.'),
  );

  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap);

  // Dust specks: positions are fractions of the room. They are only seen where the beam lights them.
  const R = rng(5);
  const specks = Array.from({ length: N }, () => ({ x: R(), y: R(), r: 0.7 + R() * 1.3, ph: R() * 6.28, vy: 0.006 + R() * 0.012, vx: (R() - 0.5) * 0.01 }));
  // Powder falling from the sieve right after the slider goes up.
  let falling: { x: number; y: number; vy: number; vx: number; r: number }[] = [];
  function sprinkle(amount: number) {
    if (reduced) return;
    const n = Math.min(160, Math.round(amount * 500) + 6);
    for (let i = 0; i < n; i++) falling.push({ x: (Math.random() - 0.5) * 0.9, y: Math.random() * -0.05, vy: 0.25 + Math.random() * 0.35, vx: (Math.random() - 0.5) * 0.06, r: 0.6 + Math.random() * 1.2 });
  }

  const geom = () => {
    const { w, h } = st, narrow = w < 520;
    const yT = h * 0.82, Dz = h * 0.15, yBack = yT + K.y * Dz, yFront = yT - K.y * Dz;
    const y0 = h * (narrow ? 0.55 : 0.53);
    const L = clamp(w * 0.15, 74, 165);
    const xs = w * 0.04 + L, xb = w * (narrow ? 0.88 : 0.89);
    const hb = h * 0.17, w0 = L * 0.19;
    const halfW = (x: number) => (kind === 'torch' ? w0 + (hb - w0) * clamp((x - xs) / (xb - xs), 0, 1) : 1.4);
    const sieveX = (xs + xb) / 2 + w * 0.02, sieveY = h * (narrow ? 0.16 : 0.15), sieveR = Math.max(18, w * 0.03);
    const bz = h * 0.2, bTop = h * 0.1, bBot = yT - 8;
    return { w, h, narrow, yT, Dz, yBack, yFront, y0, L, xs, xb, hb, halfW, sieveX, sieveY, sieveR, bz, bTop, bBot };
  };
  type Geo = ReturnType<typeof geom>;
  const bp = (G: Geo, y: number, z: number) => ({ x: G.xb + K.x * z, y: y + K.y * z });

  let bg: HTMLCanvasElement | null = null, bgKey = '';
  function backdrop(G: Geo) {
    const key = `${G.w}x${G.h}`;
    if (bg && bgKey === key) return bg;
    bgKey = key;
    bg = layer(G.w, G.h, c => {
      const { w, h, yBack, yFront } = G;
      drawWall(c, 0, 0, w, yBack + 2);
      drawTable(c, 0, w, yBack, yFront, h);
    });
    return bg;
  }

  function boardPath(c: CanvasRenderingContext2D, G: Geo) {
    const a = bp(G, G.bTop, G.bz), b = bp(G, G.bTop, -G.bz), d = bp(G, G.bBot, -G.bz), e = bp(G, G.bBot, G.bz);
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y); c.closePath();
    return [a, b, d, e];
  }

  function drawBoard(c: CanvasRenderingContext2D, G: Geo) {
    // two flat legs
    for (const z of [G.bz * 0.75, -G.bz * 0.75]) {
      const f = bp(G, G.yT, z), top = bp(G, G.bBot - 4, z);
      c.fillStyle = '#5d5f68'; c.fillRect(top.x - 2, top.y, 4, f.y - top.y);
      c.fillStyle = '#2c2e35'; c.fillRect(f.x - 14, f.y - 4, 28, 5);
    }
    // the board: a flat light face, dim because the room is dark
    boardPath(c, G); c.fillStyle = '#4b4a46'; c.fill();
  }

  function onBoard(c: CanvasRenderingContext2D, G: Geo, f: () => void) {
    c.save(); boardPath(c, G); c.clip();
    c.translate(G.xb, G.y0); c.transform(K.x / 0.54, K.y / 0.54, 0, 1, 0, 0); c.scale(0.62, 1);
    f(); c.restore();
  }

  function drawSieve(c: CanvasRenderingContext2D, G: Geo, t: number) {
    const { sieveX: x, sieveY: y, sieveR: r } = G;
    const shake = !reduced && performance.now() < shakeUntil ? Math.sin(t * 60) * 2 : 0;
    drawRod(c, x + shake, 0, y - r * 0.7, 1.5);
    c.save(); c.translate(x + shake, y);
    // cup of the sieve, with talc inside and a mesh at the bottom
    c.fillStyle = '#5d5f68'; c.beginPath(); c.moveTo(-r, -r * 0.7); c.lineTo(r, -r * 0.7); c.lineTo(r * 0.85, r * 0.35); c.lineTo(-r * 0.85, r * 0.35); c.closePath(); c.fill();
    c.fillStyle = '#e6e4dc'; c.beginPath(); c.ellipse(0, -r * 0.7, r, r * 0.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#8f9199'; c.beginPath(); c.ellipse(0, r * 0.35, r * 0.85, r * 0.16, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function tag(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'center') { pill(c, text, x, y, color, align, 13); }

  let shown = talc;
  function draw(t: number, dt: number) {
    const c = st.ctx, G = geom(), { w, h, y0, xs, xb, hb, halfW, L } = G;
    const torch = kind === 'torch';
    shown += (talc - shown) * Math.min(1, dt * (reduced ? 60 : 3));
    const vis = 1 - Math.pow(1 - shown, 2.2);
    const rgb = torch ? '255,224,138' : '255,59,59';
    c.drawImage(backdrop(G), 0, 0, w, h);

    // soft light the beam throws into the dusty room
    if (vis > 0.01) {
      bloom(c, (xs + xb) / 2, y0, (xb - xs) * 0.6, rgb, (torch ? 0.1 : 0.06) * vis);
      c.save(); c.translate((xs + xb) / 2, G.yT); c.scale(1, 0.2); bloom(c, 0, 0, (xb - xs) * 0.5, rgb, (torch ? 0.14 : 0.06) * vis); c.restore();
    }

    drawSieve(c, G, t);

    // light source on its stand
    drawDeviceStand(c, xs - L * 0.45, y0 + L * (torch ? 0.11 : 0.09), G.yT, Math.max(18, L * 0.3));

    // board, with the spot where the light lands (always seen: light hits the board)
    drawBoard(c, G);
    onBoard(c, G, () => {
      if (torch) {
        bloom(c, 0, 0, hb * 2.6, '255,214,120', 0.35);
        bloom(c, 0, 0, hb * 1.25, '255,224,138', 0.95);
        bloom(c, 0, 0, hb * 0.55, '255,248,225', 0.7);
      } else {
        bloom(c, 0, 0, h * 0.16, '255,59,59', 0.3);
        bloom(c, 0, 0, h * 0.05, '255,70,60', 0.95);
        bloom(c, 0, 0, 6, '255,235,230', 1);
      }
    });

    // beam band (visible only where talc scatters light)
    if (vis > 0.01) {
      c.save(); c.globalCompositeOperation = 'lighter';
      if (torch) {
        for (let i = 0; i < 12; i++) {
          const k = 1.25 - i * 0.1;
          c.fillStyle = `rgba(${rgb},${0.045 * vis})`; c.beginPath();
          c.moveTo(xs, y0 - halfW(xs) * k); c.lineTo(xb, y0 - halfW(xb) * k); c.lineTo(xb, y0 + halfW(xb) * k); c.lineTo(xs, y0 + halfW(xs) * k); c.closePath(); c.fill();
        }
      }
      c.restore();
      if (!torch) glowPath(c, [{ x: xs, y: y0 }, { x: xb, y: y0 }], rgb, 1, 0.12 + 0.88 * vis);
    }

    // talc specks: they sparkle only inside the beam
    const n = Math.round(N * shown);
    const top = 6, bottom = G.yT - 6;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      const sp = specks[i];
      if (!reduced) {
        sp.y += sp.vy * dt; sp.x += (sp.vx + Math.sin(t * 0.5 + sp.ph) * 0.004) * dt;
        if (sp.y > 1) { sp.y = 0; sp.x = Math.random(); } if (sp.x < 0) sp.x += 1; if (sp.x > 1) sp.x -= 1;
      }
      if (i >= n) continue;
      const px = xs + sp.x * (xb - xs - 6), py = top + sp.y * (bottom - top);
      const dy = Math.abs(py - y0), hw = halfW(px);
      const f = torch ? (dy < hw ? 1 - 0.6 * (dy / hw) ** 2 : 0) : (dy < 2.6 ? 1 - dy / 3.5 : 0);
      if (f <= 0) continue;
      const tw = 1;
      c.fillStyle = torch ? `rgba(255,236,180,${(0.5 + 0.5 * f) * tw})` : `rgba(255,120,110,${(0.6 + 0.4 * f) * tw})`;
      c.beginPath(); c.arc(px, py, sp.r * (torch ? 1 : 1.35), 0, 7); c.fill();
      if (sp.r > 1.7) bloom(c, px, py, 7, torch ? '255,236,180' : '255,90,80', 0.4);
    }
    c.restore();

    // powder falling from the sieve: dim in the dark, bright where it crosses the beam
    if (falling.length) {
      c.save(); c.globalCompositeOperation = 'lighter';
      for (const p of falling) {
        p.y += p.vy * dt; p.x += p.vx * dt;
        const px = G.sieveX + p.x * G.sieveR * 2, py = G.sieveY + G.sieveR * 0.4 + p.y * h;
        const inBeam = Math.abs(py - y0) < (torch ? halfW(px) : 2.6);
        c.fillStyle = inBeam ? (torch ? 'rgba(255,240,200,.95)' : 'rgba(255,130,120,.95)') : 'rgba(220,218,210,.16)';
        c.beginPath(); c.arc(px, py, p.r, 0, 7); c.fill();
      }
      c.restore();
      falling = falling.filter(p => G.sieveY + p.y * h < G.yT);
    }

    // the light source itself
    if (torch) drawTorch(c, xs, y0, 0, L * 0.95, true);
    else drawLaser(c, xs, y0, 0, L, true);
    if (!torch) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = '#ff6a5a'; c.beginPath(); c.arc(xb, y0, 3, 0, 7); c.fill(); c.restore(); }

    tag(c, torch ? 'Torch' : 'Laser pointer', xs - L * 0.5, y0 - L * 0.3 - 18, TEXT);
    tag(c, 'White board', bp(G, G.bTop, G.bz).x + 6, Math.max(16, G.bTop + K.y * G.bz - 14), TEXT, 'center');
    tag(c, 'Talc powder', G.sieveX - G.sieveR - 8, G.sieveY - G.sieveR * 0.3, TEXT, 'right');

    // ray (model) and beam labels
    if (showRay) {
      c.save(); c.strokeStyle = '#ffffff'; c.fillStyle = '#ffffff'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(xs, y0); c.lineTo(xb - 10, y0); c.stroke();
      c.beginPath(); c.moveTo(xb - 2, y0); c.lineTo(xb - 16, y0 - 6); c.lineTo(xb - 16, y0 + 6); c.closePath(); c.fill();
      c.restore();
      const lx = xs + (xb - xs) * 0.42, hw = halfW(lx);
      c.save(); c.strokeStyle = 'rgba(242,239,230,0.75)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(lx, y0 - 2); c.lineTo(lx, y0 - hw - 22); c.moveTo(lx + 40, y0 + hw); c.lineTo(lx + 40, y0 + hw + 22); c.stroke(); c.restore();
      tag(c, 'Ray: the arrow we draw', lx, y0 - hw - 30, '#ffffff');
      tag(c, 'Beam: the real light', lx + 40, y0 + hw + 30, torch ? YELLOW : '#ff8a80');
    }
    check();
  }

  function check() {
    const visible = talc >= 0.3;
    rVis.textContent = visible ? 'Can we see the beam? Yes, the talc powder shows it.' : talc > 0 ? 'Can we see the beam? Only a little. Add more talc.' : 'Can we see the beam? No. We only see the spot on the board.';
    if (visible) complete(kind === 'torch' ? 'beam-torch' : 'beam-laser');
  }

  const loop = animLoop(st.canvas, draw);
  check();
  return () => { loop.stop(); st.destroy(); };
};
