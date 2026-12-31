import type { Joints, Vec } from '../sim/body';
import { HAIR, KNOT, Ropes, type Hair, type Place, type Rope, type Vec3 } from './hair';
import { BODY, mixColor } from './palette';

const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const off = (p: Vec, d: Vec, n: number): Vec => ({ x: p.x + d.x * n, y: p.y + d.y * n });
type Ctx = CanvasRenderingContext2D;

const HEAD = 0.145;
/** Trunks: height, half the depth from the side and half the width from the front, from hips to neck. */
const SHAPES = {
  curvy: { rows: [[-0.09, 0.1, 0.128], [0.04, 0.125, 0.158], [0.2, 0.09, 0.104], [0.36, 0.132, 0.156], [0.47, 0.096, 0.158], [0.53, 0.046, 0.082]], hips: 1.1, shoulders: 0.95, arms: 0.93, neck: 0.92, jaw: 0 },
  even: { rows: [[-0.09, 0.09, 0.11], [0.04, 0.115, 0.145], [0.2, 0.096, 0.115], [0.36, 0.126, 0.165], [0.47, 0.1, 0.17], [0.53, 0.05, 0.09]], hips: 1, shoulders: 1, arms: 1, neck: 1, jaw: 0 },
  broad: { rows: [[-0.09, 0.09, 0.106], [0.04, 0.104, 0.13], [0.2, 0.104, 0.134], [0.36, 0.142, 0.196], [0.47, 0.118, 0.208], [0.54, 0.064, 0.118]], hips: 0.94, shoulders: 1.2, arms: 1.16, neck: 1.28, jaw: 1 },
};
const SUN: Vec = { x: 0.74, y: 0.67 }; // where the light comes from, as the backdrop has it
const SHADE = '#3b2355'; // what shadows lean toward
const ease01 = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/**
 * Draws the jumper. The body is a rounded solid with a light front and a red back, so its colours
 * slide round as it twists. Works for any set of joints, posed or floppy.
 */
export class Figure {
  private ropes = new Ropes();
  private flat = ''; // one colour for everything: the light round the edge
  private clock = 1;
  mood = 0; // -1 worried .. 1 beaming
  dazed = false; // crossed-out eyes and a round mouth
  bare = false; // whatever was on the head has come off

  private get wearing(): typeof BODY.hatStyle {
    return this.bare ? 'none' : BODY.hatStyle;
  }

  /** Can what's on the head fly off? A tied band stays. */
  get loose(): boolean {
    return !['none', 'band', 'ninja'].includes(BODY.hatStyle);
  }

  /** The headwear on its own, turned any way round. */
  drawHat(c: Ctx, p: Vec, angle: number, twist: number): void {
    const up = { x: Math.sin(angle), y: Math.cos(angle) }, across = { x: up.y, y: -up.x }, ct = Math.cos(twist), st = Math.sin(twist);
    const at = (x: number, y: number): Vec => off(off(p, across, x * HEAD), up, y * HEAD);
    const spot = (turn: number) => ({ x: ct * Math.cos(turn) + st * Math.sin(turn), z: -st * Math.cos(turn) + ct * Math.sin(turn) });
    c.lineCap = c.lineJoin = 'round';
    const bare = this.bare;
    this.bare = false;
    this.hatBehind(c, at, spot, HEAD);
    this.hat(c, at, spot, HEAD);
    this.bare = bare;
  }

  /** Units are metres. `twist` 0 faces right; a quarter turn on faces away from us. */
  draw(c: Ctx, j: Joints, twist: number, dt: number, rim = '#fff0c4'): void {
    this.clock += dt;
    this.swingHair(j, twist, dt);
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
    const chestToUs = -st, trunk = ((j.neck.z ?? 0) + (j.pelvis.z ?? 0)) / 2;
    const side = (s: 'L' | 'R') => (s === 'R' ? 1 : -1) * st;
    const hip = (s: 'L' | 'R') => off(j.pelvis, across, side(s) * 0.075 * SHAPES[BODY.shape].hips);
    const shoulder = (s: 'L' | 'R') => off(lerp(j.pelvis, j.neck, 0.93), across, side(s) * 0.15 * SHAPES[BODY.shape].shoulders);
    /** How far a limb is in front of the trunk, in m. */
    const depth = (s: 'L' | 'R', half: number, mid: Vec, end: Vec) => {
      const root = (s === 'R' ? 1 : -1) * ct * half;
      return mid.z === undefined || end.z === undefined ? root : root * 0.3 + (mid.z - trunk) * 0.4 + (end.z - trunk) * 0.3;
    };
    const limbs = (['L', 'R'] as const).flatMap((s) => {
      const arm = depth(s, 0.17, j[`elbow${s}`], j[`hand${s}`]), leg = depth(s, 0.085, j[`knee${s}`], j[`ankle${s}`]);
      return [
        { arm: true, z: arm, front: ease01((arm + 0.08) / 0.07), draw: () => this.arm(c, j, s, shoulder(s), ease01(-arm / 0.17)) },
        { arm: false, z: leg, front: ease01((leg + 0.125) / 0.03), draw: () => this.leg(c, j, s, hip(s), ease01((-leg - 0.01) / 0.1)) },
      ];
    }).sort((a, b) => a.z - b.z);
    // A limb moving from behind the body to in front of it fades across, so nothing swaps places from one frame to the next.
    const show = (arm: boolean, front: boolean) => {
      for (const l of limbs) {
        if (l.arm !== arm || (front ? l.front <= 0 : l.front >= 1)) continue;
        c.globalAlpha = front ? l.front : 1;
        l.draw();
      }
      c.globalAlpha = 1;
    };

    this.strands(c, false);
    if (BODY.top === 'hoodie' && chestToUs > 0) this.hood(c, j, up, across, ct, st);
    show(true, false);
    show(false, false);
    this.torso(c, j, up, across, ct, st);
    if (BODY.top === 'hoodie' && chestToUs <= 0) this.hood(c, j, up, across, ct, st);
    show(false, true);
    this.head(c, j, ct, st);
    this.strands(c, true);
    show(true, true);
  }

