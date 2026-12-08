// Experiment 3: atmosphere in a beaker. A torch shines up through water; talc grains scatter the light.
import type { SimMount } from '../types';
import { el, stage2d, slider, toggle, taskList, addStyle } from '../ui';
import { GEOM, talcToMu, tracePhoton, seeded, type Photon } from './beaker-mc';
import { canvasTag, tagSize } from './sky-view';

const TASKS = [
  { id: 'beaker-clear', label: 'With no talc, get more than 90% of the light to the ceiling.' },
  { id: 'beaker-some', label: 'Add some talc so that between 30% and 80% of the light reaches the ceiling.' },
  { id: 'beaker-lots', label: 'Add a lot of talc so that less than 5% of the light reaches the ceiling.' },
];

const WINDOW = 4000;      // photons in the running average
const PER_FRAME = 140;    // photons traced every frame
const SEG_BUDGET = 2500;  // faint track segments drawn per frame (keeps phones smooth)
const FIELD_DECAY = 0.94;
const GLOW_GAIN = 0.42;
const CEIL_BINS = 220;

function param(name: string): string | null {
  const q = (location.hash.split('?')[1] || '') + '&' + location.search.slice(1);
  return new URLSearchParams(q).get(name);
}

const words = (a: number) => (a === 0 ? 'none' : a < 20 ? 'very little' : a < 45 ? 'a little' : a < 75 ? 'quite a lot' : 'a lot');

