import type { Joints, Vec } from '../sim/body';
import { BODY, mixColor } from './palette';

const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const off = (p: Vec, d: Vec, n: number): Vec => ({ x: p.x + d.x * n, y: p.y + d.y * n });
type Ctx = CanvasRenderingContext2D;

const TAIL = 5; // links in the ponytail
const LINK = 0.068;

const SUN: Vec = { x: 0.74, y: 0.67 }; // where the light comes from, as the backdrop has it
const SHADE = '#3b2355'; // what shadows lean toward

/**
 * Draws the jumper. The body is a rounded solid with a light front and a red back, so its colours
 * slide round as it twists. Works for any set of joints, posed or floppy.
 */
export class Figure {
  private tail: (Vec & { px: number; py: number })[] = [];
  private flat = ''; // one colour for everything: the light round the edge
  private clock = 0;
  mood = 0; // -1 worried .. 1 beaming

  /** Units are metres. `twist` 0 faces right; a quarter turn on faces away from us. */
  draw(c: Ctx, j: Joints, twist: number, dt: number, rim = '#fff0c4'): void {
    this.clock += dt;
    this.swingTail(j, twist, dt);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // First the whole shape in light, nudged toward the sun, so a bright edge shows on that side.
    this.flat = rim;
    c.save();
    c.translate(SUN.x * 0.017, SUN.y * 0.017);
    this.body(c, j, twist);
    c.restore();
    this.flat = '';
    this.body(c, j, twist);
  }

  /** Just the shape, in one colour. */
  silhouette(c: Ctx, j: Joints, twist: number, color: string): void {
    this.flat = color;
    c.lineCap = c.lineJoin = 'round';
    this.body(c, j, twist);
    this.flat = '';
  }

  private body(c: Ctx, j: Joints, twist: number): void {
    const ct = Math.cos(twist), st = Math.sin(twist);
    const len = Math.hypot(j.neck.x - j.pelvis.x, j.neck.y - j.pelvis.y) || 1;
    const up = { x: (j.neck.x - j.pelvis.x) / len, y: (j.neck.y - j.pelvis.y) / len };
    const across = { x: up.y, y: -up.x }; // to the right of the screen when upright
    // The right side is nearer when facing right. Shade by depth so the two sides cross over softly.
    const near = ct >= 0 ? 'R' : 'L', far = ct >= 0 ? 'L' : 'R';
    const shade = 0.5 + 0.5 * Math.abs(ct);
    const chestToUs = -st;
    const side = (s: 'L' | 'R') => (s === 'R' ? 1 : -1) * st;
    const hip = (s: 'L' | 'R') => off(j.pelvis, across, side(s) * 0.075);
    const shoulder = (s: 'L' | 'R') => off(lerp(j.pelvis, j.neck, 0.93), across, side(s) * 0.15);

    if (chestToUs > -0.2) this.ponytail(c); // hangs behind the head unless we see its back
    this.arm(c, j, far, shoulder(far), shade);
    this.leg(c, j, far, hip(far), shade);
    this.torso(c, j, up, across, ct, st);
    this.leg(c, j, near, hip(near), 0);
    this.head(c, j, ct, st);
    if (chestToUs <= -0.2) this.ponytail(c);
    this.arm(c, j, near, shoulder(near), 0);
  }

  /** A run of tapered pieces as one rounded form: all of it in shade first, then all of it lit from the sun's side. */
  private form(c: Ctx, color: string, run: [Vec, number][], depth = 0.24): void {
    const pass = (tone: string, size: number, shift: number) => {
      for (let i = 1; i < run.length; i++) {
        const [a, ra] = run[i - 1], [b, rb] = run[i];
        limb(c, tone, off(a, SUN, ra * shift), off(b, SUN, rb * shift), ra * size, rb * size);
      }
    };
    if (this.flat) return pass(this.flat, 1, 0);
    pass(mixColor(color, SHADE, depth), 1, 0);
    pass(color, 0.8, 0.2);
  }