  /** A run of tapered pieces as one rounded form: all of it in shade first, then all of it lit from the sun's side. */
  private form(c: Ctx, color: string, run: [Vec, number][], depth = 0.24): void {
    const k = BODY.build * this.thick;
    const pass = (tone: string, size: number, shift: number) => {
      for (let i = 1; i < run.length; i++) {
        const [a, ra] = run[i - 1], [b, rb] = run[i];
        limb(c, tone, off(a, SUN, ra * shift), off(b, SUN, rb * shift), ra * size * k, rb * size * k);
      }
    };
    if (this.flat) return pass(this.flat, 1, 0);
    pass(mixColor(color, SHADE, depth), 1, 0);
    pass(color, 0.8, 0.2);
  }

private leg(c: Ctx, j: Joints, s: 'L' | 'R', hip: Vec, far: number): void {
    const knee = j[`knee${s}`], ankle = j[`ankle${s}`], toe = j[`toe${s}`];
    const { feet, bottoms } = BODY, bare = feet === 'bare';
    const skin = mixColor(BODY.skin, BODY.skinFar, far), shoe = bare ? skin : mixColor(BODY.shoe, BODY.shoeFar, far);
    const trim = mixColor(BODY.stripe, SHADE, far * 0.4), covered = bottoms !== 'shorts';
    this.form(c, skin, [[lerp(hip, knee, 0.13), 0.09], [lerp(hip, knee, 0.55), 0.078], [knee, 0.056], [lerp(knee, ankle, 0.32), 0.065], [ankle, 0.037]]);
    // Sock, shoe and a coloured sole on the side away from the shin.
    const foot = { x: toe.x - ankle.x, y: toe.y - ankle.y }, d = Math.hypot(foot.x, foot.y) || 1;
    let sole = { x: -foot.y / d, y: foot.x / d };
    if (sole.x * (knee.x - ankle.x) + sole.y * (knee.y - ankle.y) > 0) sole = { x: -sole.x, y: -sole.y };
    const seen = Math.min(1, d / 0.12); // pointing at us there is no sole to see, so it can change sides unnoticed
    sole = { x: sole.x * seen, y: sole.y * seen };
    const heel = off(off(ankle, foot, -0.22), sole, 0.012), tip = off(toe, sole, -0.004);
    if (!bare && !this.flat) {
      limb(c, trim, off(heel, sole, 0.018), off(tip, sole, 0.014), 0.044, 0.036);
      if (feet === 'shoes' && !covered) limb(c, mixColor(BODY.front, BODY.frontFar, far), lerp(knee, ankle, 0.8), ankle, 0.045, 0.045);
    }
    if (feet === 'socks' && !covered) {
      const white = mixColor('#f7f3ea', SHADE, far * 0.35);
      this.form(c, white, [[lerp(knee, ankle, 0.3), 0.068], [lerp(knee, ankle, 0.6), 0.055], [ankle, 0.044]], 0.14);
      if (!this.flat) for (const t of [0.3, 0.42]) this.ring(c, trim, knee, ankle, t, 0.066, 0.02);
    }
    this.form(c, shoe, [[off(ankle, foot, -0.05), 0.05], [heel, 0.046]], 0.16);
    this.form(c, shoe, [[off(ankle, foot, 0.05), 0.054], [lerp(ankle, toe, 0.6), 0.046], [tip, 0.036]], 0.16);
    const cloth = mixColor(BODY.legs, BODY.legsFar, far), waist = lerp(hip, knee, 0.13); // under the belt while the leg hangs
    if (bottoms === 'loose') this.form(c, cloth, [[waist, 0.108], [knee, 0.092], [lerp(knee, ankle, 0.82), 0.1]]); // wide at the ankle
    else if (bottoms === 'joggers') {
      this.form(c, cloth, [[waist, 0.108], [lerp(hip, knee, 0.6), 0.1], [knee, 0.084], [lerp(knee, ankle, 0.35), 0.082], [lerp(knee, ankle, 0.8), 0.058]]);
      if (!this.flat) {
        this.ring(c, mixColor(cloth, SHADE, 0.35), knee, ankle, 0.84, 0.052, 0.034);
        this.seam(c, trim, hip, knee, ankle);
      }
    } else if (bottoms === 'tights') this.form(c, cloth, [[waist, 0.1], [lerp(hip, knee, 0.55), 0.083], [knee, 0.061], [lerp(knee, ankle, 0.32), 0.07], [lerp(knee, ankle, 0.86), 0.044]]);
    else {
      const hem = lerp(hip, knee, 0.5);
      this.form(c, cloth, [[waist, 0.107], [hem, 0.102]]);
      if (!this.flat) this.ring(c, mixColor(BODY.stripe, BODY.legsFar, 0.15 + far * 0.6), hip, knee, 0.67, 0.068, 0.018);
    }
    // The collar of a high-top goes over whatever is on the leg.
    if (feet === 'high') {
      this.form(c, shoe, [[lerp(knee, ankle, 0.72), 0.053], [ankle, 0.053]], 0.16);
      if (!this.flat) this.ring(c, trim, knee, ankle, 0.72, 0.052, 0.018);
    }
  }

