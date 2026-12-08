import type { SimMount } from '../types';
import { el, stage2d, slider, choice, taskList, onDrag, addStyle } from '../ui';
import { litFraction, clamp } from '../physics';
import { TEXT, CYAN, layer, bloom, pill, drawWall, celebrating } from './lab-art';
type Lamp = 'point' | 'wide';

export const mount: SimMount = (root, ctx) => {
  addStyle('shadow', `.shadow-ctrls{margin:12px 0 0}.shadow-ctrls button{min-height:44px}
    .shadow-reads{display:flex;gap:4px 24px;flex-wrap:wrap;margin:10px 0 0}
    @media (max-width:600px){.shadow-ctrls .ctl{flex:1 1 100%}}`);
  const hash = new URLSearchParams(location.hash.split('/')[3] || '');
  let lamp: Lamp = hash.get('lamp') === 'wide' ? 'wide' : 'point';
  let size = clamp(+(hash.get('size') ?? 50), 0, 100);
  let lx = +(hash.get('lx') ?? 0.1), ly = 0.5, bx = +(hash.get('bar') ?? 0.46);
  let touched = hash.has('lamp') || hash.has('lx') || hash.has('bar');

  const TASKS = [
    { id: 'shadow-sharp', label: 'Use the small lamp to make a shadow with a sharp edge.' },
    { id: 'shadow-blurred', label: 'Use the wide lamp to make a shadow with a blurred edge.' },
    { id: 'shadow-bigger', label: 'Use the small lamp to make a shadow at least 3 times as tall as the object.' },
  ];
  const tasks = taskList(ctx, TASKS);
  root.append(tasks.el, el('p', { class: 'small' }, 'Drag the lamp and the object.'));
  const st = stage2d(root, window.innerWidth < 700 ? 1.1 : 1.9, 460);
  st.canvas.style.cursor = 'grab';
  st.canvas.setAttribute('role', 'img');
  st.canvas.setAttribute('aria-label', 'A lamp, an opaque object and a screen. The object casts a shadow on the screen.');

  const sLamp = choice<Lamp>('Lamp', [{ value: 'point', label: 'Small (point) lamp' }, { value: 'wide', label: 'Wide lamp' }], lamp, x => { if (x !== lamp) touched = true; lamp = x; sizeSl.el.style.display = lamp === 'wide' ? '' : 'none'; draw(); });
  const sizeSl = slider('Lamp size', 0, 100, size, 1, x => { size = x; touched = true; draw(); }, x => (x < 25 ? 'small' : x < 70 ? 'medium' : 'large'));
  sizeSl.el.style.display = lamp === 'wide' ? '' : 'none';
  const rEdge = el('span'), rHeight = el('span');
  root.append(
    el('div', { class: 'shadow-reads', 'aria-live': 'polite' }, rEdge, rHeight),
    el('div', { class: 'controls shadow-ctrls' }, sLamp.el, sizeSl.el),
    el('p', { class: 'small muted', style: { margin: '10px 0 0' } }, 'Light travels in straight lines, so it cannot bend round objects.'),
  );

  const G = () => {
    const { w, h } = st;
    const sx = w * 0.86, barY = h * 0.5, bh = h * 0.09;
    const half = lamp === 'wide' ? h * (0.04 + 0.0021 * size) : 0;
    const lampX = clamp(lx * w, w * 0.06, w * 0.4);
    const barX = clamp(bx * w, lampX + w * 0.14, sx - w * 0.1);
    const lampY = clamp(ly * h, half + 14, h - half - 14);
    return { w, h, sx, barY, bh, half, lampX, barX, lampY };
  };

  const mix = (f: number) => {
    const a = [20, 20, 24], b = [255, 226, 140];
    return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * f)).join(',')})`;
  };

  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap);

  let target: 'lamp' | 'bar' | '' = '';
  // dark room wall, cached per size
  let bg: HTMLCanvasElement | null = null, bgKey = '';
  function room() {
    const key = `${st.w}x${st.h}`;
    if (bg && bgKey === key) return bg;
    bgKey = key;
    bg = layer(st.w, st.h, c => {
      drawWall(c, 0, 0, st.w, st.h, 0, '#111216');
    });
    return bg;
  }

  function draw() {
    const g = G(), { w, h, sx, barY, bh, half, lampX, barX, lampY } = g;
    const c = st.ctx;
    c.drawImage(room(), 0, 0, w, h);

    // geometry of the shadow (straight lines from the lamp ends past the object edges)
    const k = (barX - lampX) / (sx - lampX);
    const Lt = lampY - half, Lb = lampY + half, Pt = barY - bh, Pb = barY + bh;
    const at = (L: number, E: number) => L + (E - L) / k;
    const umbraTop = at(Lt, Pt), umbraBot = at(Lb, Pb);
    const penTop = at(Lb, Pt), penBot = at(Lt, Pb);
    const hasUmbra = umbraBot > umbraTop + 0.5;

    // light in the room
    c.save(); c.globalCompositeOperation = 'lighter';
    const rg = c.createRadialGradient(lampX, lampY, 4, lampX, lampY, sx - lampX + 60);
    rg.addColorStop(0, 'rgba(255,214,120,0.34)'); rg.addColorStop(0.4, 'rgba(255,200,110,0.13)'); rg.addColorStop(1, 'rgba(255,190,100,0.04)');
    c.fillStyle = rg; c.fillRect(0, 0, sx, h);
    c.restore();
    // shadow regions behind the object
    c.beginPath(); c.moveTo(barX, Pt); c.lineTo(sx, penTop); c.lineTo(sx, penBot); c.lineTo(barX, Pb); c.closePath();
    c.fillStyle = 'rgba(4,4,6,0.45)'; c.fill();
    if (hasUmbra) {
      c.beginPath(); c.moveTo(barX, Pt); c.lineTo(sx, umbraTop); c.lineTo(sx, umbraBot); c.lineTo(barX, Pb); c.closePath();
      c.fillStyle = 'rgba(4,4,6,0.72)'; c.fill();
    }

    // edge rays
    c.save(); c.lineWidth = 1.4;
    const ray = (L: number, y: number, dashed: boolean) => {
      c.setLineDash(dashed ? [5, 4] : []); c.strokeStyle = dashed ? 'rgba(255,226,140,0.6)' : 'rgba(255,226,140,0.95)';
      c.shadowColor = 'rgba(255,200,100,.6)'; c.shadowBlur = dashed ? 0 : 6;
      c.beginPath(); c.moveTo(lampX, L); c.lineTo(sx, y); c.stroke();
    };
    ray(Lt, umbraTop, false); ray(Lb, umbraBot, false);
    if (half > 0) { ray(Lb, penTop, true); ray(Lt, penBot, true); }
    c.restore();

    // screen: a white board on its edge, lit row by row
    const sw = 26;
    for (let y = 0; y < h; y++) { c.fillStyle = mix(litFraction(lampX, lampY, half, barX, barY, bh, sx, y + 0.5)); c.fillRect(sx, y, sw, 1); }
    c.fillStyle = '#2c2e35'; c.fillRect(sx + sw, 0, 4, h);
    // soft light the screen gives back into the room
    c.save(); c.beginPath(); c.rect(0, 0, sx, h); c.clip();
    const sl = c.createLinearGradient(sx - 50, 0, sx, 0); sl.addColorStop(0, 'rgba(255,220,140,0)'); sl.addColorStop(1, 'rgba(255,220,140,0.10)');
    c.fillStyle = sl; c.fillRect(sx - 50, 0, 50, h); c.restore();
    pill(c, 'Screen', sx + sw / 2, 18, TEXT, 'center', 13);

    // opaque object: a flat block, a little lighter on the side that faces the lamp
    const bw = 18;
    c.fillStyle = '#6b4e33'; c.fillRect(barX - bw / 2, Pt, bw, Pb - Pt);
    c.fillStyle = '#9c7650'; c.fillRect(barX - bw / 2, Pt, bw * 0.35, Pb - Pt);
    // drag hint: a dashed square frame (static, no pulsing halo)
    const ring = (x: number, y: number, rw: number, rh: number) => {
      c.save(); c.strokeStyle = CYAN; c.globalAlpha = 0.5; c.lineWidth = 1; c.setLineDash([5, 4]);
      c.strokeRect(Math.round(x - rw) + 0.5, Math.round(y - rh) + 0.5, Math.round(rw * 2), Math.round(rh * 2)); c.restore();
    };
    if (target !== 'bar') ring(barX, barY, 21, bh + 13);
    pill(c, 'Opaque object', barX, Math.min(h - 16, Pb + 28), TEXT, 'center', 13);

    // lamp
    if (half > 0) {
      // a wide lamp: a long glowing tube
      bloom(c, lampX, lampY, half + 70, '255,214,120', 0.65);
      c.save(); c.shadowColor = 'rgba(255,214,120,.9)'; c.shadowBlur = 18;
      c.fillStyle = '#fff3c4'; c.beginPath(); c.roundRect(lampX - 6, Lt, 12, Lb - Lt, 6); c.fill(); c.restore();
      bloom(c, lampX, lampY, Math.max(30, half * 0.9), '255,250,230', 0.5);
    } else {
      // a small bulb
      bloom(c, lampX, lampY, 80, '255,214,120', 0.6);
      c.fillStyle = '#5d5f68'; c.fillRect(lampX - 20, lampY - 5, 10, 10);
      c.save(); c.shadowColor = 'rgba(255,220,130,1)'; c.shadowBlur = 16;
      c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(lampX, lampY, 9, 0, 7); c.fill(); c.restore();
      bloom(c, lampX, lampY, 22, '255,255,240', 0.9);
    }
    if (target !== 'lamp') ring(lampX - (half > 0 ? 3 : 6), lampY, half > 0 ? 24 : 32, half > 0 ? half + 14 : 23);
    const below = lampY + half + 32 < h - 8;
    pill(c, half > 0 ? 'Wide lamp' : 'Lamp', lampX, below ? lampY + half + 32 : lampY - half - 32, TEXT, 'center', 13);

    // readouts
    const objH = 2 * bh, band = half > 0 ? 2 * half * (1 / k - 1) : 0;
    const sharp = band < 3;
    rEdge.textContent = `Shadow edge: ${sharp ? 'sharp' : 'blurred'}`;
    const ratio = Math.max(0, umbraBot - umbraTop) / objH;
    rHeight.textContent = hasUmbra ? `Shadow height: ${ratio.toFixed(1)} × the object` : 'Shadow height: only a blurred shadow';

    // tasks (only after the student has changed something)
    const onScreen = hasUmbra && umbraBot > 0 && umbraTop < h;
    if (touched && lamp === 'point' && onScreen) {
      complete('shadow-sharp');
      if (ratio >= 3) complete('shadow-bigger');
    }
    if (touched && lamp === 'wide' && band >= 0.15 * objH && penBot > 0 && penTop < h) complete('shadow-blurred');
  }

  const stop = onDrag(st.canvas, {
    start: p => {
      const g = G();
      if (Math.abs(p.x - g.lampX) < 34 && Math.abs(p.y - g.lampY) < g.half + 30) target = 'lamp';
      else if (Math.abs(p.x - g.barX) < 30 && Math.abs(p.y - g.barY) < g.bh + 26) target = 'bar';
      else return false;
      st.canvas.style.cursor = 'grabbing';
    },
    move: p => {
      const g = G(); touched = true;
      if (target === 'lamp') { lx = clamp(p.x, g.w * 0.06, Math.min(g.w * 0.4, g.barX - g.w * 0.14)) / g.w; ly = clamp(p.y, g.half + 14, g.h - g.half - 14) / g.h; }
      else if (target === 'bar') bx = clamp(p.x, g.lampX + g.w * 0.14, g.sx - g.w * 0.1) / g.w;
      draw();
    },
    end: () => { target = ''; st.canvas.style.cursor = 'grab'; },
  });
  st.onResize(draw);
  document.fonts?.ready.then(() => draw());
  return () => { stop(); st.destroy(); };
};
