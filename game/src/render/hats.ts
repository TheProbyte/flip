import type { Vec } from '../sim/body';
import { dot, limb, poly, smooth, SHADE, SUN, type Ctx } from './brush';
import { BODY, mixColor } from './palette';

/** 'main' is the colour the player chose, 'dark' and 'light' go with it, anything else is its own colour. */
type Tone = string;
type Spot = [turn: number, out: number, y: number]; // round the head from the nose, from its middle, and up. In heads.
/** A ball, or a tapered piece from one spot to another. It goes round with the head. */
interface Bit { at: Spot; to?: Spot; r: [number, number]; tone: Tone; lining?: Tone; spin?: number }
export interface Hat {
  covers?: boolean; // hair under it lies flat
  cowl?: boolean; // a hood right over the head, with the face looking out
  glass?: boolean; // a bowl over the whole head
  solids?: { edge: [r: number, y: number][]; tone: Tone; soft?: boolean; gores?: [number, Tone] }[]; // round things: half widths from the bottom up
  brim?: [r: number, y: number, thick: number, tone: Tone];
  bands?: [r: number, y: number, wide: number, tone: Tone][];
  board?: [r: number, y: number];
  ring?: [r: number, y: number];
  bits?: Bit[];
}

const PI = Math.PI;
const pair = (turn: number, f: (turn: number) => Bit): Bit[] => [f(turn), f(-turn)];
const ball = (at: Spot, r: number, tone: Tone): Bit => ({ at, r: [r, r], tone });
const eyes = (turn: number, out: number, y: number, r: number): Bit[] => pair(turn, (t) => ball([t, out, y], r, '#fffdf2')).concat(pair(turn * 0.86, (t) => ball([t, out + r * 0.75, y + r * 0.1], r * 0.5, '#1c1a28')));
const around = (n: number, f: (turn: number, i: number) => Bit): Bit[] => Array.from({ length: n }, (_, i) => f((i / n) * 2 * PI, i));
const ears = (turn: number, y: number, r: [number, number], long: number, lining: Tone, lean = 0.25): Bit[] => pair(turn, (t) => ({ at: [t, 0.62, y], to: [t, 0.62 + lean, y + long], r, tone: 'main', lining }));

