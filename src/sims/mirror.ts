import type { SimMount } from '../types';
import { el, stage2d, slider, toggle, taskList, onDrag, addStyle } from '../ui';
import { reflect, angleFromNormal, v, clamp } from '../physics';
import { TEXT, YELLOW, CYAN, bloom, glowPath, pill, drawLaser, celebrating } from './lab-art';

const RAD = Math.PI / 180;

// Fixed random tilts (degrees) for the tiny facets of the rough surface.
const FACETS = [11, -16, 6, -8, 17, -13, 9, -5, 15, -10, 4, -18, 12];

export const mount: SimMount = (root, ctx) => {
  addStyle('mirror', `.mirror-ctrls{margin:12px 0 0}.mirror-ctrls button{min-height:44px}
    .mirror-note{margin:10px 0 0}`);
  const hash = new URLSearchParams(location.hash.split('/')[3] || '');
  // Signed angle: positive means the laser is on the left of the normal.
  let a = clamp(Math.round(+(hash.get('angle') ?? 40)), -85, 85);
  let showNormal = true, rough = hash.get('rough') === '1';

  const TASKS = [
    { id: 'mirror-30', label: 'Make the incoming beam 30° from the normal.' },
    { id: 'mirror-60', label: 'Make the incoming beam 60° from the normal.' },
    { id: 'mirror-normal', label: 'Aim the beam along the normal. What does it do?' },
  ];
  const tasks = taskList(ctx, TASKS);
  root.append(tasks.el, el('p', { class: 'small' }, 'Drag the laser, or use the slider.'));

  const st = stage2d(root, window.innerWidth < 600 ? 1.15 : 1.5, 540);
  st.canvas.style.cursor = 'grab';
  st.canvas.setAttribute('role', 'img');
  st.canvas.setAttribute('aria-label', 'A laser beam hits a flat mirror. Arcs show the angles from the normal.');

  const sl = slider('Angle of the incoming beam', 0, 85, Math.abs(a), 1, val => { a = (a < 0 ? -1 : 1) * val; draw(); }, val => val + '°');
  const tRough = toggle('Rough surface', rough, x => { rough = x; draw(); });
  const tNormal = toggle('Show the normal', showNormal, x => { showNormal = x; draw(); });
  tRough.set(rough);
  const note = el('p', { class: 'small muted mirror-note' });
  root.append(
    el('div', { class: 'controls mirror-ctrls' }, sl.el, tRough.el),
    el('details', { class: 'more' }, el('summary', {}, 'More controls'), el('div', { class: 'row' }, tNormal.el)),
    note,
  );

  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap);

  let O = { x: 0, y: 0 }, R = 100;
  // R fits the space and leaves room for the laser when it points straight down the normal.
  let LL = 60;
  const layout = () => {
    O = { x: st.w / 2, y: st.h - 40 };
    const R0 = Math.min(st.w / 2 - (st.w < 500 ? 16 : 26), O.y - 54);
    LL = clamp(R0 * 0.3, 56, 96);
    R = Math.max(70, Math.min(R0, (O.y - 8 - LL) / 0.96));
  };

  function arrow(c: CanvasRenderingContext2D, x: number, y: number, ang: number, size: number, color: string) {
    c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = color;
    c.beginPath(); c.moveTo(size, 0); c.lineTo(-size * 0.8, -size * 0.6); c.lineTo(-size * 0.8, size * 0.6); c.closePath(); c.fill(); c.restore();
  }

  function draw() {
    layout();
    const c = st.ctx, { w, h } = st;
    c.fillStyle = '#121318'; c.fillRect(0, 0, w, h);

    const mag = Math.abs(a), s = a < 0 ? -1 : 1;
    const sin = Math.sin(mag * RAD) * s, cos = Math.cos(mag * RAD);
    const n = v(0, -1);
    const dIn = v(sin, cos);               // the beam travels down towards the mirror
    const dOut = reflect(dIn, n);
    const Lr = R * 0.96, L = v(O.x - sin * Lr, O.y - cos * Lr);

    // Normal
    if (showNormal) {
      c.save(); c.setLineDash([7, 6]); c.strokeStyle = 'rgba(242,239,230,0.8)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(O.x, O.y); c.lineTo(O.x, O.y - R - 14); c.stroke(); c.restore();
      pill(c, 'Normal', O.x + (s >= 0 ? 12 : -12), O.y - R - 20, TEXT, s >= 0 ? 'left' : 'right');
      c.strokeStyle = 'rgba(242,239,230,0.8)'; c.lineWidth = 1; c.strokeRect(O.x + 1.5, O.y - 13.5, 12, 12);
    }

    // Mirror: a silver line on a dark backing
    const my = O.y, mx0 = O.x - R - 16, mx1 = O.x + R + 16;
    c.fillStyle = '#2c2e35'; c.fillRect(mx0, my, mx1 - mx0, 12);
    c.fillStyle = '#d9dbe0'; c.fillRect(mx0, my - 2, mx1 - mx0, 3);
    if (rough) {
      // tiny facets on the surface
      c.strokeStyle = '#d9dbe0'; c.lineWidth = 2.4; c.lineCap = 'butt';
      for (let i = 0; i < FACETS.length; i++) {
        const fx = O.x + (i - 6) * 20, t = FACETS[i] * RAD;
        c.beginPath(); c.moveTo(fx - Math.cos(t) * 8, my - 4 - Math.sin(t) * 8); c.lineTo(fx + Math.cos(t) * 8, my - 4 + Math.sin(t) * 8); c.stroke();
      }
    }
    pill(c, rough ? 'Rough surface' : 'Mirror', mx1 - 6, my + 26, TEXT, 'right');

    // Angle wedges (behind the beams)
    if (!rough && mag > 0) {
      const ra = R * 0.42, sA = -Math.PI / 2, eA = -Math.PI / 2 - a * RAD, eB = -Math.PI / 2 + a * RAD;
      const wedge = (e: number, col: string) => { c.beginPath(); c.moveTo(O.x, O.y); c.arc(O.x, O.y, ra, Math.min(sA, e), Math.max(sA, e)); c.closePath(); c.fillStyle = col; c.fill(); };
      wedge(eA, 'rgba(255,207,51,0.14)'); wedge(eB, 'rgba(127,212,255,0.14)');
    }

    // Beams
    if (!rough) {
      glowPath(c, [L, O], '255,59,59', 1, 1);
      arrow(c, O.x - sin * R * 0.58, O.y - cos * R * 0.58, Math.atan2(dIn.y, dIn.x), 7, '#ffb0a8');
      const E = v(O.x + dOut.x * R * 1.1, O.y + dOut.y * R * 1.1);
      glowPath(c, [O, E], '255,70,60', 1, 0.92);
      arrow(c, O.x + dOut.x * R * 0.62, O.y + dOut.y * R * 0.62, Math.atan2(dOut.y, dOut.x), 7, '#ffb0a8');
      bloom(c, O.x, O.y - 3, 34, '255,70,60', 0.75); bloom(c, O.x, O.y - 3, 8, '255,235,230', 1);
    } else {
      glowPath(c, [L, O], '255,59,59', 1, 1);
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
      c.lineWidth = 2.5; c.lineCap = 'butt';
      c.strokeStyle = YELLOW; c.beginPath(); c.arc(O.x, O.y, ra, Math.min(sA, eA), Math.max(sA, eA)); c.stroke();
      c.strokeStyle = CYAN; c.beginPath(); c.arc(O.x, O.y, ra, Math.min(sA, eB), Math.max(sA, eB)); c.stroke();
      // Small angles: labels sit just outside each beam. Big angles: labels sit inside each angle, beyond its arc.
      const inside = mag > 40;
      const la = (inside ? mag / 2 : mag + 15) * RAD, lr = inside ? ra + 16 : ra + 4;
      const al = (left: boolean): CanvasTextAlign => inside ? 'center' : left ? 'right' : 'left';
      // incoming label sits on the laser side, reflected label on the other side
      pill(c, `i = ${mag}°`, O.x - s * Math.sin(la) * lr, O.y - Math.cos(la) * lr, YELLOW, al(s > 0), 14);
      pill(c, `r = ${Math.round(angleFromNormal(dOut, n))}°`, O.x + s * Math.sin(la) * lr, O.y - Math.cos(la) * lr, CYAN, al(s < 0), 14);
    }

    // Laser pointer, with a thin dashed ring to show it can be dragged
    const ang = Math.atan2(dIn.y, dIn.x);
    const hc = v(L.x - Math.cos(ang) * LL * 0.5, L.y - Math.sin(ang) * LL * 0.5);
    c.save(); c.strokeStyle = 'rgba(255,207,51,0.7)'; c.lineWidth = 1.5; c.setLineDash([5, 4]);
    c.beginPath(); c.arc(hc.x, hc.y, 25, 0, 7); c.stroke(); c.restore();
    drawLaser(c, L.x, L.y, ang, LL, true);

    note.textContent = rough
      ? 'A rough surface sends the light in many directions.'
      : 'Angles are measured from the normal, not from the mirror.';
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
  st.onResize(draw);
  document.fonts?.ready.then(() => draw());
  return () => { stop(); st.destroy(); };
};
