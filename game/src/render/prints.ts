import type { Vec } from '../sim/body';
import type { Ctx } from './brush';

export type Print = 'plain' | (string & {});
/**
 * A tube of cloth: from `from` along `along`, `v0`..`v1` metres down the garment, half as wide as `wide` says at each
 * of them. `ct`, `st` turn it. A print is pinned to the cloth, so it goes round with it and never needs a clip.
 */
export interface Tube { from: Vec; along: Vec; v0: number; v1: number; wide(v: number): number; ct: number; st: number; phase?: number; deep?: number; hem?: boolean }

type Shape = [number, number][];
const curve = (n: number, f: (a: number, i: number) => number, turn = 0): Shape => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + turn, r = f(a, i); return [Math.cos(a) * r, Math.sin(a) * r]; });
const SHAPES: Record<string, Shape> = {
  dot: curve(12, () => 1),
  star: curve(10, (_, i) => (i % 2 ? 0.45 : 1), Math.PI / 2),
  flower: curve(20, (a) => 0.76 + 0.26 * Math.cos(a * 5)),
  heart: Array.from({ length: 16 }, (_, i): [number, number] => { const a = (i / 16) * Math.PI * 2; return [0.94 * Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]; }),
  bolt: [[0.15, 1], [-0.55, -0.15], [-0.05, -0.1], [-0.2, -1], [0.55, 0.2], [0.05, 0.15], [0.4, 1]],
  leaf: [[-1, 0], [-0.4, 0.4], [0.3, 0.42], [1, 0], [0.3, -0.42], [-0.4, -0.4]],
  blob: curve(12, (a) => 0.82 + 0.16 * Math.cos(a * 2 + 1) + 0.12 * Math.sin(a * 3)),
  diamond: [[0, 1], [0.62, 0], [0, -1], [-0.62, 0]],
  slash: [[-1, 0.3], [-0.2, 0.36], [1, -0.1], [0.1, -0.12], [-1, -0.2]],
  bar: [[-1, 0.36], [1, 0.36], [1, -0.36], [-1, -0.36]],
  moon: [...Array.from({ length: 9 }, (_, i): [number, number] => { const a = -2.9 + i * 0.333; return [Math.cos(a), Math.sin(a) + 0.4]; }), ...Array.from({ length: 6 }, (_, i): [number, number] => { const a = -0.5 - i * 0.43; return [Math.cos(a) * 0.9, Math.sin(a) * 0.42 + 0.36]; })],
  cloud: [[-1, -0.35], [-1.05, 0], [-0.75, 0.2], [-0.5, 0.18], [-0.35, 0.52], [0.05, 0.6], [0.35, 0.4], [0.45, 0.2], [0.8, 0.22], [1.05, -0.05], [0.95, -0.35]],
};
/** One piece of a motif: its shape, size and place in it, in m, and its colour ('' is the trim). */
type Bit = [shape: string, r: number, color: string, x?: number, y?: number, turn?: number];
interface Motif { gap: number; kinds: Bit[][]; turn?: number; jitter?: number }
interface Band { every: number; wide: number; color: string; at?: number; alpha?: number }
interface Pattern { motif?: Motif[]; hoops?: Band[]; stripes?: Band[]; checks?: number; ground?: string; flames?: boolean }

