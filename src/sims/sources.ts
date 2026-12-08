import type { SimMount } from '../types';
import { el, taskList, shuffle, addStyle } from '../ui';
import { iconSvg, ICON_CSS, type IconKey } from './icons';
import { flyTo, shake, reducedMotion } from './fx';

type Item = { name: string; cat: string; why: string; icon: IconKey };
const SRC = 'Light transmitter (source)', SEC = 'Secondary source', REC = 'Receiver';
const NAT = 'Natural source', ART = 'Artificial source';

const R1: Item[] = [
  { name: 'The Sun', cat: SRC, icon: 'sun', why: 'The Sun makes its own light, so it is a light transmitter (a primary source).' },
  { name: 'A star', cat: SRC, icon: 'star', why: 'A star makes its own light, like the Sun.' },
  { name: 'A candle flame', cat: SRC, icon: 'candle', why: 'A flame makes its own light, so it is a light transmitter.' },
  { name: 'Lightning', cat: SRC, icon: 'lightning', why: 'Lightning makes its own light for a moment.' },
  { name: 'A light bulb switched on', cat: SRC, icon: 'bulb', why: 'A bulb that is on makes its own light.' },
  { name: 'A firefly', cat: SRC, icon: 'firefly', why: 'A firefly makes its own light in its body.' },
  { name: 'A torch switched on', cat: SRC, icon: 'torch', why: 'A torch that is on makes its own light.' },
  { name: 'A campfire', cat: SRC, icon: 'campfire', why: 'Fire makes its own light.' },
  { name: 'The Moon', cat: SEC, icon: 'moon', why: 'The Moon does not create its own light. It passes on light from the Sun.' },
  { name: 'A planet (Venus)', cat: SEC, icon: 'venus', why: 'A planet does not create its own light. It passes on light from the Sun.' },
  { name: 'Mars (a planet)', cat: SEC, icon: 'mars', why: 'A planet does not make its own light. It passes on light from the Sun.' },
  { name: 'Jupiter (a planet)', cat: SEC, icon: 'jupiter', why: 'A planet does not make its own light. It passes on light from the Sun.' },
  { name: 'An eye', cat: REC, icon: 'eye', why: 'An eye just captures light. It does not create or transmit light.' },
  { name: 'A plant leaf', cat: REC, icon: 'leaf', why: 'A leaf captures light. It does not create or transmit light.' },
  { name: 'A black shoe', cat: REC, icon: 'shoe', why: 'A shoe does not make light. It is an object, so it is a receiver.' },
  { name: 'A person', cat: REC, icon: 'person', why: 'A person captures light with their eyes and skin. A person does not make light.' },
];
const R2: Item[] = [
  { name: 'The Sun', cat: NAT, icon: 'sun', why: 'The Sun is part of nature. People did not make it.' },
  { name: 'A star', cat: NAT, icon: 'star', why: 'A star is part of nature.' },
  { name: 'Fire', cat: NAT, icon: 'campfire', why: 'Fire comes from burning. It is a natural source.' },
  { name: 'Lightning', cat: NAT, icon: 'lightning', why: 'Lightning is part of nature.' },
  { name: 'A firefly', cat: NAT, icon: 'firefly', why: 'A firefly is a living animal. Its light is natural.' },
  { name: 'A light bulb', cat: ART, icon: 'bulb', why: 'People made the light bulb, so it is an artificial source.' },
  { name: 'A torch', cat: ART, icon: 'torch', why: 'People made the torch, so it is an artificial source.' },
  { name: 'A phone screen', cat: ART, icon: 'phone', why: 'People made the phone, so it is an artificial source.' },
];

/** A short line under each tray name, so the student knows what the box means. */
const SUB: Record<string, string> = {
  [SRC]: 'Makes its own light', [SEC]: 'Passes on light', [REC]: 'Only captures light',
  [NAT]: 'Part of nature', [ART]: 'Made by people',
};

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
/** First sentence of an explanation: feedback stays one short sentence. */
const first = (t: string) => { const i = t.indexOf('. '); return i < 0 ? t : t.slice(0, i + 1); };

