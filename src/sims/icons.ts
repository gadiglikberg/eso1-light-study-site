// Flat print-style illustrations for the card activities (field-manual design, docs/DESIGN.md).
// Solid fills, 3-unit ink outlines, a limited palette (ink, paper, yellow, red, cobalt and two neutrals).
// No gradients and no glows: light sources get a flat yellow halo ring or rays instead.
// Each call returns markup drawn on a 120 x 120 box. The class ic-flicker makes a flame jump in two hard steps.

export type IconKey =
  | 'sun' | 'star' | 'candle' | 'lightning' | 'bulb' | 'firefly' | 'torch' | 'campfire'
  | 'moon' | 'venus' | 'mars' | 'jupiter' | 'eye' | 'leaf' | 'shoe' | 'person' | 'phone'
  | 'binSource' | 'binLit' | 'binEye' | 'binNatural' | 'binArtificial';

const K = '#14110f', P = '#fffdf7', P2 = '#e9e2d2', G = '#8a8473', Y = '#ffcf33', R = '#e63b2e', B = '#2447d8';

let uid = 0;

export const ICON_CSS = `
  .ic{display:block;width:100%;height:100%;overflow:visible}
  .ic .ic-flicker{animation:ic-flicker .9s steps(1,end) infinite;transform-box:fill-box;transform-origin:50% 100%}
  @keyframes ic-flicker{0%{transform:scale(1,1)}50%{transform:scale(.94,1.06)}}
  @media (prefers-reduced-motion:reduce){.ic *{animation:none !important}}
`;

/** Triangular rays around a centre (flat yellow, ink outline). */
function rays(cx: number, cy: number, r0: number, r1: number, n: number, half = 0.5, fill = Y) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, w = (Math.PI / n) * half;
    const pt = (r: number, t: number) => `${(cx + Math.cos(t) * r).toFixed(1)} ${(cy + Math.sin(t) * r).toFixed(1)}`;
    return `<path d="M${pt(r0, a - w)} L${pt(r1, a)} L${pt(r0, a + w)}Z" fill="${fill}"/>`;
  }).join('');
}
/** Short straight ink strokes radiating from a centre (light lines). */
function ticks(cx: number, cy: number, r0: number, r1: number, angles: number[]) {
  return angles.map(d => { const t = (d * Math.PI) / 180; return `<path d="M${(cx + Math.cos(t) * r0).toFixed(1)} ${(cy + Math.sin(t) * r0).toFixed(1)} L${(cx + Math.cos(t) * r1).toFixed(1)} ${(cy + Math.sin(t) * r1).toFixed(1)}" fill="none"/>`; }).join('');
}
const ring = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${Y}" stroke-width="6"/>`;
const sparkle = (cx: number, cy: number, r: number, fill = Y) =>
  `<path d="M${cx} ${cy - r} Q${cx + r * 0.18} ${cy - r * 0.18} ${cx + r} ${cy} Q${cx + r * 0.18} ${cy + r * 0.18} ${cx} ${cy + r} Q${cx - r * 0.18} ${cy + r * 0.18} ${cx - r} ${cy} Q${cx - r * 0.18} ${cy - r * 0.18} ${cx} ${cy - r}Z" fill="${fill}"/>`;

function eyeArt(p: string) {
  return `<clipPath id="${p}c"><path d="M12 64 Q60 22 108 64 Q60 106 12 64Z"/></clipPath>
    <path d="M22 36 Q60 12 98 32" fill="none" stroke-width="7"/>
    <path d="M12 64 Q60 22 108 64 Q60 106 12 64Z" fill="${P}"/>
    <g clip-path="url(#${p}c)"><circle cx="60" cy="64" r="21" fill="${B}"/><circle cx="60" cy="64" r="9" fill="${K}"/><rect x="49" y="52" width="7" height="7" fill="${P}" stroke="none"/></g>
    <path d="M12 64 Q60 22 108 64 Q60 106 12 64Z" fill="none" stroke-width="3.5"/>
    <path d="M30 49 l-6 -8 M44 41 l-3 -9 M60 38 v-9 M76 41 l3 -9 M90 49 l6 -8" fill="none"/>`;
}

