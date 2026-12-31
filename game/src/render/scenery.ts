import { glyph, type Ctx } from './brush';
import { blend, LAYERS, mixColor, type Palette } from './palette';

type P = [number, number];
type Low = Omit<Palette, 'leaf'> & { leaf?: string[] };
export type Ground = 'grass' | 'sand' | 'snow' | 'icing' | 'dust' | 'grid' | 'ash' | 'seabed';
export type Range = 'peaks' | 'isles' | 'mesa' | 'city' | 'sweets' | 'craters' | 'volcano' | 'temple' | 'fields' | 'reef' | 'wire';
export type Tree = 'pine' | 'round' | 'palm' | 'cactus' | 'lolly' | 'rock' | 'coral' | 'lamp' | 'cypress';
/** What drifts through the air: its shape, colours, how fast it falls in m/s, and size. */
export interface Drift { shape: 'dot' | 'petal' | 'leaf' | 'star' | 'ring' | 'bar'; colors: string[]; fall: number; size: number }

/** How a place looks. The palette is for down on the ground: higher up the usual evening and night take over. */
export interface Scenery {
  low?: Low;
  hold: number[]; // how much of its own colours are left at each height
  range: Range;
  trees: Tree[];
  ground: Ground;
  blooms: string[]; // small things growing or lying about
  bloom: 'flower' | 'shell' | 'gum' | 'stone' | 'none';
  drift?: Drift;
  dry?: boolean; // land, not a lake, between here and the mountains
  sun: 'sun' | 'bands' | 'planet' | 'moon';
  night: number; // 0..1 how many stars are out from the start
  flying: 'balloons' | 'donuts' | 'saucers' | 'jellies' | 'lanterns' | 'none';
  flock: 'birds' | 'fish' | 'none';
  clouds: boolean;
  sound: 'meadow' | 'sea' | 'night' | 'wind';
}

const LONG = [1, 0.72, 0.45, 0.22, 0.08], DARK = [1, 0.94, 0.84, 0.74, 0.64];
const base: Scenery = { hold: LONG, range: 'peaks', trees: ['pine'], ground: 'grass', blooms: ['#fff6e0', '#ff7a66', '#ffc04f', '#d9a6ff'], bloom: 'flower', sun: 'sun', night: 0, flying: 'balloons', flock: 'birds', clouds: true, sound: 'meadow' };