  private leg(c: Ctx, j: Joints, s: 'L' | 'R', hip: Vec, far: number): void {
    const knee = j[`knee${s}`], ankle = j[`ankle${s}`], toe = j[`toe${s}`];
    const skin = mixColor(BODY.skin, BODY.skinFar, far), shoe = mixColor(BODY.shoe, BODY.shoeFar, far);
    this.form(c, skin, [[hip, 0.094], [lerp(hip, knee, 0.55), 0.078], [knee, 0.056], [lerp(knee, ankle, 0.32), 0.065], [ankle, 0.037]]);
    // Sock, shoe and a coloured sole on the side away from the shin.
    const foot = { x: toe.x - ankle.x, y: toe.y - ankle.y }, d = Math.hypot(foot.x, foot.y) || 1;
    let sole = { x: -foot.y / d, y: foot.x / d };
    if (sole.x * (knee.x - ankle.x) + sole.y * (knee.y - ankle.y) > 0) sole = { x: -sole.x, y: -sole.y };
    const heel = off(off(ankle, foot, -0.22), sole, 0.012), tip = off(toe, sole, -0.004);
    if (!this.flat) {
      const tread = mixColor(BODY.stripe, BODY.skinFar, far * 0.55);
      if (BODY.shoe !== BODY.skin) limb(c, tread, off(heel, sole, 0.018), off(tip, sole, 0.014), 0.044, 0.036);
      if (!BODY.long && BODY.shoe !== BODY.skin) limb(c, mixColor(BODY.front, BODY.frontFar, far), lerp(knee, ankle, 0.8), ankle, 0.045, 0.045);
    }
    this.form(c, shoe, [[off(ankle, foot, -0.05), 0.05], [heel, 0.046]], 0.16);
    this.form(c, shoe, [[off(ankle, foot, 0.05), 0.054], [lerp(ankle, toe, 0.6), 0.046], [tip, 0.036]], 0.16);
    const cloth = mixColor(BODY.shorts, BODY.shortsFar, far);
    if (BODY.long) this.form(c, cloth, [[hip, 0.11], [knee, 0.092], [lerp(knee, ankle, 0.82), 0.1]]); // loose, wide at the ankle
    else {
      const hem = lerp(hip, knee, 0.5);
      this.form(c, cloth, [[hip, 0.108], [hem, 0.102]]);
      if (!this.flat) { // a trim round the leg
        const dx = knee.x - hip.x, dy = knee.y - hip.y, l = Math.hypot(dx, dy) || 1, n = { x: -dy / l, y: dx / l };
        const at = off(hem, { x: dx / l, y: dy / l }, 0.066);
        c.strokeStyle = mixColor(BODY.stripe, BODY.shortsFar, 0.15 + far * 0.6);
        c.lineWidth = 0.018;
        c.beginPath();
        const a = off(at, n, 0.068), b = off(at, n, -0.068), m = off(at, { x: dx / l, y: dy / l }, 0.026);
        c.moveTo(a.x, a.y);
        c.quadraticCurveTo(m.x, m.y, b.x, b.y);
        c.stroke();
      }
    }
  }

  private arm(c: Ctx, j: Joints, s: 'L' | 'R', shoulder: Vec, far: number): void {
    const elbow = j[`elbow${s}`], hand = j[`hand${s}`];
    const skin = mixColor(BODY.skin, BODY.skinFar, far);
    const reach = { x: hand.x - elbow.x, y: hand.y - elbow.y }, d = Math.hypot(reach.x, reach.y) || 1;
    const dir = { x: reach.x / d, y: reach.y / d };
    this.form(c, skin, [[shoulder, 0.061], [lerp(shoulder, elbow, 0.55), 0.05], [elbow, 0.041], [lerp(elbow, hand, 0.3), 0.044], [hand, 0.029]]);
    // A mitten of a hand with a thumb on the leading side.
    this.form(c, skin, [[off(hand, dir, 0.012), 0.036], [off(hand, dir, 0.062), 0.029]]);
    if (!this.flat) limb(c, mixColor(BODY.band, BODY.skinFar, far * 0.6), lerp(elbow, hand, 0.74), lerp(elbow, hand, 0.87), 0.041, 0.039);
  }