function flame(x: number, y: number, s: number, outer = Y, inner = R) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="ic-flicker"><path d="M0 -44 C14 -24 22 -10 18 6 C15 18 8 22 0 22 C-10 22 -18 16 -18 4 C-18 -8 -10 -14 -6 -24 C-3 -16 -1 -14 1 -13 C3 -22 2 -32 0 -44Z" fill="${outer}"/>
    <path d="M0 -10 C6 -2 9 4 8 10 C7 16 4 18 0 18 C-5 18 -8 14 -7 8 C-6 2 -2 -2 0 -10Z" fill="${inner}" stroke-width="2.5"/></g></g>`;
}

function body(key: IconKey, p: string): string {
  switch (key) {
    case 'sun':
      return `${ring(60, 60, 55)}${rays(60, 60, 33, 50, 12, 0.55)}<circle cx="60" cy="60" r="28" fill="${Y}" stroke-width="3.5"/>`;
    case 'star':
      return `<circle cx="60" cy="60" r="50" fill="none" stroke="${Y}" stroke-width="5" stroke-dasharray="6 7"/>
        ${sparkle(60, 60, 40)}<g transform="rotate(45 60 60)">${sparkle(60, 60, 20, P)}</g><circle cx="60" cy="60" r="6" fill="${P}"/>
        ${sparkle(20, 22, 8)}${sparkle(100, 96, 7)}`;
    case 'candle':
      return `${ring(60, 30, 26)}
        <path d="M44 56 h32 v54 h-32Z" fill="${P}"/><path d="M68 56 v14 q-4 4 -6 0 v-14" fill="${P2}"/>
        <path d="M52 64 v40" fill="none" stroke-width="2" stroke="${G}"/>
        <path d="M60 56 v-8" fill="none"/>
        ${flame(60, 36, 0.55)}
        <path d="M30 112 h60" fill="none" stroke-width="4"/>`;
    case 'lightning':
      return `<path d="M60 44 L44 78 L58 78 L48 112 L80 66 L64 66 L74 44Z" fill="${Y}" stroke-width="3.5"/>
        ${ticks(52, 92, 20, 30, [160, 200])}${ticks(68, 80, 22, 32, [-20, 20])}
        <path d="M24 52 C10 52 10 32 24 30 C24 14 46 10 52 20 C60 8 82 10 84 26 C100 24 106 44 94 52Z" fill="${P2}" stroke-width="3.5"/>
        <path d="M36 42 h22 M64 36 h14" fill="none" stroke="${G}"/>`;
    case 'bulb':
      return `${ticks(60, 46, 46, 58, [-90, -45, -135, 0, 180])}
        <path d="M60 12 C82 12 94 28 94 46 C94 62 80 68 76 80 L44 80 C40 68 26 62 26 46 C26 28 38 12 60 12Z" fill="${Y}" stroke-width="3.5"/>
        <path d="M50 78 L52 52 L57 60 L60 50 L63 60 L68 52 L70 78" fill="none" stroke-width="2.5"/>
        <path d="M38 34 q4 -10 14 -12" fill="none" stroke="${P}" stroke-width="5"/>
        <path d="M43 80 h34 v22 h-34Z" fill="${P2}"/><path d="M43 87 h34 M43 94 h34" fill="none" stroke-width="2.5"/>
        <path d="M50 102 h20 l-4 8 h-12Z" fill="${K}"/>`;
    case 'firefly':
      return `${ticks(74, 80, 24, 36, [0, 45, 90, 135, -45])}
        <path d="M54 52 C30 20 14 30 22 44 C30 56 46 58 54 52Z" fill="${P}"/>
        <path d="M58 48 C64 14 84 12 84 28 C84 42 70 52 58 48Z" fill="${P}"/>
        <path d="M22 44 l30 6 M84 28 l-24 18" fill="none" stroke-width="1.5"/>
        <ellipse cx="60" cy="60" rx="12" ry="16" fill="${K}" transform="rotate(-35 60 60)"/>
        <circle cx="47" cy="46" r="9" fill="${K}"/><rect x="42" y="41" width="4" height="4" fill="${P}" stroke="none"/>
        <path d="M42 39 q-8 -12 -14 -14 M48 37 q-2 -12 -8 -18" fill="none" stroke-width="2.5"/>
        <ellipse cx="74" cy="80" rx="13" ry="17" fill="${Y}" transform="rotate(-35 74 80)" stroke-width="3.5"/>
        <path d="M68 74 l10 10 M66 80 l8 8" fill="none" stroke-width="2"/>`;
    case 'torch':
      return `<path d="M64 50 L120 22 L120 98 L64 70Z" fill="${Y}" stroke="none"/>
        <path d="M64 50 L120 22 M64 70 L120 98" fill="none" stroke-width="2" stroke-dasharray="5 5"/>
        <path d="M6 50 h40 v20 h-40Z" fill="${R}"/><path d="M14 50 v20 M20 50 v20" fill="none" stroke-width="2"/>
        <path d="M30 46 h8 v4 h-8Z" fill="${K}"/>
        <path d="M46 48 L60 40 L60 80 L46 72Z" fill="${P2}"/>
        <path d="M60 40 h6 v40 h-6Z" fill="${Y}"/>`;
    case 'campfire':
      return `${flame(60, 76, 1.15, R, Y)}
        ${sparkle(30, 26, 6)}${sparkle(90, 20, 5)}${sparkle(80, 40, 4)}
        <g transform="rotate(14 60 100)"><path d="M22 94 h76 v12 h-76Z" fill="${G}"/><circle cx="98" cy="100" r="6" fill="${P2}"/></g>
        <g transform="rotate(-14 60 100)"><path d="M22 94 h76 v12 h-76Z" fill="${G}"/><circle cx="22" cy="100" r="6" fill="${P2}"/></g>`;
    case 'moon':
      return `<circle cx="60" cy="60" r="42" fill="${P2}" stroke-width="3.5"/>
        <circle cx="46" cy="46" r="9" fill="${G}" stroke-width="2.5"/><circle cx="72" cy="72" r="12" fill="${G}" stroke-width="2.5"/>
        <circle cx="72" cy="38" r="5" fill="${G}" stroke-width="2.5"/><circle cx="44" cy="78" r="5" fill="${G}" stroke-width="2.5"/>
        <path d="M84 30 a42 42 0 0 1 0 60" fill="none" stroke-width="2"/>
        <path d="M90 44 l6 -4 M92 56 l7 -4 M91 68 l7 -4 M88 80 l6 -4" fill="none" stroke-width="2"/>`;
    case 'venus':
      return `<clipPath id="${p}c"><circle cx="60" cy="60" r="42"/></clipPath>
        <circle cx="60" cy="60" r="42" fill="${P2}"/>
        <g clip-path="url(#${p}c)" fill="none"><path d="M10 44 Q40 34 64 44 T112 42" stroke="${Y}" stroke-width="9"/><path d="M10 68 Q44 60 70 70 T112 66" stroke="${Y}" stroke-width="8"/><path d="M14 86 Q50 80 84 88" stroke="${G}" stroke-width="3"/></g>
        <circle cx="60" cy="60" r="42" fill="none" stroke-width="3.5"/>`;
    case 'mars':
      return `<clipPath id="${p}c"><circle cx="60" cy="60" r="42"/></clipPath>
        <circle cx="60" cy="60" r="42" fill="${R}"/>
        <g clip-path="url(#${p}c)"><path d="M28 54 q10 -8 22 -2 q8 6 18 0 q8 8 -6 13 q-14 4 -22 -2 q-10 2 -12 -9Z" fill="${K}" stroke="none"/><circle cx="76" cy="80" r="7" fill="${K}" stroke="none"/>
        <path d="M30 18 h60 v10 h-60Z" fill="${P}" stroke-width="2.5"/></g>
        <circle cx="60" cy="60" r="42" fill="none" stroke-width="3.5"/>`;
    case 'jupiter':
      return `<clipPath id="${p}c"><circle cx="60" cy="60" r="42"/></clipPath>
        <circle cx="60" cy="60" r="42" fill="${P2}"/>
        <g clip-path="url(#${p}c)" stroke-width="2"><path d="M10 32 h100 v8 h-100Z" fill="${G}"/><path d="M10 50 h100 v10 h-100Z" fill="${Y}"/><path d="M10 70 h100 v7 h-100Z" fill="${G}"/><path d="M10 86 h100 v6 h-100Z" fill="${Y}"/>
        <ellipse cx="76" cy="66" rx="10" ry="5.5" fill="${R}"/></g>
        <circle cx="60" cy="60" r="42" fill="none" stroke-width="3.5"/>`;
    case 'eye':
      return eyeArt(p);
    case 'leaf':
      return `<path d="M24 100 C16 60 40 20 102 14 C106 72 70 104 24 100Z" fill="${P2}" stroke-width="3.5"/>
        <path d="M30 96 L44 82 M54 72 L68 58 M78 48 L92 34" fill="none" stroke="${G}" stroke-width="2" transform="translate(4 8)"/>
        <path d="M24 100 C46 76 70 50 98 18" fill="none"/>
        <path d="M40 80 L36 60 M50 68 L48 44 M62 56 L62 34 M48 78 L68 78 M58 66 L80 62 M70 52 L90 44" fill="none" stroke-width="2.5"/>
        <path d="M24 100 L12 112" fill="none" stroke-width="5"/>`;
    case 'shoe':
      return `<path d="M12 88 L12 60 C12 52 18 48 26 48 L42 48 C48 58 58 62 72 66 C90 70 108 74 110 88Z" fill="${K}"/>
        <path d="M10 88 h102 v10 h-102Z" fill="${P}"/>
        <path d="M46 52 l10 -4 M52 58 l10 -4 M58 63 l10 -4" fill="none" stroke="${P}" stroke-width="3"/>
        <path d="M20 106 h80" fill="none" stroke="${G}" stroke-width="3" stroke-dasharray="6 6"/>`;
    case 'person':
      return `<path d="M16 118 C16 88 32 76 60 76 C88 76 104 88 104 118Z" fill="${B}"/>
        <path d="M48 77 L60 94 L72 77" fill="${P}"/>
        <path d="M52 62 h16 v16 h-16Z" fill="${P2}"/>
        <circle cx="60" cy="44" r="24" fill="${P2}"/>
        <path d="M36 44 C34 22 50 14 62 16 C78 16 88 28 84 44 C80 34 70 28 56 30 C46 32 40 36 36 44Z" fill="${K}"/>
        <rect x="48" y="44" width="5" height="5" fill="${K}"/><rect x="67" y="44" width="5" height="5" fill="${K}"/>
        <path d="M52 56 Q60 62 68 56" fill="none" stroke-width="2.5"/>`;
    case 'phone':
      return `${ticks(60, 60, 54, 64, [-25, 0, 25, 155, 180, 205])}
        <path d="M32 8 h56 v104 h-56Z" fill="${K}"/>
        <path d="M38 18 h44 v82 h-44Z" fill="${Y}" stroke-width="2.5"/>
        <g fill="${B}" stroke-width="2"><rect x="43" y="25" width="10" height="10"/><rect x="56" y="25" width="10" height="10"/><rect x="69" y="25" width="9" height="10"/>
        <rect x="43" y="40" width="10" height="10"/><rect x="56" y="40" width="10" height="10"/><rect x="69" y="40" width="9" height="10"/></g>
        <path d="M44 88 h32" fill="none" stroke-width="3"/>
        <path d="M52 13 h16" fill="none" stroke="${P}" stroke-width="2"/>`;
    // ---- category bins ----
    case 'binSource':
      return `${ring(60, 60, 55)}${rays(60, 60, 32, 50, 8, 0.6)}<circle cx="60" cy="60" r="26" fill="${Y}" stroke-width="3.5"/>
        <path d="M60 46 v28 M46 60 h28" fill="none" stroke-width="3"/>`;
    case 'binLit':
      return `<path d="M4 42 L30 52 M4 60 L30 60 M4 78 L30 68" fill="none" stroke-width="3.5"/>
        <path d="M28 46 l9 7 l-11 3Z M28 55 l10 5 l-10 5Z M26 64 l11 3 l-9 7Z" fill="${K}"/>
        <circle cx="76" cy="60" r="32" fill="${K}"/>
        <path d="M76 28 A32 32 0 0 0 76 92Z" fill="${P2}"/>
        <circle cx="76" cy="60" r="32" fill="none" stroke-width="3.5"/>
        <path d="M66 32 l-10 -16 M66 88 l-10 16" fill="none" stroke-width="3" stroke-dasharray="4 4"/>`;
    case 'binEye':
      return eyeArt(p);
    case 'binNatural':
      return `<path d="M10 106 C6 74 24 48 60 44 C62 82 40 106 10 106Z" fill="${P2}" stroke-width="3.5"/>
        <path d="M10 106 C24 88 40 68 56 50" fill="none"/>
        ${flame(84, 62, 0.95)}`;
    case 'binArtificial':
      return `${ticks(54, 36, 36, 46, [-90, -40, -140])}
        <path d="M54 10 C72 10 82 22 82 36 C82 50 70 56 67 66 L41 66 C38 56 26 50 26 36 C26 22 36 10 54 10Z" fill="${Y}" stroke-width="3.5"/>
        <path d="M46 64 L48 42 L52 48 L54 40 L56 48 L60 42 L62 64" fill="none" stroke-width="2.5"/>
        <path d="M41 66 h26 v16 h-26Z" fill="${P2}"/><path d="M41 74 h26" fill="none" stroke-width="2.5"/>
        <path d="M54 82 C54 100 74 104 88 96" fill="none" stroke-width="4"/>
        <path d="M86 88 h20 v14 h-20Z" fill="${P2}"/><path d="M106 92 h8 M106 98 h8" fill="none" stroke-width="3"/>`;
  }
}

const wrap = (inner: string) => `<g stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`;

/** The SVG markup for one illustration. */
export function iconSvg(key: IconKey, cls = ''): string {
  const p = `ic${++uid}`;
  return `<svg class="ic ${cls}" viewBox="0 0 120 120" aria-hidden="true" focusable="false">${wrap(body(key, p))}</svg>`;
}

/** The inner markup of an illustration (no <svg> wrapper), drawn on the 120 x 120 box. */
export function iconInner(key: IconKey): string { return wrap(body(key, `ic${++uid}`)); }
