// What the sounds are made of. Everything works on plain arrays at 48 kHz and comes out the same every time.
export const SR = 48000;
export type Buf = Float32Array;
export const TAU = Math.PI * 2;
export const buf = (s: number): Buf => new Float32Array(Math.round(s * SR));
export const db = (d: number) => 10 ** (d / 20);
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export type Rand = () => number;
export function rand(seed: number): Rand {
  let a = seed * 0x9e3779b9 | 0;
  return () => {
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (r: Rand, a: number, b: number) => a + (b - a) * r();
/** The same, but spread evenly by ear. */
export const spread = (r: Rand, a: number, b: number) => a * (b / a) ** r();

export function noise(s: number, r: Rand): Buf {
  const o = buf(s);
  for (let i = 0; i < o.length; i++) o[i] = r() * 2 - 1;
  return o;
}
/** Noise with less and less toward the top, as in nature. */
export function pink(s: number, r: Rand): Buf {
  const o = buf(s), b = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < o.length; i++) {
    const w = r() * 2 - 1;
    b[0] = 0.99886 * b[0] + w * 0.0555179; b[1] = 0.99332 * b[1] + w * 0.0750759; b[2] = 0.969 * b[2] + w * 0.153852;
    b[3] = 0.8665 * b[3] + w * 0.3104856; b[4] = 0.55 * b[4] + w * 0.5329522; b[5] = -0.7616 * b[5] - w * 0.016898;
    o[i] = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362) * 0.11;
    b[6] = w * 0.115926;
  }
  return o;
}

type Over = number | ((t: number) => number); // t: s from the start
const at = (v: Over, t: number) => (typeof v === 'number' ? v : v(t));

/** A two-pole filter that can move without clicking. */
export function filter(x: Buf, kind: 'low' | 'high' | 'band', freq: Over, q: Over = 0.7): Buf {
  const o = new Float32Array(x.length);
  let a = 0, b = 0, g = 0, k = 1;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) {
      g = Math.tan(Math.PI * Math.min(0.46, Math.max(10, at(freq, i / SR)) / SR));
      k = 1 / at(q, i / SR);
    }
    const h = 1 / (1 + g * (g + k)), v3 = x[i] - b, v1 = h * (a + g * v3), v2 = b + g * v1;
    a = 2 * v1 - a;
    b = 2 * v2 - b;
    o[i] = kind === 'low' ? v2 : kind === 'band' ? k * v1 : x[i] - k * v1 - v2;
  }
  return o;
}
export const shape = (x: Buf, f: (t: number) => number): Buf => x.map((v, i) => v * f(i / SR));
export const gain = (x: Buf, g: number): Buf => x.map((v) => v * g);
/** Up over `a` s, then away by half every `half` s. */
export const hit = (a: number, half: number) => (t: number) => (t < a ? Math.sin((Math.PI / 2) * (t / a)) : 0.5 ** ((t - a) / half));
/** Up and down again over `s`, highest at `top` of it. */
export const swell = (s: number, top = 0.5, sharp = 1) => (t: number) => {
  const u = t / s;
  if (u <= 0 || u >= 1) return 0;
  const v = u < top ? u / top : (1 - u) / (1 - top);
  return Math.sin((Math.PI / 2) * v) ** (2 * sharp);
};
export const soft = (x: Buf, drive = 1): Buf => x.map((v) => Math.tanh(v * drive) / Math.tanh(drive));

export function add(to: Buf, x: Buf, when = 0, g = 1): Buf {
  const s = Math.round(when * SR);
  for (let i = Math.max(0, -s); i < x.length && i + s < to.length; i++) to[i + s] += x[i] * g;
  return to;
}
export function mix(s: number, ...parts: [x: Buf, g?: number, when?: number][]): Buf {
  const o = buf(s);
  for (const [x, g = 1, when = 0] of parts) add(o, x, when, g);
  return o;
}