export const SCENERY: Record<string, Partial<Scenery>> = {
  lake: {},
  blossom: {
    trees: ['round'], blooms: ['#ffffff', '#ff9fc4', '#ffd0e0', '#ffc04f'], drift: { shape: 'petal', colors: ['#ffc4d8', '#ff9fc0', '#fff0f5'], fall: 0.32, size: 0.034 }, flying: 'lanterns',
    low: { sky: ['#5a7fc4', '#8fb0e0', '#d5c8ee', '#ffd6e2', '#ffc0c8'], sun: ['#fffaf0', '#ff9fae'], haze: '#ffd9e2', rock: ['#b3b0dc', '#7f8fc4', '#5a7fa0'], lit: ['#ffd8dc', '#ffc0cc'], snow: ['#fffafc', '#d0cdf0'],
      water: ['#ffd3dc', '#a9b4e0', '#4f7fb0'], bank: ['#3a5a5c', '#6a9a7a'], lawn: ['#a4cf7a', '#3f7f62'], cloud: ['#ffffff', '#ffe3ec', '#c0c0ec'], leaf: ['#e07aa4', '#ffbcd4'] },
  },
  autumn: {
    trees: ['round', 'round', 'pine'], blooms: ['#e2571f', '#ffb52e', '#c43a2a', '#fff0d0'], drift: { shape: 'leaf', colors: ['#e2571f', '#ffb52e', '#c43a2a', '#ff8a3a'], fall: 0.45, size: 0.05 },
    low: { sky: ['#3f7f9f', '#86b5b8', '#dcd3b0', '#ffd08a', '#ffa862'], sun: ['#fff6d0', '#ff8a3a'], haze: '#ffd3a0', rock: ['#b79ea8', '#8f6f86', '#8a4a3a'], lit: ['#ffc79a', '#f0a070'], snow: ['#fff6ea', '#d8c0c4'],
      water: ['#ffc985', '#b89a7a', '#4a6a7a'], bank: ['#5a2f28', '#a8552c'], lawn: ['#d3a84a', '#6a5a2c'], cloud: ['#ffffff', '#ffe6c8', '#cdb6b0'], leaf: ['#c8481f', '#ff9a34'] },
  },
  snow: {
    ground: 'snow', bloom: 'none', blooms: ['#ffffff', '#dcefff', '#bcdcf6', '#ffffff'], drift: { shape: 'dot', colors: ['#ffffff'], fall: 0.55, size: 0.021 }, sound: 'wind',
    low: { sky: ['#4a7fb8', '#82b4dc', '#bcdcf0', '#f0e8f0', '#ffd8cc'], sun: ['#fffdf4', '#ffc09a'], haze: '#eaf0f8', rock: ['#b8d0e8', '#7fa4cc', '#8fb0d0'], lit: ['#ffffff', '#f6fbff'], snow: ['#ffffff', '#cfe2f6'],
      water: ['#eaf4fb', '#a9d0e6', '#5a94bc'], bank: ['#3f6a8a', '#eef7ff'], lawn: ['#ffffff', '#a9c8e4'], cloud: ['#ffffff', '#eef4fb', '#b8cfe6'], leaf: ['#3a6a80', '#f4faff'] },
  },
  beach: {
    range: 'isles', trees: ['palm'], ground: 'sand', bloom: 'shell', blooms: ['#fff6ea', '#ffb0a0', '#ffd9a0', '#ff8a7a'], drift: { shape: 'dot', colors: ['#ffffff', '#fff3c8'], fall: -0.02, size: 0.013 }, sound: 'sea',
    low: { sky: ['#1688c4', '#42b4dc', '#92dce6', '#d8f3e2', '#fff0c4'], sun: ['#fffef0', '#ffd873'], haze: '#e0f5ea', rock: ['#8fd0d0', '#4fae9f', '#2f9a80'], lit: ['#c8ecc8', '#a4dc8a'], snow: ['#ffffff', '#cdeeee'],
      water: ['#9df0e0', '#30c4cc', '#0f86b4'], bank: ['#c99a5c', '#f0cf8a'], lawn: ['#ffe9b4', '#e0b06a'], cloud: ['#ffffff', '#f4fbff', '#b0dcea'], leaf: ['#1f7a5a', '#58c06a'] },
  },
  canyon: {
    range: 'mesa', trees: ['cactus', 'cactus', 'rock'], ground: 'sand', bloom: 'stone', blooms: ['#d88a5a', '#ff7aa0', '#b8683f', '#ffc98a'], dry: true, drift: { shape: 'dot', colors: ['#ffd9a0'], fall: 0.02, size: 0.013 }, sound: 'wind',
    low: { sky: ['#2f7fb4', '#6fb4c8', '#cfdcc0', '#ffd99a', '#ffa86a'], sun: ['#fffbe0', '#ff9a4a'], haze: '#ffcf9a', rock: ['#d48a78', '#b4553f', '#a0482f'], lit: ['#ffb58a', '#f08a55'], snow: ['#ffe0b8', '#d08060'],
      water: ['#a0e0d0', '#38b0b0', '#12728a'], bank: ['#7a3020', '#d06a3c'], lawn: ['#f4b070', '#a8552f'], cloud: ['#ffffff', '#ffe4c4', '#e0b8a8'], leaf: ['#2f6f4a', '#6fae5a'] },
  },
  jungle: {
    range: 'temple', trees: ['palm', 'round'], blooms: ['#ff4f7f', '#ffd23f', '#ff8a2e', '#ffffff'], drift: { shape: 'dot', colors: ['#f0ff9a', '#c8ff70'], fall: -0.05, size: 0.017 },
    low: { sky: ['#1f8f8a', '#58bfa0', '#a8dfa8', '#e8f0a8', '#ffe08a'], sun: ['#fffde0', '#ffd04a'], haze: '#dcf0b0', rock: ['#7fc0a0', '#3f9070', '#1f6a4a'], lit: ['#d8e89a', '#b0c87a'], snow: ['#fffde8', '#b0e0c0'],
      water: ['#d0f0a8', '#58c0a0', '#1a7a78'], bank: ['#0f4a34', '#2f8a4a'], lawn: ['#7fd04f', '#176a42'], cloud: ['#ffffff', '#f4ffd8', '#a8dcc0'], leaf: ['#17663c', '#4fb850'] },
  },
  lavender: {
    range: 'fields', trees: ['cypress', 'round'], dry: true, blooms: ['#a06bf0', '#c89aff', '#8450d8', '#f0d8ff'], drift: { shape: 'petal', colors: ['#c8a0ff', '#f0dcff'], fall: 0.1, size: 0.02 },
    low: { sky: ['#4f6fc0', '#8f9ce0', '#cdb8ea', '#ffd0d0', '#ffc090'], sun: ['#fff8dc', '#ff9a6a'], haze: '#f4cce0', rock: ['#a8a0d8', '#8a7ac8', '#7a5ab8'], lit: ['#d8c0f0', '#c0a0ec'], snow: ['#ffffff', '#d8c8f0'],
      water: ['#ffd0d0', '#a898dc', '#5a5aac'], bank: ['#3f3a78', '#6a5ab0'], lawn: ['#9ac07a', '#4f5a8a'], cloud: ['#ffffff', '#ffe4ee', '#c0b0e4'], leaf: ['#3f6a58', '#8ab070'] },
  },
  sweets: {
    range: 'sweets', trees: ['lolly'], ground: 'icing', bloom: 'gum', blooms: ['#ff5d8a', '#5fd0c0', '#ffd04a', '#a07aff'], drift: { shape: 'bar', colors: ['#ff5d8a', '#5fd0c0', '#ffd04a', '#ffffff'], fall: 0.28, size: 0.026 }, flying: 'donuts',
    low: { sky: ['#6fb8f0', '#a0d4f8', '#d8e4ff', '#ffdcf0', '#ffc4dc'], sun: ['#fffbe6', '#ffb0c4'], haze: '#ffe0f0', rock: ['#e8b8e8', '#d890d0', '#f0a0c4'], lit: ['#ffd8ec', '#ffbcdc'], snow: ['#ffffff', '#ffe4f2'],
      water: ['#ffe8d0', '#d8a078', '#8a5038'], bank: ['#d8709c', '#ff9cc0'], lawn: ['#c8f4dc', '#6fc8b4'], cloud: ['#ffffff', '#ffe8f4', '#e0c4f0'], leaf: ['#ff5d8a', '#ffc0d4'] },
  },
  city: {
    range: 'city', trees: ['lamp', 'round', 'round'], hold: DARK, night: 0.55, sun: 'moon', flying: 'lanterns', flock: 'none', blooms: ['#ffd98a', '#ff8ac0', '#8ae0ff', '#ffffff'], drift: { shape: 'dot', colors: ['#ffe09a', '#ff9ad0', '#9ae4ff'], fall: -0.05, size: 0.014 }, sound: 'night',
    low: { sky: ['#0b1038', '#1b1f5c', '#3f2f7c', '#8a4690', '#e0708c'], sun: ['#fff8e4', '#ffd9b0'], haze: '#a04f90', rock: ['#4a3f88', '#2a2a68', '#1a1c4c'], lit: ['#ffd98a', '#8ae4ff'], snow: ['#ffffff', '#c0c0ff'],
      water: ['#c0608c', '#4a3888', '#161a4c'], bank: ['#0f1238', '#2a2f6c'], lawn: ['#3f6a78', '#12203c'], cloud: ['#8a6ab0', '#5a4890', '#2f2a68'], leaf: ['#173a4c', '#2f6a70'] },
  },
  wave: {
    range: 'wire', trees: ['palm'], ground: 'grid', bloom: 'none', hold: DARK, night: 0.4, sun: 'bands', flying: 'none', flock: 'none', clouds: false, dry: true, drift: { shape: 'dot', colors: ['#ff7ae0', '#6af0ff'], fall: -0.12, size: 0.014 }, sound: 'night',
    low: { sky: ['#12063a', '#2f0f6a', '#7a1f9c', '#e0389c', '#ff8a6a'], sun: ['#fff07a', '#ff2f8f'], haze: '#d83aa4', rock: ['#4a1f8a', '#2a1064', '#1a0a48'], lit: ['#ff5ac8', '#5ae8ff'], snow: ['#ffd0f4', '#a07aff'],
      water: ['#ff6ab0', '#7a2fb0', '#1f1060'], bank: ['#12083a', '#5a1f8c'], lawn: ['#4a1580', '#14083c'], cloud: ['#ff9ae0', '#b04ac0', '#4a2090'], leaf: ['#160a44', '#c83ab0'] },
  },
  volcano: {
    range: 'volcano', trees: ['rock'], ground: 'ash', bloom: 'stone', blooms: ['#ff7a2e', '#ffc04a', '#5a3a44', '#e0452a'], hold: DARK, night: 0.2, sun: 'sun', flying: 'none', flock: 'none', drift: { shape: 'dot', colors: ['#ffb04a', '#ff6a2e', '#ffe08a'], fall: -0.55, size: 0.018 }, sound: 'wind',
    low: { sky: ['#2a1030', '#5a1f3a', '#a0373a', '#ee6a35', '#ffb050'], sun: ['#ffeaa0', '#ff5a2a'], haze: '#d85a3a', rock: ['#7a3a4c', '#4a2438', '#331a2c'], lit: ['#c0503f', '#a03f38'], snow: ['#ffd060', '#ff7a2a'],
      water: ['#ffd05a', '#ff7a28', '#c0301a'], bank: ['#241424', '#5a2f38'], lawn: ['#6a4450', '#2a1828'], cloud: ['#c08078', '#8a4a50', '#4a2838'], leaf: ['#2a1626', '#6a3a40'] },
  },
  moon: {
    range: 'craters', trees: ['rock'], ground: 'dust', bloom: 'stone', blooms: ['#c8cfe4', '#8f98bc', '#aab4d4', '#dfe4f4'], hold: [1, 1, 1, 0.96, 0.9], night: 1, sun: 'planet', flying: 'saucers', flock: 'none', clouds: false, dry: true, drift: { shape: 'star', colors: ['#ffffff', '#bcd4ff'], fall: 0.02, size: 0.018 }, sound: 'night',
    low: { sky: ['#02030f', '#050a22', '#0b1236', '#161c4c', '#2a2f68'], sun: ['#7fd8ff', '#2f7fe0'], haze: '#3a4280', rock: ['#5a6494', '#7a84ae', '#646e9a'], lit: ['#8f9ac8', '#c0c8e4'], snow: ['#ffffff', '#c0c8e4'],
      water: ['#6af0e0', '#2fb0d0', '#123a78'], bank: ['#3a4270', '#8f98c0'], lawn: ['#c4cbe2', '#5a6492'], cloud: ['#dfe6ff', '#8f9acc', '#4a5490'], leaf: ['#4a527e', '#a4aed0'] },
  },
  reef: {
    range: 'reef', trees: ['coral', 'coral', 'rock'], ground: 'seabed', bloom: 'shell', blooms: ['#ffb0c8', '#fff0d8', '#ffc46a', '#c8a0ff'], hold: [1, 0.97, 0.9, 0.82, 0.74], flying: 'jellies', flock: 'fish', clouds: false, dry: true, drift: { shape: 'ring', colors: ['#dffaff'], fall: -0.5, size: 0.03 }, sound: 'sea',
    low: { sky: ['#0a4a94', '#1470b4', '#1f98c4', '#48c4cc', '#a0ecd8'], sun: ['#f4fffa', '#b0f4e4'], haze: '#6adccc', rock: ['#3aa8c0', '#1f7aa4', '#18608a'], lit: ['#7ae0d0', '#58c0c0'], snow: ['#ffffff', '#a0e8e0'],
      water: ['#8ae8dc', '#2a9cc0', '#0f4f90'], bank: ['#0f4f80', '#2a8aa4'], lawn: ['#f0dca0', '#5a9aa0'], cloud: ['#ffffff', '#c0f4ec', '#58b8cc'], leaf: ['#e04a7a', '#ff9a8a'] },
  },
};

