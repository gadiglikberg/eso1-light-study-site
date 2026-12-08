import type { SimMount } from '../types';
import { el, taskList, addStyle } from '../ui';
import { iconInner, ICON_CSS, type IconKey } from './icons';
import { reducedMotion } from './fx';

const NS = 'http://www.w3.org/2000/svg';
type Kind = 'lamp' | 'eye' | 'book' | 'wall' | 'sun' | 'moon' | 'earth' | 'star';
type Obj = { id: string; kind: Kind; label: string; w: [number, number]; n: [number, number] };
type Scene = {
  id: string; tab: string; task: string; question: string; objs: Obj[]; correct: string[];
  /** One sentence shown with the tick when the path is right. */
  right: string;
  feedback(seq: string[]): string;
};

const SCENES: Scene[] = [
  {
    id: 'lamp', tab: 'Lit lamp', task: 'lightpath-lamp', question: 'How do you see a lit lamp?',
    objs: [
      { id: 'lamp', kind: 'lamp', label: 'Lamp', w: [110, 190], n: [180, 90] },
      { id: 'eye', kind: 'eye', label: 'Eye', w: [530, 190], n: [180, 380] },
      { id: 'book', kind: 'book', label: 'Book', w: [320, 300], n: [90, 250] },
      { id: 'wall', kind: 'wall', label: 'Wall', w: [320, 80], n: [270, 250] },
    ],
    correct: ['lamp', 'eye'],
    right: 'The lamp makes its own light, and it goes straight into your eye.',
    feedback(seq) {
      if (seq[0] === 'eye') return 'Light does not come out of our eyes. Eyes are receivers.';
      if (seq.length === 1) return 'Light must reach the eye. Add the next step.';
      if (seq.length > 2 || seq.includes('book') || seq.includes('wall')) return 'The lamp makes its own light. We can see it because that light goes straight into our eye.';
      return 'Not yet. Light goes from the source to the receiver.';
    },
  },
  {
    id: 'book', tab: 'Book in a room', task: 'lightpath-book', question: 'How do you see a book in a room with a lamp on?',
    objs: [
      { id: 'lamp', kind: 'lamp', label: 'Lamp', w: [110, 110], n: [90, 90] },
      { id: 'book', kind: 'book', label: 'Book', w: [320, 290], n: [150, 235] },
      { id: 'eye', kind: 'eye', label: 'Eye', w: [530, 150], n: [262, 388] },
      { id: 'wall', kind: 'wall', label: 'Wall', w: [320, 70], n: [270, 90] },
    ],
    correct: ['lamp', 'book', 'eye'],
    right: 'Light from the lamp bounces off the book and reaches your eye.',
    feedback(seq) {
      if (seq[0] === 'eye') return 'Light does not come out of our eyes. Eyes are receivers.';
      if (seq.join() === 'lamp,eye') return 'The lamp light can reach the eye, but we see the book because light goes from the lamp to the book and then to the eye.';
      if (seq.length < 3 && seq[0] === 'lamp') return 'Keep going. The light must end in the eye.';
      if (seq[0] === 'book') return 'The book does not make light. The light starts at the lamp.';
      return 'Not yet. The light starts at the lamp, reaches the book, then reaches the eye.';
    },
  },
  {
    id: 'moon', tab: 'The Moon', task: 'lightpath-moon', question: 'How do you see the Moon at night?',
    objs: [
      { id: 'sun', kind: 'sun', label: 'Sun', w: [90, 100], n: [90, 80] },
      { id: 'moon', kind: 'moon', label: 'Moon', w: [340, 80], n: [270, 190] },
      { id: 'eye', kind: 'earth', label: 'Eye (on Earth)', w: [530, 270], n: [180, 360] },
      { id: 'star', kind: 'star', label: 'Star', w: [130, 290], n: [90, 300] },
    ],
    correct: ['sun', 'moon', 'eye'],
    right: 'The Moon passes on light from the Sun to your eye.',
    feedback(seq) {
      if (seq.join() === 'moon,eye' || seq[0] === 'moon') return 'The Moon does not make its own light. It is a secondary source: it passes on light from the Sun.';
      if (seq[0] === 'eye') return 'Light does not come out of our eyes. Eyes are receivers.';
      if (seq[0] === 'star') return 'The Moon reflects light from the Sun, not from the other stars.';
      if (seq.join() === 'sun,eye') return 'The Sun is not what we look at here. Its light must reach the Moon first.';
      if (seq.length < 3) return 'Keep going. The light must end in the eye.';
      return 'Not yet. The light starts at the Sun, reaches the Moon, then reaches the eye.';
    },
  },
];

