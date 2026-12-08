// Eclipse studio: a 3D Sun-Earth-Moon model with physically computed shadows and two inset views.
import type { SimMount } from '../types';
import { el, addStyle, slider, toggle, taskList, stage2d, pointerPos } from '../ui';
import { moonLitFraction, type V3 } from '../physics';
import { analyse, phaseName, distWord, seasonWord, placeFromLatLon, wrap360, type Analysis, type EclipseState } from './eclipse/model';
import { drawGround, drawPhase } from './eclipse/insets';
import { EclipseScene, type CamPreset, type Labels } from './eclipse/scene';
import { whenFontsReady } from './sky-view';

/** Percent for readouts: 100 only when really total, 0 only when really none. */
const pct = (x: number) => x >= 0.999 ? 100 : x <= 0 ? 0 : Math.min(99, Math.max(1, Math.round(x * 100)));

const TASKS = [
  { id: 'eclipse-total', label: 'Make a total solar eclipse.' },
  { id: 'eclipse-partial', label: 'Make a partial eclipse at your place.' },
  { id: 'eclipse-ring', label: 'Make a ring-shaped eclipse.' },
  { id: 'eclipse-fullmoon', label: 'Make a full Moon with no lunar eclipse.' },
  { id: 'eclipse-lunar', label: 'Make a total lunar eclipse.' },
] as const;

