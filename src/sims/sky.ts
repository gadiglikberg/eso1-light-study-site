// Sky explorer: the sky seen from Earth, Mars or the Moon as the Sun goes down.
// Every sky pixel comes from skyColor() in physics.ts; the Sun's colour from sunColor().
import type { SimMount } from '../types';
import { el, stage2d, slider, choice, taskList, addStyle, onDrag } from '../ui';
import { clamp, type V3 } from '../physics';
import { type World, skyPixel, skyLinear, toneMap, exposure, starVisibility, sunDisc, luma, colourName, canvasTag, whenFontsReady } from './sky-view';
import { seeded } from './beaker-mc';

const TASKS = [
  { id: 'sky-earth-sunset', label: 'On Earth, bring the Sun below 5° to see a sunset.' },
  { id: 'sky-mars', label: 'On Mars, look at the sky with a high Sun (above 40°) and with a low Sun (below 8°).' },
  { id: 'sky-moon', label: 'On the Moon, look at the sky with the Sun above 20°.' },
];

const INFO: Record<World, string> = {
  earth: 'Air (mostly nitrogen, N, and oxygen, O) scatters blue light the most, so the sky is blue. At sunset the light crosses much more air, the blue is scattered away, and the Sun looks red.',
  mars: 'Very thin air full of fine dust. The dust makes the day sky light brownish-orange and the sunset glow bluish near the Sun. Colours here are an approximation.',
  moon: 'No atmosphere, so nothing scatters the light. The sky is black even in daytime.',
};

const SUN_MIN = -2, SUN_MAX = 75, TOP_ELEV = 80, HORIZON = 0.7; // horizon at 70% of the height
const RW = 160;                                     // sky buffer width in samples
const LEVELS = [8, 4, 2, 1];                        // coarse to fine passes

function param(name: string): string | null {
  const q = (location.hash.split('?')[1] || '') + '&' + location.search.slice(1);
  return new URLSearchParams(q).get(name);
}

/** Ground silhouette height in degrees above the horizon at horizontal fraction f (0..1). */
function makeGround(world: World): (f: number) => number {
  const r = seeded(world === 'earth' ? 3 : world === 'mars' ? 7 : 11);
  const waves = Array.from({ length: 6 }, (_, i) => ({ k: (i + 1) * (1.3 + r()), p: r() * 6.28, a: 1 / (i + 1.2) }));
  const rocks = Array.from({ length: world === 'mars' ? 9 : 0 }, () => ({ x: r(), w: 0.01 + r() * 0.025, h: 0.3 + r() * 0.9 }));
  return f => {
    const side = Math.min(1, Math.abs(f - 0.5) * 2.4); // keep the middle low so a setting Sun stays visible
    let n = 0; for (const w of waves) n += w.a * Math.sin(w.k * f * 6.28 + w.p);
    if (world === 'earth') return 0.35 + side * side * (2.6 + 1.1 * n);
    if (world === 'mars') {
      let h = 0.3 + 0.25 * n + side * 0.8;
      for (const k of rocks) { const d = Math.abs(f - k.x) / k.w; if (d < 1) h += k.h * Math.sqrt(1 - d * d); }
      return Math.max(0.15, h);
    }
    // Moon: a crater rim, higher at both sides
    return 0.3 + 0.2 * n + Math.pow(side, 2.2) * 4.2;
  };
}

const GROUND: Record<World, [string, string]> = {
  earth: ['#0d1810', '#05080a'], mars: ['#2a140c', '#0c0605'], moon: ['#26262a', '#0b0b0d'],
};