const RAINBOW = ['#ff5d5d', '#ffa24a', '#ffe15c', '#5ecf7a', '#4a9bff', '#a56bff'];
const petals = (color: string, heart: string): Bit[] => [['leaf', 0.026, '#2f9a68', 0.042, -0.026, -0.7], ['flower', 0.04, color], ['dot', 0.0135, heart]];
const PATTERNS: Record<string, Pattern> = {
  stripes: { stripes: [{ every: 0.1, wide: 0.034, color: '' }] },
  hoops: { hoops: [{ every: 0.088, wide: 0.036, color: '' }] },
  pins: { stripes: [{ every: 0.05, wide: 0.007, color: '' }] },
  gingham: { stripes: [{ every: 0.07, wide: 0.035, color: '', alpha: 0.45 }], hoops: [{ every: 0.07, wide: 0.035, color: '', alpha: 0.45 }] },
  checker: { checks: 0.05 },
  plaid: { stripes: [{ every: 0.13, wide: 0.044, color: '', alpha: 0.5 }, { every: 0.13, wide: 0.007, color: '#fff3d6', at: 0.065 }], hoops: [{ every: 0.13, wide: 0.044, color: '', alpha: 0.5 }, { every: 0.13, wide: 0.007, color: '#fff3d6', at: 0.065 }] },
  argyle: { motif: [{ gap: 0.09, kinds: [[['diamond', 0.052, '']]] }, { gap: 0.09, kinds: [[['diamond', 0.012, '#ffffff']]] }] },
  dots: { motif: [{ gap: 0.088, kinds: [[['dot', 0.021, '']]] }] },
  stars: { motif: [{ gap: 0.105, kinds: [[['star', 0.038, '']]], turn: 0.5 }] },
  hearts: { motif: [{ gap: 0.1, kinds: [[['heart', 0.03, '']]], turn: 0.3 }] },
  bolts: { motif: [{ gap: 0.105, kinds: [[['bolt', 0.043, '']]], turn: 0.25 }] },
  flowers: { motif: [{ gap: 0.118, kinds: [petals('#ffffff', '#ff8a4c'), petals('#ffd34f', '#e8622f')], turn: 1.2 }] },
  cherries: { motif: [{ gap: 0.095, kinds: [[['leaf', 0.013, '#3f9a55', 0.006, 0.02, 0.5], ['bar', 0.012, '#3f9a55', -0.006, 0.01, 1.1], ['bar', 0.012, '#3f9a55', 0.009, 0.008, 1.9], ['dot', 0.0135, '#e0283f', -0.012, -0.008], ['dot', 0.0135, '#e0283f', 0.014, -0.011]]], turn: 0.4 }] },
  bananas: { motif: [{ gap: 0.11, kinds: [[['moon', 0.044, '#ffd53d']]], turn: 1.6 }] },
  smileys: { motif: [{ gap: 0.105, kinds: [[['dot', 0.027, '#ffd53d'], ['dot', 0.0042, '#3a2408', -0.009, 0.007], ['dot', 0.0042, '#3a2408', 0.009, 0.007], ['moon', 0.013, '#3a2408', 0, -0.004]]] }] },
  camo: { ground: '#6f8a4e', motif: [{ gap: 0.09, kinds: [[['blob', 0.046, '#3e5a34']], [['blob', 0.036, '#a48a5c']]], turn: 3, jitter: 0.03 }, { gap: 0.12, kinds: [[['blob', 0.03, '#2a3428']]], turn: 3, jitter: 0.04 }] },
  leopard: { motif: [{ gap: 0.062, kinds: [[['blob', 0.021, '#3a2012'], ['blob', 0.0105, '#c98a4a', 0.002, 0.002]], [['blob', 0.016, '#3a2012'], ['blob', 0.007, '#c98a4a', 0.002, 0]]], turn: 3, jitter: 0.014 }] },
  cow: { motif: [{ gap: 0.13, kinds: [[['blob', 0.05, '#23222b']], [['blob', 0.032, '#23222b']]], turn: 3, jitter: 0.03 }] },
  tiger: { motif: [{ gap: 0.084, kinds: [[['slash', 0.062, '#2a1712']], [['slash', 0.062, '#2a1712', 0, 0, Math.PI]]] }] },
  tiedye: { ground: '#ff9ec7', motif: [{ gap: 0.12, kinds: ['#ffd76a', '#8fe6c8', '#8fc0ff', '#c8a2ff'].map((q): Bit[] => [['blob', 0.062, q]]), turn: 3, jitter: 0.05 }, { gap: 0.16, kinds: [[['blob', 0.02, '#ffffff']]], turn: 3, jitter: 0.06 }] },
  galaxy: { ground: '#241c58', motif: [{ gap: 0.15, kinds: [[['blob', 0.05, '#5a35a0']], [['blob', 0.04, '#2f66b8']]], turn: 3, jitter: 0.04 }, { gap: 0.08, kinds: [[['star', 0.014, '#ffffff']], [['dot', 0.005, '#ffe9a8']], [['dot', 0.0065, '#bfe0ff']]], turn: 1, jitter: 0.03 }] },
  flames: { flames: true },
  confetti: { motif: [{ gap: 0.07, kinds: ['#ff5d7a', '#ffd34f', '#4fcf9f', '#3f9bff', '#b06bff', '#ff8a4c'].map((q): Bit[] => [['bar', 0.019, q]]), turn: 3, jitter: 0.012 }] },
  clouds: { motif: [{ gap: 0.125, kinds: [[['cloud', 0.042, '#ffffff']]], jitter: 0.012 }] },
  rainbow: { hoops: RAINBOW.map((color, i) => ({ every: 0.24, wide: 0.041, color, at: i * 0.04 })) },
};
/** Some prints dye all of the cloth. */
export const ground = (print: Print): string | undefined => PATTERNS[print]?.ground;
export const PRINTS = Object.keys(PATTERNS);