  /** A band round a limb, bulging a little toward its far end. */
  private ring(c: Ctx, color: string, from: Vec, to: Vec, t: number, half: number, width: number): void {
    const dx = to.x - from.x, dy = to.y - from.y, l = Math.hypot(dx, dy) || 1, way = { x: dx / l, y: dy / l }, n = { x: -way.y, y: way.x };
    const at = lerp(from, to, t), a = off(at, n, half * BODY.build), b = off(at, n, -half * BODY.build), m = off(at, way, 0.026);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(m.x, m.y, b.x, b.y);
    c.stroke();
  }

  /** A line down the outside of the trousers. */
  private seam(c: Ctx, color: string, hip: Vec, knee: Vec, ankle: Vec): void {
    const low = lerp(knee, ankle, 0.74), top = lerp(hip, knee, 0.2);
    c.strokeStyle = color;
    c.lineWidth = 0.02;
    c.beginPath();
    c.moveTo(top.x, top.y);
    c.lineTo(knee.x, knee.y);
    c.lineTo(low.x, low.y);
    c.stroke();
  }

  private thick = 1;
  private arm(c: Ctx, j: Joints, s: 'L' | 'R', shoulder: Vec, far: number): void {
    this.thick = SHAPES[BODY.shape].arms;
    this.sleeved(c, j, s, shoulder, far);
    this.thick = 1;
  }

  private sleeved(c: Ctx, j: Joints, s: 'L' | 'R', shoulder: Vec, far: number): void {
    const elbow = j[`elbow${s}`], hand = j[`hand${s}`], { top, hands } = BODY;
    const skin = mixColor(BODY.skin, BODY.skinFar, far), trim = mixColor(BODY.stripe, SHADE, far * 0.4);
    const reach = { x: hand.x - elbow.x, y: hand.y - elbow.y }, d = Math.hypot(reach.x, reach.y) || 1;
    const dir = { x: reach.x / d, y: reach.y / d };
    this.form(c, skin, [[shoulder, 0.061], [lerp(shoulder, elbow, 0.55), 0.05], [elbow, 0.041], [lerp(elbow, hand, 0.3), 0.044], [hand, 0.029]]);
    // A mitten of a hand with a thumb on the leading side.
    const glove = hands === 'gloves' ? trim : skin;
    this.form(c, glove, [[off(hand, dir, 0.012), 0.036], [off(hand, dir, 0.062), 0.029]]);
    if (hands === 'gloves') this.form(c, trim, [[lerp(elbow, hand, 0.8), 0.038], [hand, 0.036]]);
    if (hands === 'wraps') {
      const tape = mixColor('#fbf4e4', SHADE, far * 0.35);
      this.form(c, tape, [[lerp(elbow, hand, 0.5), 0.045], [hand, 0.036], [off(hand, dir, 0.02), 0.037]], 0.14);
      if (!this.flat) for (const t of [0.6, 0.76, 0.92]) this.ring(c, mixColor(tape, SHADE, 0.25), elbow, hand, t, 0.036, 0.008);
    }
    const sleeve = top === 'gi' ? mixColor(BODY.front, BODY.frontFar, far) : mixColor(BODY.back, BODY.backFar, far);
    if (top === 'tee') this.form(c, sleeve, [[shoulder, 0.072], [lerp(shoulder, elbow, 0.62), 0.071]]);
    if (top === 'long') this.form(c, sleeve, [[shoulder, 0.066], [elbow, 0.05], [lerp(elbow, hand, 0.86), 0.04]]);
    if (top === 'gi') this.form(c, sleeve, [[shoulder, 0.075], [elbow, 0.07], [lerp(elbow, hand, 0.45), 0.078]]);
    if (top === 'hoodie') {
      this.form(c, sleeve, [[shoulder, 0.076], [elbow, 0.064], [lerp(elbow, hand, 0.78), 0.056]]);
      if (!this.flat) this.ring(c, mixColor(sleeve, SHADE, 0.3), elbow, hand, 0.86, 0.045, 0.03);
    }
    if (hands === 'bands' && !this.flat && (top === 'tank' || top === 'tee')) limb(c, trim, lerp(elbow, hand, 0.74), lerp(elbow, hand, 0.87), 0.041 * BODY.build, 0.039 * BODY.build);
  }

  /** The hood, lying behind the neck. */
  private hood(c: Ctx, j: Joints, up: Vec, across: Vec, ct: number, st: number): void {
    const at = off(off(j.neck, up, -0.02), across, -ct * 0.085), wide = 0.07 + 0.075 * Math.abs(st);
    const color = this.flat || mixColor(BODY.back, SHADE, st > 0 ? 0.12 : 0.3);
    limb(c, color, off(at, across, -wide * 0.6), off(at, across, wide * 0.6), 0.075, 0.075);
  }