const FIRST = LAYERS.map((l) => l.p);
/** The one on show. */
export const SCENE: Scenery & { id: string } = { ...base, id: 'lake' };

/** Goes to a place. Says whether that changed anything, as the paintings then have to be made again. */
export function goTo(id: string): boolean {
  if (id === SCENE.id) return false;
  delete SCENE.low; delete SCENE.drift; delete SCENE.dry;
  Object.assign(SCENE, base, SCENERY[id], { id });
  LAYERS.forEach((l, k) => { l.p = tinted(FIRST[k], SCENE.low, SCENE.hold[k]); });
  return true;
}
function tinted(p: Palette, low: Low | undefined, much: number): Palette {
  if (!low) return p;
  const to = { ...low, leaf: low.leaf ?? low.bank } as unknown as Record<string, string | string[]>;
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? blend(v, to[k] as string, much) : v.map((c: string, i: number) => blend(c, to[k][i], much))])) as unknown as Palette;
}

/* ---- What stands on the horizon ---- */

type R = () => number;
const fill = (c: Ctx, color: string, pts: P[]) => { c.fillStyle = color; c.beginPath(); for (const [x, y] of pts) c.lineTo(x, y); c.fill(); };
/** Rolling land from one side to the other. */
function roll(c: Ctx, color: string, w: number, base: number, at: (x: number) => number): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, base + 4);
  for (let i = 0; i <= 80; i++) c.lineTo((i / 80) * w, base - at(i / 80));
  c.lineTo(w, base + 4);
  c.fill();
}