const CSS = `
.eclipse-status { --ek: #1d2029; --ekt: #f2efe6; display: flex; flex-wrap: wrap; align-items: stretch; margin: 6px 0 14px; border: 2px solid #55586a; background: #15171e; }
.eclipse-status.eclipse-s-solar { --ek: #ffcf33; --ekt: #14110f; border-color: #ffcf33; }
.eclipse-status.eclipse-s-lunar { --ek: #e63b2e; --ekt: #14110f; border-color: #e63b2e; }
.eclipse-status .eclipse-kind { display: flex; align-items: center; flex: 0 1 auto; padding: 10px 16px; background: var(--ek); color: var(--ekt);
  font-family: var(--display); font-weight: 800; font-size: 1.45rem; line-height: 1.08; letter-spacing: -.02em; }
.eclipse-status .eclipse-kind::before { content: ""; flex: none; width: 14px; height: 14px; margin-right: 12px; background: var(--ekt); }
.eclipse-status.eclipse-s-none .eclipse-kind::before { background: transparent; border: 2px solid #a9a595; }
.eclipse-detail { flex: 1 1 260px; display: flex; align-items: center; padding: 8px 14px; color: var(--muted); font-size: .95rem; }
.eclipse-status.eclipse-flip .eclipse-kind { animation: eclipse-flip .14s steps(3, end); }
@keyframes eclipse-flip { from { transform: translateX(-10px); } to { transform: none; } }
.eclipse-main { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 16px; align-items: start; }
.eclipse-cap { display: flex; align-items: stretch; border: 2px solid #55586a; border-bottom: 0; background: #000; min-height: 30px; }
.eclipse-cap .eclipse-cap-n { flex: none; display: flex; align-items: center; padding: 3px 9px; background: #ffcf33; color: #14110f;
  font: 700 .74rem/1.2 var(--mono); text-transform: uppercase; letter-spacing: .08em; }
.sim .eclipse-cap h3 { display: flex; align-items: center; margin: 0; padding: 3px 10px; color: #f2efe6; font: 700 .74rem/1.25 var(--mono); text-transform: uppercase; letter-spacing: .08em; }
.eclipse-view { height: 520px; cursor: grab; }
.eclipse-view:active { cursor: grabbing; }
.eclipse-view canvas { display: block; }
.eclipse-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.eclipse-labels span { position: absolute; left: 0; top: 0; white-space: nowrap; font: 700 12px/1 var(--mono); text-transform: uppercase; letter-spacing: .06em;
  color: #f2efe6; background: #000; border: 2px solid #55586a; padding: 4px 6px 3px; }
.eclipse-labels span.eclipse-l-place { color: #14110f; background: #ffcf33; border-color: #14110f; }
.eclipse-labels span.eclipse-l-faint { color: #a9a595; background: #0b0c10; border-color: #3b3d47; }
.eclipse-labels span.eclipse-l-full { color: #f2efe6; border-color: #3b3d47; border-left: 10px solid #6a4fd8; }
.eclipse-corner, .eclipse-hint { position: absolute; bottom: 8px; pointer-events: none; padding: 4px 7px 3px; background: #000; border: 2px solid #3b3d47; }
.eclipse-corner { right: 8px; top: 8px; bottom: auto; font: 700 12px/1 var(--mono); text-transform: uppercase; letter-spacing: .06em; color: #a9a595; }
.eclipse-hint { left: 8px; max-width: calc(100% - 150px); font-size: 13px; line-height: 1.3; color: #f2efe6; }
.eclipse-nogl { position: absolute; inset: 0; display: grid; place-items: center; padding: 20px; text-align: center; color: var(--muted); }
.eclipse-side { display: grid; gap: 16px; }
.eclipse-inset .stage { border-radius: 0; }
.eclipse-inset .readout { display: block; margin-top: -2px; padding: 7px 10px; font-size: .86rem; line-height: 1.35; }
.eclipse-inset .small { margin-top: 6px; }
.eclipse-cams { display: flex; flex-wrap: wrap; gap: 0; margin-top: -2px; padding: 0 2px 2px 0; }
.sim .eclipse-cams button { margin: 0 -2px -2px 0; min-height: 44px; padding: 6px 14px; font-size: .9rem; }
.eclipse-tip { margin-top: 10px; min-height: 1.5em; }
.eclipse-tip:not(:empty) { border-left: 6px solid #ffcf33; padding: 2px 0 2px 10px; color: var(--ink); }
.eclipse-ctrls { align-items: end; }
.eclipse-ctrls .ctl { flex: 1 1 200px; }
.eclipse-ctrls .eclipse-btns { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.eclipse-ctrls .eclipse-btns button { min-height: 44px; }
@media (max-width: 860px) {
  .eclipse-main { grid-template-columns: 1fr; }
  .eclipse-view { height: 360px; }
  .eclipse-hint { bottom: auto; top: 8px; max-width: calc(100% - 16px); }
  .eclipse-corner { top: auto; bottom: 8px; }
  .eclipse-side { grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 14px; }
}
@media (max-width: 420px) {
  .eclipse-view { height: 340px; }
  .eclipse-status .eclipse-kind { font-size: 1.25rem; padding: 9px 12px; flex-basis: 100%; }
}
@media (prefers-reduced-motion: reduce) { .eclipse-status.eclipse-flip .eclipse-kind { animation: none; } }
`;

/** Optional state in the address, e.g. #/sim/eclipse?phase=0&node=0&dist=5.8 (or #/sim/eclipse/phase=0&node=0). */
function hashParams(): URLSearchParams {
  const h = location.hash;
  const i = h.indexOf('?');
  if (i >= 0) return new URLSearchParams(h.slice(i + 1));
  const parts = h.split('/');
  return new URLSearchParams(parts.length > 3 && parts[3].includes('=') ? parts[3] : '');
}

