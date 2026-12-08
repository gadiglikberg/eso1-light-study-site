import type { SimMount } from '../types';
import { el, taskList, shuffle, addStyle } from '../ui';
import { PARTS, PART_INFO, ROUNDS, type Part, type Sentence, type RoundData } from './report-data';
import { flyTo, flyIn, shake, stampIn, reducedMotion } from './fx';

type State = { queue: Sentence[]; missed: Set<Sentence>; first: number; done: boolean; answered: boolean; placed: Set<Sentence> };

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>';
const PENCIL = '<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="#14110f" stroke-width="2" stroke-linejoin="round"><path d="M8 40l4-12L32 8l8 8-20 20z" fill="#ffcf33"/><path d="M32 8l8 8 4-4-8-8z" fill="#e63b2e"/><path d="M8 40l4-12 8 8z" fill="#e9e2d2"/></g><path d="M8 40l2-6 4 4z" fill="#14110f"/></svg>';

const freshState = (r: RoundData): State => ({ queue: shuffle(r.sentences), missed: new Set(), first: 0, done: false, answered: false, placed: new Set() });

export const mount: SimMount = (root, ctx) => {
  addStyle('report', `
    .report-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 0;position:relative;z-index:1}
    .sim .report-tabs button{position:relative;display:flex;flex-direction:column;align-items:flex-start;text-align:left;line-height:1.2;min-height:50px;padding:8px 14px 9px;border-bottom:0}
    .report-tabs button span:first-child{font-family:var(--mono);font-size:.78rem;letter-spacing:.06em;text-transform:uppercase}
    .report-tabs button small{font-family:var(--display);font-weight:700;font-size:.92rem;letter-spacing:-.01em;color:var(--muted)}
    .report-tabs button.on small{color:#14110f}
    .report-tabs button .ok{position:absolute;top:-10px;right:-8px;display:grid;place-items:center;width:22px;height:22px;background:var(--good);color:#0b0c10;border:2px solid #0b0c10}
    .report-tabs button .ok svg{width:13px;height:13px}
    .report-desk{position:relative;display:grid;grid-template-columns:minmax(260px,330px) 1fr;gap:24px;align-items:start;padding:22px;border:2px solid #55586a;background-color:#15171e;
      background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:24px 24px}
    .report-side{position:sticky;top:var(--report-top,60px);display:flex;flex-direction:column;gap:14px;z-index:2}
    .report-side.free{position:static}
    .report-kicker{display:flex;justify-content:space-between;align-items:center;gap:8px;font-family:var(--mono);font-size:.78rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink)}
    .report-kicker>span:first-child{background:var(--accent);color:#14110f;padding:2px 7px;font-weight:700;white-space:nowrap}
    .report-dots{display:flex;gap:3px;flex-wrap:wrap}
    .report-dots i{width:16px;height:8px;background:#000;border:2px solid #3b3d47}
    .report-dots i.ok{background:var(--good);border-color:var(--good)} .report-dots i.cur{background:var(--accent);border-color:var(--accent)}
    .report-strip{position:relative;padding:24px 18px 18px;background:#fffdf7;color:#14110f;transform:rotate(-1deg);border:2px solid #14110f;
      font-family:var(--font);font-size:1.16rem;line-height:1.4;font-weight:700;box-shadow:7px 7px 0 #000,7px 7px 0 2px #3b3d47;cursor:default}
    .report-strip small{display:block;font-family:var(--mono);font-size:.75rem;letter-spacing:.06em;text-transform:uppercase;color:#5a5348;font-weight:700;margin-bottom:6px}
    .report-tape{position:absolute;left:50%;top:-6px;width:84px;height:22px;margin-left:-42px;background:#ffcf33;transform:rotate(-3deg);z-index:1;pointer-events:none}
    .report-stripwrap{position:relative;padding-top:6px}
    .report-strip.ok{outline:4px solid var(--good);outline-offset:3px} .report-strip.no{outline:4px dashed var(--bad);outline-offset:3px}
    .report-hint{display:flex;gap:10px;align-items:center;color:var(--muted);font-size:.92rem}
    .report-hint span:first-child{flex:0 0 34px;height:34px}
    .report-fb{display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap;padding:12px 14px;background:#0b0c10;border:2px solid #3b3d47;border-left:8px solid #55586a;font-size:.98rem;color:var(--ink)}
    .report-fb .t{flex:1 1 200px}
    .report-fb .ico{flex:0 0 30px;height:30px;display:grid;place-items:center}
    .report-fb .ico svg{width:18px;height:18px}
    .report-fb.good{border-left-color:var(--good);color:var(--ink)} .report-fb.good .ico{background:var(--good);color:#0b0c10}
    .report-fb.bad{border-left-color:var(--bad);color:var(--ink)} .report-fb.bad .ico{background:var(--bad);color:#0b0c10}
    .report-fb button{min-height:46px;padding:10px 18px;flex:1 0 100%}
    .report-side .report-score{color:var(--muted)}
    .report-side>button{min-height:46px}
    .report-page{position:relative;padding:16px 18px 32px 66px;color:#14110f;border:2px solid #14110f;box-shadow:8px 8px 0 #000,8px 8px 0 2px #3b3d47;
      background-color:#fffdf7;
      background-image:
        radial-gradient(circle at 24px 32px,#15171e 0 7px,#14110f 7px 9px,transparent 9px),
        linear-gradient(90deg,transparent 52px,#e63b2e 52px 54px,transparent 54px),
        linear-gradient(rgba(36,71,216,.16) 1px,transparent 1px),
        linear-gradient(90deg,rgba(36,71,216,.16) 1px,transparent 1px);
      background-size:100% 64px,100% 100%,16px 16px,16px 16px;background-repeat:repeat-y,no-repeat,repeat,repeat;background-position:0 0,0 0,0 0,0 0}
    .report-pagehead{display:flex;justify-content:space-between;align-items:center;height:32px;margin-bottom:6px;font-family:var(--mono);font-size:.78rem;letter-spacing:.08em;text-transform:uppercase;font-weight:700}
    .report-pagehead span:first-child{background:#14110f;color:#fffdf7;padding:3px 8px;line-height:1.3}
    .report-sec{position:relative;display:block;min-height:64px;line-height:32px;padding:2px 44px 2px 12px;margin:0 -12px 2px;cursor:pointer;outline:none;transition:background-color .08s ease-out}
    .report-sec:hover,.report-sec:focus-visible{background:#fff3c4;box-shadow:inset 6px 0 0 #ffcf33}
    .report-sec:focus-visible{outline:3px solid #2447d8;outline-offset:-3px}
    .report-sec.locked{cursor:default} .report-sec.locked:hover{background:none;box-shadow:none}
    .report-sec .lab{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px;font-family:var(--mono);font-size:.8rem;letter-spacing:.06em;text-transform:uppercase;font-weight:700;color:#14110f}
    .report-sec .lab i{font-style:normal;align-self:center;display:inline-block;padding:0 6px;line-height:22px;background:#14110f;color:#fffdf7;letter-spacing:0;font-size:.78rem}
    .report-sec .lab em{font-family:var(--font);font-style:normal;text-transform:none;letter-spacing:0;font-weight:400;color:#5a5348;font-size:.88rem}
    .report-line{display:block;font-family:var(--font);font-size:1.04rem;color:#2447d8;font-weight:700}
    .report-line.title{font-family:var(--display);font-size:1.35rem;font-weight:800;letter-spacing:-.02em;color:#14110f}
    .report-line.new{animation:report-write .24s steps(6,end)}
    @keyframes report-write{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
    .report-empty{display:block;color:#8a8473;font-size:.9rem}
    .report-sec.right{background:#d9eee0;box-shadow:inset 6px 0 0 #167a41}
    .report-sec.wrong{background:#f8dcd7;box-shadow:inset 6px 0 0 #c22a1e}
    .report-sec .badge{position:absolute;right:8px;top:6px;width:28px;height:28px;display:grid;place-items:center;color:#fffdf7;border:2px solid #14110f}
    .report-sec .badge svg{width:17px;height:17px}
    .report-sec.right .badge{background:#167a41} .report-sec.wrong .badge{background:#c22a1e}
    .report-page.done{padding-bottom:112px}
    .report-stamp{position:absolute;right:40px;bottom:30px;display:flex;align-items:center;gap:8px;padding:7px 14px;border:4px solid #c22a1e;outline:2px solid #c22a1e;outline-offset:3px;color:#c22a1e;
      font-family:var(--mono);font-weight:700;font-size:1.15rem;letter-spacing:.1em;text-transform:uppercase;transform:rotate(-4deg);mix-blend-mode:multiply;pointer-events:none}
    .report-stamp svg{width:26px;height:26px}
    @media (max-width:720px){
      .report-desk{grid-template-columns:1fr;padding:12px;gap:16px}
      .report-side{top:var(--report-top,90px);margin:0 -6px;padding:10px 8px 12px;background:#15171e;border:2px solid #55586a}
      .report-side.free{background:none;border-color:transparent}
      .report-strip{font-size:1.02rem;padding:18px 14px 14px;box-shadow:5px 5px 0 #000,5px 5px 0 2px #3b3d47}
      .report-hint{display:none}
      .report-page{padding:12px 10px 32px 42px;box-shadow:5px 5px 0 #000,5px 5px 0 2px #3b3d47;
        background-image:
          radial-gradient(circle at 15px 32px,#15171e 0 5px,#14110f 5px 7px,transparent 7px),
          linear-gradient(90deg,transparent 32px,#e63b2e 32px 34px,transparent 34px),
          linear-gradient(rgba(36,71,216,.16) 1px,transparent 1px),
          linear-gradient(90deg,rgba(36,71,216,.16) 1px,transparent 1px)}
      .report-sec{padding-right:38px}
      .report-sec .lab em{display:none}
      .report-stamp{right:22px;bottom:36px;font-size:.88rem;padding:5px 9px;border-width:3px}
      .report-tabs button small{display:none}
      .report-stamp svg{width:20px;height:20px}
      .report-tabs{gap:4px;flex-wrap:nowrap} .sim .report-tabs button{flex:1 1 0;min-width:0;padding:10px 6px;align-items:center}
      .report-tabs button span:first-child{font-size:.75rem;letter-spacing:0;white-space:nowrap}
      .sim .report-tabs button{padding:10px 3px}
    }
    @media (prefers-reduced-motion:reduce){.report-line.new{animation:none}}
  `);
  const tasks = taskList(ctx, ROUNDS.map(r => ({ id: r.id, label: `Build the report for ${r.tab}: ${r.name}.` })));

  const states: State[] = ROUNDS.map(r => {
    const s = freshState(r); s.done = ctx.isDone(r.id);
    if (s.done) { s.queue = []; s.placed = new Set(r.sentences); }
    return s;
  });
  let cur = 0;
  let alive = true;
  const timers: number[] = [];
  const later = (f: () => void, ms: number) => { timers.push(window.setTimeout(() => { if (alive) f(); }, ms)); };

  const tabs = el('div', { class: 'report-tabs', role: 'tablist' });
  const tabBtns = ROUNDS.map((r, i) => el('button', { type: 'button', role: 'tab', onclick: () => { if (cur !== i) { cur = i; render(); } } }, `${r.tab}: ${r.name}`));
  tabs.append(...tabBtns);
  const desk = el('div', { class: 'report-desk' });

  root.append(
    el('p', {}, 'A lab report has six parts. Read each sentence and say which part it belongs to.'),
    el('div', { class: 'note' }, 'Results and conclusions are different. A result is what we observed. A conclusion is what it means.'),
    tabs, desk, el('div', { style: { height: '14px' } }), tasks.el);

  // Keep the sentence strip below the sticky site header.
  const setTop = () => { const h = (document.querySelector('.top') as HTMLElement | null)?.offsetHeight ?? 50; root.style.setProperty('--report-top', h + 8 + 'px'); };
  setTop(); window.addEventListener('resize', setTop);

  let secs = new Map<Part, { node: HTMLElement; body: HTMLElement }>();
  let page: HTMLElement;

  function lines(r: RoundData, st: State, p: Part, fresh?: Sentence) {
    const ss = r.sentences.filter(x => x.part === p && st.placed.has(x));
    if (!ss.length) return [el('span', { class: 'report-empty' }, st.done ? '' : '...')];
    const proc = r.sentences.filter(x => x.part === 'Process');
    return ss.map(x => el('span', { class: 'report-line' + (p === 'Title' ? ' title' : '') + (x === fresh ? ' new' : '') },
      p === 'Process' ? `${proc.indexOf(x) + 1}. ${x.text}` : x.text));
  }

  function buildPage(r: RoundData, st: State) {
    secs = new Map();
    page = el('div', { class: 'report-page' + (st.done ? ' done' : '') }, el('div', { class: 'report-pagehead' }, el('span', {}, 'Lab report'), el('span', {}, r.tab)));
    PARTS.forEach((p, i) => {
      const body = el('div', {}, ...lines(r, st, p));
      const node = el('div', { class: 'report-sec' + (st.done ? ' locked' : ''), 'data-part': p, role: st.done ? null : 'button', tabindex: st.done ? null : '0', 'aria-label': st.done ? null : `Put it in ${p}` },
        el('span', { class: 'lab' }, el('i', {}, String(i + 1).padStart(2, '0')), p, el('em', {}, PART_INFO[p])), body);
      if (!st.done) {
        node.addEventListener('click', () => pick(p));
        node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(p); } });
      }
      secs.set(p, { node, body });
      page.append(node);
    });
    if (st.done) page.append(el('div', { class: 'report-stamp', html: TICK + '<span>Report complete</span>' }));
    return page;
  }

  let side: HTMLElement, strip: HTMLElement | null = null, fb: HTMLElement;

  function feedback(kind: '' | 'good' | 'bad', text: Node | string, lead = '', btn?: HTMLButtonElement) {
    fb.className = 'report-fb' + (kind ? ' ' + kind : '');
    const kids: Node[] = [];
    if (kind) kids.push(el('span', { class: 'ico', html: kind === 'good' ? TICK : CROSS }));
    kids.push(el('div', { class: 't' }, lead ? el('b', { class: kind === 'good' ? 'good' : 'bad' }, lead) : '', text));
    if (btn) kids.push(btn);
    fb.replaceChildren(...kids);
  }

  function render() {
    states.forEach(s => (s.answered = false));
    tabBtns.forEach((b, i) => {
      b.classList.toggle('on', i === cur); b.setAttribute('aria-selected', String(i === cur));
      b.setAttribute('aria-label', `${ROUNDS[i].tab}: ${ROUNDS[i].name}`);
      b.replaceChildren(el('span', {}, ROUNDS[i].tab), el('small', {}, ROUNDS[i].name), ...(states[i].done ? [el('span', { class: 'ok', html: TICK })] : []));
    });
    const r = ROUNDS[cur], st = states[cur];
    side = el('div', { class: 'report-side' });
    fb = el('div', { class: 'report-fb', 'aria-live': 'polite' });
    desk.replaceChildren(side, buildPage(r, st));
    if (st.done) { showDone(false); return; }
    showSentence();
  }

  function showDone(anim: boolean) {
    const r = ROUNDS[cur], st = states[cur], total = r.sentences.length;
    side.classList.add('free');
    side.replaceChildren(
      el('div', { class: 'report-kicker' }, el('span', {}, 'Report complete')),
      el('p', { class: 'good', style: { margin: 0, fontSize: '1.1rem' } }, el('b', {}, 'Report complete. '), el('span', { style: { color: 'var(--ink)' } }, 'Every sentence is in the right part of the page.')),
      el('div', { class: 'small report-score' }, st.first ? `You sorted ${st.first} of ${total} sentences correctly on the first try.` : 'Well done.'),
      el('button', { type: 'button', onclick: () => { states[cur] = freshState(r); render(); } }, 'Practise again'));
    if (anim) {
      page.classList.add('done');
      const stamp = el('div', { class: 'report-stamp', html: TICK + '<span>Report complete</span>' });
      page.append(stamp);
      stampIn(stamp, -4);
    }
  }

  function showSentence() {
    const r = ROUNDS[cur], st = states[cur], total = r.sentences.length;
    const item = st.queue[0];
    const resolved = total - st.queue.length;
    side.classList.remove('free');
    strip = el('div', { class: 'report-strip' }, el('small', {}, `Sentence ${resolved + 1} of ${total}${st.missed.has(item) ? ' (try again)' : ''}`), item.text);
    const dots = el('div', { class: 'report-dots', 'aria-hidden': 'true' }, ...r.sentences.map((_, i) => el('i', { class: i < resolved ? 'ok' : i === resolved ? 'cur' : '' })));
    if (!fb.childNodes.length) feedback('', 'Which part of the report is this sentence?');
    side.replaceChildren(
      el('div', { class: 'report-kicker' }, el('span', {}, `First try: ${st.first}`), dots),
      el('div', { class: 'report-stripwrap' }, el('span', { class: 'report-tape' }), strip),
      el('div', { class: 'report-hint' }, el('span', { html: PENCIL }), el('span', {}, 'Tap the part of the notebook page where this sentence belongs.')),
      fb);
    secs.forEach(s => { s.node.classList.remove('right', 'wrong'); s.node.querySelector('.badge')?.remove(); });
    const box = strip.getBoundingClientRect();
    flyIn(strip, new DOMRect(box.left, box.top - 40, box.width, box.height), { duration: 160 });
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
      s.classList.add('ok');
      feedback('good', item.why, 'Correct. ');
      st.placed.add(item);
      target.body.replaceChildren(...lines(r, st, p, item));
      const line = target.body.querySelector('.report-line.new') as HTMLElement;
      line.style.visibility = 'hidden';
      if (!reducedMotion()) line.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await flyTo(s, line.getBoundingClientRect(), { duration: 240, rotate: 0 });
      if (!alive || cur !== round) return;
      s.style.visibility = 'hidden';
      line.style.visibility = '';
      target.node.classList.add('right');
      later(() => {
        if (cur !== round) return;
        st.answered = false;
        if (!st.queue.length) { st.done = true; tasks.complete(r.id); tabBtns[round].append(el('span', { class: 'ok', html: TICK }));
          secs.forEach(x => { x.node.classList.add('locked'); x.node.classList.remove('right'); x.node.removeAttribute('role'); x.node.removeAttribute('tabindex'); x.node.querySelector('.badge')?.remove(); x.body.querySelector('.report-empty')?.remove(); });
          desk.replaceChildren(side, buildPage(r, st)); page.querySelector('.report-stamp')?.remove();
          showDone(true);
          return; }
        showSentence();
      }, 420);
    } else {
      s.classList.add('no');
      shake(s);
      target.node.classList.add('wrong'); target.node.append(el('span', { class: 'badge', html: CROSS }));
      const right = secs.get(item.part)!;
      right.node.classList.add('right'); right.node.append(el('span', { class: 'badge', html: TICK }));
      const next = el('button', { type: 'button', class: 'primary', onclick: () => { st.answered = false; feedback('', 'The sentence goes to the back of the pile. You will see it again.'); showSentence(); } }, 'Next sentence');
      feedback('bad', item.why, `Not quite. It belongs to ${item.part}. `, next);
    }
  }

  render();
  return () => { alive = false; timers.forEach(clearTimeout); window.removeEventListener('resize', setTop); };
};
