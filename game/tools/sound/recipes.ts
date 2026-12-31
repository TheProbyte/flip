import { add, between, bubble, buf, choir, filter, hit, hz, loop, mix, noise, pink, pluck, reverb, ring, shape, sine, soft, spread, strike, swell, TAU, type Buf, type Rand } from './dsp';

export interface Recipe {
  /** How many different takes, so nothing repeats exactly. */
  takes?: number;
  /** How loud it is beside the others, in dB. */
  level: number;
  wide?: boolean; // left and right differ
  loop?: boolean;
  make: (r: Rand, take: number) => Buf | [Buf, Buf];
}

const both = (f: (side: 0 | 1) => Buf): [Buf, Buf] => [f(0), f(1)];
/** Springs hold a wave a long time and let its high part through first, so each knock comes out as a tiny falling chirp. */
function springs(r: Rand, s: number, n: number, high: number): Buf {
  const o = buf(s);
  for (let i = 0; i < n; i++) {
    const f = spread(r, 320, high), t = r() ** 1.6 * s * 0.4, fall = between(r, 0.012, 0.03);
    add(o, sine(s - t, (u) => f * (1 + 1.3 * Math.exp(-u / fall)), hit(0.001, between(r, 0.02, 0.055)), r() * 6), t, between(r, 0.3, 1) / Math.sqrt(f / 320));
  }
  return o;
}
/** Tight cloth giving, in many little slips. */
function rustle(r: Rand, s: number, grains: number, low: number, high: number, when: (u: number) => number): Buf {
  const o = buf(s);
  for (let i = 0; i < grains; i++) {
    const t = when(r()) * s * 0.9, d = between(r, 0.004, 0.02), f = spread(r, low, high);
    add(o, filter(shape(noise(d * 4, r), hit(d * 0.4, d * 0.5)), 'band', f, 1.1), t, between(r, 0.2, 1));
  }
  return o;
}
/** Water thrown up: a hiss of drops, then the last of them falling back one by one. */
function spray(r: Rand, s: number, power: number): Buf {
  const hiss = shape(filter(filter(noise(s, r), 'high', 900), 'low', (t) => 9500 * Math.exp(-t * 1.5) + 1500), (t) => hit(0.03, 0.17 * power)(t) + 0.16 * hit(0.25, 0.4)(t));
  const o = mix(s, [hiss, 0.5]);
  for (let i = 0; i < 130 * power * s; i++) {
    const t = 0.05 + r() ** 1.3 * s * 0.85;
    add(o, bubble(spread(r, 900, 5200), 0.15, r), t, 0.22 * between(r, 0.2, 1) * (1 - t / s));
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

/** Leaves: a hiss that shivers, never evenly. */
function leaves(r: Rand, s: number, gust: (t: number) => number): Buf {
  const shiver = filter(filter(noise(s, r), 'low', 7, 0.6), 'low', 7, 0.6), top = shiver.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return filter(noise(s, r), 'high', 3300).map((v, i) => v * gust(i / 48000) ** 3 * (0.7 + (0.6 * shiver[i]) / top));
}

const PADS = 1 << 17; // samples in a held note: 2.7 s

export const RECIPES: Record<string, Recipe> = {
  // The trampoline
  bedIn: { takes: 5, level: -17, make: (r) => {
    const f = between(r, 74, 84), skin = ring(0.6, [[f, 1, 0.07], [f * 1.59, 0.5, 0.05], [f * 2.14, 0.35, 0.04], [f * 2.65, 0.22, 0.03], [f * 3.6, 0.1, 0.022]], r);
    return mix(0.6, [thud(0.6, 170, 62, 0.035, 0.075), 0.9], [knock(r, 0.4, between(r, 285, 330), 0.036), 0.62], [skin, 0.5], [puff(r, 0.6, 2600, 240, 0.035), 0.55], [rustle(r, 0.2, 14, 700, 2600, (u) => u * u), 0.18], [springs(r, 0.5, 7, 1500), 0.09, 0.012]);
  } },
  bedDown: { takes: 4, level: -30, make: (r) => { // springs being pulled: a creak that tightens
    const s = 0.42, o = buf(s);
    let t = 0.01;
    while (t < s - 0.05) {
      const u = t / s;
      add(o, ring(0.09, [[between(r, 620, 660), 1, 0.012], [between(r, 1180, 1260), 0.7, 0.009], [between(r, 2050, 2300), 0.45, 0.006]], r), t, Math.sin(Math.PI * u) * between(r, 0.4, 1));
      t += between(r, 0.7, 1.4) / (28 + 95 * u);
    }
    return filter(o, 'low', 3400);
  } },
  bedOut: { takes: 5, level: -23, make: (r) => {
    const s = 0.75, air = shape(filter(noise(s, r), 'band', (t) => 220 + 900 * Math.min(1, t / 0.13) ** 1.5, 1.1), swell(0.28, 0.3));
    return mix(s, [filter(air, 'low', 3200), 0.9], [thud(0.4, 58, 118, 0.06, 0.05, 1.2), 0.55], [springs(r, s, 20, 2900), 0.3, 0.02], [rustle(r, 0.12, 10, 1200, 4200, (u) => u), 0.3]);
  } },
  // Air and cloth
  swish: { takes: 6, level: -24, make: (r) => {
    const s = between(r, 0.24, 0.32), top = between(r, 900, 1300);
    return shape(mix(s, [filter(pink(s, r), 'band', (t) => top * (0.45 + 0.75 * Math.sin((Math.PI * t) / s)), 1.3)], [filter(noise(s, r), 'high', 3800), 0.05]), swell(s, 0.42));
  } },
  twist: { takes: 6, level: -27, make: (r) => {
    const s = between(r, 0.12, 0.16);
    return shape(mix(s, [filter(noise(s, r), 'band', (t) => between(r, 2300, 2320) + 2100 * (t / s), 1.6)], [rustle(r, s, 9, 2500, 6000, (u) => u), 0.5]), swell(s, 0.35));
  } },
  fold: { takes: 5, level: -26, make: (r) => mix(0.2, [rustle(r, 0.16, 34, 900, 4200, (u) => u ** 0.8), 0.8], [shape(filter(pink(0.2, r), 'band', (t) => 700 + 3200 * t, 0.9), swell(0.15, 0.6)), 1], [puff(r, 0.1, 700, 260, 0.016), 0.7, 0.07]) },
  open: { takes: 5, level: -24, make: (r) => mix(0.3, [shape(filter(noise(0.3, r), 'high', 1700), hit(0.0015, 0.011)), 0.55, 0.012], [shape(filter(pink(0.3, r), 'band', (t) => 2300 * Math.exp(-t * 6) + 350, 0.9), swell(0.24, 0.16)), 1.4], [rustle(r, 0.16, 18, 1500, 5200, (u) => u * u), 0.45, 0.02]) },
  kick: { takes: 3, level: -19, make: (r) => mix(0.35, [shape(filter(noise(0.35, r), 'high', 1400), hit(0.001, 0.013)), 0.9, 0.045], [shape(filter(pink(0.2, r), 'band', (t) => 500 + 9000 * t, 1.1), swell(0.09, 0.8)), 1.5], [thud(0.2, 260, 110, 0.02, 0.025), 0.6, 0.045]) },
  // The body going down badly
  crash: { takes: 3, level: -9, make: (r) => mix(1.1, [thud(1.1, 210, 41, 0.05, 0.15, 2.4), 1], [knock(r, 0.8, 300, 0.05), 0.55], [puff(r, 0.6, 5200, 300, 0.045), 0.9], [shape(filter(noise(0.2, r), 'band', 1500, 0.8), hit(0.001, 0.018)), 1.1], [rustle(r, 0.35, 30, 500, 2400, (u) => u ** 1.5), 0.35, 0.02], [springs(r, 1, 32, 2400), 0.34, 0.05]) },
  slam: { takes: 4, level: -15, make: (r) => mix(0.6, [thud(0.6, 150, 50, 0.04, 0.08, 1.8), 1], [knock(r, 0.4, between(r, 300, 340), 0.03), 0.6], [puff(r, 0.4, 2200, 260, 0.03), 0.8], [rustle(r, 0.2, 14, 600, 2400, (u) => u), 0.25], [springs(r, 0.5, 9, 1900), 0.13, 0.02]) },
  // The sprung floor
  step: { takes: 8, level: -29, make: (r) => mix(0.2, [thud(0.2, between(r, 150, 185), 82, 0.016, 0.02), 0.8], [knock(r, 0.15, between(r, 350, 430), 0.011), 0.55], [puff(r, 0.15, between(r, 1500, 2300), 300, 0.011), 0.8], [ring(0.15, [[between(r, 215, 240), 1, 0.02], [between(r, 390, 430), 0.5, 0.012]], r), 0.22], [rustle(r, 0.06, 4, 1500, 3800, (u) => u), 0.2, 0.03]) },
  hand: { takes: 6, level: -21, make: (r) => mix(0.3, [shape(filter(noise(0.3, r), 'band', between(r, 1300, 1700), 0.9), hit(0.0012, 0.011)), 1.2], [thud(0.3, 190, 92, 0.018, 0.03), 0.9], [knock(r, 0.2, between(r, 380, 450), 0.016), 0.6], [ring(0.3, [[186, 1, 0.04], [288, 0.6, 0.03], [431, 0.35, 0.02]], r), 0.3]) },
  floorIn: { takes: 5, level: -17, make: (r) => {
    const f = between(r, 92, 100);
    return mix(0.5, [thud(0.5, 180, 66, 0.025, 0.055, 1.9), 1], [knock(r, 0.4, between(r, 320, 370), 0.028), 0.65], [ring(0.5, [[f, 1, 0.07], [f * 1.94, 0.7, 0.05], [f * 3.05, 0.45, 0.035], [f * 4.4, 0.25, 0.022]], r), 0.45], [puff(r, 0.3, 2400, 300, 0.02), 0.7], [springs(r, 0.4, 12, 1700), 0.13, 0.015]);
  } },
  floorOut: { takes: 4, level: -21, make: (r) => mix(0.5, [shape(filter(noise(0.5, r), 'band', (t) => 260 + 8000 * t, 0.9), swell(0.2, 0.3)), 0.9], [thud(0.3, 70, 150, 0.04, 0.035, 1.2), 0.7], [springs(r, 0.5, 14, 2300), 0.26, 0.01]) },
  // The foam pit: a deep soft poof, then blocks tumbling back
  foam: { takes: 2, level: -12, wide: true, make: (r) => {
    const s = 1.7, body = mix(s, [thud(s, 120, 40, 0.07, 0.13, 1.4), 1], [knock(r, 0.8, 280, 0.06), 0.4], [puff(r, s, 2300, 170, 0.1), 1.2]);
    return both(() => {
      const o = mix(s, [body]);
      for (let i = 0; i < 26; i++) {
        const t = 0.09 + r() ** 1.5 * 1.25, k = between(r, 0.12, 0.5) * (1.2 - t / s);
        add(o, mix(0.2, [thud(0.2, spread(r, 170, 330), 105, 0.02, 0.022), 0.7], [puff(r, 0.2, spread(r, 700, 2100), 240, 0.018), 0.8]), t, k);
      }
      return add(o, filter(rustle(r, 1.1, 50, 400, 1700, (u) => u ** 1.7), 'low', 2200), 0.05, 0.3);
    });
  } },
  riser: { level: -23, wide: true, make: (r) => both((k) => {
    const s = 1.5, o = shape(filter(pink(s, r), 'band', (t) => 260 * 14 ** (t / s), 1.4), (t) => (t / s) ** 2.2 * Math.min(1, (s - t) * 40));
    for (const [n, a] of [[50, 0.3], [57, 0.24], [62, 0.2], [66, 0.12]] as const) add(o, sine(s, (t) => hz(n) * (1 + 0.004 * (k ? 1 : -1)) * 2 ** ((t / s - 1) * 0.42), (t) => (t / s) ** 2.4 * Math.min(1, (s - t) * 40), k), 0, a * 0.6);
    return o;
  }) },
  // Water
  plunge: { takes: 2, level: -10, wide: true, make: (r) => {
    const s = 2.7, core = mix(s, [shape(filter(noise(0.4, r), 'band', 700, 0.6), hit(0.002, 0.03)), 0.9], [thud(0.8, 130, 46, 0.09, 0.1, 1.5), 1],
      [sine(0.7, (t) => 105 + 920 * t * t, swell(0.55, 0.4)), 0.55, 0.13]); // the hole it leaves closing again
    return both(() => mix(s, [core], [spray(r, s, 1), 0.9], [bubbles(r, 1.6, 46, 170, 900, (u) => u ** 1.3), 0.4, 0.2]));
  } },
  slit: { takes: 2, level: -14, wide: true, make: (r) => { // hardly a splash: a rip, then a column of bubbles
    const s = 2.4, core = mix(s, [shape(filter(noise(0.5, r), 'band', (t) => 3400 * Math.exp(-t * 9) + 420, 1), hit(0.004, 0.045)), 1.1], [thud(0.8, 105, 44, 0.1, 0.12, 1.3), 1], [sine(0.6, (t) => 130 + 420 * t, swell(0.42, 0.45)), 0.5, 0.17]);
    return both(() => mix(s, [core], [spray(r, 1.7, 0.45), 0.45, 0.06], [bubbles(r, 1.5, 60, 240, 1300, (u) => u ** 1.2), 0.4, 0.2]));
  } },
  slap: { takes: 2, level: -8, wide: true, make: (r) => {
    const s = 2.4, core = mix(s, [shape(filter(noise(0.3, r), 'high', 500), hit(0.0008, 0.013)), 1.1], [shape(filter(noise(0.5, r), 'band', 1100, 0.7), hit(0.001, 0.045)), 1.2], [thud(0.8, 240, 58, 0.03, 0.08, 2.2), 1]);
    return both(() => mix(s, [core], [spray(r, s, 1.3), 1, 0.01], [bubbles(r, 1, 22, 200, 900, (u) => u), 0.3, 0.3]));
  } },
  surface: { level: -20, wide: true, make: (r) => both(() => mix(1.6, [shape(filter(filter(noise(1.6, r), 'high', 500), 'low', (t) => 1200 + 6500 * Math.exp(-t * 3)), swell(0.7, 0.3)), 0.6], [bubbles(r, 1.5, 90, 700, 4200, (u) => u ** 1.4), 0.6, 0.04], [bubbles(r, 0.6, 16, 220, 700, (u) => u), 0.6])) },
  under: { level: -24, wide: true, loop: true, make: (r) => both(() => loop(mix(7, [filter(pink(7, r), 'low', 210), 1.6], [bubbles(r, 7, 46, 190, 1000, (u) => u), 0.2]), 1)) },
  // Out there
  meadow: { level: -36, wide: true, loop: true, make: (r) => {
    const s = 12.5, gust = (a: number, b: number) => (t: number) => 0.55 + 0.25 * Math.sin(t * 0.74 + a) + 0.2 * Math.sin(t * 1.31 + b);
    return both((k) => loop(mix(s, [shape(filter(pink(s, r), 'band', (t) => 520 + 260 * Math.sin(t * 0.5 + k), 0.5), gust(k, 2)), 1], [leaves(r, s, gust(k + 1, 3)), 0.11]), 1.5));
  } },
  dusk: { level: -36, wide: true, loop: true, make: (r) => { // crickets, near and far
    const s = 10, o: [Buf, Buf] = [buf(s), buf(s)];
    for (const [f, every, len, pan, g] of [[4150, 1.13, 3, 0.25, 1], [4480, 1.41, 4, 0.8, 0.7], [3820, 0.93, 3, 0.6, 0.4], [4730, 1.77, 5, 0.1, 0.35]]) {
      for (let t = r(); t < s - 0.3; t += every * between(r, 0.93, 1.08)) for (let i = 0; i < len; i++) {
        const x = sine(0.03, f * between(r, 0.997, 1.003), (u) => Math.sin((Math.PI * u) / 0.03) * (0.6 + 0.4 * Math.sin(u * 1900)));
        add(o[0], x, t + i * 0.047, g * Math.cos(pan * 1.57));
        add(o[1], x, t + i * 0.047 + 0.0003, g * Math.sin(pan * 1.57));
      }
    }
    return [loop(filter(o[0], 'low', 6500), 1), loop(filter(o[1], 'low', 6500), 1)];
  } },
  sea: { level: -31, wide: true, loop: true, make: (r) => {
    const s = 14.2, waves = [0.6, 4.4, 8.3];
    return both((k) => {
      const o = mix(s, [filter(pink(s, r), 'low', 380), 0.6]);
      waves.forEach((w, i) => add(o, shape(filter(noise(6, r), 'band', (t) => 380 + 1500 * swell(5.4, 0.35)(t), 0.5), swell(5.4, 0.38, 1.4)), w + (k ? 0.12 : 0), 0.42 * [1, 0.7, 0.9, 0.6][i]));
      return loop(o, 1.2);
    });
  } },
  wind: { level: -22, wide: true, loop: true, make: (r) => both(() => loop(pink(7, r), 1)) }, // shaped as it plays
  bird: { takes: 9, level: -33, make: (r, take) => { // three kinds, three songs each
    const o = buf(1.5), kind = take % 3, base = kind === 0 ? between(r, 3100, 3500) : kind === 1 ? between(r, 4300, 4900) : between(r, 2100, 2500);
    let t = 0.02;
    for (let i = 0, n = [4, 7, 3][kind] + Math.floor(r() * 2); i < n && t < 1.25; i++) {
      const d = [between(r, 0.07, 0.13), between(r, 0.035, 0.05), between(r, 0.14, 0.24)][kind], a = base * between(r, 0.86, 1.18), b = a * [between(r, 0.72, 1.3), 0.8, between(r, 0.88, 1.1)][kind], trill = kind === 2 ? 0 : 26;
      add(o, sine(d, (u) => a + (b - a) * (u / d) + 90 * Math.sin(u * TAU * trill), swell(d, 0.3)), t, between(r, 0.5, 1));
      add(o, sine(d, (u) => 2 * (a + (b - a) * (u / d)), swell(d, 0.3)), t, 0.09);
      t += d + [between(r, 0.03, 0.09), 0.035, between(r, 0.05, 0.12)][kind];
    }
    return mix(1.5, [filter(o, 'low', 7000), 0.6], [reverb(o, 1.3, 0.35, 2), 0.7]);
  } },
  gull: { takes: 4, level: -33, make: (r) => {
    const o = buf(2), n = 2 + Math.floor(r() * 3), f = between(r, 1000, 1200);
    for (let i = 0; i < n; i++) for (let h = 1; h < 6; h++) add(o, sine(0.34, (u) => h * f * (0.82 + 0.35 * Math.sin((Math.PI * Math.min(1, u / 0.3)) ** 0.8)) * (1 + 0.012 * Math.sin(u * 170)), swell(0.32, 0.25)), 0.05 + i * 0.36, [0.5, 1, 0.6, 0.3, 0.15][h - 1] * (1 - i * 0.16));
    return mix(2, [filter(o, 'low', 4200), 0.35], [reverb(o, 1.8, 0.3, 3), 1]);
  } },
  // Instruments: played at other pitches from here
  kalimba: { takes: 3, level: -17, make: (r, take) => { // D4 D5 D6
    const f = hz([62, 74, 86][take]), long = [0.5, 0.32, 0.2][take];
    return mix(2.4, [strike(ring(2.4, [[f, 1, long], [f * 2.002, 0.16, long * 0.4], [f * 5.42, 0.1, 0.06], [f * 9.1, 0.035, 0.025]], r), 1.2), 1], [shape(filter(noise(0.05, r), 'band', 2200, 1), hit(0.0006, 0.004)), 0.12], [ring(0.3, [[f * 0.5, 0.2, 0.05], [182, 0.16, 0.03]], r), 0.5]);
  } },
  mallet: { takes: 3, level: -18, make: (r, take) => { // D3 A3 D4
    const f = hz([50, 57, 62][take]), long = [0.75, 0.6, 0.48][take];
    return mix(3, [strike(ring(3, [[f, 1, long], [f * 2, 0.12, long * 0.5], [f * 3.98, [0.3, 0.2, 0.14][take], long * 0.26], [f * 9.9, 0.025, 0.03]], r), 3)], [filter(shape(noise(0.05, r), hit(0.002, 0.008)), 'low', 500), 0.3]);
  } },
  bell: { takes: 2, level: -21, make: (r, take) => { // D5 D6
    const f = hz([74, 86][take]);
    return strike(ring(3.4, [[f, 1, 0.55], [f * 1.0025, 0.5, 0.6], [f * 2.005, 0.32, 0.36], [f * 3.01, 0.16, 0.2], [f * 4.17, 0.13, 0.13], [f * 5.43, 0.07, 0.08], [f * 6.79, 0.03, 0.05]], r), 0.8);
  } },
  harp: { takes: 3, level: -19, make: (r, take) => filter(pluck(2.6, hz([50, 62, 74][take]), r, [0.34, 0.46, 0.6][take], [0.5, 0.36, 0.24][take]), 'low', 5200) }, // D3 D4 D5
  bass: { level: -21, make: (r) => mix(1.8, [strike(ring(1.8, [[hz(38), 1, 0.32], [hz(38) * 2, 0.6, 0.24], [hz(38) * 3, 0.42, 0.17], [hz(38) * 4, 0.3, 0.12], [hz(38) * 5, 0.16, 0.08], [hz(38) * 6, 0.08, 0.05]], r), 5)]) }, // D2
  pad: { takes: 3, level: -26, wide: true, loop: true, make: (r, take) => { // D3 D4 D5, held for ever
    const f = hz([50, 62, 74][take]);
    return both(() => choir(PADS, f, (h) => (h % 2 ? 1 : 0.62) / h ** (1.35 + take * 0.4), 17, r));
  } },
  glass: { level: -29, wide: true, loop: true, make: (r) => both(() => choir(PADS, hz(74), (h) => [0, 1, 0.5, 0, 0.32, 0, 0.12, 0, 0.12][h] ?? 0, 9, r)) }, // D5
  back: { level: -23, make: (r) => { // a bell the wrong way round, to land on
    const f = hz(74), x = strike(ring(0.55, [[f, 1, 0.12], [f * 1.5, 0.5, 0.1], [f * 2.01, 0.35, 0.08], [f * 3, 0.1, 0.05]], r), 6);
    return shape(x.slice().reverse(), (t) => Math.min(1, t * 6));
  } },
  spark: { takes: 3, level: -28, wide: true, make: (r) => both(() => {
    const o = buf(1.5);
    for (let i = 0; i < 16; i++) add(o, ring(0.7, [[hz([86, 88, 90, 93, 95, 98][Math.floor(r() * 6)]) * between(r, 0.998, 1.002), 1, between(r, 0.03, 0.09)]], r), 0.01 + r() ** 1.4 * 0.75, between(r, 0.15, 0.8));
    return strike(o, 1);
  }) },
  tick: { takes: 4, level: -32, make: (r) => strike(ring(0.12, [[between(r, 1720, 1800), 1, 0.009], [between(r, 2850, 3000), 0.5, 0.006], [860, 0.4, 0.012]], r), 0.4) },
  // Buttons
  tap: { takes: 3, level: -27, make: (r) => mix(0.16, [ring(0.16, [[between(r, 540, 570), 1, 0.014], [1240, 0.35, 0.008], [2380, 0.12, 0.004]], r)], [filter(shape(noise(0.03, r), hit(0.0005, 0.002)), 'high', 1500), 0.14]) },
  paper: { takes: 3, level: -28, make: (r) => mix(0.35, [shape(filter(noise(0.3, r), 'band', (t) => 1500 + 9000 * t, 0.8), swell(0.24, 0.6)), 0.7], [rustle(r, 0.24, 26, 1800, 6500, (u) => u), 0.6]) },
};
