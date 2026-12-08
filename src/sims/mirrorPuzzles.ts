import type { SimMount } from '../types';
import { el, stage2d, slider, choice, taskList, onDrag, addStyle } from '../ui';
import { distToPath, sub, dot, len, norm, v, add, mul, clamp } from '../physics';
import type { V2 } from '../physics';
import { LEVELS, W, H, MIRROR_HALF, HOLD_SECONDS, levelPath, mirrorSegment } from './mirror-levels';
import { MONO, TEXT, MUTED, YELLOW, CYAN, GOOD, animLoop, layer, bloom, glowPath, pill, bigTag, drawLaser, vignette, Sparks, celebrating, reducedMotion } from './lab-art';

const RAD = Math.PI / 180;
const mod180 = (x: number) => ((Math.round(x) % 180) + 180) % 180;

export const mount: SimMount = (root, ctx) => {
  addStyle('mirrorPuzzles', `
    .mirrorPuzzles-top{display:flex;gap:10px 10px;flex-wrap:wrap;align-items:center;margin:10px 0}
    .mirrorPuzzles-top > b{font-family:var(--mono);font-size:.76rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
    .mirrorPuzzles-top button{min-width:48px;min-height:44px;font-family:var(--mono);font-weight:700;position:relative}
    .mirrorPuzzles-top button.solved{border-color:var(--good)}
    .mirrorPuzzles-top button.solved::after{content:"\\2713";position:absolute;right:-2px;top:-2px;width:18px;height:18px;display:grid;place-items:center;
      font-size:12px;line-height:1;background:var(--good);color:#0b0c10}
    .mirrorPuzzles-top button.on.solved{border-color:var(--accent)}
    .mirrorPuzzles-ctrls button{min-height:44px}
    .mirrorPuzzles-status{min-height:48px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:10px 0}
    .mirrorPuzzles-status > span.muted{font-family:var(--mono);font-size:.8rem;text-transform:uppercase;letter-spacing:.08em}
    .mirrorPuzzles-status .ok{color:var(--good);font-family:var(--mono);font-weight:700;font-size:1rem;text-transform:uppercase;letter-spacing:.1em;
      display:inline-flex;gap:8px;align-items:center;padding:4px 12px 4px 6px;border:3px solid var(--good);transform:rotate(-3deg);animation:mirrorPuzzles-pop .14s ease-out}
    .mirrorPuzzles-status .ok::before{content:"\\2713";display:inline-grid;place-items:center;width:22px;height:22px;background:var(--good);color:#0b0c10;font-size:15px}
    .mirrorPuzzles-status button.primary{min-height:44px}
    @keyframes mirrorPuzzles-pop{0%{transform:rotate(-12deg) scale(1.6);opacity:0}100%{transform:rotate(-3deg);opacity:1}}
    @media (prefers-reduced-motion: reduce){.mirrorPuzzles-status .ok{animation:none}}`);
  const hash = new URLSearchParams(location.hash.split('/')[3] || '');
  const reduced = reducedMotion();

  let li = clamp((+(hash.get('level') ?? 1) || 1) - 1, 0, LEVELS.length - 1);
  let angles: number[] = [];
  let sel = 0;
  let timer = 0, solved = false, hitNow = false;

  // On narrow screens the puzzle is turned a quarter turn so it fills a tall canvas and stays large.
  const rot = root.clientWidth < 560;

  root.append(el('p', {}, 'Rotate the mirrors so the laser beam hits the glowing target. Drag a mirror, or use the buttons and the slider.'));
  const TASKS = LEVELS.map((_, i) => ({ id: `puzzle-${i + 1}`, label: `Solve level ${i + 1}.` }));
  const tasks = taskList(ctx, TASKS);

  const picker = el('div', { class: 'mirrorPuzzles-top' });
  const hint = el('div', { class: 'muted small' });
  const selHolder = el('div');
  const angleSl = slider('Angle of the selected mirror', 0, 179, 0, 1, val => { angles[sel] = val; resetTimer(); }, val => val + '°');
  const minus = el('button', { type: 'button', 'aria-label': 'Turn the mirror 1 degree one way', onclick: () => { angles[sel] = mod180(angles[sel] - 1); syncSlider(); resetTimer(); } }, '− 1°');
  const plus = el('button', { type: 'button', 'aria-label': 'Turn the mirror 1 degree the other way', onclick: () => { angles[sel] = mod180(angles[sel] + 1); syncSlider(); resetTimer(); } }, '+ 1°');
  const reset = el('button', { type: 'button', onclick: () => { angles = LEVELS[li].mirrors.map(m => m.angle); solved = false; resetTimer(); syncSlider(); render(); } }, 'Reset level');
  root.append(picker, el('div', { class: 'controls mirrorPuzzles-ctrls' }, selHolder, angleSl.el, el('div', { class: 'row' }, minus, plus, reset)));

  const st = stage2d(root, rot ? 0.62 : 16 / 9, rot ? 640 : 560);
  st.canvas.style.cursor = 'pointer';
  st.canvas.setAttribute('role', 'img');
  st.canvas.setAttribute('aria-label', 'A laser, some mirrors, dark walls and a glowing target.');
  const statusEl = el('div', { class: 'mirrorPuzzles-status' });
  root.append(statusEl, hint, el('p', { class: 'small muted' }, 'Mirrors keep their place. You can only turn them. Dashed lines show the normal at each bounce.'), tasks.el);

  const sparks = new Sparks();
  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap, () => {
    const p = toScreen(LEVELS[li].target.p); sparks.burst(p.x, p.y, '95,227,154', 70, 200);
  });

  function syncSlider() { angleSl.set(mod180(angles[sel])); }
  function resetTimer() { timer = 0; }

  function buildPicker() {
    picker.replaceChildren(el('b', {}, 'Level:'), ...LEVELS.map((_, i) => el('button', {
      type: 'button', class: (i === li ? 'on ' : '') + (ctx.isDone(`puzzle-${i + 1}`) ? 'solved' : ''),
      onclick: () => setLevel(i),
    }, String(i + 1))));
  }
  function buildSelector() {
    const n = LEVELS[li].mirrors.length;
    selHolder.replaceChildren(n > 1 ? choice('Selected mirror', LEVELS[li].mirrors.map((_, i) => ({ value: String(i), label: `Mirror ${i + 1}` })), String(sel), x => { sel = +x; syncSlider(); }).el : el('span', { class: 'small muted' }, 'One mirror to turn.'));
  }
  function buildStatus() {
    statusEl.replaceChildren();
    if (solved) {
      statusEl.append(el('span', { class: 'ok' }, 'Solved'));
      if (li < LEVELS.length - 1) statusEl.append(el('button', { type: 'button', class: 'primary', onclick: () => setLevel(li + 1) }, 'Next level'));
      else statusEl.append(el('span', {}, 'All five levels are done.'));
    } else statusEl.append(el('span', { class: 'muted' }, `${LEVELS[li].title} of ${LEVELS.length}`));
  }
  // Level 2's hint talks about "the top"; when the picture is turned, say it without a direction.
  const hintText = () => rot && li === 1 ? 'The dark wall stops light. Send the beam around the end of it.' : LEVELS[li].hint;
  function render() { buildPicker(); buildSelector(); buildStatus(); hint.textContent = hintText(); }
  function setLevel(i: number) {
    li = i; sel = 0; angles = LEVELS[i].mirrors.map(m => m.angle);
    const q = hash.get('angles'); if (q && i === clamp((+(hash.get('level') ?? 1) || 1) - 1, 0, 4)) q.split(',').forEach((x, k) => { if (k < angles.length) angles[k] = +x; });
    solved = false; timer = 0; levelAt = performance.now(); render(); syncSlider();
  }

  // ---- geometry: logical 800x450 space scaled (and turned on phones) to the canvas
  const scale = () => rot ? Math.min(st.w / H, st.h / W) : Math.min(st.w / W, st.h / H);
  const origin = () => { const s = scale(); return rot ? v((st.w - H * s) / 2, (st.h - W * s) / 2) : v((st.w - W * s) / 2, (st.h - H * s) / 2); };
  const toLogical = (p: V2): V2 => {
    const s = scale(), o = origin();
    return rot ? v((p.y - o.y) / s, H - (p.x - o.x) / s) : v((p.x - o.x) / s, (p.y - o.y) / s);
  };
  const toScreen = (p: V2): V2 => {
    const s = scale(), o = origin();
    return rot ? v(o.x + (H - p.y) * s, o.y + p.x * s) : v(o.x + p.x * s, o.y + p.y * s);
  };
  const applyLogical = (c: CanvasRenderingContext2D) => {
    const s = scale(), o = origin();
    c.translate(o.x, o.y); c.scale(s, s);
    if (rot) { c.translate(H, 0); c.rotate(Math.PI / 2); }
  };

  let dragMirror = -1, dragStart = 0, dragAngle0 = 0, levelAt = 0;
  const stopDrag = onDrag(st.canvas, {
    start: p => {
      const q = toLogical(p), lv = LEVELS[li], thr = Math.max(60, 34 / scale()); // at least 34 CSS px
      let best = -1, bd = Infinity;
      lv.mirrors.forEach((m, i) => { const d = len(sub(q, m.c)); if (d < bd) { bd = d; best = i; } });
      if (best < 0 || bd > thr) return false;
      dragMirror = best; sel = best; buildSelector(); syncSlider();
      dragStart = Math.atan2(q.y - lv.mirrors[best].c.y, q.x - lv.mirrors[best].c.x); dragAngle0 = angles[best];
      st.canvas.style.cursor = 'grabbing';
    },
    move: p => {
      if (dragMirror < 0) return;
      const q = toLogical(p), c = LEVELS[li].mirrors[dragMirror].c;
      const ang = Math.atan2(q.y - c.y, q.x - c.x);
      angles[dragMirror] = mod180(dragAngle0 + (ang - dragStart) / RAD); syncSlider(); resetTimer();
    },
    end: () => { dragMirror = -1; st.canvas.style.cursor = 'pointer'; },
  });

  // static floor and walls, cached per size and level
  let bg: HTMLCanvasElement | null = null, bgKey = '';
  function room() {
    const key = `${st.w}x${st.h}:${li}`;
    if (bg && bgKey === key) return bg;
    bgKey = key;
    const lv = LEVELS[li];
    bg = layer(st.w, st.h, c => {
      c.fillStyle = '#0b0c10'; c.fillRect(0, 0, st.w, st.h);
      c.save(); applyLogical(c);
      c.fillStyle = '#16171c'; c.fillRect(0, 0, W, H);
      // floor: squared like the students' notebooks, a heavier line every 50
      c.strokeStyle = 'rgba(242,239,230,0.05)'; c.lineWidth = 1; c.beginPath();
      for (let x = 10; x < W; x += 10) { if (x % 50) { c.moveTo(x, 0); c.lineTo(x, H); } }
      for (let y = 10; y < H; y += 10) { if (y % 50) { c.moveTo(0, y); c.lineTo(W, y); } }
      c.stroke();
      c.strokeStyle = 'rgba(242,239,230,0.12)'; c.lineWidth = 1; c.beginPath();
      for (let x = 50; x < W; x += 50) { c.moveTo(x, 0); c.lineTo(x, H); }
      for (let y = 50; y < H; y += 50) { c.moveTo(0, y); c.lineTo(W, y); }
      c.stroke();
      // walls: concrete blocks with a lit top edge and a shadow
      for (const w of lv.walls) {
        const d = norm(sub(w.b, w.a)), nx = -d.y, ny = d.x, hw = 9, L = len(sub(w.b, w.a));
        const quad = (o: number, ww: number) => {
          c.beginPath();
          c.moveTo(w.a.x + nx * ww + o, w.a.y + ny * ww + o); c.lineTo(w.b.x + nx * ww + o, w.b.y + ny * ww + o);
          c.lineTo(w.b.x - nx * ww + o, w.b.y - ny * ww + o); c.lineTo(w.a.x - nx * ww + o, w.a.y - ny * ww + o); c.closePath();
        };
        c.save(); quad(7, hw); c.fillStyle = '#000'; c.fill(); c.restore();
        quad(0, hw);
        c.fillStyle = '#4b4c53'; c.fill(); c.strokeStyle = '#0b0c10'; c.lineWidth = 2; c.stroke();
        c.strokeStyle = '#0b0c10'; c.lineWidth = 1.5;
        for (let t = 22; t < L; t += 22) { const px = w.a.x + d.x * t, py = w.a.y + d.y * t; c.beginPath(); c.moveTo(px + nx * hw, py + ny * hw); c.lineTo(px - nx * hw, py - ny * hw); c.stroke(); }
        // hazard stripes at the free end
        c.save(); quad(0, hw); c.clip();
        c.fillStyle = YELLOW;
        const end = w.a.y < w.b.y ? w.a : w.b;
        for (let k = -2; k < 3; k++) { c.beginPath(); c.moveTo(end.x - 12 + k * 8, end.y); c.lineTo(end.x - 6 + k * 8, end.y); c.lineTo(end.x + 6 + k * 8, end.y + 14); c.lineTo(end.x + k * 8, end.y + 14); c.closePath(); c.fill(); }
        c.restore();
      }
      // frame of the room
      c.strokeStyle = '#2a2b31'; c.lineWidth = 8; c.strokeRect(0, 0, W, H);
      c.strokeStyle = '#55586a'; c.lineWidth = 2; c.strokeRect(5, 5, W - 10, H - 10);
      c.restore();
      vignette(c, st.w, st.h, 0.4);
    });
    return bg;
  }

  function draw(t: number, dt: number) {
    const lv = LEVELS[li], c = st.ctx, s = scale();
    c.drawImage(room(), 0, 0, st.w, st.h);
    c.save(); applyLogical(c);
    const px = 1 / s; // one CSS pixel in logical units

    // beam
    const path = levelPath(lv, angles);
    const flick = reduced ? 1 : 0.94 + 0.06 * Math.sin(t * 13);
    glowPath(c, path, '255,59,59', px * 1.4, flick);
    // light travelling along the beam
    if (!reduced) {
      let total = 0; const segL = path.slice(1).map((p, i) => { const l = len(sub(p, path[i])); total += l; return l; });
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < Math.floor(total / 60); k++) {
        let d = ((t * 220 + k * 60) % total), i = 0;
        while (i < segL.length - 1 && d > segL[i]) { d -= segL[i]; i++; }
        const a = path[i], b = path[i + 1], u = d / (segL[i] || 1);
        const q = v(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
        c.fillStyle = 'rgba(255,200,190,0.85)'; c.beginPath(); c.arc(q.x, q.y, 1.6 * px * 1.3, 0, 7); c.fill();
      }
      c.restore();
    }
    // dashed normals and a glint at each mirror hit
    const segs = lv.mirrors.map((m, i) => mirrorSegment(m.c, angles[i]));
    c.save(); c.setLineDash([4, 4]); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5 * px;
    for (let i = 1; i < path.length - 1; i++) {
      const p = path[i];
      const seg = segs.find(sg => { const e = sub(sg.b, sg.a), tt = clamp(dot(sub(p, sg.a), e) / dot(e, e), 0, 1); return len(sub(p, add(sg.a, mul(e, tt)))) < 1.5; });
      if (!seg) continue;
      const e = norm(sub(seg.b, seg.a)); let nn = v(-e.y, e.x);
      if (dot(nn, sub(path[i - 1], p)) < 0) nn = mul(nn, -1);
      c.beginPath(); c.moveTo(p.x - nn.x * 4, p.y - nn.y * 4); c.lineTo(p.x + nn.x * 30, p.y + nn.y * 30); c.stroke();
    }
    c.restore();
    // where the beam ends on a wall
    const endP = path[path.length - 1];
    bloom(c, endP.x, endP.y, 22 * px * 1.2, '255,70,60', 0.7);

    // target: a light sensor
    const hit = distToPath(lv.target.p, path) < lv.target.r;
    hitNow = hit;
    const tp = lv.target.p, tr = lv.target.r, col = hit ? '95,227,154' : '255,207,51';
    const pulse = reduced ? 1 : 1 + 0.12 * Math.sin(t * 4);
    bloom(c, tp.x, tp.y, tr * (hit ? 4.2 : 3) * pulse, col, hit ? 0.75 : 0.45);
    c.fillStyle = '#0b0c10'; c.beginPath(); c.arc(tp.x, tp.y, tr + 4, 0, 7); c.fill();
    c.strokeStyle = '#8a8984'; c.lineWidth = 4; c.beginPath(); c.arc(tp.x, tp.y, tr + 2, 0, 7); c.stroke();
    c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); c.arc(tp.x, tp.y, tr + 4.5, 0, 7); c.stroke();
    c.strokeStyle = `rgba(${col},1)`; c.lineWidth = 2.5; c.beginPath(); c.arc(tp.x, tp.y, tr - 1, 0, 7); c.stroke();
    c.strokeStyle = `rgba(${col},0.6)`; c.lineWidth = 1.5; c.beginPath(); c.arc(tp.x, tp.y, tr * 0.62, 0, 7); c.stroke();
    c.fillStyle = `rgba(${col},1)`; c.beginPath(); c.arc(tp.x, tp.y, tr * 0.32, 0, 7); c.fill();
    if (hit) bloom(c, tp.x, tp.y, tr * 1.2, '235,255,240', 0.8);
    if (!reduced) { // turning tick marks
      c.strokeStyle = `rgba(${col},0.8)`; c.lineWidth = 2;
      for (let k = 0; k < 4; k++) { const a0 = t * (hit ? 3 : 0.8) + k * Math.PI / 2; c.beginPath(); c.arc(tp.x, tp.y, tr + 8, a0, a0 + 0.5); c.stroke(); }
    }

    // mirrors on their turning stands
    lv.mirrors.forEach((m, i) => {
      const sgm = segs[i], selected = i === sel;
      const ringR = MIRROR_HALF + 12;
      c.save(); c.strokeStyle = selected ? CYAN : 'rgba(169,165,149,0.45)'; c.lineWidth = (selected ? 2 : 1.5) * px * 1.2;
      c.setLineDash([6 * px * 1.3, 5 * px * 1.3]); c.lineDashOffset = reduced ? 0 : -t * 20;
      c.beginPath(); c.arc(m.c.x, m.c.y, ringR, 0, 7); c.stroke(); c.restore();
      // stand
      c.fillStyle = '#2a2b31'; c.beginPath(); c.arc(m.c.x, m.c.y, 11, 0, 7); c.fill();
      c.strokeStyle = '#000'; c.lineWidth = 2; c.stroke();
      // mirror: dark back, silver face, glass highlight
      const d = norm(sub(sgm.b, sgm.a)), nx = -d.y, ny = d.x;
      c.save(); c.lineCap = 'butt';
      c.strokeStyle = '#000'; c.lineWidth = 11; c.beginPath(); c.moveTo(sgm.a.x, sgm.a.y); c.lineTo(sgm.b.x, sgm.b.y); c.stroke();
      c.strokeStyle = '#2e2f35'; c.lineWidth = 8; c.beginPath(); c.moveTo(sgm.a.x, sgm.a.y); c.lineTo(sgm.b.x, sgm.b.y); c.stroke();
      const mg = c.createLinearGradient(sgm.a.x, sgm.a.y, sgm.b.x, sgm.b.y);
      mg.addColorStop(0, '#9a9993'); mg.addColorStop(0.35, '#ffffff'); mg.addColorStop(0.5, '#bdbcb5'); mg.addColorStop(0.8, '#fbfaf5'); mg.addColorStop(1, '#94938d');
      c.strokeStyle = mg; c.lineWidth = 6; c.beginPath(); c.moveTo(sgm.a.x, sgm.a.y); c.lineTo(sgm.b.x, sgm.b.y); c.stroke();
      c.strokeStyle = 'rgba(190,245,235,0.55)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(sgm.a.x + nx * 2, sgm.a.y + ny * 2); c.lineTo(sgm.b.x + nx * 2, sgm.b.y + ny * 2); c.stroke();
      c.restore();
      // grip knobs at the ends
      for (const e of [sgm.a, sgm.b]) { c.fillStyle = selected ? CYAN : MUTED; c.fillRect(e.x - 4, e.y - 4, 8, 8); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.strokeRect(e.x - 4, e.y - 4, 8, 8); }
      c.fillStyle = selected ? CYAN : '#55586a'; c.beginPath(); c.arc(m.c.x, m.c.y, 4.5, 0, 7); c.fill();
    });
    // glints where the beam bounces
    for (let i = 1; i < path.length - 1; i++) { bloom(c, path[i].x, path[i].y, 16, '255,90,80', 0.8); bloom(c, path[i].x, path[i].y, 4, '255,240,235', 1); }

    // laser
    const L0 = lv.laser, ld = lv.laserDir * RAD;
    drawLaser(c, L0.x + Math.cos(ld) * 4, L0.y + Math.sin(ld) * 4, ld, 46, true, t);
    c.restore();

    // labels in screen space (they stay upright when the picture is turned)
    const ls = toScreen(rot ? v(lv.laser.x - 18, lv.laser.y - 50) : v(lv.laser.x - 18, lv.laser.y + 28));
    pill(c, 'laser', ls.x, ls.y, TEXT, 'center', 12);
    if (lv.mirrors.length > 1) lv.mirrors.forEach((m, i) => {
      const selected = i === sel;
      const off = Math.max(24, 18 / s), by = m.c.y < H / 2 ? m.c.y + MIRROR_HALF + off : m.c.y - MIRROR_HALF - off;
      const p = toScreen(v(m.c.x, by)), r = 12;
      // square number block, like a numbered section
      c.fillStyle = '#000'; c.fillRect(p.x - r + 3, p.y - r + 3, 2 * r, 2 * r);
      c.fillStyle = selected ? CYAN : MUTED; c.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
      c.strokeStyle = '#0b0c10'; c.lineWidth = 2; c.strokeRect(p.x - r, p.y - r, 2 * r, 2 * r);
      c.fillStyle = '#0b0c10'; c.font = `700 15px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), p.x, p.y + 1);
    });

    // solve check (hold for 0.4 s)
    if (!solved) {
      timer = hit ? timer + dt : 0;
      if (timer >= HOLD_SECONDS) { solved = true; complete(`puzzle-${li + 1}`); render(); }
    }
    // progress ring while holding
    const tps = toScreen(tp);
    if (!solved && hit && timer > 0) {
      const q = clamp(timer / HOLD_SECONDS, 0, 1);
      c.strokeStyle = GOOD; c.lineWidth = 4; c.lineCap = 'butt'; c.beginPath(); c.arc(tps.x, tps.y, tr * s + 14, -Math.PI / 2, -Math.PI / 2 + q * 2 * Math.PI); c.stroke();
    }
    if (solved) pill(c, 'Solved', st.w - 14, 24, GOOD, 'right', 15, 700, { border: GOOD });
    // level title flashes in when a level starts
    const since = (performance.now() - levelAt) / 1000;
    if (since < 1.6 && !reduced) {
      c.save(); c.globalAlpha = Math.min(1, since * 4) * Math.min(1, (1.6 - since) * 2.5);
      bigTag(c, `${lv.title} of ${LEVELS.length}`, st.w / 2, st.h / 2, YELLOW, 24);
      c.restore();
    }
    sparks.step(dt); sparks.draw(c);
  }

  setLevel(li);
  const loop = animLoop(st.canvas, draw);
  return () => { loop.stop(); stopDrag(); st.destroy(); };
};