export const mount: SimMount = (root, ctx) => {
  addStyle('icons', ICON_CSS);
  addStyle('sources', `
    .sources-line{margin:0 0 10px}
    .sources-play{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:8px;min-height:300px;padding:4px 0 14px}
    .sources-status{color:var(--muted);font-size:.9rem}
    .sources-slot{position:relative;width:200px;height:236px}
    .sources-card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px 12px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;
      background:var(--panel);color:var(--ink);border:1.5px solid #cfc9bb;border-radius:8px}
    .sources-card.dragging{cursor:grabbing;box-shadow:0 8px 24px rgba(0,0,0,.12)}
    .sources-card .art{width:120px;height:120px}
    .sources-card .nm{text-align:center;font-family:var(--display);font-weight:700;font-size:1.2rem;line-height:1.15}
    .sources-bins{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:10px}
    .sim .sources-bin{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:84px;padding:10px 40px 10px 12px;text-align:left;
      background:var(--paper2);border:1.5px solid transparent;border-radius:8px;color:var(--ink)}
    .sim .sources-bin:hover,.sim .sources-bin.over{border-color:var(--ink)}
    .sim .sources-bin:disabled{opacity:1;cursor:default}
    .sources-bin .nm{font-weight:700;line-height:1.2}
    .sources-bin .sub{font-weight:400;font-size:.85rem;color:var(--muted);line-height:1.25}
    .sources-bin .cnt{position:absolute;top:8px;right:12px;font-family:var(--display);font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}
    .sources-bin .mark{position:absolute;bottom:8px;right:10px;width:20px;height:20px}
    .sim .sources-bin.right,.sim .sources-bin.right:hover{border-color:var(--good)} .sources-bin.right .mark{color:var(--good)}
    .sim .sources-bin.wrong,.sim .sources-bin.wrong:hover{border-color:var(--bad)} .sources-bin.wrong .mark{color:var(--bad)}
    .sources-fb{color:var(--ink);display:flex;gap:8px 12px;align-items:center;flex-wrap:wrap;min-height:46px;margin:12px 0 0}
    .sources-fb .ico{flex:0 0 22px;height:22px} .sources-fb.good .ico{color:var(--good)} .sources-fb.bad .ico{color:var(--bad)}
    .sources-fb .t{flex:1 1 220px}
    .sources-panel{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:300px;text-align:center}
    .sources-panel .head{display:flex;align-items:center;gap:8px;font-weight:700;font-size:1.15rem;color:var(--good)}
    .sources-panel .head svg{width:22px;height:22px}
    .sources-panel p{margin:0}
    .sources-panel button{margin-top:10px}
    @media (max-width:600px){
      .sources-play{min-height:0}
      .sources-slot{width:170px;height:208px}
      .sources-card .art{width:100px;height:100px}
      .sources-card .nm{font-size:1.05rem}
      .sources-bins{gap:6px}
      .sim .sources-bin{min-height:104px;padding:8px 8px 26px}
      .sources-bin .nm{font-size:.86rem}
      .sources-bin .sub{font-size:.78rem}
      .sources-bin .cnt{top:auto;bottom:6px;left:8px;right:auto;font-size:.9rem}
      .sources-bin .mark{bottom:6px;right:6px;width:18px;height:18px}
    }
  `);
  const tasks = taskList(ctx, [{ id: 'sources-sorted', label: 'Finish both rounds with every card sorted correctly.' }]);

  const table = el('div', { class: 'sources-table' });
  const fb = el('div', { class: 'sources-fb', 'aria-live': 'polite' });
  const line = el('p', { class: 'sources-line' }, 'Drag the card into a box, or tap a box.');
  root.append(line, table, fb, tasks.el);

  let alive = true;
  const timers: number[] = [];
  const later = (f: () => void, ms: number) => { timers.push(window.setTimeout(() => { if (alive) f(); }, ms)); };

  let round = 0;
  let firstTry = 0, total = 0, queue: Item[] = [], missed = new Set<Item>(), roundOne = 0;
  let answered = false;

  // Elements rebuilt per round.
  let status: HTMLElement, slot: HTMLElement;
  let bins: { cat: string; btn: HTMLButtonElement; cnt: HTMLElement; mark: HTMLElement; n: number }[] = [];
  let card: HTMLElement | null = null;

  function feedback(kind: '' | 'good' | 'bad', text = '', btn?: HTMLButtonElement) {
    fb.className = 'sources-fb' + (kind ? ' ' + kind : '');
    const kids: Node[] = [];
    if (kind) kids.push(el('span', { class: 'ico', html: kind === 'good' ? TICK : CROSS }));
    if (text) kids.push(el('div', { class: 't' }, text));
    if (btn) kids.push(btn);
    fb.replaceChildren(...kids);
  }

  function buildTable() {
    const cats = round === 0 ? [SRC, SEC, REC] : [NAT, ART];
    status = el('div', { class: 'sources-status', 'aria-live': 'polite' });
    slot = el('div', { class: 'sources-slot' });
    const binRow = el('div', { class: 'sources-bins', style: `--n:${cats.length}` });
    bins = cats.map(cat => {
      const cnt = el('span', { class: 'cnt' }, '0'), mark = el('span', { class: 'mark' });
      const btn = el('button', { type: 'button', class: 'sources-bin', 'data-cat': cat, 'aria-label': cat, onclick: () => pick(cat) },
        el('span', { class: 'nm' }, cat), el('span', { class: 'sub' }, SUB[cat]), cnt, mark);
      binRow.append(btn);
      return { cat, btn, cnt, mark, n: 0 };
    });
    table.replaceChildren(el('div', { class: 'sources-play' }, status, slot), binRow);
  }

  function updateStatus() {
    const done = total - queue.length;
    status.textContent = `Round ${round + 1} of 2 · Card ${Math.min(done + 1, total)} of ${total}`;
  }

  function startRound(r: number) {
    round = r; const items = r === 0 ? R1 : R2;
    queue = shuffle(items); total = items.length; firstTry = 0; missed = new Set(); answered = false;
    buildTable();
    line.hidden = false;
    feedback('');
    show();
  }

  function show() {
    const item = queue[0];
    updateStatus();
    card = el('div', { class: 'sources-card', role: 'img', 'aria-label': `Card: ${item.name}` },
      el('div', { class: 'art', html: iconSvg(item.icon) }),
      el('div', { class: 'nm' }, item.name));
    slot.replaceChildren(card);
    bins.forEach(b => { b.btn.classList.remove('right', 'wrong', 'over'); b.mark.innerHTML = ''; b.btn.disabled = false; });
    enableDrag(card, item);
  }

  function enableDrag(c: HTMLElement, item: Item) {
    let sx = 0, sy = 0, active = false, moved = false, over: (typeof bins)[number] | undefined;
    const hit = (x: number, y: number) => bins.find(b => { const r = b.btn.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    c.addEventListener('pointerdown', e => {
      if (answered || item !== queue[0]) return;
      active = true; moved = false; sx = e.clientX; sy = e.clientY; c.setPointerCapture(e.pointerId); e.preventDefault();
    });
    c.addEventListener('pointermove', e => {
      if (!active) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true; c.classList.add('dragging');
      c.style.transform = `translate(${dx}px,${dy}px)`;
      const h = hit(e.clientX, e.clientY);
      if (h !== over) { over?.btn.classList.remove('over'); h?.btn.classList.add('over'); over = h; }
    });
    const end = () => {
      if (!active) return; active = false; c.classList.remove('dragging');
      over?.btn.classList.remove('over');
      if (moved && over) { const cat = over.cat; over = undefined; pick(cat); return; }
      over = undefined;
      if (moved) settleBack(c);
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  }

  function settleBack(c: HTMLElement) {
    const t = c.style.transform; c.style.transform = '';
    if (!t || reducedMotion()) return;
    c.animate([{ transform: t }, { transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  async function pick(cat: string) {
    if (answered || !card) return; answered = true;
    const item = queue[0], c = card;
    const ok = cat === item.cat;
    const bin = bins.find(b => b.cat === cat)!, right = bins.find(b => b.cat === item.cat)!;
    bins.forEach(b => (b.btn.disabled = true));
    if (ok && !missed.has(item)) firstTry++;
    if (!ok) { missed.add(item); queue.push(item); }
    queue.shift();
    if (ok) {
      feedback('good', first(item.why));
      const br = bin.btn.getBoundingClientRect();
      const w = Math.min(br.width, br.height) * 0.6, h = w * 1.18;
      await flyTo(c, { left: br.left + br.width / 2 - w / 2, top: br.top + br.height / 2 - h / 2, width: w, height: h }, { duration: 220, opacity: 0.2 });
      if (!alive) return;
      c.style.visibility = 'hidden';
      bin.n++; bin.cnt.textContent = String(bin.n);
      later(advance, 120);
    } else {
      settleBack(c);
      shake(c);
      bin.btn.classList.add('wrong'); bin.mark.innerHTML = CROSS;
      right.btn.classList.add('right'); right.mark.innerHTML = TICK;
      const next = el('button', { type: 'button', class: 'primary', onclick: () => { next.disabled = true; feedback(''); advance(); } }, 'Next card');
      feedback('bad', first(item.why), next);
      later(() => next.focus({ preventScroll: true }), 50);
    }
  }

  function advance() {
    answered = false;
    if (queue.length) { show(); return; }
    if (round === 0) { roundBreak(); return; }
    finish();
  }

  function panel(head: string, ...kids: (Node | string)[]) {
    return el('div', { class: 'sources-panel' }, el('div', { class: 'head' }, el('span', { html: TICK, style: { display: 'flex' } }), head), ...kids);
  }

  function roundBreak() {
    const go = el('button', { type: 'button', class: 'primary', onclick: () => { roundOne = firstTry; startRound(1); } }, 'Go to round 2');
    table.replaceChildren(panel('Round 1 done.',
      el('p', { class: 'muted' }, `${firstTry} of ${R1.length} right on the first try.`),
      el('p', {}, 'Next: is each light source natural or made by people?'), go));
    feedback(''); line.hidden = true;
    later(() => go.focus({ preventScroll: true }), 50);
  }

  function finish() {
    tasks.complete('sources-sorted');
    const again = el('button', { type: 'button', onclick: () => startRound(0) }, 'Play again');
    table.replaceChildren(panel('Both rounds done.',
      el('p', { class: 'muted' }, `First try: ${roundOne} of ${R1.length} in round 1, ${firstTry} of ${R2.length} in round 2.`),
      el('p', {}, 'Remember: the Moon is a secondary source, not a light transmitter.'), again));
    feedback(''); line.hidden = true;
  }

  startRound(0);
  return () => { alive = false; timers.forEach(clearTimeout); };
};
