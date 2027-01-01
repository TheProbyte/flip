import type { HairStyle } from './hair';

type RGB = [number, number, number];
export interface Palette {
  sky: string[]; // from the top down to the horizon
  sun: string[]; // top and bottom of the disc
  haze: string; // the air far things fade into
  rock: string[]; // far range, near range, foothills: in shade
  lit: string[]; // far range, near range: in the sun
  snow: string[]; // lit, in shade
  water: string[]; // far, middle, near
  bank: string[]; // pines and shore: in shade, lit
  lawn: string[]; // far edge, near edge
  cloud: string[]; // lit, middle, underneath
  leaf: string[]; // crowns of the trees: in shade, lit
}

/** The climb passes from golden hour through sunset into the night. Blended by altitude in metres. */
export const LAYERS: { at: number; p: Palette }[] = [
  { at: 3, p: { sky: ['#0f6a94', '#33a3b8', '#8fd6c4', '#fbe3a6', '#ffbf7a'], sun: ['#fffbe0', '#ffa347'], haze: '#ffdca0', rock: ['#8ec4c6', '#3f8fa3', '#1f6f7e'], lit: ['#ffd9a6', '#ffbd83'], snow: ['#fffaf0', '#b5dfe6'],
    water: ['#ffd99b', '#6fc3bd', '#1f7c96'], bank: ['#0f4653', '#2f8a6e'], leaf: ['#0f4653', '#2f8a6e'], lawn: ['#8fc75e', '#1f6b54'], cloud: ['#ffffff', '#ffe9c4', '#a9d8d6'] } },
  { at: 7, p: { sky: ['#1b4f9a', '#4f94d4', '#a9c8e8', '#ffcfb0', '#ff9d76'], sun: ['#fff6c8', '#ff8a45'], haze: '#ffc6a0', rock: ['#a3a7d6', '#5c79bd', '#345a94'], lit: ['#ffc9ad', '#ffa886'], snow: ['#fffaf2', '#bccdf2'],
    water: ['#ffc39c', '#b69ac4', '#3f6fae'], bank: ['#163a66', '#3a7a92'], leaf: ['#163a66', '#3a7a92'], lawn: ['#74ad78', '#1c5566'], cloud: ['#fffdf6', '#ffd9c0', '#a6b4e4'] } },
  { at: 12, p: { sky: ['#2a2a80', '#6a4bb8', '#cf6bb4', '#ff8d86', '#ffc27c'], sun: ['#fff0a8', '#ff6647'], haze: '#ff9f86', rock: ['#a76cb0', '#6a4ba0', '#43358a'], lit: ['#ff9f98', '#ff7f86'], snow: ['#ffe8dc', '#c39ae0'],
    water: ['#ff9d7e', '#c565a6', '#54409c'], bank: ['#251f60', '#5a4a94'], leaf: ['#251f60', '#5a4a94'], lawn: ['#5a5f98', '#241f5c'], cloud: ['#fff0e2', '#ffb09c', '#a06cc4'] } },
  { at: 17, p: { sky: ['#0d1048', '#2f2a8c', '#7a3fa6', '#d85a95', '#ff9478'], sun: ['#ffd08a', '#ff4d55'], haze: '#d0609c', rock: ['#7a4aa8', '#432f8e', '#2a2470'], lit: ['#e06a9c', '#c257a0'], snow: ['#f5bfe0', '#8a6ccc'],
    water: ['#e0688f', '#7a419c', '#2f2678'], bank: ['#15164c', '#3b3486'], leaf: ['#15164c', '#3b3486'], lawn: ['#2f3278', '#14144a'], cloud: ['#ffc6e0', '#b86cc0', '#4a3f9c'] } },
  { at: 23, p: { sky: ['#03061a', '#08124a', '#16287a', '#3a3f9c', '#7a5fb8'], sun: ['#ff9a7a', '#d8406e'], haze: '#4348a4', rock: ['#3a45a0', '#1f2a7c', '#141d5c'], lit: ['#6a7ae0', '#5a6cd8'], snow: ['#cad8ff', '#5f70cc'],
    water: ['#5a5cc0', '#2c358c', '#10164c'], bank: ['#080e36', '#222f74'], leaf: ['#080e36', '#222f74'], lawn: ['#1a2464', '#080e36'], cloud: ['#b0bffc', '#5b68cc', '#232c80'] } },
];

