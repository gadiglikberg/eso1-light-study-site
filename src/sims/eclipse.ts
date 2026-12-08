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
.eclipse-main { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 10px 18px; align-items: start;
  grid-template-areas: "status ." "view side" "foot side" "ctrls ctrls" "more more"; }
.eclipse-status { grid-area: status; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; margin: 0; min-height: 1.6em; }
.eclipse-kind { display: inline-flex; align-items: center; gap: 9px; font-weight: 700; color: var(--ink); }
.eclipse-kind::before { content: ""; flex: none; width: 10px; height: 10px; border-radius: 50%; background: #6b6e80; }
.eclipse-s-solar .eclipse-kind::before { background: #ffcf33; }
.eclipse-s-lunar .eclipse-kind::before { background: #d9774a; }
.eclipse-detail { color: var(--muted); font-size: .95rem; }
.eclipse-viewbox { grid-area: view; min-width: 0; }
.eclipse-view { height: 500px; cursor: grab; }
.eclipse-view:active { cursor: grabbing; }
.eclipse-view canvas { display: block; }
.eclipse-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.eclipse-labels span { position: absolute; left: 0; top: 0; white-space: nowrap; font: 600 13px/1 var(--font); color: #f2efe6;
  background: rgba(8,10,16,.62); border-radius: 4px; padding: 4px 6px; }
.eclipse-nogl { position: absolute; inset: 0; display: grid; place-items: center; padding: 20px; text-align: center; color: var(--muted); }
.eclipse-foot { grid-area: foot; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; margin: 0; color: var(--muted); font-size: .88rem; }
.eclipse-cams { display: flex; gap: 6px; }
.sim .eclipse-cams button { padding: 4px 12px; font-size: .85rem; min-height: 36px; }
.eclipse-side { grid-area: side; display: grid; gap: 14px; }
.eclipse-inset { min-width: 0; }
.eclipse-cap { margin: 6px 0 0; font-size: .9rem; font-weight: 700; color: var(--ink); line-height: 1.3; }
.eclipse-read { margin: 2px 0 0; font-size: .88rem; color: var(--muted); line-height: 1.3; }
.eclipse-ctrls { grid-area: ctrls; align-items: end; margin: 6px 0 0; }
.eclipse-ctrls .ctl { flex: 1 1 200px; }
.eclipse-ctrls .eclipse-btns { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.eclipse-ctrls .eclipse-btns button { min-height: 44px; }
.eclipse-main > details.more { grid-area: more; margin: 0; }
.eclipse-more { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.sim .eclipse-more button { padding: 6px 12px; font-size: .9rem; }
@media (max-width: 860px) {
  .eclipse-main { grid-template-columns: minmax(0, 1fr); grid-template-areas: "status" "view" "foot" "ctrls" "side" "more"; }
  .eclipse-view { height: 380px; }
  .eclipse-side { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
}
@media (max-width: 420px) { .eclipse-view { height: 340px; } }
`;

/** The one status line: colour of the dot, short name, and a short reason only while an eclipse happens. */
function statusLine(A: Analysis): ['solar' | 'lunar' | 'none', string, string] {
  const g = A.ground;
  const SOLAR: Partial<Record<Analysis['kind'], [string, string, string]>> = { // name, word for your place, reason
    'total-solar': ['Total solar eclipse', 'total', 'The Moon\'s full shadow touches the Earth.'],
    'ring': ['Ring-shaped solar eclipse', 'ring-shaped', 'The Moon is far away, so it looks smaller than the Sun.'],
    'partial-solar': ['Partial solar eclipse', 'partial', 'The Moon hides part of the Sun.'],
  };
  const s = SOLAR[A.kind];
  if (s) {
    // what your place sees, if anything
    const here: Analysis['kind'] | null = A.placeHidden >= 0.999 ? 'total-solar'
      : A.placeHidden > 0.005 && g.moonR < g.sunR && g.sep + g.moonR <= g.sunR ? 'ring'
      : A.placeHidden > 0.005 ? 'partial-solar' : null;
    if (here === A.kind) return ['solar', s[0] + ' at your place', s[2]];
    return ['solar', s[0] + ' on Earth', here ? `Your place sees a ${SOLAR[here]![1]} eclipse.` : s[2]];
  }
  if (A.kind === 'total-lunar') return ['lunar', 'Total lunar eclipse', 'The Moon is in the Earth\'s full shadow.'];
  if (A.kind === 'partial-lunar') return ['lunar', 'Partial lunar eclipse', 'Part of the Moon is in the Earth\'s full shadow.'];
  return ['none', 'No eclipse', ''];
}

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
  const kind = el('span', { class: 'eclipse-kind' });
  const detail = el('span', { class: 'eclipse-detail' });
  const status = el('p', { class: 'eclipse-status eclipse-s-none', 'aria-live': 'polite' }, kind, detail);

  const view = el('div', { class: 'stage eclipse-view' });
  const labelBox = el('div', { class: 'eclipse-labels' });
  const mk = (t: string) => { const s = el('span', {}, t); labelBox.append(s); return s; };
  const labels: Labels = { sun: mk('Sun'), earth: mk('Earth'), moon: mk('Moon'), place: mk('Your place') };
  view.append(labelBox);

  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const HINT = `Not to scale. Drag to turn. ${coarse ? 'Tap' : 'Click'} Earth to choose your place.`;
  const footText = el('span', {}, HINT);
  const cams = el('div', { class: 'eclipse-cams' });
  const foot = el('p', { class: 'eclipse-foot' }, footText, cams);

  const narrowSide = (root.clientWidth || 800) < 600;
  const groundBox = el('div', { class: 'eclipse-inset' });
  const groundStage = stage2d(groundBox, narrowSide ? 1.2 : 1.45, 220);
  const groundRead = el('p', { class: 'eclipse-read' });
  groundBox.append(el('p', { class: 'eclipse-cap' }, 'From your place on Earth'), groundRead);
  const phaseBox = el('div', { class: 'eclipse-inset' });
  const phaseStage = stage2d(phaseBox, narrowSide ? 1.2 : 1.45, 220);
  const phaseRead = el('p', { class: 'eclipse-read' });
  phaseBox.append(el('p', { class: 'eclipse-cap' }, 'The Moon seen from Earth'), phaseRead);
  const side = el('div', { class: 'eclipse-side' }, groundBox, phaseBox);

  function hideHint() { footText.textContent = 'Not to scale.'; }

  // ---------- controls ----------
  const stopPlay = () => { if (playing) { playing = false; playBtn.textContent = 'Play'; } };
  const phaseS = slider('Moon position in its orbit', 0, 360, Math.round(st.phase), 1, v => { stopPlay(); st.phase = v; update(); }, v => phaseName(v));
  const nodeS = slider('Time of year', 0, 360, Math.round(st.node), 1, v => { stopPlay(); st.node = v; update(); }, v => seasonWord(v, st.tilt));
  const distS = slider('Moon distance', 5.6, 7.2, st.dist, 0.05, v => { stopPlay(); st.dist = v; update(); }, v => distWord(v));
  const tiltT = toggle('Tilt of the Moon\'s orbit', st.tilt, v => { st.tilt = v; nodeS.set(nodeS.get()); update(); });
  const conesT = toggle('Show shadows', cones, v => { cones = v; scene?.setCones(v); });
  const playBtn = el('button', { type: 'button', class: 'primary' }, 'Play');
  playBtn.addEventListener('click', () => { playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play'; });
  const resetPlace = el('button', { type: 'button' }, 'Place facing the Sun');
  resetPlace.addEventListener('click', () => { setPlace([-1, 0, 0]); });
  const ctrls = el('div', { class: 'controls eclipse-ctrls' }, phaseS.el, nodeS.el, distS.el, el('div', { class: 'eclipse-btns' }, playBtn, conesT.el));
  const moreBox = el('div', { class: 'eclipse-more' });
  const more = el('details', { class: 'more' }, el('summary', {}, 'More controls'), moreBox);

  root.append(el('div', { class: 'eclipse-main' }, status, el('div', { class: 'eclipse-viewbox' }, view), foot, ctrls, side, more));
  const tasks = taskList(ctx, TASKS.map(t => ({ ...t })));
  root.append(tasks.el);

  // ---------- 3D scene ----------
  let scene: EclipseScene | null = null;
  const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  try {
    if (!hasGL) throw new Error('no WebGL 2');
    scene = new EclipseScene(view, labels);
    scene.setCones(cones);
    scene.controls.addEventListener('start', hideHint);
  } catch (e) {
    scene = null;
    labelBox.remove(); cams.remove(); footText.textContent = 'Not to scale.';
    view.append(el('div', { class: 'eclipse-nogl' }, 'This browser cannot show 3D graphics (WebGL is off or not available). The two small views and the controls still work.'));
  }
  // Two camera views stay in sight; the others are under "More controls".
  const presets: [CamPreset, string][] = [['default', 'Overview'], ['close', 'Close to Earth'], ['side', 'Side view'], ['top', 'Top view'], ['moon', 'Close to the Moon']];
  const camBtns = presets.map(([p, label]) => el('button', { type: 'button', onclick: () => setCam(p) }, label));
  const setCam = (p: CamPreset, animate = true) => { scene?.setPreset(p, animate); camBtns.forEach((b, i) => b.classList.toggle('on', presets[i][0] === p)); };
  camBtns[0].classList.add('on');
  cams.append(camBtns[0], camBtns[1]);
  if (scene) moreBox.append(...camBtns.slice(2));
  moreBox.append(tiltT.el, resetPlace);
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
      draggingMoon = true; scene.controls.enabled = false; stopPlay(); hideHint();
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
    const [sk, line, why] = statusLine(A);
    kind.textContent = line; detail.textContent = why;
    status.className = 'eclipse-status eclipse-s-' + sk;
    const g = A.ground;
    groundRead.textContent = g.sunAlt < -g.sunR ? 'Night: the Sun is down' : `Sun hidden: ${pct(A.placeHidden)}%`;
    phaseRead.textContent = A.lunar > 0.005 ? `In the Earth's shadow: ${pct(A.lunar)}%` : `Lit part we see: ${Math.round(moonLitFraction(st.phase) * 100)}%`;
    insetDirty = true;
  }
  const redrawInsets = () => {
    drawGround(groundStage.ctx, groundStage.w, groundStage.h, A.ground);
    drawPhase(phaseStage.ctx, phaseStage.w, phaseStage.h, A.moon, Math.min(2, window.devicePixelRatio || 1), phaseBuf);
  };
  groundStage.onResize(() => (insetDirty = true));
  phaseStage.onResize(() => (insetDirty = true));
  update();
  whenFontsReady(() => (insetDirty = true));
  if (scene && cam && cam in { default: 1, side: 1, top: 1, close: 1, moon: 1 }) setCam(cam, false);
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