const rgbCss = (c: V3, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

export const mount: SimMount = (root, ctx) => {
  addStyle('sky', `
    .sky-stage canvas { cursor: ns-resize; }
    .sky-read { display: flex; flex-wrap: wrap; gap: 0; margin: 12px 0; padding: 0 2px 2px 0; }
    .sky-read .readout { display: inline-flex; align-items: center; gap: 10px; margin: 0 -2px -2px 0; padding: 7px 12px; min-height: 44px; }
    .sky-read .readout b { color: var(--accent); }
    .sky-sw { flex: none; width: 20px; height: 20px; border: 2px solid #f2efe6; display: inline-block; }
    @media (max-width: 600px) { .sky-read .readout { flex: 1 1 100%; } }
  `);
  const tl = taskList(ctx, TASKS);

  let world: World = (['earth', 'mars', 'moon'] as const).find(w => w === param('world')) || 'earth';
  const ps = Number(param('sun'));
  let sun = param('sun') !== null && Number.isFinite(ps) ? clamp(Math.round(ps), SUN_MIN, SUN_MAX) : 50;
  let marsHigh = false, marsLow = false;

  root.append(el('p', {}, 'Choose a world and move the Sun with the slider, or drag it up and down in the picture. Watch how diffusion (scattering) of sunlight colours the sky.'));
  const ch = choice<World>('World', [{ value: 'earth', label: 'Earth' }, { value: 'mars', label: 'Mars' }, { value: 'moon', label: 'Moon' }], world, v => { world = v; restart(); });
  const sl = slider('Height of the Sun', SUN_MIN, SUN_MAX, sun, 1, v => setSun(v, false), v => `${v}°`);
  root.append(el('div', { class: 'controls' }, ch.el, sl.el));

  const narrow = (root.clientWidth || 600) < 560;
  const stage = stage2d(root, narrow ? 4 / 3 : 16 / 9, 540);
  stage.wrap.classList.add('sky-stage');
  const c = stage.ctx;

  const info = el('p', { class: 'note' });
  const mk = () => { const sw = el('span', { class: 'sky-sw' }); const b = el('b', {}); return { sw, b }; };
  const rTop = mk(), rNear = mk(), rSun = mk();
  root.append(el('div', { class: 'sky-read' },
    el('span', { class: 'readout' }, rTop.sw, 'Sky overhead: ', rTop.b),
    el('span', { class: 'readout' }, rNear.sw, 'Sky near the Sun: ', rNear.b),
    el('span', { class: 'readout' }, rSun.sw, 'The Sun: ', rSun.b)), info, tl.el);

  // ---- progressive sky buffer ----
  const buf = document.createElement('canvas'); const bctx = buf.getContext('2d')!;
  let RH = 90, img = bctx.createImageData(RW, RH), lum = new Float32Array(RW * RH);
  let level = 0, row = 0, dirty = true, ground = makeGround(world);
  const geo = () => { const yH = stage.h * HORIZON; return { yH, dpp: TOP_ELEV / yH }; };

  function restart() {
    level = 0; row = 0; dirty = true; ground = makeGround(world);
    info.textContent = INFO[world];
    updateReadouts(); checkTasks();
  }
  function resize() {
    RH = Math.max(40, Math.round((RW * stage.h) / Math.max(1, stage.w)));
    buf.width = RW; buf.height = RH; img = bctx.createImageData(RW, RH); lum = new Float32Array(RW * RH);
    level = 0; row = 0; dirty = true;
  }
  function setSun(v: number, fromDrag: boolean) {
    v = clamp(Math.round(v), SUN_MIN, SUN_MAX);
    if (fromDrag) sl.set(v);
    if (v === sun) return;
    sun = v; level = 0; row = 0; dirty = true;
    updateReadouts(); checkTasks();
  }

  /** Compute rows of the current pass until the time budget is used. Returns true if anything changed. */
  function work(budgetMs: number): boolean {
    if (level >= LEVELS.length) return false;
    const t0 = performance.now(), { yH, dpp } = geo();
    const d = img.data, half = RW / 2, sx = stage.w / RW, sy = stage.h / RH, k = exposure(world, sun);
    while (level < LEVELS.length && performance.now() - t0 < budgetMs) {
      const s = LEVELS[level];
      const elev = (yH - (row + 0.5) * sy) * dpp;
      if (elev > -4) {
        for (let i = 0; i < half; i += s) {
          const az = ((i + 0.5) * sx - stage.w / 2) * dpp;
          const lin = skyLinear(world, elev, az, sun), col = toneMap(lin, k);
          const r = col[0] * 255, g = col[1] * 255, b = col[2] * 255, L = luma(lin);
          for (let jj = row; jj < Math.min(RH, row + s); jj++) for (let ii = i; ii < i + s; ii++) {
            for (const x of [ii, RW - 1 - ii]) { const o = (jj * RW + x) * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; lum[jj * RW + x] = L; }
          }
        }
      } else {
        for (let jj = row; jj < Math.min(RH, row + s); jj++) for (let x = 0; x < RW; x++) { const o = (jj * RW + x) * 4; d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = 255; lum[jj * RW + x] = 1; }
      }
      row += s;
      if (row >= RH) { row = 0; level++; }
    }
    bctx.putImageData(img, 0, 0);
    return true;
  }

  // fixed star field (only shown where the sky is black)
  const sr = seeded(2024);
  const stars = Array.from({ length: 170 }, () => ({ fx: sr(), fy: sr() * 0.97, m: sr() ** 3, tw: sr() * 6.28 }));

  function draw() {
    const w = stage.w, h = stage.h, { yH, dpp } = geo();
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(buf, 0, 0, w, h);

    // stars where the sky is dark
    for (const s of stars) {
      const x = s.fx * w, y = s.fy * yH;
      const bi = Math.min(RH - 1, Math.floor((y / h) * RH)) * RW + Math.min(RW - 1, Math.floor((x / w) * RW));
      const a = starVisibility(lum[bi]) * (0.35 + 0.65 * s.m);
      if (a < 0.03) continue;
      c.fillStyle = `rgba(235,240,255,${a.toFixed(3)})`;
      const r = 0.6 + s.m * 1.1; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
    }

    // the Sun: disc size is exaggerated so it is easy to see
    const sd = sunDisc(world, sun);
    const sxp = w / 2, syp = yH - sun / dpp, R = Math.max(8, h * 0.028);
    const glowR = world === 'moon' ? R * 3 : world === 'mars' ? R * 3 : R * 6;
    const gg = c.createRadialGradient(sxp, syp, R * 0.6, sxp, syp, glowR);
    const ga = (world === 'moon' ? 0.22 : world === 'mars' ? 0.15 : 0.4) * sd.bright;
    gg.addColorStop(0, rgbCss(sd.rgb, ga)); gg.addColorStop(0.35, rgbCss(sd.rgb, ga * 0.35)); gg.addColorStop(1, rgbCss(sd.rgb, 0));
    c.globalCompositeOperation = 'lighter'; c.fillStyle = gg; c.fillRect(sxp - glowR, syp - glowR, glowR * 2, glowR * 2);
    c.globalCompositeOperation = 'source-over';
    const disc = sd.rgb.map(x => Math.min(1, 0.15 + x * (0.25 + 0.75 * sd.bright))) as V3;
    if (sun > -0.5) { c.fillStyle = rgbCss(disc); c.beginPath(); c.arc(sxp, syp, R, 0, 6.283); c.fill(); }

    // ground silhouette
    const gr = c.createLinearGradient(0, yH - 6 / dpp, 0, h);
    gr.addColorStop(0, GROUND[world][0]); gr.addColorStop(1, GROUND[world][1]);
    c.fillStyle = gr; c.beginPath(); c.moveTo(0, h);
    const n = 120;
    for (let i = 0; i <= n; i++) { const f = i / n; c.lineTo(f * w, yH - ground(f) / dpp); }
    c.lineTo(w, h); c.closePath(); c.fill();
    // a thin rim of light on the ground edge near a low Sun
    if (sun < 15 && sun > -1.5 && world === 'earth') {
      c.strokeStyle = rgbCss(sd.rgb, 0.35 * sd.bright * (1 - sun / 15)); c.lineWidth = 1.5; c.beginPath();
      let first = true;
      for (let i = 0; i <= n; i++) {
        const f = i / n; if (Math.abs(f - 0.5) > 0.22) continue;
        const y = yH - ground(f) / dpp; if (first) c.moveTo(f * w, y); else c.lineTo(f * w, y); first = false;
      }
      c.stroke();
    }

    // labels and elevation scale: square mono tags (docs/DESIGN.md)
    c.strokeStyle = '#f2efe6'; c.lineWidth = 2;
    for (const e of [20, 40, 60]) {
      const y = Math.round(yH - e / dpp); c.beginPath(); c.moveTo(0, y); c.lineTo(10, y); c.stroke();
      canvasTag(c, `${e}°`, 10, y, { kind: 'muted' });
    }
    // one tag for the Sun: solid block, one fill, no outlined glyphs
    const ly = sun > 60 ? syp + R + 18 : sun < 2 ? yH - ground(0.5) / dpp - R - 20 : syp - R - 16;
    canvasTag(c, `Sun: ${sun}°`, sxp, ly, { align: 'center', kind: 'yellow' });
    canvasTag(c, 'Looking towards the Sun', w / 2, Math.min(h - 44, yH + 30), { align: 'center', kind: 'muted' });
    canvasTag(c, 'Sun size not to scale', w - 8, h - 8, { align: 'right', base: 'bottom', kind: 'muted' });
    canvasTag(c, world === 'earth' ? 'Earth' : world === 'mars' ? 'Mars' : 'The Moon', w - 10, 10,
      { align: 'right', base: 'top', font: '800 18px Bricolage, "Arial Black", sans-serif', upper: false });
  }

  function updateReadouts() {
    const top = skyPixel(world, 85, 180, sun), near = skyPixel(world, Math.max(2, sun + 5), 8, sun);
    const sd = sunDisc(world, sun), sc = sd.rgb.map(x => x * (0.3 + 0.7 * sd.bright)) as V3;
    const set = (r: { sw: HTMLElement; b: HTMLElement }, col: V3, name: string) => { r.sw.style.background = rgbCss(col); r.b.textContent = name; };
    set(rTop, top, skyName(top)); set(rNear, near, skyName(near));
    set(rSun, sc, sun < -0.3 ? 'below the horizon' : sunName(sc));
  }
  /** Display name only: a dark sky on a world with air still has a colour, so do not call it black or grey. */
  function skyName(c: V3) {
    const n = colourName(c);
    if (world === 'moon' || (n !== 'black' && n !== 'grey') || Math.max(c[0], c[1], c[2]) > 0.4) return n;
    return c[2] >= c[0] ? 'dark blue' : 'dim';
  }
  function sunName(c: V3) {
    const [r, g, b] = c;
    if (r > 0.9 && g > 0.85 && b > 0.75) return 'white';
    if (g > 0.75 * r) return b > 0.55 * r ? 'white-yellow' : 'yellow';
    if (g > 0.4 * r) return 'orange';
    return 'red';
  }
  function checkTasks() {
    if (world === 'earth' && sun < 5) tl.complete('sky-earth-sunset');
    if (world === 'mars') { if (sun > 40) marsHigh = true; if (sun < 8) marsLow = true; if (marsHigh && marsLow) tl.complete('sky-mars'); }
    if (world === 'moon' && sun > 20) tl.complete('sky-moon');
  }

  const offDrag = onDrag(stage.canvas, { move: p => { const { yH, dpp } = geo(); setSun((yH - p.y) * dpp, true); } });
  stage.onResize(() => { resize(); });

  let raf = 0;
  const frame = () => {
    if (work(9) || dirty) { draw(); dirty = false; }
    raf = requestAnimationFrame(frame);
  };
  restart();
  whenFontsReady(() => { dirty = true; });
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); offDrag(); stage.destroy(); };
};
