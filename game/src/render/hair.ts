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
}
export interface Hair {
  ropes?: Rope[];
  puffs?: [Place, out: number, size: number][]; // in head radii
  spikes?: [Place, long: number][];
  strip?: Place[]; // a band of hair over the head
  shaved?: number; // 0..1 how much scalp shows
  brow?: number; // rad, where the hairline is
}

const PI = Math.PI;
const ring = <T>(n: number, from: number, to: number, f: (turn: number, i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => f(from + ((to - from) * i) / (n - 1), i));
const crest = (n: number): Place[] => Array.from({ length: n }, (_, i) => { // from the brow over the top to the nape
  const a = 0.75 + (i / (n - 1)) * 2.3;
  return a < PI / 2 ? [0, a] : [PI, PI - a];
});

export const HAIR = {
  tail: { ropes: [{ at: [PI, 0.5], link: 0.068, width: [0.04, 0.056, 0.06, 0.046, 0.012], push: 9, bead: true }] },
  short: { spikes: [[[0.5, 0.95], 1.16], [[-0.5, 0.95], 1.16], [[1.2, 0.95], 1.13], [[-1.2, 0.95], 1.13], [[PI, 1.2], 1.13], [[PI, 0.5], 1.1]] },
  buzz: { shaved: 0.4, brow: 0.66 },
  bob: { ropes: ring(7, 1.7, 2 * PI - 1.7, (turn) => ({ at: [turn, -0.15], link: 0.058, width: [0.06, 0.062, 0.058, 0.036], push: 1.3 } as Rope)) },
  long: { ropes: ring(7, 1.8, 2 * PI - 1.8, (turn, i) => ({ at: [turn, -0.15], link: 0.08, width: [0.056, 0.062, 0.058, 0.05, i % 2 ? 0.02 : 0.012], push: 1.7 } as Rope)) },
  bun: { puffs: [[[PI, 0.95], 1.16, 0.46]] },
  buns: { puffs: [[[1.75, 0.85], 1.16, 0.44], [[-1.75, 0.85], 1.16, 0.44]] },
  braids: { ropes: ([2.1, -2.1] as const).map((turn) => ({ at: [turn, -0.25], link: 0.066, width: [0.034, 0.042, 0.036, 0.04, 0.032, 0.014], push: 1.4, bead: true } as Rope)) },
  locs: { ropes: ring(11, 1.5, 2 * PI - 1.5, (turn, i) => ({ at: [turn, i % 2 ? 0.55 : 0.15], link: 0.062 + (i % 3) * 0.006, width: [0.026, 0.024, 0.024, 0.022, 0.02], push: 2.2 } as Rope)) },
  curls: { puffs: [...ring(5, 1.5, 2 * PI - 1.5, (turn) => [[turn, 0.05], 0.92, 0.38] as [Place, number, number]), ...ring(6, 0.5, 2 * PI - 0.5, (turn) => [[turn, 0.7], 0.92, 0.4] as [Place, number, number]), [[0, PI / 2], 0.95, 0.42]] },
  afro: { puffs: [[[PI, 0.6], 0.34, 1.3], ...ring(7, 0.9, 2 * PI - 0.9, (turn) => [[turn, 0.75], 1.2, 0.42] as [Place, number, number]), ...ring(5, 1.6, 2 * PI - 1.6, (turn) => [[turn, 0], 1.12, 0.42] as [Place, number, number])] },
  spiky: { spikes: [...ring(6, 0.35, 2 * PI - 0.35, (turn) => [[turn, 0.95], 1.5] as [Place, number]), ...ring(5, 1.7, 2 * PI - 1.7, (turn) => [[turn, 0.35], 1.38] as [Place, number]), [[0, PI / 2], 1.5]] },
  mohawk: { shaved: 0.55, brow: 0.7, strip: crest(9), spikes: crest(8).map((p, i) => [p, 1.62 - Math.abs(i - 3) * 0.05] as [Place, number]) },
} satisfies Record<string, Hair>;
export type HairStyle = keyof typeof HAIR;

/** The loose ends of a knotted headband. */
export const KNOT: Rope[] = [
  { at: [PI - 0.12, 0.42], link: 0.085, width: [0.02, 0.019, 0.019, 0.018, 0.017], push: 8, cloth: true },
  { at: [PI + 0.12, 0.42], link: 0.07, width: [0.02, 0.018, 0.018, 0.017], push: 13, cloth: true },
];

type Bead = Vec & { px: number; py: number };
/** Moves the ropes: each lags, flies out in a spin and swings round in a twist. */
export class Ropes {
  private runs: Bead[][] = [];
  private set: Rope[] = [];

  /** `root` says where a rope starts and which way is off the head there. */
  swing(set: Rope[], root: (r: Rope) => { at: Vec; out: Vec }, dt: number): void {
    const same = set.length === this.set.length && set.every((r, i) => r === this.set[i]);
    this.set = set;
    const steps = dt > 0.012 ? 2 : 1, h = Math.min(dt, 1 / 30) / steps;
    set.forEach((rope, k) => {
      const { at, out } = root(rope), n = rope.width.length;
      const old = this.runs[k];
      if (!same || !old || Math.hypot(old[0].x - at.x, old[0].y - at.y) > 0.9) {
        this.runs[k] = Array.from({ length: n }, (_, i) => {
          const x = at.x + out.x * 0.03 * Math.min(i, 2), y = at.y - i * rope.link;
          return { x, y, px: x, py: y };
        });
      }
      const run = this.runs[k];
      for (let s = 1; s <= steps; s++) {
        const from = run[0], t = s / steps;
        from.px = from.x; from.py = from.y;
        from.x += (at.x - from.x) * t; from.y += (at.y - from.y) * t;
        for (let i = 1; i < n; i++) {
          const p = run[i], a = run[i - 1];
          const vx = (p.x - p.px) * 0.94, vy = (p.y - p.py) * 0.94;
          p.px = p.x; p.py = p.y;
          p.x += vx + out.x * rope.push * h * h;
          p.y += vy + (out.y * rope.push - 7) * h * h;
          const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy) || 1;
          p.x = a.x + (dx / d) * rope.link;
          p.y = a.y + (dy / d) * rope.link;
        }
      }
    });
    this.runs.length = set.length;
  }

  each(f: (rope: Rope, run: Vec[]) => void): void {
    this.set.forEach((r, i) => f(r, this.runs[i]));
  }
}
