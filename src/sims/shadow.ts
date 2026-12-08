import type { SimMount } from '../types';
import { el, stage2d, slider, choice, taskList, onDrag, addStyle } from '../ui';
import { litFraction, clamp } from '../physics';
import { TEXT, YELLOW, CYAN, animLoop, layer, bloom, pill, smallNote, drawWall, vignette, Sparks, celebrating } from './lab-art';
type Lamp = 'point' | 'wide';

export const mount: SimMount = (root, ctx) => {
  addStyle('shadow', `
    .shadow-grid{display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:12px;align-items:start;margin-top:4px}
    .shadow-side{border:2px solid #55586a;background:var(--panel);padding:0 10px 10px;display:flex;flex-direction:column;gap:10px}
    .shadow-side b{display:block;margin:0 -10px;padding:6px 10px;background:#000;border-bottom:2px solid #55586a;font-family:var(--mono);font-size:.76rem;
      text-transform:uppercase;letter-spacing:.08em;color:var(--accent);font-weight:700;line-height:1.35}
    .shadow-side canvas{display:block;width:100%;border:2px solid #000;outline:2px solid #55586a}
    .shadow-reads{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}
    .shadow-ctrls button{min-height:44px}
    @media (max-width:700px){.shadow-grid{grid-template-columns:1fr}}`);
  const hash = new URLSearchParams(location.hash.split('/')[3] || '');
  let lamp: Lamp = hash.get('lamp') === 'wide' ? 'wide' : 'point';
  let size = clamp(+(hash.get('size') ?? 50), 0, 100);
  let lx = +(hash.get('lx') ?? 0.1), ly = 0.5, bx = +(hash.get('bar') ?? 0.46);
  let touched = hash.has('lamp') || hash.has('lx') || hash.has('bar');

  root.append(el('p', {}, 'Drag the lamp and the object. Change the lamp. Watch the shadow on the screen.'));
  const TASKS = [
    { id: 'shadow-sharp', label: 'Use the small lamp to make a shadow with a sharp edge.' },
    { id: 'shadow-blurred', label: 'Use the wide lamp to make a shadow with a blurred edge.' },
    { id: 'shadow-bigger', label: 'Use the small lamp to make a shadow at least 3 times as tall as the object.' },
  ];
  const tasks = taskList(ctx, TASKS);
  const sparks = new Sparks();

  const sLamp = choice<Lamp>('Lamp', [{ value: 'point', label: 'Small (point) lamp' }, { value: 'wide', label: 'Wide lamp' }], lamp, x => { if (x !== lamp) touched = true; lamp = x; sizeSl.el.style.display = lamp === 'wide' ? '' : 'none'; draw(); });
  const sizeSl = slider('Lamp size', 0, 100, size, 1, x => { size = x; touched = true; draw(); }, x => (x < 25 ? 'small' : x < 70 ? 'medium' : 'large'));
  sizeSl.el.style.display = lamp === 'wide' ? '' : 'none';
  root.append(el('div', { class: 'controls shadow-ctrls' }, sLamp.el, sizeSl.el));

  const grid = el('div', { class: 'shadow-grid' });
  const mainBox = el('div');
  const front = el('canvas', { role: 'img', 'aria-label': 'The shadow on the screen as seen from the front.' });
  const side = el('div', { class: 'shadow-side' }, el('b', {}, 'The screen seen from the front'), front);
  grid.append(mainBox, side); root.append(grid);
  const st = stage2d(mainBox, window.innerWidth < 700 ? 1.45 : 1.9, 460);
  st.canvas.style.cursor = 'grab';
  st.canvas.setAttribute('role', 'img');
  st.canvas.setAttribute('aria-label', 'A lamp, an opaque object and a screen. The object casts a shadow on the screen.');
  const rEdge = el('span', { class: 'readout' }), rHeight = el('span', { class: 'readout' });
  root.append(el('div', { class: 'shadow-reads' }, rEdge, rHeight),
    el('p', { class: 'note' }, 'Light travels in straight lines, so it cannot bend around the object. That makes a shadow.'), tasks.el);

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

  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap, () => {
    const g = G(); sparks.burst(g.sx, g.barY, '255,207,51', 46, 160);
  });

  let target: 'lamp' | 'bar' | '' = '';
  // dark room wall, cached per size
  let bg: HTMLCanvasElement | null = null, bgKey = '';
  function room() {
    const key = `${st.w}x${st.h}`;
    if (bg && bgKey === key) return bg;
    bgKey = key;
    bg = layer(st.w, st.h, c => {
      drawWall(c, 0, 0, st.w, st.h, 31, '#0e0f12', '#15161a');
      const fl = c.createLinearGradient(0, st.h * 0.9, 0, st.h); fl.addColorStop(0, 'rgba(0,0,0,0)'); fl.addColorStop(1, 'rgba(0,0,0,.4)');
      c.fillStyle = fl; c.fillRect(0, st.h * 0.9, st.w, st.h * 0.1);
    });
    return bg;
  }

  let tNow = 0;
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
    const sw = 22;
    c.fillStyle = '#000'; c.fillRect(sx - 6, 0, sw + 12, h);
    c.fillStyle = '#16171c'; c.fillRect(sx, 0, sw + 6, h);
    for (let y = 0; y < h; y++) { c.fillStyle = mix(litFraction(lampX, lampY, half, barX, barY, bh, sx, y + 0.5)); c.fillRect(sx, y, sw, 1); }
    const sg = c.createLinearGradient(sx, 0, sx + sw, 0); sg.addColorStop(0, 'rgba(255,255,255,.18)'); sg.addColorStop(0.3, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = sg; c.fillRect(sx, 0, sw, h);
    c.fillStyle = '#55586a'; c.fillRect(sx + sw, 0, 5, h);
    c.strokeStyle = '#d6d4cc'; c.lineWidth = 2; c.strokeRect(sx, 1, sw, h - 2);
    // soft light the screen gives back into the room
    c.save(); c.beginPath(); c.rect(0, 0, sx, h); c.clip();
    const sl = c.createLinearGradient(sx - 50, 0, sx, 0); sl.addColorStop(0, 'rgba(255,220,140,0)'); sl.addColorStop(1, 'rgba(255,220,140,0.10)');
    c.fillStyle = sl; c.fillRect(sx - 50, 0, 50, h); c.restore();
    pill(c, 'screen', sx + sw / 2, 18, TEXT, 'center', 12);

    // opaque object: a solid block, lit on the side that faces the lamp
    const bw = 18;
    c.fillStyle = '#000'; c.fillRect(barX - bw / 2 + 4, Pt + 4, bw, Pb - Pt);
    // flat wood block: lit face, mid face, dark face, ink outline
    c.fillStyle = '#6b4e33'; c.fillRect(barX - bw / 2, Pt, bw, Pb - Pt);
    c.fillStyle = '#c9a477'; c.fillRect(barX - bw / 2, Pt, bw * 0.35, Pb - Pt);
    c.fillStyle = '#3d2c1e'; c.fillRect(barX + bw * 0.22, Pt, bw * 0.28, Pb - Pt);
    c.strokeStyle = 'rgba(255,230,190,.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(barX - bw / 2 + 1, Pt + 3); c.lineTo(barX - bw / 2 + 1, Pb - 3); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.3)';
    for (let y = Pt + 6; y < Pb - 3; y += 7) { c.beginPath(); c.moveTo(barX - bw / 2 + 3, y); c.lineTo(barX + bw / 2 - 2, y + 2); c.stroke(); }
    c.strokeStyle = '#0b0c10'; c.lineWidth = 2; c.strokeRect(barX - bw / 2, Pt, bw, Pb - Pt);
    // drag hint: a dashed square frame (static, no pulsing halo)
    const ring = (x: number, y: number, rw: number, rh: number) => {
      c.save(); c.strokeStyle = CYAN; c.globalAlpha = 0.7; c.lineWidth = 1.5; c.setLineDash([5, 4]);
      c.strokeRect(Math.round(x - rw) + 0.5, Math.round(y - rh) + 0.5, Math.round(rw * 2), Math.round(rh * 2)); c.restore();
    };
    if (target !== 'bar') ring(barX, barY, 21, bh + 13);
    pill(c, 'opaque object', barX, Math.min(h - 16, Pb + 28), TEXT, 'center', 12);

    // lamp
    if (half > 0) {
      // a wide lamp: a frosted tube of light in a metal holder
      bloom(c, lampX, lampY, half + 70, '255,214,120', 0.65);
      c.fillStyle = '#2e2f35'; c.fillRect(lampX - 12, Lt - 8, 9, Lb - Lt + 16); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.strokeRect(lampX - 12, Lt - 8, 9, Lb - Lt + 16);
      const tg = c.createLinearGradient(lampX - 6, 0, lampX + 6, 0); tg.addColorStop(0, '#ffe8a8'); tg.addColorStop(0.5, '#fffbea'); tg.addColorStop(1, '#ffd45e');
      c.save(); c.shadowColor = 'rgba(255,214,120,.9)'; c.shadowBlur = 18;
      c.fillStyle = tg; c.beginPath(); c.roundRect(lampX - 6, Lt, 12, Lb - Lt, 6); c.fill(); c.restore();
      bloom(c, lampX, lampY, Math.max(30, half * 0.9), '255,250,230', 0.5);
    } else {
      // a small bulb in a metal cap
      bloom(c, lampX, lampY, 80, '255,214,120', 0.6);
      c.fillStyle = '#5d5e64'; c.fillRect(lampX - 22, lampY - 6, 10, 12); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.strokeRect(lampX - 22, lampY - 6, 10, 12);
      c.strokeStyle = '#a3a29c'; c.lineWidth = 1; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(lampX - 21 + i * 3, lampY - 6); c.lineTo(lampX - 21 + i * 3, lampY + 6); c.stroke(); }
      c.strokeStyle = '#2e2f35'; c.lineWidth = 3; c.beginPath(); c.moveTo(lampX - 22, lampY); c.lineTo(lampX - 40, lampY); c.stroke();
      const bg2 = c.createRadialGradient(lampX - 2, lampY - 2, 1, lampX, lampY, 10);
      bg2.addColorStop(0, '#ffffff'); bg2.addColorStop(0.5, '#fff4c8'); bg2.addColorStop(1, '#ffd45e');
      c.save(); c.shadowColor = 'rgba(255,220,130,1)'; c.shadowBlur = 16;
      c.fillStyle = bg2; c.beginPath(); c.arc(lampX, lampY, 9, 0, 7); c.fill(); c.restore();
      bloom(c, lampX, lampY, 22, '255,255,240', 0.9);
    }
    if (target !== 'lamp') ring(lampX - (half > 0 ? 3 : 6), lampY, half > 0 ? 24 : 32, half > 0 ? half + 14 : 23);
    const below = lampY + half + 32 < h - 8;
    pill(c, half > 0 ? 'wide lamp' : 'lamp', lampX, below ? lampY + half + 32 : lampY - half - 32, YELLOW, 'center', 12);
    smallNote(c, 'Not to scale', sx - 10, h - 14);
    vignette(c, w, h, 0.35);
    sparks.draw(c);

    // front view
    const fw = Math.max(60, side.clientWidth - 22), narrow = window.innerWidth < 700;
    const fh = narrow ? 100 : Math.max(120, Math.round(st.h) - 64);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (front.width !== Math.round(fw * dpr) || front.height !== Math.round(fh * dpr)) { front.width = Math.round(fw * dpr); front.height = Math.round(fh * dpr); front.style.height = fh + 'px'; }
    const f = front.getContext('2d')!; f.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let j = 0; j < fh; j++) { f.fillStyle = mix(litFraction(lampX, lampY, half, barX, barY, bh, sx, ((j + 0.5) * h) / fh)); f.fillRect(0, j, fw, 1); }
    const fg = f.createRadialGradient(fw / 2, (lampY / h) * fh, 10, fw / 2, fh / 2, Math.max(fw, fh));
    fg.addColorStop(0, 'rgba(255,255,255,0.08)'); fg.addColorStop(1, 'rgba(0,0,0,0.3)');
    f.fillStyle = fg; f.fillRect(0, 0, fw, fh);

    // readouts
    const objH = 2 * bh, band = half > 0 ? 2 * half * (1 / k - 1) : 0;
    const sharp = band < 3;
    rEdge.textContent = `Shadow edge: ${sharp ? 'sharp' : 'blurred'}`;
    const ratio = Math.max(0, umbraBot - umbraTop) / objH;
    rHeight.textContent = hasUmbra ? `Full shadow (darkest part) on the screen: ${ratio.toFixed(1)} × the object` : 'Full shadow on the screen: none, only partial shadow';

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
  const loop = animLoop(st.canvas, (_t, dt) => { tNow = performance.now(); sparks.step(dt); draw(); });
  st.onResize(draw);
  window.addEventListener('resize', draw);
  return () => { loop.stop(); stop(); window.removeEventListener('resize', draw); st.destroy(); };
};