/** Everything but the usual mountains, from the back forward. `base` is the far shore, `h` the whole screen. */
export function paintRange(c: Ctx, w: number, h: number, base: number, p: Palette, r: R): void {
  const pale = (color: string, t: number) => mixColor(color, p.haze, t);
  const hump = (x: number, at: number, wide: number, tall: number) => tall * Math.max(0, 1 - ((x - at) / wide) ** 2) ** 0.7;
  switch (SCENE.range) {
    case 'isles': {
      for (const [at, wide, tall, t] of [[0.2, 0.22, 0.07, 0.5], [0.92, 0.2, 0.1, 0.35], [0.03, 0.16, 0.05, 0.1]]) {
        roll(c, pale(p.rock[1], t), w, base, (x) => hump(x, at, wide, tall * h) + (hump(x, at, wide, 1) > 0 ? h * 0.003 * Math.sin(x * 90) : -4));
        roll(c, pale(p.lit[1], t), w, base, (x) => (x > at - wide * 0.1 ? hump(x, at + wide * 0.12, wide * 0.8, tall * 0.8 * h) : 0) - 2);
        c.fillStyle = pale(p.lawn[0], t * 0.6); // a strip of beach
        c.fillRect((at - wide) * w, base - h * 0.004, wide * 2 * w, h * 0.005);
      }
      break;
    }
    case 'mesa': {
      const butte = (x: number, wide: number, tall: number, t: number) => {
        const L = (x - wide / 2) * w, W = wide * w, T = tall * h, dark = pale(p.rock[1], t), lit = pale(p.lit[1], t);
        const lean = W * 0.16, slope = T * 0.32;
        fill(c, dark, [[L - lean * 1.8, base + 3], [L - lean * 0.3, base - slope], [L, base - T], [L + W * 0.3, base - T * 1.03], [L + W, base - T * 0.98], [L + W + lean * 0.3, base - slope], [L + W + lean * 1.8, base + 3]]);
        fill(c, lit, [[L + W * 0.55, base + 3], [L + W * 0.48, base - slope], [L + W * 0.52, base - T], [L + W, base - T * 0.98], [L + W + lean * 0.3, base - slope], [L + W + lean * 1.8, base + 3]]);
        for (let i = 0; i < 4; i++) { // layers of rock
          const y = base - T * (0.94 - i * 0.15);
          c.fillStyle = i % 2 ? pale(p.rock[2], t) : pale(p.snow[0], t + 0.2);
          c.globalAlpha = 0.34;
          c.fillRect(L, y, W, T * 0.045);
        }
        c.globalAlpha = 1;
        for (let i = 0; i < 5; i++) { const at = L + W * (0.12 + 0.19 * i); fill(c, dark, [[at, base - T * 0.96], [at + W * 0.03, base - T * 0.4], [at + W * 0.05, base - T * 0.92]]); }
      };
      for (const [x, wide, tall] of [[0.42, 0.13, 0.12], [0.66, 0.2, 0.09], [0.24, 0.08, 0.1]]) butte(x, wide, tall, 0.52);
      butte(0.96, 0.3, 0.24, 0.12);
      butte(0.08, 0.24, 0.2, 0.16);
      butte(0.3, 0.05, 0.15, 0.2);
      break;
    }
    case 'city': {
      for (const [row, t] of [[0, 0.42], [1, 0.12]] as const) {
        for (let x = -0.02 - row * 0.03; x < 1.02;) {
          const wide = 0.045 + r() * 0.06, edge = Math.abs(x + wide / 2 - 0.5) * 2, tall = (row ? 0.05 + 0.16 * edge : 0.12 + 0.1 * r()) * (0.65 + r() * 0.6);
          const L = x * w, W = wide * w, T = tall * h, color = pale(p.rock[row], t);
          c.fillStyle = color;
          c.fillRect(L, base - T, W + 1, T + 3);
          c.fillStyle = mixColor(color, p.sky[4], 0.16);
          c.fillRect(L + W * 0.82, base - T, W * 0.18, T + 3);
          const top = r();
          if (top < 0.3) { c.fillStyle = color; c.fillRect(L + W * 0.47, base - T - h * 0.03, W * 0.06, h * 0.03); c.fillStyle = '#ff5d6a'; c.fillRect(L + W * 0.42, base - T - h * 0.032, W * 0.16, h * 0.003); }
          else if (top < 0.55) fill(c, color, [[L, base - T], [L + W * 0.5, base - T - h * 0.02], [L + W, base - T]]);
          else if (top < 0.75) { c.fillStyle = color; c.fillRect(L + W * 0.2, base - T - h * 0.012, W * 0.6, h * 0.013); }
          const dx = w * 0.0125, dy = h * 0.0085;
          for (let wy = base - T + dy; wy < base - dy; wy += dy) for (let wx = L + dx * 0.6; wx < L + W - dx * 0.7; wx += dx) {
            const lit = r();
            if (lit > 0.42) continue;
            c.fillStyle = [p.lit[0], p.lit[0], p.lit[1], '#ff9ad0'][Math.floor(r() * 4)];
            c.globalAlpha = (row ? 0.9 : 0.5) * (0.5 + lit);
            c.fillRect(wx, wy, dx * 0.55, dy * 0.5);
          }
          c.globalAlpha = 1;
          x += wide + 0.004;
        }
      }
      break;
    }
    case 'sweets': {
      const scoops: [number, number, number, string, number][] = [[0.5, 0.2, 0.09, p.rock[0], 0.45], [0.22, 0.24, 0.17, p.rock[0], 0.3], [0.8, 0.26, 0.15, p.rock[1], 0.3], [0.02, 0.26, 0.21, p.rock[1], 0.08], [1.0, 0.28, 0.24, p.rock[2], 0.06]];
      for (const [x, wide, tall, color, t] of scoops) {
        const X = x * w, W = wide * w, T = tall * h, dome = (k: number, dy: number, q: string) => { c.fillStyle = q; c.beginPath(); c.ellipse(X, base + dy, W * k, T * k, 0, Math.PI, 0); c.fill(); };
        dome(1, 2, pale(color, t));
        c.save();
        c.beginPath(); c.ellipse(X, base + 2, W, T, 0, Math.PI, 0); c.clip();
        c.globalAlpha = 0.5; // the lit side
        c.fillStyle = pale(p.lit[1], t);
        c.beginPath(); c.ellipse(X + W * 0.25, base, W * 0.72, T * 0.86, 0, Math.PI, 0); c.fill();
        c.globalAlpha = 1;
        c.fillStyle = pale(p.snow[0], t * 0.6); // icing poured over the top
        c.beginPath();
        c.moveTo(X - W, base - T * 1.2);
        for (let i = 0; i <= 9; i++) { const u = (i / 9) * 2 - 1, y = base - T * (0.62 - 0.1 * (i % 2) * 1.8 - 0.1 * r()); const px = X + (u - 1 / 9) * W * 0.82; if (i) c.quadraticCurveTo(px, y + T * 0.12, X + u * W * 0.82, base - T * 0.62); else c.lineTo(X + u * W * 0.82, base - T * 0.62); }
        c.lineTo(X + W, base - T * 1.2);
        c.fill();
        for (let i = 0; i < 26; i++) { // sprinkles
          const a = r() * Math.PI, k = 0.72 + r() * 0.24;
          c.save();
          c.translate(X + Math.cos(a) * W * k * r(), base - Math.sin(0.9 + r() * 0.65) * T * k);
          c.rotate(r() * 3);
          c.fillStyle = pale(['#ff5d8a', '#5fd0c0', '#ffd04a', '#a07aff'][i % 4], t);
          c.fillRect(-w * 0.007, -w * 0.0022, w * 0.014, w * 0.0044);
          c.restore();
        }
        c.restore();
      }
      break;
    }
    case 'craters': {
      roll(c, pale(p.rock[0], 0.3), w, base, (x) => h * (0.05 + 0.03 * Math.sin(x * 7 + 1) + 0.012 * Math.sin(x * 19)));
      roll(c, p.rock[1], w, base, (x) => h * (0.03 + 0.05 * Math.abs(x - 0.45) + 0.014 * Math.sin(x * 11 + 2)));
      roll(c, p.lit[1], w, base, (x) => h * (0.022 + 0.05 * Math.abs(x - 0.47) + 0.014 * Math.sin(x * 11 + 2.2)) - 2);
      for (let i = 0; i < 9; i++) {
        const x = r() * w, y = base - r() * h * 0.022, s = w * (0.012 + r() * 0.026);
        c.fillStyle = p.rock[2]; c.beginPath(); c.ellipse(x, y, s, s * 0.32, 0, 0, 7); c.fill();
        c.fillStyle = p.snow[1]; c.beginPath(); c.ellipse(x, y + s * 0.12, s * 0.9, s * 0.2, 0, 0, Math.PI); c.fill();
      }
      break;
    }
    case 'volcano': {
      const cone = (x: number, wide: number, tall: number, t: number, hot: boolean) => {
        const X = x * w, W = wide * w, T = tall * h, m = 0.16;
        const side = (s: number): P[] => Array.from({ length: 9 }, (_, i): P => { const u = i / 8; return [X + s * W * (m + (1 - m) * u ** 1.5), base + 3 - T * (1 - u)]; });
        fill(c, pale(p.rock[1], t), [...side(-1).reverse(), ...side(1)]);
        fill(c, pale(p.lit[1], t), [[X + W * 0.02, base - T], ...side(1), [X + W * 0.34, base + 3], [X + W * 0.14, base - T * 0.45]]);
        if (!hot) return;
        c.fillStyle = p.snow[0]; c.beginPath(); c.ellipse(X, base - T, W * m, T * 0.03, 0, 0, 7); c.fill();
        c.lineCap = c.lineJoin = 'round';
        for (const [q, k] of [[p.snow[1], 1], [p.snow[0], 0.45]] as const) for (const [dx, long] of [[-0.09, 0.62], [0.03, 0.86], [0.12, 0.44]]) {
          c.strokeStyle = q; c.lineWidth = w * 0.017 * k; c.beginPath(); c.moveTo(X + dx * W, base - T);
          for (let i = 1; i <= 6; i++) c.lineTo(X + dx * W * (1 + i * 0.42) + Math.sin(i * 2 + dx * 40) * W * 0.03, base - T + (T * long * i) / 6);
          c.stroke();
        }
      };
      for (let i = 0; i < 16; i++) { // smoke
        const u = i / 15, s = w * (0.024 + 0.05 * u);
        c.globalAlpha = 0.72 * (1 - u) ** 0.8;
        c.fillStyle = pale(p.cloud[i % 2 ? 2 : 1], 0.18);
        c.beginPath(); c.arc(w * (0.28 - 0.17 * u ** 1.4 + 0.02 * Math.sin(i * 2)), base - h * (0.235 + 0.062 * u), s, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
      cone(0.9, 0.34, 0.12, 0.4, false);
      cone(0.28, 0.42, 0.24, 0.08, true);
      roll(c, p.rock[2], w, base, (x) => h * (0.012 + 0.03 * Math.abs(x - 0.55) + 0.008 * Math.sin(x * 23) + 0.004 * Math.sin(x * 71)));
      break;
    }
    case 'temple': {
      roll(c, pale(p.rock[0], 0.45), w, base, (x) => h * (0.11 + 0.035 * Math.sin(x * 6 + 0.5) + 0.01 * Math.sin(x * 17)));
      roll(c, pale(p.rock[1], 0.32), w, base, (x) => h * (0.06 + 0.03 * Math.sin(x * 5 + 2.4) + 0.008 * Math.abs(Math.sin(x * 40))));
      const X = w * 0.27, step = h * 0.027;
      for (let i = 0; i < 6; i++) {
        const W = w * (0.23 - i * 0.034), y = base - h * 0.015 - i * step;
        c.fillStyle = pale(p.rock[1], 0.12); c.fillRect(X - W, y - step, W * 2, step + 2);
        c.fillStyle = pale(p.lit[1], 0.1); c.fillRect(X + W * 0.1, y - step, W * 0.9, step + 2);
        c.fillStyle = pale(p.lit[0], 0.05); c.fillRect(X - W, y - step, W * 2, step * 0.14);
      }
      c.fillStyle = pale(p.rock[1], 0.1); c.fillRect(X - w * 0.036, base - h * 0.015 - step * 7.1, w * 0.072, step * 1.2);
      c.fillStyle = p.bank[0]; c.fillRect(X - w * 0.012, base - h * 0.015 - step * 6.8, w * 0.024, step * 0.85);
      c.fillStyle = pale(p.snow[0], 0.25); c.fillRect(X - w * 0.022, base - h * 0.015 - step * 6, w * 0.044, step * 6); // the stairs
      c.fillStyle = pale(p.rock[1], 0.3); for (let i = 0; i < 18; i++) c.fillRect(X - w * 0.022, base - h * 0.015 - step * (i / 3 + 0.12), w * 0.044, step * 0.1);
      for (const [k, dy] of [[p.rock[2], 0.004], [mixColor(p.rock[2], p.lit[1], 0.3), -0.006]] as const) { // the canopy in front
        c.fillStyle = k;
        c.beginPath();
        for (let i = 0; i <= 34; i++) { const x = (i / 34) * w, s = w * (0.022 + 0.02 * r()), y = base - h * (0.008 + 0.03 * Math.abs(i / 34 - 0.5) + dy); c.moveTo(x + s, y); c.arc(x, y, s, 0, 7); }
        c.fill();
      }
      break;
    }
    case 'fields': {
      roll(c, pale(p.rock[0], 0.5), w, base, (x) => h * (0.12 + 0.03 * Math.sin(x * 5 + 2)));
      roll(c, pale(p.rock[1], 0.32), w, base, (x) => h * (0.08 + 0.028 * Math.sin(x * 4.4 + 0.2)));
      const front = (x: number) => h * (0.035 + 0.02 * Math.sin(x * 5 + 1.2));
      roll(c, pale(p.rock[2], 0.12), w, base, front);
      const X = w * 0.22, Y = base - h * 0.098; // a windmill
      fill(c, pale('#fff3e0', 0.15), [[X - w * 0.022, Y + h * 0.05], [X - w * 0.014, Y], [X + w * 0.014, Y], [X + w * 0.022, Y + h * 0.05]]);
      fill(c, pale('#c8553f', 0.15), [[X - w * 0.018, Y], [X, Y - h * 0.014], [X + w * 0.018, Y]]);
      c.strokeStyle = pale('#6a4a50', 0.15); c.lineWidth = w * 0.006;
      for (let i = 0; i < 4; i++) { const a = 0.5 + (i * Math.PI) / 2; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * w * 0.05, Y + Math.sin(a) * w * 0.05); c.stroke(); }
      break;
    }
    case 'reef': {
      for (const [t, k, s] of [[0.55, 1, 0], [0.25, 0.8, 3]]) {
        roll(c, pale(p.rock[k < 1 ? 1 : 0], t), w, base, (x) => h * k * (0.05 + 0.1 * Math.max(0, Math.sin(x * 7 + s)) ** 3 + 0.12 * Math.abs(x - 0.5) + 0.012 * Math.sin(x * 31 + s)));
      }
      c.lineCap = 'round';
      for (let i = 0; i < 22; i++) { // weed waving from the bottom
        const x = r() * w, tall = h * (0.03 + 0.07 * Math.abs(x / w - 0.5) * 2 * r() + 0.02);
        c.strokeStyle = pale(i % 3 ? p.lit[1] : p.leaf[0], 0.35); c.lineWidth = w * 0.01;
        c.beginPath(); c.moveTo(x, base); c.bezierCurveTo(x - w * 0.02, base - tall * 0.4, x + w * 0.025, base - tall * 0.6, x + w * 0.005, base - tall); c.stroke();
      }
      break;
    }
    case 'wire': {
      const ridge = (at: number[], t: number, color: string, line: string) => {
        const pts = at.map((y, i): P => [(i / (at.length - 1)) * w, base - y * h]);
        fill(c, pale(color, t), [[0, base + 3], ...pts, [w, base + 3]]);
        c.strokeStyle = line; c.lineWidth = w * 0.0034; c.lineJoin = 'round';
        c.beginPath();
        pts.forEach(([x, y], i) => { if (i) c.lineTo(x, y); else c.moveTo(x, y); });
        for (let i = 1; i < pts.length - 1; i++) { c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i][0] + (i % 2 ? -1 : 1) * w * 0.02, base); c.moveTo(pts[i][0], pts[i][1]); c.lineTo((pts[i][0] + pts[i + 1][0]) / 2, base); }
        c.stroke();
      };
      ridge([0.13, 0.17, 0.09, 0.12, 0.06, 0.04, 0.05, 0.035, 0.06, 0.12, 0.1, 0.18, 0.14], 0.3, p.rock[0], mixColor(p.lit[0], p.rock[0], 0.35));
      ridge([0.16, 0.08, 0.11, 0.04, 0.05, 0.015, 0.02, 0.012, 0.03, 0.05, 0.09, 0.07, 0.15], 0.02, p.rock[1], p.lit[1]);
      break;
    }
  }
}

