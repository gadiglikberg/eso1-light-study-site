import type { SimMount } from '../types';
import { el, taskList, shuffle, addStyle } from '../ui';
import { PARTS, ROUNDS, type Part, type Sentence, type RoundData } from './report-data';
import { flyTo, shake, reducedMotion } from './fx';

type State = { queue: Sentence[]; missed: Set<Sentence>; first: number; done: boolean; answered: boolean; placed: Set<Sentence> };

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
/** First sentence of an explanation: feedback stays short. */
const first = (t: string) => { const i = t.indexOf('. '); return i < 0 ? t : t.slice(0, i + 1); };

const freshState = (r: RoundData): State => ({ queue: shuffle(r.sentences), missed: new Set(), first: 0, done: false, answered: false, placed: new Set() });

export const mount: SimMount = (root, ctx) => {
  addStyle('report', `
    .report-line0{margin:0 0 12px}
    .report-desk{display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:20px;align-items:start}
    .report-side{position:sticky;top:var(--report-top,60px);display:flex;flex-direction:column;gap:10px;z-index:2}
    .report-status{color:var(--muted);font-size:.9rem}
    .report-strip{padding:14px 16px;background:var(--paper2);border-radius:8px;font-size:1.12rem;line-height:1.4;font-weight:700;color:var(--ink)}
    .report-fb{color:var(--ink);display:flex;gap:8px 10px;align-items:flex-start;flex-wrap:wrap;min-height:2.6em}
    .report-fb .ico{flex:0 0 22px;height:22px;margin-top:2px} .report-fb.good .ico{color:var(--good)} .report-fb.bad .ico{color:var(--bad)}
    .report-fb .t{flex:1 1 180px}
    .report-done{display:flex;align-items:center;gap:8px;font-weight:700;font-size:1.1rem;color:var(--good)}
    .report-done svg{width:22px;height:22px}
    .report-side .row{display:flex;gap:8px;flex-wrap:wrap}
    .report-page{padding:8px 12px;background:var(--panel);border:1px solid var(--line);border-radius:8px}
    .report-sec{position:relative;display:block;min-height:58px;padding:8px 36px 8px 10px;margin:2px 0;border-radius:6px;border:1.5px solid transparent;cursor:pointer;outline:none}
    .report-sec+.report-sec{margin-top:2px}
    .report-sec:hover{background:var(--paper2)}
    .report-sec:focus-visible{border-color:var(--ink)}
    .report-sec.locked{cursor:default} .report-sec.locked:hover{background:none}
    .report-sec .lab{display:block;font-weight:700;font-size:.95rem;color:var(--ink)}
    .report-sec .mark{position:absolute;right:10px;top:9px;width:20px;height:20px}
    .report-sec.right{border-color:var(--good)} .report-sec.right .mark{color:var(--good)}
    .report-sec.wrong{border-color:var(--bad)} .report-sec.wrong .mark{color:var(--bad)}
    .report-text{display:block;color:var(--ink);line-height:1.4}
    .report-text.title{font-family:var(--display);font-size:1.25rem;font-weight:700}
    .report-empty{display:block;color:var(--muted)}
    .report-note{margin:14px 0 0}
    @media (max-width:720px){
      .report-desk{grid-template-columns:1fr;gap:12px}
      .report-side{top:var(--report-top,60px);margin:0 -10px;padding:8px 10px 10px;background:var(--panel);border-bottom:1px solid var(--line)}
      .report-strip{font-size:1.02rem;padding:10px 12px}
      .report-page{padding:4px 6px}
      .report-fb:empty{min-height:0}
    }
  `);
  const tasks = taskList(ctx, ROUNDS.map(r => ({ id: r.id, label: `Build the report for ${r.tab}: ${r.name}.` })));

  const states: State[] = ROUNDS.map(r => {
    const s = freshState(r); s.done = ctx.isDone(r.id);
    if (s.done) { s.queue = []; s.placed = new Set(r.sentences); }
    return s;
  });
  // Open the first report that is not finished, so the page matches the current task.
  let cur = Math.max(0, states.findIndex(s => !s.done));
  let alive = true;
  const timers: number[] = [];
  const later = (f: () => void, ms: number) => { timers.push(window.setTimeout(() => { if (alive) f(); }, ms)); };

  const pickBtns = ROUNDS.map((r, i) => el('button', { type: 'button', onclick: () => { if (cur !== i) { cur = i; render(); } } }, r.tab));
  const more = el('details', { class: 'more' }, el('summary', {}, 'More controls'), el('div', { class: 'row', style: { marginTop: '6px' } }, ...pickBtns));
  const desk = el('div', { class: 'report-desk' });

  const line = el('p', { class: 'report-line0' }, 'Tap the part of the report where this sentence belongs.');
  root.append(
    line,
    desk,
    el('p', { class: 'muted small report-note' }, 'A result is what we observed. A conclusion is what it means.'),
    more, tasks.el);

  // Keep the sentence below the sticky site header.
  const setTop = () => { const h = (document.querySelector('.top') as HTMLElement | null)?.offsetHeight ?? 50; root.style.setProperty('--report-top', h + 8 + 'px'); };
  setTop(); window.addEventListener('resize', setTop);

  let secs = new Map<Part, { node: HTMLElement; body: HTMLElement; mark: HTMLElement }>();
  let page: HTMLElement;

  function lines(r: RoundData, st: State, p: Part) {
    const ss = r.sentences.filter(x => x.part === p && st.placed.has(x));
    if (!ss.length) return st.done ? [] : [el('span', { class: 'report-empty' }, '...')];
    const proc = r.sentences.filter(x => x.part === 'Process');
    return ss.map(x => el('span', { class: 'report-text' + (p === 'Title' ? ' title' : '') },
      p === 'Process' ? `${proc.indexOf(x) + 1}. ${x.text}` : x.text));
  }

  function buildPage(r: RoundData, st: State) {
    secs = new Map();
    page = el('div', { class: 'report-page' });
    PARTS.forEach(p => {
      const body = el('div', {}, ...lines(r, st, p));
      const mark = el('span', { class: 'mark' });
      const node = el('div', { class: 'report-sec' + (st.done ? ' locked' : ''), 'data-part': p, role: st.done ? null : 'button', tabindex: st.done ? null : '0', 'aria-label': st.done ? null : `Put it in ${p}` },
        el('span', { class: 'lab' }, p), mark, body);
      if (!st.done) {
        node.addEventListener('click', () => pick(p));
        node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(p); } });
      }
      secs.set(p, { node, body, mark });
      page.append(node);
    });
    return page;
  }

  let side: HTMLElement, strip: HTMLElement | null = null, fb: HTMLElement;

  function feedback(kind: '' | 'good' | 'bad', text = '', btn?: HTMLButtonElement) {
    fb.className = 'report-fb' + (kind ? ' ' + kind : '');
    const kids: Node[] = [];
    if (kind) kids.push(el('span', { class: 'ico', html: kind === 'good' ? TICK : CROSS }));
    if (text) kids.push(el('div', { class: 't' }, text));
    if (btn) kids.push(btn);
    fb.replaceChildren(...kids);
  }

  function render() {
    states.forEach(s => (s.answered = false));
    pickBtns.forEach((b, i) => { b.classList.toggle('on', i === cur); b.setAttribute('aria-pressed', String(i === cur)); });
    const r = ROUNDS[cur], st = states[cur];
    side = el('div', { class: 'report-side' });
    fb = el('div', { class: 'report-fb', 'aria-live': 'polite' });
    desk.replaceChildren(side, buildPage(r, st));
    line.hidden = st.done;
    if (st.done) { showDone(); return; }
    showSentence();
  }

  function showDone() {
    const r = ROUNDS[cur], st = states[cur], total = r.sentences.length;
    const nextIdx = states.findIndex(s => !s.done);
    const btns: HTMLElement[] = [];
    if (nextIdx >= 0) btns.push(el('button', { type: 'button', class: 'primary', onclick: () => { cur = nextIdx; render(); } }, `Go to ${ROUNDS[nextIdx].tab}`));
    btns.push(el('button', { type: 'button', onclick: () => { states[cur] = freshState(r); render(); } }, 'Practise again'));
    side.replaceChildren(
      el('div', { class: 'report-done' }, el('span', { html: TICK, style: { display: 'flex' } }), 'Report complete.'),
      el('div', { class: 'muted small' }, st.first ? `${st.first} of ${total} right on the first try.` : 'Every sentence is in the right part.'),
      el('div', { class: 'row' }, ...btns));
  }

  function showSentence() {
    const r = ROUNDS[cur], st = states[cur], total = r.sentences.length;
    const item = st.queue[0];
    const resolved = total - st.queue.length;
    strip = el('div', { class: 'report-strip' }, item.text);
    side.replaceChildren(el('div', { class: 'report-status' }, `${r.tab} · Sentence ${resolved + 1} of ${total}`), strip, fb);
    secs.forEach(s => { s.node.classList.remove('right', 'wrong'); s.mark.innerHTML = ''; });
  }

  async function pick(p: Part) {
    const r = ROUNDS[cur], st = states[cur];
    if (st.done || st.answered || !strip) return; st.answered = true;
    const item = st.queue[0], s = strip, round = cur;
    const ok = p === item.part;
    if (ok && !st.missed.has(item)) st.first++;
    st.queue.shift();
    if (!ok) { st.missed.add(item); st.queue.push(item); }
    const target = secs.get(p)!;
    if (ok) {
      feedback('good', first(item.why));
      st.placed.add(item);
      target.body.replaceChildren(...lines(r, st, p));
      const idx = r.sentences.filter(x => x.part === p && st.placed.has(x)).indexOf(item);
      const line = target.body.children[idx] as HTMLElement;
      line.style.visibility = 'hidden';
      if (!reducedMotion()) line.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await flyTo(s, line.getBoundingClientRect(), { duration: 220 });
      if (!alive || cur !== round) return;
      s.style.visibility = 'hidden';
      line.style.visibility = '';
      target.node.classList.add('right'); target.mark.innerHTML = TICK;
      later(() => {
        if (cur !== round) return;
        st.answered = false;
        if (!st.queue.length) {
          st.done = true; tasks.complete(r.id);
          desk.replaceChildren(side, buildPage(r, st));
          line.hidden = true;
          showDone();
          return;
        }
        showSentence();
      }, 380);
    } else {
      shake(s);
      target.node.classList.add('wrong'); target.mark.innerHTML = CROSS;
      const right = secs.get(item.part)!;
      right.node.classList.add('right'); right.mark.innerHTML = TICK;
      const next = el('button', { type: 'button', class: 'primary', onclick: () => { st.answered = false; feedback(''); showSentence(); } }, 'Next sentence');
      const why = first(item.why);
      feedback('bad', why.toLowerCase().includes(item.part.toLowerCase()) ? why : `It belongs in ${item.part}. ${why}`, next);
      later(() => next.focus({ preventScroll: true }), 50);
    }
  }

  render();
  return () => { alive = false; timers.forEach(clearTimeout); window.removeEventListener('resize', setTop); };
};