/** A sine that can slide. */
export function sine(s: number, freq: Over, amp: Over = 1, phase = 0): Buf {
  const o = buf(s);
  let p = phase;
  for (let i = 0; i < o.length; i++) {
    o[i] = Math.sin(p) * at(amp, i / SR);
    p += (TAU * at(freq, i / SR)) / SR;
  }
  return o;
}

/** Something struck: each part of it rings at its own pitch and dies away at its own rate. */
export function ring(s: number, modes: [freq: number, amp: number, half: number][], r?: Rand): Buf {
  const o = buf(s);
  for (const [f, a, half] of modes) {
    if (f > SR * 0.45) continue;
    const w = (TAU * f) / SR, d = 0.5 ** (1 / (half * SR)), c = 2 * d * Math.cos(w), e = -d * d, p = r ? r() * 0.6 : 0;
    let y1 = Math.sin(p - w) * a / d, y2 = Math.sin(p - 2 * w) * a / d / d;
    const n = Math.min(o.length, Math.ceil(half * 14 * SR));
    for (let i = 0; i < n; i++) {
      const y = c * y1 + e * y2;
      o[i] += y;
      y2 = y1;
      y1 = y;
    }
  }
  return o;
}

/** What it is struck with: a softer mallet leaves the top out. */
export const strike = (x: Buf, ms: number): Buf => {
  const n = Math.round((ms / 1000) * SR);
  return x.map((v, i) => (i < n ? v * (0.5 - 0.5 * Math.cos((Math.PI * i) / n)) : v));
};

/** A plucked string. */
export function pluck(s: number, f: number, r: Rand, bright: number, half: number, where = 0.22): Buf {
  const len = SR / f, n = Math.floor(len - 0.5), frac = len - 0.5 - n, line = new Float32Array(n), o = buf(s);
  let low = 0, prev = 0;
  const burst = new Float32Array(n).map(() => r() * 2 - 1);
  for (let i = 0; i < n; i++) line[i] = low += (burst[i] - low) * bright;
  const mean = line.reduce((a, b) => a + b, 0) / n, comb = Math.round(n * where), first = line.slice();
  for (let i = 0; i < n; i++) line[i] = first[i] - mean - (first[(i - comb + n) % n] - mean) * 0.8;
  const keep = 0.5 ** (len / SR / half), ap = (1 - frac) / (1 + frac);
  let x1 = 0, y1 = 0;
  for (let i = 0, k = 0; i < o.length; i++) {
    const v = line[k], w = keep * (0.5 * v + 0.5 * prev);
    prev = v;
    const y = ap * w + x1 - ap * y1; // tunes it between samples
    x1 = w;
    y1 = y;
    line[k] = y;
    o[i] = v;
    k = (k + 1) % n;
  }
  return o;
}

/** A bubble of air in water: it rings at a pitch set by its size, rising as it nears the surface. */
export function bubble(f: number, rise: number, r: Rand): Buf {
  const half = 0.7 * 2.2 / (0.13 * f + 0.0072 * f ** 1.5) * 4, s = Math.min(0.5, half * 9);
  return shape(sine(s, (t) => f * (1 + rise * t / s), hit(0.0008, half), r() * TAU), (t) => Math.min(1, (s - t) * 400));
}