  private torso(c: Ctx, j: Joints, up: Vec, across: Vec, ct: number, st: number): void {
    // Half-widths side-on and front-on, from hips to shoulders. Tipped toward us, the whole of it looks shorter.
    const k = Math.min(1, Math.max(0.3, Math.hypot(j.neck.x - j.pelvis.x, j.neck.y - j.pelvis.y) / 0.5));
    const rows = SHAPES[BODY.shape].rows
      .map(([h, deep, wide]) => ({ at: off(j.pelvis, up, h * k), half: Math.hypot(deep * ct, wide * st) * (0.4 + 0.6 * BODY.build), wide }));
    const n = rows.length;
    const edge = (i: number, d: number) => off(rows[i].at, across, d * rows[i].half);
    // Where the side seam shows: the middle when side-on, sliding to an edge as the body turns.
    // Square on it goes just past the edge, so no sliver of the other side is left to jump across.
    const seam = (i: number) => off(rows[i].at, across, st * Math.sign(ct || 1) * Math.min(rows[i].wide, rows[i].half) * (1 + 0.14 * st ** 8));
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
    /** A spot on the trunk: 0 the breastbone, positive toward the right side. */
    const on = (turn: number, h: number) => ({
      ...off(off(j.pelvis, up, h * k), across, ct * Math.cos(turn) * 0.12 + st * Math.sin(turn) * 0.16), z: -st * Math.cos(turn) + ct * Math.sin(turn),
    });
    const { top } = BODY;
    if (top === 'tank' || top === 'long') mark(BODY.stripe, -st, ct * 0.11, 0.33, 0.37, 0.05);
    if (top !== 'gi' && top !== 'hoodie') mark(BODY.front, st, -ct * 0.11, 0.17, 0.4, 0.028);
    if (top === 'tee') mark(BODY.stripe, -st, ct * 0.11, 0.3, 0.3, 0.062);
    if (top === 'hoodie') { // a pocket and two cords
      mark(mixColor(BODY.front, SHADE, 0.16), -st, ct * 0.11, 0.17, 0.2, 0.075);
      for (const t of [-0.35, 0.35]) if (on(t, 0).z > 0.15) limb(c, BODY.stripe, on(t, 0.48), on(t * 0.9, 0.34), 0.01, 0.012);
    }
    if (top === 'gi') { // crossed over at the front, with skin at the neck
      if (-st > 0.05) {
        c.fillStyle = BODY.skin;
        c.beginPath();
        for (const p of [on(-0.55, 0.56), on(0, 0.33), on(0.55, 0.56)]) c.lineTo(p.x, p.y);
        c.fill();
      }
      const edge = mixColor(BODY.front, SHADE, 0.22);
      if (on(-0.5, 0).z > 0) limb(c, edge, on(-0.6, 0.55), on(0.5, 0.16), 0.02, 0.02);
      if (on(0.5, 0).z > 0) limb(c, edge, on(0.6, 0.55), on(0, 0.32), 0.02, 0.02);
    }
    // The hem of the top, then the shorts.
    const belt = (h: number, color: string) => {
      const l = off(off(j.pelvis, up, h * k), across, -0.3), r = off(off(j.pelvis, up, h * k), across, 0.3);
      const lb = off(l, up, -0.4), rb = off(r, up, -0.4);
      c.fillStyle = color;
      c.beginPath();
      for (const [i, p] of [l, r, rb, lb].entries()) if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y);
      c.fill();
    };
    belt(top === 'gi' ? 0.13 : 0.092, BODY.stripe);
    belt(0.07, BODY.legs);
    if (top === 'gi' && on(0.2, 0).z > 0.1) for (const t of [0, 0.45]) limb(c, mixColor(BODY.stripe, SHADE, 0.15), on(0.2, 0.09), on(t, -0.03), 0.02, 0.017);
    // Roundness: the side away from the sun falls into shade.
    const mid = off(j.pelvis, up, 0.22 * k), reach = Math.abs(across.x * SUN.x + across.y * SUN.y) * rows[2].half + Math.abs(up.x * SUN.x + up.y * SUN.y) * 0.3 * k;
    const dark = off(mid, SUN, -reach * 1.15), light = off(mid, SUN, reach * 0.5);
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
    const R = HEAD;
    const at = (x: number, y: number): Vec => off(off(j.head, across, x * R), up, y * R);
    const hair: Hair = HAIR[BODY.hairStyle], hat = this.wearing, roof = hat === 'beanie' || hat === 'cap' || hat === 'back';
    /** A spot on the ball: x across and how squarely it faces us. */
    const spot = (turn: number) => ({ x: ct * Math.cos(turn) + st * Math.sin(turn), z: -st * Math.cos(turn) + ct * Math.sin(turn) });
    /** The same with a height, and further out than the ball if asked. */
    const place = ([turn, h]: Place, out = 1) => { const s = spot(turn), r = Math.cos(h) * out; return { ...at(s.x * r, Math.sin(h) * out), z: s.z * Math.cos(h) }; };
    const strand = mixColor(BODY.hair, '#9fb8e8', 0.14);
    /** How dark something is for being round the back. It changes little by little, so nothing blinks as it goes round. */
    const dim = (z: number) => this.flat || mixColor(BODY.hair, SHADE, Math.max(0, Math.min(0.26, 0.16 - z * 0.4)));
    const jig = (out: number) => { const k = Math.max(0, out - 0.8) * 0.9; return { x: this.sway.x * k, y: this.sway.y * k }; };
    /** Knots, curls and spikes on the side of the head that is nearer or further. */
    const lumps = (front: boolean) => {
      for (const [p, out, size] of hair.puffs ?? []) {
        const q = place(p, out), s = jig(out + size * 0.4);
        // It swells over the head as it comes round, so a big one never jumps in front of the face.
        const grown = front ? ease01(q.z / 0.45) : 1;
        if (!grown || (roof && p[1] > 0.6 && out > 0.9)) continue;
        q.x += s.x; q.y += s.y;
        dot(c, dim(q.z), q, size * R * grown);
        if (!this.flat && front && size < 1) {
          c.globalAlpha = grown;
          dot(c, strand, off(q, SUN, size * R * 0.3 * grown), size * R * 0.5 * grown);
          c.globalAlpha = 1;
        }
      }
      const strip = (hair.strip ?? []).map((p) => place(p, 1.02));
      strip.forEach((q, i) => {
        const p = strip[i - 1];
        if (p && p.z + q.z > 0 === front) limb(c, this.flat || BODY.hair, p, q, R * 0.2, R * 0.2);
      });
      for (const [p, long, lean = 0] of hair.spikes ?? []) {
        const q = place(p, long), base = place(p, 0.72), s = jig(long);
        if (q.z > 0.02 !== front || (roof && p[1] > 0.5)) continue;
        const swept = off(off(q, across, -ct * lean * R + s.x), up, 0);
        const dx = swept.x - base.x, dy = swept.y + s.y - base.y, d = Math.hypot(dx, dy) || 1, w = R * 0.42;
        c.fillStyle = dim(q.z);
        c.beginPath();
        c.moveTo(base.x - (dy / d) * w, base.y + (dx / d) * w);
        c.lineTo(swept.x, swept.y + s.y);
        c.lineTo(base.x + (dy / d) * w, base.y - (dx / d) * w);
        c.fill();
      }
    };
    lumps(false);
    this.hatBehind(c, at, spot, R);
    limb(c, this.flat || mixColor(BODY.skin, SHADE, 0.24), off(j.neck, up, -0.02), j.head, 0.052 * SHAPES[BODY.shape].neck, 0.055 * SHAPES[BODY.shape].neck);
    if (this.flat) {
      dot(c, this.flat, j.head, R);
      lumps(true);
      return this.hat(c, at, spot, R);
    }

