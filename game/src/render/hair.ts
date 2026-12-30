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
}
export interface Hair {
  ropes?: Rope[];
  puffs?: [Place, out: number, size: number][]; // in head radii
  spikes?: [Place, long: number, lean?: number][]; // `lean` sweeps the tip round the head, toward the back
  strip?: Place[]; // a band of hair over the head
  rows?: number; // braided flat against the head, this many partings
  shaved?: number; // 0..1 how much scalp shows
  cap?: number; // full hair above this height on a shaved head, in head radii
  brow?: number; // rad, where the hairline is
}

const PI = Math.PI;
const ring = <T>(n: number, from: number, to: number, f: (turn: number, i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => f(from + ((to - from) * i) / (n - 1), i));
const crest = (n: number): Place[] => Array.from({ length: n }, (_, i) => { // from the brow over the top to the nape
  const a = 0.75 + (i / (n - 1)) * 2.3;
  return a < PI / 2 ? [0, a] : [PI, PI - a];
});
/** A curtain of hair round the back of the head, from one turn to another. */
const sheet = (n: number, from: number, to: number, up: number, link: number, width: number[], push: number, ends = 0): Rope[] =>
  ring(n, from, to, (turn, i) => ({ at: [turn, up], link: link * (1 + ends * Math.sin(i * 2.4)), width, push, joined: i > 0 }));
type Puff = [Place, number, number];
type Spike = [Place, number, number?];

export const HAIR = {
  tail: { ropes: [{ at: [PI, 0.5], link: 0.068, width: [0.04, 0.056, 0.06, 0.046, 0.012], push: 9, bead: true }] },
  short: { spikes: [[[0.5, 0.95], 1.16], [[-0.5, 0.95], 1.16], [[1.2, 0.95], 1.13], [[-1.2, 0.95], 1.13], [[PI, 1.2], 1.13], [[PI, 0.5], 1.1]] },
  buzz: { shaved: 0.4, brow: 0.66 },
  fade: { shaved: 0.5, brow: 0.62, cap: 0.42, spikes: [...ring(7, -0.9, 0.9, (turn) => [[turn, 0.78], 1.2, 0.1] as Spike), ...ring(5, 1.4, 2 * PI - 1.4, (turn) => [[turn, 0.9], 1.17] as Spike)] },
  crop: { shaved: 0.32, cap: 0.3, brow: 0.5, puffs: [...ring(5, -0.75, 0.75, (turn, i) => [[turn, 0.62 + 0.05 * (i % 2)], 0.94, 0.24] as Puff), ...ring(6, 1.2, 2 * PI - 1.2, (turn) => [[turn, 0.85], 0.9, 0.3] as Puff), [[0, 1.3], 0.92, 0.36]] },
  quiff: { shaved: 0.36, cap: 0.36, brow: 0.66, puffs: [[[0.3, 0.85], 1.08, 0.36], [[-0.3, 0.85], 1.08, 0.36], [[0, 1.05], 1.14, 0.42], [[0.5, 1.2], 1, 0.36], [[-0.5, 1.2], 1, 0.36], [[PI, 1.3], 0.98, 0.36]], spikes: [[[0.15, 0.95], 1.62, 0.35], [[-0.2, 0.95], 1.55, 0.35], [[0, 1.2], 1.5, 0.3]] },
  slick: { brow: 0.74, spikes: [...ring(9, PI - 1.1, PI + 1.1, (turn) => [[turn, -0.4], 1.13, 0.06] as Spike), ...ring(5, PI - 0.8, PI + 0.8, (turn) => [[turn, 0.35], 1.08, 0.08] as Spike), ...ring(4, -0.6, 0.6, (turn) => [[turn, 1.05], 1.12, 0.5] as Spike)] },
  flow: { brow: 0.68, ropes: sheet(8, 1.5, 2 * PI - 1.5, 0.05, 0.046, [0.05, 0.052, 0.044, 0.014], 2.4, 0.2), spikes: [...ring(5, -0.8, 0.8, (turn) => [[turn, 0.95], 1.24, 0.6] as Spike), ...ring(5, 1.5, 2 * PI - 1.5, (turn) => [[turn, 0.8], 1.16, 0.2] as Spike)] },
  curtains: { brow: 0.86, ropes: [...([1, -1] as const).flatMap((side) => ring(4, 0.3, 1.35, (turn, i) => ({ at: [side * turn, 0.98 - i * 0.2], link: 0.042 - 0.003 * i, width: [0.03, 0.038, 0.034, 0.012], push: 1.1, joined: i > 0 } as Rope))), ...sheet(6, 1.6, 2 * PI - 1.6, 0, 0.034, [0.046, 0.046, 0.02], 0.8)] },
  mullet: { shaved: 0.2, cap: 0.05, brow: 0.6, spikes: ring(6, -1.1, 1.1, (turn) => [[turn, 0.85], 1.24, 0.12] as Spike), ropes: sheet(6, 2.1, 2 * PI - 2.1, -0.1, 0.062, [0.054, 0.056, 0.05, 0.036, 0.012], 2.2, 0.15) },
  topknot: { shaved: 0.5, cap: 0.36, brow: 0.66, puffs: [[[PI, 1.2], 1.2, 0.36]] },
  spiky: { spikes: [...ring(6, 0.35, 2 * PI - 0.35, (turn) => [[turn, 0.95], 1.5] as Spike), ...ring(5, 1.7, 2 * PI - 1.7, (turn) => [[turn, 0.35], 1.38] as Spike), [[0, PI / 2], 1.5]] },
  mohawk: { shaved: 0.55, brow: 0.7, strip: crest(9), spikes: crest(8).map((p, i) => [p, 1.62 - Math.abs(i - 3) * 0.05] as Spike) },
  curls: { puffs: [...ring(5, 1.5, 2 * PI - 1.5, (turn) => [[turn, 0.05], 0.92, 0.38] as Puff), ...ring(6, 0.5, 2 * PI - 0.5, (turn) => [[turn, 0.7], 0.92, 0.4] as Puff), [[0, PI / 2], 0.95, 0.42]] },
  curltop: { shaved: 0.45, cap: 0.4, brow: 0.62, puffs: [...ring(5, -0.9, 0.9, (turn, i) => [[turn, 0.7 + 0.08 * (i % 2)], 1.08, 0.27] as Puff), ...ring(6, 1.3, 2 * PI - 1.3, (turn) => [[turn, 0.85], 1.04, 0.29] as Puff), [[0, PI / 2], 1.12, 0.38]] },
  afro: { puffs: [[[PI, 0.6], 0.34, 1.3], ...ring(7, 0.9, 2 * PI - 0.9, (turn) => [[turn, 0.75], 1.2, 0.42] as Puff), ...ring(5, 1.6, 2 * PI - 1.6, (turn) => [[turn, 0], 1.12, 0.42] as Puff)] },
  puff: { shaved: 0.08, brow: 0.7, puffs: [[[PI, 1], 1.42, 0.66], [[PI - 0.6, 0.8], 1.5, 0.34], [[PI + 0.6, 0.8], 1.5, 0.34], [[PI, 1.45], 1.72, 0.36]] },
  rows: { shaved: 0.18, rows: 4, brow: 0.7, ropes: ring(5, PI - 0.9, PI + 0.9, (turn, i) => ({ at: [turn, -0.35], link: 0.05 + 0.004 * (i % 2), width: [0.026, 0.028, 0.025, 0.014], push: 2, bead: i % 2 === 0 } as Rope)) },
  locs: { ropes: ring(11, 1.5, 2 * PI - 1.5, (turn, i) => ({ at: [turn, i % 2 ? 0.55 : 0.15], link: 0.062 + (i % 3) * 0.006, width: [0.026, 0.024, 0.024, 0.022, 0.02], push: 2.2 } as Rope)) },
  loctop: { shaved: 0.5, cap: 0.42, brow: 0.62, ropes: ring(12, -1.2, 2 * PI - 1.7, (turn, i) => ({ at: [turn, 0.95 - 0.2 * (i % 2)], link: 0.029 + (i % 3) * 0.004, width: [0.026, 0.025, 0.024, 0.02], push: 6 } as Rope)) },
  braids: { ropes: ([2.1, -2.1] as const).map((turn) => ({ at: [turn, -0.25], link: 0.066, width: [0.034, 0.042, 0.036, 0.04, 0.032, 0.014], push: 1.4, bead: true } as Rope)) },
  pigtails: { ropes: ([1.85, -1.85] as const).map((turn) => ({ at: [turn, 0.35], link: 0.06, width: [0.034, 0.052, 0.054, 0.042, 0.012], push: 10, bead: true } as Rope)) },
  bob: { ropes: sheet(8, 1.45, 2 * PI - 1.45, -0.05, 0.05, [0.06, 0.06, 0.054, 0.034], 1.6) },
  wolf: { brow: 0.6, spikes: ring(8, 0.9, 2 * PI - 0.9, (turn, i) => [[turn, 0.6], 1.26 + 0.08 * (i % 2)] as Spike), ropes: sheet(8, 1.5, 2 * PI - 1.5, 0, 0.056, [0.056, 0.05, 0.042, 0.01], 3.4, 0.3) },
  long: { ropes: sheet(8, 1.6, 2 * PI - 1.6, -0.1, 0.078, [0.056, 0.06, 0.056, 0.048, 0.014], 1.7, 0.08) },
  sideswept: { shaved: 0.4, brow: 0.62, cap: 0.5, ropes: sheet(8, -0.35, -2.9, 0.5, 0.06, [0.05, 0.054, 0.05, 0.04, 0.012], 0.7, 0.1) },
  bun: { puffs: [[[PI, 0.95], 1.16, 0.46]] },
  buns: { puffs: [[[1.75, 0.85], 1.16, 0.44], [[-1.75, 0.85], 1.16, 0.44]] },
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
        const { at, out } = roots[k];
        return rope.width.map((_, i) => ({ x: at.x + out.x * 0.02 * Math.min(i, 2), y: at.y - i * rope.link, z: at.z + out.z * 0.02 * Math.min(i, 2), vx: 0, vy: 0, vz: 0 }));
      });
      for (let i = 0; i < 170; i++) this.tick(roots, head, TICK * 1.6, 0.985); // hang still before anyone looks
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
          const b = run[i - 2], k = 150 * h;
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
