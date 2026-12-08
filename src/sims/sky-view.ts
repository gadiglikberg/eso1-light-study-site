// Pure helpers for the Sky explorer: camera geometry and tone mapping of the physics sky colour.
import { skyColor, sunColor, SKIES, type V3 } from '../physics';

export type World = 'earth' | 'mars' | 'moon';

/** Unit direction for an elevation and an azimuth (degrees). Azimuth 0 = towards the Sun. */
export function dirFrom(elevDeg: number, azDeg: number): V3 {
  const e = (elevDeg * Math.PI) / 180, a = (azDeg * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/** Exposure, like a camera that adapts (the hue always comes from the physics; only brightness is scaled).
 *  On Mars the forward glow near a low Sun is very strong, so the exposure drops as the Sun sets. */
export function exposure(world: World, sunElevDeg: number): number {
  if (world === 'earth') return 1.6;
  if (world === 'mars') { const f = Math.min(1, Math.max(0, (sunElevDeg - 4) / 26)); return 0.15 * Math.pow(0.75 / 0.15, f); }
  return 1;
}

/** Tone map a linear physics colour to display sRGB 0..1. Hue-preserving: the brightness is compressed
 *  (1 - exp(-k L)) and the colour is scaled with it; only where a channel would clip is it blended towards white. */
export function toneMap(c: V3, k: number): V3 {
  const L = luma(c);
  if (L <= 1e-9) return [0, 0, 0];
  const Lt = 1 - Math.exp(-k * L);
  let o = c.map(x => Math.max(0, x) * (Lt / L)) as V3;
  const m = Math.max(o[0], o[1], o[2]);
  if (m > 1) {
    o = o.map(x => x / m) as V3;
    const L1 = luma(o), t = L1 < 1 ? (Lt - L1) / (1 - L1) : 0;
    o = o.map(x => x + Math.max(0, t) * (1 - x)) as V3;
  }
  return o.map(x => Math.pow(Math.min(1, x), 1 / 2.2)) as V3;
}

/** Display colour of the sky in one direction (elevation, azimuth from the Sun) with the Sun at sunElev. */
export function skyPixel(world: World, elevDeg: number, azDeg: number, sunElevDeg: number): V3 {
  return toneMap(skyLinear(world, elevDeg, azDeg, sunElevDeg), exposure(world, sunElevDeg));
}
/** The physics colour (linear, before tone mapping). */
export function skyLinear(world: World, elevDeg: number, azDeg: number, sunElevDeg: number): V3 {
  return skyColor(SKIES[world], dirFrom(Math.max(0.4, elevDeg), azDeg), dirFrom(sunElevDeg, 0));
}
/** How visible stars are (0..1) against a sky of this physical brightness. */
export const starVisibility = (linearLuma: number) => Math.min(1, Math.max(0, (0.004 - linearLuma) / 0.003));

/** Colour of the Sun's disc, normalised so its brightest channel is 1, and how bright it still is (0..1). */
export function sunDisc(world: World, sunElevDeg: number): { rgb: V3; bright: number } {
  const s = sunColor(SKIES[world], dirFrom(Math.max(0.2, sunElevDeg), 0));
  const m = Math.max(s[0], s[1], s[2], 1e-6);
  return { rgb: s.map(x => x / m) as V3, bright: 1 - Math.exp(-25 * m) };
}

/** Brightness (0..1) of a display colour, used to hide stars in a bright sky. */
export const luma = (c: V3 | number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** A rough English colour name for a display colour, for the readout. */
export function colourName(c: V3): string {
  const [r, g, b] = c, max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max < 0.08) return 'black';
  if (max < 0.22) return r > b * 1.4 ? 'dark red' : 'dark blue';
  if (max - min < 0.08) return max > 0.8 ? 'white' : 'grey';
  let h = 0; const d = max - min;
  if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const sat = d / max;
  if (h < 18 || h >= 330) return 'red';
  if (h < 40) return sat < 0.45 ? 'tan' : 'orange';
  if (h < 65) return sat < 0.45 ? 'pale yellow' : 'yellow';
  if (h < 170) return 'green';
  if (h < 200) return sat < 0.3 ? 'pale blue' : 'light blue';
  if (h < 255) return sat < 0.3 ? 'pale blue' : 'blue';
  return 'purple';
}

// ---- Canvas labels (shared by the sky, beaker and eclipse canvases) ----
// Plain small labels: light text on a subtle dark backing with 4 px corners, sentence case (docs/DESIGN.md).
export type TagKind = 'dark' | 'yellow' | 'muted' | 'red';
const TAG: Record<TagKind, [string, string]> = { // backing, text
  dark: ['rgba(8,10,16,0.62)', '#f2efe6'], yellow: ['rgba(8,10,16,0.62)', '#f2efe6'],
  muted: ['rgba(8,10,16,0.5)', '#c9c5b8'], red: ['rgba(8,10,16,0.62)', '#ff8a7e'],
};
export const LABEL_FONT = '600 13px Atkinson, Verdana, sans-serif';
/** Kept for older callers; labels no longer use a mono face. */
export const MONO = LABEL_FONT;
/** A small label on a canvas. (x, y) is the anchor; align/base say which point of the label sits there.
 *  Returns the label box. */
type TagOpts = { align?: 'left' | 'center' | 'right'; base?: 'top' | 'middle' | 'bottom'; kind?: TagKind; font?: string; upper?: boolean };
function tagSetup(c: CanvasRenderingContext2D, text: string, o: TagOpts) {
  const font = o.font ?? LABEL_FONT;
  const t = o.upper ? text.toUpperCase() : text;
  const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '13');
  c.font = font; c.textAlign = 'left'; c.textBaseline = 'middle';
  const ls = c as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in c) ls.letterSpacing = '0px';
  return { t, padX: 6, h: Math.round(size + 9), w: Math.ceil(c.measureText(t).width + 12) };
}
/** Width and height a label would take, without drawing it. */
export function tagSize(c: CanvasRenderingContext2D, text: string, o: TagOpts = {}) {
  c.save(); const { w, h } = tagSetup(c, text, o); c.restore(); return { w, h };
}
export function canvasTag(c: CanvasRenderingContext2D, text: string, x: number, y: number, o: TagOpts = {}) {
  const kind = TAG[o.kind ?? 'dark'];
  c.save();
  const { t, padX, h, w } = tagSetup(c, text, o);
  const left = Math.round(o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x);
  const top = Math.round(o.base === 'top' ? y : o.base === 'bottom' ? y - h : y - h / 2);
  c.fillStyle = kind[0]; c.beginPath();
  if (c.roundRect) c.roundRect(left, top, w, h, 4); else c.rect(left, top, w, h);
  c.fill();
  c.fillStyle = kind[1]; c.fillText(t, left + padX, top + h / 2 + 1);
  c.restore();
  return { x: left, y: top, w, h };
}
/** Call `f` once the site's canvas fonts are ready, so canvas text is redrawn in the right faces. */
export function whenFontsReady(f: () => void) {
  const fs = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fs) return;
  Promise.all(['600 13px Atkinson', '14px Atkinson'].map(x => fs.load(x).catch(() => []))).then(() => f(), () => {});
}
