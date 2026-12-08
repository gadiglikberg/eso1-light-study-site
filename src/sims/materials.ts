import type { SimMount } from '../types';
import { el, stage2d, choice, taskList, sorter, shuffle, addStyle } from '../ui';
import { reflect, v, norm, clamp } from '../physics';
import {
  MONO, DISPLAY, TEXT, YELLOW, animLoop, layer, bloom, glowPath, pill, smallNote, drawWall, drawTable, vignette, contactShadow, drawRod, drawBase,
  drawLaser, drawTorch, drawDeviceStand, Sparks, celebrating, ease, easeOut, reducedMotion, rng,
} from './lab-art';

type Kind = 'transparent' | 'translucent' | 'opaque' | 'reflector';
type Card = { kind: Kind; name: string; label: string };
type Light = 'laser' | 'torch';

const CARDS: Record<Kind, Card> = {
  transparent: { kind: 'transparent', name: 'Clear plastic', label: 'Transparent' },
  translucent: { kind: 'translucent', name: 'Tracing paper', label: 'Semi-transparent' },
  opaque: { kind: 'opaque', name: 'Thick cardboard', label: 'Opaque' },
  reflector: { kind: 'reflector', name: 'Mirror card', label: 'Reflector' },
};
const DEFS: Record<Kind, string> = {
  transparent: 'Transparent: lets light pass through easily.',
  translucent: 'Semi-transparent (translucent): lets part of the light pass through.',
  opaque: 'Opaque: does not let light pass through.',
  reflector: 'Reflector (mirror): light does not pass through. It changes direction and goes back.',
};
const TILT = 16; // degrees; every card sits at the same slight tilt so none looks different
const K = { x: -0.45, y: -0.3 }; // screen shift for one unit of depth into the room (we look from the front left)