/** A tree standing on 0,0 and one unit tall: its trunk, its crown and the side the sun is on. */
export interface Plant { trunk?: Path2D; body: Path2D; lit: Path2D }
export function plant(kind: Exclude<Tree, 'pine'>, r: R): Plant {
  const trunk = new Path2D(), body = new Path2D(), lit = new Path2D();
  const ball = (q: Path2D, x: number, y: number, s: number) => { q.moveTo(x + s, y); q.arc(x, y, s, 0, 7); };
  const bar = (q: Path2D, x: number, y: number, X: number, Y: number, a: number, b = a) => { const d = Math.hypot(X - x, Y - y) || 1, nx = -(Y - y) / d, ny = (X - x) / d; q.moveTo(x + nx * a, y + ny * a); q.lineTo(X + nx * b, Y + ny * b); q.lineTo(X - nx * b, Y - ny * b); q.lineTo(x - nx * a, y - ny * a); q.closePath(); };
  if (kind === 'round') {
    bar(trunk, 0, 0.03, 0.02, -0.5, 0.032, 0.016);
    bar(trunk, 0, -0.28, 0.14, -0.55, 0.014);
    bar(trunk, 0, -0.32, -0.13, -0.56, 0.014);
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + r() * 0.4, x = Math.cos(a) * 0.2, y = -0.66 + Math.sin(a) * 0.17, s = 0.12 + r() * 0.05; ball(body, x, y, s); if (x > -0.1) ball(lit, x + 0.035, y - 0.035, s * 0.66); }
    ball(body, 0, -0.68, 0.2);
  } else if (kind === 'cypress') {
    body.ellipse(0, -0.5, 0.08, 0.52, 0, 0, 7);
    lit.ellipse(0.022, -0.48, 0.044, 0.44, 0, 0, 7);
  } else if (kind === 'palm') {
    const lean = (r() - 0.5) * 0.36, top: P = [lean, -0.72];
    let was: P = [0, 0.03];
    for (let i = 1; i <= 8; i++) { const u = i / 8, now: P = [lean * u * u, -0.75 * u + 0.03]; bar(trunk, ...was, ...now, 0.026 - 0.012 * u); was = now; }
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * (0.02 + (i / 8) * 0.96) + (r() - 0.5) * 0.15, long = 0.3 + r() * 0.08, x = top[0] + Math.cos(a) * long, y = top[1] + Math.sin(a) * long * 0.62 + 0.13 * Math.abs(Math.cos(a)) + 0.02;
      const mx = top[0] + Math.cos(a) * long * 0.55, my = top[1] + Math.sin(a) * long * 0.62 - 0.07;
      const q = Math.cos(a) > -0.2 ? lit : body;
      for (const [to, k] of [[body, 0.05], [q, 0.022]] as const) { to.moveTo(...top); to.quadraticCurveTo(mx, my - k, x, y); to.quadraticCurveTo(mx, my + k, ...top); }
    }
  } else if (kind === 'cactus') {
    const arm = (q: Path2D, k: number, dx: number) => {
      const s = 0.062 * k;
      bar(q, dx, 0.03, dx, -0.62, s); ball(q, dx, -0.62, s);
      for (const [d, y, t] of [[-1, -0.24, 0.2], [1, -0.34, 0.2]]) { bar(q, dx, y, dx + d * 0.16, y, s * 0.72); ball(q, dx + d * 0.16, y, s * 0.72); bar(q, dx + d * 0.16, y, dx + d * 0.16, y - t, s * 0.72); ball(q, dx + d * 0.16, y - t, s * 0.72); }
    };
    arm(body, 1, 0);
    arm(lit, 0.42, 0.02);
  } else if (kind === 'lolly') {
    bar(trunk, 0, 0.03, 0, -0.6, 0.014);
    ball(body, 0, -0.74, 0.2);
    for (let k = 0; k < 3; k++) { const a = k * 2.094; for (let i = 0; i <= 9; i++) { const u = i / 9; lit[i ? 'lineTo' : 'moveTo'](Math.cos(a + u * 2.4) * u * 0.2, -0.74 + Math.sin(a + u * 2.4) * u * 0.2); } for (let i = 9; i >= 0; i--) { const u = i / 9; lit.lineTo(Math.cos(a + 0.95 + u * 2.4) * u * 0.2, -0.74 + Math.sin(a + 0.95 + u * 2.4) * u * 0.2); } }
  } else if (kind === 'lamp') {
    bar(trunk, 0, 0.03, 0, -0.62, 0.011);
    bar(trunk, 0, -0.62, 0.1, -0.68, 0.009);
    ball(lit, 0.11, -0.66, 0.03);
  } else if (kind === 'coral') {
    const grow = (x: number, y: number, a: number, long: number, wide: number, left: number) => {
      const X = x + Math.cos(a) * long, Y = y + Math.sin(a) * long;
      bar(body, x, y, X, Y, wide, wide * 0.8); ball(body, X, Y, wide * 0.82);
      if (Math.cos(a) > -0.25) { bar(lit, x + wide * 0.3, y, X + wide * 0.3, Y, wide * 0.36, wide * 0.3); ball(lit, X + wide * 0.2, Y - wide * 0.1, wide * 0.4); }
      if (left) for (const d of [-0.5, 0.45]) grow(X, Y, a + d + (r() - 0.5) * 0.3, long * 0.72, wide * 0.74, left - 1);
    };
    grow(0, 0.03, -Math.PI / 2, 0.24, 0.045, 3);
  } else {
    const h = 0.42 + r() * 0.3;
    body.moveTo(-0.24, 0.03); body.lineTo(-0.17, -h * 0.6); body.lineTo(-0.03, -h); body.lineTo(0.12, -h * 0.75); body.lineTo(0.23, 0.03);
    lit.moveTo(-0.03, -h); lit.lineTo(0.12, -h * 0.75); lit.lineTo(0.23, 0.03); lit.lineTo(0.06, 0.03); lit.lineTo(0.02, -h * 0.5);
  }
  return { trunk, body, lit };
}