/** A room, or a valley: thousands of soft echoes. Left and right differ, which makes it wide. */
export function reverb(x: Buf, tail: number, bright: number, seed: number, pre = 0.012): Buf {
  const o = new Float32Array(x.length), delays = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797].map((d, i) => d + seed * 37 + i * seed * 7);
  const lines = delays.map((d) => new Float32Array(d)), ks = delays.map((d) => 0.001 ** (d / SR / tail)), lows = new Float32Array(8), at = new Int32Array(8);
  // Two passes through short all-pass echoes smear the start.
  let y = x;
  for (const d of [113, 337, 271, 197]) {
    const n = d + seed * 11, z = new Float32Array(n), out = new Float32Array(y.length);
    for (let i = 0; i < y.length; i++) {
      const v = z[i % n], u = y[i] + 0.62 * v;
      out[i] = v - 0.62 * u;
      z[i % n] = u;
    }
    y = out;
  }
  const lag = Math.round(pre * SR);
  for (let i = 0; i < x.length; i++) {
    const v = lines.map((l, k) => (lows[k] += (l[at[k]] - lows[k]) * bright)), sum = v.reduce((a, b) => a + b, 0) / 4, into = i >= lag ? y[i - lag] : 0;
    for (let k = 0; k < 8; k++) {
      lines[k][at[k]] = into * 0.35 + (v[k] - sum) * ks[k];
      at[k] = (at[k] + 1) % delays[k];
    }
    o[i] = (v[0] - v[1] + v[2] - v[3] + v[4] - v[5] + v[6] - v[7]) * 0.5;
  }
  return o;
}

/** In place, forward: n a power of two. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -TAU / len, h = len >> 1, wr = new Float64Array(h).map((_, k) => Math.cos(a * k)), wi = new Float64Array(h).map((_, k) => Math.sin(a * k));
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
      const p = i + k, q = p + h, tr = re[q] * wr[k] - im[q] * wi[k], ti = re[q] * wi[k] + im[q] * wr[k];
      re[q] = re[p] - tr; im[q] = im[p] - ti;
      re[p] += tr; im[p] += ti;
    }
  }
}
export function spectrum(x: Buf, n: number): Float64Array {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < Math.min(n, x.length); i++) re[i] = x[i];
  fft(re, im);
  return re.map((v, i) => Math.hypot(v, im[i])).slice(0, n / 2);
}
/** Many players holding one note, for ever: each partial is a little cloud instead of a line, and the end meets the start exactly. */
export function choir(n: number, f: number, partials: (h: number) => number, wide: number, r: Rand): Buf {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let h = 1; h * f < SR * 0.4 && h < 60; h++) {
    const a = partials(h);
    if (a < 1e-5) continue;
    const mid = (h * f * n) / SR, w = Math.max(0.8, ((2 ** (wide / 1200) - 1) * h * f * n) / SR);
    for (let k = Math.max(1, Math.floor(mid - 4 * w)); k <= mid + 4 * w && k < n / 2; k++) {
      const v = (a / Math.sqrt(w)) * Math.exp(-(((k - mid) / w) ** 2)), p = r() * TAU;
      re[k] += v * Math.cos(p);
      im[k] += v * Math.sin(p);
    }
  }
  fft(re, im);
  const o = Float32Array.from(re), top = o.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return gain(o, 1 / top);
}
/** Makes any texture go round without a seam: its last `over` s melt into its first. */
export function loop(x: Buf, over: number): Buf {
  const n = Math.round(over * SR), len = x.length - n, o = x.slice(0, len);
  for (let i = 0; i < n; i++) {
    const u = (i / n) * (Math.PI / 2);
    o[i] = x[i] * Math.sin(u) + x[len + i] * Math.cos(u);
  }
  return o;
}

/** How loud its loudest moment seems, in dB: the ear hardly hears the lowest notes and is keenest around 3 kHz. */
export function loudness(chans: Buf[]): number {
  let top = 1e-9;
  const w = Math.round(0.06 * SR), y = chans.map((c) => {
    const low = filter(c, 'high', 110, 0.6), up = filter(low, 'band', 3000, 0.5);
    return low.map((v, i) => v + 0.5 * up[i]);
  });
  for (let i = 0; i < y[0].length; i += w >> 1) {
    let s = 0;
    for (const c of y) for (let k = i; k < Math.min(c.length, i + w); k++) s += c[k] ** 2;
    top = Math.max(top, s / w / y.length);
  }
  return 10 * Math.log10(top);
}
export const peak = (chans: Buf[]) => chans.reduce((m, c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);