export const HATS: Record<string, Hat> = {
  // Hoods with a face looking out
  frog: { cowl: true, bits: [...pair(0.75, (t) => ball([t, 0.72, 0.98], 0.36, 'main')), ...eyes(0.68, 0.86, 1.02, 0.24)] },
  bunnyhood: { cowl: true, bits: ears(1.2, 0.95, [0.2, 0.15], 1.15, '#ffb3c6', 0.12) },
  bear: { cowl: true, bits: pair(1.05, (t) => ({ at: [t, 0.8, 0.88], to: [t, 0.86, 0.95], r: [0.33, 0.33], tone: 'main', lining: 'light' })) },
  cathood: { cowl: true, bits: ears(1.1, 0.82, [0.34, 0.03], 0.72, '#ffb3c6', 0.16) },
  cowhood: { cowl: true, bits: [...pair(0.75, (t): Bit => ({ at: [t, 0.62, 1.0], to: [t, 0.86, 1.42], r: [0.15, 0.04], tone: '#ffe9c2' })), ...pair(1.45, (t): Bit => ({ at: [t, 0.98, 0.68], to: [t, 1.5, 0.52], r: [0.2, 0.1], tone: 'main', lining: '#ffb3c6' })), ball([2.3, 0.86, 0.72], 0.26, '#23222b')] },
  shark: { cowl: true, bits: [{ at: [0, 0.05, 1.05], to: [PI, 0.55, 1.75], r: [0.34, 0.05], tone: 'main' }, ...[-0.8, -0.48, -0.16, 0.16, 0.48, 0.8].map((t): Bit => ({ at: [t, 0.98, 0.5], to: [t, 1.02, 0.26], r: [0.1, 0.015], tone: '#ffffff' })), ...pair(1.05, (t) => ball([t, 0.96, 0.66], 0.09, '#1c1a28'))] },
  dino: { cowl: true, bits: [1.75, 1.25, 0.72, 0.15, -0.4].map((h): Bit => ({ at: [PI, Math.cos(h) * 1.05, Math.sin(h) * 1.05], to: [PI, Math.cos(h) * 1.62, Math.sin(h) * 1.62], r: [0.24, 0.01], tone: '#ffb14a' })).concat(eyes(0.8, 0.78, 0.86, 0.15)) },
  chick: { cowl: true, bits: [{ at: [0, 0.9, 0.62], to: [0, 1.5, 0.52], r: [0.17, 0.05], tone: '#ff9a2e' }, ...pair(0.6, (t) => ball([t, 0.9, 0.82], 0.09, '#1c1a28')), ...[-0.4, 0, 0.4].map((t): Bit => ({ at: [PI / 2, t * 0.2, 1.05], to: [PI / 2, t, 1.5], r: [0.09, 0.04], tone: 'main' }))] },
  unicorn: { cowl: true, bits: [{ at: [0, 0.62, 0.95], to: [0, 0.95, 1.95], r: [0.17, 0.02], tone: '#ffd34f' }, ...ears(1.15, 0.86, [0.2, 0.04], 0.5, '#ffb3c6'), ...[1.5, 1.05, 0.55, 0.05, -0.45].map((h, i): Bit => ball([PI, Math.cos(h) * 1.1, Math.sin(h) * 1.1], 0.3, ['#ff7eb0', '#ffb14a', '#6fd3ae', '#5aa8ff', '#b06bff'][i]))] },
  // On a band
  bunny: { bands: [[0.86, 0.6, 0.03, 'main']], bits: ears(0.95, 0.86, [0.17, 0.13], 1.05, '#ffb3c6', 0.18) },
  horns: { bands: [[0.86, 0.6, 0.02, 'main']], bits: pair(0.85, (t) => ({ at: [t, 0.6, 0.8], to: [t, 0.86, 1.5], r: [0.17, 0.02], tone: 'main' })) },
  feelers: { bands: [[0.86, 0.6, 0.02, '#23222b']], bits: pair(0.8, (t): Bit => ({ at: [t, 0.45, 0.86], to: [t, 0.8, 1.7], r: [0.035, 0.035], tone: '#23222b' })).concat(pair(0.8, (t) => ball([t, 0.82, 1.76], 0.15, 'main'))) },
  halo: { ring: [0.72, 1.55] },
  bow: { bits: [...pair(PI / 2, (t): Bit => ({ at: [t, 0.1, 1.1], to: [t, 0.62, 1.3], r: [0.09, 0.3], tone: 'main' })), ...pair(PI / 2, (t): Bit => ({ at: [t, 0.1, 1.08], to: [t, 0.42, 0.84], r: [0.06, 0.12], tone: 'dark' })), ball([PI / 2, 0, 1.1], 0.17, 'dark')] },
  flowers: { bits: around(8, (t, i) => ball([t, 0.86, 0.6], 0.23, ['main', '#fff3d6', 'light'][i % 3])).concat(around(8, (t) => ball([t, 0.97, 0.62], 0.09, '#ffc04f'))) },
  sprout: { bits: [{ at: [0, 0, 0.95], to: [0, 0.05, 1.45], r: [0.05, 0.04], tone: '#4c9a4a' }, ...pair(PI / 2, (t): Bit => ({ at: [t, 0.12, 1.5], to: [t, 0.5, 1.66], r: [0.09, 0.17], tone: 'main' }))] },
  // Hats
  bucket: { covers: true, brim: [1.36, 0.3, 0.1, 'dark'], solids: [{ edge: [[1.3, 0.28], [1.02, 0.52], [0.86, 1.18], [0.5, 1.26]], tone: 'main' }], bands: [[0.98, 0.56, 0.03, 'light']] },
  straw: { covers: true, brim: [1.75, 0.5, 0.1, '#e2b75e'], solids: [{ edge: [[1.0, 0.48], [0.9, 1.0], [0.62, 1.22]], tone: '#f0cc78', soft: false }], bands: [[0.98, 0.6, 0.12, 'main']] },
  cowboy: { covers: true, brim: [1.8, 0.52, 0.16, 'dark'], solids: [{ edge: [[0.95, 0.5], [0.84, 1.1], [0.72, 1.42], [0.3, 1.32]], tone: 'main' }], bands: [[0.95, 0.62, 0.1, '#ffe597']] },
  beret: { covers: true, solids: [{ edge: [[0.92, 0.5], [1.34, 0.68], [1.26, 0.94], [0.45, 1.14]], tone: 'main', soft: true }], bands: [[0.93, 0.5, 0.06, 'dark']], bits: [ball([0, 0, 1.15], 0.07, 'dark')] },
  chef: { covers: true, solids: [{ edge: [[0.9, 0.48], [0.9, 0.98]], tone: '#f1ece2' }, { edge: [[0.9, 0.95], [1.3, 1.3], [1.12, 1.72], [0.5, 1.86]], tone: '#fffdf6', soft: true }] },
  santa: { covers: true, solids: [{ edge: [[0.98, 0.46], [0.9, 0.86], [0.62, 1.24]], tone: 'main', soft: true }], bands: [[0.99, 0.5, 0.26, '#fffdf6']], bits: [{ at: [PI, 0.02, 1.02], to: [PI, 0.86, 1.3], r: [0.5, 0.24], tone: 'main' }, { at: [PI, 0.86, 1.3], to: [PI, 1.36, 0.86], r: [0.24, 0.11], tone: 'main' }, ball([PI, 1.42, 0.72], 0.21, '#fffdf6')] },
  tophat: { covers: true, brim: [1.25, 0.6, 0.1, 'dark'], solids: [{ edge: [[0.8, 0.58], [0.76, 1.55], [0.88, 1.8]], tone: 'main' }], bands: [[0.8, 0.72, 0.16, '#d8433b']] },
  wizard: { covers: true, brim: [1.6, 0.56, 0.12, 'dark'], solids: [{ edge: [[0.94, 0.54], [0.5, 1.4], [0.16, 2.1], [0.02, 2.3]], tone: 'main' }], bands: [[0.9, 0.66, 0.12, '#ffd34f']], bits: [ball([0.5, 0.66, 1.05], 0.09, '#ffd34f'), ball([-0.9, 0.5, 1.4], 0.08, '#ffd34f'), ball([2.4, 0.6, 1.15], 0.09, '#ffd34f')] },
  viking: { covers: true, solids: [{ edge: [[1.08, 0.42], [1.0, 0.86], [0.55, 1.18]], tone: '#a9b3c2', soft: true }], bands: [[1.05, 0.5, 0.14, 'main']], bits: pair(PI / 2, (t): Bit => ({ at: [t, 1.02, 0.66], to: [t, 1.48, 0.8], r: [0.2, 0.15], tone: '#ffe9c2' })).concat(pair(PI / 2, (t) => ({ at: [t, 1.48, 0.8], to: [t, 1.6, 1.4], r: [0.15, 0.03], tone: '#ffe9c2' }))) },
  propeller: { covers: true, solids: [{ edge: [[1.06, 0.42], [0.96, 0.84], [0.5, 1.14]], tone: 'main', soft: true, gores: [8, '#ffd34f'] }], bits: [{ at: [0, 0, 1.1], to: [0, 0, 1.38], r: [0.05, 0.05], tone: '#5d6478' }, ...[0, PI].map((t): Bit => ({ at: [t, 0, 1.38], to: [t, 0.68, 1.42], r: [0.05, 0.1], tone: '#ff5d4d', spin: 9 }))] },
  party: { solids: [{ edge: [[0.62, 0.74], [0.02, 2.0]], tone: 'main', gores: [6, 'light'] }], bits: [ball([0, 0, 2.0], 0.19, '#ffd34f')] },
  grad: { covers: true, solids: [{ edge: [[0.96, 0.46], [0.9, 0.94]], tone: 'dark' }], board: [1.45, 1.02], bits: [{ at: [2.1, 1.05, 1.0], to: [2.1, 1.16, 0.36], r: [0.04, 0.09], tone: '#ffd34f' }] },
  sombrero: { covers: true, brim: [2.3, 0.6, 0.16, 'main'], solids: [{ edge: [[0.86, 0.6], [0.66, 1.3], [0.36, 1.62]], tone: 'main', soft: true }], bands: [[0.84, 0.74, 0.1, '#ff5d7a'], [0.76, 0.98, 0.06, '#ffd34f']] },
  // Not really hats
  duck: { solids: [{ edge: [[0.42, 0.92], [0.62, 1.1], [0.5, 1.36], [0.2, 1.4]], tone: '#ffd53d', soft: true }], bits: [ball([0, 0.26, 1.64], 0.32, '#ffd53d'), { at: [0, 0.52, 1.6], to: [0, 0.8, 1.56], r: [0.11, 0.07], tone: '#ff8a2e' }, ...pair(0.75, (t) => ball([t, 0.5, 1.74], 0.055, '#1c1a28')), { at: [PI, 0.4, 1.24], to: [PI, 0.72, 1.5], r: [0.16, 0.04], tone: '#ffd53d' }] },
  mushroom: { covers: true, solids: [{ edge: [[1.12, 0.36], [1.56, 0.52], [1.34, 1.14], [0.62, 1.6]], tone: 'main', soft: true }], bits: ([[0.35, 1.12, 0.78, 0.23], [1.5, 1.02, 0.96, 0.19], [2.7, 1.14, 0.76, 0.22], [3.9, 1.0, 1.0, 0.2], [5.1, 1.16, 0.74, 0.21], [0.9, 0.55, 1.36, 0.17], [3.3, 0.5, 1.4, 0.18]] as const).map(([t, o, y, r]): Bit => ball([t, o, y], r, '#fffdf6')) },
  cone: { covers: true, brim: [1.2, 0.56, 0.12, '#e2591c'], solids: [{ edge: [[0.86, 0.56], [0.12, 2.1]], tone: '#ff7a2e' }], bands: [[0.56, 1.1, 0.3, '#fffdf6']] },
  pineapple: { covers: true, solids: [{ edge: [[0.72, 0.42], [0.98, 0.8], [0.98, 1.25], [0.72, 1.62]], tone: '#f2b632', soft: true }], bits: [0.68, 1.0, 1.32].flatMap((y, i): Bit[] => around(9, (t) => ({ at: [t + i * 0.35, 0.9, y + 0.05], to: [t + i * 0.35, 0.9, y - 0.05], r: [0.055, 0.03], tone: '#c97c1c' }))).concat(around(7, (t): Bit => ({ at: [t, 0.1, 1.62], to: [t, 0.62, 2.05], r: [0.13, 0.02], tone: '#3fa05a' })), [{ at: [0, 0, 1.6], to: [0.4, 0.22, 2.45], r: [0.14, 0.02], tone: '#57bd6c' }, { at: [0, 0, 1.6], to: [3.4, 0.24, 2.4], r: [0.14, 0.02], tone: '#57bd6c' }]) },
  melon: { covers: true, solids: [{ edge: [[1.1, 0.4], [1.02, 0.84], [0.55, 1.2]], tone: '#4aa653', soft: true, gores: [10, '#1f6b3a'] }], bands: [[1.06, 0.42, 0.1, '#ff6f7f']] },
  egg: { solids: [{ edge: [[1.0, 0.7], [1.12, 0.84], [0.6, 1.02]], tone: '#fffdf6', soft: true }], bits: [ball([0, 0, 1.02], 0.36, '#ffbe2e')] },
  burger: { solids: [{ edge: [[0.78, 0.84], [0.86, 1.0]], tone: '#d98f45' }, { edge: [[1.0, 0.98], [1.02, 1.08]], tone: '#6cc24a' }, { edge: [[0.88, 1.06], [0.9, 1.24]], tone: '#6a3a22' }, { edge: [[0.98, 1.22], [0.94, 1.3]], tone: '#ffcf4a' }, { edge: [[0.94, 1.28], [0.9, 1.52], [0.5, 1.72]], tone: '#e6a052', soft: true }], bits: [0.3, 1.4, 2.6, 4, 5.3].map((t, i): Bit => ball([t, 0.55, 1.58 + (i % 2) * 0.08], 0.045, '#fff3d6')) },
  astronaut: { covers: true, glass: true, solids: [{ edge: [[1.05, -1.12], [1.05, -0.92]], tone: '#cfd6e2' }] },
};
export const hatOf = (style: string): Hat | undefined => HATS[style];