    // A ball of hair with a round-the-front patch of face. The patch runs from one meridian to another,
    // so it slides off the edge as the head turns away and nothing pops in or out.
    const scalp = hair.shaved ? mixColor(BODY.hair, BODY.skin, hair.shaved) : BODY.hair;
    dot(c, scalp, j.head, R);
    const { jaw } = SHAPES[BODY.shape];
    if (jaw) for (const turn of [-0.6, 0.6]) { // a squarer chin
      const q = place([turn, -0.72], 0.8), seen = Math.max(0, Math.min(1, (q.z + 0.25) / 0.5));
      if (seen) dot(c, BODY.skin, q, R * 0.4 * seen);
    }
    if (hair.cap !== undefined) {
      const t = Math.atan2(up.y, up.x), a = Math.acos(hair.cap / 1.03);
      c.fillStyle = BODY.hair;
      c.beginPath();
      c.arc(j.head.x, j.head.y, R * 1.03, t - a, t + a);
      c.fill();
    }
    const way = ct >= 0 ? 1 : -1, turned = Math.atan2(Math.abs(ct), -st); // 0 looking at us, PI looking away
    const HALF = 1.14;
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
    patch(BODY.skin, turned - HALF, turned + HALF, -1.45, hair.brow ?? 0.56);
    const { beard } = BODY;
    if (beard !== 'none') {
      const tone = mixColor(BODY.skin, BODY.hair, beard === 'stubble' ? 0.3 : 0.92);
      if (beard !== 'tache') patch(tone, turned - HALF, turned + HALF, -1.45, -0.5);
      if (beard === 'full') for (const turn of [-0.5, 0, 0.5]) { const q = place([turn, -0.95], 0.98); if (q.z > -0.15) dot(c, tone, q, R * 0.3 * Math.min(1, (q.z + 0.15) * 4)); }
    }
    // Under the jaw is in shade, and a lock of hair sweeps over the brow.
    patch(mixColor(BODY.skin, SHADE, 0.2), turned - HALF, turned + HALF, -1.45, -0.86);
    // A sheen on the hair, always on the sun's side.
    c.save();
    c.beginPath();
    c.arc(j.head.x, j.head.y, R, 0, 7);
    c.clip();
    {
      c.strokeStyle = mixColor(scalp, '#9fb8e8', hair.shaved ? 0.12 : 0.3);
      c.lineWidth = 0.02;
      const g = at(0, 0), a0 = Math.atan2(up.y, up.x), t = Math.atan2(SUN.y, SUN.x), way2 = Math.atan2(Math.sin(t - a0), Math.cos(t - a0));
      const mid = a0 + Math.max(-0.75, Math.min(0.75, way2)); // stays on the hair above the band
      c.beginPath();
      c.arc(g.x, g.y, R * 0.76, mid - 0.3, mid + 0.3);
      c.stroke();
    }
    c.restore();
    // Nose: only in profile and never past the far side of the face.
    const nose = Math.max(0, 1 - Math.abs(turned - 1.45) / 0.5);
    if (nose > 0) dot(c, BODY.skin, at(way * (0.9 + 0.12 * nose), -0.26), 0.028 * Math.min(1, nose * 1.6));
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
      if (this.dazed) {
        const a = off(off(p, up, 0.024), across, 0.022 * seen), b = off(off(p, up, -0.024), across, -0.022 * seen);
        const d = off(off(p, up, 0.024), across, -0.022 * seen), e = off(off(p, up, -0.024), across, 0.022 * seen);
        c.strokeStyle = BODY.eye;
        c.lineWidth = 0.014;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.moveTo(d.x, d.y);
        c.lineTo(e.x, e.y);
        c.stroke();
      } else {
        c.fillStyle = BODY.eye;
        c.beginPath();
        c.ellipse(p.x, p.y, 0.026 * blink, 0.0165 * seen, tilt, 0, 7);
        c.fill();
      }
      const q = spot(turn * 1.7), cheek = Math.max(0, q.z);
      c.globalAlpha = 0.5 * Math.min(1, cheek * 2);
      dot(c, '#f07a5e', at(q.x * 0.84, -0.36), 0.026 * Math.min(1, cheek * 1.6));
      c.globalAlpha = 1;
    }
    const lips = spot(0);
    if (this.dazed && lips.z > 0) dot(c, mixColor(BODY.skinFar, BODY.eye, 0.5), at(lips.x * 0.86, -0.56), 0.026 * Math.min(1, lips.z * 2));
    else if (lips.z > -0.15) { // a small mouth that bends with the mood
      const l = spot(-0.2), r = spot(0.2), bend = 0.1 * this.mood + 0.05;
      const p = at(l.x * 0.86, -0.5 + bend * 0.6), q = at(lips.x * 0.88, -0.54 - bend), t = at(r.x * 0.86, -0.5 + bend * 0.6);
      c.strokeStyle = mixColor(BODY.skinFar, BODY.eye, 0.35);
      c.lineWidth = 0.012;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.quadraticCurveTo(q.x, q.y, t.x, t.y);
      c.stroke();
    }
    if (beard === 'full' || beard === 'tache') {
      for (const turn of [-0.17, 0.17]) {
        const s = spot(turn), seen = Math.min(1, Math.max(0, s.z * 2.5));
        if (seen) limb(c, mixColor(BODY.skin, BODY.hair, 0.92), at(s.x * 0.94, -0.42), at(spot(turn * 2.1).x * 0.93, -0.5), 0.017 * seen, 0.008 * seen);
      }
    }
    if (hair.rows) { // partings running back over the head
      c.save();
      c.beginPath();
      c.arc(j.head.x, j.head.y, R * 0.99, 0, 7);
      c.clip();
      c.strokeStyle = mixColor(BODY.hair, BODY.skin, 0.5);
      c.lineWidth = 0.008;
      for (let i = 0; i < hair.rows; i++) {
        const side = ((i + 0.5) / hair.rows - 0.5) * 1.7, r = Math.sqrt(1 - side * side);
        let pen = false;
        c.beginPath();
        for (let k = 0; k <= 16; k++) { // a slice through the ball from the hairline to the nape
          const a = 0.72 + (k / 16) * 2.7, fwd = Math.cos(a) * r, h = Math.sin(a) * r, z = -st * fwd + ct * side, p = at((ct * fwd + st * side) * 1, h);
          if (z < 0) { pen = false; continue; }
          if (pen) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y);
          pen = true;
        }
        c.stroke();
      }
      c.restore();
    }
    if (BODY.face === 'freckles') {
      for (const turn of [-0.62, -0.42, -0.24, 0.24, 0.42, 0.62]) {
        const s = spot(turn);
        if (s.z > 0.1) dot(c, mixColor(BODY.skin, '#7a3416', 0.5), at(s.x * 0.92, Math.abs(turn) === 0.42 ? -0.3 : -0.22), 0.0075 * Math.min(1, s.z + 0.3));
      }
    } else if (BODY.face !== 'none') this.specs(c, at, spot);
    lumps(true);
    this.hat(c, at, spot, R);
  }

  /** The part of the headwear on the far side of the head. */
  private hatBehind(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, R: number): void {
    const { wearing: hat } = this, dim = this.flat || mixColor(BODY.hat, SHADE, 0.4);
    if (hat === 'cap' || hat === 'back') this.bill(c, at, spot, R, false);
    if (hat === 'ears') this.ears(c, at, spot, false);
    if (hat === 'phones') this.phones(c, at, spot, false);
    if (hat === 'crown') this.points(c, dim, at, spot, false);
  }

  private hat(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, R: number): void {
    const { wearing: hat } = this, color = this.flat || BODY.hat, dark = this.flat || mixColor(BODY.hat, SHADE, 0.28);
    /** Cloth over the top of the ball down to a height. */
    const dome = (tone: string, low: number, size: number, shift = 0) => {
      const m = at(0, 0), t = at(0, 1), a0 = Math.atan2(t.y - m.y, t.x - m.x), a = Math.acos(low / size);
      c.fillStyle = tone;
      c.beginPath();
      c.arc(m.x + SUN.x * shift, m.y + SUN.y * shift, R * size, a0 - a, a0 + a);
      c.fill();
    };
    const line = (tone: string, y: number, dip: number, wide: number, width: number) => {
      const a = at(-wide, y), b = at(wide, y), m = at(0, y - dip);
      c.strokeStyle = tone;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.quadraticCurveTo(m.x, m.y, b.x, b.y);
      c.stroke();
    };
    if (hat === 'band' || hat === 'ninja') {
      c.lineCap = 'butt';
      line(color, 0.46, 0.08, 0.93, 0.034);
      c.lineCap = 'round';
      const knot = spot(Math.PI);
      if (hat === 'ninja' && knot.z > -0.1) dot(c, color, at(knot.x * 0.93, 0.42), 0.026);
    }
    if (hat === 'beanie') {
      const bob = at(0, 1.3);
      dot(c, color, bob, 0.05);
      dome(dark, 0.34, 1.12);
      if (!this.flat) dome(color, 0.4, 1.02, 0.012);
      line(this.flat || mixColor(BODY.hat, '#ffffff', 0.28), 0.44, 0.07, 0.98, 0.056);
    }
    if (hat === 'cap' || hat === 'back') {
      dome(dark, 0.38, 1.1);
      if (!this.flat) {
        dome(color, 0.42, 1.0, 0.012);
        line(dark, 0.43, 0.05, 0.96, 0.02);
      }
      this.bill(c, at, spot, R, true);
    }
    if (hat === 'ears') {
      line(color, 0.62, -0.7, 0.8, 0.02);
      this.ears(c, at, spot, true);
    }
    if (hat === 'phones') this.phones(c, at, spot, true);
    if (hat === 'crown') {
      this.points(c, color, at, spot, true);
      line(this.flat || mixColor(BODY.hat, '#ffffff', 0.35), 0.62, 0.07, 0.8, 0.03);
    }
  }

  /** Headphones: the half of the band and the cup on the far side of the head go behind it. */
  private phones(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, front: boolean): void {
    const color = this.flat || BODY.hat, dark = this.flat || mixColor(BODY.hat, SHADE, 0.28);
    for (const turn of [-Math.PI / 2, Math.PI / 2]) {
      const s = spot(turn), seen = front ? ease01((s.z + 0.12) / 0.3) : 1;
      if (!seen) continue;
      c.globalAlpha = seen;
      c.strokeStyle = front ? color : dark;
      c.lineWidth = 0.028;
      c.beginPath();
      for (let i = 0; i <= 8; i++) { // from the ear up to the crown
        const a = (i / 8) * (Math.PI / 2), p = at(Math.cos(a) * s.x * 1.1, Math.sin(a) * 1.15);
        c.lineTo(p.x, p.y);
      }
      c.stroke();
      const out = 1.02 + 0.08 * (1 - Math.abs(s.z)), p = at(s.x * out, -0.06), q = at(s.x * out, 0.94), tilt = Math.atan2(q.y - p.y, q.x - p.x);
      for (const [tone, size] of this.flat || !front ? [[dark, 1]] as const : [[dark, 1], [mixColor(BODY.hat, '#ffffff', 0.25), 0.55]] as const) {
        c.fillStyle = tone;
        c.beginPath();
        c.ellipse(p.x, p.y, 0.058 * size, (0.028 + 0.028 * Math.abs(s.z)) * size, tilt, 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  /** The bill of a cap, at the front or the back of the head. */
  private bill(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, R: number, front: boolean): void {
    const s = spot(BODY.hatStyle === 'cap' ? 0 : Math.PI);
    if (s.z > 0 !== front) return;
    // Seen level with the eyes it is a thin crescent, long from the side and curved from the front.
    const turn = BODY.hatStyle === 'cap' ? 0 : Math.PI, l = spot(turn - 0.85).x, r = spot(turn + 0.85).x;
    const shape = [[l * 0.98, 0.46], [l * 1.3, 0.38], [s.x * 1.75, 0.2], [r * 1.3, 0.38], [r * 0.98, 0.46], [s.x, 0.4 + 0.12 * Math.abs(s.z)]].map(([x, y]) => at(x, y));
    const tone = this.flat || mixColor(BODY.hat, SHADE, 0.35);
    c.fillStyle = c.strokeStyle = tone;
    c.lineWidth = R * 0.16;
    c.beginPath();
    c.moveTo(shape[0].x, shape[0].y);
    c.bezierCurveTo(shape[1].x, shape[1].y, shape[2].x, shape[2].y, shape[2].x, shape[2].y);
    c.bezierCurveTo(shape[2].x, shape[2].y, shape[3].x, shape[3].y, shape[4].x, shape[4].y);
    c.quadraticCurveTo(shape[5].x, shape[5].y, shape[0].x, shape[0].y);
    c.fill();
    c.stroke();
  }

    private ears(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, front: boolean): void {
    for (const turn of [-1.35, 1.35]) {
      const s = spot(turn);
      if (s.z > -0.3 !== front) continue;
      const x = s.x * 0.62, w = 0.16 + 0.17 * Math.min(1, Math.abs(st(s)));
      const tri = (tone: string, k: number) => {
        c.fillStyle = tone;
        c.beginPath();
        for (const [dx, y] of [[-w * k, 0.78], [s.x * 0.12, 0.8 + 0.68 * k], [w * k, 0.78]]) { const p = at(x + dx, y); c.lineTo(p.x, p.y); }
        c.fill();
      };
      tri(this.flat || mixColor(BODY.hat, SHADE, front ? 0 : 0.3), 1);
      if (!this.flat && spot(0).z > -0.2) tri('#ff9ab0', 0.55);
    }
    function st(s: { x: number; z: number }): number { return 1 - 0.5 * Math.abs(s.z); }
  }

  /** The points of a crown on one side of the head. */
  private points(c: Ctx, tone: string, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, front: boolean): void {
    const N = 7;
    for (let i = 0; i < N; i++) {
      const a = spot((i / N) * Math.PI * 2), m = spot(((i + 0.5) / N) * Math.PI * 2), b = spot(((i + 1) / N) * Math.PI * 2);
      if (m.z > 0 !== front) continue;
      c.fillStyle = tone;
      c.beginPath();
      for (const [x, y] of [[a.x * 0.8, 0.58], [a.x * 0.84, 0.86], [m.x * 0.92, 1.22], [b.x * 0.84, 0.86], [b.x * 0.8, 0.58]]) { const p = at(x, y); c.lineTo(p.x, p.y); }
      c.fill();
    }
  }

  /** Glasses sit on the front of the ball, so they slide round with the eyes. */
  private specs(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }): void {
    const dark = BODY.face === 'shades', tone = dark ? '#161824' : '#2a2438';
    const up = at(0, 1), m = at(0, 0), tilt = Math.atan2(up.y - m.y, up.x - m.x);
    c.strokeStyle = tone;
    c.lineWidth = 0.011;
    for (const turn of [-1.3, 1.3]) { // the arms, back to the ears
      const e = spot(turn), f = spot(turn * 0.62);
      if (e.z < 0) continue;
      const a = at(e.x * 0.96, 0), b = at(f.x * 0.95, 0);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    const l = spot(-0.2), r = spot(0.2);
    if (l.z > 0 && r.z > 0) {
      const a = at(l.x * 0.97, 0), b = at(r.x * 0.97, 0);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    for (const turn of [-0.45, 0.45]) {
      const e = spot(turn);
      if (e.z < 0.02) continue;
      const p = at(e.x * 0.95, -0.04), w = 0.046 * Math.min(1, e.z + 0.12);
      c.beginPath();
      c.ellipse(p.x, p.y, dark ? 0.036 : 0.044, w, tilt, 0, 7);
      if (dark) {
        c.fillStyle = tone;
        c.fill();
        const g = at(e.x * 0.95 - 0.08 * e.z, 0.04);
        c.fillStyle = '#ffffff66';
        c.beginPath();
        c.ellipse(g.x, g.y, 0.009, w * 0.4, tilt, 0, 7);
        c.fill();
      } else {
        c.fillStyle = '#ffffff30';
        c.fill();
        c.stroke();
      }
    }
  }

  /** Lets the loose hair, and the ends of a headband, swing. */
  private swingHair(j: Joints, twist: number, dt: number): void {
    const hair: Hair = HAIR[BODY.hairStyle];
    if (hair.ropes !== this.hairRopes || this.wearing !== this.hatWas) {
      this.hairRopes = hair.ropes;
      this.hatWas = this.wearing;
      this.all = [...(hair.ropes ?? []), ...(this.wearing === 'ninja' ? KNOT : [])];
    }
    const ct = Math.cos(twist), st = Math.sin(twist), len = Math.hypot(j.head.x - j.neck.x, j.head.y - j.neck.y) || 1;
    const up = { x: (j.head.x - j.neck.x) / len, y: (j.head.y - j.neck.y) / len }, across = { x: up.y, y: -up.x };
    const roof = this.wearing === 'beanie' || this.wearing === 'cap' || this.wearing === 'back';
    this.ropes.swing(this.all, { at: { ...j.head, z: 0 }, up, r: HEAD }, ({ at: [turn, high] }) => {
      const h = roof ? Math.min(high, 0.12) : high; // comes out from under a hat
      const flat = Math.cos(h), x = (ct * Math.cos(turn) + st * Math.sin(turn)) * flat, z = (-st * Math.cos(turn) + ct * Math.sin(turn)) * flat, y = Math.sin(h);
      const out: Vec3 = { x: across.x * x + up.x * y * 0.5, y: across.y * x + up.y * y * 0.5, z };
      return { at: { ...off(off(j.head, up, y * HEAD), across, x * HEAD), z: z * HEAD }, out };
    }, dt);
    // Everything that stands off the head wobbles a little as it is thrown about.
    const was = this.headWas;
    this.headWas = { x: j.head.x, y: j.head.y };
    if (!was || !dt || Math.hypot(j.head.x - was.x, j.head.y - was.y) > 0.9) return void (this.sway = { x: 0, y: 0, vx: 0, vy: 0, hx: 0, hy: 0 });
    const s = this.sway, h = Math.min(dt, 0.033), hx = (j.head.x - was.x) / dt, hy = (j.head.y - was.y) / dt;
    s.vx -= (hx - s.hx) * 0.07; s.vy -= (hy - s.hy) * 0.07;
    s.hx = hx; s.hy = hy;
    for (let i = 0; i < 4; i++) {
      s.vx += (-s.x * 420 - s.vx * 13) * (h / 4); s.vy += (-s.y * 420 - s.vy * 13) * (h / 4);
      s.x += s.vx * (h / 4); s.y += s.vy * (h / 4);
    }
    const far = Math.hypot(s.x, s.y);
    if (far > 0.045) { s.x *= 0.045 / far; s.y *= 0.045 / far; }
  }
  private headWas: Vec | null = null;
  private sway = { x: 0, y: 0, vx: 0, vy: 0, hx: 0, hy: 0 };
  private all: Rope[] = [];
  private hairRopes: Rope[] | undefined;
  private hatWas = '';

  /** Strands behind the head's middle, or in front of it, link by link. */
  private strands(c: Ctx, front: boolean): void {
    const shine = mixColor(BODY.hair, '#9fb8e8', 0.22), near = (a: Vec3, b: Vec3) => a.z + b.z > 0.004 === front;
    const tone = (rope: Rope, z: number) => this.flat || mixColor(rope.cloth ? BODY.hat : BODY.hair, SHADE, Math.max(0, Math.min(0.24, 0.12 - z * 1.3)));
    this.ropes.each((rope, run, beside) => {
      const w = rope.width;
      // Hair of one sheet closes up between its strands.
      if (beside) for (let i = 1; i < Math.min(run.length, beside.length); i++) {
        const a = beside[i - 1], b = run[i - 1], d = run[i], e = beside[i];
        if (!near({ x: 0, y: 0, z: (a.z + b.z) / 2 }, { x: 0, y: 0, z: (d.z + e.z) / 2 }) || Math.hypot(d.x - e.x, d.y - e.y, d.z - e.z) > 0.2) continue;
        c.fillStyle = tone(rope, (a.z + b.z + d.z + e.z) / 4);
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.lineTo(d.x, d.y);
        c.lineTo(e.x, e.y);
        c.fill();
      }
      for (let i = 1; i < run.length; i++) if (near(run[i - 1], run[i])) limb(c, tone(rope, run[i].z), run[i - 1], run[i], w[i - 1], w[i]);
      if (this.flat || rope.cloth) return;
      for (let i = 2; i < run.length - 1; i++) {
        const z = (run[i - 1].z + run[i].z) / 2, seen = rope.bead ? 1 : Math.min(1, Math.max(0, z / 0.07));
        if (!seen || !near(run[i - 1], run[i])) continue;
        c.globalAlpha = seen;
        limb(c, shine, off(run[i - 1], SUN, w[i] * 0.36), off(run[i], SUN, w[i] * 0.36), w[i] * 0.2, w[i] * 0.16);
        c.globalAlpha = 1;
      }
      const top = rope.at[1] > 0.3, bead = run[top ? 0 : run.length - 2];
      if (rope.bead && near(bead, bead)) dot(c, BODY.hat, bead, Math.min(0.038, top ? 0.038 : w[run.length - 2] * 0.95));
    });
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
