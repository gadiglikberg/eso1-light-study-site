import type { SimMount } from '../types';
import { el, stage2d, slider, choice, taskList, onDrag, addStyle } from '../ui';
import { distToPath, sub, dot, len, norm, v, add, mul, clamp } from '../physics';
import type { V2 } from '../physics';
import { LEVELS, W, H, MIRROR_HALF, HOLD_SECONDS, levelPath, mirrorSegment } from './mirror-levels';
import { TEXT, CYAN, GOOD, animLoop, layer, bloom, glowPath, pill, drawLaser, celebrating } from './lab-art';

const RAD = Math.PI / 180;
const mod180 = (x: number) => ((Math.round(x) % 180) + 180) % 180;

export const mount: SimMount = (root, ctx) => {
  addStyle('mirrorPuzzles', `
    .mirrorPuzzles-top{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 10px;font-size:.9rem;color:var(--muted)}
    .mirrorPuzzles-top span{margin-right:4px}
    .sim .mirrorPuzzles-top button{min-width:38px;min-height:38px;padding:4px 10px;font-size:.9rem}
    .sim .mirrorPuzzles-top button.solved:not(.on){border-color:var(--good);color:var(--good)}
    .mirrorPuzzles-ctrls{margin:12px 0 0}.mirrorPuzzles-ctrls button{min-height:44px}
    .mirrorPuzzles-status{min-height:44px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:10px 0 0}
    .mirrorPuzzles-status .ok{color:var(--good);font-weight:700}`);
  const hash = new URLSearchParams(location.hash.split('/')[3] || '');

  let li = clamp((+(hash.get('level') ?? 1) || 1) - 1, 0, LEVELS.length - 1);
  let angles: number[] = [];
  let sel = 0;
  let timer = 0, solved = false, hitNow = false;

  // On narrow screens the puzzle is turned a quarter turn so it fills a tall canvas and stays large.
  const rot = root.clientWidth < 560;

  const TASKS = LEVELS.map((_, i) => ({ id: `puzzle-${i + 1}`, label: `Solve level ${i + 1}.` }));
  const tasks = taskList(ctx, TASKS);

  const picker = el('div', { class: 'mirrorPuzzles-top' });
  const selHolder = el('div');
  const angleSl = slider('Angle of the selected mirror', 0, 179, 0, 1, val => { angles[sel] = val; resetTimer(); }, val => val + '°');
  const minus = el('button', { type: 'button', 'aria-label': 'Turn the mirror 1 degree one way', onclick: () => { angles[sel] = mod180(angles[sel] - 1); syncSlider(); resetTimer(); } }, '− 1°');
  const plus = el('button', { type: 'button', 'aria-label': 'Turn the mirror 1 degree the other way', onclick: () => { angles[sel] = mod180(angles[sel] + 1); syncSlider(); resetTimer(); } }, '+ 1°');
  const reset = el('button', { type: 'button', onclick: () => { angles = LEVELS[li].mirrors.map(m => m.angle); solved = false; resetTimer(); syncSlider(); render(); } }, 'Reset level');
  root.append(tasks.el, picker);

  const st = stage2d(root, rot ? 0.62 : 16 / 9, rot ? 640 : 560);
  st.canvas.style.cursor = 'pointer';
  st.canvas.setAttribute('role', 'img');
  st.canvas.setAttribute('aria-label', 'A laser, some mirrors, dark walls and a glowing target.');
  const statusEl = el('div', { class: 'mirrorPuzzles-status' });
  root.append(
    statusEl,
    el('div', { class: 'controls mirrorPuzzles-ctrls' }, selHolder, angleSl.el, el('div', { class: 'row' }, minus, plus)),
    el('details', { class: 'more' }, el('summary', {}, 'More controls'), el('div', { class: 'row' }, reset)),
  );

  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap);

  function syncSlider() { angleSl.set(mod180(angles[sel])); }
  function resetTimer() { timer = 0; }

  function buildPicker() {
    picker.replaceChildren(el('span', {}, 'Level'), ...LEVELS.map((_, i) => el('button', {
      type: 'button', class: (i === li ? 'on ' : '') + (ctx.isDone(`puzzle-${i + 1}`) ? 'solved' : ''),
      'aria-label': `Level ${i + 1}` + (ctx.isDone(`puzzle-${i + 1}`) ? ', solved' : ''),
      onclick: () => setLevel(i),
    }, String(i + 1))));
  }
  function buildSelector() {
    const n = LEVELS[li].mirrors.length;
    selHolder.replaceChildren(...(n > 1 ? [choice('Selected mirror', LEVELS[li].mirrors.map((_, i) => ({ value: String(i), label: `Mirror ${i + 1}` })), String(sel), x => { sel = +x; syncSlider(); }).el] : []));
    selHolder.style.display = n > 1 ? '' : 'none';
  }
  function buildStatus() {
    statusEl.replaceChildren();
    if (solved) {
      statusEl.append(el('span', { class: 'ok' }, '✓ Solved.'));
      if (li < LEVELS.length - 1) statusEl.append(el('button', { type: 'button', class: 'primary', onclick: () => setLevel(li + 1) }, 'Next level'));
      else statusEl.append(el('span', {}, 'All five levels are done.'));
    } else statusEl.append(el('span', {}, hintText()));
  }
  // Level 2's hint talks about "the top"; when the picture is turned, say it without a direction.
  const hintText = () => rot && li === 1 ? 'The dark wall stops light. Send the beam around the end of it.' : LEVELS[li].hint;
  function render() { buildPicker(); buildSelector(); buildStatus(); }
  function setLevel(i: number) {
    li = i; sel = 0; angles = LEVELS[i].mirrors.map(m => m.angle);
    const q = hash.get('angles'); if (q && i === clamp((+(hash.get('level') ?? 1) || 1) - 1, 0, 4)) q.split(',').forEach((x, k) => { if (k < angles.length) angles[k] = +x; });
    solved = false; timer = 0; render(); syncSlider();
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

  let dragMirror = -1, dragStart = 0, dragAngle0 = 0;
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
      c.fillStyle = '#17181d'; c.fillRect(0, 0, W, H);
      // walls: plain flat bars
      for (const w of lv.walls) {
        const d = norm(sub(w.b, w.a)), nx = -d.y, ny = d.x, hw = 8;
        c.beginPath();
        c.moveTo(w.a.x + nx * hw, w.a.y + ny * hw); c.lineTo(w.b.x + nx * hw, w.b.y + ny * hw);
        c.lineTo(w.b.x - nx * hw, w.b.y - ny * hw); c.lineTo(w.a.x - nx * hw, w.a.y - ny * hw); c.closePath();
        c.fillStyle = '#4a4c55'; c.fill();
      }
      // edge of the room
      c.strokeStyle = '#34363f'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, W - 3, H - 3);
      c.restore();
    });
    return bg;
  }

  function draw(_t: number, dt: number) {
    const lv = LEVELS[li], c = st.ctx, s = scale();
    c.drawImage(room(), 0, 0, st.w, st.h);
    c.save(); applyLogical(c);
    const px = 1 / s; // one CSS pixel in logical units

    // beam
    const path = levelPath(lv, angles);
    glowPath(c, path, '255,59,59', px * 1.4, 1);
    // dashed normals at each mirror hit
    const segs = lv.mirrors.map((m, i) => mirrorSegment(m.c, angles[i]));
    c.save(); c.setLineDash([4, 4]); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.2 * px;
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

    // target: a light sensor that glows green when the beam hits it
    const hit = distToPath(lv.target.p, path) < lv.target.r;
    hitNow = hit;
    const tp = lv.target.p, tr = lv.target.r, col = hit ? '95,227,154' : '255,207,51';
    bloom(c, tp.x, tp.y, tr * (hit ? 4 : 2.6), col, hit ? 0.7 : 0.35);
    c.fillStyle = '#0b0c10'; c.beginPath(); c.arc(tp.x, tp.y, tr + 2, 0, 7); c.fill();
    c.strokeStyle = `rgba(${col},1)`; c.lineWidth = 2.5; c.beginPath(); c.arc(tp.x, tp.y, tr - 1, 0, 7); c.stroke();
    c.fillStyle = `rgba(${col},1)`; c.beginPath(); c.arc(tp.x, tp.y, tr * 0.35, 0, 7); c.fill();

    // mirrors on their pivots
    lv.mirrors.forEach((m, i) => {
      const sgm = segs[i], selected = i === sel && lv.mirrors.length > 1;
      if (selected) {
        c.save(); c.strokeStyle = CYAN; c.globalAlpha = 0.7; c.lineWidth = 1.5 * px;
        c.setLineDash([6 * px, 5 * px]);
        c.beginPath(); c.arc(m.c.x, m.c.y, MIRROR_HALF + 12, 0, 7); c.stroke(); c.restore();
      }
      c.save(); c.lineCap = 'butt';
      c.strokeStyle = '#2c2e35'; c.lineWidth = 9; c.beginPath(); c.moveTo(sgm.a.x, sgm.a.y); c.lineTo(sgm.b.x, sgm.b.y); c.stroke();
      c.strokeStyle = '#d9dbe0'; c.lineWidth = 5; c.beginPath(); c.moveTo(sgm.a.x, sgm.a.y); c.lineTo(sgm.b.x, sgm.b.y); c.stroke();
      c.restore();
      c.fillStyle = '#5d5f68'; c.beginPath(); c.arc(m.c.x, m.c.y, 4, 0, 7); c.fill();
    });
    // glints where the beam bounces
    for (let i = 1; i < path.length - 1; i++) { bloom(c, path[i].x, path[i].y, 16, '255,90,80', 0.8); bloom(c, path[i].x, path[i].y, 4, '255,240,235', 1); }

    // laser
    const L0 = lv.laser, ld = lv.laserDir * RAD;
    drawLaser(c, L0.x + Math.cos(ld) * 4, L0.y + Math.sin(ld) * 4, ld, 46, true);
    c.restore();

    // labels in screen space (they stay upright when the picture is turned)
    const ls = toScreen(rot ? v(lv.laser.x - 18, lv.laser.y - 50) : v(lv.laser.x - 18, lv.laser.y + 28));
    pill(c, 'Laser', ls.x, ls.y, TEXT, 'center', 12);
    if (lv.mirrors.length > 1) lv.mirrors.forEach((m, i) => {
      const off = Math.max(24, 18 / s), by = m.c.y < H / 2 ? m.c.y + MIRROR_HALF + off : m.c.y - MIRROR_HALF - off;
      const p = toScreen(v(m.c.x, by));
      pill(c, `Mirror ${i + 1}`, p.x, p.y, i === sel ? CYAN : TEXT, 'center', 12);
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
      c.strokeStyle = GOOD; c.lineWidth = 3; c.lineCap = 'butt'; c.beginPath(); c.arc(tps.x, tps.y, tr * s + 12, -Math.PI / 2, -Math.PI / 2 + q * 2 * Math.PI); c.stroke();
    }
  }

  setLevel(li);
  const loop = animLoop(st.canvas, draw);
  return () => { loop.stop(); stopDrag(); st.destroy(); };
};
