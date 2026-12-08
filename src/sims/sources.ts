import type { SimMount } from '../types';
import { el, taskList, shuffle, addStyle } from '../ui';
import { iconSvg, ICON_CSS, type IconKey } from './icons';
import { flyTo, flyIn, shake, pop, stampIn, reducedMotion } from './fx';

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

/** Look of each category tray: illustration, solid header colours (background / text) and a short line under the name. */
const BIN: Record<string, { icon: IconKey; bg: string; fg: string; sub: string }> = {
  [SRC]: { icon: 'binSource', bg: '#ffcf33', fg: '#14110f', sub: 'makes its own light' },
  [SEC]: { icon: 'binLit', bg: '#f4efe4', fg: '#14110f', sub: 'passes on light' },
  [REC]: { icon: 'binEye', bg: '#2447d8', fg: '#fffdf7', sub: 'only captures light' },
  [NAT]: { icon: 'binNatural', bg: '#ffcf33', fg: '#14110f', sub: 'part of nature' },
  [ART]: { icon: 'binArtificial', bg: '#2447d8', fg: '#fffdf7', sub: 'made by people' },
};
const binVars = (cat: string) => `--bg:${BIN[cat].bg};--fg:${BIN[cat].fg}`;

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>';
const BACK = `<svg viewBox="0 0 60 80" aria-hidden="true"><g stroke="#14110f" stroke-width="2" stroke-linejoin="round">
  <rect x="6" y="6" width="48" height="68" fill="none" stroke="#fffdf7" stroke-width="1.5"/>
  <path d="M30 24 Q32 38 46 40 Q32 42 30 56 Q28 42 14 40 Q28 38 30 24Z" fill="#ffcf33"/>
  <path d="M10 14 h6 M44 66 h6 M10 66 h6 M44 14 h6" stroke="#fffdf7" stroke-width="1.5"/></g></svg>`;

