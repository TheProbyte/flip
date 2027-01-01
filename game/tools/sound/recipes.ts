import { execFileSync } from 'node:child_process';
import { add, between, bubble, buf, choir, filter, gain, hit, hz, loop, mix, noise, pink, reverb, ring, shape, sine, soft, spread, SR, swell, TAU, type Buf, type Rand } from './dsp';

export interface Recipe {
  /** How many different takes, so nothing repeats exactly. */
  takes?: number;
  /** How loud it is beside the others, in dB. */
  level: number;
  wide?: boolean; // left and right differ
  loop?: boolean;
  /** The recording it goes in, when it is one only some places need. */
  pack?: string;
  make: (r: Rand, take: number) => Buf | [Buf, Buf];
}

const both = (f: (side: 0 | 1) => Buf): [Buf, Buf] => [f(0), f(1)];
/** Tight cloth giving, in many little slips. */
function rustle(r: Rand, s: number, grains: number, low: number, high: number, when: (u: number) => number): Buf {
  const o = buf(s);
  for (let i = 0; i < grains; i++) {
    const t = when(r()) * s * 0.9, d = between(r, 0.004, 0.02), f = spread(r, low, high);
    add(o, filter(shape(noise(d * 4, r), hit(d * 0.4, d * 0.5)), 'band', f, 1.1), t, between(r, 0.2, 1));
  }
  return o;
}
const bubbles = (r: Rand, s: number, n: number, low: number, high: number, when: (u: number) => number): Buf => {
  const o = buf(s);
  for (let i = 0; i < n; i++) {
    const f = spread(r, low, high);
    add(o, bubble(f, between(r, 0.1, 0.5), r), when(r()) * s * 0.92, between(r, 0.25, 1) * (low / f) ** 0.4);
  }
  return o;
};
/** The low push of something heavy on something that gives. */
const thud = (s: number, from: number, to: number, fall: number, half: number, drive = 1.6): Buf => soft(sine(s, (t) => to + (from - to) * Math.exp(-t / fall), hit(0.003, half)), drive);
/** The part of a thump a phone's small speaker can play: the ear fills in the low rest by itself. */
const knock = (r: Rand, s: number, f: number, half: number): Buf => mix(s,
  [soft(sine(s, (t) => f * (1 + 0.55 * Math.exp(-t / 0.02)), hit(0.002, half)), 2.2), 0.55],
  [shape(filter(noise(s, r), 'band', (t) => f * (1.1 + 0.9 * Math.exp(-t / 0.015)), 1.4), hit(0.002, half * 0.8)), 1.5]);
const puff = (r: Rand, s: number, from: number, to: number, half: number): Buf => shape(filter(noise(s, r), 'low', (t) => to + (from - to) * Math.exp(-t / (half * 1.2)), 0.6), hit(0.004, half));

const PADS = 1 << 17; // samples in a held note: 2.7 s

