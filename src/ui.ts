// Shared UI kit. Simulations and pages build their DOM with these helpers so everything looks alike.
import type { SimContext, SimTask, Question } from './types';
import { recordAnswer, answerState } from './progress';

type Attrs = Record<string, any>;
/** Create an element: el('div', { class: 'card', onclick: f }, 'text', childEl, ...) */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, val] of Object.entries(attrs)) {
    if (val == null || val === false) continue;
    if (k === 'class') e.className = val;
    else if (k === 'html') e.innerHTML = val;
    else if (k === 'style' && typeof val === 'object') Object.assign(e.style, val);
    else if (k.startsWith('on') && typeof val === 'function') e.addEventListener(k.slice(2), val);
    else e.setAttribute(k, String(val));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
  return e;
}

/** Add a block of CSS once (use a unique id; prefix your class names with your sim id). */
export function addStyle(id: string, css: string) {
  if (document.getElementById('style-' + id)) return;
  const s = document.createElement('style'); s.id = 'style-' + id; s.textContent = css; document.head.append(s);
}

export type Stage = {
  wrap: HTMLDivElement; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D;
  /** Size in CSS pixels. Draw in these units; the helper handles device pixel ratio. */
  w: number; h: number;
  /** Called after every resize (and once at start). Redraw here. */
  onResize(f: () => void): void;
  destroy(): void;
};
/** A responsive 2D canvas with a fixed aspect ratio (width / height). */
export function stage2d(root: HTMLElement, aspect = 16 / 9, maxHeight = 560): Stage {
  const wrap = el('div', { class: 'stage' }); const canvas = el('canvas'); wrap.append(canvas); root.append(wrap);
  const ctx = canvas.getContext('2d')!;
  const cbs: (() => void)[] = [];
  const st: Stage = { wrap, canvas, ctx, w: 0, h: 0, onResize: f => { cbs.push(f); f(); }, destroy: () => ro.disconnect() };
  const fit = () => {
    const w = wrap.clientWidth || 600, h = Math.min(maxHeight, w / aspect), dpr = Math.min(2, window.devicePixelRatio || 1);
    wrap.style.height = h + 'px'; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); st.w = w; st.h = h; cbs.forEach(f => f());
  };
  const ro = new ResizeObserver(fit); ro.observe(wrap); fit();
  return st;
}

/** Pointer position inside an element in CSS pixels. */
export function pointerPos(e: PointerEvent, target: HTMLElement) { const r = target.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

/** Drag handling on an element (mouse and touch). Returns a function that removes the listeners. */
export function onDrag(target: HTMLElement, h: { start?(p: { x: number; y: number }): boolean | void; move(p: { x: number; y: number }): void; end?(): void }) {
  let active = false;
  const down = (e: PointerEvent) => { const p = pointerPos(e, target); if (h.start && h.start(p) === false) return; active = true; target.setPointerCapture(e.pointerId); h.move(p); e.preventDefault(); };
  const move = (e: PointerEvent) => { if (active) h.move(pointerPos(e, target)); };
  const up = () => { if (active) { active = false; h.end?.(); } };
  target.addEventListener('pointerdown', down); target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
  return () => { target.removeEventListener('pointerdown', down); target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); };
}

/** Labelled slider. `fmt` formats the value shown next to the label. Returns the element and a setter. */
export function slider(label: string, min: number, max: number, value: number, step: number, onInput: (v: number) => void, fmt: (v: number) => string = v => String(v)) {
  const out = el('b', {}, fmt(value));
  const input = el('input', { type: 'range', min, max, step, value, 'aria-label': label });
  input.addEventListener('input', () => { out.textContent = fmt(+input.value); onInput(+input.value); });
  const node = el('label', { class: 'ctl' }, el('span', {}, label + ': ', out), input);
  return { el: node, set: (v: number) => { input.value = String(v); out.textContent = fmt(v); }, get: () => +input.value };
}

/** A row of mutually exclusive buttons. */
export function choice<T extends string>(label: string, options: { value: T; label: string }[], value: T, onChange: (v: T) => void) {
  const btns = options.map(o => el('button', { type: 'button', class: o.value === value ? 'on' : '', onclick: () => { btns.forEach(b => b.classList.remove('on')); btns[options.indexOf(o)].classList.add('on'); onChange(o.value); } }, o.label));
  const node = el('div', { class: 'ctl' }, el('span', {}, label), el('div', { class: 'row' }, ...btns));
  return { el: node, set: (v: T) => btns.forEach((b, i) => b.classList.toggle('on', options[i].value === v)) };
}

/** On/off button. */
export function toggle(label: string, value: boolean, onChange: (v: boolean) => void) {
  let v = value; const b = el('button', { type: 'button', class: v ? 'on' : '', 'aria-pressed': String(v) }, label);
  b.addEventListener('click', () => { v = !v; b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); onChange(v); });
  return { el: b, set: (x: boolean) => { v = x; b.classList.toggle('on', v); } };
}