export const mount: SimMount = (root, ctx) => {
  addStyle('icons', ICON_CSS);
  addStyle('sources', `
    .sources-defs{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));margin:10px 0 16px}
    .sources-defs>div{display:grid;grid-template-columns:46px 1fr;gap:10px 12px;align-items:start;background:#15171e;border:2px solid #3b3d47;padding:0 12px 12px;font-size:.92rem}
    .sources-defs b{display:block;grid-column:1/-1;margin:0 -12px;padding:5px 10px;background:var(--bg);color:var(--fg);font-family:var(--mono);font-size:.78rem;letter-spacing:.06em;text-transform:uppercase}
    .sources-defs .ico{width:46px;height:46px;padding:5px;background:#fffdf7;border:2px solid #14110f}
    .sources-table{position:relative;overflow:hidden;border:2px solid #55586a;padding:14px 16px 0;background-color:#15171e;
      background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:24px 24px}
    .sources-table>*{position:relative;z-index:1}
    .sources-table>.sources-play{z-index:3}
    .sources-hud{display:flex;justify-content:space-between;align-items:flex-end;gap:8px 12px;flex-wrap:wrap}
    .sources-title{font-family:var(--display);font-weight:800;font-size:clamp(1.2rem,2.8vw,1.55rem);letter-spacing:-.02em;line-height:1.1}
    .sources-title small{display:block;width:fit-content;margin-bottom:6px;padding:2px 8px;background:var(--accent);color:#14110f;font-family:var(--mono);font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;font-weight:700}
    .sources-chips{display:flex;gap:0;flex-wrap:wrap;border:2px solid #55586a}
    .sources-chip{display:flex;align-items:center;gap:7px;padding:5px 10px;background:#000;font-family:var(--mono);font-size:.75rem;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);white-space:nowrap}
    .sources-chip+.sources-chip{border-left:2px solid #55586a}
    .sources-chip b{color:var(--ink);font-size:.95rem;font-variant-numeric:tabular-nums}
    .sources-chip svg{width:14px;height:14px}
    .sources-chip.hot{background:var(--accent);color:#14110f} .sources-chip.hot b{color:#14110f}
    .sources-dots{display:flex;gap:3px;flex-wrap:wrap;margin:12px 0 0}
    .sources-dots i{flex:1;max-width:30px;height:8px;background:#000;border:2px solid #3b3d47}
    .sources-dots i.ok{background:var(--good);border-color:var(--good)} .sources-dots i.cur{background:var(--accent);border-color:var(--accent)}
    .sources-play{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;min-height:326px;padding:16px 0 14px}
    .sources-deck{justify-self:center;display:flex;flex-direction:column;align-items:center;gap:10px;color:var(--muted);font-family:var(--mono);font-size:.75rem;text-transform:uppercase;letter-spacing:.06em}
    .sources-stack{position:relative;width:84px;height:112px}
    .sources-back{position:absolute;inset:0;background:#2447d8;border:2px solid #14110f;box-shadow:3px 3px 0 #000}
    .sources-back svg{width:100%;height:100%;display:block}
    .sources-hint{justify-self:center;max-width:200px;color:var(--muted);font-size:.9rem;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px}
    .sources-hint svg{width:42px;height:42px}
    .sources-slot{width:216px;height:296px;position:relative}
    .sources-card{position:absolute;inset:0;display:flex;flex-direction:column;padding:0;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;color:#14110f;
      background:#fffdf7;border:3px solid #14110f;box-shadow:7px 7px 0 #000,7px 7px 0 2px #3b3d47}
    .sources-card.dragging{cursor:grabbing;box-shadow:12px 12px 0 #000,12px 12px 0 2px #55586a}
    .sources-card .lbl{display:flex;justify-content:space-between;gap:6px;background:#14110f;color:#fffdf7;font-family:var(--mono);font-size:.75rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:4px 8px}
    .sources-card .lbl span:last-child:not(:empty){background:var(--accent);color:#14110f;padding:0 5px}
    .sources-card .art{position:relative;flex:1;margin:10px 10px 0;padding:14px;min-height:0;border:2px solid #14110f;background-color:#f4efe4;
      background-image:linear-gradient(rgba(36,71,216,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(36,71,216,.12) 1px,transparent 1px);background-size:12px 12px}
    .sources-card .cno{position:absolute;left:-2px;top:-2px;padding:0 6px;background:#14110f;color:#fffdf7;font-family:var(--display);font-weight:800;font-size:1.1rem;line-height:1.35;z-index:1}
    .sources-card .nm{text-align:center;font-family:var(--display);font-weight:800;font-size:1.25rem;letter-spacing:-.02em;line-height:1.1;padding:8px 8px 10px;min-height:2.9em;display:flex;align-items:center;justify-content:center}
    .sources-stamp{position:absolute;left:50%;top:44%;z-index:4;display:flex;align-items:center;gap:6px;padding:5px 10px;white-space:nowrap;background:#fffdf7;
      border:4px solid currentColor;font-family:var(--mono);font-weight:700;font-size:1.05rem;letter-spacing:.1em;text-transform:uppercase;pointer-events:none;translate:-50% -50%}
    .sources-stamp svg{width:20px;height:20px}
    .sources-stamp.ok{color:#167a41;transform:rotate(-4deg)} .sources-stamp.no{color:#c22a1e;transform:rotate(4deg)}
    .sources-bins{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:12px;margin:0 -16px;padding:16px;border-top:2px solid #55586a;background:#0b0c10}
    .sources-bin{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:0;padding:0;min-height:196px;color:var(--ink);text-align:center;
      background:#1d2029;border:2px solid #55586a;box-shadow:none;transition:transform .08s ease-out,border-color .08s}
    .sim .sources-bin:hover,.sim .sources-bin.over{transform:translateY(-3px);border-color:var(--accent)}
    .sim .sources-bin.over{outline:3px solid var(--accent);outline-offset:2px}
    .sources-bin:active{transform:translateY(1px)}
    .sources-bin:disabled{opacity:1;cursor:default}
    .sources-bin .hd{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:7px 40px 7px 10px;background:var(--bg);color:var(--fg);text-align:left;border-bottom:2px solid #14110f}
    .sources-bin .nm{font-family:var(--display);font-weight:800;font-size:1.02rem;letter-spacing:-.01em;line-height:1.15}
    .sources-bin .sub{font-family:var(--mono);font-size:.75rem;font-weight:400;letter-spacing:.03em;text-transform:uppercase;line-height:1.2}
    .sources-bin .art{align-self:center;width:72px;height:72px;margin:12px 0 6px;padding:6px;background:#fffdf7;border:2px solid #14110f}
    .sources-bin .pile{position:relative;width:100%;height:52px;margin-top:auto;margin-bottom:8px}
    .sources-bin .pile:empty::before{content:"";position:absolute;left:50%;bottom:0;width:38px;height:50px;margin-left:-19px;border:2px dashed #55586a}
    .sources-bin .pile i{position:absolute;bottom:0;width:38px;height:50px;padding:4px 3px;background:#fffdf7;border:2px solid #14110f;box-shadow:2px 2px 0 #000}
    .sources-bin .cnt{position:absolute;top:6px;right:6px;min-width:28px;height:28px;padding:0 5px;display:grid;place-items:center;font-family:var(--mono);font-size:.9rem;font-weight:700;background:#14110f;color:#fffdf7;border:2px solid #14110f}
    .sources-bin.hit{animation:sources-hit .16s steps(2,end)}
    @keyframes sources-hit{0%{transform:translateY(5px)}100%{transform:translateY(0)}}
    .sim .sources-bin.right{border-color:var(--good);outline:3px solid var(--good);outline-offset:2px}
    .sim .sources-bin.wrong{border-color:var(--bad);outline:3px dashed var(--bad);outline-offset:2px}
    .sources-bin .badge{position:absolute;bottom:8px;left:8px;width:32px;height:32px;display:grid;place-items:center;z-index:2;border:2px solid #14110f}
    .sources-bin .badge svg{width:20px;height:20px}
    .sources-bin.right .badge{background:var(--good);color:#0b0c10} .sources-bin.wrong .badge{background:var(--bad);color:#0b0c10}
    .sources-fb{display:flex;gap:12px;align-items:center;flex-wrap:wrap;min-height:64px;margin:14px 0 8px;padding:12px 14px;background:#15171e;border:2px solid #3b3d47;border-left:8px solid #55586a;font-size:1.02rem;color:var(--ink)}
    .sources-fb .t{flex:1 1 260px}
    .sources-fb.good{border-left-color:var(--good);color:var(--ink)} .sources-fb.bad{border-left-color:var(--bad);color:var(--ink)}
    .sources-fb .ico{flex:0 0 32px;height:32px;display:grid;place-items:center}
    .sources-fb .ico svg{width:20px;height:20px}
    .sources-fb.good .ico{background:var(--good);color:#0b0c10} .sources-fb.bad .ico{background:var(--bad);color:#0b0c10}
    .sources-fb button{min-height:46px;padding:10px 18px}
    .sources-panel{grid-column:1/-1;justify-self:center;text-align:center;max-width:560px;padding:10px}
    .sources-panel h3{display:inline-block;margin:.4em 0 .5em;padding:6px 14px;border:4px solid var(--accent);color:var(--accent);font-family:var(--mono);font-size:clamp(1.05rem,3vw,1.35rem);letter-spacing:.1em;transform:rotate(-3deg)}
    .sources-panel .big{font-family:var(--display);font-size:1.25rem;font-weight:800;letter-spacing:-.01em;margin:4px 0}
    .sources-panel button{min-height:48px;padding:10px 22px;margin-top:10px}
    .sources-trophy{width:96px;height:96px;margin:0 auto;padding:8px;background:#fffdf7;border:2px solid #14110f;box-shadow:5px 5px 0 #000}
    .sources-sum{display:grid;gap:14px;margin:6px 0 16px}
    .sources-sum h4{display:inline-block;margin:0 0 8px;padding:2px 8px;font-family:var(--mono);font-size:.78rem;letter-spacing:.1em;text-transform:uppercase;background:var(--ink);color:#0b0c10}
    .sources-cols{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
    .sources-col{background:#1d2029;border:2px solid #55586a;padding:0 10px 6px}
    .sources-col>b{display:block;margin:0 -10px 8px;padding:5px 10px;background:var(--bg);color:var(--fg);font-family:var(--mono);font-size:.78rem;letter-spacing:.05em;text-transform:uppercase}
    .sources-mini{display:inline-flex;align-items:center;gap:6px;margin:0 6px 6px 0;padding:2px 8px 2px 2px;background:#fffdf7;color:#14110f;border:2px solid #14110f;font-size:.85rem}
    .sources-mini i{width:26px;height:26px;display:block}
    .sources-mini.retry::after{content:"2nd try";white-space:nowrap;background:var(--accent);color:#14110f;font-family:var(--mono);font-size:.75rem;padding:0 4px;margin-left:2px}
    @media (max-width:600px){
      .sources-defs{gap:8px}
      .sources-defs>div{font-size:.88rem;grid-template-columns:38px 1fr}
      .sources-defs .ico{width:38px;height:38px}
      .sources-chip{padding:4px 7px;gap:4px}
      .sources-chip svg{display:none}
      .sources-table{padding:12px 10px 0}
      .sources-play{grid-template-columns:1fr;min-height:0;padding:12px 0 10px;justify-items:center;position:relative}
      .sources-deck{position:absolute;left:0;top:14px;gap:6px;z-index:2}
      .sources-stack{width:44px;height:60px}
      .sources-hint{order:3;max-width:none;flex-direction:row;font-size:.85rem}
      .sources-hint svg{width:28px;height:28px}
      .sources-slot{width:178px;height:244px}
      .sources-card .nm{font-size:1.05rem}
      .sources-card .art{padding:10px;margin:8px 8px 0}
      .sources-stamp{font-size:.85rem;padding:4px 7px;border-width:3px}
      .sources-bins{gap:6px;margin:0 -10px;padding:12px 8px}
      .sources-bin{min-height:170px}
      .sources-bin .hd{padding:5px 5px 6px;align-items:center;text-align:center;min-height:62px;justify-content:center}
      .sources-bin .nm{font-size:.84rem}
      .sources-bin .sub{font-size:.75rem;letter-spacing:0}
      .sources-bin .art{width:46px;height:46px;margin:8px 0 4px;padding:3px}
      .sources-bin .cnt{top:auto;bottom:4px;right:4px;min-width:22px;height:22px;font-size:.75rem}
      .sources-bin .pile i{width:24px;height:32px;padding:2px}
      .sources-bin .pile{height:32px}
      .sources-bin .badge{width:24px;height:24px;left:4px;bottom:4px} .sources-bin .badge svg{width:15px;height:15px}
      .sources-bin .pile:empty::before{width:24px;height:32px;margin-left:-12px}
    }
    @media (prefers-reduced-motion:reduce){.sources-bin.hit{animation:none}}
  `);
  const tasks = taskList(ctx, [{ id: 'sources-sorted', label: 'Finish both rounds with every card sorted correctly.' }]);

  const def = (cat: string, cls: string, text: string) =>
    el('div', { class: cls, style: binVars(cat) }, el('b', {}, cat), el('span', { class: 'ico', html: iconSvg(BIN[cat].icon) }), el('div', {}, text));
  const defs = el('div', { class: 'sources-defs' },
    def(SRC, 's', 'Makes its own light. Examples: Sun, stars, fire, lightning, light bulbs.'),
    def(SEC, 'c', 'Does not create its own light. It passes on (transmits) light from another object. Examples: the Moon, planets.'),
    def(REC, 'r', 'Only captures light. It does not create light. Examples: eyes, people, plants, objects.'));

  const table = el('div', { class: 'sources-table' });
  const fb = el('div', { class: 'sources-fb', 'aria-live': 'polite' });
  root.append(el('p', {}, 'Sort each card, one at a time. Cards you miss come back at the end of the round.'), defs, table, fb, tasks.el);

  let alive = true;
  const timers: number[] = [];
  const later = (f: () => void, ms: number) => { timers.push(window.setTimeout(() => { if (alive) f(); }, ms)); };

  let round = 0;
  let firstTry = 0, total = 0, queue: Item[] = [], missed = new Set<Item>(), roundOne = 0, streak = 0, best = 0;
  const missedByRound: Set<Item>[] = [new Set(), new Set()];
  let answered = false;

  // Elements rebuilt per round.
  let titleEl: HTMLElement, dotsEl: HTMLElement, chipCard: HTMLElement, chipStreak: HTMLElement, chipFirst: HTMLElement;
  let play: HTMLElement, slot: HTMLElement, stack: HTMLElement, deckCount: HTMLElement, hint: HTMLElement;
  let bins: { cat: string; btn: HTMLButtonElement; pile: HTMLElement; cnt: HTMLElement; n: number }[] = [];
  let card: HTMLElement | null = null;

  const chip = (icon: string, label: string) => { const b = el('b', {}, '0'); return { node: el('span', { class: 'sources-chip' }, el('span', { html: icon, style: { display: 'flex' } }), label, b), b }; };
  const FLAME = '<svg viewBox="0 0 24 24"><path d="M12 2c3 4 6 7 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-8z" fill="currentColor"/></svg>';
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" fill="currentColor"/></svg>';
  const CARDI = '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

  function feedback(kind: '' | 'good' | 'bad', text: string, lead = '', btn?: HTMLButtonElement) {
    fb.className = 'sources-fb' + (kind ? ' ' + kind : '');
    const kids: Node[] = [];
    if (kind) kids.push(el('span', { class: 'ico', html: kind === 'good' ? TICK : CROSS }));
    kids.push(el('div', { class: 't' }, lead ? el('b', { class: kind === 'good' ? 'good' : 'bad' }, lead) : '', text));
    if (btn) kids.push(btn);
    fb.replaceChildren(...kids);
  }

  function buildTable() {
    const cats = round === 0 ? [SRC, SEC, REC] : [NAT, ART];
    titleEl = el('div', { class: 'sources-title' }, el('small', {}, `Round ${round + 1} of 2`), round === 0 ? 'Source, secondary source or receiver?' : 'Natural or artificial source?');
    const c1 = chip(CARDI, 'Card'), c2 = chip(FLAME, 'Streak'), c3 = chip(STAR, 'First try');
    chipCard = c1.b; chipStreak = c2.b; chipFirst = c3.b;
    c2.node.classList.add('streak');
    dotsEl = el('div', { class: 'sources-dots', 'aria-hidden': 'true' });
    stack = el('div', { class: 'sources-stack' });
    deckCount = el('span');
    slot = el('div', { class: 'sources-slot' });
    hint = el('div', { class: 'sources-hint' },
      el('span', { html: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M18 30V12a3 3 0 0 1 6 0v12l9 2a4 4 0 0 1 3 4.6L34 42H20l-7-8a3 3 0 0 1 4.5-4z" fill="#fffdf7" stroke="#14110f" stroke-width="2.4" stroke-linejoin="round"/><path d="M10 10l-4-4M28 6l2-4M14 4l-1-3" stroke="#ffcf33" stroke-width="3" stroke-linecap="square"/></svg>' }),
      el('span', {}, 'Drag the card into a box, or tap a box.'));
    play = el('div', { class: 'sources-play' }, el('div', { class: 'sources-deck' }, stack, deckCount), slot, hint);
    const binRow = el('div', { class: 'sources-bins', style: `--n:${cats.length}` });
    bins = cats.map(cat => {
      const b = BIN[cat];
      const pile = el('div', { class: 'pile' }), cnt = el('span', { class: 'cnt' }, '0');
      const btn = el('button', { type: 'button', class: 'sources-bin', 'data-cat': cat, style: binVars(cat), 'aria-label': cat, onclick: () => pick(cat) },
        el('span', { class: 'hd' }, el('span', { class: 'nm' }, cat), el('span', { class: 'sub' }, b.sub)), cnt, el('span', { class: 'art', html: iconSvg(b.icon) }), pile);
      binRow.append(btn);
      return { cat, btn, pile, cnt, n: 0 };
    });
    table.replaceChildren(...[...table.children].filter(c => c.tagName === 'CANVAS'),
      el('div', { class: 'sources-hud' }, titleEl, el('div', { class: 'sources-chips' }, c1.node, c2.node, c3.node)), dotsEl, play, binRow);
  }

  function updateHud() {
    const done = total - queue.length;
    chipCard.textContent = `${Math.min(done + 1, total)} / ${total}`;
    chipStreak.textContent = String(streak);
    chipStreak.parentElement!.classList.toggle('hot', streak >= 3);
    chipFirst.textContent = String(firstTry);
    dotsEl.replaceChildren(...Array.from({ length: total }, (_, i) => el('i', { class: i < done ? 'ok' : i === done ? 'cur' : '' })));
    const left = Math.max(0, queue.length - 1);
    stack.replaceChildren(...Array.from({ length: Math.min(4, Math.max(left, 0)) }, (_, i) =>
      el('div', { class: 'sources-back', html: BACK, style: { transform: `translate(${i * 4}px,${-i * 4}px)` } })));
    deckCount.textContent = left ? `${left} left` : 'last card';
  }

  function startRound(r: number) {
    round = r; const items = r === 0 ? R1 : R2;
    queue = shuffle(items); total = items.length; firstTry = 0; missed = new Set(); answered = false; streak = 0;
    missedByRound[r] = missed;
    buildTable();
    feedback('', round === 0 ? 'Does it make its own light, pass on light from something else, or only capture light?' : 'Is it part of nature, or did people make it?');
    show();
  }

  function show() {
    const item = queue[0];
    updateHud();
    const n = total - queue.length + 1;
    card = el('div', { class: 'sources-card', role: 'img', 'aria-label': `Card: ${item.name}` },
      el('div', { class: 'lbl' }, el('span', {}, `Card ${n} of ${total}`), el('span', {}, missed.has(item) ? 'try again' : '')),
      el('div', { class: 'art', html: iconSvg(item.icon) }, el('span', { class: 'cno', 'aria-hidden': 'true' }, String(Math.min(n, total)).padStart(2, '0'))),
      el('div', { class: 'nm' }, item.name));
    slot.replaceChildren(card);
    flyIn(card, stack.getBoundingClientRect(), { duration: 180 });
    bins.forEach(b => { b.btn.classList.remove('right', 'wrong', 'over'); b.btn.querySelector('.badge')?.remove(); b.btn.disabled = false; });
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
      c.style.transform = `translate(${dx}px,${dy}px) rotate(${Math.max(-6, Math.min(6, dx * 0.03))}deg)`;
      const h = hit(e.clientX, e.clientY);
      if (h !== over) { over?.btn.classList.remove('over'); h?.btn.classList.add('over'); over = h; }
    });
    const end = () => {
      if (!active) return; active = false; c.classList.remove('dragging');
      over?.btn.classList.remove('over');
      if (moved && over) { const cat = over.cat; over = undefined; pick(cat); return; }
      over = undefined;
      if (moved) settleBack(c);
      else bins.forEach(b => pop(b.btn, 1.05));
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
      streak++; best = Math.max(best, streak);
      c.classList.add('ok');
      const st = el('span', { class: 'sources-stamp ok', html: TICK + '<span>Correct</span>' });
      c.append(st); stampIn(st, -4);
      feedback('good', item.why, 'Correct. ');
      if (!reducedMotion()) await new Promise(r => setTimeout(r, 320));
      if (!alive) return;
      const pr = bin.pile.getBoundingClientRect();
      const w = pr.height * 0.76;
      await flyTo(c, { left: pr.left + pr.width / 2 - w / 2, top: pr.bottom - pr.height, width: w, height: pr.height }, { duration: 220, rotate: 0 });
      if (!alive) return;
      c.style.visibility = 'hidden';
      addMini(bin, item);
      bin.btn.classList.remove('hit'); void bin.btn.offsetWidth; bin.btn.classList.add('hit');
      pop(bin.cnt, 1.3);
      updateHud();
      chipStreak.parentElement && pop(chipStreak.parentElement, 1.12);
      later(advance, 260);
    } else {
      streak = 0;
      settleBack(c);
      c.classList.add('no');
      const st = el('span', { class: 'sources-stamp no', html: CROSS + '<span>Not quite</span>' });
      c.append(st); stampIn(st, 4);
      shake(c);
      bin.btn.classList.add('wrong'); bin.btn.prepend(el('span', { class: 'badge', html: CROSS }));
      right.btn.classList.add('right'); right.btn.prepend(el('span', { class: 'badge', html: TICK }));
      chipStreak.textContent = '0'; chipStreak.parentElement!.classList.remove('hot');
      const next = el('button', { type: 'button', class: 'primary', onclick: async () => {
        next.disabled = true;
        await flyTo(c, stack.getBoundingClientRect(), { duration: 220 });
        if (!alive) return;
        feedback('', 'The card you missed goes back into the deck. It comes back at the end of the round.');
        advance();
      } }, 'Next card');
      feedback('bad', item.why, 'Not quite. ', next);
      later(() => next.focus({ preventScroll: true }), 50);
    }
  }

  const narrowPile = () => matchMedia('(max-width:600px)').matches;
  function addMini(b: (typeof bins)[number], item: Item) {
    b.n++; b.cnt.textContent = String(b.n);
    const k = b.pile.children.length;
    const mini = el('i', { html: iconSvg(item.icon), title: item.name, style: { left: `calc(50% - ${narrowPile() ? 12 : 19}px + ${((k % 5) - 2) * (narrowPile() ? 9 : 13)}px)`, transform: `rotate(${((k * 37) % 21) - 10}deg)`, zIndex: String(k) } });
    b.pile.append(mini);
  }

  function advance() {
    answered = false;
    if (queue.length) { show(); return; }
    if (round === 0) { roundBreak(); return; }
    finish();
  }

  function roundBreak() {
    updateHud();
    chipCard.textContent = `${total} / ${total}`;
    const go = el('button', { type: 'button', class: 'primary', onclick: () => { roundOne = firstTry; startRound(1); } }, 'Go to round 2');
    play.replaceChildren(el('div', { class: 'sources-panel' },
      el('div', { class: 'sources-trophy', html: iconSvg('star') }),
      el('h3', { class: 'sources-roundstamp' }, 'Round 1 complete'),
      el('div', { class: 'big' }, `${firstTry} of ${R1.length} on the first try`),
      el('p', { class: 'muted' }, 'Every card is in the right box. Next: are these light sources natural or artificial?'), go));
    feedback('good', 'All 16 cards are sorted.', 'Round 1 complete. ');
    const rs = play.querySelector('.sources-roundstamp'); if (rs) stampIn(rs, -3);
    later(() => go.focus({ preventScroll: true }), 50);
  }

  function finish() {
    tasks.complete('sources-sorted');
    const r2 = firstTry;
    const col = (items: Item[], cat: string, miss: Set<Item>) => el('div', { class: 'sources-col', style: binVars(cat) }, el('b', {}, cat),
      ...items.filter(i => i.cat === cat).map(i => el('span', { class: 'sources-mini' + (miss.has(i) ? ' retry' : '') }, el('i', { html: iconSvg(i.icon) }), i.name)));
    const again = el('button', { type: 'button', class: 'primary', onclick: () => startRound(0) }, 'Play again');
    table.replaceChildren(...[...table.children].filter(c => c.tagName === 'CANVAS'), el('div', { class: 'sources-panel', style: { maxWidth: '100%', paddingBottom: '18px' } },
      el('div', { class: 'sources-trophy', html: iconSvg('binSource') }),
      el('h3', { class: 'sources-roundstamp' }, 'Both rounds complete'),
      el('div', { class: 'big' }, `Round 1: ${roundOne} of ${R1.length} on the first try`),
      el('div', { class: 'big' }, `Round 2: ${r2} of ${R2.length} on the first try`),
      el('div', { class: 'muted small' }, `Best streak: ${best} in a row`),
      el('div', { class: 'sources-sum', style: { textAlign: 'left', marginTop: '14px' } },
        el('div', {}, el('h4', {}, 'Round 1'), el('div', { class: 'sources-cols' }, ...[SRC, SEC, REC].map(c => col(R1, c, missedByRound[0])))),
        el('div', {}, el('h4', {}, 'Round 2'), el('div', { class: 'sources-cols' }, ...[NAT, ART].map(c => col(R2, c, missedByRound[1]))))),
      el('p', { class: 'muted' }, 'Every card is now sorted correctly. Remember: the Moon is a secondary source, not a light transmitter.'),
      again));
    feedback('good', 'You sorted every card in both rounds.', 'Well done. ');
    const fs = table.querySelector('.sources-roundstamp'); if (fs) stampIn(fs, -3);
    best = 0;
  }

  startRound(0);
  return () => { alive = false; timers.forEach(clearTimeout); };
};