export const mount: SimMount = (root, ctx) => {
  addStyle('beaker', `
    .beaker-read { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; margin: 12px 0; }
    .beaker-read .readout { display: block; min-width: 0; margin-left: -2px; padding: 8px 12px 10px; font-size: .74rem; line-height: 1.3;
      text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
    .beaker-read .readout:first-child { margin-left: 0; border-color: var(--accent); position: relative; }
    .beaker-read .readout b { display: block; margin-top: 6px; font-family: var(--display); font-weight: 800; font-size: 2.3rem; line-height: 1;
      letter-spacing: -.02em; color: var(--ink); font-variant-numeric: tabular-nums; }
    .beaker-read .readout:first-child b { color: var(--accent); }
    .beaker-presets { gap: 0; padding: 0 2px 2px 0; }
    .sim .beaker-presets button { margin: 0 -2px -2px 0; min-height: 44px; padding: 6px 14px; }
    @media (max-width: 600px) { .beaker-read .readout { padding: 6px 8px 8px; font-size: .68rem; letter-spacing: .03em; } .beaker-read .readout b { font-size: 1.7rem; } }
  `);
  const tl = taskList(ctx, TASKS);

  let amount = 0;
  const init = Number(param('talc'));
  if (Number.isFinite(init) && init > 0) amount = Math.max(0, Math.min(100, Math.round(init)));
  let mu = talcToMu(amount);
  let showRays = param('rays') === '1';

  root.append(el('p', {}, 'A torch shines up through a beaker of water in a dark room. Add talc and watch where the light goes.'));

  const sl = slider('Amount of talc', 0, 100, amount, 1, v => setAmount(v, false), words);
  const presetBtns = [
    { label: 'No talc', v: 0 }, { label: 'A little talc', v: 25 }, { label: 'A lot of talc', v: 100 },
  ].map(p => el('button', { type: 'button', 'data-talc': p.v, class: 'beaker-preset', onclick: () => setAmount(p.v, true) }, p.label));
  const raysT = toggle('Show light rays (model)', showRays, v => { showRays = v; rays.length = 0; });
  root.append(el('div', { class: 'controls' }, sl.el, el('div', { class: 'row beaker-presets' }, ...presetBtns), raysT.el));

  const narrow = (root.clientWidth || 600) < 560;
  const stage = stage2d(root, narrow ? 1 : 16 / 9, 520);
  const c = stage.ctx;

  const rCeil = el('b', {}, '...'), rSide = el('b', {}, '...'), rDown = el('b', {}, '...');
  root.append(el('div', { class: 'beaker-read' },
    el('span', { class: 'readout' }, 'Light reaching the ceiling: ', rCeil),
    el('span', { class: 'readout' }, 'Light scattered sideways: ', rSide),
    el('span', { class: 'readout' }, 'Light sent back down: ', rDown)));
  root.append(el('p', { class: 'note' }, 'With no talc, the light goes straight up to the ceiling. With talc, the light does not disappear: the talc sends it in many directions. This is diffusion (scattering). Air does the same to sunlight, which is why the sky is bright.'));
  root.append(tl.el);

  // ---- state ----
  const rnd = seeded(12345);
  const ring = new Uint8Array(WINDOW); let ringN = 0, ringI = 0; const counts = [0, 0, 0];
  const ceil = new Float32Array(CEIL_BINS);
  const ceilCv = document.createElement('canvas'); ceilCv.width = CEIL_BINS; ceilCv.height = 1;
  const ceilCtx = ceilCv.getContext('2d')!; const ceilImg = ceilCtx.createImageData(CEIL_BINS, 1);
  let okSince: Record<string, number> = {};
  type Ray = { pts: number[]; cum: number[]; t: number; total: number };
  const rays: Ray[] = []; let lastRay = 0;
  type Speck = { x: number; y: number; r: number; ph: number };
  let specks: Speck[] = [];
  const glow = document.createElement('canvas'); const g = glow.getContext('2d')!;
  // Smooth glow: how much scattered light each small cell of water sends towards us (talc x light passing).
  const GX = 56, GY = Math.round(GX * GEOM.h / GEOM.w), cell = GEOM.w / GX;
  const field = new Float32Array(GX * GY);
  const fieldCv = document.createElement('canvas'); fieldCv.width = GX; fieldCv.height = GY;
  const fctx = fieldCv.getContext('2d')!; const img = fctx.createImageData(GX, GY);
  const addPath = (pts: number[]) => {
    for (let j = 2; j < pts.length; j += 2) {
      const ax = pts[j - 2], ay = pts[j - 1], bx = pts[j], by = pts[j + 1];
      const l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(l / (cell * 0.5))), dl = l / n;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        const i = Math.floor((x / GEOM.w + 0.5) * GX), jj = GY - 1 - Math.floor((y / GEOM.h) * GY);
        if (i >= 0 && i < GX && jj >= 0 && jj < GY) field[jj * GX + i] += dl;
      }
    }
  };

  function makeSpecks() {
    const n = Math.round(amount * 2.6);
    const r = seeded(99);
    specks = Array.from({ length: n }, () => ({ x: (r() - 0.5) * GEOM.w * 0.96, y: r() * GEOM.h * 0.98, r: 0.6 + r() * 0.9, ph: r() * 6.28 }));
  }
  function resetStats() {
    ringN = 0; ringI = 0; counts.fill(0); ceil.fill(0); field.fill(0); okSince = {}; rays.length = 0;
    g.clearRect(0, 0, glow.width, glow.height);
    rCeil.textContent = rSide.textContent = rDown.textContent = '...';
  }
  function setAmount(v: number, fromPreset: boolean) {
    amount = v; mu = talcToMu(v);
    if (fromPreset) sl.set(v);
    presetBtns.forEach(b => b.classList.toggle('on', Number(b.dataset.talc) === v));
    makeSpecks(); resetStats();
  }
  presetBtns.forEach(b => b.classList.toggle('on', Number(b.dataset.talc) === amount));

  // ---- layout (CSS pixels) ----
  let L = { s: 1, cx: 0, yBot: 0, ySurf: 0, yRim: 0, yCeil: 0, ceilH: 0, wallT: 4 };
  const layout = () => {
    const w = stage.w, h = stage.h;
    const ceilH = Math.max(18, h * 0.07);
    const waterPx = h * (narrow ? 0.5 : 0.56);
    const s = Math.min(waterPx / GEOM.h, (w * 0.7) / GEOM.w);
    const yBot = h * 0.82;
    L = { s, cx: w / 2, yBot, ySurf: yBot - GEOM.h * s, yRim: yBot - GEOM.h * s - h * 0.05, yCeil: 0, ceilH, wallT: Math.max(3, s * 0.03) };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    glow.width = Math.round(w * dpr); glow.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const X = (x: number) => L.cx + x * L.s;
  const Y = (y: number) => L.yBot - y * L.s;
  stage.onResize(() => { layout(); });
  makeSpecks();

  // ---- simulation step ----
  function step(now: number) {
    // Fade the glow a little each frame so it follows changes.
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, stage.w, stage.h);
    g.globalCompositeOperation = 'lighter';
    // Seen from the side, a stretch of beam looks bright in proportion to how much talc there is to scatter it.
    const a = Math.min(0.03, 0.012 * mu);
    for (let i = 0; i < field.length; i++) field[i] *= FIELD_DECAY;
    g.strokeStyle = `rgba(255,226,150,${a.toFixed(3)})`; g.lineWidth = Math.max(1.2, L.s * 0.012); g.lineCap = 'round';
    for (let i = 0; i < ceil.length; i++) ceil[i] *= 0.93;
    let segs = 0;
    const toCeil = (L.ySurf - (L.yCeil + L.ceilH)) / L.s; // model units from water surface to ceiling
    for (let k = 0; k < PER_FRAME; k++) {
      const rec = mu > 0 || (showRays && now - lastRay > 450 && rays.length < 6);
      const p: Photon = tracePhoton(mu, rnd, GEOM, rec);
      const code = p.exit === 'top' ? 0 : p.exit === 'side' ? 1 : 2;
      if (ringN === WINDOW) counts[ring[ringI]]--; else ringN++;
      ring[ringI] = code; counts[code]++; ringI = (ringI + 1) % WINDOW;
      if (code === 0 && p.dy > 1e-3) {
        const xc = p.x + (p.dx / p.dy) * toCeil;
        const bin = Math.floor(((X(xc)) / stage.w) * CEIL_BINS);
        if (bin >= 0 && bin < CEIL_BINS) ceil[bin] += 1;
      }
      if (!rec) continue;
      if (mu > 0) addPath(p.path);
      if (a > 0.002 && segs < SEG_BUDGET && k % 4 === 0) {
        const pts = p.path; g.beginPath(); g.moveTo(X(pts[0]), Y(pts[1]));
        for (let j = 2; j < pts.length; j += 2) g.lineTo(X(pts[j]), Y(pts[j + 1]));
        g.stroke(); segs += pts.length / 2;
      }
      if (showRays && now - lastRay > 450 && rays.length < 6) {
        const pts = p.path.slice();
        if (p.exit === 'top') pts.push(p.x + (p.dx / Math.max(p.dy, 1e-3)) * toCeil, GEOM.h + toCeil);
        else { pts.push(p.x + p.dx * 0.35, p.y + p.dy * 0.35); }
        const cum = [0];
        for (let j = 2; j < pts.length; j += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]));
        rays.push({ pts, cum, t: 0, total: cum[cum.length - 1] }); lastRay = now;
      }
    }
    g.globalCompositeOperation = 'source-over';
  }

  function updateReadouts(now: number) {
    if (ringN < 400) return;
    const top = counts[0] / ringN, side = counts[1] / ringN, down = counts[2] / ringN;
    const pc = (x: number) => Math.round(x * 100) + '%';
    rCeil.textContent = pc(top); rSide.textContent = pc(side); rDown.textContent = pc(down);
    if (ringN < 1500) return;
    const check = (id: string, ok: boolean) => {
      if (!ok) { delete okSince[id]; return; }
      okSince[id] ??= now;
      if (now - okSince[id] > 1000 && !ctx.isDone(id)) tl.complete(id);
    };
    check('beaker-clear', amount === 0 && top > 0.9);
    check('beaker-some', top >= 0.3 && top <= 0.8);
    check('beaker-lots', top < 0.05);
  }

  // ---- drawing ----
  function draw(now: number, dt: number) {
    const w = stage.w, h = stage.h;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#0b0c10'; c.fillRect(0, 0, w, h); // the dark room, flat

    // ceiling strip and the light that reaches it
    c.fillStyle = '#1d2029'; c.fillRect(0, L.yCeil, w, L.ceilH);
    const binW = w / CEIL_BINS, norm = (PER_FRAME / 0.07) * (GEOM.beamHalf * 2 * L.s / binW) ** -1;
    const cd = ceilImg.data;
    for (let i = 0; i < CEIL_BINS; i++) {
      let sm = 0, sw = 0;
      for (let o = -4; o <= 4; o++) { const q = i + o; if (q < 0 || q >= CEIL_BINS) continue; const wk = 5 - Math.abs(o); sm += ceil[q] * wk; sw += wk; }
      const v = Math.min(1, (sm / sw / norm) * 1.3);
      cd[4 * i] = 255; cd[4 * i + 1] = 236; cd[4 * i + 2] = 180; cd[4 * i + 3] = Math.round(255 * v);
    }
    ceilCtx.putImageData(ceilImg, 0, 0);
    c.imageSmoothingEnabled = true; c.drawImage(ceilCv, 0, L.yCeil, w, L.ceilH);
    // soft halo below a bright spot
    const spot = ceil.reduce((m, x) => Math.max(m, x), 0) / norm;
    if (spot > 0.05) {
      let sx = 0, sw = 0; for (let i = 0; i < CEIL_BINS; i++) { sx += ceil[i] * (i + 0.5) * binW; sw += ceil[i]; }
      const hx = sx / sw, rad = Math.max(30, L.s * 0.35);
      const hg = c.createRadialGradient(hx, L.ceilH, 0, hx, L.ceilH, rad);
      hg.addColorStop(0, `rgba(255,230,160,${Math.min(0.35, spot * 0.3).toFixed(3)})`); hg.addColorStop(1, 'rgba(255,230,160,0)');
      c.fillStyle = hg; c.fillRect(hx - rad, L.ceilH, rad * 2, rad);
    }
    c.fillStyle = '#55586a'; c.fillRect(0, L.yCeil + L.ceilH, w, 2);
    canvasTag(c, 'Ceiling', 8, L.yCeil + L.ceilH / 2, { kind: 'muted' });

    // table
    const yT = Math.round(h * 0.965);
    c.fillStyle = '#15171e'; c.fillRect(0, yT, w, h - yT); c.fillStyle = '#55586a'; c.fillRect(0, yT, w, 2);

    // torch below the beaker, pointing up: flat print shapes, square corners
    const tw = Math.round(Math.max(26, GEOM.beamHalf * 2 * L.s * 1.5)), tTop = Math.round(L.yBot + L.wallT + 3), tBot = yT;
    const tx = Math.round(L.cx - tw / 2);
    c.fillStyle = '#2a2d38'; c.fillRect(tx, tTop + 6, tw, tBot - tTop - 6);
    c.strokeStyle = '#6b6e80'; c.lineWidth = 2; c.strokeRect(tx + 1, tTop + 7, tw - 2, tBot - tTop - 7);
    c.fillStyle = '#3b3d47'; c.fillRect(tx - 3, tTop, tw + 6, 9); c.strokeRect(tx - 2, tTop + 1, tw + 4, 7);
    c.fillStyle = '#ffcf33'; c.fillRect(L.cx - GEOM.beamHalf * L.s, tTop - 1, GEOM.beamHalf * 2 * L.s, 3);
    if (tBot - tTop > 20) canvasTag(c, 'Torch', tx + tw + 10, (tTop + tBot) / 2);

    // water
    const x0 = X(-GEOM.w / 2), x1 = X(GEOM.w / 2);
    c.fillStyle = 'rgba(70,120,190,0.13)'; c.fillRect(x0, L.ySurf, x1 - x0, L.yBot - L.ySurf);
    // milky tint from talc (very slight)
    if (amount > 0) { c.fillStyle = `rgba(200,210,225,${(0.0008 * amount).toFixed(3)})`; c.fillRect(x0, L.ySurf, x1 - x0, L.yBot - L.ySurf); }
    // glow of scattered light
    c.save(); c.beginPath(); c.rect(x0, L.ySurf, x1 - x0, L.yBot - L.ySurf); c.clip();
    c.globalCompositeOperation = 'lighter';
    if (mu > 0) {
      // steady-state light per cell per photon, times talc: the brightness an observer at the side sees
      const k = (mu * (1 - FIELD_DECAY)) / (PER_FRAME * cell * cell);
      const d = img.data;
      for (let i = 0; i < field.length; i++) {
        const b = 1 - Math.pow(1 + field[i] * k, -GLOW_GAIN);
        d[4 * i] = 255 * b; d[4 * i + 1] = 238 * b; d[4 * i + 2] = 200 * b; d[4 * i + 3] = 255;
      }
      fctx.putImageData(img, 0, 0);
      c.imageSmoothingEnabled = true; c.drawImage(fieldCv, x0, L.ySurf, x1 - x0, L.yBot - L.ySurf);
    }
    c.drawImage(glow, 0, 0, w, h); c.restore();
    c.globalCompositeOperation = 'source-over';
    // talc specks, drifting slowly
    for (const s of specks) {
      s.ph += dt * 0.6;
      const sx = X(s.x + Math.sin(s.ph) * 0.006), sy = Y(s.y + Math.cos(s.ph * 0.7) * 0.004);
      const inBeam = Math.abs(s.x) < GEOM.beamHalf * 1.3 ? 0.55 : 0.28;
      c.fillStyle = `rgba(235,235,225,${inBeam})`; c.fillRect(sx, sy, s.r, s.r);
    }
    // water surface
    c.strokeStyle = 'rgba(150,190,240,0.55)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0, L.ySurf); c.lineTo(x1, L.ySurf); c.stroke();

    // glass beaker
    const wt = L.wallT;
    c.strokeStyle = '#8fb3c8'; c.lineWidth = wt; c.lineJoin = 'miter';
    c.beginPath(); c.moveTo(x0 - wt / 2 - 6, L.yRim); c.lineTo(x0 - wt / 2, L.yRim + 4); c.lineTo(x0 - wt / 2, L.yBot + wt / 2);
    c.lineTo(x1 + wt / 2, L.yBot + wt / 2); c.lineTo(x1 + wt / 2, L.yRim); c.stroke();
    c.fillStyle = '#8fb3c8';
    for (let k = 1; k <= 4; k++) { const yy = Math.round(Y((GEOM.h * k) / 4.6)); c.fillRect(x1 - 12, yy, 10, 2); }
    // name tag beside the beaker: right side if it fits, else left side, else inside near the top
    const wName = amount > 0 ? 'Water + talc' : 'Water', wSz = tagSize(c, wName), wy = (L.ySurf + L.yBot) / 2;
    if (x1 + wt + 10 + wSz.w <= w - 4) canvasTag(c, wName, x1 + wt + 10, wy);
    else if (x0 - wt - 10 - wSz.w >= 4) canvasTag(c, wName, x0 - wt - 10, wy, { align: 'right' });
    else canvasTag(c, wName, L.cx, L.ySurf + 8, { align: 'center', base: 'top' });

    // optional model rays: the path of a few single bits of light
    if (showRays) {
      for (const r of rays) {
        r.t = Math.min(r.total, r.t + dt * 1.4);
        c.strokeStyle = 'rgba(255,90,90,0.85)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X(r.pts[0]), Y(r.pts[1]));
        let hx = X(r.pts[0]), hy = Y(r.pts[1]);
        for (let j = 1; j < r.cum.length; j++) {
          const ax = r.pts[2 * j - 2], ay = r.pts[2 * j - 1], bx = r.pts[2 * j], by = r.pts[2 * j + 1];
          if (r.cum[j] <= r.t) { hx = X(bx); hy = Y(by); c.lineTo(hx, hy); continue; }
          const f = (r.t - r.cum[j - 1]) / (r.cum[j] - r.cum[j - 1] || 1);
          hx = X(ax + (bx - ax) * f); hy = Y(ay + (by - ay) * f); c.lineTo(hx, hy); break;
        }
        c.stroke();
        if (r.t < r.total) { c.fillStyle = '#ffd0d0'; c.beginPath(); c.arc(hx, hy, 2.5, 0, 7); c.fill(); }
      }
      // keep finished rays for a moment, then drop them
      while (rays.length && rays[0].t >= rays[0].total && rays.length > 3) rays.shift();
      // a second row when it would run into "Not to scale" (phones)
      const rSz = tagSize(c, 'Red lines: light rays (model)'), nSz = tagSize(c, 'Not to scale');
      const ry = 8 + rSz.w + 8 > w - 8 - nSz.w ? L.ceilH + 14 + nSz.h : L.ceilH + 10;
      canvasTag(c, 'Red lines: light rays (model)', 8, ry, { base: 'top', kind: 'red' });
    }
    canvasTag(c, 'Not to scale', w - 8, L.ceilH + 10, { align: 'right', base: 'top', kind: 'muted' });
  }

  // ---- loop ----
  let raf = 0, last = performance.now(), visible = true;
  const io = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); });
  io.observe(stage.wrap);
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (visible) { step(now); updateReadouts(now); draw(now, dt); }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => { cancelAnimationFrame(raf); io.disconnect(); stage.destroy(); };
};