// Small icons for the category buttons (no text inside, so button text stays the same).
const ICONS: Record<string, string> = {
  Transparent: '<rect x="12" y="2" width="4" height="16" fill="#0b0c10" stroke="#7fd4ff" stroke-width="1.5"/><path d="M2 10h22" stroke="#ff6f61" stroke-width="2"/><path d="M21 6.5l4 3.5-4 3.5" fill="none" stroke="#ff6f61" stroke-width="2" stroke-linejoin="miter"/>',
  'Semi-transparent': '<rect x="12" y="2" width="4" height="16" fill="#ece8dc"/><path d="M2 10h10" stroke="#ff6f61" stroke-width="2"/><path d="M16 10h8M16 6l7-3M16 14l7 3" stroke="#ff6f61" stroke-opacity=".45" stroke-width="1.6"/>',
  Opaque: '<rect x="12" y="2" width="5" height="16" fill="#8a5a30" stroke="#0b0c10" stroke-width="1"/><path d="M2 10h10" stroke="#ff6f61" stroke-width="2"/><rect x="10" y="8" width="4" height="4" fill="#ffcf33"/>',
  Reflector: '<rect x="15" y="2" width="3.5" height="16" fill="#d6d4cc"/><path d="M2 6.5l13 3.5" stroke="#ff6f61" stroke-width="2"/><path d="M15 10L3 15" stroke="#ff6f61" stroke-width="2"/><path d="M6.5 11.2L3 15l5 .8" fill="none" stroke="#ff6f61" stroke-width="1.8" stroke-linejoin="miter"/>',
};
const icon = (k: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 28 20'); s.setAttribute('width', '28'); s.setAttribute('height', '20'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[k] || ''; return s; };

type Seg = { ax: number; ay: number; bx: number; by: number; alpha: number; d0: number; len: number; diffuse?: boolean };

export const mount: SimMount = (root, ctx) => {
  addStyle('materials', `
    .materials-defs{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));margin:10px 0}
    .materials-defs div{background:var(--panel);border:2px solid #55586a;padding:10px 12px;display:flex;gap:12px;align-items:flex-start}
    .materials-defs b{display:block;color:var(--accent);margin-bottom:2px;font-family:var(--mono);font-size:.8rem;text-transform:uppercase;letter-spacing:.06em}
    .materials-meter{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:12px 0}
    .materials-meter .bar{width:min(260px,100%);height:18px;margin:0;border:2px solid #55586a;background:#000;
      background-image:repeating-linear-gradient(90deg,transparent 0 calc(25% - 2px),#3b3d47 calc(25% - 2px) 25%)}
    .materials-meter .bar>i{transition:width .16s steps(4,end)}
    .materials-seen{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px}
    .materials-seen span{font-family:var(--mono);font-size:.78rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;border:2px solid #3b3d47;
      padding:4px 10px 4px 8px;color:var(--muted);display:inline-flex;gap:8px;align-items:center;background:#000}
    .materials-seen span::before{content:"";width:9px;height:13px;background:#1d2029;border:2px solid #55586a}
    .materials-seen span.on{color:var(--ink);border-color:var(--good)}
    .materials-seen span.on::before{background:var(--good);border-color:var(--good)}
    .materials-seen span.on::after{content:"\\2713";color:var(--good);font-weight:700}
    .materials-ctrls button{min-height:44px}
    .materials-fire{min-width:190px;position:relative}
    .materials-fire.idle::before{content:"";display:inline-block;width:10px;height:10px;margin-right:8px;background:#e63b2e;border:2px solid #14110f;vertical-align:-1px}
    .materials-fire:active{transform:translateY(2px)}
    .materials-sort .item{border-top:0;margin:8px 0;padding:10px 12px;background:var(--panel);border:2px solid #3b3d47;border-left-width:8px}
    .materials-sort .item .name{display:inline-flex;align-items:center;gap:10px;font-family:var(--mono);font-weight:700;font-size:.92rem;text-transform:uppercase;letter-spacing:.06em}
    .materials-sort .item button{display:inline-flex;gap:6px;align-items:center;min-height:44px}
    .materials-sort .item button svg{flex:none}
    .materials-sort .item.ok{border-color:var(--good);animation:materials-ok .14s ease-out}
    .materials-sort .item.no{border-color:var(--bad);animation:materials-no .24s steps(6,end)}
    @keyframes materials-ok{0%{transform:translateX(4px)}100%{transform:none}}
    @keyframes materials-no{0%,100%{transform:none}20%{transform:translateX(-6px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}
    .materials-badge{width:26px;height:36px;display:inline-grid;place-items:center;font-family:var(--mono);font-weight:700;font-size:.95rem;color:#ffcf33;
      background:#1d2029;border:2px solid #55586a;box-shadow:3px 3px 0 #000;flex:none}
    .materials-badge.k-transparent{background:#0b0c10;border-color:#7fd4ff;color:#7fd4ff}
    .materials-badge.k-translucent{background:#ece8dc;border-color:#14110f;color:#14110f}
    .materials-badge.k-opaque{background:#8a5a30;border-color:#14110f;color:#fff3e2}
    .materials-badge.k-reflector{background:#d6d4cc;border-color:#14110f;color:#14110f;
      background-image:linear-gradient(135deg,transparent 0 40%,#fffdf7 40% 52%,transparent 52%)}
    @media (prefers-reduced-motion: reduce){.materials-sort .item.ok,.materials-sort .item.no{animation:none}}
  `);
  const order = shuffle<Kind>(['transparent', 'translucent', 'opaque', 'reflector']);
  let sel = -1; // -1 = no card
  let light: Light = 'laser';
  let revealed = false;
  const fired = new Set<number>();
  let showing = false;
  let t0 = 0, firing = false, finishTimer = 0, tNow = 0;
  let swapAt = -10, revealAt = -10, flashAt = -10;
  const sparks = new Sparks();
  const reduced = reducedMotion();

  const TASKS = [
    { id: 'materials-tested', label: 'Fire the light at all four cards.' },
    { id: 'materials-classified', label: 'Classify all four cards correctly.' },
  ];
  const tasks = taskList(ctx, TASKS);

  const st = stage2d(root, root.clientWidth < 560 ? 0.82 : 1.8, 520);
  root.insertBefore(st.wrap, null);
  const { canvas, ctx: g } = st;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A light aimed at a card, with a wall behind it.');

  const complete = celebrating(tasks, TASKS, ctx, () => st.wrap, id => {
    const G = geom();
    if (id === 'materials-tested') sparks.burst(G.wx, G.y0, light === 'laser' ? '255,120,100' : '255,224,138', 40, 150);
    else sparks.burst(G.cx, G.y0, '95,227,154', 60, 190);
  });

  const R0 = rng(11);
  const haze = Array.from({ length: 170 }, () => ({ x: R0(), y: R0(), r: 0.5 + R0() * 1.4, a: 0.04 + R0() * 0.1, vx: (R0() - 0.5) * 0.012, vy: (R0() - 0.5) * 0.008, ph: R0() * 6.28 }));

  const geom = () => {
    const W = st.w, H = st.h, narrow = W < 520;
    const yT = H * 0.8, Dz = H * 0.2;
    const yBack = yT + K.y * Dz, yFront = yT - K.y * Dz;
    const y0 = H * (narrow ? 0.5 : 0.46);
    const L = clamp(W * 0.15, 78, 160);
    const lx = W * 0.04 + L;
    const cx = W * (narrow ? 0.53 : 0.5);
    const clen = H * (narrow ? 0.36 : 0.42), cw = H * (narrow ? 0.26 : 0.32);
    const wx = W * (narrow ? 0.87 : 0.88);
    const corner = wx + K.x * Dz, front = wx - K.x * Dz;
    return { W, H, narrow, yT, Dz, yBack, yFront, y0, L, lx, cx, clen, cw, wx, corner, front };
  };
  type Geo = ReturnType<typeof geom>;

  // ----- static room, cached per size -----
  let bg: HTMLCanvasElement | null = null, bgKey = '';
  function backdrop(G: Geo) {
    const key = `${G.W}x${G.H}`;
    if (bg && bgKey === key) return bg;
    bgKey = key;
    bg = layer(G.W, G.H, c => {
      const { W, H, yBack, yFront, corner, front } = G;
      drawWall(c, 0, 0, corner, yBack + 2, 5);
      // shelf with glassware on the back wall
      const sy = H * 0.17, sx0 = W * 0.05, sx1 = W * (G.narrow ? 0.32 : 0.3);
      c.fillStyle = '#000'; c.fillRect(sx0 + 4, sy + 5, sx1 - sx0 - 4, 5);
      c.fillStyle = '#2e2f35'; c.fillRect(sx0, sy, sx1 - sx0, 5); c.fillStyle = 'rgba(242,239,230,.3)'; c.fillRect(sx0, sy, sx1 - sx0, 1);
      const glass = (x: number, w: number, h: number, flask: boolean) => {
        c.save(); c.strokeStyle = 'rgba(214,212,204,.5)'; c.lineWidth = 1.5; c.fillStyle = 'rgba(214,212,204,.05)';
        c.beginPath();
        if (flask) { c.moveTo(x - w * 0.18, sy - h); c.lineTo(x - w * 0.18, sy - h * 0.6); c.lineTo(x - w / 2, sy); c.lineTo(x + w / 2, sy); c.lineTo(x + w * 0.18, sy - h * 0.6); c.lineTo(x + w * 0.18, sy - h); }
        else { c.moveTo(x - w / 2, sy - h); c.lineTo(x - w / 2, sy); c.lineTo(x + w / 2, sy); c.lineTo(x + w / 2, sy - h); }
        c.fill(); c.stroke();
        c.fillStyle = 'rgba(127,212,255,.16)'; c.fillRect(x - w / 2 + 2, sy - h * 0.35, w - 4, h * 0.35 - 1);
        c.strokeStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(x - w / 2 + 3, sy - h + 3); c.lineTo(x - w / 2 + 3, sy - 4); c.stroke();
        c.restore();
      };
      const u = (sx1 - sx0) / 4;
      glass(sx0 + u * 0.7, u * 0.55, H * 0.09, false); glass(sx0 + u * 1.75, u * 0.75, H * 0.1, true); glass(sx0 + u * 2.8, u * 0.45, H * 0.065, false); glass(sx0 + u * 3.5, u * 0.4, H * 0.08, false);
      // room corner shading
      const cg = c.createLinearGradient(corner - 40, 0, corner, 0); cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(1, 'rgba(0,0,0,.35)');
      c.fillStyle = cg; c.fillRect(corner - 40, 0, 40, yBack);
      // side wall (the wall the light lands on), seen at an angle
      c.save(); c.beginPath(); c.moveTo(corner, -2); c.lineTo(front, -2); c.lineTo(front, yFront); c.lineTo(corner, yBack); c.closePath(); c.clip();
      drawWall(c, corner, 0, front - corner, yFront, 9, '#1c1d22', '#25262c');
      const sg = c.createLinearGradient(corner, 0, front, 0); sg.addColorStop(0, 'rgba(0,0,0,.25)'); sg.addColorStop(1, 'rgba(255,255,255,.03)');
      c.fillStyle = sg; c.fillRect(corner, 0, front - corner, yFront);
      c.restore();
      // skirting where the wall meets the bench
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 4; c.beginPath(); c.moveTo(corner, yBack - 1); c.lineTo(front, yFront - 1); c.stroke();
      // end of the wall, facing us
      c.fillStyle = '#0e0f12'; c.fillRect(front, 0, W - front, H);
      c.fillStyle = '#55586a'; c.fillRect(front, 0, 2, H);
      // bench
      c.save(); c.beginPath(); c.moveTo(0, yBack); c.lineTo(corner, yBack); c.lineTo(front, yFront); c.lineTo(front, H); c.lineTo(0, H); c.closePath(); c.clip();
      drawTable(c, 0, front, yBack, yFront, H, 4);
      c.restore();
      vignette(c, W, H, 0.5);
    });
    return bg;
  }

  function build(): { segs: Seg[]; total: number; cardHit: number; wallHit: number; wallStr: number } {
    const { y0, lx, cx, wx, L } = geom();
    const kind = sel < 0 ? null : order[sel];
    const segs: Seg[] = [];
    const add = (ax: number, ay: number, bx: number, by: number, alpha: number, diffuse = false) => {
      const len = Math.hypot(bx - ax, by - ay);
      const d0 = segs.length ? segs[segs.length - 1].d0 + segs[segs.length - 1].len : 0;
      segs.push({ ax, ay, bx, by, alpha, d0, len, diffuse });
    };
    let cardHit = -1, wallHit = -1, wallStr = 0;
    const sx = lx + (light === 'torch' ? 0 : 1);
    void L;
    if (!kind) { add(sx, y0, wx, y0, 1); wallHit = segs[0].len; wallStr = 1; }
    else {
      add(sx, y0, cx, y0, 1); cardHit = segs[0].len;
      if (kind === 'transparent') { add(cx, y0, wx, y0, 0.92); wallHit = cardHit + segs[1].len; wallStr = 0.92; }
      else if (kind === 'translucent') { add(cx, y0, wx, y0, 0.3, true); wallHit = cardHit + segs[1].len; wallStr = 0.32; }
      else if (kind === 'reflector') {
        const tr = TILT * Math.PI / 180;
        const n = v(-Math.cos(tr), -Math.sin(tr));
        const r = norm(reflect(v(1, 0), n));
        // run the reflected beam until it leaves the picture
        const tt = Math.min(r.x < 0 ? (cx + 40) / -r.x : 1e9, r.y < 0 ? (y0 + 40) / -r.y : 1e9);
        add(cx, y0, cx + r.x * tt, y0 + r.y * tt, 0.85);
      }
    }
    const total = segs.length ? segs[segs.length - 1].d0 + segs[segs.length - 1].len : 0;
    return { segs, total, cardHit, wallHit, wallStr };
  }

  // Torch beam is wide and spreads from the lens; laser is a thin line.
  const lensHalf = () => geom().L * 0.2;
  const widthAt = (d: number) => light === 'torch' ? 2 * lensHalf() + d * 0.16 : 3;

  function cone(ax: number, ay: number, ex: number, ey: number, wa: number, wb: number, rgb: string, alpha: number) {
    const len = Math.hypot(ex - ax, ey - ay) || 1, ux = (ex - ax) / len, uy = (ey - ay) / len, px = -uy, py = ux;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const k = 1.35 - i * 0.105, a = 0.026;
      g.beginPath();
      g.moveTo(ax + px * wa * k / 2, ay + py * wa * k / 2); g.lineTo(ex + px * wb * k / 2, ey + py * wb * k / 2);
      g.lineTo(ex - px * wb * k / 2, ey - py * wb * k / 2); g.lineTo(ax - px * wa * k / 2, ay - py * wa * k / 2); g.closePath();
      g.fillStyle = `rgba(${rgb},${a * alpha})`; g.fill();
    }
    g.restore();
  }

  function drawBeamSeg(s: Seg, upto: number) {
    const reach = Math.max(0, Math.min(upto - s.d0, s.len));
    if (reach <= 0) return;
    const ux = (s.bx - s.ax) / s.len, uy = (s.by - s.ay) / s.len;
    const ex = s.ax + ux * reach, ey = s.ay + uy * reach;
    const laser = light === 'laser', rgb = laser ? '255,59,59' : '255,224,138';
    if (s.diffuse) {
      // tracing paper scatters the light: a wide, dim fan of light, with a weak core
      const spread = 0.6 * reach;
      const G = geom();
      g.save(); g.globalCompositeOperation = 'lighter';
      g.beginPath(); g.rect(0, 0, G.wx, G.yT); g.clip();
      const fan = g.createRadialGradient(s.ax, s.ay, 0, s.ax, s.ay, Math.max(1, reach * 1.05));
      const fc = laser ? '255,90,80' : '255,230,170';
      fan.addColorStop(0, `rgba(${fc},0.32)`); fan.addColorStop(0.35, `rgba(${fc},0.12)`); fan.addColorStop(1, `rgba(${fc},0.03)`);
      g.fillStyle = fan;
      g.beginPath(); g.moveTo(s.ax, s.ay - 4); g.quadraticCurveTo(s.ax + reach * 0.5, s.ay - spread * 0.55, ex, ey - spread);
      g.lineTo(ex, ey + spread); g.quadraticCurveTo(s.ax + reach * 0.5, s.ay + spread * 0.55, s.ax, s.ay + 4); g.closePath(); g.fill();
      g.restore();
      if (laser) glowPath(g, [{ x: s.ax, y: s.ay }, { x: ex, y: ey }], rgb, 0.8, 0.28);
      else cone(s.ax, s.ay, ex, ey, widthAt(s.d0) * 0.6, widthAt(s.d0 + reach) * 0.9, rgb, 0.3);
      return;
    }
    if (laser) glowPath(g, [{ x: s.ax, y: s.ay }, { x: ex, y: ey }], rgb, 1, Math.min(1, s.alpha + 0.08));
    else cone(s.ax, s.ay, ex, ey, widthAt(s.d0), widthAt(s.d0 + reach), rgb, s.alpha * 1.6);
    // bright head while the light is still travelling
    if (reach < s.len && firing) bloom(g, ex, ey, laser ? 18 : widthAt(s.d0 + reach) * 0.7, laser ? '255,140,120' : '255,236,180', 0.8);
  }

  // card geometry: s runs up the card, z runs into the room
  function cardPt(G: Geo, s: number, z: number, dy = 0) {
    const tr = TILT * Math.PI / 180;
    return { x: G.cx + Math.sin(tr) * s + K.x * z, y: G.y0 - Math.cos(tr) * s + K.y * z + dy };
  }

  function cardPath(G: Geo, squash: number, dy: number) {
    const hs = G.clen / 2, hz = G.cw / 2 * squash;
    const a = cardPt(G, -hs, -hz, dy), b = cardPt(G, hs, -hz, dy), c = cardPt(G, hs, hz, dy), d = cardPt(G, -hs, hz, dy);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath();
    return [a, b, c, d];
  }

  /** Put the drawing into the card's own plane: x along the card width (towards us), y down the card. */
  function inCardPlane(G: Geo, squash: number, dy: number) {
    const tr = TILT * Math.PI / 180;
    const o = cardPt(G, 0, 0, dy);
    g.transform(-K.x * squash, -K.y * squash, -Math.sin(tr), Math.cos(tr), o.x, o.y);
  }

  function drawCard(G: Geo, kind: Kind, idx: number, known: boolean, squash: number, dy: number, alpha: number) {
    const hs = G.clen / 2, hz = G.cw / 2;
    g.save(); g.globalAlpha = alpha;
    // soft shadow of the card on the back wall / bench
    g.save(); g.translate(6, 10); cardPath(G, squash, dy); g.fillStyle = 'rgba(0,0,0,.28)'; g.fill(); g.restore();
    const pts = cardPath(G, squash, dy);
    g.save(); g.clip();
    g.save(); inCardPlane(G, squash, dy);
    const lgr = (stops: [number, string][]) => { const gr = g.createLinearGradient(-hz, -hs, hz, hs); stops.forEach(([o, s]) => gr.addColorStop(o, s)); return gr; };
    if (!known) {
      // mystery card: printed card back, flat charcoal with hatching, a ruled frame and a big number
      g.fillStyle = '#2a2b31'; g.fillRect(-hz, -hs, 2 * hz, 2 * hs);
      g.strokeStyle = 'rgba(242,239,230,.07)'; g.lineWidth = 2;
      for (let k = -hs * 2; k < hs * 2; k += 8) { g.beginPath(); g.moveTo(-hz, k); g.lineTo(hz, k + hz * 1.2); g.stroke(); }
      g.strokeStyle = '#d6d4cc'; g.lineWidth = 2; g.strokeRect(-hz + 6, -hs + 6, 2 * hz - 12, 2 * hs - 12);
      const nb = Math.min(hz * 1.2, G.clen * 0.42);
      g.fillStyle = YELLOW; g.fillRect(-nb / 2, -nb / 2, nb, nb); g.strokeStyle = '#0b0c10'; g.lineWidth = 2; g.strokeRect(-nb / 2, -nb / 2, nb, nb);
      g.fillStyle = '#14110f'; g.font = `800 ${Math.round(nb * 0.78)}px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(idx + 1), 0, nb * 0.04);
    } else if (kind === 'transparent') {
      g.fillStyle = lgr([[0, 'rgba(170,220,255,.22)'], [0.5, 'rgba(120,180,240,.08)'], [1, 'rgba(170,220,255,.18)']]); g.fillRect(-hz, -hs, 2 * hz, 2 * hs);
      g.fillStyle = 'rgba(255,255,255,.16)';
      g.beginPath(); g.moveTo(-hz, -hs * 0.2); g.lineTo(-hz * 0.2, -hs); g.lineTo(hz * 0.2, -hs); g.lineTo(-hz, hs * 0.2); g.fill();
      g.beginPath(); g.moveTo(-hz * 0.3, hs); g.lineTo(hz, hs * 0.25); g.lineTo(hz, hs * 0.4); g.lineTo(-hz * 0.05, hs); g.fill();
    } else if (kind === 'translucent') {
      g.fillStyle = lgr([[0, 'rgba(245,244,236,.78)'], [1, 'rgba(210,208,196,.7)']]); g.fillRect(-hz, -hs, 2 * hz, 2 * hs);
      const r = rng(idx + 3); g.strokeStyle = 'rgba(160,150,130,.18)'; g.lineWidth = 0.8;
      for (let i = 0; i < 40; i++) { const x = -hz + r() * 2 * hz, y = -hs + r() * 2 * hs; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 14, y + (r() - 0.5) * 14); g.stroke(); }
    } else if (kind === 'opaque') {
      g.fillStyle = lgr([[0, '#b07a44'], [0.6, '#8a5a30'], [1, '#6b4422']]); g.fillRect(-hz, -hs, 2 * hz, 2 * hs);
      g.strokeStyle = 'rgba(60,35,15,.35)'; g.lineWidth = 1.2;
      for (let y = -hs; y < hs; y += 6) { g.beginPath(); g.moveTo(-hz, y); g.lineTo(hz, y); g.stroke(); }
      const r = rng(idx + 9); g.fillStyle = 'rgba(255,230,190,.08)';
      for (let i = 0; i < 30; i++) g.fillRect(-hz + r() * 2 * hz, -hs + r() * 2 * hs, 2, 2);
    } else {
      g.fillStyle = lgr([[0, '#9a9993'], [0.3, '#fbfaf5'], [0.45, '#b9b8b1'], [0.7, '#f2f0e8'], [1, '#8a8984']]); g.fillRect(-hz, -hs, 2 * hz, 2 * hs);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(-hz, -hs * 0.5); g.lineTo(-hz * 0.4, -hs); g.lineTo(-hz * 0.1, -hs); g.lineTo(-hz, -hs * 0.2); g.fill();
    }
    if (known) {
      // number sticker in the corner
      g.fillStyle = YELLOW; g.fillRect(-hz + 6, -hs + 6, 22, 22); g.strokeStyle = '#0b0c10'; g.lineWidth = 2; g.strokeRect(-hz + 6, -hs + 6, 22, 22);
      g.fillStyle = '#14110f'; g.font = `700 14px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(idx + 1), -hz + 17, -hs + 18);
    }
    g.restore(); g.restore();
    // edges: the near edge is thicker and lit
    g.strokeStyle = known && kind === 'transparent' ? 'rgba(200,235,255,.85)' : known && kind === 'reflector' ? '#ffffff' : '#0b0c10';
    g.lineWidth = 2; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke();
    const edge = known && kind === 'opaque' ? '#5a3a1c' : known && kind === 'translucent' ? '#d8d5c8' : known && kind === 'transparent' ? 'rgba(160,210,255,.6)' : known && kind === 'reflector' ? '#5d5e64' : '#14151a';
    g.strokeStyle = edge; g.lineWidth = 4; g.beginPath(); g.moveTo(pts[0].x, pts[0].y); g.lineTo(pts[1].x, pts[1].y); g.stroke();
    g.restore();
  }

  function drawClamp(G: Geo, holding: boolean, gap: number) {
    const top = cardPt(G, G.clen / 2, 0);
    const zr = G.cw / 2 + 18, ay = top.y - 12;
    const rx = top.x + K.x * zr, ry = ay + K.y * zr;
    const baseY = G.yT + K.y * zr;
    drawBase(g, rx, baseY + 4, Math.max(46, G.W * 0.07), Math.max(14, G.H * 0.035));
    drawRod(g, rx, ry - 26, baseY, Math.max(3, G.W * 0.004));
    // boss head
    g.fillStyle = '#3e3f45'; g.fillRect(rx - 7, ry - 8, 14, 16); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(rx - 7, ry - 8, 14, 16);
    g.fillStyle = '#a3a29c'; g.beginPath(); g.arc(rx + 8, ry, 3, 0, Math.PI * 2); g.fill();
    // arm towards us
    g.strokeStyle = '#000'; g.lineWidth = 6; g.lineCap = 'butt'; g.beginPath(); g.moveTo(rx, ry); g.lineTo(top.x, ay); g.stroke();
    g.strokeStyle = '#b9b8b1'; g.lineWidth = 4; g.beginPath(); g.moveTo(rx, ry); g.lineTo(top.x, ay); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(rx, ry - 1.5); g.lineTo(top.x, ay - 1.5); g.stroke();
    // jaws
    const j = holding ? 0 : gap;
    const jaw = (x: number) => {
      const jg = g.createLinearGradient(x, 0, x + 12, 0); jg.addColorStop(0, '#5d5e64'); jg.addColorStop(0.4, '#a3a29c'); jg.addColorStop(1, '#2e2f35');
      g.fillStyle = jg; g.fillRect(x, ay - 8, 12, 26);
      g.fillStyle = '#14151a'; g.fillRect(x, ay + 12, 12, 6);
      g.strokeStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(x, ay - 8, 12, 26);
    };
    jaw(top.x - 16 - j); jaw(top.x + 4 + j);
    g.strokeStyle = '#d6d4cc'; g.lineWidth = 3; g.beginPath(); g.moveTo(top.x + 16 + j, ay + 2); g.lineTo(top.x + 26 + j, ay + 2); g.stroke();
    g.fillStyle = '#eeece4'; g.beginPath(); g.arc(top.x + 27 + j, ay + 2, 4, 0, Math.PI * 2); g.fill();
  }

  /** Light landing on the wall: an ellipse in the plane of the wall. */
  function wallSpot(G: Geo, r: number, rgb: string, a: number, core = 0) {
    g.save();
    g.beginPath(); g.moveTo(G.corner, -2); g.lineTo(G.front, -2); g.lineTo(G.front, G.yFront); g.lineTo(G.corner, G.yBack); g.closePath(); g.clip();
    g.translate(G.wx, G.y0); g.transform(K.x / 0.54, K.y / 0.54, 0, 1, 0, 0); g.scale(0.62, 1);
    bloom(g, 0, 0, r * 2.2, rgb, a * 0.25);
    bloom(g, 0, 0, r, rgb, a);
    if (core > 0) bloom(g, 0, 0, Math.max(4, r * 0.18), '255,245,240', core);
    g.restore();
  }
  function tablePool(x: number, y: number, rx: number, rgb: string, a: number) {
    g.save(); g.translate(x, y); g.scale(1, 0.22); bloom(g, 0, 0, rx, rgb, a); g.restore();
  }

  function draw() {
    const G = geom(), { W, H, y0, lx, cx, wx, L } = G;
    const b = build();
    g.drawImage(backdrop(G), 0, 0, W, H);
    const kind = sel < 0 ? null : order[sel];
    const laser = light === 'laser', rgb = laser ? '255,59,59' : '255,224,138';
    const shown = firing ? Math.max(0, (tNow - t0) / 1000) * W * (reduced ? 6 : 1.15) : (showing ? 1e9 : -1);
    const on = shown >= 0;

    // dim room light and haze
    if (on) {
      bloom(g, (lx + Math.min(shown + lx, wx)) / 2, y0, W * 0.38, rgb, laser ? 0.05 : 0.09);
      tablePool(lx + W * 0.12, G.yT, W * 0.2, rgb, laser ? 0.05 : 0.16);
    }
    for (const p of haze) {
      const px = p.x * W, py = p.y * G.yFront;
      let a = p.a, col = '214,212,204';
      if (on) {
        const along = px - lx, inBeam = along > 0 && along < Math.min(shown, (b.cardHit >= 0 ? b.cardHit : b.wallHit));
        const half = laser ? 3 : widthAt(along) / 2;
        if (inBeam && Math.abs(py - y0) < half) { a = laser ? 0.9 : 0.55; col = laser ? '255,120,110' : '255,236,170'; }
      }
      g.fillStyle = `rgba(${col},${a * (0.75 + 0.25 * Math.sin(tNow / 700 + p.ph))})`;
      g.beginPath(); g.arc(px, py, p.r, 0, 7); g.fill();
    }

    // light source on its stand
    drawDeviceStand(g, lx - L * 0.45, y0 + (laser ? L * 0.09 : L * 0.11), G.yT, Math.max(18, L * 0.3));
    if (laser) drawLaser(g, lx, y0, 0, L, on, tNow / 1000);
    else drawTorch(g, lx, y0, 0, L * 0.95, on, tNow / 1000);
    if (on && tNow - flashAt < 260) bloom(g, lx, y0, L * 0.9, laser ? '255,90,80' : '255,236,180', 0.5 * (1 - (tNow - flashAt) / 260));

    // clamp stand and card
    const sinceSwap = (tNow - swapAt) / 450, seat = reduced ? 1 : easeOut(sinceSwap);
    const holding = !!kind && seat >= 1;
    drawClamp(G, holding, kind ? 6 * (1 - seat) + 0.0 : 3);
    if (kind) {
      const flip = clamp((tNow - revealAt) / 650, 0, 1);
      const known = revealed && (reduced || flip >= 0.5);
      const squash = revealed && !reduced && flip < 1 ? Math.max(0.04, Math.abs(Math.cos(flip * Math.PI))) : 1;
      drawCard(G, kind, sel, known, squash, -(1 - seat) * H * 0.75, 0.3 + 0.7 * ease(seat * 1.4));
      // clamp jaws in front of the card edge
      const top = cardPt(G, G.clen / 2, 0);
      const jg = g.createLinearGradient(top.x - 16, 0, top.x - 4, 0); jg.addColorStop(0, '#5d5e64'); jg.addColorStop(0.4, '#b9b8b1'); jg.addColorStop(1, '#2e2f35');
      g.fillStyle = jg; g.fillRect(top.x - 16, top.y - 20, 12, 26); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(top.x - 16, top.y - 20, 12, 26);
    }

    // beams
    if (on) {
      for (const sg of b.segs) drawBeamSeg(sg, shown);
      // what happens at the card
      if (b.cardHit >= 0 && shown >= b.cardHit && kind) {
        const since = (shown - b.cardHit) / (W * 1.15);
        const pulse = 1 + 0.06 * Math.sin(tNow / 180);
        const hot = laser ? '255,80,70' : '255,224,138';
        if (kind === 'translucent') {
          g.save(); cardPath(G, 1, 0); g.clip();
          bloom(g, cx, y0, G.clen * 0.75, laser ? '255,120,100' : '255,236,180', 0.55);
          bloom(g, cx, y0, G.clen * 0.3, '255,250,240', 0.6);
          g.restore();
          bloom(g, cx, y0, G.clen * 0.55 * pulse, laser ? '255,110,90' : '255,230,160', 0.25);
        } else if (kind === 'opaque') {
          g.save(); cardPath(G, 1, 0); g.clip(); bloom(g, cx - 2, y0, laser ? G.clen * 0.25 : G.clen * 0.45, hot, laser ? 0.6 : 0.75); g.restore();
          bloom(g, cx - 3, y0, (laser ? H * 0.09 : H * 0.14) * pulse, hot, 0.85);
          bloom(g, cx - 3, y0, laser ? H * 0.03 : H * 0.05, '255,220,200', 0.9);
          bloom(g, cx - 3, y0, laser ? 6 : 12, '255,250,245', 1);
        } else if (kind === 'reflector') {
          bloom(g, cx - 3, y0, (laser ? H * 0.08 : H * 0.12) * pulse, hot, 0.85);
          bloom(g, cx - 3, y0, laser ? H * 0.025 : H * 0.045, '255,230,225', 0.9);
          bloom(g, cx - 3, y0, laser ? 6 : 10, '255,255,255', 1);
          // a short sparkle cross on the shiny surface
          g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,240,240,.55)'; g.lineWidth = 1.2;
          const sp = H * 0.05 * (0.8 + 0.2 * Math.sin(tNow / 140));
          g.beginPath(); g.moveTo(cx - 3 - sp, y0); g.lineTo(cx - 3 + sp, y0); g.moveTo(cx - 3, y0 - sp); g.lineTo(cx - 3, y0 + sp); g.stroke(); g.restore();
        } else {
          bloom(g, cx, y0, laser ? 14 : 30, laser ? '255,140,140' : '255,240,200', 0.35);
          g.save(); cardPath(G, 1, 0); g.clip(); bloom(g, cx, y0, G.clen * 0.4, laser ? '255,140,140' : '255,240,200', 0.12); g.restore();
        }
        void since;
      }
      if (b.wallHit >= 0 && shown >= b.wallHit) {
        const k = clamp((shown - b.wallHit) / 60, 0, 1);
        const diffuse = kind === 'translucent';
        if (!laser) {
          wallSpot(G, H * (diffuse ? 0.34 : 0.24), rgb, (diffuse ? 0.32 : 0.75) * b.wallStr * 1.6 * k, diffuse ? 0 : 0.35 * k);
          tablePool(wx - H * 0.05, G.yT + 4, H * 0.3, rgb, (diffuse ? 0.08 : 0.16) * k);
        } else if (diffuse) {
          wallSpot(G, H * 0.26, '255,70,60', 0.38 * k);
        } else {
          wallSpot(G, H * 0.09, rgb, 0.85 * b.wallStr * k, k);
          bloom(g, wx, y0, H * 0.3, '255,59,59', 0.09 * k);
          tablePool(wx - H * 0.04, G.yT + 4, H * 0.16, '255,59,59', 0.06 * k);
        }
      }
    }

    // labels
    const lab = sel < 0 ? 'No card' : revealed && kind ? `Card ${sel + 1}: ${CARDS[kind].name}` : `Card ${sel + 1}`;
    const cardTop = cardPt(G, G.clen / 2, 0);
    pill(g, laser ? 'Laser pointer' : 'Torch', lx - L * 0.5, y0 - L * 0.32 - 16, TEXT, 'center', 12);
    pill(g, 'Wall', (G.corner + G.front) / 2, Math.max(18, H * 0.06), TEXT, 'center', 12);
    pill(g, lab, cx, Math.max(18, cardTop.y - 42), '#14110f', 'center', G.narrow ? 12 : 13, 700, { fill: YELLOW, border: '#0b0c10' });
    smallNote(g, 'Side view, dark room. Not to scale.', W - 8, H - 14);
    if (kind === 'reflector' && b.cardHit >= 0 && shown >= b.cardHit && b.segs[1]) {
      const s2 = b.segs[1];
      if (shown > s2.d0 + Math.min(s2.len, W) * 0.35) {
        const t = Math.min(0.45, (W * 0.3) / s2.len);
        pill(g, 'Light goes back', s2.ax + (s2.bx - s2.ax) * t + 14, s2.ay + (s2.by - s2.ay) * t + 18, '#ff8a80', 'left', 12);
      }
    }
    sparks.draw(g);
  }

  const readout = el('div', { class: 'readout', 'aria-live': 'polite' }, 'Light reaching the wall: choose a card, then fire.');
  const barFill = el('i', { style: { width: '0%' } });
  const seenBox = el('div', { class: 'materials-seen' });
  const seenChips = order.map((_, i) => el('span', {}, `Card ${i + 1}`));
  seenChips.forEach(c => seenBox.append(c));

  function finish() {
    if (!firing) return;
    firing = false;
    const kind = sel < 0 ? null : order[sel];
    const [txt, pct] = !kind ? ['all', 100] : kind === 'transparent' ? ['almost all', 92] : kind === 'translucent' ? ['some', 35] : ['none', 0] as [string, number];
    readout.textContent = `Light reaching the wall: ${txt}`;
    barFill.style.width = pct + '%';
    barFill.style.background = light === 'laser' ? '#ff3b3b' : '#ffcf33';
    if (kind) { fired.add(sel); seenChips[sel].classList.add('on'); }
    const cnt = order.filter((_, i) => fired.has(i)).length;
    if (cnt === 4) complete('materials-tested');
  }
  function fire() {
    clearTimeout(finishTimer);
    showing = true; firing = true;
    t0 = performance.now(); tNow = t0; flashAt = t0;
    readout.textContent = 'Light reaching the wall: ...';
    barFill.style.width = '0%';
    fireBtn.classList.remove('idle');
    const b = build();
    const dur = (b.total + 40) / (st.w * (reduced ? 6 : 1.15)) * 1000;
    finishTimer = window.setTimeout(finish, dur + 50);
  }
  function reset() {
    clearTimeout(finishTimer); firing = false; showing = false;
    readout.textContent = 'Light reaching the wall: choose fire to find out.';
    barFill.style.width = '0%';
    fireBtn.classList.add('idle');
  }

  const cardChoice = choice<string>('Card in the holder',
    [{ value: '-1', label: 'No card' }, ...order.map((_, i) => ({ value: String(i), label: `Card ${i + 1}` }))], '-1',
    x => { sel = +x; swapAt = performance.now(); reset(); });
  const lightChoice = choice<Light>('Light', [{ value: 'laser', label: 'Laser pointer' }, { value: 'torch', label: 'Torch' }], 'laser', x => { light = x; fireBtn.textContent = lbl(); reset(); });
  const lbl = () => light === 'laser' ? 'Fire the laser' : 'Switch on the torch';
  const fireBtn = el('button', { type: 'button', class: 'primary materials-fire idle', onclick: fire }, lbl());

  const defsBox = el('div', { style: { display: 'none' } });

  const badge = (i: number) => el('span', { class: 'materials-badge', 'aria-hidden': 'true' }, String(i + 1));
  const sortBox = sorter(
    order.map((k, i) => ({ name: `Card ${i + 1}`, category: CARDS[k].label, why: 'Not yet. Fire the light at this card again and look at the wall.' })),
    ['Transparent', 'Semi-transparent', 'Opaque', 'Reflector'],
    () => {
      complete('materials-classified');
      revealed = true; revealAt = performance.now();
      order.forEach((k, i) => { const b = cardChoice.el.querySelectorAll('button')[i + 1]; if (b) b.textContent = `Card ${i + 1}: ${CARDS[k].name}`; });
      sortWrap.querySelectorAll('.materials-badge').forEach((bd, i) => bd.classList.add('k-' + order[i]));
      defsBox.style.display = 'block';
      defsBox.innerHTML = '';
      defsBox.append(
        el('h3', {}, 'All four correct. Here are the cards.'),
        el('div', { class: 'materials-defs' }, ...(['transparent', 'translucent', 'opaque', 'reflector'] as Kind[]).map(k => {
          const i = order.indexOf(k);
          const bd = badge(i); bd.classList.add('k-' + k);
          return el('div', {}, bd, el('span', {}, el('b', {}, `Card ${i + 1}: ${CARDS[k].name}`), DEFS[k]));
        })),
        el('div', { class: 'note' }, el('b', {}, 'Medium: '), 'the material light travels through, such as air or water. ', el('b', {}, 'Vacuum: '), 'no material at all, as in space.'));
    });
  const sortWrap = el('div', { class: 'materials-sort' }, sortBox);
  sortBox.querySelectorAll('.item').forEach((row, i) => {
    const name = row.querySelector('.name'); if (name) name.prepend(badge(i));
    row.querySelectorAll('button').forEach(bt => bt.prepend(icon(bt.textContent || '')));
  });

  root.prepend(
    el('p', {}, 'A laser pointer shines on four mystery cards. Fire the light at each card and watch the wall.'),
    el('div', { class: 'controls materials-ctrls' }, cardChoice.el, lightChoice.el, el('div', { class: 'ctl' }, el('span', {}, ' '), el('div', { class: 'row' }, fireBtn))),
  );
  root.append(
    el('div', { class: 'materials-meter' }, readout, el('div', { class: 'bar', 'aria-hidden': 'true' }, barFill)),
    el('div', { class: 'small muted' }, 'Cards you have tested:'), seenBox,
    el('h3', { style: { marginTop: '16px' } }, 'What kind of material is each card?'),
    sortWrap, defsBox, tasks.el,
  );

  const loop = animLoop(canvas, (_t, dt) => {
    tNow = performance.now();
    for (const p of haze) {
      if (reduced) break;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 0) p.x += 1; if (p.x > 1) p.x -= 1; if (p.y < 0) p.y += 1; if (p.y > 1) p.y -= 1;
    }
    sparks.step(dt);
    draw();
  });
  st.onResize(() => { tNow = performance.now(); draw(); });
  return () => { loop.stop(); clearTimeout(finishTimer); st.destroy(); };
};
