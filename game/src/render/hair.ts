import type { Vec } from '../sim/body';

/**
 * Hair and headwear as things stuck to a ball. A place on the head is a turn (0 the face, PI the back, positive
 * toward the right ear) and a height up it (rad, 0 the level of the ears).
 */
export type Place = [turn: number, up: number];

/** A strand that swings on its own. */
export interface Rope {
  at: Place;
  link: number; // m
  width: number[]; // at each joint, so there is one link fewer than widths
  push: number; // how hard it stands off the head
  cloth?: boolean; // part of the headwear, not hair
  bead?: boolean;
  joined?: boolean; // one sheet of hair with the strand before it
  ragged?: boolean; // a sheet that ends in points
  limp?: boolean; // hangs down rather than keeping its curve
  plait?: boolean;
  loc?: 1 | 2; // one of many, in a lighter or a darker tone
}
export interface Hair {
  ropes?: Rope[];
  puffs?: [Place, out: number, size: number][]; // in head radii
  spikes?: [Place, long: number, lean?: number][]; // `lean` sweeps the tip round the head, toward the back
  strip?: Place[]; // a band of hair over the head
  rows?: number; // braided flat against the head, this many partings
  shaved?: number; // 0..1 how much scalp shows
  cap?: number; // full hair above this height on a shaved head, in head radii
  lift?: number; // how much that hair stands up, in head radii
  line?: Line; // where the hair meets the face
  sleek?: boolean; // the puffs run together with no curl to them
  combed?: number; // this many lines combed back over the head
}