/** The tasks of a simulation, shown one at a time as the current mission. Call complete(id) when the student achieves a task. */
export function taskList(ctx: SimContext, tasks: SimTask[]) {
  const pips = el('span', { class: 'mission-pips', 'aria-hidden': 'true' });
  const count = el('span', { class: 'mission-n' });
  const text = el('span', { class: 'mission-t' });
  const node = el('div', { class: 'mission', role: 'status' }, el('div', { class: 'mission-top' }, count, pips), text);
  const draw = (justDone = false) => {
    const done = tasks.filter(t => ctx.isDone(t.id)).length;
    const cur = tasks.find(t => !ctx.isDone(t.id));
    pips.replaceChildren(...tasks.map(t => el('i', { class: ctx.isDone(t.id) ? 'done' : t === cur ? 'cur' : '' })));
    count.textContent = cur ? (tasks.length > 1 ? `Task ${tasks.indexOf(cur) + 1} of ${tasks.length}` : 'Your task') : 'All tasks done';
    text.textContent = cur ? cur.label : (tasks.length > 1 ? `You finished all ${done} tasks. Keep exploring or go to the next page.` : 'Task finished. Keep exploring or go to the next page.');
    node.classList.toggle('all', !cur);
    if (justDone) { node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash'); }
  };
  draw();
  return { el: node, complete: (id: string) => { if (ctx.isDone(id)) return; ctx.done(id); draw(true); } };
}

/** Click-to-sort exercise: each item gets one button per category. Calls onAllCorrect when everything is right. */
export function sorter(items: { name: string; category: string; why?: string }[], categories: string[], onAllCorrect: () => void) {
  const picked = new Map<number, string>();
  const rows = items.map((it, i) => {
    const btns = categories.map(c => el('button', { type: 'button', onclick: () => { picked.set(i, c); btns.forEach(b => b.classList.toggle('on', b.textContent === c)); row.classList.remove('ok', 'no'); why.textContent = ''; } }, c));
    const why = el('div', { class: 'small muted', style: { flexBasis: '100%' } });
    const row = el('div', { class: 'item' }, el('span', { class: 'name' }, it.name), el('div', { class: 'row' }, ...btns), why);
    return { row, why };
  });
  const result = el('div', { class: 'small', style: { marginTop: '8px' } });
  const check = el('button', { type: 'button', class: 'primary', onclick: () => {
    let right = 0;
    items.forEach((it, i) => { const ok = picked.get(i) === it.category; right += ok ? 1 : 0; rows[i].row.classList.toggle('ok', ok); rows[i].row.classList.toggle('no', !ok); rows[i].why.textContent = !ok && picked.has(i) && it.why ? it.why : ''; });
    result.textContent = `${right} of ${items.length} correct.` + (right === items.length ? ' All sorted.' : ' Fix the ones marked ✗ and check again.');
    if (right === items.length) onAllCorrect();
  } }, 'Check');
  return el('div', { class: 'sorter' }, ...rows.map(r => r.row), el('div', { class: 'row', style: { marginTop: '10px' } }, check), result);
}

/** Render one question. onAnswered(ok) fires once the student has a result. */
export function questionView(q: Question, n: number, onAnswered?: (ok: boolean) => void, record = true): HTMLElement {
  const box = el('div', { class: 'q' }, el('div', {}, el('b', {}, `${n}. `), q.prompt));
  const finish = (ok: boolean) => { if (record) recordAnswer(q.id, ok); onAnswered?.(ok); };
  if (q.kind === 'mc') {
    const fb = el('div', { class: 'fb', style: { display: 'none' } });
    const btns = q.choices.map((c, i) => el('button', { type: 'button', onclick: () => {
      btns.forEach(b => (b.disabled = true)); btns[q.answer].classList.add('right'); if (i !== q.answer) btns[i].classList.add('wrong');
      fb.style.display = 'block'; fb.innerHTML = (i === q.answer ? '<b class="good">Correct.</b> ' : '<b class="bad">Not quite.</b> ') + q.explain; finish(i === q.answer);
    } }, c));
    box.append(el('div', { class: 'choices' }, ...btns), fb);
  } else {
    const ta = el('textarea', { placeholder: 'Write your answer in full sentences, in English.', 'aria-label': 'Your answer' });
    const fb = el('div', { class: 'fb', style: { display: 'none' } });
    const show = el('button', { type: 'button', disabled: 'disabled', title: 'Write your answer first', onclick: () => {
      show.disabled = true; fb.style.display = 'block';
      const checks = q.checklist.map(c => { const cb = el('input', { type: 'checkbox' }); return { cb, node: el('label', { style: { display: 'block' } }, cb, ' ' + c) }; });
      const verdict = el('div', { class: 'small', style: { marginTop: '6px' } });
      const done = el('button', { type: 'button', class: 'primary', style: { marginTop: '8px' }, onclick: () => {
        const ok = checks.every(c => c.cb.checked); done.disabled = true;
        verdict.innerHTML = ok ? '<b class="good">Marked as correct.</b>' : '<b class="bad">Marked for review.</b> It will come back in your daily review.'; finish(ok);
      } }, 'Save my marking');
      fb.append(el('div', {}, el('b', {}, 'Model answer: '), q.model), el('div', { class: 'small muted', style: { margin: '8px 0 4px' } }, 'Tick what your answer contains:'), ...checks.map(c => c.node), done, verdict);
    } }, 'Compare with the model answer');
    ta.addEventListener('input', () => { if (!fb.childElementCount) show.disabled = ta.value.trim().split(/\s+/).filter(Boolean).length < 4; });
    box.append(ta, el('div', { class: 'row', style: { marginTop: '8px' } }, show, el('span', { class: 'small muted' }, 'Write at least a few words first.')), fb);
  }
  const prev = record ? answerState(q.id) : undefined;
  if (prev) box.append(el('div', { class: 'small muted' }, prev === 'right' ? 'Last time: correct.' : 'Last time: needs review.'));
  return box;
}

export const shuffle = <T,>(a: T[]): T[] => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
