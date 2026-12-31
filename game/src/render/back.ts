import type { Joints, Vec } from '../sim/body';
import { dot, lerp, limb, off, poly, SHADE, smooth, SUN, type Ctx } from './brush';
import { BODY, mixColor } from './palette';

/** Which way the trunk lies: up along it, across it, and how far it is turned. */
export interface Trunk { up: Vec; across: Vec; ct: number; st: number; k: number }
interface Vec3 { x: number; y: number; z: number }
/** Something that hangs and swings. It starts `side` to the right, `behind` the back and `high` above the hips, in m. */
interface Hang { side: number; behind: number; high: number; link: number; width: number[]; stiff: number; curl: number; drag: number }
const rope = (side: number, behind: number, high: number, link: number, width: number[], stiff: number, curl = 0, drag = 3): Hang => ({ side, behind, high, link, width, stiff, curl, drag });
const run = (n: number, f: (t: number) => number) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));

const HANGS: Record<string, Hang[]> = {
  cape: [-0.16, -0.08, 0, 0.08, 0.16].map((s) => rope(s, 0.1, 0.5, 0.1, run(8, () => 0.012), 0, 0, 1.6)),
  scarf: [rope(0.05, 0.09, 0.5, 0.065, run(8, () => 0.034), 0, 0, 1.4), rope(-0.04, 0.09, 0.5, 0.06, run(6, () => 0.034), 0, 0, 1.8)],
  cattail: [rope(0, 0.1, 0.02, 0.065, run(11, (t) => 0.03 - 0.008 * t), 34, 0.2)],
  foxtail: [rope(0, 0.1, 0.02, 0.07, run(9, (t) => 0.028 + 0.09 * Math.sin(Math.min(1, t * 1.12) * 2.75) ** 1.2), 30, 0.16)],
  dinotail: [rope(0, 0.06, 0.02, 0.075, run(9, (t) => 0.11 * (1 - t) + 0.012), 36, 0.06)],
  deviltail: [rope(0, 0.1, 0.02, 0.065, run(10, () => 0.016), 34, 0.26)],
};
/** Wings: pieces from the shoulder out, as [out, up, r] to [out, up, r], and whether they are lighter. */
type Piece = [number, number, number, number, number, number, number];
const WINGS: Record<string, { pieces?: Piece[]; skin?: [number, number][]; beat: number; clear?: boolean }> = {
  angel: { beat: 2.2, pieces: [[0.06, -0.02, 0.06, 0.17, -0.28, 0.045, 0.5], [0.13, 0.04, 0.07, 0.29, -0.26, 0.05, 0.3], [0.2, 0.1, 0.075, 0.41, -0.19, 0.05, 0.42], [0.26, 0.16, 0.08, 0.52, -0.09, 0.05, 0.2], [0.3, 0.22, 0.08, 0.6, 0.06, 0.05, 0.32], [0, 0, 0.06, 0.32, 0.22, 0.09, 0], [0.32, 0.22, 0.09, 0.46, 0.2, 0.06, 0]] },
  butterfly: { beat: 4, pieces: [[0.05, -0.04, 0.03, 0.25, -0.24, 0.12, 0.25], [0.04, 0.04, 0.03, 0.36, 0.27, 0.17, 0], [0.2, -0.18, 0.02, 0.26, -0.25, 0.055, -1], [0.24, 0.17, 0.03, 0.38, 0.29, 0.085, -1]] },
  fairy: { beat: 9, clear: true, pieces: [[0.04, -0.03, 0.02, 0.28, -0.21, 0.085, 0], [0.04, 0.03, 0.02, 0.36, 0.3, 0.13, 0], [0.09, 0.07, 0.005, 0.4, 0.33, 0.012, -1], [0.09, 0.05, 0.005, 0.42, 0.22, 0.01, -1], [0.08, -0.06, 0.005, 0.3, -0.22, 0.01, -1]] },
  bat: { beat: 3, skin: [[0, 0.06], [0.24, 0.36], [0.62, 0.24], [0.5, 0.02], [0.4, 0.08], [0.32, -0.12], [0.22, 0.0], [0.12, -0.16], [0, -0.08]] },
};

/** What is worn on the back: capes, wings, packs and tails. */
export class Back {
  private runs: (Vec3 & { vx: number; vy: number; vz: number })[][] = [];
  private set: Hang[] | undefined;
  private was: Vec | null = null;
  private lift = 0;

