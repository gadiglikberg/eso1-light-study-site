import type { SimMount } from '../types';
import { el, taskList, addStyle } from '../ui';
import { iconInner, ICON_CSS, type IconKey } from './icons';
import { burstOn, reducedMotion } from './fx';

const NS = 'http://www.w3.org/2000/svg';
type Kind = 'lamp' | 'eye' | 'book' | 'wall' | 'sun' | 'moon' | 'earth' | 'star';
type Obj = { id: string; kind: Kind; label: string; w: [number, number]; n: [number, number]; role?: string };
type Scene = {
  id: string; tab: string; task: string; question: string; objs: Obj[]; correct: string[];
  feedback(seq: string[]): string;
};

const ROLE_SRC = 'light transmitter (source)';
const ROLE_SEC = 'secondary source / reflector';
const ROLE_REC = 'receiver';

const SCENES: Scene[] = [
  {
    id: 'lamp', tab: 'A. Lit lamp', task: 'lightpath-lamp', question: 'How do you see a lit lamp?',
    objs: [
      { id: 'lamp', kind: 'lamp', label: 'Lamp', w: [110, 190], n: [180, 90], role: ROLE_SRC },
      { id: 'eye', kind: 'eye', label: 'Eye', w: [530, 190], n: [180, 380], role: ROLE_REC },
      { id: 'book', kind: 'book', label: 'Book', w: [320, 300], n: [90, 250] },
      { id: 'wall', kind: 'wall', label: 'Wall', w: [320, 80], n: [270, 250] },
    ],
    correct: ['lamp', 'eye'],
    feedback(seq) {
      if (seq[0] === 'eye') return 'Light does not come out of our eyes. Eyes are receivers.';
      if (seq.length === 1) return 'Light must reach the eye. Add the next step.';
      if (seq.length > 2 || seq.includes('book') || seq.includes('wall')) return 'The lamp makes its own light. We can see it because that light goes straight into our eye.';
      return 'Not yet. Light goes from the source to the receiver.';
    },
  },
  {
    id: 'book', tab: 'B. Book in a room', task: 'lightpath-book', question: 'How do you see a book in a room with a lamp on?',
    objs: [
      { id: 'lamp', kind: 'lamp', label: 'Lamp', w: [110, 110], n: [90, 90], role: ROLE_SRC },
      { id: 'book', kind: 'book', label: 'Book', w: [320, 290], n: [150, 235], role: 'lit object: light bounces off it' },
      { id: 'eye', kind: 'eye', label: 'Eye', w: [530, 150], n: [262, 388], role: ROLE_REC },
      { id: 'wall', kind: 'wall', label: 'Wall', w: [320, 70], n: [270, 90] },
    ],
    correct: ['lamp', 'book', 'eye'],
    feedback(seq) {
      if (seq[0] === 'eye') return 'Light does not come out of our eyes. Eyes are receivers.';
      if (seq.join() === 'lamp,eye') return 'The lamp light can reach the eye, but we see the book because light goes from the lamp to the book and then to the eye.';
      if (seq.length < 3 && seq[0] === 'lamp') return 'Keep going. The light must end in the eye.';
      if (seq[0] === 'book') return 'The book does not make light. The light starts at the lamp.';
      return 'Not yet. The light starts at the lamp, reaches the book, then reaches the eye.';
    },
  },
  {
    id: 'moon', tab: 'C. The Moon', task: 'lightpath-moon', question: 'How do you see the Moon at night?',
    objs: [
      { id: 'sun', kind: 'sun', label: 'Sun', w: [90, 100], n: [90, 80], role: ROLE_SRC },
      { id: 'moon', kind: 'moon', label: 'Moon', w: [340, 80], n: [270, 190], role: ROLE_SEC },
      { id: 'eye', kind: 'earth', label: 'Eye (on Earth)', w: [530, 270], n: [180, 360], role: ROLE_REC },
      { id: 'star', kind: 'star', label: 'Star', w: [130, 290], n: [90, 300] },
    ],
    correct: ['sun', 'moon', 'eye'],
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

// Flat print palette for the scenes. Outlines are near-black; light is the only thing that glows (the rays).
const INK = '#0b0c10', PAPER = '#f2efe6', PAPER2 = '#e9e2d2', NEUTRAL = '#8a8473', YEL = '#ffcf33', RED = '#e63b2e', COB = '#2447d8';
const WALL = '#1d2029', WALL2 = '#23262f', FLOOR = '#2c2e37', LINE = '#3b3d47';

/** Flat halo rings around a light source: hard-edged, no blur. */
const haloRings = (r: number, cx = 0, cy = 0) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${YEL}" opacity=".10"/><circle cx="${cx}" cy="${cy}" r="${r * 0.68}" fill="${YEL}" opacity=".14"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${YEL}" stroke-width="2" stroke-dasharray="4 6" opacity=".7"/>`;

function drawLamp(y: number, _lit: boolean) {
  // Pendant lamp: cord from the ceiling, flat shade, yellow bulb. The cone of light is a flat translucent wedge.
  return raw(`
    <line x1="0" y1="${-y - 4}" x2="0" y2="-34" stroke="${LINE}" stroke-width="3"/>
    <path d="M-30 -4 L30 -4 L150 ${Math.max(140, 300 - y)} L-150 ${Math.max(140, 300 - y)}Z" fill="${YEL}" opacity=".08"/>
    <path d="M-30 -4 L30 -4 L96 ${Math.max(140, 300 - y)} L-96 ${Math.max(140, 300 - y)}Z" fill="${YEL}" opacity=".07"/>
    ${haloRings(46, 0, 4)}
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
    <path d="M-12 -36 L12 -36 L32 -4 L-32 -4Z" fill="${PAPER2}"/>
    <path d="M-6 -30 L-18 -8" stroke="${PAPER}" stroke-width="3"/>
    <circle cy="6" r="13" fill="${YEL}"/></g>
    <path d="M-6 6 q3 -5 6 0 q3 5 6 0" fill="none" stroke="${INK}" stroke-width="2"/>`);
}

function drawBook(lit: boolean) {
  const cover = lit ? COB : '#1a2a6e', pages = lit ? PAPER : NEUTRAL, spine = lit ? '#3a5fe6' : '#16235c';
  return raw(`
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
    <path d="M-38 10 L30 10 L40 -2 L-28 -2Z" fill="${pages}"/>
    <path d="M-38 10 L30 10 L30 22 L-38 22Z" fill="${pages}"/>
    <path d="M-36 14 h64 M-36 18 h64" stroke-width="1.2"/>
    <path d="M-40 -4 L32 -4 L44 -18 L-28 -18Z" fill="${cover}"/>
    <path d="M-40 -4 L32 -4 L32 10 L-40 10Z" fill="${spine}"/>
    <path d="M-14 -10 L18 -10 M-10 -14 L12 -14" stroke="${lit ? YEL : '#5a6fb8'}" stroke-width="2.5"/></g>
    ${lit ? `<path d="M-24 -22 l-6 -10 M0 -24 v-12 M24 -22 l6 -10" stroke="${YEL}" stroke-width="3"/>` : ''}`);
}

function drawWall(lit: boolean) {
  const bricks: string[] = [];
  for (let r = 0; r < 4; r++) for (let c = -1; c < 5; c++) {
    const x = -60 + c * 28 + (r % 2 ? 14 : 0), y = -30 + r * 15;
    bricks.push(`<rect x="${x + 1}" y="${y + 1}" width="26" height="13" fill="${lit ? RED : '#7a2a22'}" stroke="${INK}" stroke-width="2"/>`);
  }
  return raw(`
    <clipPath id="lp-wallclip"><rect x="-58" y="-30" width="116" height="60"/></clipPath>
    <rect x="-60" y="-32" width="120" height="64" fill="${INK}"/>
    <g clip-path="url(#lp-wallclip)">${bricks.join('')}
    ${lit ? `<circle r="30" fill="${YEL}" opacity=".35"/><circle r="18" fill="${YEL}" opacity=".35"/>` : ''}</g>
    <rect x="-60" y="-32" width="120" height="64" fill="none" stroke="${INK}" stroke-width="3"/>`);
}

function drawMoon(dx: number, dy: number, lit: boolean) {
  // dx, dy: unit vector from the Moon towards the Sun. The half facing the Sun is lit (flat, hard terminator).
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return raw(`
    ${lit ? `<circle r="44" fill="none" stroke="${PAPER2}" stroke-width="2" stroke-dasharray="4 6" opacity=".6"/>` : ''}
    <circle r="30" fill="#3b3d47"/>
    <path d="M0 -30 A30 30 0 0 1 0 30Z" fill="${lit ? PAPER2 : NEUTRAL}" transform="rotate(${deg.toFixed(1)})"/>
    <g fill="none" stroke="${INK}" stroke-width="2"><circle cx="-9" cy="-7" r="6"/><circle cx="10" cy="9" r="8"/><circle cx="7" cy="-13" r="3.5"/></g>
    <circle r="30" fill="none" stroke="${INK}" stroke-width="2.5"/>`);
}

function drawEarth(lit: boolean) {
  const g = raw(`
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
    <circle cy="14" r="31" fill="${COB}"/>
    <path d="M-20 2 Q-6 -8 6 2 Q0 18 -16 16Z M8 26 Q22 16 28 28 Q20 40 10 36Z M-26 26 Q-18 22 -12 30 Q-18 38 -26 32Z" fill="${PAPER2}" stroke-width="2"/></g>`);
  if (lit) g.prepend(s('circle', { cy: -26, r: 36, fill: 'none', stroke: YEL, 'stroke-width': 3, 'stroke-dasharray': '5 5' }));
  g.append(s('g', { transform: 'translate(0 -26)' }, art('eye', 56)));
  return g;
}

function drawEye(lit: boolean) {
  const g = s('g');
  if (lit) g.append(s('circle', { r: 50, fill: 'none', stroke: YEL, 'stroke-width': 3, 'stroke-dasharray': '6 6' }));
  g.append(art('eye', 96));
  return g;
}

function icon(kind: Kind, lit: Lit, y: number, toSun: [number, number]): SVGGElement {
  switch (kind) {
    case 'lamp': return drawLamp(y, true);
    case 'eye': return drawEye(lit.eye);
    case 'book': return drawBook(lit.book);
    case 'wall': return drawWall(lit.wall);
    case 'sun': return art('sun', 118);
    case 'moon': return drawMoon(toSun[0], toSun[1], lit.moon);
    case 'earth': return drawEarth(lit.eye);
    case 'star': return art('star', 86);
  }
}

function roomBackground(W: number, H: number, _lamp: [number, number], book: [number, number]) {
  // A dark room drawn flat: wall with panel lines, skirting, floorboards, and a table under the book.
  const floorY = Math.round(H * 0.74);
  const vx = W / 2, vy = floorY - H * 0.9;
  const boards: string[] = [];
  for (let i = -8; i <= 8; i++) {
    const bx = vx + i * (W / 7);
    const t = (floorY - vy) / (H - vy);
    boards.push(`<line x1="${vx + (bx - vx) * t}" y1="${floorY}" x2="${bx}" y2="${H}" stroke="${INK}" stroke-width="2"/>`);
  }
  const panels: string[] = [];
  for (let x = 40; x < W; x += 80) panels.push(`<line x1="${x}" y1="0" x2="${x}" y2="${floorY - 10}" stroke="${WALL2}" stroke-width="14"/>`);
  const by = book[1] + 24, gap = floorY - by, legEnd = Math.max(floorY + 18, by + 56);
  const support = gap < 70
    ? `<g stroke="${INK}" stroke-width="2.5"><rect x="${book[0] - 72}" y="${by}" width="144" height="10" fill="${NEUTRAL}"/>
       <rect x="${book[0] - 62}" y="${by + 10}" width="8" height="${legEnd - by - 10}" fill="#5a5548"/><rect x="${book[0] + 54}" y="${by + 10}" width="8" height="${legEnd - by - 10}" fill="#5a5548"/></g>`
    : `<g stroke="${INK}" stroke-width="2.5"><rect x="${book[0] - 66}" y="${by}" width="132" height="8" fill="${NEUTRAL}"/><path d="M${book[0] - 50} ${by + 8} l0 18 l14 -18Z M${book[0] + 50} ${by + 8} l0 18 l-14 -18Z" fill="#5a5548"/></g>`;
  return raw(`
    <rect width="${W}" height="${floorY}" fill="${WALL}"/>
    ${panels.join('')}
    <rect y="${floorY}" width="${W}" height="${H - floorY}" fill="${FLOOR}"/>
    ${boards.join('')}
    <rect y="${floorY - 10}" width="${W}" height="10" fill="${INK}"/><rect y="${floorY - 10}" width="${W}" height="2" fill="${LINE}"/>
    ${support}`);
}

function nightBackground(W: number, H: number, _sun: [number, number], _moon: [number, number]) {
  // Night sky on black with flat stars: small squares and a few four-point sparks. No haze, no twinkle.
  const r = rng(W * 7 + H);
  const stars: string[] = [];
  for (let i = 0; i < Math.round(W * H / 2600); i++) {
    const x = r() * W, y = r() * H, big = r() < 0.12, sz = big ? 3 : r() < 0.5 ? 2 : 1.4;
    stars.push(big
      ? `<path d="M${x.toFixed(1)} ${(y - 5).toFixed(1)} v10 M${(x - 5).toFixed(1)} ${y.toFixed(1)} h10" stroke="${PAPER}" stroke-width="1.6"/>`
      : `<rect x="${(x - sz / 2).toFixed(1)}" y="${(y - sz / 2).toFixed(1)}" width="${sz}" height="${sz}" fill="${PAPER}" opacity="${(0.45 + r() * 0.5).toFixed(2)}"/>`);
  }
  return raw(`<rect width="${W}" height="${H}" fill="${INK}"/>${stars.join('')}`);
}

const DEFS = `
  <filter id="lp-blur" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1100" height="900"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="lp-blur2" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1100" height="900"><feGaussianBlur stdDeviation="1.8"/></filter>`;

type Rect = { x: number; y: number; w: number; h: number };
const hitsRect = (r: Rect, x: number, y: number, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
const rectsOverlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const circleHitsRect = (r: Rect, cx: number, cy: number, rad: number) => {
  const nx = Math.max(r.x, Math.min(cx, r.x + r.w)), ny = Math.max(r.y, Math.min(cy, r.y + r.h));
  return Math.hypot(cx - nx, cy - ny) < rad;
};

export const mount: SimMount = (root, ctx) => {
  addStyle('icons', ICON_CSS);
  addStyle('lightpath', `
    .lightpath-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 10px}
    .lightpath-tabs button{min-height:46px;padding:10px 16px}
    .lightpath-tabs button.ok::after{content:" \\2713";font-weight:700}
    .lightpath-q{font-family:var(--display);font-size:clamp(1.25rem,3.2vw,1.65rem);font-weight:800;letter-spacing:-.02em;line-height:1.15;margin:10px 0 12px}
    .lightpath-stage{position:relative}
    .lightpath-svg{display:block;width:100%;height:auto;background:#0b0c10;border:2px solid #55586a;touch-action:manipulation;user-select:none}
    .lightpath-obj{cursor:pointer;outline:none}
    .lightpath-obj .ring{fill:none;stroke:var(--accent);stroke-width:4;opacity:0;transition:opacity .08s}
    .lightpath-obj .halo{fill:transparent}
    .lightpath-obj:hover .ring,.lightpath-obj:focus-visible .ring{opacity:.7}
    .lightpath-obj.sel .ring{opacity:1}
    .lightpath-obj:active > .body{transform:translateY(2px)}
    .lightpath-pulse{animation:lightpath-flow 1.1s linear infinite}
    @keyframes lightpath-flow{to{stroke-dashoffset:-48}}
    .lightpath-draw{animation:lightpath-draw .26s cubic-bezier(.3,.7,.2,1) both}
    @keyframes lightpath-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
    .lightpath-fade{animation:lightpath-fade .01s .24s both}
    @keyframes lightpath-fade{from{opacity:0}to{opacity:1}}
    .lightpath-pill{animation:lightpath-stamp .14s ease-in both;transform-box:fill-box;transform-origin:center}
    @keyframes lightpath-stamp{from{transform:scale(1.6);opacity:0}to{transform:scale(1);opacity:1}}
    .lightpath-fb{display:flex;gap:10px;align-items:flex-start;min-height:3em;margin:12px 0;padding:10px 14px;background:#15171e;border:2px solid #3b3d47;border-left:8px solid #55586a;font-size:1.02rem;color:var(--ink)}
    .lightpath-fb .ico{flex:0 0 28px;height:28px;display:grid;place-items:center}
    .lightpath-fb .ico svg{width:17px;height:17px}
    .lightpath-fb.good{border-left-color:var(--good);color:var(--ink)} .lightpath-fb.bad{border-left-color:var(--bad);color:var(--ink)}
    .lightpath-fb.bad b{color:var(--bad)} .lightpath-fb.good b{color:var(--good)}
    .lightpath-fb.good .ico{background:var(--good);color:#0b0c10} .lightpath-fb.bad .ico{background:var(--bad);color:#0b0c10}
    .lightpath-btns button{min-height:46px;padding:10px 18px}
    @media (prefers-reduced-motion:reduce){.lightpath-pulse,.lightpath-draw,.lightpath-fade,.lightpath-pill{animation:none}}
  `);
  const tasks = taskList(ctx, [
    { id: 'lightpath-lamp', label: 'Build the path for the lit lamp.' },
    { id: 'lightpath-book', label: 'Build the path for the book in a room with a lamp on.' },
    { id: 'lightpath-moon', label: 'Build the path for seeing the Moon at night.' },
  ]);

  let cur = 0;
  const seqs: string[][] = SCENES.map(() => []);
  const solved = SCENES.map(sc => ctx.isDone(sc.task));
  const checked = SCENES.map(() => false); // success shown in this visit
  let msg: { text: string; ok: boolean } | null = null;
  let narrow = false;
  let fresh = -1; // index of the ray that was just added (it animates in)
  let freshPills = false;

  const tabs = el('div', { class: 'lightpath-tabs', role: 'tablist' });
  const tabBtns = SCENES.map((sc, i) => el('button', { type: 'button', role: 'tab', onclick: () => { cur = i; msg = null; render(); } }, sc.tab));
  tabs.append(...tabBtns);
  const question = el('div', { class: 'lightpath-q' });
  const stageBox = el('div', { class: 'lightpath-stage' });
  const fb = el('div', { class: 'lightpath-fb', 'aria-live': 'polite' });
  const undoBtn = el('button', { type: 'button', onclick: () => { if (checked[cur]) return; seqs[cur].pop(); msg = null; render(); } }, 'Undo');
  const checkBtn = el('button', { type: 'button', class: 'primary', onclick: check }, 'Check');
  const clearBtn = el('button', { type: 'button', onclick: () => { seqs[cur] = []; checked[cur] = false; msg = null; render(); } }, 'Start again');

  root.append(
    el('p', {}, 'Light has to travel to our eyes so that we can see. Tap the objects in the order the light moves.'),
    el('div', { class: 'note' }, 'The arrows are rays: the lines we draw to show the path of light.'),
    tabs, question, stageBox, fb, el('div', { class: 'row lightpath-btns', style: { marginBottom: '16px' } }, undoBtn, checkBtn, clearBtn), tasks.el,
  );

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
      msg = { text: 'Correct. Light travels in a straight line along each ray. Each object has a role in the path.', ok: true };
      freshPills = true;
      render();
      const last = stageBox.querySelector(`[data-id="${seq[seq.length - 1]}"]`);
      // Light arriving at the receiver: a flat flash of yellow rays (light effect, inside the scene).
      if (last) burstOn(last, { count: 24, spread: 90 });
      return;
    } else msg = { text: sc.feedback(seq), ok: false };
    render();
  }

  function render() {
    const sc = SCENES[cur], seq = seqs[cur], done = checked[cur];
    tabBtns.forEach((b, i) => { b.classList.toggle('on', i === cur); b.classList.toggle('ok', solved[i]); b.setAttribute('aria-selected', String(i === cur)); });
    question.textContent = sc.question;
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
    if (sc.id === 'moon') svg.append(nightBackground(W, H, pos(byId.get('sun')!), pos(byId.get('moon')!)));
    else svg.append(roomBackground(W, H, pos(byId.get('lamp')!), pos(byId.get('book')!)));

    // Rays.
    const rays = s('g', { style: 'mix-blend-mode:screen' });
    const segs: [number, number, number, number][] = [];
    const badgeOpts: { a: [number, number]; b: [number, number]; i: number; anim: boolean }[] = [];
    const over = s('g');
    for (let i = 1; i < seq.length; i++) {
      const a = byId.get(seq[i - 1])!, b = byId.get(seq[i])!;
      const [ax, ay] = pos(a), [bx, by] = pos(b);
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const r0 = 46, r1 = 52;
      const x1 = ax + ux * r0, y1 = ay + uy * r0, x2 = bx - ux * r1, y2 = by - uy * r1;
      const len = Math.hypot(x2 - x1, y2 - y1);
      segs.push([x1, y1, x2, y2]);
      const anim = i === fresh && !reducedMotion();
      const drawAttrs = (extra: Record<string, string | number>) => anim ? { ...extra, class: 'lightpath-draw', style: `--len:${len.toFixed(1)};stroke-dasharray:${len.toFixed(1)}` } : extra;
      rays.append(
        s('line', drawAttrs({ x1, y1, x2, y2, stroke: '#ffcf5a', 'stroke-width': 22, opacity: 0.5, filter: 'url(#lp-blur)', 'stroke-linecap': 'round' })),
        s('line', drawAttrs({ x1, y1, x2, y2, stroke: '#ffe08a', 'stroke-width': 7, opacity: 0.8, filter: 'url(#lp-blur2)', 'stroke-linecap': 'round' })),
        s('line', drawAttrs({ x1, y1, x2, y2, stroke: '#fffbe6', 'stroke-width': 2.6, 'stroke-linecap': 'round' })),
      );
      const pulse = s('line', { x1, y1, x2, y2, stroke: '#ffffff', 'stroke-width': 5, 'stroke-dasharray': '2 46', class: 'lightpath-pulse' + (anim ? ' lightpath-fade' : ''), 'stroke-linecap': 'round', filter: 'url(#lp-blur2)' });
      rays.append(pulse);
      const hx = x2, hy = y2, px = -uy, py = ux;
      const head = s('polygon', { points: `${hx + ux * 4},${hy + uy * 4} ${hx - ux * 18 + px * 10},${hy - uy * 18 + py * 10} ${hx - ux * 18 - px * 10},${hy - uy * 18 - py * 10}`, fill: '#ffcf33', stroke: '#0b0c10', 'stroke-width': 2, 'stroke-linejoin': 'miter' });
      if (anim) head.setAttribute('class', 'lightpath-fade');
      over.append(head);
      const cx0 = (x1 + x2) / 2, cy0 = (y1 + y2) / 2;
      badgeOpts.push({ a: [cx0 + px * 18, cy0 + py * 18], b: [cx0 - px * 18, cy0 - py * 18], i, anim });
    }

    // Objects.
    const labelRects: Rect[] = [];
    const objLayer = s('g');
    for (const o of sc.objs) {
      const [x, y] = pos(o);
      const idx = seq.indexOf(o.id);
      const g = s('g', { class: 'lightpath-obj' + (idx >= 0 ? ' sel' : ''), transform: `translate(${x},${y})`, role: 'button', tabindex: 0, 'data-id': o.id, 'aria-label': o.label + (idx >= 0 ? ', chosen' : '') });
      const toSun: [number, number] = (() => { const sn = byId.get('sun'); if (!sn) return [-1, 0]; const [sx, sy] = pos(sn); const d = Math.hypot(sx - x, sy - y) || 1; return [(sx - x) / d, (sy - y) / d]; })();
      const bodyG = s('g', { class: 'body' }); bodyG.append(icon(o.kind, lit, y, toSun));
      // Selection: square crop-mark brackets (yellow). Not chosen yet: a thin static dashed square.
      const B = 50, k = 14, brackets = `M${-B} ${-B + k}V${-B}H${-B + k} M${B - k} ${-B}H${B}V${-B + k} M${B} ${B - k}V${B}H${B - k} M${-B + k} ${B}H${-B}V${B - k}`;
      g.append(s('rect', { x: -B, y: -B, width: 2 * B, height: 2 * B, class: 'halo' }), bodyG, s('path', { d: brackets, class: 'ring' }));
      if (idx < 0 && !done) g.append(s('rect', { x: -B, y: -B, width: 2 * B, height: 2 * B, fill: 'none', stroke: '#55586a', 'stroke-width': 1.5, 'stroke-dasharray': '4 6' }));
      const ly = o.kind === 'wall' ? 50 : o.kind === 'earth' ? 66 : 64;
      const lsize = fs(13);
      const lw = o.label.length * lsize * 0.6 + 14, lh = lsize + 10;
      // Name tag: square black tag, light border, mono uppercase text.
      g.append(s('rect', { x: -lw / 2, y: ly - lsize - 2, width: lw, height: lh, fill: '#0b0c10', stroke: '#f2efe6', 'stroke-width': 2 }),
        s('text', { y: ly + 1, 'text-anchor': 'middle', fill: '#f2efe6', 'font-family': 'SpaceMono, monospace', 'font-size': lsize, 'font-weight': 700 }, o.label.toUpperCase()));
      labelRects.push({ x: x - lw / 2, y: y + ly - lsize - 2, w: lw, h: lh });
      g.addEventListener('click', () => tap(o.id));
      g.addEventListener('keydown', (e: Event) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); tap(o.id); } });
      objLayer.append(g);
    }
    svg.append(rays, objLayer, over);

    // "Not to scale" in the corner, at least 12 px on screen.
    const nsSize = fs(12, 12.5);
    const nsW = nsSize * 0.6 * 13 + 10;
    // Bottom right on wide screens; bottom left on phones, where the eye's name tag sits at the bottom right.
    const nsX = narrow ? 4 : W - 4 - nsW;
    const nsRect: Rect = { x: nsX, y: H - 10 - nsSize, w: nsW, h: nsSize + 8 };
    svg.append(s('rect', { x: nsX, y: H - 10 - nsSize, width: nsW, height: nsSize + 8, fill: '#0b0c10' }),
      s('text', { x: nsX + 5, y: H - 9, 'text-anchor': 'start', fill: '#a9a595', 'font-family': 'SpaceMono, monospace', 'font-size': nsSize }, 'Not to scale.'));

    // Role pills: placed where they do not cover rays, other objects, labels or other pills.
    const placed: Rect[] = [];
    if (done) {
      const pills = s('g');
      const ps = fs(narrow ? 13 : 11.5, 12.5);
      for (const o of sc.objs) {
        if (!o.role || !seq.includes(o.id)) continue;
        const [x, y] = pos(o);
        let lines = [o.role];
        if (o.role.length * ps * 0.6 + 20 > W * 0.62) {
          const cut = o.role.includes(': ') ? o.role.indexOf(': ') + 1 : o.role.includes(' (') ? o.role.indexOf(' (') : o.role.includes(' / ') ? o.role.indexOf(' / ') + 2 : o.role.lastIndexOf(' ', Math.ceil(o.role.length / 2) + 2);
          lines = [o.role.slice(0, cut).trim(), o.role.slice(cut).trim()];
        }
        const pw = Math.max(...lines.map(t => t.length)) * ps * 0.6 + 20;
        const ph = lines.length * ps * 1.25 + 12;
        const ly = o.kind === 'wall' ? 50 : o.kind === 'earth' ? 66 : 64;
        const cands: [number, number][] = [
          [x - pw / 2, y + ly + 8], [x - pw / 2, y - 56 - ph], [x + 54, y - ph / 2], [x - 54 - pw, y - ph / 2],
          [x + 16, y + ly + 8], [x - 16 - pw, y + ly + 8], [6, y + ly + 8], [W - 6 - pw, y + ly + 8], [x - pw / 2, y + ly + 40], [x - pw / 2, y - 90 - ph],
        ];
        let best: Rect | null = null, bestScore = Infinity;
        cands.forEach(([cx, cy], ci) => {
          const r: Rect = { x: Math.max(6, Math.min(W - 6 - pw, cx)), y: Math.max(6, Math.min(H - 10 - ph - nsSize, cy)), w: pw, h: ph };
          let score = ci * 0.6 + (Math.abs(r.x - cx) + Math.abs(r.y - cy)) * 0.02;
          for (const [x1, y1, x2, y2] of segs) {
            const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 4);
            for (let k = 0; k <= n; k++) if (hitsRect(r, x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n, 6)) score += 3;
          }
          for (const q of sc.objs) { const [qx, qy] = pos(q); if (circleHitsRect(r, qx, qy, 44)) score += 40; }
          for (const lr of labelRects) if (rectsOverlap(r, lr)) score += 50;
          for (const pr of placed) if (rectsOverlap(r, { x: pr.x - 4, y: pr.y - 4, w: pr.w + 8, h: pr.h + 8 })) score += 200;
          if (rectsOverlap(r, nsRect)) score += 80;
          if (score < bestScore) { bestScore = score; best = r; }
        });
        const r = best!; placed.push(r);
        // Role tags: solid colour blocks with ink text (yellow = source, blue = receiver, paper = passes light on).
        const col = o.role === ROLE_REC ? '#7fd4ff' : o.role === ROLE_SRC ? '#ffcf33' : '#f2efe6';
        const pg = s('g', { class: freshPills ? 'lightpath-pill' : '' });
        // Leader line from the pill to the object when the pill sits away from it.
        const nx = Math.max(r.x, Math.min(x, r.x + r.w)), ny = Math.max(r.y, Math.min(y, r.y + r.h));
        const d = Math.hypot(nx - x, ny - y);
        if (d > ly + 26) {
          const ex = x + (nx - x) / d * 50, ey = y + (ny - y) / d * 50;
          pg.append(s('line', { x1: nx, y1: ny, x2: ex, y2: ey, stroke: col, 'stroke-width': 2, 'stroke-dasharray': '4 3' }), s('rect', { x: ex - 3.5, y: ey - 3.5, width: 7, height: 7, fill: col }));
        }
        pg.append(s('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: col, stroke: '#0b0c10', 'stroke-width': 2 }));
        lines.forEach((t, li) => pg.append(s('text', { x: r.x + r.w / 2, y: r.y + r.h / 2 + ps * 0.36 + (li - (lines.length - 1) / 2) * ps * 1.25, 'text-anchor': 'middle', fill: '#14110f', 'font-family': 'SpaceMono, monospace', 'font-size': ps, 'font-weight': 700 }, t.toUpperCase())));
        pills.append(pg);
      }
      svg.append(pills);
    }
    // Ray number badges sit beside the middle of each ray, on the side that is free of pills and objects.
    for (const bo of badgeOpts) {
      const bad = ([bx, by]: [number, number]) => placed.filter(r => circleHitsRect(r, bx, by, 17)).length * 10 + labelRects.filter(r => circleHitsRect(r, bx, by, 15)).length * 4 +
        sc.objs.filter(q => { const [qx, qy] = pos(q); return Math.hypot(qx - bx, qy - by) < 58; }).length * 3 + (bx < 14 || bx > W - 14 || by < 14 || by > H - 14 ? 5 : 0);
      const [mx, my] = bad(bo.b) < bad(bo.a) ? bo.b : bo.a;
      over.append(s('g', bo.anim ? { class: 'lightpath-fade' } : {},
        s('rect', { x: mx - 13, y: my - 13, width: 26, height: 26, fill: '#ffcf33', stroke: '#0b0c10', 'stroke-width': 2 }),
        s('text', { x: mx, y: my + fs(14) * 0.36, 'text-anchor': 'middle', fill: '#14110f', 'font-family': 'SpaceMono, monospace', 'font-size': fs(14), 'font-weight': 700 }, String(bo.i))));
    }

    stageBox.replaceChildren(svg);
    fresh = -1; freshPills = false;
    fb.className = 'lightpath-fb' + (msg ? (msg.ok ? ' good' : ' bad') : '');
    const ico = msg ? el('span', { class: 'ico', html: msg.ok ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>' }) : null;
    fb.replaceChildren(...(msg ? [ico!, el('div', {}, el('b', {}, msg.ok ? 'Well done. ' : 'Not yet. '), msg.text.replace(/^Not yet\. /, ''))] : [el('div', {}, seq.length ? `Step ${seq.length + 1}: tap the next object, or press Check.` : 'Step 1: tap the object where the light starts.')]));
    undoBtn.disabled = done || !seq.length; checkBtn.disabled = done; clearBtn.style.display = done || seq.length ? '' : 'none';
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