const PI = Math.PI;
const ring = <T>(n: number, from: number, to: number, f: (turn: number, i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => f(from + ((to - from) * i) / (n - 1), i));
const crest = (n: number): Place[] => Array.from({ length: n }, (_, i) => { // from the brow over the top to the nape
  const a = 0.75 + (i / (n - 1)) * 2.3;
  return a < PI / 2 ? [0, a] : [PI, PI - a];
});
/** A curtain of hair round the back of the head, from one turn to another. */
const sheet = (n: number, from: number, to: number, up: number, link: number, width: number[], push: number, ragged = false): Rope[] =>
  ring(n, from, to, (turn, i) => ({ at: [turn, up], link: link * (0.9 + 0.14 * Math.sin((i / (n - 1)) * PI)) * (ragged && i % 2 ? 1.12 : 1), width, push, joined: i > 0, ragged, limp: true }));
type Puff = [Place, number, number];
type Spike = [Place, number, number?];

/** How high the hair starts, from in front of one ear to the other (rad). The eyes are at 0. */
export type Line = number[];
const LINES = {
  soft: [-0.35, 0.22, 0.46, 0.58, 0.62, 0.58, 0.46, 0.22, -0.35],
  square: [-0.1, 0.5, 0.62, 0.64, 0.65, 0.64, 0.62, 0.5, -0.1],
  high: [-0.15, 0.4, 0.66, 0.76, 0.8, 0.76, 0.66, 0.4, -0.15],
  swept: [-0.3, 0.42, 0.66, 0.72, 0.62, 0.48, 0.34, 0.2, -0.45], // from a parting on one side
  middle: [-0.7, -0.12, 0.2, 0.52, 0.9, 0.52, 0.2, -0.12, -0.7],
  bangs: [-0.75, -0.2, 0.27, 0.24, 0.27, 0.24, 0.27, -0.2, -0.75],
  wispy: [-0.6, 0.02, 0.36, 0.2, 0.42, 0.22, 0.44, 0.0, -0.6],
  messy: [-0.3, 0.3, 0.42, 0.34, 0.54, 0.36, 0.5, 0.24, -0.3],
} satisfies Record<string, Line>;

const LONG = [0.016, 0.034, 0.044, 0.046, 0.044, 0.036, 0.022];
export const HAIR = {
  // Short
  short: { line: LINES.messy, spikes: [...ring(6, -0.9, 0.9, (turn, i) => [[turn, 0.9 + 0.1 * (i % 2)], 1.2, 0.3] as Spike), ...ring(5, 1.5, 2 * PI - 1.5, (turn) => [[turn, 0.8], 1.12, 0.1] as Spike), [[PI, 1.35], 1.18, 0.2]] },
  buzz: { shaved: 0.34, line: LINES.square },
  fade: { shaved: 0.42, line: LINES.square, cap: 0.42, lift: 0.1 },
  flattop: { shaved: 0.42, line: LINES.square, cap: 0.4, lift: 0.34 },
  quiff: { shaved: 0.34, cap: 0.36, line: LINES.high, lift: 0.08, sleek: true, puffs: [[[0.34, 0.9], 1.0, 0.36], [[-0.34, 0.9], 1.0, 0.36], [[0, 0.98], 1.12, 0.4], [[0.7, 1.15], 0.92, 0.36], [[-0.7, 1.15], 0.92, 0.36], [[0, 1.45], 0.98, 0.4]] },
  slick: { line: LINES.high, combed: 5, lift: 0.05 },
  spiky: { line: LINES.messy, spikes: [...ring(7, 0.3, 2 * PI - 0.3, (turn) => [[turn, 0.95], 1.46] as Spike), ...ring(5, 1.7, 2 * PI - 1.7, (turn) => [[turn, 0.35], 1.34] as Spike), [[0, PI / 2], 1.5]] },
  mohawk: { shaved: 0.5, line: LINES.square, strip: crest(10), spikes: crest(8).map((p, i) => [p, 1.62 - Math.abs(i - 3) * 0.05] as Spike) },
  pixie: { line: LINES.swept, spikes: [...ring(5, 2.1, 2 * PI - 2.1, (turn) => [[turn, -0.5], 1.1, 0.04] as Spike), ...ring(4, -0.6, 0.8, (turn) => [[turn, 1.05], 1.12, 0.25] as Spike), [[PI, 1.2], 1.1, 0.1]] },
  curltop: { shaved: 0.4, cap: 0.4, line: LINES.square, puffs: [...ring(5, -0.95, 0.95, (turn, i) => [[turn, 0.76 + 0.08 * (i % 2)], 0.98, 0.3] as Puff), ...ring(6, 1.35, 2 * PI - 1.35, (turn) => [[turn, 0.82], 0.96, 0.3] as Puff), ...ring(3, 0, 4.2, (turn) => [[turn, 1.25], 1.1, 0.34] as Puff)] },
  loctop: { shaved: 0.42, cap: 0.4, line: LINES.square, ropes: ring(13, -1.3, 2 * PI - 1.7, (turn, i) => ({ at: [turn, 1 - 0.18 * (i % 2)], link: 0.034 + (i % 3) * 0.004, width: [0.03, 0.028, 0.026, 0.02], push: 5, loc: i % 2 ? 2 : 1 } as Rope)) },
  bald: { shaved: 1, line: LINES.square },
  // Curls
  curls: { line: LINES.soft, puffs: [...ring(6, 1.35, 2 * PI - 1.35, (turn) => [[turn, -0.05], 0.96, 0.36] as Puff), ...ring(7, 0.55, 2 * PI - 0.55, (turn) => [[turn, 0.55], 1.0, 0.38] as Puff), ...ring(4, 0.4, 5.1, (turn) => [[turn, 1.12], 1.02, 0.38] as Puff), [[0, 0.86], 0.96, 0.32]] },
  afro: { line: LINES.soft, sleek: true, puffs: [[[PI, 0.7], 0.42, 1.34], ...ring(9, 1.2, 2 * PI - 1.2, (turn) => [[turn, 0.05], 1.22, 0.38] as Puff), ...ring(8, 0.75, 2 * PI - 0.75, (turn) => [[turn, 0.7], 1.32, 0.42] as Puff), ...ring(3, 0, 4.2, (turn) => [[turn, 1.3], 1.36, 0.46] as Puff)] },
  puff: { shaved: 0.06, line: LINES.soft, combed: 4, sleek: true, puffs: [[[PI, 1], 1.5, 0.66]] },
  puffs: { shaved: 0.06, line: LINES.soft, sleek: true, puffs: [[[1.9, 0.72], 1.42, 0.56], [[-1.9, 0.72], 1.42, 0.56]] },
  // Braided and twisted
  rows: { shaved: 0.12, rows: 5, line: LINES.soft, ropes: ring(6, PI - 0.95, PI + 0.95, (turn, i) => ({ at: [turn, -0.35], link: 0.052, width: [0.026, 0.028, 0.026, 0.024, 0.016], push: 1.8, bead: true, loc: i % 2 ? 2 : 1 } as Rope)) },
  locs: { line: LINES.soft, ropes: ring(15, 1.35, 2 * PI - 1.35, (turn, i) => ({ at: [turn, i % 2 ? 0.75 : 0.25], link: 0.064 + (i % 3) * 0.005, width: [0.02, 0.026, 0.027, 0.026, 0.02], push: 0.8, limp: true, loc: i % 2 ? 2 : 1 } as Rope)) },
  braids: { line: LINES.middle, ropes: ([2.0, -2.0] as const).map((turn) => ({ at: [turn, -0.3], link: 0.056, width: [0.036, 0.046, 0.046, 0.043, 0.038, 0.032], push: 1.2, plait: true } as Rope)) },
  plait: { line: LINES.swept, ropes: [{ at: [PI, -0.35], link: 0.056, width: [0.046, 0.054, 0.054, 0.05, 0.044, 0.038, 0.03], push: 0.7, plait: true }] },
  // Up
  tail: { line: LINES.soft, ropes: [{ at: [PI, 0.5], link: 0.052, width: [0.034, 0.05, 0.06, 0.06, 0.05, 0.034, 0.01], push: 7, bead: true }] },
  highpony: { line: LINES.high, combed: 4, ropes: [{ at: [PI, 0.8], link: 0.062, width: [0.034, 0.054, 0.062, 0.062, 0.056, 0.046, 0.03, 0.01], push: 8, bead: true }] },
  pigtails: { line: LINES.bangs, ropes: ([1.9, -1.9] as const).map((turn) => ({ at: [turn, 0.3], link: 0.048, width: [0.03, 0.048, 0.056, 0.054, 0.042, 0.01], push: 6, bead: true } as Rope)) },
  bun: { line: LINES.soft, combed: 4, puffs: [[[PI, 0.95], 1.14, 0.46]], sleek: true },
  buns: { line: LINES.bangs, puffs: [[[1.85, 0.85], 1.12, 0.44], [[-1.85, 0.85], 1.12, 0.44]], sleek: true },
  topknot: { shaved: 0.42, cap: 0.34, line: LINES.high, puffs: [[[PI, 1.25], 1.16, 0.36]], sleek: true },
  halfup: { line: LINES.swept, puffs: [[[PI, 1.05], 1.12, 0.36]], sleek: true, ropes: sheet(9, 1.45, 2 * PI - 1.45, 0.45, 0.062, LONG, 0.7) },
  // Down
  curtains: { line: LINES.middle, ropes: sheet(9, 1.2, 2 * PI - 1.2, 0.6, 0.05, [0.016, 0.036, 0.046, 0.044, 0.026], 0.6) },
  bob: { line: LINES.bangs, ropes: sheet(9, 1.25, 2 * PI - 1.25, 0.55, 0.056, [0.016, 0.038, 0.05, 0.05, 0.04, 0.026], 0.5) },
  long: { line: LINES.swept, ropes: sheet(9, 1.3, 2 * PI - 1.3, 0.55, 0.078, LONG, 0.5) },
  bangs: { line: LINES.bangs, ropes: sheet(9, 1.25, 2 * PI - 1.25, 0.55, 0.09, LONG, 0.4) },
  flow: { line: LINES.middle, ropes: sheet(9, 1.3, 2 * PI - 1.3, 0.55, 0.055, [0.016, 0.036, 0.046, 0.044, 0.032, 0.008], 1.6, true) },
  wolf: { line: LINES.wispy, spikes: ring(7, 1.3, 2 * PI - 1.3, (turn, i) => [[turn, 0.25 - 0.3 * (i % 2)], 1.2, 0.05] as Spike), ropes: sheet(9, 1.4, 2 * PI - 1.4, 0.4, 0.056, [0.016, 0.036, 0.042, 0.04, 0.03, 0.008], 2, true) },
  mullet: { line: LINES.messy, spikes: [...ring(6, -1, 1, (turn) => [[turn, 0.95], 1.18, 0.25] as Spike), [[PI, 1.3], 1.14, 0.2]], ropes: sheet(7, 2.1, 2 * PI - 2.1, 0.2, 0.056, [0.016, 0.036, 0.046, 0.044, 0.032, 0.01], 1.3, true) },
  sideswept: { shaved: 0.36, line: LINES.swept, cap: 0.44, ropes: sheet(8, 0.95, PI + 0.35, 0.75, 0.06, [0.016, 0.036, 0.046, 0.046, 0.038, 0.024], 0.5) },
} satisfies Record<string, Hair>;
export type HairStyle = keyof typeof HAIR;

/** The loose ends of a knotted headband. */
export const KNOT: Rope[] = [
  { at: [PI - 0.12, 0.42], link: 0.085, width: [0.02, 0.019, 0.019, 0.018, 0.017], push: 8, cloth: true },
  { at: [PI + 0.12, 0.42], link: 0.07, width: [0.02, 0.018, 0.018, 0.017], push: 13, cloth: true },
];

export interface Vec3 extends Vec { z: number } // z toward us
type Bead = Vec3 & { vx: number; vy: number; vz: number };
export interface Head { at: Vec3; up: Vec; r: number }
const TICK = 1 / 240;
const FASTEST = 5.5; // m/s, past the head

/**
 * Moves the ropes in the round, so hair goes behind the head or in front of it and never through it. Each strand
 * lags, flies out in a spin and swings round in a twist.
 */
export class Ropes {
  private runs: Bead[][] = [];
  private set: Rope[] = [];
  private head: Head | null = null;
  private owed = 0;

  /** `root` says where a rope starts and which way is off the head there. */
  swing(set: Rope[], head: Head, root: (r: Rope) => { at: Vec3; out: Vec3 }, dt: number): void {
    const was = this.head, fresh = !was || Math.hypot(was.at.x - head.at.x, was.at.y - head.at.y) > 0.9 || set.length !== this.set.length || set.some((r, i) => r !== this.set[i]);
    this.set = set;
    this.head = { ...head, at: { ...head.at } };
    const roots = set.map(root);
    if (fresh) {
      this.owed = 0;
      this.runs = set.map((rope, k) => {
        // Combed down over the ball of the head from its root, then straight down.
        const { at } = roots[k], { up, r } = head, o = head.at, dx = at.x - o.x, dy = at.y - o.y, dz = at.z - o.z, high = dx * up.x + dy * up.y;
        const sx = dx - up.x * high, sy = dy - up.y * high, flat = Math.hypot(sx, sy, dz) || 1e-6, out = r + 0.02;
        let a = Math.atan2(high, flat), p = { x: at.x, y: at.y, z: at.z };
        return rope.width.map((_, i) => {
          if (i && a > 0) {
            a -= rope.link / out;
            const c = (Math.cos(a) * out) / flat, s = Math.sin(a) * out;
            p = { x: o.x + sx * c + up.x * s, y: o.y + sy * c + up.y * s, z: o.z + dz * c };
          } else if (i) p = { x: p.x - up.x * rope.link, y: p.y - up.y * rope.link, z: p.z };
          return { ...p, vx: 0, vy: 0, vz: 0 };
        });
      });
      for (let i = 0; i < 240; i++) this.tick(roots, head, TICK * 1.6, 0.98); // hang still before anyone looks
      return;
    }
    if (!dt) return;
    // Small even steps, with the head carried along between them, move the same at any frame rate.
    this.owed = Math.min(this.owed + dt, 0.05);
    const n = Math.max(1, Math.round(this.owed / TICK)), h = this.owed / n;
    const from = this.runs.map((run) => ({ x: run[0].x, y: run[0].y, z: run[0].z }));
    const move = { x: (head.at.x - was.at.x) / n, y: (head.at.y - was.at.y) / n };
    for (let s = 1; s <= n; s++) {
      const t = s / n, mid = (a: number, b: number) => a + (b - a) * t;
      const now: Head = { r: head.r, up: head.up, at: { x: mid(was.at.x, head.at.x), y: mid(was.at.y, head.at.y), z: 0 } };
      this.tick(roots.map(({ at, out }, k) => ({ at: { x: mid(from[k].x, at.x), y: mid(from[k].y, at.y), z: mid(from[k].z, at.z) }, out })), now, h, 1, move);
    }
    this.owed = 0;
  }

  private tick(roots: { at: Vec3; out: Vec3 }[], head: Head, h: number, keep: number, move = { x: 0, y: 0 }): void {
    const drag = Math.exp(-3.4 * h) * keep;
    this.set.forEach((rope, k) => {
      const { at, out } = roots[k], run = this.runs[k], first = run[0];
      first.x = at.x; first.y = at.y; first.z = at.z;
      for (let i = 1; i < run.length; i++) {
        const p = run[i], a = run[i - 1], ox = p.x, oy = p.y, oz = p.z, stiff = rope.push / i ** 0.7;
        p.vx = p.vx * drag + out.x * stiff * h;
        p.vy = p.vy * drag + (out.y * stiff - 7.5) * h;
        p.vz = p.vz * drag + out.z * stiff * h;
        if (i > 1) { // hair curves, it doesn't fold
          const b = run[i - 2], k = (rope.limp ? 34 : 150) * h;
          p.vx += (2 * a.x - b.x - p.x) * k; p.vy += (2 * a.y - b.y - p.y) * k; p.vz += (2 * a.z - b.z - p.z) * k;
        }
        p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
        for (let pass = 0; pass < 2; pass++) {
          // Outside the head and the neck...
          const thick = head.r * 0.98 + rope.width[i] * 0.35;
          const hx = p.x - head.at.x, hy = p.y - head.at.y, hz = p.z - head.at.z, d = Math.hypot(hx, hy, hz) || 1e-6;
          if (d < thick) { const f = thick / d; p.x = head.at.x + hx * f; p.y = head.at.y + hy * f; p.z = head.at.z + hz * f; }
          const low = -(hx * head.up.x + hy * head.up.y); // how far down the body
          if (low > head.r) {
            const sx = hx + head.up.x * low, sy = hy + head.up.y * low, s = Math.hypot(sx, sy, hz) || 1e-6, wide = 0.05 + 0.05 * Math.min(1, (low - head.r) / 0.12);
            if (s < wide) { const f = wide / s - 1; p.x += sx * f; p.y += sy * f; p.z += hz * f; }
          }
          // ...and a link away from the one before.
          const dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z, l = Math.hypot(dx, dy, dz) || 1e-6, f = rope.link / l;
          p.x = a.x + dx * f; p.y = a.y + dy * f; p.z = a.z + dz * f;
        }
        // Being pushed off the head must not fling it: no strand outruns the head by more than a fast spin would.
        const mx = p.x - ox - move.x, my = p.y - oy - move.y, mz = p.z - oz, far = Math.hypot(mx, my, mz), most = FASTEST * h;
        if (far > most) { const f = most / far; p.x = ox + move.x + mx * f; p.y = oy + move.y + my * f; p.z = oz + mz * f; }
        p.vx = (p.x - ox) / h; p.vy = (p.y - oy) / h; p.vz = (p.z - oz) / h;
      }
    });
    // Loose hair streams together into a lock while it is flying, and hangs apart when it is still.
    for (let from = 0; from < this.set.length;) {
      let to = from + 1;
      while (to < this.set.length && this.set[to].joined) to++;
      const n = to - from, links = this.runs[from].length;
      if (n > 2) for (let i = 2; i < links; i++) {
        const m = { x: 0, y: 0, z: 0, vx: 0, vy: 0 };
        for (let k = from; k < to; k++) { const p = this.runs[k][i]; m.x += p.x / n; m.y += p.y / n; m.z += p.z / n; m.vx += p.vx / n; m.vy += p.vy / n; }
        const speed = Math.hypot(m.vx - move.x / h, m.vy - move.y / h), pull = 700 * Math.min(1, Math.max(0, speed - 0.35) / 1.6) * (i / links) * h;
        for (let k = from; k < to; k++) { const p = this.runs[k][i]; p.vx += (m.x - p.x) * pull; p.vy += (m.y - p.y) * pull; p.vz += (m.z - p.z) * pull; }
      }
      from = to;
    }
    // Strands of one sheet carry each other along.
    this.set.forEach((rope, k) => {
      if (!rope.joined) return;
      const a = this.runs[k - 1], b = this.runs[k], much = Math.min(0.5, 16 * h);
      for (let i = 1; i < Math.min(a.length, b.length); i++) for (const v of ['vx', 'vy', 'vz'] as const) {
        const d = (b[i][v] - a[i][v]) * much * 0.5;
        a[i][v] += d;
        b[i][v] -= d;
      }
    });
  }

  each(f: (rope: Rope, run: Vec3[], joined: Vec3[] | null) => void): void {
    this.set.forEach((r, i) => f(r, this.runs[i], r.joined ? this.runs[i - 1] : null));
  }
}