const kept: Record<string, [Buf, Buf]> = {};
/** A real recording from `nature/`, `from` and `to` in s. See CREDITS.md there. */
function wild(name: string, from: number, to: number): [Buf, Buf] {
  kept[name] ??= (() => {
    const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', new URL(`nature/${name}.ogg`, import.meta.url).pathname, '-ac', '2', '-ar', `${SR}`, '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
    const all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    return both((k) => new Float32Array(all.length / 2).map((_, i) => all[i * 2 + k]));
  })();
  return both((k) => kept[name][k].slice(Math.round(from * SR), Math.round(to * SR)));
}
/** The same at another speed: slower is bigger and lower. */
const paced = (x: Buf, rate: number): Buf => new Float32Array(Math.floor((x.length - 1) / rate)).map((_, i) => { const p = i * rate, k = Math.floor(p); return x[k] + (x[k + 1] - x[k]) * (p - k); });
const level = (x: Buf): Buf => { const m = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length) || 1; return gain(x, 0.12 / m); };
/** A bit of real wind from anywhere in it, for every kind of moving air. */
const gust = (r: Rand, s: number, rate = 1): Buf => { const at = between(r, 0, 28.5 - s * rate - 0.1); return level(paced(wild('wind', at, at + s * rate + 0.05)[r() < 0.5 ? 0 : 1], rate)); };
/** A step or two through real leaves, starting at `at` s. */
const crunch = (at: number, s: number, rate = 1): Buf => { const x = level(paced(wild('leaves', at - 0.05, at + s * rate)[0], rate)), n = x.length; return x.map((v, i) => v * Math.min(1, i / 700) * Math.min(1, (n - i) / 5000)); };
/** Real splashes, slowed down until they are as big as a person. */
const SPLASHES = [[14.02, 1.4], [17.84, 0.62], [22, 1.4], [34.53, 1.4], [42.4, 0.66], [0.5, 0.95]]; // where each is, and how long before the next one
const splash = (n: number, s: number, rate: number): Buf => {
  const [from, long] = SPLASHES[n % 6], x = level(paced(wild('splash', from, from + Math.min(s * rate, long))[0], rate)), m = x.length;
  return x.map((v, i) => v * Math.min(1, i / 120) * Math.min(1, (m - i) / 9000) * 0.5 ** (i / SR / 0.32));
};
/** One song out of the woods, a little way off. */
const song = (name: string, from: number, to: number): Buf => {
  const x = level(filter(filter(wild(name, from, to)[0], 'high', 1300), 'low', 6500)), n = x.length, y = x.map((v, i) => v * Math.min(1, i / 2400) * Math.min(1, (n - i) / 7200)), s = n / SR + 1;
  return mix(s, [y, 0.7], [reverb(mix(s, [y]), 1.4, 0.3, 2), 0.8]);
};
const SONGS: [string, number, number][] = [['thrush', 0.05, 1.8], ['lark', 0.1, 1.9], ['robin', 0.1, 2.5], ['sparrow', 0, 2.8], ['thrush', 3.75, 5.5], ['lark', 9.7, 11.5], ['robin', 7.1, 9.2], ['sparrow', 11, 13.4], ['lark', 19.2, 21.0], ['robin', 16.4, 19.1]];
/** Something alive calling a good way off. `low` and `high` keep what else was going on that day out of it. */
const call = (name: string, [from, to, low, high, rate = 1]: number[], tail = 1.4, s2 = 0.8): Buf => {
  const x = level(paced(filter(filter(filter(wild(name, from, to)[0], 'high', low), 'high', low), 'low', high), rate)), n = x.length, y = x.map((v, i) => v * Math.min(1, i / 4800) * Math.min(1, (n - i) / 9600));
  return mix(n / SR + s2, [y, 0.6], [reverb(mix(n / SR + s2, [y]), tail, 0.3, 3), 0.9]);
};
/** How strong the air is at each moment of something `s` long that goes round: slow, and never twice the same. */
const breeze = (s: number, n: number, deep: number) => (t: number) => 1 - deep * (0.5 + 0.3 * Math.sin((TAU * n * t) / s) + 0.2 * Math.sin((TAU * (n * 2 + 1) * t) / s + 1.3));
/** Calls: where each is in its recording, what of it to keep, and how fast. */
const LOONS = [[2.4, 6, 500, 3200], [11.3, 14.6, 500, 3200], [19.4, 23.6, 500, 3200]];
const GULLS = [[0.9, 2.3, 750, 4800], [2.5, 3.8, 750, 4800], [4, 6.6, 750, 4800], [7.2, 9.7, 750, 4800], [18.8, 21.5, 750, 4800]];
const CHICKADEES = [[0.9, 2.8, 1500, 7500], [15, 16.3, 1500, 7500], [25.4, 27.9, 1500, 7500]];
const RAVENS = [[0.3, 2, 450, 3600], [2.1, 3.7, 450, 3600], [3.8, 5.6, 450, 3600], [6.6, 8.6, 450, 3600]];
const GEESE = [[6.1, 9.3, 450, 4200], [9.6, 12.7, 450, 4200], [13.6, 16, 450, 4200]], CROWS = [[0.8, 3.1, 600, 4200], [16, 17.9, 600, 4200], [31.4, 33.8, 600, 4200]];
const WHALES = [[0.7, 2.7, 130, 1500, 0.8], [5.5, 7.6, 130, 1500, 0.8], [16.2, 17.4, 130, 1500, 0.72], [19.8, 23.3, 130, 1500, 0.85]];
/** Voices holding a note, coming up softly out of nothing. Nothing is struck. */
const hum = (r: Rand, s: number, note: number, up: number, half: number): Buf => { const x = choir(PADS, hz(note), (h) => 1 / h ** 2.3, 14, r); return new Float32Array(Math.round(s * SR)).map((_, i) => x[i % PADS] * hit(up, half)(i / SR)); };