function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...kids: (Node | string)[]) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  for (const k of kids) e.append(k);
  return e;
}
/** A <g> filled from an SVG markup string. */
function raw(markup: string, attrs: Record<string, string | number> = {}) { const g = s('g', attrs); g.innerHTML = markup; return g; }
/** One of the shared illustrations, centred on (0,0), `size` units wide. */
function art(key: IconKey, size: number) {
  const k = size / 120;
  return raw(iconInner(key), { class: 'ic', transform: `translate(${-size / 2} ${-size / 2}) scale(${k})` });
}

/** Small seeded random generator so the star field does not jump between renders. */
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

type Lit = { book: boolean; moon: boolean; eye: boolean; wall: boolean };

// Flat palette for the scenes. Outlines are near-black; light is the only thing that glows.
const INK = '#0b0c10', PAPER = '#f2efe6', PAPER2 = '#e9e2d2', NEUTRAL = '#8a8473', YEL = '#ffcf33', COB = '#2447d8';
const WALL = '#1d2029', FLOOR = '#262832', LINE = '#3b3d47';

/** A soft glow of light (blurred), centred on (cx, cy). */
const glow = (r: number, op: number, cx = 0, cy = 0, col = YEL) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" opacity="${op}" filter="url(#lp-glow)"/>`;


function drawLamp(y: number) {
  // Pendant lamp: cord from the ceiling, plain shade, yellow bulb, a soft glow and a faint cone of light.
  return raw(`
    <line x1="0" y1="${-y - 4}" x2="0" y2="-34" stroke="${LINE}" stroke-width="3"/>
    <path d="M-30 -4 L30 -4 L150 ${Math.max(140, 300 - y)} L-150 ${Math.max(140, 300 - y)}Z" fill="${YEL}" opacity=".07"/>
    <path d="M-30 -4 L30 -4 L96 ${Math.max(140, 300 - y)} L-96 ${Math.max(140, 300 - y)}Z" fill="${YEL}" opacity=".06"/>
    ${glow(34, 0.45, 0, 6)}
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
    <path d="M-12 -36 L12 -36 L32 -4 L-32 -4Z" fill="${PAPER2}"/>
    <circle cy="6" r="13" fill="${YEL}"/></g>`);
}

function drawBook(lit: boolean) {
  const cover = lit ? COB : '#1a2a6e', pages = lit ? PAPER : NEUTRAL, spine = lit ? '#3a5fe6' : '#16235c';
  return raw(`
    ${lit ? glow(40, 0.22) : ''}
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
    <path d="M-38 10 L30 10 L40 -2 L-28 -2Z" fill="${pages}"/>
    <path d="M-38 10 L30 10 L30 22 L-38 22Z" fill="${pages}"/>
    <path d="M-40 -4 L32 -4 L44 -18 L-28 -18Z" fill="${cover}"/>
    <path d="M-40 -4 L32 -4 L32 10 L-40 10Z" fill="${spine}"/></g>`);
}

function drawWall(lit: boolean) {
  // A plain patch of wall.
  return raw(`
    <rect x="-60" y="-32" width="120" height="64" rx="4" fill="${lit ? '#8a4a40' : '#5a3a36'}"/>
    ${lit ? glow(28, 0.35) : ''}`);
}

function drawMoon(dx: number, dy: number, lit: boolean) {
  // dx, dy: unit vector from the Moon towards the Sun. The half facing the Sun is lit.
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return raw(`
    ${lit ? glow(38, 0.25, 0, 0, PAPER) : ''}
    <circle r="30" fill="#3b3d47"/>
    <path d="M0 -30 A30 30 0 0 1 0 30Z" fill="${lit ? PAPER2 : NEUTRAL}" transform="rotate(${deg.toFixed(1)})"/>
    <g fill="none" stroke="${INK}" stroke-width="2"><circle cx="-9" cy="-7" r="6"/><circle cx="10" cy="9" r="8"/><circle cx="7" cy="-13" r="3.5"/></g>
    <circle r="30" fill="none" stroke="${INK}" stroke-width="2.5"/>`);
}

function drawEarth(lit: boolean) {
  const g = raw(`
    ${lit ? glow(34, 0.3, 0, -26) : ''}
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
    <circle cy="14" r="31" fill="${COB}"/>
    <path d="M-20 2 Q-6 -8 6 2 Q0 18 -16 16Z M8 26 Q22 16 28 28 Q20 40 10 36Z M-26 26 Q-18 22 -12 30 Q-18 38 -26 32Z" fill="${PAPER2}" stroke-width="2"/></g>`);
  g.append(s('g', { transform: 'translate(0 -26)' }, art('eye', 56)));
  return g;
}

function drawEye(lit: boolean) {
  const g = raw(lit ? glow(44, 0.3) : '');
  g.append(art('eye', 96));
  return g;
}

function icon(kind: Kind, lit: Lit, y: number, toSun: [number, number]): SVGGElement {
  switch (kind) {
    case 'lamp': return drawLamp(y);
    case 'eye': return drawEye(lit.eye);
    case 'book': return drawBook(lit.book);
    case 'wall': return drawWall(lit.wall);
    case 'sun': return art('sun', 118);
    case 'moon': return drawMoon(toSun[0], toSun[1], lit.moon);
    case 'earth': return drawEarth(lit.eye);
    case 'star': return art('star', 86);
  }
}

function roomBackground(W: number, H: number, book: [number, number]) {
  // A dark room drawn flat: plain wall, plain floor, and a simple table under the book.
  const floorY = Math.round(H * 0.74);
  const by = book[1] + 24, legEnd = Math.max(floorY + 18, by + 56);
  const table = `<rect x="${book[0] - 70}" y="${by}" width="140" height="8" rx="2" fill="#4a4740"/>
    <rect x="${book[0] - 60}" y="${by + 8}" width="6" height="${legEnd - by - 8}" fill="#3a3832"/><rect x="${book[0] + 54}" y="${by + 8}" width="6" height="${legEnd - by - 8}" fill="#3a3832"/>`;
  return raw(`
    <rect width="${W}" height="${floorY}" fill="${WALL}"/>
    <rect y="${floorY}" width="${W}" height="${H - floorY}" fill="${FLOOR}"/>
    ${table}`);
}

function nightBackground(W: number, H: number) {
  // Night sky: small faint stars on black. Nothing twinkles.
  const r = rng(W * 7 + H);
  const stars: string[] = [];
  for (let i = 0; i < Math.round(W * H / 3200); i++) {
    const x = r() * W, y = r() * H, sz = r() < 0.15 ? 2.2 : 1.4;
    stars.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${sz / 2}" fill="${PAPER}" opacity="${(0.35 + r() * 0.5).toFixed(2)}"/>`);
  }
  return raw(`<rect width="${W}" height="${H}" fill="${INK}"/>${stars.join('')}`);
}

const DEFS = `
  <filter id="lp-blur" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1100" height="900"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="lp-blur2" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1100" height="900"><feGaussianBlur stdDeviation="1.8"/></filter>
  <filter id="lp-glow" filterUnits="userSpaceOnUse" x="-200" y="-200" width="400" height="400"><feGaussianBlur stdDeviation="10"/></filter>`;

/** Selection ring around each object (centre offset and radius, view units). The name label sits just below it. */
const RING: Record<Kind, { cy: number; r: number }> = {
  lamp: { cy: -8, r: 46 }, book: { cy: 2, r: 46 }, wall: { cy: 0, r: 0 }, eye: { cy: 0, r: 48 },
  earth: { cy: -4, r: 52 }, sun: { cy: 0, r: 62 }, moon: { cy: 0, r: 40 }, star: { cy: 0, r: 42 },
};
const labelY = (k: Kind) => (k === 'wall' ? 40 : RING[k].cy + RING[k].r) + 17;

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

export const mount: SimMount = (root, ctx) => {
  addStyle('icons', ICON_CSS);
  addStyle('lightpath', `
    .lightpath-line{margin:0 0 10px}
    .lightpath-svg{display:block;width:100%;height:auto;background:#0b0c10;border-radius:8px;touch-action:manipulation;user-select:none}
    .lightpath-obj{cursor:pointer;outline:none}
    .lightpath-obj .ring{fill:none;stroke:var(--accent);stroke-width:2;opacity:0}
    .lightpath-obj .hit{fill:transparent}
    .lightpath-obj:hover .ring,.lightpath-obj:focus-visible .ring{opacity:.5}
    .lightpath-obj.sel .ring{opacity:1}
    .lightpath-lab{font-family:var(--font);font-weight:600}
    .lightpath-pulse{animation:lightpath-flow 1.1s linear infinite}
    @keyframes lightpath-flow{to{stroke-dashoffset:-48}}
    .lightpath-draw{animation:lightpath-draw .26s cubic-bezier(.3,.7,.2,1) both}
    @keyframes lightpath-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
    .lightpath-fade{animation:lightpath-fade .01s .24s both}
    @keyframes lightpath-fade{from{opacity:0}to{opacity:1}}
    .lightpath-fb{display:flex;gap:8px;align-items:flex-start;min-height:1.6em;margin:10px 0 0;color:var(--ink)}
    .lightpath-fb .ico{flex:0 0 22px;height:22px;margin-top:2px}
    .lightpath-fb.good .ico{color:var(--good)} .lightpath-fb.bad .ico{color:var(--bad)}
    .lightpath-btns{margin:10px 0 0}
    @media (prefers-reduced-motion:reduce){.lightpath-pulse,.lightpath-draw,.lightpath-fade{animation:none}}
  `);
  const tasks = taskList(ctx, [
    { id: 'lightpath-lamp', label: 'Build the path for the lit lamp.' },
    { id: 'lightpath-book', label: 'Build the path for the book in a room with a lamp on.' },
    { id: 'lightpath-moon', label: 'Build the path for seeing the Moon at night.' },
  ]);

  const seqs: string[][] = SCENES.map(() => []);
  const solved = SCENES.map(sc => ctx.isDone(sc.task));
  const checked = SCENES.map(() => false); // success shown in this visit
  // Open the first picture whose task is not done, so the picture matches the current task.
  let cur = Math.max(0, solved.indexOf(false));
  let msg: { text: string; ok: boolean } | null = null;
  let narrow = false;
  let fresh = -1; // index of the ray that was just added (it animates in)

  const go = (i: number) => { cur = i; msg = null; render(); };
  const stageBox = el('div', { class: 'lightpath-stage' });
  const fb = el('div', { class: 'lightpath-fb', 'aria-live': 'polite' });
  const undoBtn = el('button', { type: 'button', onclick: () => { if (checked[cur]) return; seqs[cur].pop(); msg = null; render(); } }, 'Undo');
  const checkBtn = el('button', { type: 'button', class: 'primary', onclick: check }, 'Check');
  const nextBtn = el('button', { type: 'button', class: 'primary', onclick: () => { const n = nextUnsolved(); if (n >= 0) go(n); } }, 'Next picture');
  const clearBtn = el('button', { type: 'button', onclick: () => { seqs[cur] = []; checked[cur] = false; msg = null; render(); } }, 'Start again');
  const pickBtns = SCENES.map((sc, i) => el('button', { type: 'button', onclick: () => go(i) }, sc.tab));
  const more = el('details', { class: 'more' }, el('summary', {}, 'More controls'), el('div', { class: 'row', style: { marginTop: '6px' } }, ...pickBtns));

  root.append(
    el('p', { class: 'lightpath-line' }, 'Tap the objects in the order the light travels.'),
    stageBox, fb, el('div', { class: 'row lightpath-btns' }, undoBtn, checkBtn, nextBtn, clearBtn), more, tasks.el,
  );

  function nextUnsolved() {
    for (let k = 1; k <= SCENES.length; k++) { const i = (cur + k) % SCENES.length; if (!solved[i]) return i; }
    return -1;
  }

  function tap(id: string) {
    if (checked[cur]) return;
    const seq = seqs[cur];
    if (seq.includes(id)) return;
    seq.push(id); msg = null; fresh = seq.length - 1; render();
  }

  function check() {
    const sc = SCENES[cur], seq = seqs[cur];
    if (!seq.length) { msg = { text: 'Tap an object to start the path.', ok: false }; render(); return; }
    if (seq.join() === sc.correct.join()) {
      checked[cur] = true; solved[cur] = true; tasks.complete(sc.task);
      msg = { text: sc.right, ok: true };
    } else msg = { text: sc.feedback(seq).replace(/^Not yet\. /, ''), ok: false };
    render();
  }

  function render() {
    const sc = SCENES[cur], seq = seqs[cur], done = checked[cur];
    pickBtns.forEach((b, i) => { b.classList.toggle('on', i === cur); b.setAttribute('aria-pressed', String(i === cur)); });
    const W = narrow ? 360 : 640, H = narrow ? 470 : 400;
    const scale = Math.max(0.3, (stageBox.clientWidth || root.clientWidth || W) / W);
    const fs = (u: number, minPx = 12.5) => Math.max(u, minPx / scale); // font size in view units, never under minPx on screen
    const pos = (o: Obj) => (narrow ? o.n : o.w);
    const byId = new Map(sc.objs.map(o => [o.id, o]));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lightpath-svg', role: 'group', 'aria-label': sc.question });
    const defs = s('defs'); defs.innerHTML = DEFS; svg.append(defs);

    // What is lit: an object is lit when a ray arrives at it.
    const lit: Lit = { book: false, moon: false, eye: false, wall: false };
    const startKind = seq.length ? byId.get(seq[0])!.kind : '';
    for (let i = 1; i < seq.length && (startKind === 'lamp' || startKind === 'sun'); i++) {
      const to = byId.get(seq[i])!, from = byId.get(seq[i - 1])!;
      if (to.kind === 'book') lit.book = true;
      if (to.kind === 'moon' && from.kind === 'sun') lit.moon = true;
      if (to.kind === 'eye' || to.kind === 'earth') lit.eye = true;
      if (to.kind === 'wall') lit.wall = true;
    }

    // Background scene.
    if (sc.id === 'moon') svg.append(nightBackground(W, H));
    else svg.append(roomBackground(W, H, pos(byId.get('book')!)));

    // Rays: a soft glow with a bright core, and an arrowhead for the direction.
    const rays = s('g', { style: 'mix-blend-mode:screen' });
    const over = s('g');
    for (let i = 1; i < seq.length; i++) {
      const a = byId.get(seq[i - 1])!, b = byId.get(seq[i])!;
      const [ax, ay] = pos(a), [bx, by] = pos(b);
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const r0 = 46, r1 = 52;
      const x1 = ax + ux * r0, y1 = ay + uy * r0, x2 = bx - ux * r1, y2 = by - uy * r1;
      const len = Math.hypot(x2 - x1, y2 - y1);
      const anim = i === fresh && !reducedMotion();
      const drawAttrs = (extra: Record<string, string | number>) => anim ? { ...extra, class: 'lightpath-draw', style: `--len:${len.toFixed(1)};stroke-dasharray:${len.toFixed(1)}` } : extra;
      rays.append(
        s('line', drawAttrs({ x1, y1, x2, y2, stroke: '#ffcf5a', 'stroke-width': 22, opacity: 0.5, filter: 'url(#lp-blur)', 'stroke-linecap': 'round' })),
        s('line', drawAttrs({ x1, y1, x2, y2, stroke: '#ffe08a', 'stroke-width': 7, opacity: 0.8, filter: 'url(#lp-blur2)', 'stroke-linecap': 'round' })),
        s('line', drawAttrs({ x1, y1, x2, y2, stroke: '#fffbe6', 'stroke-width': 2.6, 'stroke-linecap': 'round' })),
      );
      rays.append(s('line', { x1, y1, x2, y2, stroke: '#ffffff', 'stroke-width': 5, 'stroke-dasharray': '2 46', class: 'lightpath-pulse' + (anim ? ' lightpath-fade' : ''), 'stroke-linecap': 'round', filter: 'url(#lp-blur2)' }));
      const hx = x2, hy = y2, px = -uy, py = ux;
      const head = s('polygon', { points: `${hx + ux * 4},${hy + uy * 4} ${hx - ux * 16 + px * 9},${hy - uy * 16 + py * 9} ${hx - ux * 16 - px * 9},${hy - uy * 16 - py * 9}`, fill: '#ffe08a' });
      if (anim) head.setAttribute('class', 'lightpath-fade');
      over.append(head);
    }

    // Objects, each with a plain name label.
    const objLayer = s('g');
    for (const o of sc.objs) {
      const [x, y] = pos(o);
      const idx = seq.indexOf(o.id);
      const g = s('g', { class: 'lightpath-obj' + (idx >= 0 ? ' sel' : ''), transform: `translate(${x},${y})`, role: 'button', tabindex: 0, 'data-id': o.id, 'aria-label': o.label + (idx >= 0 ? ', chosen' : '') });
      const toSun: [number, number] = (() => { const sn = byId.get('sun'); if (!sn) return [-1, 0]; const [sx, sy] = pos(sn); const d = Math.hypot(sx - x, sy - y) || 1; return [(sx - x) / d, (sy - y) / d]; })();
      const bodyG = s('g', { class: 'body' }); bodyG.append(icon(o.kind, lit, y, toSun));
      // Selection: a thin ring around the object.
      const ring = o.kind === 'wall' ? s('rect', { x: -68, y: -40, width: 136, height: 80, rx: 8, class: 'ring' }) : s('circle', { cy: RING[o.kind].cy, r: RING[o.kind].r, class: 'ring' });
      g.append(s('rect', { x: -52, y: -52, width: 104, height: 104, class: 'hit' }), bodyG, ring);
      const ly = labelY(o.kind);
      const lsize = fs(13);
      const lw = o.label.length * lsize * 0.56 + 14, lh = lsize + 9;
      g.append(s('rect', { x: -lw / 2, y: ly - lsize - 1, width: lw, height: lh, rx: 4, fill: '#0b0c10', opacity: 0.72 }),
        s('text', { y: ly + 1, 'text-anchor': 'middle', fill: '#f2efe6', class: 'lightpath-lab', 'font-size': lsize }, o.label));
      g.addEventListener('click', () => tap(o.id));
      g.addEventListener('keydown', (e: Event) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); tap(o.id); } });
      objLayer.append(g);
    }
    svg.append(rays, objLayer, over);

    stageBox.replaceChildren(svg);
    fresh = -1;
    fb.className = 'lightpath-fb' + (msg ? (msg.ok ? ' good' : ' bad') : '');
    fb.replaceChildren(...(msg ? [el('span', { class: 'ico', html: msg.ok ? TICK : CROSS }), el('div', {}, msg.text)] : []));
    const more = nextUnsolved() >= 0;
    undoBtn.style.display = done ? 'none' : ''; undoBtn.disabled = !seq.length;
    checkBtn.style.display = done ? 'none' : '';
    nextBtn.style.display = done && more ? '' : 'none';
    clearBtn.style.display = seq.length ? '' : 'none';
  }

  let lastW = 0, raf = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const w = root.clientWidth, n = w < 560;
      if (n !== narrow || Math.abs(w - lastW) > 40) { narrow = n; lastW = w; render(); }
    });
  });
  narrow = root.clientWidth < 560; lastW = root.clientWidth; ro.observe(root);
  render();
  return () => { ro.disconnect(); cancelAnimationFrame(raf); };
};
