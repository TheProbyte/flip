import type { Joints, Vec } from '../sim/body';
import { BODY, mixColor } from './palette';

const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const off = (p: Vec, d: Vec, n: number): Vec => ({ x: p.x + d.x * n, y: p.y + d.y * n });
type Ctx = CanvasRenderingContext2D;

const TAIL = 4; // links in the ponytail
const LINK = 0.075;

/**
 * Draws the jumper. The body is a rounded solid with a light front and a red back, so its colours
 * slide round as it twists. Works for any set of joints, posed or floppy.
 */
export class Figure {
  private tail: (Vec & { px: number; py: number })[] = [];

  /** Units are metres. `twist` 0 faces right; a quarter turn on faces away from us. */
  draw(c: Ctx, j: Joints, twist: number, dt: number): void {
    const ct = Math.cos(twist), st = Math.sin(twist);
    const len = Math.hypot(j.neck.x - j.pelvis.x, j.neck.y - j.pelvis.y) || 1;
    const up = { x: (j.neck.x - j.pelvis.x) / len, y: (j.neck.y - j.pelvis.y) / len };
    const across = { x: up.y, y: -up.x }; // to the right of the screen when upright
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // The right side is nearer when facing right. Shade by depth so the two sides cross over softly.
    const near = ct >= 0 ? 'R' : 'L', far = ct >= 0 ? 'L' : 'R';
    const shade = 0.5 + 0.5 * Math.abs(ct);
    const chestToUs = -st;
    const side = (s: 'L' | 'R') => (s === 'R' ? 1 : -1) * st;
    const hip = (s: 'L' | 'R') => off(j.pelvis, across, side(s) * 0.075);
    const shoulder = (s: 'L' | 'R') => off(lerp(j.pelvis, j.neck, 0.93), across, side(s) * 0.15);

    if (chestToUs > -0.2) this.ponytail(c, j, up, across, ct, dt); // hangs behind the head unless we see its back
    this.arm(c, j, far, shoulder(far), shade);
    this.leg(c, j, far, hip(far), shade);
    this.torso(c, j, up, across, ct, st);
    this.leg(c, j, near, hip(near), 0);
    this.head(c, j, ct, st);
    if (chestToUs <= -0.2) this.ponytail(c, j, up, across, ct, dt);
    this.arm(c, j, near, shoulder(near), 0);
  }

  private leg(c: Ctx, j: Joints, s: 'L' | 'R', hip: Vec, far: number): void {
    const knee = j[`knee${s}`], ankle = j[`ankle${s}`], toe = j[`toe${s}`];
    const skin = mixColor(BODY.skin, BODY.skinFar, far), shoe = mixColor(BODY.shoe, BODY.shoeFar, far);
    limb(c, skin, hip, knee, 0.088, 0.06);
    limb(c, skin, knee, lerp(knee, ankle, 0.38), 0.06, 0.066); // calf
    limb(c, skin, lerp(knee, ankle, 0.38), ankle, 0.066, 0.042);
    limb(c, shoe, lerp(knee, ankle, 0.8), ankle, 0.05, 0.056);
    limb(c, shoe, ankle, toe, 0.056, 0.042);
    const cloth = mixColor(BODY.shorts, BODY.shortsFar, far);
    if (BODY.long) { // loose trousers, wide at the ankle
      limb(c, cloth, hip, knee, 0.108, 0.092);
      limb(c, cloth, knee, lerp(knee, ankle, 0.82), 0.092, 0.098);
    } else limb(c, cloth, hip, lerp(hip, knee, 0.5), 0.105, 0.098);
  }

  private arm(c: Ctx, j: Joints, s: 'L' | 'R', shoulder: Vec, far: number): void {
    const elbow = j[`elbow${s}`], hand = j[`hand${s}`];
    const skin = mixColor(BODY.skin, BODY.skinFar, far);
    limb(c, skin, shoulder, elbow, 0.056, 0.043);
    limb(c, skin, elbow, hand, 0.043, 0.034);
    limb(c, mixColor(BODY.band, BODY.skinFar, far * 0.6), lerp(elbow, hand, 0.74), lerp(elbow, hand, 0.86), 0.042, 0.04);
    dot(c, skin, off(hand, { x: hand.x - elbow.x, y: hand.y - elbow.y }, 0.08), 0.046);
  }