export const RECIPES: Record<string, Recipe> = {
  // The trampoline
  bedIn: { takes: 6, level: -20, make: (r) => mix(0.5, [thud(0.5, between(r, 135, 155), between(r, 58, 64), 0.04, 0.08, 1.3), 1], [knock(r, 0.4, between(r, 225, 260), 0.04), 0.4], [puff(r, 0.5, between(r, 750, 1000), 180, 0.06), 0.7], [filter(rustle(r, 0.22, 16, 500, 1500, (u) => u * u), 'low', 1700), 0.12]) },
  bedDown: { takes: 4, level: -33, make: (r) => shape(mix(0.4, [filter(gust(r, 0.4), 'band', (t) => 360 + 900 * t, 1.2), 1], [filter(rustle(r, 0.36, 26, 400, 1300, (u) => u), 'low', 1700), 0.35]), swell(0.38, 0.62)) }, // the mat drawing tight
  bedOut: { takes: 6, level: -26, make: (r) => mix(0.6, [shape(filter(gust(r, 0.55), 'band', (t) => 240 + 760 * Math.sin(Math.min(1.57, t * 6)), 0.8), swell(0.5, 0.32)), 1.3], [thud(0.4, 62, 104, 0.06, 0.055, 1.1), 0.4], [filter(rustle(r, 0.14, 9, 700, 2000, (u) => u), 'low', 2600), 0.16]) },
  // Air and cloth
  swish: { takes: 7, level: -28, make: (r) => { const s = between(r, 0.3, 0.42), top = between(r, 620, 900); return shape(filter(gust(r, s, 1.3), 'band', (t) => top * (0.5 + 0.7 * Math.sin((Math.PI * t) / s)), 0.9), swell(s, 0.45, 1.2)); } },
  twist: { takes: 7, level: -31, make: (r) => { const s = between(r, 0.15, 0.2); return shape(mix(s, [filter(gust(r, s, 1.6), 'band', between(r, 1300, 1700), 0.9), 1], [filter(rustle(r, s, 8, 1000, 2600, (u) => u), 'low', 3000), 0.2]), swell(s, 0.4)); } },
  fold: { takes: 5, level: -30, make: (r) => filter(mix(0.24, [rustle(r, 0.2, 30, 500, 2200, (u) => u ** 0.8), 0.7], [shape(filter(gust(r, 0.24), 'low', 1500), swell(0.2, 0.6)), 0.9], [puff(r, 0.12, 500, 200, 0.02), 0.5, 0.08]), 'low', 3000) },
  open: { takes: 5, level: -29, make: (r) => filter(mix(0.4, [shape(filter(gust(r, 0.4), 'band', (t) => 1100 * Math.exp(-t * 4) + 300, 0.7), swell(0.34, 0.18)), 1.3], [rustle(r, 0.18, 16, 700, 2600, (u) => u * u), 0.4], [puff(r, 0.2, 1400, 300, 0.02), 0.5]), 'low', 3400) },
  kick: { takes: 3, level: -25, make: (r) => filter(mix(0.3, [shape(filter(gust(r, 0.2, 1.4), 'band', (t) => 500 + 4000 * t, 0.9), swell(0.16, 0.6)), 1.2], [puff(r, 0.2, 1900, 300, 0.022), 0.8, 0.06], [thud(0.2, 190, 100, 0.02, 0.025, 1.1), 0.4, 0.06]), 'low', 3600) },
  // The body going down badly
  crash: { takes: 3, level: -13, make: (r, take) => mix(1.1, [thud(1.1, 190, 41, 0.05, 0.15, 2), 1], [knock(r, 0.8, 270, 0.05), 0.5], [puff(r, 0.7, 3200, 240, 0.06), 1], [filter(rustle(r, 0.4, 34, 400, 1800, (u) => u ** 1.5), 'low', 2600), 0.35, 0.02], [crunch([8.02, 16.39, 20.8][take], 0.7), 0.35, 0.04]) },
  slam: { takes: 4, level: -19, make: (r) => mix(0.6, [thud(0.6, 140, 50, 0.04, 0.08, 1.5), 1], [knock(r, 0.4, between(r, 250, 290), 0.03), 0.45], [puff(r, 0.4, 1600, 220, 0.04), 0.9], [filter(rustle(r, 0.2, 14, 500, 1700, (u) => u), 'low', 2300), 0.25]) },
  // The sprung floor
  step: { takes: 8, level: -32, make: (r) => mix(0.2, [thud(0.2, between(r, 140, 170), 80, 0.016, 0.022, 1.2), 0.8], [knock(r, 0.15, between(r, 280, 340), 0.012), 0.4], [puff(r, 0.15, between(r, 900, 1400), 250, 0.016), 0.9]) },
  hand: { takes: 6, level: -25, make: (r) => mix(0.3, [puff(r, 0.3, between(r, 1700, 2200), 260, 0.02), 1.1], [thud(0.3, 170, 88, 0.018, 0.032, 1.3), 0.9], [knock(r, 0.2, between(r, 300, 350), 0.018), 0.45]) },
  floorIn: { takes: 6, level: -21, make: (r) => mix(0.45, [thud(0.45, 165, 66, 0.025, 0.06, 1.5), 1], [knock(r, 0.4, between(r, 240, 280), 0.034), 0.46], [puff(r, 0.3, 1050, 220, 0.04), 0.8]) },
  floorOut: { takes: 5, level: -26, make: (r) => mix(0.45, [shape(filter(gust(r, 0.4), 'band', (t) => 260 + 1900 * t, 0.8), swell(0.34, 0.34)), 1.2], [thud(0.3, 70, 130, 0.04, 0.035, 1.1), 0.5]) },
  // The foam pit: a deep soft poof, then blocks tumbling back
  foam: { takes: 2, level: -16, wide: true, make: (r) => {
    const s = 1.7, body = mix(s, [thud(s, 120, 40, 0.07, 0.13, 1.3), 1], [knock(r, 0.8, 250, 0.06), 0.35], [puff(r, s, 1700, 160, 0.12), 1.3]);
    return both(() => {
      const o = mix(s, [body]);
      for (let i = 0; i < 26; i++) {
        const t = 0.09 + r() ** 1.5 * 1.25, k = between(r, 0.1, 0.42) * (1.2 - t / s);
        add(o, mix(0.2, [thud(0.2, spread(r, 160, 280), 105, 0.02, 0.022, 1.2), 0.7], [puff(r, 0.2, spread(r, 500, 1300), 220, 0.022), 0.8]), t, k);
      }
      return o;
    });
  } },
  riser: { level: -26, wide: true, make: (r) => both(() => { const s = 1.5; return shape(filter(gust(r, s), 'band', (t) => 240 * 7 ** (t / s), 0.9), (t) => (t / s) ** 1.8 * Math.min(1, (s - t) * 14)); }) }, // the wind getting up behind her
  // Water
  plunge: { takes: 3, level: -14, wide: true, make: (r, take) => {
    const s = 2.7, core = mix(s, [splash(take, 1.6, 0.52), 1.5], [thud(0.8, 120, 46, 0.09, 0.1, 1.3), 1], [sine(0.7, (t) => 105 + 920 * t * t, swell(0.55, 0.4)), 0.3, 0.13]); // and the hole it leaves closing again
    return both((k) => mix(s, [core], [splash(take + 1 + k, 2, 0.62), 0.9, 0.04], [bubbles(r, 1.6, 30, 170, 700, (u) => u ** 1.3), 0.22, 0.25]));
  } },
  slit: { takes: 2, level: -18, wide: true, make: (r, take) => { // hardly a splash
    const s = 2.2, core = mix(s, [shape(filter(gust(r, 0.5), 'band', (t) => 1900 * Math.exp(-t * 7) + 380, 0.9), hit(0.01, 0.07)), 1.5], [thud(0.8, 105, 44, 0.1, 0.12, 1.2), 1], [splash(take + 4, 1.4, 0.7), 0.5, 0.03]);
    return both(() => mix(s, [core], [bubbles(r, 1.5, 38, 220, 900, (u) => u ** 1.2), 0.24, 0.2]));
  } },
  slap: { takes: 2, level: -12, wide: true, make: (r, take) => {
    const s = 2.4, core = mix(s, [puff(r, 0.5, 4200, 500, 0.045), 1.5], [thud(0.8, 220, 58, 0.03, 0.08, 1.8), 1], [splash(take + 1, 1.8, 0.6), 1.8]);
    return both((k) => mix(s, [core], [splash(take + 2 + k, 2.2, 0.75), 1.3, 0.03]));
  } },
  surface: { level: -25, wide: true, make: (r) => both((k) => mix(1.8, [splash(3 + k, 1.6, 0.8), 1], [bubbles(r, 0.9, 14, 240, 800, (u) => u), 0.25])) },
  under: { level: -27, wide: true, loop: true, make: (r) => both((k) => loop(mix(8, [filter(level(wild('waves', 2 + k, 10 + k)[k]), 'low', 230), 1.8], [bubbles(r, 8, 22, 190, 620, (u) => u), 0.1]), 1.2)) },
  // Out there, as it is
  meadow: { pack: 'lake', level: -35, wide: true, loop: true, make: () => both((k) => loop(mix(28.5, [filter(level(wild('wind', 0, 28.5)[k]), 'low', 5200), 1], [filter(level(wild('trickle', 0, 28.5)[k]), 'low', 4200), 0.34]), 2.5)) },
  dusk: { pack: 'lake', level: -39, wide: true, loop: true, make: () => both((k) => loop(mix(18.5, [filter(level(wild('crickets', 0, 18.5)[k]), 'low', 5600), 0.8], [filter(level(wild('frogs', 0, 18.5)[k]), 'low', 3600), 0.22], [filter(level(wild('wind', 0, 18.5)[k]), 'low', 1500), 0.7]), 2)) },
  sea: { pack: 'shore', level: -31, wide: true, loop: true, make: () => both((k) => loop(filter(level(wild('waves', 0, 23.5)[k]), 'low', 5200), 2.5)) },
  wind: { level: -23, wide: true, loop: true, make: () => both((k) => loop(level(wild('wind', 14, 24)[k]), 1.5)) }, // shaped as it plays
  bird: { pack: 'lake', takes: SONGS.length, level: -33, make: (_, take) => song(...SONGS[take]) },
  leaves: { takes: 4, level: -28, make: (_, take) => filter(crunch([5.02, 11.0, 17.0, 32.45][take], 0.8, 0.9), 'low', 4200) }, // stirred up by a good landing
  // Warmth, never struck
  pad: { takes: 2, level: -27, wide: true, loop: true, make: (r, take) => both(() => choir(PADS, hz([50, 62][take]), (h) => (h % 2 ? 1 : 0.6) / h ** 2.1, 19, r)) }, // D3 D4, held for ever
  bloom: { takes: 2, level: -25, wide: true, make: (r, take) => both(() => mix(2.2, [hum(r, 2.2, [57, 62][take], 0.11, 0.42), 0.55], [hum(r, 2.2, [62, 69][take], 0.18, 0.36), 0.3], [shape(filter(gust(r, 1.4), 'band', 900, 0.6), swell(1.1, 0.22)), 0.7])) },
  breath: { level: -31, make: (r) => shape(filter(gust(r, 0.55), 'band', (t) => 380 + 1300 * t, 0.9), swell(0.55, 0.9, 1.3)) }, // in, just until the moment to let go
  // Small things, of wood
  tick: { takes: 5, level: -38, make: (r) => filter(mix(0.09, [ring(0.09, [[between(r, 520, 620), 1, 0.009], [between(r, 1150, 1300), 0.3, 0.005]], r)], [puff(r, 0.05, 1200, 500, 0.004), 0.5]), 'low', 2600) },
  tap: { takes: 4, level: -32, make: (r) => filter(mix(0.14, [ring(0.14, [[between(r, 300, 330), 1, 0.016], [between(r, 720, 790), 0.4, 0.009]], r)], [puff(r, 0.08, 1300, 300, 0.007), 0.7]), 'low', 2800) },
  paper: { takes: 3, level: -32, make: (r) => filter(mix(0.4, [shape(filter(gust(r, 0.36), 'band', (t) => 700 + 2600 * t, 0.7), swell(0.34, 0.5)), 1], [rustle(r, 0.26, 22, 900, 3000, (u) => u), 0.35]), 'low', 4000) },
  // A soft shower on leaves: drops too small to tell apart, and some near ones that are not
  rain: { pack: 'rain', level: -33, wide: true, loop: true, make: (r) => both(() => loop(mix(11.5, [filter(filter(pink(11.5, r), 'high', 420), 'low', 3400), 0.5], [rustle(r, 11.5, 900, 700, 2600, (u) => u), 0.5], [bubbles(r, 11.5, 70, 500, 1500, (u) => u), 0.05]), 1.5)) },
  // And each other place, as it would be there
  loon: { pack: 'lake', takes: LOONS.length, level: -36, make: (_, take) => call('loon', LOONS[take], 2.2, 1.4) },
  blossomAir: { pack: 'blossom', level: -33, wide: true, loop: true, make: () => both((k) => loop(mix(26, [filter(level(wild('trickle', 2, 28)[1 - k]), 'low', 5200), 0.8], [filter(level(wild('wind', 2, 28)[1 - k]), 'low', 2600), 0.6]), 2.5)) }, // a brook under the trees
  blossomBird: { pack: 'blossom', takes: 4, level: -35, make: (_, take) => song(...([['robin', 0.1, 2.5], ['thrush', 0.05, 1.8], ['robin', 16.4, 19.1], ['thrush', 3.75, 5.5]] as [string, number, number][])[take]) },
  gull: { pack: 'beach', takes: GULLS.length, level: -34, make: (_, take) => call('gulls', GULLS[take], 1.2) },
  snowAir: { pack: 'snow', level: -36, wide: true, loop: true, make: () => both((k) => loop(filter(level(wild('ridge', 0, 23.9)[k]), 'low', 2400), 2.5)) },
  snowBird: { pack: 'snow', takes: CHICKADEES.length, level: -38, make: (_, take) => call('chickadee', CHICKADEES[take], 0.9) },
  cityAir: { pack: 'city', level: -35, wide: true, loop: true, make: () => both((k) => loop(mix(18.4, [filter(level(filter(wild('city', 2, 20.4)[k], 'high', 90)), 'low', 2400), 1], [filter(level(wild('crickets', 0, 18.4)[1 - k]), 'low', 5000), 0.3]), 2)) },
  canyonAir: { pack: 'canyon', level: -35, wide: true, loop: true, make: () => both((k) => loop(filter(level(filter(wild('ledge', 0, 23.9)[k], 'high', 130)), 'low', 3000), 2.5)) },
  raven: { pack: 'canyon', takes: RAVENS.length, level: -36, make: (_, take) => call('raven', RAVENS[take], 2.4, 1.6) }, // off the rock on the far side
  sweetsAir: { pack: 'sweets', level: -36, wide: true, loop: true, make: (r) => both(() => loop(mix(18, [filter(filter(pink(18, r), 'high', 1800), 'low', 5600), 0.35], [bubbles(r, 18, 150, 900, 2600, (u) => u), 0.1], [bubbles(r, 18, 46, 260, 760, (u) => u), 0.2]), 1.5)) }, // a glass of something fizzy
  plop: { pack: 'sweets', takes: 5, level: -36, make: (r) => mix(1, [bubbles(r, 0.6, 4, 240, 620, (u) => u), 1]) },
  autumnAir: { pack: 'autumn', level: -33.5, wide: true, loop: true, make: (r) => both((k) => loop(mix(26, [filter(level(wild('wind', 1, 27)[k]), 'low', 3600), 1], [filter(shape(rustle(r, 26, 1500, 900, 2800, (u) => u), breeze(26, 3, 1)), 'low', 3200), 0.5]), 2.5)) }, // dry leaves along the ground
  autumnBird: { pack: 'autumn', takes: 6, level: -36, make: (_, take) => (take % 2 ? call('crow', CROWS[take >> 1], 2, 1.2) : call('geese', GEESE[take >> 1], 1.6, 1)) },
  moonAir: { pack: 'moon', level: -40, wide: true, loop: true, make: (r) => both(() => loop(mix(22, [shape(filter(pink(22, r), 'low', 320, 0.5), breeze(22, 2, 0.8)), 0.7], [shape(filter(pink(22, r), 'band', 700, 1.6), breeze(22, 5, 1)), 0.25], [hum(r, 22, 38, 2, 1e9), 0.35], [shape(hum(r, 22, 57, 2, 1e9), breeze(22, 3, 1)), 0.16]), 2)) }, // next to nothing
  jungleAir: { pack: 'jungle', level: -32.5, wide: true, loop: true, make: () => both((k) => loop(filter(filter(level(filter(wild('rainforest', 0, 23.9)[k], 'high', 220)), 'low', 4600), 'low', 5200), 2.5)) },
  waveAir: { pack: 'wave', level: -37, wide: true, loop: true, make: (r) => both(() => loop(mix(22, [shape(hum(r, 22, 50, 1.5, 1e9), breeze(22, 2, 0.8)), 0.6], [shape(hum(r, 22, 57, 1.5, 1e9), breeze(22, 3, 1)), 0.4], [shape(filter(pink(22, r), 'low', 900), breeze(22, 4, 1)), 0.5]), 2)) }, // a warm machine, and surf that might be one too
  reefAir: { pack: 'reef', level: -33, wide: true, loop: true, make: (r) => both((k) => loop(mix(22, [filter(level(wild('waves', k * 0.8, 22 + k * 0.8)[k]), 'low', 320), 1.5], [filter(filter(level(filter(wild('shrimp', k, 22 + k)[0], 'high', 900)), 'high', 1200), 'low', 4200), 0.2], [bubbles(r, 22, 46, 220, 760, (u) => u), 0.1]), 2)) },
  whale: { pack: 'reef', takes: WHALES.length, level: -35, make: (_, take) => call('whale', WHALES[take], 3, 2) },
  lavenderAir: { pack: 'lavender', level: -36, wide: true, loop: true, make: () => both((k) => loop(mix(15.9, [filter(level(filter(wild('bees', 0, 15.9)[k], 'high', 120)), 'low', 2600), 0.8], [filter(level(wild('wind', 6, 21.9)[k]), 'low', 2400), 0.7], [filter(level(wild('crickets', 1, 16.9)[k]), 'low', 4600), 0.16]), 2)) },
  lavenderBird: { pack: 'lavender', takes: 3, level: -36, make: (_, take) => song('lark', ...([[0.1, 1.9], [9.7, 11.5], [19.2, 21]] as [number, number][])[take]) },
  volcanoAir: { pack: 'volcano', level: -31, wide: true, loop: true, make: () => both((k) => loop(mix(22, [filter(level(filter(wild('mud', k * 1.9, 22 + k * 1.9)[0], 'high', 130)), 'low', 2600), 0.9], [filter(level(wild('steam', k * 1.5, 22 + k * 1.5)[0]), 'low', 700), 0.5]), 2)) },
  // What a good landing stirs up where there are no leaves
  dust: { takes: 4, level: -30, make: (r) => filter(mix(0.7, [shape(filter(gust(r, 0.7), 'band', (t) => 900 * Math.exp(-t * 2.5) + 260, 0.7), hit(0.02, 0.13)), 1.2], [rustle(r, 0.4, 26, 500, 1900, (u) => u * u), 0.2]), 'low', 2600) },
  fizz: { takes: 4, level: -32, make: (r) => mix(0.9, [bubbles(r, 0.7, 16, 320, 1300, (u) => u ** 1.4), 1]) },
};