const listed = new Map<Motif, [number, string][]>();
/** Every colour of every layer of a motif, from the bottom up. */
function passes(m: Motif): [number, string][] {
  let list = listed.get(m);
  if (!list) {
    list = [];
    for (let k = 0; k < 6; k++) for (const q of new Set(m.kinds.map((bits) => bits[k]?.[2]))) if (q !== undefined) list.push([k, q]);
    listed.set(m, list);
  }
  return list;
}
/** The same muddle every time. */
const chance = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Lays a print over a tube. All of one colour goes down in one go. */
export function drawPrint(c: Ctx, print: Print, ink: string, t: Tube): void {
  const pattern = PATTERNS[print];
  if (!pattern) return;
  const { from, along, v0, v1, ct, st, phase = 0, deep = 1 } = t, side = { x: along.y, y: -along.x };
  const px = (x: number, v: number) => from.x + along.x * (v - v0) + side.x * x, py = (x: number, v: number) => from.y + along.y * (v - v0) + side.y * x;
  const mean = t.wide((v0 + v1) / 2), round = Math.PI * 2 * mean;
  const quad = (a: number, b: number, v: number, w: number, a2 = a, b2 = b) => { // across the cloth, or down it
    c.moveTo(px(a, v), py(a, v)); c.lineTo(px(b, v), py(b, v)); c.lineTo(px(b2, w), py(b2, w)); c.lineTo(px(a2, w), py(a2, w)); c.closePath();
  };
  /** Where a line down the cloth is across it, held at the edge once it has gone round. */
  const across = (turn: number) => { const z = ct * Math.sin(turn) - st * Math.cos(turn), x = ct * Math.cos(turn) * deep + st * Math.sin(turn); return z > 0 ? x : Math.sign(x) * 1.02; };
  const lines = (band: Band, f: () => void) => { c.globalAlpha = band.alpha ?? 1; c.fillStyle = band.color || ink; c.beginPath(); f(); c.fill(); c.globalAlpha = 1; };
  const held = c.globalAlpha;
  if (held < 1 && (pattern.hoops || pattern.stripes)) return; // half gone behind the body
  for (const band of pattern.hoops ?? []) lines(band, () => {
    for (let i = Math.floor((v0 - (band.at ?? 0)) / band.every) - 1; i * band.every + (band.at ?? 0) < v1; i++) {
      const a = Math.max(v0, i * band.every + (band.at ?? 0)), b = Math.min(v1, i * band.every + (band.at ?? 0) + band.wide);
      if (b > a) quad(-t.wide(a), t.wide(a), a, b, -t.wide(b), t.wide(b));
    }
  });
  for (const band of pattern.stripes ?? []) lines(band, () => {
    const n = Math.max(3, Math.round(round / band.every)), half = (band.wide / mean / 2);
    for (let i = 0; i < n; i++) {
      const turn = (i / n) * Math.PI * 2 + phase + (band.at ?? 0) / mean;
      if (ct * Math.sin(turn) - st * Math.cos(turn) < -half) continue;
      const a = across(turn - half), b = across(turn + half);
      quad(a * t.wide(v0), b * t.wide(v0), v0, v1, a * t.wide(v1), b * t.wide(v1));
    }
  });
  if (pattern.checks) lines({ every: 0, wide: 0, color: '' }, () => {
    const size = pattern.checks!, n = 2 * Math.max(2, Math.round(round / size / 2));
    for (let i = Math.floor(v0 / size); i * size < v1; i++) for (let k = 0; k < n; k++) {
      const turn = (k / n) * Math.PI * 2 + phase, next = turn + (Math.PI * 2) / n, mid = (turn + next) / 2;
      if ((i + k) % 2 || ct * Math.sin(mid) - st * Math.cos(mid) < -0.3) continue;
      const a = Math.max(v0, i * size), b = Math.min(v1, (i + 1) * size), l = across(turn), r = across(next);
      if (b > a) quad(l * t.wide(a), r * t.wide(a), a, b, l * t.wide(b), r * t.wide(b));
    }
  });
  if (pattern.flames && t.hem) for (const [color, k] of [['#ff6a2b', 1], ['#ffd04a', 0.58]] as const) lines({ every: 0, wide: 0, color }, () => { // licking up from the hem
    const n = Math.max(4, Math.round(round / 0.075));
    for (let i = 0; i < n; i++) {
      const turn = ((i + 0.5) / n) * Math.PI * 2 + phase, half = (Math.PI / n) * (0.4 + 0.6 * k) * 1.1;
      if (ct * Math.sin(turn) - st * Math.cos(turn) < -0.2) continue;
      const at = (q: number, up: number) => { const v = v1 - up * k, x = across(turn + q * half) * t.wide(v); return [px(x, v), py(x, v)] as const; }, tall = [0.17, 0.11, 0.14][i % 3];
      c.moveTo(...at(-1, 0));
      c.quadraticCurveTo(...at(-1.15, tall * 0.5), ...at(0.25, tall));
      c.quadraticCurveTo(...at(0.3, tall * 0.62), ...at(0.7, tall * 0.5));
      c.quadraticCurveTo(...at(1.15, tall * 0.3), ...at(1, 0));
      c.closePath();
    }
  });
  for (const m of pattern.motif ?? []) {
    const n = Math.max(3, Math.round(round / m.gap)), step = m.gap * 0.8, spots: { x: number; w: number; v: number; z: number; turn: number; kind: Bit[] }[] = [];
    for (let i = Math.ceil(v0 / step - 0.99); i * step < v1 + step; i++) for (let k = 0; k < n; k++) {
      const j = m.jitter ?? 0, v = i * step + (chance(i, k) - 0.5) * j;
      if (v < v0 || v >= v1) continue; // belongs to the next piece of cloth
      const turn = ((k + (i % 2 ? 0.5 : 0)) / n) * Math.PI * 2 + phase + ((chance(k, i) - 0.5) * j) / mean, z = ct * Math.sin(turn) - st * Math.cos(turn);
      if (z < 0.06) continue;
      spots.push({ w: t.wide(v), x: (ct * Math.cos(turn) * deep + st * Math.sin(turn)) * t.wide(v), v, z, turn: (chance(i + 7, k) - 0.5) * (m.turn ?? 0) * 2, kind: m.kinds[(((i + k) % m.kinds.length) + m.kinds.length) % m.kinds.length] });
    }
    // Layer by layer and colour by colour, so a whole sleeve is a handful of fills.
    for (const [layer, color] of passes(m)) {
      let any = false;
      for (const s of spots) {
        const bit = s.kind[layer];
        if (!bit || bit[2] !== color) continue;
        if (!any) { any = true; c.fillStyle = color || ink; c.beginPath(); }
        const [shape, r, , bx = 0, by = 0, turn = 0] = bit, cs = Math.cos(s.turn), sn = Math.sin(s.turn), cb = Math.cos(turn) * r, sb = Math.sin(turn) * r, points = SHAPES[shape];
        for (let i = 0; i < points.length; i++) {
          const [x, y] = points[i], a = bx + x * cb - y * sb, b = by + x * sb + y * cb, X = Math.max(-s.w, Math.min(s.w, s.x + (a * cs - b * sn) * s.z)), V = s.v - a * sn - b * cs - v0;
          const qx = from.x + along.x * V + side.x * X, qy = from.y + along.y * V + side.y * X;
          if (i) c.lineTo(qx, qy); else c.moveTo(qx, qy);
        }
        c.closePath();
      }
      if (any) c.fill();
    }
  }
}