  private torso(c: Ctx, j: Joints, up: Vec, across: Vec, ct: number, st: number): void {
    // Half-widths side-on and front-on, from hips to shoulders. Tipped toward us, the whole of it looks shorter.
    const k = Math.min(1, Math.max(0.3, Math.hypot(j.neck.x - j.pelvis.x, j.neck.y - j.pelvis.y) / 0.5));
    const rows = [[-0.09, 0.09, 0.11], [0.04, 0.115, 0.145], [0.2, 0.1, 0.12], [0.36, 0.125, 0.165], [0.47, 0.1, 0.17], [0.53, 0.05, 0.09]]
      .map(([h, deep, wide]) => ({ at: off(j.pelvis, up, h * k), half: Math.hypot(deep * ct, wide * st), wide }));
    const n = rows.length;
    const edge = (i: number, d: number) => off(rows[i].at, across, d * rows[i].half);
    // Where the side seam shows: the middle when side-on, sliding to an edge as the body turns.
    const seam = (i: number) => off(rows[i].at, across, st * Math.sign(ct || 1) * Math.min(rows[i].wide, rows[i].half));
    const outline = [...rows.map((_, k) => edge(k, 1)), ...rows.map((_, k) => edge(n - 1 - k, -1))];

    c.save();
    smooth(c, outline);
    c.clip();
    const toFront = ct >= 0 ? 1 : -1; // the side of the seam that is chest
    const half = (color: string, d: number) => {
      c.fillStyle = color;
      c.beginPath();
      rows.forEach((_, k) => { const p = seam(k); if (k) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
      const a = off(rows[n - 1].at, across, d * 0.5), b = off(rows[0].at, across, d * 0.5);
      const top = off(a, up, 0.1), low = off(b, up, -0.1);
      c.lineTo(top.x, top.y);
      c.lineTo(low.x, low.y);
      c.fill();
    };
    half(BODY.front, toFront);
    half(BODY.back, -toFront);
    // A stripe across the chest and a panel down the back, each centred on its own side.
    const mark = (color: string, z: number, x: number, lo: number, hi: number, w: number) => {
      if (z < 0.08) return;
      limb(c, color, off(off(j.pelvis, up, lo * k), across, x), off(off(j.pelvis, up, hi * k), across, x), w * z, w * z);
    };
    mark(BODY.stripe, -st, ct * 0.11, 0.33, 0.37, 0.05);
    mark(BODY.front, st, -ct * 0.11, 0.17, 0.4, 0.028);
    // Shorts, with the waistband showing the body's roundness.
    c.fillStyle = BODY.shorts;
    c.beginPath();
    const l = off(off(j.pelvis, up, 0.075 * k), across, -0.3), r = off(off(j.pelvis, up, 0.075 * k), across, 0.3);
    const lb = off(l, up, -0.4), rb = off(r, up, -0.4);
    for (const [k, p] of [l, r, rb, lb].entries()) if (k) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y);
    c.fill();
    c.restore();
  }

  private head(c: Ctx, j: Joints, ct: number, st: number): void {
    const dx = j.head.x - j.neck.x, dy = j.head.y - j.neck.y, d = Math.hypot(dx, dy) || 1;
    const up = { x: dx / d, y: dy / d }, across = { x: up.y, y: -up.x };
    const R = 0.145;
    const at = (x: number, y: number): Vec => off(off(j.head, across, x * R), up, y * R);
    limb(c, BODY.skin, off(j.neck, up, -0.02), j.head, 0.052, 0.055);

    // A ball of hair with a round-the-front patch of face. The patch runs from one meridian to another,
    // so it slides off the edge as the head turns away and nothing pops in or out.
    dot(c, BODY.hair, j.head, R);
    const way = ct >= 0 ? 1 : -1, turned = Math.atan2(Math.abs(ct), -st); // 0 looking at us, PI looking away
    const HALF = 1.25;
    const from = Math.sin(Math.max(-Math.PI / 2, turned - HALF)), to = Math.sin(Math.min(Math.PI / 2, turned + HALF));
    if (turned - HALF < Math.PI / 2 - 0.02) {
      c.fillStyle = BODY.skin;
      c.beginPath();
      for (const [x, lo, hi] of [[from, -1.45, 0.62], [to, 0.62, -1.45]]) {
        for (let i = 0; i <= 10; i++) {
          const t = lo + ((hi - lo) * i) / 10, p = at(way * x * Math.cos(t), Math.sin(t));
          c.lineTo(p.x, p.y);
        }
      }
      c.fill();
    }
    // Nose: only in profile and never past the far side of the face.
    const nose = Math.max(0, 1 - Math.abs(turned - 1.45) / 0.5);
    if (nose > 0) dot(c, BODY.skin, at(way * (0.9 + 0.12 * nose), -0.26), 0.028 * Math.min(1, nose * 1.6));
    // Headband all the way round, so the head never loses its up.
    c.save();
    c.beginPath();
    c.arc(j.head.x, j.head.y, R, 0, 7);
    c.clip();
    c.strokeStyle = BODY.band;
    c.lineWidth = 0.034;
    c.beginPath();
    const a = at(-1.1, 0.46), b = at(1.1, 0.46);
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.restore();
    for (const turn of [-0.45, 0.45]) {
      const x = ct * Math.cos(turn) + st * Math.sin(turn), z = -st * Math.cos(turn) + ct * Math.sin(turn);
      const seen = Math.min(1, Math.max(0, z / 0.3)); // closes to nothing at the edge
      if (seen > 0) dot(c, BODY.eye, at(x * 0.88, -0.08), 0.018 * seen);
    }
  }

  /** A little rope: it lags, flies out in a spin and swings round in a twist. */
  private ponytail(c: Ctx, j: Joints, up: Vec, across: Vec, ct: number, dt: number): void {
    if (!BODY.tail) return;
    const root = off(off(j.head, up, 0.07), across, -ct * 0.13);
    if (!this.tail.length || Math.hypot(this.tail[0].x - root.x, this.tail[0].y - root.y) > 0.9) {
      this.tail = Array.from({ length: TAIL }, (_, i) => ({ x: root.x, y: root.y - i * LINK, px: root.x, py: root.y - i * LINK }));
    }
    const steps = dt > 0.012 ? 2 : 1, h = Math.min(dt, 1 / 30) / steps;
    for (let s = 1; s <= steps; s++) {
      const from = this.tail[0], hold = lerp(from, root, s / steps);
      from.px = from.x; from.py = from.y;
      from.x = hold.x; from.y = hold.y;
      const out = { x: -ct * across.x, y: -ct * across.y };
      for (let i = 1; i < TAIL; i++) {
        const p = this.tail[i], a = this.tail[i - 1];
        const vx = (p.x - p.px) * 0.94, vy = (p.y - p.py) * 0.94;
        p.px = p.x; p.py = p.y;
        p.x += vx + out.x * 9 * h * h;
        p.y += vy + (out.y * 9 - 7) * h * h;
        const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy) || 1;
        p.x = a.x + (dx / d) * LINK;
        p.y = a.y + (dy / d) * LINK;
      }
    }
    const w = [0.05, 0.062, 0.05, 0.02];
    for (let i = 1; i < TAIL; i++) limb(c, BODY.hair, this.tail[i - 1], this.tail[i], w[i - 1], w[i]);
    dot(c, BODY.band, root, 0.036);
  }
}

/** A tapered capsule: a circle at each end and the straight sides that touch both. */
function limb(c: Ctx, color: string, a: Vec, b: Vec, ra: number, rb: number): void {
  c.fillStyle = color;
  c.beginPath();
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d <= Math.abs(ra - rb) + 1e-6) c.arc(a.x, a.y, Math.max(ra, rb), 0, 7);
  else {
    const t = Math.atan2(b.y - a.y, b.x - a.x), q = Math.acos((ra - rb) / d);
    c.arc(a.x, a.y, ra, t + q, t - q + Math.PI * 2);
    c.arc(b.x, b.y, rb, t - q, t + q);
    c.closePath();
  }
  c.fill();
}

/** A closed curve through the middles of the sides of a polygon. */
function smooth(c: Ctx, p: Vec[]): void {
  c.beginPath();
  p.forEach((q, i) => {
    const next = p[(i + 1) % p.length], m = lerp(q, next, 0.5);
    if (!i) { const s = lerp(p[p.length - 1], q, 0.5); c.moveTo(s.x, s.y); }
    c.quadraticCurveTo(q.x, q.y, m.x, m.y);
  });
  c.closePath();
}

function dot(c: Ctx, color: string, p: Vec, r: number): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, 7);
  c.fill();
}