/** What the near ground is made of, over plain colour. Units are m, y up, from `top` down `deep`, `wide` to either side. */
export function texture(c: Ctx, p: Palette, wide: number, top: number, deep: number, r: R, tiled = false): void {
  const light = mixColor(p.lawn[0], '#ffffff', 0.5), dark = mixColor(p.lawn[0], p.lawn[1], 0.7), y0 = () => top - 0.08 - r() ** 0.8 * (deep - 0.2);
  c.lineCap = 'round';
  switch (SCENE.ground) {
    case 'sand': case 'seabed':
      for (let i = 0; i < 26; i++) { // ripples
        const x = (r() * 2 - 1) * wide, y = y0(), long = 0.3 + r() * 0.8;
        c.strokeStyle = i % 2 ? light : dark; c.globalAlpha = 0.34; c.lineWidth = 0.02;
        c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + long * 0.3, y + 0.04, x + long * 0.6, y - 0.04, x + long, y + 0.01); c.stroke();
      }
      c.globalAlpha = 0.5;
      for (let i = 0; i < 220; i++) { c.fillStyle = i % 2 ? light : dark; c.fillRect((r() * 2 - 1) * wide, y0(), 0.014, 0.011); }
      break;
    case 'snow':
      for (let i = 0; i < 16; i++) { const x = (r() * 2 - 1) * wide, y = y0(), s = 0.25 + r() * 0.6; c.globalAlpha = 0.4; c.fillStyle = dark; c.beginPath(); c.ellipse(x, y, s, s * 0.09, 0, 0, 7); c.fill(); c.globalAlpha = 0.8; c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(x + 0.02, y + 0.028, s, s * 0.09, 0, 0, 7); c.fill(); }
      c.fillStyle = '#ffffff';
      for (let i = 0; i < 50; i++) glyph(c, 'star', (r() * 2 - 1) * wide, y0(), 0.008 + r() * 0.014);
      break;
    case 'icing':
      for (let i = 0; i < 130; i++) { c.save(); c.translate((r() * 2 - 1) * wide, y0()); c.rotate(r() * 3); c.globalAlpha = 0.9; c.fillStyle = [...SCENE.blooms, '#ffffff'][i % 5]; c.beginPath(); c.roundRect(-0.034, -0.01, 0.068, 0.02, 0.01); c.fill(); c.restore(); }
      break;
    case 'dust': case 'ash':
      for (let i = 0; i < 26; i++) {
        const x = (r() * 2 - 1) * wide, y = y0(), s = 0.06 + r() ** 2 * 0.3;
        c.globalAlpha = 0.55; c.fillStyle = dark; c.beginPath(); c.ellipse(x, y, s, s * 0.32, 0, 0, 7); c.fill();
        c.globalAlpha = 0.5; c.strokeStyle = light; c.lineWidth = 0.014; c.beginPath(); c.ellipse(x, y, s, s * 0.32, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      }
      if (SCENE.ground === 'ash') for (const [q, k] of [[p.snow[1], 0.036], [p.snow[0], 0.014]] as const) { // cracks with fire in them
        const s = seededCracks(); c.globalAlpha = 0.85; c.strokeStyle = q; c.lineWidth = k; c.lineJoin = 'round';
        c.beginPath();
        for (let i = 0; i < 9; i++) { let x = (s() * 2 - 1) * wide, y = top - 0.15 - s() * (deep - 0.4); c.moveTo(x, y); for (let n = 0; n < 5; n++) { x += 0.08 + s() * 0.16; y += (s() - 0.5) * 0.12; c.lineTo(x, y); } }
        c.stroke();
      }
      break;
    case 'grid':
      for (const [q, k, a] of [[p.lit[0], 0.05, 0.3], [p.lit[0], 0.014, 1]] as const) {
        c.strokeStyle = q; c.lineWidth = k; c.globalAlpha = a;
        c.beginPath();
        for (let y = top - 0.02, d = 0.1; y > top - deep; y -= d, d *= 1.18) { c.moveTo(-wide, y); c.lineTo(wide, y); }
        // Straight down where the ground repeats, as beside the track; otherwise spreading as they come nearer.
        if (tiled) for (let x = 0.2; x < wide; x += 0.4) { c.moveTo(x, top - 0.02); c.lineTo(x, top - deep); }
        else for (let i = -14; i <= 14; i++) { c.moveTo(i * 0.36, top - 0.02); c.lineTo(i * 0.36 * (1 + deep * 0.42), top - deep); }
        c.stroke();
      }
      break;
  }
  c.globalAlpha = 1;
}
function seededCracks(): R { let s = 77; return () => ((s = (s * 48271) % 2147483647) / 2147483647); }