  private torso(c: Ctx, j: Joints, up: Vec, across: Vec, ct: number, st: number): void {
    // Half-widths side-on and front-on, from hips to shoulders. Tipped toward us, the whole of it looks shorter.
    const k = Math.min(1, Math.max(0.3, Math.hypot(j.neck.x - j.pelvis.x, j.neck.y - j.pelvis.y) / 0.5));
    const rows = [[-0.09, 0.09, 0.11], [0.04, 0.115, 0.145], [0.2, 0.096, 0.115], [0.36, 0.126, 0.165], [0.47, 0.1, 0.17], [0.53, 0.05, 0.09]]
      .map(([h, deep, wide]) => ({ at: off(j.pelvis, up, h * k), half: Math.hypot(deep * ct, wide * st), wide }));
    const n = rows.length;
    const edge = (i: number, d: number) => off(rows[i].at, across, d * rows[i].half);
    // Where the side seam shows: the middle when side-on, sliding to an edge as the body turns.
    const seam = (i: number) => off(rows[i].at, across, st * Math.sign(ct || 1) * Math.min(rows[i].wide, rows[i].half));
    const outline = [...rows.map((_, k) => edge(k, 1)), ...rows.map((_, k) => edge(n - 1 - k, -1))];
    smooth(c, outline);
    if (this.flat) {
      c.fillStyle = this.flat;
      c.fill();
      return;
    }

    c.save();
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
    // The hem of the top, then the shorts.
    const belt = (h: number, color: string) => {
      const l = off(off(j.pelvis, up, h * k), across, -0.3), r = off(off(j.pelvis, up, h * k), across, 0.3);
      const lb = off(l, up, -0.4), rb = off(r, up, -0.4);
      c.fillStyle = color;
      c.beginPath();
      for (const [i, p] of [l, r, rb, lb].entries()) if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y);
      c.fill();
    };
    belt(0.092, BODY.stripe);
    belt(0.07, BODY.shorts);
    // Roundness: the side away from the sun falls into shade.
    const lean = across.x * SUN.x + across.y * SUN.y, dark = edge(2, lean > 0 ? -1.25 : 1.25), light = edge(2, lean > 0 ? 0.5 : -0.5);
    const g = c.createLinearGradient(dark.x, dark.y, light.x, light.y);
    g.addColorStop(0, `${SHADE}7a`);
    g.addColorStop(0.45, `${SHADE}2c`);
    g.addColorStop(1, `${SHADE}00`);
    c.fillStyle = g;
    smooth(c, outline);
    c.fill();
    c.restore();
  }

  private head(c: Ctx, j: Joints, ct: number, st: number): void {
    const dx = j.head.x - j.neck.x, dy = j.head.y - j.neck.y, d = Math.hypot(dx, dy) || 1;
    const up = { x: dx / d, y: dy / d }, across = { x: up.y, y: -up.x };
    const R = 0.145;
    const at = (x: number, y: number): Vec => off(off(j.head, across, x * R), up, y * R);
    if (this.flat) {
      limb(c, this.flat, off(j.neck, up, -0.02), j.head, 0.052, 0.055);
      return dot(c, this.flat, j.head, R);
    }
    limb(c, mixColor(BODY.skin, SHADE, 0.24), off(j.neck, up, -0.02), j.head, 0.052, 0.055);

    // A ball of hair with a round-the-front patch of face. The patch runs from one meridian to another,
    // so it slides off the edge as the head turns away and nothing pops in or out.
    dot(c, BODY.hair, j.head, R);
    const way = ct >= 0 ? 1 : -1, turned = Math.atan2(Math.abs(ct), -st); // 0 looking at us, PI looking away
    const HALF = 1.25;
    /** A patch of the ball between two meridians, from one latitude to another. */
    const patch = (color: string, a: number, b: number, lo: number, hi: number) => {
      const from = Math.sin(Math.max(-Math.PI / 2, a)), to = Math.sin(Math.min(Math.PI / 2, b));
      if (a > Math.PI / 2 - 0.02) return;
      c.fillStyle = color;
      c.beginPath();
      for (const [x, s, e] of [[from, lo, hi], [to, hi, lo]]) {
        for (let i = 0; i <= 10; i++) {
          const t = s + ((e - s) * i) / 10, p = at(way * x * Math.cos(t), Math.sin(t));
          c.lineTo(p.x, p.y);
        }
      }
      c.fill();
    };
    patch(BODY.skin, turned - HALF, turned + HALF, -1.45, 0.62);
    // Under the jaw is in shade, and a lock of hair sweeps over the brow.
    patch(mixColor(BODY.skin, SHADE, 0.2), turned - HALF, turned + HALF, -1.45, -0.86);
    // A sheen on the hair, always on the sun's side.
    c.save();
    c.beginPath();
    c.arc(j.head.x, j.head.y, R, 0, 7);
    c.clip();
    {
      c.strokeStyle = mixColor(BODY.hair, '#9fb8e8', 0.3);
      c.lineWidth = 0.02;
      const g = at(0, 0), a0 = Math.atan2(up.y, up.x), t = Math.atan2(SUN.y, SUN.x), way2 = Math.atan2(Math.sin(t - a0), Math.cos(t - a0));
      const mid = a0 + Math.max(-0.75, Math.min(0.75, way2)); // stays on the hair above the band
      c.beginPath();
      c.arc(g.x, g.y, R * 0.76, mid - 0.3, mid + 0.3);
      c.stroke();
    }
    c.strokeStyle = BODY.band;
    c.lineWidth = 0.034;
    c.beginPath();
    const a = at(-1.1, 0.46), b = at(1.1, 0.46), m = at(0, 0.38);
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(m.x, m.y, b.x, b.y);
    c.stroke();
    c.restore();
    // Nose: only in profile and never past the far side of the face.
    const nose = Math.max(0, 1 - Math.abs(turned - 1.45) / 0.5);
    if (nose > 0) dot(c, BODY.skin, at(way * (0.9 + 0.12 * nose), -0.26), 0.028 * Math.min(1, nose * 1.6));
    /** A spot on the ball: x across and how squarely it faces us. */
    const spot = (turn: number) => ({ x: ct * Math.cos(turn) + st * Math.sin(turn), z: -st * Math.cos(turn) + ct * Math.sin(turn) });
    for (const turn of [-1.45, 1.45]) { // ears
      const e = spot(turn), seen = Math.min(1, Math.max(0, (e.z - 0.1) / 0.3));
      if (!seen) continue;
      dot(c, BODY.skin, at(e.x * 0.96, -0.1), 0.031 * seen);
      dot(c, mixColor(BODY.skin, BODY.skinFar, 0.7), at(e.x * 0.96, -0.1), 0.014 * seen);
    }
    const blink = this.clock % 3.7 < 0.12 ? 0.15 : 1;
    for (const turn of [-0.42, 0.42]) {
      const e = spot(turn), seen = Math.min(1, Math.max(0, e.z / 0.3)); // closes to nothing at the edge
      if (!seen) continue;
      const p = at(e.x * 0.88, -0.05), tilt = Math.atan2(up.y, up.x);
      c.fillStyle = BODY.eye;
      c.beginPath();
      c.ellipse(p.x, p.y, 0.026 * blink, 0.0165 * seen, tilt, 0, 7);
      c.fill();
      const q = spot(turn * 1.7), cheek = Math.max(0, q.z);
      c.globalAlpha = 0.5 * Math.min(1, cheek * 2);
      dot(c, '#f07a5e', at(q.x * 0.84, -0.36), 0.026 * Math.min(1, cheek * 1.6));
      c.globalAlpha = 1;
    }
    const lips = spot(0);
    if (lips.z > -0.15) { // a small mouth that bends with the mood
      const l = spot(-0.2), r = spot(0.2), bend = 0.1 * this.mood + 0.05;
      const p = at(l.x * 0.86, -0.5 + bend * 0.6), q = at(lips.x * 0.88, -0.54 - bend), t = at(r.x * 0.86, -0.5 + bend * 0.6);
      c.strokeStyle = mixColor(BODY.skinFar, BODY.eye, 0.35);
      c.lineWidth = 0.012;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.quadraticCurveTo(q.x, q.y, t.x, t.y);
      c.stroke();
    }
  }

  /** A little rope: it lags, flies out in a spin and swings round in a twist. */
  private swingTail(j: Joints, twist: number, dt: number): void {
    if (!BODY.tail) return;
    const ct = Math.cos(twist), len = Math.hypot(j.head.x - j.neck.x, j.head.y - j.neck.y) || 1;
    const up = { x: (j.head.x - j.neck.x) / len, y: (j.head.y - j.neck.y) / len }, across = { x: up.y, y: -up.x };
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
  }

  private ponytail(c: Ctx): void {
    if (!BODY.tail || !this.tail.length) return;
    const w = [0.04, 0.056, 0.06, 0.046, 0.012], run = this.tail.map((p, i) => [p, w[i]] as [Vec, number]);
    if (this.flat) return this.form(c, this.flat, run);
    for (let i = 1; i < TAIL; i++) limb(c, BODY.hair, this.tail[i - 1], this.tail[i], w[i - 1], w[i]);
    for (let i = 2; i < TAIL - 1; i++) limb(c, mixColor(BODY.hair, '#9fb8e8', 0.22), off(this.tail[i - 1], SUN, 0.022), off(this.tail[i], SUN, 0.022), 0.012, 0.01);
    dot(c, BODY.band, this.tail[0], 0.038);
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