/** Front and back are different colours, so a half twist is easy to see. */
export const BODY = {
  skin: '#f0a77c', skinFar: '#b96f52', front: '#fff3d6', frontFar: '#cdbb98', back: '#ff5d4d', backFar: '#b83a35',
  legs: '#1d4f63', legsFar: '#143a4c', stripe: '#ffb14a', shoe: '#fff3d6', shoeFar: '#c3b391',
  hair: '#12202f', hat: '#ffb14a', eye: '#12202f',
  hairStyle: 'tail' as HairStyle,
  // Which of each is worn. What there is to choose from is in `looks.ts`.
  hatStyle: 'band', face: 'none', top: 'tank', bottoms: 'shorts', feet: 'shoes', hands: 'bands',
  print: 'plain', legsPrint: 'plain', // laid over the cloth in the stripe's colour
  extra: 'none', extraColor: '#ff5d4d', // on the back
  build: 1, // how thick the body is
  shape: 'even' as 'curvy' | 'even' | 'broad',
  beard: 'none' as 'none' | 'stubble' | 'full' | 'tache',
};
export const BED = {
  mat: '#10263a', matLand: '#6fd3ae', under: '#21475e', gap: '#0b1826', pad: '#ff5d4d', padFar: '#d64a42', padDark: '#a93834',
  leg: '#4b929a', legFar: '#2c646e', spring: '#8fb9b4', mark: '#f4d9b8', light: '#fff3d6', now: '#ffc55c', word: '#a8f0d0',
  art: 'none', padArt: 'none', padInk: ['#ffffff'], // what is on the mat, and along the edge
};
/** The tumble track. Left alone it goes with the trampoline. */
export const TRACK = {
  own: false, carpet: '#34747f', art: 'panels', ink: ['#10263a'], mark: '#f4d9b8', pad: '#ff5d4d', padFar: '#d64a42', padDark: '#a93834', padArt: 'none', padInk: ['#ffffff'], coil: '#8fb9b4', foam: [] as string[],
};
/** The wall at the end of the trampoline. Left alone it goes with it. */
export const WALL = { face: '#ff5d4d', art: 'pads', ink: ['#a93834', '#10263a'], top: '#d64a42' };
/** What follows the feet through the air. */
export const TRAIL = { kind: 'ribbon' };
/** The trail has two sides as well, so it turns over with each half twist. */
export const RIBBON = ['#fff3d6', '#ff7a5c'];

const parse = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export function mixColor(a: string, b: string, t: number): string {
  const x = parse(a), y = parse(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}


/** Blending in a colour space that matches the eye keeps the steps between two skies clean instead of grey. */
type Lab = RGB;
const seen = new Map<string, Lab>();
function lab(hex: string): Lab {
  let v = seen.get(hex);
  if (!v) {
    const [r, g, b] = parse(hex).map((q) => ((q /= 255) <= 0.04045 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    v = [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
    seen.set(hex, v);
  }
  return v;
}
export function blend(x: string, y: string, t: number): string {
  const a = lab(x), b = lab(y), [L, A, B] = a.map((v, i) => v + (b[i] - v) * t);
  const l = (L + 0.3963 * A + 0.2158 * B) ** 3, m = (L - 0.1056 * A - 0.0639 * B) ** 3, s = (L - 0.0895 * A - 1.2915 * B) ** 3;
  return '#' + [4.0767 * l - 3.3077 * m + 0.231 * s, -1.2684 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s]
    .map((v) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('');
}

/** Which two times of day we are between, and how far. */
export interface Hour { from: number; mix: number }
/** Each time of day holds for a stretch before the next comes in, so most of the time one painting of it is enough. */
export function hourAt(altitude: number): Hour {
  let i = 0;
  while (i < LAYERS.length - 2 && altitude > LAYERS[i + 1].at) i++;
  const t = (altitude - LAYERS[i].at) / (LAYERS[i + 1].at - LAYERS[i].at);
  return { from: i, mix: Math.max(0, Math.min(1, (t - 0.18) / 0.64)) };
}

export function paletteAt(altitude: number): Palette {
  const { from, mix: t } = hourAt(altitude), a = LAYERS[from], b = LAYERS[from + 1];
  if (!t) return a.p;
  const out = {} as Record<string, string | string[]>;
  for (const k of Object.keys(a.p) as (keyof Palette)[]) {
    const x = a.p[k], y = b.p[k];
    out[k] = typeof x === 'string' ? blend(x, y as string, t) : x.map((c, n) => blend(c, y[n], t));
  }
  return out as unknown as Palette;
}