  swing(j: Joints, t: Trunk, dt: number): void {
    const set = HANGS[BODY.extra], { pelvis } = j, was = this.was;
    const jumped = !was || Math.hypot(pelvis.x - was.x, pelvis.y - was.y) > 0.9;
    if (was && dt && !jumped) this.lift += (Math.max(0, Math.min(1, (pelvis.y - was.y) / dt / 6)) - this.lift) * Math.min(1, dt * 9);
    this.was = { x: pelvis.x, y: pelvis.y };
    if (!set) return void (this.set = undefined);
    const out: Vec3 = { x: -t.ct * t.across.x, y: -t.ct * t.across.y, z: t.st };
    const roots = set.map(({ side, behind, high }): Vec3 => ({ ...off(off(pelvis, t.up, high * t.k), t.across, side * t.st - behind * t.ct), z: side * t.ct + behind * t.st }));
    if (jumped || set !== this.set) {
      this.set = set;
      this.runs = set.map((r, k) => r.width.map((_, i) => ({ x: roots[k].x + out.x * 0.02 * i, y: roots[k].y - i * r.link, z: roots[k].z + out.z * 0.02 * i, vx: 0, vy: 0, vz: 0 })));
      for (let i = 0; i < 160; i++) set.forEach((r, k) => this.step(r, this.runs[k], roots[k], pelvis, out, t.up, 1 / 90)); // hang still before anyone looks
      return;
    }
    if (!dt) return;
    const n = Math.max(1, Math.round(Math.min(dt, 0.05) * 180)), from = this.runs.map(([a]) => ({ x: a.x, y: a.y, z: a.z }));
    for (let s = 1; s <= n; s++) {
      const mid = (a: number, b: number) => a + ((b - a) * s) / n;
      roots.forEach((r, k) => this.step(set[k], this.runs[k], { x: mid(from[k].x, r.x), y: mid(from[k].y, r.y), z: mid(from[k].z, r.z) }, pelvis, out, t.up, Math.min(dt, 0.05) / n));
    }
  }

  /** It falls, a tail is drawn toward its own curl, then every link is pulled back to its length a few times over: so it hangs and swings without kinking. */
  private step(rope: Hang, p: (Vec3 & { vx: number; vy: number; vz: number })[], root: Vec3, hips: Vec, out: Vec3, up: Vec, h: number): void {
    const keep = Math.exp(-rope.drag * h), was = p.map(({ x, y, z }) => ({ x, y, z }));
    Object.assign(p[0], root);
    for (const q of p.slice(1)) {
      q.vx *= keep; q.vy = Math.max(-9, q.vy * keep - 9 * h); q.vz *= keep;
      q.x += q.vx * h; q.y += q.vy * h; q.z += q.vz * h;
    }
    if (rope.stiff) {
      let dx = out.x, dy = out.y - 0.35, dz = out.z, { x, y, z } = root;
      for (let i = 1; i < p.length; i++) {
        dx += up.x * rope.curl; dy += up.y * rope.curl;
        const d = Math.hypot(dx, dy, dz) || 1, s = 1 - Math.exp((-rope.stiff * h) / i), q = p[i];
        dx /= d; dy /= d; dz /= d;
        x += dx * rope.link; y += dy * rope.link; z += dz * rope.link;
        q.x += (x - q.x) * s; q.y += (y - q.y) * s; q.z += (z - q.z) * s;
      }
    }
    const pull = (a: Vec3, b: Vec3, l: number, pinned: boolean, atLeast: boolean) => {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6;
      if (atLeast && d >= l) return;
      const e = (d - l) / d, u = pinned ? 0 : 0.5;
      a.x += dx * e * u; a.y += dy * e * u; a.z += dz * e * u;
      b.x -= dx * e * (1 - u); b.y -= dy * e * (1 - u); b.z -= dz * e * (1 - u);
    };
    for (let n = 0; n < 7; n++) {
      for (let i = 1; i < p.length; i++) pull(p[i - 1], p[i], rope.link, i === 1, false);
      for (let i = 2; i < p.length; i++) pull(p[i - 2], p[i], rope.link * 1.72, i === 2, true); // it can bend, not fold up
      for (const q of p.slice(1)) {
        const deep = 0.1 - ((q.x - hips.x) * out.x + (q.y - hips.y) * out.y + q.z * out.z);
        if (deep > 0 && deep < 0.5) { q.x += out.x * deep; q.y += out.y * deep; q.z += out.z * deep; }
      }
    }
    p.forEach((q, i) => { if (i) { q.vx = (q.x - was[i].x) / h; q.vy = (q.y - was[i].y) / h; q.vz = (q.z - was[i].z) / h; } });
  }