export const mount: SimMount = (root, ctx) => {
  addStyle('eclipse', CSS);
  const q = hashParams();
  const num = (k: string, d: number) => (q.has(k) && isFinite(+q.get(k)!) ? +q.get(k)! : d);
  const st: EclipseState = {
    phase: wrap360(num('phase', 28)), node: wrap360(num('node', 40)), tilt: q.get('tilt') !== '0',
    dist: Math.min(7.2, Math.max(5.6, num('dist', 6.4))), place: [-1, 0, 0],
  };
  if (q.has('lat') || q.has('lon')) st.place = placeFromLatLon(num('lat', 0), num('lon', 0));
  let playing = false;
  let cones = q.get('cones') === '1';

  // ---------- layout ----------
  root.append(el('p', {}, 'Move the Moon around its orbit and change the time of year. Put the Sun, the Moon and the Earth in a line to make eclipses.'));
  const kind = el('span', { class: 'eclipse-kind' });
  const detail = el('span', { class: 'eclipse-detail' });
  const status = el('div', { class: 'eclipse-status', 'aria-live': 'polite' }, kind, detail);
  root.append(status);
  /** Instrument caption bar above a view: a yellow number block and a mono title. */
  const cap = (n: string, title: string) => el('div', { class: 'eclipse-cap' }, el('span', { class: 'eclipse-cap-n' }, n), el('h3', {}, title));

  const view = el('div', { class: 'stage eclipse-view' });
  const labelBox = el('div', { class: 'eclipse-labels' });
  const mk = (t: string, cls = '') => { const s = el('span', { class: cls }, t); labelBox.append(s); return s; };
  const labels: Labels = { sun: mk('Sun'), earth: mk('Earth'), moon: mk('Moon'), place: mk('Your place', 'eclipse-l-place'),
    plane: mk('Plane of the Earth\'s orbit', 'eclipse-l-faint'), full: mk('Full shadow', 'eclipse-l-full'), partial: mk('Partial shadow', 'eclipse-l-faint') };
  view.append(labelBox, el('div', { class: 'eclipse-corner', 'data-label-obstacle': '' }, 'Not to scale'), el('div', { class: 'eclipse-hint', 'data-label-obstacle': '' }, 'Drag to turn. Click the Earth to choose your place.'));

  const cams = el('div', { class: 'eclipse-cams' });
  const tip = el('div', { class: 'small muted eclipse-tip' });
  const left = el('div', {}, cap('3D model', 'Sun, Earth and Moon'), view, cams, tip);

  const groundBox = el('div', { class: 'eclipse-inset' }, cap('View 01', 'From your place on Earth'));
  const groundStage = stage2d(groundBox, 1.45, 240);
  const groundRead = el('div', { class: 'readout' });
  groundBox.append(groundRead);
  const phaseBox = el('div', { class: 'eclipse-inset' }, cap('View 02', 'The Moon seen from Earth'));
  const phaseStage = stage2d(phaseBox, 1.45, 240);
  const phaseRead = el('div', { class: 'readout' });
  phaseBox.append(phaseRead, el('div', { class: 'small muted' }, 'Seen from the northern half of the Earth, like Spain.'));
  const side = el('div', { class: 'eclipse-side' }, groundBox, phaseBox);
  root.append(el('div', { class: 'eclipse-main' }, left, side));

  // ---------- controls ----------
  const stopPlay = () => { if (playing) { playing = false; playBtn.textContent = 'Play'; playBtn.classList.remove('on'); } };
  const phaseS = slider('Moon position in its orbit', 0, 360, Math.round(st.phase), 1, v => { stopPlay(); st.phase = v; update(); }, v => phaseName(v));
  const nodeS = slider('Time of year', 0, 360, Math.round(st.node), 1, v => { stopPlay(); st.node = v; update(); }, v => seasonWord(v, st.tilt));
  const distS = slider('Moon distance', 5.6, 7.2, st.dist, 0.05, v => { stopPlay(); st.dist = v; update(); }, v => distWord(v));
  const tiltT = toggle('Tilt of the Moon\'s orbit', st.tilt, v => { st.tilt = v; nodeS.set(nodeS.get()); update(); });
  const conesT = toggle('Show shadow cones', cones, v => { cones = v; scene?.setCones(v); });
  const playBtn = el('button', { type: 'button', class: 'primary' }, 'Play');
  playBtn.addEventListener('click', () => { playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play'; });
  const resetPlace = el('button', { type: 'button' }, 'Place facing the Sun');
  resetPlace.addEventListener('click', () => { setPlace([-1, 0, 0]); });
  root.append(el('div', { class: 'controls eclipse-ctrls' }, phaseS.el, nodeS.el, distS.el,
    el('div', { class: 'eclipse-btns' }, playBtn, tiltT.el, conesT.el, resetPlace)));

  const tasks = taskList(ctx, TASKS.map(t => ({ ...t })));
  root.append(tasks.el);
  root.append(el('p', { class: 'note small' }, 'Not to scale. Sizes, distances and the tilt of the Moon\'s orbit are changed so you can see them. The real tilt is small, about 5 degrees. Even so, most new Moons pass above or below the Sun.'));

  // ---------- 3D scene ----------
  let scene: EclipseScene | null = null;
  const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  try {
    if (!hasGL) throw new Error('no WebGL 2');
    scene = new EclipseScene(view, labels);
    scene.setCones(cones);
  } catch (e) {
    scene = null;
    labelBox.remove(); view.querySelector('.eclipse-hint')?.remove(); cams.remove();
    view.append(el('div', { class: 'eclipse-nogl' }, 'This browser cannot show 3D graphics (WebGL is off or not available). The two small views and the controls still work.'));
  }
  const presets: [CamPreset, string][] = [['default', 'Overview'], ['side', 'Side view'], ['top', 'Top view'], ['close', 'Close to Earth'], ['moon', 'Close to the Moon']];
  let camNow: CamPreset = 'default';
  const camBtns = presets.map(([p, label]) => el('button', { type: 'button', onclick: () => { camNow = p; scene?.setPreset(p); camBtns.forEach((b, i) => b.classList.toggle('on', presets[i][0] === p)); updateTip(); } }, label));
  camBtns[0].classList.add('on');
  cams.append(...camBtns);
  const cam = q.get('cam') as CamPreset | null;

  const ro = new ResizeObserver(() => { if (scene) scene.resize(view.clientWidth || 600, view.clientHeight || 400); });
  ro.observe(view);
  if (scene) scene.resize(view.clientWidth || 600, view.clientHeight || 400);

  // pointer: drag the Moon, click the Earth
  const canvas = scene?.renderer.domElement;
  let draggingMoon = false, downAt: { x: number; y: number; t: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if (!scene || !canvas) return;
    const p = pointerPos(e, canvas);
    downAt = { x: p.x, y: p.y, t: performance.now() };
    if (scene.hitMoon(p.x, p.y)) {
      draggingMoon = true; scene.controls.enabled = false; stopPlay();
      canvas.setPointerCapture(e.pointerId); e.preventDefault();
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!scene || !canvas) return;
    const p = pointerPos(e, canvas);
    if (draggingMoon) {
      const a = scene.phaseAt(p.x, p.y);
      if (a != null) { st.phase = Math.round(a * 2) / 2; phaseS.set(Math.round(st.phase)); update(); }
    } else if (!downAt && e.pointerType === 'mouse') {
      canvas.style.cursor = scene.hitMoon(p.x, p.y) ? 'pointer' : '';
    }
  };
  const onUp = (e: PointerEvent) => {
    if (!scene || !canvas) return;
    const p = pointerPos(e, canvas);
    if (draggingMoon) { draggingMoon = false; scene.controls.enabled = true; }
    else if (downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) < 6 && performance.now() - downAt.t < 600) {
      const hit = scene.hitEarth(p.x, p.y);
      if (hit) setPlace([hit.x, hit.y, hit.z]);
    }
    downAt = null;
  };
  if (canvas) {
    canvas.addEventListener('pointerdown', onDown, { capture: true });
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
  }

  function setPlace(p: V3) {
    const l = Math.hypot(p[0], p[1], p[2]) || 1;
    st.place = [p[0] / l, p[1] / l, p[2] / l];
    scene?.setPlace(st.place);
    update();
  }
  scene?.setPlace(st.place);

  // ---------- state -> views ----------
  let A: Analysis = analyse(st);
  const phaseBuf: { canvas?: HTMLCanvasElement; albedo?: Float32Array } = {};
  let insetDirty = true;
  function update() {
    A = analyse(st);
    scene?.setState(st.phase, st.node, st.tilt, st.dist);
    kind.textContent = A.status;
    kind.className = 'eclipse-kind' + (A.kind === 'total-solar' || A.kind === 'ring' || A.kind === 'partial-solar' ? ' hot' : A.kind.endsWith('lunar') && !A.kind.startsWith('miss') ? ' red' : '');
    // the banner's colour block: yellow = solar, red = lunar, neutral = none; it flips in when the kind changes
    const sk = kind.classList.contains('hot') ? 'solar' : kind.classList.contains('red') ? 'lunar' : 'none';
    if (!status.classList.contains('eclipse-s-' + sk)) {
      status.className = 'eclipse-status eclipse-s-' + sk;
      void status.offsetWidth; status.classList.add('eclipse-flip');
    }
    detail.textContent = A.detail;
    const g = A.ground;
    groundRead.textContent = g.sunAlt < -g.sunR ? 'Sun hidden: the Sun is below the horizon' : `Sun hidden: ${pct(A.placeHidden)}%`;
    const lit = Math.round(moonLitFraction(st.phase) * 100);
    phaseRead.textContent = `${phaseName(st.phase)}. Lit part we see: ${lit}%` + (A.lunar > 0.005 ? `. Sunlight blocked by the Earth: ${pct(A.lunar)}%` : '');
    insetDirty = true;
    updateTip();
  }
  function updateTip() {
    if (!scene) { tip.textContent = ''; return; }
    const solar = A.kind === 'total-solar' || A.kind === 'ring' || A.kind === 'partial-solar';
    const lunarK = A.kind === 'total-lunar' || A.kind === 'partial-lunar';
    tip.textContent = solar && camNow !== 'close' ? 'Tip: press "Close to Earth" to see the Moon\'s shadow on the Earth.'
      : lunarK && camNow !== 'moon' ? 'Tip: press "Close to the Moon" to see the Moon in the Earth\'s shadow.' : '';
  }
  const redrawInsets = () => {
    drawGround(groundStage.ctx, groundStage.w, groundStage.h, A.ground);
    drawPhase(phaseStage.ctx, phaseStage.w, phaseStage.h, A.moon, Math.min(2, window.devicePixelRatio || 1), phaseBuf);
  };
  groundStage.onResize(() => (insetDirty = true));
  phaseStage.onResize(() => (insetDirty = true));
  update();
  whenFontsReady(() => (insetDirty = true));
  if (scene && cam && cam in { default: 1, side: 1, top: 1, close: 1, moon: 1 }) { camNow = cam; scene.setPreset(cam, false); updateTip(); camBtns.forEach((b, i) => b.classList.toggle('on', presets[i][0] === cam)); }
  redrawInsets(); insetDirty = false;

  // ---------- loop: play, render, tasks ----------
  const since: Record<string, number> = {};
  let last = performance.now(), raf = 0, lastInset = 0;
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (playing) { st.phase = wrap360(st.phase + dt * 9); phaseS.set(Math.round(st.phase)); update(); }
    scene?.frame(t);
    if (insetDirty && t - lastInset > (playing ? 60 : 0)) { redrawInsets(); insetDirty = false; lastInset = t; }
    for (const id of Object.keys(A.goals) as (keyof Analysis['goals'])[]) {
      if (A.goals[id] && !playing) {
        since[id] ??= t;
        if (t - since[id] >= 500 && !ctx.isDone(id)) tasks.complete(id);
      } else delete since[id];
    }
  };
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect(); groundStage.destroy(); phaseStage.destroy();
    if (canvas) {
      canvas.removeEventListener('pointerdown', onDown, { capture: true });
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    }
    scene?.dispose();
  };
};