type At = (x: number, y: number) => Vec;
type Turn = (t: number) => { x: number; z: number };
/** Half of a hat: what is behind the head, or what is in front of it. `flat` paints it all in one colour. */
export function drawHat(c: Ctx, hat: Hat, front: boolean, at: At, spot: Turn, R: number, flat: string, clock: number): void {
  const tone = (t: Tone, shade = 0): string => {
    if (flat) return flat;
    const q = t === 'main' ? BODY.hat : t === 'dark' ? mixColor(BODY.hat, SHADE, 0.28) : t === 'light' ? mixColor(BODY.hat, '#ffffff', 0.45) : t;
    return shade ? mixColor(q, SHADE, shade) : q;
  };
  const o = at(0, 0), x1 = at(1, 0), sunny = ((x1.x - o.x) * SUN.x + (x1.y - o.y) * SUN.y) / R;
  const oval = (r: number, y: number, thick: number, from: number, to: number) => {
    c.beginPath();
    for (let i = 0; i <= 20; i++) { const a = from + ((to - from) * i) / 20, p = at(Math.cos(a) * r, y + Math.sin(a) * thick); c.lineTo(p.x, p.y); }
  };
  if (hat.brim) {
    const [r, y, thick, t] = hat.brim;
    c.fillStyle = front ? tone(t) : tone(t, 0.3);
    oval(r, y, thick, front ? PI : 0, 2 * PI);
    c.fill();
  }
  if (front) for (const { edge, tone: t, soft, gores } of hat.solids ?? []) {
    const shape = (k: number, shift: number) => {
      const p = [...edge.map(([r, y]) => at(r * k + shift * r, y)), ...edge.slice().reverse().map(([r, y]) => at(-r * k + shift * r, y))];
      if (!soft) { c.beginPath(); for (const q of p) c.lineTo(q.x, q.y); return; }
      // Rounded at the top, square where it sits.
      const [bx, by] = edge[0], a = at(bx * k + shift * bx, by - 0.12), b = at(-bx * k + shift * bx, by - 0.12);
      smooth(c, [a, a, ...p, b, b]);
    };
    c.save();
    c.fillStyle = tone(t, 0.24);
    shape(1, 0);
    c.fill();
    if (!flat) {
      c.clip();
      c.fillStyle = tone(t);
      shape(0.86, 0.17 * sunny);
      c.fill();
      if (gores) { // stripes that go round with it
        const [n, ink] = gores;
        c.fillStyle = tone(ink);
        c.globalAlpha = 0.9;
        for (let i = 0; i < n; i += 2) {
          const a = spot((i / n) * 2 * PI), m = spot(((i + 0.5) / n) * 2 * PI), b = spot(((i + 1) / n) * 2 * PI);
          if (m.z < -0.05) continue;
          const side = (s: { x: number; z: number }) => (s.z < 0 ? Math.sign(s.x) : s.x) * 1.02;
          poly(c, c.fillStyle as string, [...edge.map(([r, y]) => at(side(a) * r, y)), ...edge.slice().reverse().map(([r, y]) => at(side(b) * r, y))]);
        }
      }
    }
    c.restore();
  }
  if (front) for (const [r, y, wide, t] of hat.bands ?? []) {
    const a = at(-r, y), b = at(r, y), m = at(0, y - 0.13);
    c.strokeStyle = tone(t);
    c.lineWidth = Math.max(wide, 0.09) * R;
    c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(m.x, m.y, b.x, b.y);
    c.stroke();
    c.lineCap = 'round';
  }
  if (front && hat.board) {
    const [r, y] = hat.board, p = [0, 1, 2, 3].map((k) => { const s = spot(0.785 + (k * PI) / 2); return at(s.x * r, y - s.z * 0.13 * r); });
    poly(c, tone('dark', 0.2), p.map((q) => ({ x: q.x, y: q.y - 0.012 })));
    poly(c, tone('main'), p);
  }
  if (front && hat.ring) {
    const [r, y] = hat.ring;
    for (const [t, w] of [['#ffb93a', 0.17], ['#fff2b0', 0.08]] as const) {
      c.strokeStyle = tone(t);
      c.lineWidth = w * R;
      oval(r, y + Math.sin(clock * 2) * 0.03, 0.17, 0, 2 * PI);
      c.stroke();
    }
  }
  const bits = (hat.bits ?? []).map((b) => {
    const go = b.spin ? clock * b.spin : 0, place = ([t, out, y]: Spot) => { const s = spot(t + go); return { ...at(s.x * out, y), z: s.z * out }; };
    const p = place(b.at), q = b.to ? place(b.to) : p;
    return { b, p, q, z: (p.z + q.z) / 2 };
  }).filter(({ z }) => z > -0.02 === front).sort((a, b) => a.z - b.z);
  for (const { b, p, q, z } of bits) {
    const [ra, rb] = b.r;
    if (!b.to) dot(c, tone(b.tone, front ? 0 : 0.18), p, ra * R);
    else limb(c, tone(b.tone, front ? 0 : 0.18), p, q, ra * R, rb * R);
    if (flat) continue;
    if (b.lining && spot(0).z > -0.35) limb(c, tone(b.lining), { x: p.x + (q.x - p.x) * 0.12, y: p.y + (q.y - p.y) * 0.12 }, { x: p.x + (q.x - p.x) * 0.9, y: p.y + (q.y - p.y) * 0.9 }, ra * R * 0.55, rb * R * 0.5);
    else if (!b.to && ra > 0.2 && front) { c.globalAlpha = 0.35 * Math.min(1, z + 0.4); dot(c, '#ffffff', { x: p.x + SUN.x * ra * R * 0.4, y: p.y + SUN.y * ra * R * 0.4 }, ra * R * 0.3); c.globalAlpha = 1; }
  }
  if (hat.glass && front) {
    c.fillStyle = flat ? `${flat}30` : '#dff1ff38';
    c.strokeStyle = flat || '#f4fbff';
    c.lineWidth = 0.02;
    c.beginPath();
    c.arc(o.x, o.y, R * 1.5, 0, 7);
    c.fill();
    c.stroke();
    if (!flat) {
      const a = Math.atan2(SUN.y, SUN.x);
      c.strokeStyle = '#ffffffc0';
      c.lineWidth = 0.022;
      c.beginPath();
      c.arc(o.x, o.y, R * 1.28, a - 0.45, a + 0.4);
      c.stroke();
    }
  }
}
