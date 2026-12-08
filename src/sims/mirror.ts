import type { SimMount } from '../types';
import { el, stage2d, slider, toggle, taskList, onDrag, addStyle } from '../ui';
import { reflect, angleFromNormal, v, clamp } from '../physics';
import { MONO, TEXT, YELLOW, CYAN, animLoop, layer, bloom, glowPath, pill, drawLaser, vignette, Sparks, celebrating, reducedMotion, rng } from './lab-art';

const RAD = Math.PI / 180;

// Fixed random tilts (degrees) for the tiny facets of the rough surface.
const FACETS = [11, -16, 6, -8, 17, -13, 9, -5, 15, -10, 4, -18, 12];

export const mount: SimMount = (root, ctx) => {
  addStyle('mirror', `.mirror-reads{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}
    .mirror-reads .readout b{font-size:1.1rem}
    .mirror-reads .readout{border-width:2px 2px 2px 10px}
    .mirror-reads .mirror-in{border-color:#ffcf33} .mirror-reads .mirror-out{border-color:#7fd4ff}
    .mirror-ctrls button{min-height:44px}`);
  const hash = new URLSearchParams(location.hash.split('/')[3] || '');
  // Signed angle: positive means the laser is on the left of the normal.
  let a = clamp(Math.round(+(hash.get('angle') ?? 40)), -85, 85);
  let showNormal = true, rough = hash.get('rough') === '1';
  const reduced = reducedMotion();

  root.append(el('p', {}, 'Drag the laser around the protractor, or use the slider. Watch the two angles.'));
  const TASKS = [
    { id: 'mirror-30', label: 'Make the incoming beam 30° from the normal.' },
    { id: 'mirror-60', label: 'Make the incoming beam 60° from the normal.' },
    { id: 'mirror-normal', label: 'Aim the beam along the normal. What does it do?' },
  ];
  const tasks = taskList(ctx, TASKS);

  const sl = slider('Angle of the incoming beam', 0, 85, Math.abs(a), 1, val => { a = (a < 0 ? -1 : 1) * val; draw(); }, val => val + '°');
  const tNormal = toggle('Show the normal', showNormal, x => { showNormal = x; draw(); });
  const tRough = toggle('Rough surface', rough, x => { rough = x; draw(); });
  tRough.set(rough);
  root.append(el('div', { class: 'controls mirror-ctrls' }, sl.el, el('div', { class: 'row' }, tNormal.el, tRough.el)));

  const rIn = el('span', { class: 'readout mirror-in' }), rOut = el('span', { class: 'readout mirror-out' });
  const st = stage2d(root, window.innerWidth < 600 ? 1.15 : 1.5, 540);
  st.canvas.style.cursor = 'grab';
  st.canvas.setAttribute('role', 'img');
  st.canvas.setAttribute('aria-label', 'A laser beam hits a flat mirror. Protractor marks show the angles from the normal.');
  root.append(el('div', { class: 'mirror-reads' }, rIn, rOut));
  const explain = el('p', { class: 'small muted' });
  root.append(explain, el('p', { class: 'note' }, 'We always measure the angles between the beam and the normal, not the mirror.'), tasks.el);

  const sparks = new Sparks();
  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap, () => sparks.burst(O.x, O.y - 4, '255,207,51', 50, 150));

  let O = { x: 0, y: 0 }, R = 100;
  // Protractor radius fits the space: min(w/2 - margin, h - margin)
  // and leaves room for the laser when it points straight down the normal.
  let LL = 60;
  const layout = () => {
    O = { x: st.w / 2, y: st.h - 40 };
    const R0 = Math.min(st.w / 2 - (st.w < 500 ? 16 : 26), O.y - 54);
    LL = clamp(R0 * 0.3, 56, 96);
    R = Math.max(70, Math.min(R0, (O.y - 8 - LL) / 0.96));
  };

  function arrow(c: CanvasRenderingContext2D, x: number, y: number, ang: number, size: number, color: string) {
    c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = color; c.strokeStyle = '#0b0c10'; c.lineWidth = 1.5; c.lineJoin = 'miter';
    c.beginPath(); c.moveTo(size, 0); c.lineTo(-size * 0.8, -size * 0.6); c.lineTo(-size * 0.8, size * 0.6); c.closePath(); c.stroke(); c.fill(); c.restore();
  }

  // bench top seen from above, cached
  let bg: HTMLCanvasElement | null = null, bgKey = '';
  function bench() {
    const key = `${st.w}x${st.h}`;
    if (bg && bgKey === key) return bg;
    bgKey = key;
    bg = layer(st.w, st.h, c => {
      const { w, h } = st;
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#111216'); g.addColorStop(1, '#1a1b20');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const r = rng(13);
      for (let i = 0; i < 60; i++) {
        const y = r() * h, al = 0.015 + r() * 0.03;
        c.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${al})` : `rgba(0,0,0,${al * 2.5})`; c.lineWidth = 0.6 + r() * 1.4;
        c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= w; x += 50) c.lineTo(x, y + Math.sin(x * 0.008 + i) * 2); c.stroke();
      }
      // a sheet of dark graph paper under the protractor: neutral grid, a heavier line every 5 squares, hard offset shadow
      layout();
      const px0 = Math.round(O.x - R - 20), py0 = Math.round(O.y - R - 16), pw = Math.round(2 * R + 40), ph = Math.round(R + 30);
      c.fillStyle = '#000'; c.fillRect(px0 + 6, py0 + 6, pw, ph);
      c.fillStyle = '#1b1c21'; c.fillRect(px0, py0, pw, ph);
      for (const [step, col] of [[12, 'rgba(242,239,230,.06)'], [60, 'rgba(242,239,230,.13)']] as const) {
        c.strokeStyle = col; c.lineWidth = 1; c.beginPath();
        for (let x = px0 + 0.5; x <= px0 + pw; x += step) { c.moveTo(x, py0); c.lineTo(x, py0 + ph); }
        for (let y = py0 + 0.5; y <= py0 + ph; y += step) { c.moveTo(px0, y); c.lineTo(px0 + pw, y); }
        c.stroke();
      }
      c.strokeStyle = '#55586a'; c.lineWidth = 2; c.strokeRect(px0 + 1, py0 + 1, pw - 2, ph - 2);
      vignette(c, w, h, 0.45);
    });
    return bg;
  }

  let tNow = 0;
  function draw() {
    layout();
    const c = st.ctx, { w, h } = st;
    c.drawImage(bench(), 0, 0, w, h);
    const small = R < 180;

    const mag = Math.abs(a), s = a < 0 ? -1 : 1;
    const sin = Math.sin(mag * RAD) * s, cos = Math.cos(mag * RAD);
    const n = v(0, -1);
    const dIn = v(sin, cos);               // the beam travels down towards the mirror
    const dOut = reflect(dIn, n);
    const Lr = R * 0.96, L = v(O.x - sin * Lr, O.y - cos * Lr);

    // Protractor: clear blue plastic
    c.save();
    c.beginPath(); c.arc(O.x, O.y, R, Math.PI, 2 * Math.PI); c.closePath();
    c.fillStyle = 'rgba(40,90,140,0.22)'; c.fill();
    const pg = c.createRadialGradient(O.x, O.y - R * 0.3, R * 0.1, O.x, O.y, R); pg.addColorStop(0, 'rgba(110,200,255,0.05)'); pg.addColorStop(0.85, 'rgba(110,200,255,0.12)'); pg.addColorStop(1, 'rgba(150,220,255,0.22)');
    c.fillStyle = pg; c.fill(); c.strokeStyle = 'rgba(150,220,255,0.8)'; c.lineWidth = 2; c.stroke();
    // glare streak on the plastic
    c.save(); c.clip(); c.globalCompositeOperation = 'lighter';
    const gl = c.createLinearGradient(O.x - R, O.y - R, O.x - R * 0.3, O.y);
    gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(0.5, 'rgba(200,235,255,0.06)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gl; c.fillRect(O.x - R, O.y - R, R * 2, R); c.restore();
    c.beginPath(); c.arc(O.x, O.y, R - (small ? 24 : 30), Math.PI, 2 * Math.PI); c.strokeStyle = 'rgba(110,200,255,0.3)'; c.lineWidth = 1; c.stroke();
    c.beginPath(); c.arc(O.x, O.y, R * 0.2, Math.PI, 2 * Math.PI); c.strokeStyle = 'rgba(110,200,255,0.3)'; c.stroke();
    c.font = `700 12px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let d = 0; d <= 90; d += 5) for (const side of d === 0 ? [1] : [-1, 1]) {
      const sx = Math.sin(d * RAD) * side, sy = -Math.cos(d * RAD), major = d % 10 === 0;
      const r1 = R - 1, r2 = R - (major ? 11 : 6);
      c.strokeStyle = major ? 'rgba(180,225,255,0.95)' : 'rgba(160,215,255,0.55)'; c.lineWidth = major ? 1.4 : 1;
      c.beginPath(); c.moveTo(O.x + sx * r1, O.y + sy * r1); c.lineTo(O.x + sx * r2, O.y + sy * r2); c.stroke();
      const showLabel = small ? d % 30 === 0 : major;
      if (showLabel) { c.fillStyle = '#d8ecfb'; c.fillText(String(d), O.x + sx * (R - (small ? 19 : 22)), O.y + sy * (R - (small ? 19 : 22)) - (d === 90 ? 9 : 0)); }
    }
    c.restore();

    // Normal
    if (showNormal) {
      c.save(); c.setLineDash([7, 6]); c.strokeStyle = TEXT; c.lineWidth = 2;
      c.beginPath(); c.moveTo(O.x, O.y); c.lineTo(O.x, O.y - R - 14); c.stroke(); c.restore();
      pill(c, 'normal', O.x + (s >= 0 ? 16 : -16), O.y - R - 22, TEXT, s >= 0 ? 'left' : 'right');
      c.strokeStyle = TEXT; c.lineWidth = 1.5; c.strokeRect(O.x + 1.5, O.y - 13.5, 12, 12);
    }

    // Mirror: glass front, silver layer, dark backing
    const my = O.y, mx0 = O.x - R - 16, mx1 = O.x + R + 16;
    c.fillStyle = '#000'; c.fillRect(mx0 + 5, my + 1, mx1 - mx0, 18);
    c.fillStyle = '#1d1e23'; c.fillRect(mx0, my - 4, mx1 - mx0, 18);
    c.fillStyle = '#2e2f35'; c.fillRect(mx0, my + 3, mx1 - mx0, 11);
    c.save(); c.beginPath(); c.rect(mx0, my + 4, mx1 - mx0, 10); c.clip();
    c.strokeStyle = 'rgba(242,239,230,0.3)'; c.lineWidth = 1;
    for (let x = mx0 - 20; x < mx1 + 20; x += 8) { c.beginPath(); c.moveTo(x, my + 14); c.lineTo(x + 10, my + 4); c.stroke(); }
    c.restore();
    const silver = c.createLinearGradient(mx0, 0, mx1, 0);
    silver.addColorStop(0, '#9a9993'); silver.addColorStop(0.3, '#fbfaf5'); silver.addColorStop(0.45, '#b9b8b1'); silver.addColorStop(0.7, '#ffffff'); silver.addColorStop(1, '#9a9993');
    c.fillStyle = silver; c.fillRect(mx0, my + 0.5, mx1 - mx0, 3);
    const glass = c.createLinearGradient(0, my - 5, 0, my + 1); glass.addColorStop(0, 'rgba(190,240,230,.55)'); glass.addColorStop(1, 'rgba(120,200,190,.25)');
    c.fillStyle = glass; c.fillRect(mx0, my - 5, mx1 - mx0, 5.5);
    c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(mx0, my - 5, mx1 - mx0, 1);
    c.strokeStyle = '#000'; c.lineWidth = 1.5; c.strokeRect(mx0, my - 5, mx1 - mx0, 19);
    // moving sheen
    if (!reduced) {
      const sx = mx0 + ((tNow / 4000) % 1.4 - 0.2) * (mx1 - mx0);
      const sh = c.createLinearGradient(sx - 40, 0, sx + 40, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,.55)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      c.save(); c.beginPath(); c.rect(mx0, my - 5, mx1 - mx0, 9); c.clip(); c.fillStyle = sh; c.fillRect(sx - 40, my - 5, 80, 9); c.restore();
    }
    if (rough) {
      // tiny facets drawn on the surface
      c.strokeStyle = '#f2efe6'; c.lineWidth = 2.4; c.lineCap = 'butt';
      for (let i = 0; i < FACETS.length; i++) {
        const fx = O.x + (i - 6) * 20, t = FACETS[i] * RAD;
        c.beginPath(); c.moveTo(fx - Math.cos(t) * 8, my - 4 - Math.sin(t) * 8); c.lineTo(fx + Math.cos(t) * 8, my - 4 + Math.sin(t) * 8); c.stroke();
      }
    }
    pill(c, 'mirror', mx1 - 6, my + 27, TEXT, 'right', 12);

    // Angle wedges (behind the beams)
    if (!rough && mag > 0) {
      const ra = R * 0.42, sA = -Math.PI / 2, eA = -Math.PI / 2 - a * RAD, eB = -Math.PI / 2 + a * RAD;
      const wedge = (e: number, col: string) => { c.beginPath(); c.moveTo(O.x, O.y); c.arc(O.x, O.y, ra, Math.min(sA, e), Math.max(sA, e)); c.closePath(); c.fillStyle = col; c.fill(); };
      wedge(eA, 'rgba(255,207,51,0.16)'); wedge(eB, 'rgba(127,212,255,0.16)');
    }

    // Beams
    const flick = reduced ? 1 : 0.93 + 0.07 * Math.sin(tNow / 90);
    if (!rough) {
      glowPath(c, [L, O], '255,59,59', 1, flick);
      arrow(c, O.x - sin * R * 0.58, O.y - cos * R * 0.58, Math.atan2(dIn.y, dIn.x), 8, '#ffb0a8');
      const E = v(O.x + dOut.x * R * 1.1, O.y + dOut.y * R * 1.1);
      glowPath(c, [O, E], '255,70,60', 1, 0.92 * flick);
      arrow(c, O.x + dOut.x * R * 0.62, O.y + dOut.y * R * 0.62, Math.atan2(dOut.y, dOut.x), 8, '#ffb0a8');
      bloom(c, O.x, O.y - 3, 34, '255,70,60', 0.75); bloom(c, O.x, O.y - 3, 8, '255,235,230', 1);
    } else {
      glowPath(c, [L, O], '255,59,59', 1, flick);
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue;
        const hx = O.x + k * 20, hy = my - 4;
        const start = v(hx - dIn.x * R * 0.9, hy - dIn.y * R * 0.9);
        glowPath(c, [start, { x: hx, y: hy }], '255,59,59', 0.8, 0.5);
      }
      for (let k = -3; k <= 3; k++) {
        const hx = O.x + k * 20, hy = my - 4;
        const ft = FACETS[k + 6] * RAD, nf = v(Math.sin(ft), -Math.cos(ft));
        const r = reflect(dIn, nf);
        if (r.y >= -0.05) continue;       // that facet is in its own shadow
        glowPath(c, [{ x: hx, y: hy }, { x: hx + r.x * R * 0.85, y: hy + r.y * R * 0.85 }], '255,80,70', 0.8, 0.6);
        bloom(c, hx, hy, 14, '255,80,70', 0.5);
      }
    }

    // Angle arcs and labels
    if (!rough) {
      const ra = R * 0.42, sA = -Math.PI / 2, eA = -Math.PI / 2 - a * RAD, eB = -Math.PI / 2 + a * RAD;
      c.lineWidth = 3; c.lineCap = 'butt';
      c.strokeStyle = YELLOW; c.beginPath(); c.arc(O.x, O.y, ra, Math.min(sA, eA), Math.max(sA, eA)); c.stroke();
      c.strokeStyle = CYAN; c.beginPath(); c.arc(O.x, O.y, ra, Math.min(sA, eB), Math.max(sA, eB)); c.stroke();
      const la = Math.max(mag, 16) * RAD, lr = ra + 18;
      // incoming label sits on the laser side, reflected label on the other side
      pill(c, `i = ${mag}°`, O.x - s * Math.sin(la) * lr, O.y - Math.cos(la) * lr, YELLOW, s > 0 ? 'right' : 'left', 14, 700);
      pill(c, `r = ${mag}°`, O.x + s * Math.sin(la) * lr, O.y - Math.cos(la) * lr, CYAN, s > 0 ? 'left' : 'right', 14, 700);
    }

    // Laser pointer (drag handle)
    const ang = Math.atan2(dIn.y, dIn.x);
    const hc = v(L.x - Math.cos(ang) * LL * 0.5, L.y - Math.sin(ang) * LL * 0.5);
    // drag handle: a dashed yellow ring (static, no glowing halo)
    c.save(); c.strokeStyle = YELLOW; c.lineWidth = 2; c.setLineDash([5, 4]);
    c.beginPath(); c.arc(hc.x, hc.y, 25, 0, 7); c.stroke(); c.restore();
    drawLaser(c, L.x, L.y, ang, LL, true, tNow / 1000);

    sparks.draw(c);

    // Readouts and tasks
    rIn.textContent = `Angle of incidence: ${mag}°`;
    rOut.textContent = rough ? 'Angle of reflection: different for each ray' : `Angle of reflection: ${Math.round(angleFromNormal(dOut, n))}°`;
    explain.textContent = rough
      ? 'A smooth mirror sends all the light in one direction. A rough surface sends it in many directions.'
      : 'A smooth mirror sends all the light in one direction. Turn on "Rough surface" to see what happens when the surface is not smooth.';
    if (!rough) {
      const inc = angleFromNormal(dIn, n);
      if (Math.abs(inc - 30) <= 1) complete('mirror-30');
      if (Math.abs(inc - 60) <= 1) complete('mirror-60');
      if (inc <= 1) complete('mirror-normal');
    }
  }

  const stop = onDrag(st.canvas, {
    start: p => { layout(); const d = Math.hypot(p.x - O.x, p.y - O.y); if (d > R + 60 || p.y > O.y + 6) return false; st.canvas.style.cursor = 'grabbing'; },
    move: p => {
      const ang = Math.atan2(-(p.x - O.x), Math.max(1, O.y - p.y)) / RAD; // positive on the left of the normal
      a = clamp(Math.round(ang), -85, 85); sl.set(Math.abs(a)); draw();
    },
    end: () => { st.canvas.style.cursor = 'grab'; },
  });
  const loop = animLoop(st.canvas, (_t, dt) => { tNow = performance.now(); sparks.step(dt); draw(); });
  st.onResize(() => { tNow = performance.now(); draw(); });
  return () => { loop.stop(); stop(); st.destroy(); };
};