  /** The half behind the body or the half in front of it. The back is toward us when `st` is over 0. */
  draw(c: Ctx, front: boolean, j: Joints, t: Trunk, flat: string, clock: number): void {
    const kind = BODY.extra, { ct, st, up, across, k } = t;
    if (kind === 'none') return;
    const tone = (color: string, shade = 0, other = SHADE) => flat || (shade ? mixColor(color, other, shade) : color);
    const at = (side: number, behind: number, high: number) => off(off(j.pelvis, up, high * k), across, side * st - behind * ct);
    const main = BODY.extraColor, near = st > 0;

    const wings = WINGS[kind];
    if (wings) {
      const open = 0.5 + 0.28 * Math.sin(clock * wings.beat) + 0.3 * this.lift;
      for (const s of [-1, 1]) {
        const z = s * ct * Math.cos(open) + st * Math.sin(open), wide = s * st * Math.cos(open) - ct * Math.sin(open);
        if (z > 0 !== front) continue;
        const root = at(s * 0.04, 0.1, 0.42), p = (o: number, u: number) => off(off(root, across, o * wide), up, u);
        const dim = z > 0 ? 0 : 0.14;
        if (wings.clear) c.globalAlpha = flat ? 0.4 : 0.72;
        for (const [o0, u0, r0, o1, u1, r1, pale] of wings.pieces ?? []) {
          if (flat && pale < 0) continue;
          limb(c, pale < 0 ? tone(BODY.stripe, dim) : tone(main, dim + pale * 0.35), p(o0, u0), p(o1, u1), r0, r1);
        }
        if (wings.skin) {
          poly(c, tone(main, dim + 0.12), wings.skin.map(([o, u]) => p(o, u)));
          for (const n of [2, 3, 5, 7]) limb(c, tone(main, dim + 0.35), p(0.02, 0.04), p(...wings.skin[n]), 0.014, 0.008);
        }
        c.globalAlpha = 1;
      }
      return;
    }
    if (near !== front) return;
    if (kind === 'cape') {
      const strips: Vec3[][] = this.runs;
      if (!strips.length) return;
      const edge = [...strips[0], ...strips.slice(1, -1).map((r) => r[r.length - 1]), ...strips[4].slice().reverse()];
      poly(c, tone(main, near ? 0.1 : 0.34), edge);
      c.strokeStyle = c.fillStyle;
      c.lineWidth = 0.03;
      c.closePath();
      c.stroke();
      if (flat) return;
      for (const i of [1, 3]) { // folds
        c.strokeStyle = tone(main, near ? 0.28 : 0.46);
        c.lineWidth = 0.022;
        c.beginPath();
        for (const p of strips[i].slice(1)) c.lineTo(p.x, p.y);
        c.stroke();
      }
      c.strokeStyle = tone(BODY.stripe, near ? 0 : 0.25);
      c.lineWidth = 0.026;
      c.beginPath();
      for (const r of strips) c.lineTo(r[r.length - 1].x, r[r.length - 1].y);
      c.stroke();
      return;
    }
    if (kind === 'backpack') {
      const wide = Math.hypot(0.075 * ct, 0.125 * st), a = at(0, 0.17, 0.17), b = at(0, 0.16, 0.41);
      limb(c, tone(main, 0.26), a, b, wide, wide * 0.94);
      if (flat) return;
      limb(c, tone(main), off(a, SUN, 0.02), off(b, SUN, 0.02), wide * 0.82, wide * 0.76);
      if (st > 0.15) limb(c, tone(main, 0.18), at(-0.05, 0.2, 0.17), at(0.05, 0.2, 0.17), 0.055 * st, 0.055 * st);
      limb(c, tone(BODY.stripe), at(-0.06 * Math.abs(st), 0.2, 0.33), at(0.06 * Math.abs(st), 0.2, 0.33), 0.012, 0.012);
      return;
    }
    if (kind === 'jetpack') {
      for (const s of [-1, 1]) {
        const a = at(s * 0.075, 0.17, 0.13), b = at(s * 0.075, 0.17, 0.4), n = at(s * 0.075, 0.17, 0.5), low = at(s * 0.075, 0.18, 0.06);
        if (!flat) {
          const long = (0.07 + 0.3 * this.lift) * (0.8 + 0.2 * Math.sin(clock * 53 + s));
          limb(c, '#ff8a2e', low, off(low, up, -long), 0.045, 0.006);
          limb(c, '#ffe97a', low, off(low, up, -long * 0.6), 0.026, 0.004);
        }
        limb(c, tone('#7d8799'), a, low, 0.03, 0.05);
        limb(c, tone(main, 0.2), a, b, 0.065, 0.065);
        if (!flat) limb(c, tone(main), off(a, SUN, 0.014), off(b, SUN, 0.014), 0.048, 0.048);
        limb(c, tone(BODY.stripe), off(b, up, 0.02), n, 0.05, 0.012);
      }
      return;
    }
    if (kind === 'shell') {
      const deep = Math.hypot(0.11 * ct, 0.2 * st), oval = (r: number, high: number, b: number, shade: string) => {
        const m = at(0, b, 0.26);
        c.fillStyle = shade;
        c.beginPath();
        c.ellipse(m.x, m.y, r, high, Math.atan2(across.y, across.x), 0, 7);
        c.fill();
      };
      oval(deep + 0.02, 0.28, 0.1, tone(BODY.stripe));
      oval(deep, 0.245, 0.13, tone(main, 0.12));
      if (flat) return;
      if (st > 0.1) for (const [s, h] of [[0, 0.26], [-0.1, 0.36], [0.1, 0.36], [-0.1, 0.16], [0.1, 0.16]]) dot(c, tone(main, 0.35), at(s, 0.13, h), 0.042 * Math.min(1, st * 1.6));
      return;
    }
    if (kind === 'bunnytail') {
      dot(c, tone(main, 0.16), at(0, 0.14, 0.02), 0.075);
      if (!flat) dot(c, tone(main), off(at(0, 0.14, 0.02), SUN, 0.014), 0.058);
      return;
    }
    // Everything left is a length of something that swings.
    if (kind === 'scarf') limb(c, tone(main, 0.12), off(off(j.pelvis, up, 0.53 * k), across, -0.07), off(off(j.pelvis, up, 0.53 * k), across, 0.07), 0.045, 0.045);
    this.set?.forEach((r, n) => {
      const p: Vec3[] = this.runs[n];
      const last = p.length - 1;
      for (let i = 1; i < p.length; i++) {
        const tip = kind === 'foxtail' && i > last - 3 ? '#fff8ea' : main;
        limb(c, tone(tip, 0.22), p[i - 1], p[i], r.width[i - 1], r.width[i]);
      }
      if (!flat) for (let i = 1; i < p.length; i++) {
        const tip = kind === 'foxtail' && i > last - 3 ? '#fff8ea' : main;
        limb(c, tone(tip), off(p[i - 1], SUN, r.width[i - 1] * 0.2), off(p[i], SUN, r.width[i] * 0.2), r.width[i - 1] * 0.74, r.width[i] * 0.74);
      }
      if (kind === 'scarf' && !flat) limb(c, tone(BODY.stripe), lerp(p[last - 1], p[last], 0.2), lerp(p[last - 1], p[last], 0.5), r.width[last], r.width[last]);
      if (kind === 'deviltail') {
        const a = p[last - 1], b = p[last], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = { x: (b.x - a.x) / d, y: (b.y - a.y) / d }, n = { x: -w.y, y: w.x };
        smooth(c, [off(b, n, 0.075), off(b, n, 0.075), off(b, w, 0.13), off(b, w, 0.13), off(b, n, -0.075), off(b, n, -0.075)]);
        c.fillStyle = tone(main);
        c.fill();
      }
      if (kind === 'dinotail') for (let i = 1; i < last; i += 2) {
        const a = p[i], n = { x: -(p[i + 1].y - p[i - 1].y), y: p[i + 1].x - p[i - 1].x }, l = Math.hypot(n.x, n.y) || 1, s = n.y > 0 ? 1 : -1;
        limb(c, tone(BODY.stripe), off(a, n, (s * r.width[i] * 0.8) / l), off(a, n, (s * (r.width[i] + 0.06)) / l), 0.03, 0.006);
      }
    });
  }
}
