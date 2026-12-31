import type { Joints, Vec } from '../sim/body';
import { HAIR, KNOT, Ropes, type Hair, type Line, type Place, type Rope, type Vec3 } from './hair';
import { Back, type Trunk } from './back';
import { dot, ease01, glyph, hull, lerp, limb, off, SHADE, smooth, SUN, type Ctx } from './brush';
import { drawHat, hatOf } from './hats';
import { drawLocks } from './locks';
import { BODY, mixColor } from './palette';
import { drawPrint, ground, type Tube } from './prints';


const HEAD = 0.145;
const SKIRTS = ['skirt', 'tutu', 'grass', 'kilt'];
/** What leaves the shins to be seen. */
const SHORT = ['shorts', 'board', 'mini', ...SKIRTS];
const BARE = ['bare', 'slides', 'fins', 'wraps'];
const FRONT_SLEEVES = ['gi', 'shirt', 'suit', 'leo', 'puffer', 'sweater', 'onesie', 'jersey'];
const SPECS = ['glasses', 'shades', 'round', 'heartglasses', 'starglasses', 'goggles', 'patch'];
/** Trunks: height, half the depth from the side and half the width from the front, from hips to neck. */
const SHAPES = {
  curvy: { rows: [[-0.09, 0.1, 0.128], [0.04, 0.125, 0.158], [0.2, 0.09, 0.104], [0.36, 0.132, 0.156], [0.47, 0.096, 0.158], [0.53, 0.046, 0.082]], hips: 1.1, shoulders: 0.95, arms: 0.93, neck: 0.92, jaw: 0 },
  even: { rows: [[-0.09, 0.09, 0.11], [0.04, 0.115, 0.145], [0.2, 0.096, 0.115], [0.36, 0.126, 0.165], [0.47, 0.1, 0.17], [0.53, 0.05, 0.09]], hips: 1, shoulders: 1, arms: 1, neck: 1, jaw: 0 },
  broad: { rows: [[-0.09, 0.09, 0.106], [0.04, 0.104, 0.13], [0.2, 0.104, 0.134], [0.36, 0.142, 0.196], [0.47, 0.118, 0.208], [0.54, 0.064, 0.118]], hips: 0.94, shoulders: 1.2, arms: 1.16, neck: 1.28, jaw: 1 },
};

/**
 * Draws the jumper. The body is a rounded solid with a light front and a red back, so its colours
 * slide round as it twists. Works for any set of joints, posed or floppy.
 */
export class Figure {
  private ropes = new Ropes();
  private back = new Back();
  private flat = ''; // one colour for everything: the light round the edge
  private clock = 1;
  mood = 0; // -1 worried .. 1 beaming
  dazed = false; // crossed-out eyes and a round mouth
  bare = false; // whatever was on the head has come off

  private get wearing(): string {
    return this.bare ? 'none' : BODY.hatStyle;
  }

  /** Can what's on the head fly off? A tied band and a hood stay. */
  get loose(): boolean {
    return !['none', 'band', 'ninja'].includes(BODY.hatStyle) && !hatOf(BODY.hatStyle)?.cowl;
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
    this.back.swing(j, this.trunk(j, twist), dt);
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

  /** Which way the trunk lies. */
  private trunk(j: Joints, twist: number): Trunk {
    const dx = j.neck.x - j.pelvis.x, dy = j.neck.y - j.pelvis.y, len = Math.hypot(dx, dy) || 1, up = { x: dx / len, y: dy / len };
    return { up, across: { x: up.y, y: -up.x }, ct: Math.cos(twist), st: Math.sin(twist), k: Math.min(1, Math.max(0.3, len / 0.5)) };
  }

  private body(c: Ctx, j: Joints, twist: number): void {
    const ct = (this.ct = Math.cos(twist)), st = (this.st = Math.sin(twist));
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
        { arm: true, z: arm, front: ease01((arm + 0.08) / 0.07), draw: () => (this.phase = s === 'L' ? 0.6 : 1.7, this.arm(c, j, s, shoulder(s), ease01(-arm / 0.17))) },
        { arm: false, z: leg, front: ease01((leg + 0.125) / 0.03), draw: () => (this.phase = s === 'L' ? 1.1 : 0.2, this.leg(c, j, s, hip(s), ease01((-leg - 0.01) / 0.1))) },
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

    const trunkNow = this.trunk(j, twist), hooded = BODY.top === 'hoodie', cowl = hatOf(this.wearing)?.cowl;
    this.back.draw(c, false, j, trunkNow, this.flat, this.clock);
    if (!cowl) drawLocks(c, this.ropes, false, this.flat);
    if (hooded && chestToUs > 0) this.hood(c, j, up, across, ct, st);
    show(true, false);
    show(false, false);
    this.torso(c, j, up, across, ct, st);
    if (hooded && chestToUs <= 0) this.hood(c, j, up, across, ct, st);
    show(false, true);
    this.skirt(c, j, hip, up, across, st);
    this.back.draw(c, true, j, trunkNow, this.flat, this.clock);
    this.head(c, j, ct, st);
    if (!cowl) drawLocks(c, this.ropes, true, this.flat);
    show(true, true);
  }

  /** A run of tapered pieces as one rounded form: all of it in shade first, then all of it lit from the sun's side. */
  private form(c: Ctx, dye: string, run: [Vec, number][], depth = 0.24, print = 'plain'): void {
    const color = ground(print) ?? dye;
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
    if (print === 'plain') return;
    let v = 0;
    for (let i = 1; i < run.length; i++) { // the pattern lies along the limb and goes round it
      const [a, ra] = run[i - 1], [b, rb] = run[i], d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 0.02) continue;
      const at = v, last = i === run.length - 1, along = { x: (b.x - a.x) / d, y: (b.y - a.y) / d }, v0 = i === 1 ? v - ra * 0.7 : v;
      /** Rounded off where the first piece starts and the last one ends. */
      const wide = (q: number) => (q < at ? Math.sqrt(Math.max(0, ra * ra - (at - q) ** 2)) : q > at + d ? Math.sqrt(Math.max(0, rb * rb - (q - at - d) ** 2)) : ra + ((rb - ra) * (q - at)) / d) * k * 0.96;
      drawPrint(c, print, BODY.stripe, { from: off(a, along, v0 - at), along, v0, v1: v + d + (last ? rb * 0.7 : 0), wide, ct: -this.ct, st: this.st, phase: this.phase, hem: last });
      v += d;
    }
  }
  private ct = 1;
  private st = 0;
  private phase = 0; // so that both sleeves are not the same

  private leg(c: Ctx, j: Joints, s: 'L' | 'R', hip: Vec, far: number): void {
    const knee = j[`knee${s}`], ankle = j[`ankle${s}`], toe = j[`toe${s}`];
    const { feet, bottoms, legsPrint } = BODY, open = BARE.includes(feet);
    const skin = mixColor(BODY.skin, BODY.skinFar, far), shoe = open ? skin : mixColor(BODY.shoe, BODY.shoeFar, far), real = mixColor(BODY.shoe, BODY.shoeFar, far);
    const trim = mixColor(BODY.stripe, SHADE, far * 0.4), covered = !SHORT.includes(bottoms);
    this.form(c, skin, [[lerp(hip, knee, 0.13), 0.09], [lerp(hip, knee, 0.55), 0.078], [knee, 0.056], [lerp(knee, ankle, 0.32), 0.065], [ankle, 0.037]]);
    // Sock, shoe and a coloured sole on the side away from the shin.
    const foot = { x: toe.x - ankle.x, y: toe.y - ankle.y }, d = Math.hypot(foot.x, foot.y) || 1;
    let sole = { x: -foot.y / d, y: foot.x / d };
    if (sole.x * (knee.x - ankle.x) + sole.y * (knee.y - ankle.y) > 0) sole = { x: -sole.x, y: -sole.y };
    const seen = Math.min(1, d / 0.12); // pointing at us there is no sole to see, so it can change sides unnoticed
    sole = { x: sole.x * seen, y: sole.y * seen };
    const heel = off(off(ankle, foot, -0.22), sole, 0.012), tip = off(toe, sole, -0.004), fat = feet === 'moon' ? 1.45 : feet === 'slippers' ? 1.25 : 1;
    const shin = (t: number) => lerp(knee, ankle, t);
    if (feet !== 'bare' && !this.flat) {
      if (!open || feet === 'slides') limb(c, trim, off(heel, sole, 0.018 * fat), off(tip, sole, 0.014 * fat), 0.044 * fat, 0.036 * fat);
      if (feet === 'shoes' && !covered) limb(c, mixColor(BODY.front, BODY.frontFar, far), shin(0.8), ankle, 0.045, 0.045);
    }
    if (feet === 'socks' && !covered) {
      const white = mixColor('#f7f3ea', SHADE, far * 0.35);
      this.form(c, white, [[shin(0.3), 0.068], [shin(0.6), 0.055], [ankle, 0.044]], 0.14);
      if (!this.flat) for (const t of [0.3, 0.42]) this.ring(c, trim, knee, ankle, t, 0.066, 0.02);
    }
    if (feet === 'skates') { // under the sole, with room for the wheels
      const base = off(heel, sole, 0.055), nose = off(tip, sole, 0.055);
      limb(c, this.flat || mixColor('#5d6478', SHADE, far * 0.4), base, nose, 0.016, 0.016);
      for (const t of [0.08, 0.36, 0.7, 1]) { const w = off(lerp(base, nose, t), sole, 0.022); dot(c, this.flat || trim, w, 0.027); if (!this.flat) dot(c, '#fff3d6', w, 0.01); }
    }
    this.form(c, shoe, [[off(ankle, foot, -0.05), 0.05 * fat], [heel, 0.046 * fat]], 0.16);
    this.form(c, shoe, [[off(ankle, foot, 0.05), 0.054 * fat], [lerp(ankle, toe, 0.6), 0.046 * fat], [tip, 0.036 * (fat > 1 ? 1.5 : 1)]], 0.16);
    const way = { x: foot.x / d, y: foot.y / d }, top = { x: -sole.x, y: -sole.y };
    if (feet === 'slides' && !this.flat) limb(c, real, off(lerp(ankle, toe, 0.55), top, 0.012), off(lerp(ankle, toe, 0.8), top, 0.006), 0.05, 0.044);
    if (feet === 'wraps' && !this.flat) for (const t of [0.3, 0.55, 0.8]) limb(c, real, off(lerp(ankle, toe, t), sole, 0.04), off(lerp(ankle, toe, t - 0.12), top, 0.05), 0.011, 0.011);
    if (feet === 'fins') {
      const root = lerp(ankle, toe, 0.7), end = off(off(toe, way, 0.24 * seen), sole, 0.03);
      this.form(c, real, [[root, 0.045], [off(toe, way, 0.08), 0.052], [end, 0.05]], 0.2);
      if (!this.flat) limb(c, trim, toe, off(end, way, -0.02), 0.012, 0.01);
    }
    if (feet === 'slippers') { // two ears and a nose
      for (const [t, lean] of [[0.42, -0.35], [0.6, 0.1]]) { const a = off(lerp(ankle, toe, t), top, 0.05), b = off(off(a, top, 0.085), way, lean * 0.09); this.form(c, real, [[a, 0.022], [b, 0.017]], 0.16); if (!this.flat) limb(c, '#ffb3c6', lerp(a, b, 0.2), lerp(a, b, 0.9), 0.01, 0.007); }
      if (!this.flat) dot(c, '#ff7f9f', off(tip, way, 0.04), 0.014);
    }
    const cloth = mixColor(BODY.legs, BODY.legsFar, far), waist = lerp(hip, knee, 0.13), thigh = (t: number) => lerp(hip, knee, t); // under the belt while the leg hangs
    const wear = (run: [Vec, number][]) => this.form(c, cloth, run, 0.24, legsPrint), dark = mixColor(cloth, SHADE, 0.35);
    if (bottoms === 'loose') wear([[waist, 0.108], [knee, 0.092], [shin(0.82), 0.1]]); // wide at the ankle
    else if (bottoms === 'flares') wear([[waist, 0.104], [thigh(0.6), 0.084], [knee, 0.066], [shin(0.45), 0.07], [shin(0.84), 0.096]]);
    else if (bottoms === 'baggy') {
      wear([[waist, 0.112], [knee, 0.1], [shin(0.5), 0.1], [shin(0.8), 0.08]]);
      if (!this.flat) this.ring(c, dark, knee, ankle, 0.88, 0.056, 0.036);
    } else if (bottoms === 'joggers' || bottoms === 'cargo') {
      wear([[waist, 0.108], [thigh(0.6), 0.1], [knee, 0.084], [shin(0.35), 0.082], [shin(0.8), 0.058]]);
      if (!this.flat) {
        this.ring(c, dark, knee, ankle, 0.84, 0.052, 0.034);
        if (bottoms === 'joggers') legsPrint === 'plain' && this.seam(c, trim, hip, knee, ankle);
        else { limb(c, dark, thigh(0.56), thigh(0.72), 0.05, 0.05); limb(c, mixColor(cloth, '#ffffff', 0.12), thigh(0.58), thigh(0.72), 0.04, 0.04); this.ring(c, dark, hip, knee, 0.52, 0.042, 0.014); }
      }
    } else if (bottoms === 'jeans') {
      wear([[waist, 0.106], [thigh(0.6), 0.092], [knee, 0.075], [shin(0.4), 0.076], [shin(0.88), 0.062]]);
      if (!this.flat) {
        this.seam(c, mixColor(cloth, '#ffd9a0', 0.4), hip, knee, ankle, 0.008);
        for (const [t, w] of [[0.62, 0.03], [0.9, 0.042], [0.99, 0.036]]) { this.ring(c, mixColor('#ffffff', cloth, 0.2), hip, knee, t, w + 0.008, 0.026); this.ring(c, skin, hip, knee, t, w, 0.014); } // worn through
        this.ring(c, mixColor(cloth, '#ffffff', 0.4), knee, ankle, 0.92, 0.058, 0.026);
      }
    } else if (bottoms === 'tights') wear([[waist, 0.1], [thigh(0.55), 0.083], [knee, 0.061], [shin(0.32), 0.07], [shin(0.86), 0.044]]);
    else if (bottoms === 'board') {
      wear([[waist, 0.108], [thigh(0.6), 0.108], [thigh(0.93), 0.1]]);
      if (!this.flat) this.ring(c, trim, hip, knee, 1.02, 0.09, 0.016);
    } else if (bottoms === 'mini') {
      wear([[waist, 0.104], [thigh(0.3), 0.098]]);
      if (!this.flat) this.ring(c, trim, hip, knee, 0.46, 0.082, 0.012);
    } else if (SKIRTS.includes(bottoms)) this.form(c, dark, [[waist, 0.1], [thigh(0.34), 0.088]]); // under it
    else {
      wear([[waist, 0.107], [thigh(0.5), 0.102]]);
      if (!this.flat) this.ring(c, mixColor(BODY.stripe, BODY.legsFar, 0.15 + far * 0.6), hip, knee, 0.67, 0.068, 0.018);
    }
    // Anything tall goes over whatever is on the leg.
    if (feet === 'high') {
      this.form(c, shoe, [[shin(0.72), 0.053], [ankle, 0.053]], 0.16);
      if (!this.flat) this.ring(c, trim, knee, ankle, 0.72, 0.052, 0.018);
    }
    if (feet === 'boots' || feet === 'western' || feet === 'skates' || feet === 'moon') {
      const from = { boots: 0.5, western: 0.36, skates: 0.6, moon: 0.45 }[feet], r = feet === 'moon' ? 0.088 : 0.062;
      this.form(c, shoe, [[shin(from), r + (feet === 'western' ? 0.014 : 0)], [shin(0.8), r], [ankle, r]], 0.18);
      if (!this.flat) {
        this.ring(c, trim, knee, ankle, from, r * 1.02, feet === 'moon' ? 0.034 : 0.02);
        if (feet === 'boots' || feet === 'skates') for (const t of [0.66, 0.78, 0.9]) this.ring(c, mixColor(shoe, '#ffffff', 0.55), knee, ankle, t, 0.03, 0.009);
        if (feet === 'western') { c.fillStyle = trim; glyph(c, 'star', shin(0.62).x, shin(0.62).y, 0.03, Math.PI); }
        if (feet === 'moon') this.ring(c, trim, knee, ankle, 0.78, r * 0.98, 0.022);
      }
    }
    if (feet === 'wings') { // small ones, at the heel
      const a = off(shin(0.86), way, -0.03), flap = 0.06 * Math.sin(this.clock * 12);
      for (const [o, u, r] of [[-0.15, 0.13 + flap, 0.026], [-0.16, 0.07 + flap * 0.6, 0.022], [-0.13, 0.02, 0.018]]) limb(c, this.flat || mixColor('#ffffff', SHADE, 0.06 + far * 0.25), a, off(off(a, way, o), top, u), 0.02, r);
    }
  }

  /** What hangs round both legs at once, stretched between them. */
  private skirt(c: Ctx, j: Joints, hip: (s: 'L' | 'R') => Vec, up: Vec, across: Vec, st: number): void {
    const { bottoms, legsPrint } = BODY;
    if (!SKIRTS.includes(bottoms)) return;
    const half = 0.1 + 0.035 * Math.abs(st), at = (x: number, h: number) => off(off(j.pelvis, up, h), across, x);
    const long = { skirt: 0.62, tutu: 0.3, grass: 0.86, kilt: 0.86 }[bottoms]!, flare = { skirt: 0.12, tutu: 0.05, grass: 0.1, kilt: 0.1 }[bottoms]!;
    const hems = (['L', 'R'] as const).flatMap((s) => {
      const h = hip(s), k = j[`knee${s}`], d = Math.hypot(k.x - h.x, k.y - h.y) || 1, n = { x: -(k.y - h.y) / d, y: (k.x - h.x) / d }, p = lerp(h, k, long);
      return [off(p, n, flare + 0.05), off(p, n, -flare - 0.05)];
    });
    const color = this.flat || BODY.legs, waist = [at(-half, 0.09), at(half, 0.09)];
    const edge = hull([...waist, at(-half - 0.03, -0.02), at(half + 0.03, -0.02), ...hems]);
    if (bottoms === 'tutu') { // stiff layers of net, standing out from the hips
      const lie = Math.atan2(across.y, across.x);
      for (const [h, r, w] of [[-0.05, 0.25, 0.4], [-0.02, 0.31, 0.15], [0.02, 0.27, 0.55]]) {
        const m = at(0, h);
        c.globalAlpha = this.flat ? 1 : 0.94;
        c.fillStyle = this.flat || mixColor(BODY.legs, w < 0.2 ? SHADE : '#ffffff', w < 0.2 ? 0.12 : w * 0.6);
        c.beginPath();
        for (let i = 0; i <= 44; i++) { const a = (i / 44) * Math.PI * 2, q = r * (1 + 0.05 * (i % 2)), x = Math.cos(a) * q, y = Math.sin(a) * 0.075, x2 = Math.cos(lie), y2 = Math.sin(lie); c.lineTo(m.x + x * x2 - y * y2, m.y + x * y2 + y * x2); }
        c.fill();
      }
      c.globalAlpha = 1;
      return;
    }
    smooth(c, edge.flatMap((p) => [p, p]));
    c.fillStyle = this.flat || mixColor(color, SHADE, bottoms === 'grass' ? 0.36 : 0.2);
    c.fill();
    if (this.flat) return;
    c.save();
    c.clip();
    // Pleats, or blades, fanning out from the waist to the hem.
    const n = bottoms === 'grass' ? 18 : 9, mid = lerp(lerp(hems[0], hems[1], 0.5), lerp(hems[2], hems[3], 0.5), 0.5), down = { x: mid.x - j.pelvis.x, y: mid.y - j.pelvis.y };
    const l = Math.hypot(down.x, down.y) || 1, side = { x: -down.y / l, y: down.x / l }, wide = Math.max(...edge.map((p) => Math.abs((p.x - mid.x) * side.x + (p.y - mid.y) * side.y)));
    const from = at(0, 0.09);
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * 2 - 1;
      c.fillStyle = bottoms === 'grass' ? [BODY.legs, mixColor(BODY.legs, '#ffffff', 0.25), mixColor(BODY.legs, SHADE, 0.16)][i % 3] : BODY.legs;
      c.beginPath();
      for (const [q, w, t] of [[u, -0.42, 0], [u, 0.42, 0], [u, 0.8, 1.35], [u, -0.8, 1.35]]) {
        const spread = t ? wide : half, x = (q + w / n) * spread * (t ? 1.05 : 1);
        c.lineTo(from.x + down.x * t + side.x * x, from.y + down.y * t + side.y * x);
      }
      c.fill();
    }
    drawPrint(c, legsPrint, BODY.stripe, { from, along: { x: down.x / l, y: down.y / l }, v0: 0, v1: l * 1.2 + 0.09, wide: (v) => half + (wide - half) * Math.min(1, v / (l + 0.09)), ct: -this.ct, st, hem: true });
    c.restore();
    limb(c, BODY.stripe, at(-half * 0.96, 0.085), at(half * 0.96, 0.085), 0.016, 0.016);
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
  private seam(c: Ctx, color: string, hip: Vec, knee: Vec, ankle: Vec, wide = 0.02): void {
    const low = lerp(knee, ankle, 0.74), top = lerp(hip, knee, 0.2);
    c.strokeStyle = color;
    c.lineWidth = wide;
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
    const up = (t: number) => lerp(shoulder, elbow, t), fore = (t: number) => lerp(elbow, hand, t), light = (q: string) => mixColor(q, SHADE, far * 0.35);
    const glove = hands === 'gloves' || hands === 'paws' ? trim : skin;
    this.form(c, glove, [[off(hand, dir, 0.012), 0.036], [off(hand, dir, 0.062), 0.029]]);
    if (hands === 'gloves') this.form(c, trim, [[fore(0.8), 0.038], [hand, 0.036]]);
    if (hands === 'warmers') this.form(c, trim, [[fore(0.12), 0.052], [hand, 0.038]]);
    if (hands === 'wraps') {
      const tape = light('#fbf4e4');
      this.form(c, tape, [[fore(0.5), 0.045], [hand, 0.036], [off(hand, dir, 0.02), 0.037]], 0.14);
      if (!this.flat) for (const t of [0.6, 0.76, 0.92]) this.ring(c, mixColor(tape, SHADE, 0.25), elbow, hand, t, 0.036, 0.008);
    }
    const front = mixColor(BODY.front, BODY.frontFar, far), back = mixColor(BODY.back, BODY.backFar, far), { print } = BODY;
    const sleeve = FRONT_SLEEVES.includes(top) ? front : back, cuff = mixColor(sleeve, SHADE, 0.3);
    const wear = (run: [Vec, number][], color = sleeve) => this.form(c, color, run, 0.24, print);
    if (top === 'tee' || top === 'jersey' || top === 'crop') wear([[shoulder, 0.072], [up(0.62), 0.071]]);
    if (top === 'jersey' && !this.flat) this.ring(c, trim, shoulder, elbow, 0.72, 0.066, 0.016);
    if (top === 'shirt') { wear([[shoulder, 0.076], [up(0.74), 0.08]]); if (!this.flat) this.ring(c, cuff, shoulder, elbow, 0.86, 0.07, 0.012); }
    if (top === 'long' || top === 'leo') wear([[shoulder, 0.066], [elbow, 0.05], [fore(0.86), 0.04]]);
    if (top === 'suit') { wear([[shoulder, 0.074], [elbow, 0.058], [fore(0.84), 0.05]]); if (!this.flat) limb(c, light('#ffffff'), fore(0.88), fore(0.95), 0.04, 0.038); }
    if (top === 'gi') wear([[shoulder, 0.075], [elbow, 0.07], [fore(0.45), 0.078]]);
    if (top === 'puffer') { // stuffed, in rolls
      for (const [p, q, r] of [[shoulder, up(0.3), 0.088], [up(0.42), up(0.72), 0.086], [up(0.86), fore(0.12), 0.08], [fore(0.28), fore(0.5), 0.074], [fore(0.62), fore(0.8), 0.066]] as [Vec, Vec, number][]) wear([[p, r], [q, r]]);
    }
    if (top === 'hoodie' || top === 'varsity' || top === 'sweater' || top === 'onesie') {
      wear([[shoulder, 0.076], [elbow, 0.064], [fore(0.78), 0.056]]);
      if (!this.flat) this.ring(c, top === 'varsity' ? trim : cuff, elbow, hand, 0.86, 0.045, 0.03);
    }
    const bareArm = ['tank', 'tee', 'jersey', 'crop', 'sport', 'vest', 'overalls', 'shirt', 'bare'].includes(top);
    if (hands === 'bands' && !this.flat && bareArm) limb(c, trim, fore(0.74), fore(0.87), 0.041 * BODY.build, 0.039 * BODY.build);
    if (hands === 'boxing') {
      this.form(c, trim, [[fore(0.72), 0.05], [hand, 0.058], [off(hand, dir, 0.045), 0.082]]);
      if (!this.flat) this.ring(c, light('#fff3d6'), elbow, hand, 0.8, 0.052, 0.024);
    }
    if (hands === 'paws') {
      this.form(c, trim, [[fore(0.84), 0.05], [off(hand, dir, 0.035), 0.066]]);
      if (!this.flat) { const p = off(hand, dir, 0.05), n = { x: -dir.y, y: dir.x }; dot(c, '#ffb3c6', off(p, dir, -0.014), 0.026); for (const t of [-0.034, 0, 0.034]) dot(c, '#ffb3c6', off(off(p, dir, 0.024 - Math.abs(t) * 0.3), n, t), 0.012); }
    }
    if (hands === 'pompoms') {
      const p = off(hand, dir, 0.07);
      for (let i = 0; i < 14; i++) { const a = i * 2.4, q = { x: p.x + Math.cos(a) * 0.066, y: p.y + Math.sin(a) * 0.066 }; limb(c, this.flat || [trim, mixColor(trim, '#ffffff', 0.4), mixColor(trim, SHADE, 0.2)][i % 3], p, q, 0.035, 0.03); }
    }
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
    /** The trunk as a tube of cloth between two heights, measured down from the shoulders. */
    const heights = SHAPES[BODY.shape].rows.map(([h]) => h);
    const cloth = (low: number, high: number): Tube => ({
      from: off(j.pelvis, up, high * k), along: { x: -up.x, y: -up.y }, v0: 0, v1: (high - low) * k, ct: -ct, st, phase: 0.35, deep: 0.8, hem: low > 0,
      wide: (v) => {
        const h = high - v / k;
        let i = 1;
        while (i < n - 1 && heights[i] < h) i++;
        const f = Math.max(0, Math.min(1, (h - heights[i - 1]) / (heights[i] - heights[i - 1])));
        return rows[i - 1].half + (rows[i].half - rows[i - 1].half) * f;
      },
    });
    const { top, print } = BODY, dyed = ground(print), skinny = top === 'bare', hide = top === 'shirt' ? BODY.front : '';
    half(skinny ? BODY.skin : dyed ?? BODY.front, toFront);
    half(skinny ? BODY.skin : dyed ? dyed : top === 'leo' || top === 'suit' || top === 'onesie' || top === 'shirt' ? BODY.front : BODY.back, -toFront);
    if (!skinny) {
      drawPrint(c, print, BODY.stripe, cloth(0.085, 0.56));
    }
    // A stripe across the chest and a panel down the back, each centred on its own side.
    const mark = (color: string, z: number, x: number, lo: number, hi: number, w: number) => {
      if (z < 0.08) return;
      limb(c, color, off(off(j.pelvis, up, lo * k), across, x), off(off(j.pelvis, up, hi * k), across, x), w * z, w * z);
    };
    /** A spot on the trunk: 0 the breastbone, positive toward the right side. */
    const on = (turn: number, h: number) => ({
      ...off(off(j.pelvis, up, h * k), across, ct * Math.cos(turn) * 0.12 + st * Math.sin(turn) * 0.16), z: -st * Math.cos(turn) + ct * Math.sin(turn),
    });
    const plain = print === 'plain';
    if (plain && ['tank', 'tee', 'long'].includes(top)) mark(BODY.front, st, -ct * 0.11, 0.17, 0.4, 0.028);
    if (plain && top === 'tee') mark(BODY.stripe, -st, ct * 0.11, 0.3, 0.3, 0.062);
    if (top === 'hoodie') { // a pocket and two cords
      for (const t of [-0.35, 0.35]) if (on(t, 0).z > 0.15) limb(c, BODY.stripe, on(t, 0.48), on(t * 0.9, 0.34), 0.01, 0.012);
    }
    /** Follows the front of the body: a line from one spot to another, while both can be seen. */
    const line = (color: string, a: [number, number], b: [number, number], w: number) => {
      const p = on(...a), q = on(...b);
      if (p.z > 0.02 && q.z > 0.02) limb(c, color, p, q, w, w);
    };
    if (plain && (top === 'tank' || top === 'long')) for (const [h, w] of [[0.35, 0.014], [0.305, 0.007]]) for (let i = -4; i < 4; i++) line(BODY.stripe, [i * 0.36, h], [(i + 1) * 0.36, h], w); // round the chest
    const patchOf = (color: string, spots: [number, number][]) => {
      const p = spots.map(([t, h]) => on(t, h));
      if (p.every((q) => q.z < 0)) return;
      c.fillStyle = color;
      c.beginPath();
      for (const q of p) c.lineTo(q.x, q.y);
      c.fill();
    };
    if (top === 'hoodie') patchOf(mixColor(BODY.front, SHADE, 0.14), [[-0.62, 0.1], [-0.4, 0.23], [0.4, 0.23], [0.62, 0.1]]);
    if (top === 'jersey') { // a number on both sides
      for (const [z, x, color] of [[-st, ct * 0.11, BODY.stripe], [st, -ct * 0.11, BODY.stripe]] as const) {
        if (z < 0.12) continue;
        const spot = (a: number, h: number) => off(off(j.pelvis, up, h * k), across, x + a * z);
        for (const [a, b] of [[spot(-0.05, 0.38), spot(-0.05, 0.22)], [spot(0.01, 0.38), spot(0.06, 0.38)], [spot(0.06, 0.38), spot(0.02, 0.22)]]) limb(c, color, a, b, 0.012, 0.012);
      }
    }
    if (top === 'varsity') {
      line(BODY.stripe, [0, 0.52], [0, 0.12], 0.007);
      if (-st > 0.1) for (const h of [0.2, 0.29, 0.38]) dot(c, '#fff3d6', on(0.12, h), 0.012);
      if (on(-0.5, 0).z > 0.1) { c.fillStyle = BODY.stripe; glyph(c, 'star', on(-0.5, 0.4).x, on(-0.5, 0.4).y, 0.042, Math.PI); }
    }
    if (top === 'vest') {
      patchOf(mixColor('#fff6e6', SHADE, 0.04), [[-0.3, 0.56], [-0.2, 0.05], [0.2, 0.05], [0.3, 0.56]]);
      line(mixColor(BODY.front, SHADE, 0.25), [-0.26, 0.54], [-0.2, 0.1], 0.01);
      line(mixColor(BODY.front, SHADE, 0.25), [0.26, 0.54], [0.2, 0.1], 0.01);
    }
    if (hide) { // open down the front
      patchOf(BODY.skin, [[-0.42, 0.56], [-0.2, 0.05], [0.2, 0.05], [0.42, 0.56]]);
      for (const s of [-1, 1]) { line(mixColor(BODY.front, SHADE, 0.2), [s * 0.42, 0.55], [s * 0.2, 0.1], 0.011); line(mixColor(BODY.front, '#ffffff', 0.35), [s * 0.5, 0.53], [s * 0.42, 0.42], 0.024); }
    }
    if (top === 'suit') {
      patchOf('#ffffff', [[-0.36, 0.56], [0, 0.24], [0.36, 0.56]]);
      line(BODY.stripe, [0, 0.49], [0, 0.29], 0.018);
      if (-st > 0.1) { dot(c, BODY.stripe, on(0, 0.5), 0.022); for (const h of [0.14, 0.2]) dot(c, mixColor(BODY.front, SHADE, 0.45), on(0.05, h), 0.011); }
      for (const s of [-1, 1]) line(mixColor(BODY.front, SHADE, 0.32), [s * 0.4, 0.54], [s * 0.04, 0.24], 0.02);
    }
    if (top === 'sweater' || top === 'puffer') {
      const fold = mixColor(BODY.front, SHADE, 0.2);
      const hs = top === 'puffer' ? [0.17, 0.27, 0.37, 0.47] : [0.12];
      for (const h of hs) { const a = off(off(j.pelvis, up, h * k), across, -0.26), b = off(off(j.pelvis, up, h * k), across, 0.26); limb(c, `${top === 'puffer' ? SHADE : fold}${top === 'puffer' ? '55' : ''}`, a, b, top === 'puffer' ? 0.008 : 0.03, top === 'puffer' ? 0.008 : 0.03); }
      limb(c, top === 'puffer' ? mixColor(BODY.back, SHADE, 0.1) : fold, off(off(j.pelvis, up, 0.53 * k), across, -0.12), off(off(j.pelvis, up, 0.53 * k), across, 0.12), 0.032, 0.032);
      if (top === 'puffer') line(BODY.stripe, [0, 0.52], [0, 0.12], 0.008);
    }
    if (top === 'onesie' && -st > 0.05) { // a soft round belly
      const m = on(0, 0.22);
      c.fillStyle = mixColor(BODY.stripe, '#ffffff', 0.12);
      c.beginPath();
      c.ellipse(m.x, m.y, 0.17 * k, 0.12 * Math.min(1, -st * 1.3), Math.atan2(up.y, up.x), 0, 7);
      c.fill();
    }
    if (top === 'leo') { line(BODY.stripe, [-0.75, 0.46], [0.5, 0.14], 0.016); line(BODY.stripe, [-0.6, 0.36], [0.35, 0.1], 0.008); }
    if (top === 'overalls') {
      const bib = BODY.legs, dim = mixColor(bib, SHADE, 0.2);
      patchOf(bib, [[-0.62, 0.05], [-0.52, 0.37], [0.52, 0.37], [0.62, 0.05]]);
      for (const s of [-1, 1]) { line(bib, [s * 0.46, 0.36], [s * 0.6, 0.54], 0.02); const q = on(s * 0.44, 0.35); if (q.z > 0.1) dot(c, '#ffd34f', q, 0.013); const m = on(Math.PI - s * 0.5, 0.53), n = on(Math.PI + s * 0.35, 0.1); if (m.z > 0.02 && n.z > 0.02) limb(c, bib, m, n, 0.02, 0.02); }
      line(dim, [-0.22, 0.27], [0.22, 0.27], 0.007);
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
    if (top === 'crop' || top === 'sport') { // stops short, with skin down to the belt
      const hem = top === 'crop' ? 0.29 : 0.31;
      if (top === 'sport') { // thin straps over bare shoulders
        const l = off(off(j.pelvis, up, 0.42 * k), across, -0.3), r = off(off(j.pelvis, up, 0.42 * k), across, 0.3), a = off(l, up, 0.4), b = off(r, up, 0.4);
        c.fillStyle = BODY.skin;
        c.beginPath();
        for (const p of [l, r, b, a]) c.lineTo(p.x, p.y);
        c.fill();
        for (const t of [-0.55, 0.55, Math.PI - 0.55, Math.PI + 0.55]) if (on(t, 0).z > 0.02) limb(c, Math.abs(t) < 1 ? BODY.front : BODY.back, on(t, 0.41), on(t * (Math.abs(t) < 1 ? 1.1 : 1), 0.56), 0.017, 0.015);
      }
      belt(hem, BODY.stripe);
      belt(hem - 0.022, BODY.skin);
      const navel = on(0, 0.15);
      if (navel.z > 0.3) dot(c, mixColor(BODY.skin, BODY.skinFar, 0.7), navel, 0.007);
    }
    const suited = top === 'leo' || top === 'onesie';
    if (!suited) belt(top === 'gi' ? 0.13 : 0.092, top === 'suit' ? '#23222b' : BODY.stripe);
    belt(0.07, top === 'leo' ? BODY.front : ground(BODY.legsPrint) ?? BODY.legs);
    if (!suited && !SKIRTS.includes(BODY.bottoms)) drawPrint(c, BODY.legsPrint, BODY.stripe, cloth(-0.09, 0.05));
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
    const hair: Hair = HAIR[BODY.hairStyle], hat = this.wearing, shape = hatOf(hat), cowl = !!shape?.cowl, roof = hat === 'beanie' || hat === 'cap' || hat === 'back' || !!shape?.covers;
    /** A spot on the ball: x across and how squarely it faces us. */
    const spot = (turn: number) => ({ x: ct * Math.cos(turn) + st * Math.sin(turn), z: -st * Math.cos(turn) + ct * Math.sin(turn) });
    /** The same with a height, and further out than the ball if asked. */
    const place = ([turn, h]: Place, out = 1) => { const s = spot(turn), r = Math.cos(h) * out; return { ...at(s.x * r, Math.sin(h) * out), z: s.z * Math.cos(h) }; };
    /** How dark something is for being round the back. It changes little by little, so nothing blinks as it goes round. */
    const dim = (z: number) => this.flat || mixColor(BODY.hair, SHADE, Math.max(0, Math.min(0.26, 0.16 - z * 0.4)));
    const jig = (out: number) => { const k = Math.max(0, out - 0.8) * 0.9; return { x: this.sway.x * k, y: this.sway.y * k }; };
    /** Knots, curls and spikes on the side of the head that is nearer or further. */
    const lumps = (front: boolean) => {
      const puffs = (hair.puffs ?? []).filter(([p, out]) => !(roof && p[1] > 0.6 && out > 0.9)).map(([p, out, size]) => {
        const q = place(p, out), s = jig(out + size * 0.4);
        // It swells over the head as it comes round, so a big one never jumps in front of the face.
        return { q: { x: q.x + s.x, y: q.y + s.y }, z: q.z, r: size * R * (front ? ease01(q.z / 0.45) : 1), size };
      }).filter(({ r }) => r > 0);
      const deep = mixColor(BODY.hair, SHADE, 0.24), tone = (z: number, more = 0) => mixColor(BODY.hair, SHADE, more + Math.max(0, Math.min(0.2, 0.06 - z * 0.3)));
      for (const { q, z, r } of puffs) dot(c, this.flat || tone(z, 0.2), q, r);
      if (!this.flat) {
        for (const { q, z, r } of puffs) dot(c, tone(z), off(q, SUN, r * 0.14), r * 0.86);
        if (!hair.sleek && front) for (const { q, r } of puffs) { // each one a curl
          c.strokeStyle = deep;
          c.lineWidth = 0.008;
          c.beginPath();
          c.arc(q.x, q.y, r * 0.46, 0.4, 4.4);
          c.stroke();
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
        const tip = { x: swept.x, y: swept.y + s.y }, n = { x: -(dy / d) * w, y: (dx / d) * w }, m = lerp(base, tip, 0.55);
        c.moveTo(base.x + n.x, base.y + n.y);
        c.quadraticCurveTo(m.x + n.x * 0.75, m.y + n.y * 0.75, tip.x, tip.y);
        c.quadraticCurveTo(m.x - n.x * 0.75, m.y - n.y * 0.75, base.x - n.x, base.y - n.y);
        c.fill();
      }
    };
    if (!cowl) lumps(false);
    this.hatBehind(c, at, spot, R);
    limb(c, this.flat || mixColor(BODY.skin, SHADE, 0.24), off(j.neck, up, -0.02), j.head, 0.052 * SHAPES[BODY.shape].neck, 0.055 * SHAPES[BODY.shape].neck);
    if (this.flat) {
      dot(c, this.flat, j.head, cowl ? R * 1.15 : R);
      if (!cowl) lumps(true);
      return this.hat(c, at, spot, R);
    }

    // A ball of hair with a round-the-front patch of face. The patch runs from one meridian to another,
    // so it slides off the edge as the head turns away and nothing pops in or out.
    const scalp = cowl ? BODY.hat : hair.shaved ? mixColor(BODY.hair, BODY.skin, hair.shaved) : BODY.hair;
    if (cowl) { // a soft hood, a little bigger than the head
      limb(c, mixColor(scalp, SHADE, 0.24), off(j.neck, up, -0.01), off(j.head, up, -0.04), 0.095, 0.12);
      dot(c, mixColor(scalp, SHADE, 0.2), j.head, R * 1.15);
      dot(c, scalp, off(j.head, SUN, R * 0.13), R * 0.98);
    } else {
      dot(c, mixColor(scalp, SHADE, hair.shaved ? 0.12 : 0.22), j.head, R);
      dot(c, scalp, off(j.head, SUN, R * 0.09), R * 0.91);
    }
    const { jaw } = SHAPES[BODY.shape];
    if (jaw && !cowl) for (const turn of [-0.6, 0.6]) { // a squarer chin
      const q = place([turn, -0.72], 0.8), seen = Math.max(0, Math.min(1, (q.z + 0.25) / 0.5));
      if (seen) dot(c, BODY.skin, q, R * 0.4 * seen);
    }
    if (hair.cap !== undefined && !cowl) { // blended down into the short sides
      const t = Math.atan2(up.y, up.x), lift = roof ? 0 : hair.lift ?? 0;
      for (const [low, k] of [[-0.26, 0.3], [-0.12, 0.62], [0, 1]]) {
        const a = Math.acos((hair.cap + low) / 1.02);
        c.fillStyle = mixColor(scalp, BODY.hair, k);
        c.beginPath();
        c.arc(j.head.x, j.head.y, R * 1.02, t - a, t + a);
        c.fill();
      }
      if (lift) { // standing up on top, squarer the higher it is
        const w = Math.sqrt(1 - hair.cap ** 2) * 1.02, top = 1 + lift, s = jig(1.4), square = lift > 0.2 ? 2 : 1;
        for (const [tone, k, shift] of [[mixColor(BODY.hair, SHADE, 0.22), 1, 0], [BODY.hair, 0.93, 0.05]] as const) {
          smooth(c, (square === 2 ? [[-w, hair.cap], [-w * 1.0, top], [w * 1.0, top], [w, hair.cap], [0, hair.cap - 0.05]] : [[-w, hair.cap], [-w * 1.1, 0.86], [-w * 0.7, top + 0.12], [w * 0.7, top + 0.12], [w * 1.1, 0.86], [w, hair.cap], [0, hair.cap - 0.05]]).flatMap(([x, y]) => { const p = at(x * k + SUN.x * shift, hair.cap! + (y - hair.cap!) * k), sway = y > 0.7 ? 1 : 0, q = { x: p.x + s.x * sway, y: p.y + s.y * sway }; return y > 0.7 && square === 1 ? [q] : [q, q]; }));
          c.fillStyle = tone;
          c.fill();
        }
      }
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
    if (cowl) for (const [color, k] of [[mixColor(scalp, '#ffffff', 0.4), 1.13], [BODY.skin, 1]] as const) { // a round opening, sliding round with the head
      if (turned - 0.92 * k > Math.PI / 2) continue;
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2, x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8, y = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8, h = -0.24 + y * 0.78 * k;
        const p = at(way * Math.sin(Math.max(-Math.PI / 2, Math.min(Math.PI / 2, turned + x * 0.92 * k))) * Math.cos(h * 0.8), Math.sin(h));
        c.lineTo(p.x, p.y);
      }
      c.fill();
    }
    else { // the face, up to a hairline that goes round with the head
      const line: Line = hair.line ?? [-0.35, 0.22, 0.46, 0.58, 0.62, 0.58, 0.46, 0.22, -0.35], n = line.length - 1;
      const on = (turn: number, h: number) => at(way * Math.sin(Math.max(-Math.PI / 2, Math.min(Math.PI / 2, turned - way * turn))) * Math.cos(h), Math.sin(h));
      const lie = (i: number) => -HALF + (2 * HALF * i) / n;
      if (turned - HALF < Math.PI / 2 - 0.02) {
        const under = (h: number, i: number) => on(lie(i), h), top = line.map(under);
        c.fillStyle = BODY.skin;
        c.beginPath();
        for (let i = 0; i <= n; i++) { const p = under(-1.45, i); c.lineTo(p.x, p.y); }
        for (let k = 6; k >= 0; k--) { const p = under(-1.45 + ((line[n] + 1.45) * (6 - k)) / 6, n); c.lineTo(p.x, p.y); }
        for (let i = n; i > 0; i--) { const m = lerp(top[i], top[i - 1], 0.5); c.quadraticCurveTo(top[i].x, top[i].y, m.x, m.y); }
        c.lineTo(top[0].x, top[0].y);
        for (let k = 6; k >= 0; k--) { const p = under(-1.45 + ((line[0] + 1.45) * k) / 6, 0); c.lineTo(p.x, p.y); }
        c.fill();
      }
    }
    const { beard } = BODY;
    if (beard !== 'none') {
      const tone = mixColor(BODY.skin, BODY.hair, beard === 'stubble' ? 0.3 : 0.92);
      if (beard !== 'tache') patch(tone, turned - (cowl ? 0.86 : HALF), turned + (cowl ? 0.86 : HALF), cowl ? -1.0 : -1.45, -0.5);
      if (beard === 'full' && !cowl) for (const turn of [-0.5, 0, 0.5]) { const q = place([turn, -0.95], 0.98); if (q.z > -0.15) dot(c, tone, q, R * 0.3 * Math.min(1, (q.z + 0.15) * 4)); }
    }
    // Under the jaw is in shade, and a lock of hair sweeps over the brow.
    if (!cowl) patch(mixColor(BODY.skin, SHADE, 0.2), turned - HALF, turned + HALF, -1.45, -0.86);
    // A sheen on the hair, always on the sun's side.
    c.save();
    c.beginPath();
    c.arc(j.head.x, j.head.y, R, 0, 7);
    c.clip();
    if (!cowl) {
      c.strokeStyle = mixColor(scalp, '#ffffff', hair.shaved ? 0.12 : 0.2);
      c.lineWidth = 0.018;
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
    if (!cowl) for (const turn of [-1.45, 1.45]) { // ears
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
    const lines = hair.rows ?? hair.combed;
    if (lines && !cowl) { // partings running back over the head, or the marks of a comb
      c.save();
      c.beginPath();
      c.arc(j.head.x, j.head.y, R * 0.99, 0, 7);
      c.clip();
      c.strokeStyle = hair.rows ? mixColor(BODY.hair, BODY.skin, 0.55) : mixColor(BODY.hair, SHADE, 0.3);
      c.lineWidth = hair.rows ? 0.011 : 0.007;
      for (let i = 0; i < lines; i++) {
        const side = ((i + 0.5) / lines - 0.5) * 1.7, r = Math.sqrt(1 - side * side);
        let pen = false;
        c.beginPath();
        for (let k = 0; k <= 16; k++) { // a slice through the ball from the hairline to the nape
          const a = 0.95 + (k / 16) * 2.4, fwd = Math.cos(a) * r, h = Math.sin(a) * r, z = -st * fwd + ct * side, p = at((ct * fwd + st * side) * 1, h);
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
    } else if (SPECS.includes(BODY.face)) this.specs(c, at, spot);
    else if (BODY.face !== 'none') this.paint(c, at, spot);
    if (!cowl) lumps(true);
    this.hat(c, at, spot, R);
  }

  /** The part of the headwear on the far side of the head. */
  private hatBehind(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, R: number): void {
    const { wearing: hat } = this, dim = this.flat || mixColor(BODY.hat, SHADE, 0.4);
    if (hat === 'cap' || hat === 'back') this.bill(c, at, spot, R, false);
    if (hat === 'ears') this.ears(c, at, spot, false);
    if (hat === 'phones') this.phones(c, at, spot, false);
    if (hat === 'crown') this.points(c, dim, at, spot, false);
    const shape = hatOf(hat);
    if (shape) drawHat(c, shape, false, at, spot, R, this.flat, this.clock);
  }

  private hat(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }, R: number): void {
    const { wearing: hat } = this, color = this.flat || BODY.hat, dark = this.flat || mixColor(BODY.hat, SHADE, 0.28);
    const shape = hatOf(hat);
    if (shape) return drawHat(c, shape, true, at, spot, R, this.flat, this.clock);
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
    if (BODY.face === 'goggles') { // one wide lens
      const a = spot(-0.62), b = spot(0.62), e = spot(0);
      if (e.z < -0.45) return;
      const x0 = Math.min(a.z < 0 ? Math.sign(a.x) : a.x, b.z < 0 ? Math.sign(b.x) : b.x), x1 = Math.max(a.z < 0 ? Math.sign(a.x) : a.x, b.z < 0 ? Math.sign(b.x) : b.x);
      limb(c, '#23222b', at(x0 * 0.94, 0), at(x1 * 0.94, 0), 0.052, 0.052);
      limb(c, '#ff8a4c', at(x0 * 0.94, 0), at(x1 * 0.94, 0), 0.038, 0.038);
      limb(c, '#ffd97a', at(x0 * 0.9, 0.08), at((x0 * 0.4 + x1 * 0.6) * 0.9, 0.08), 0.014, 0.01);
      return;
    }
    for (const turn of [-0.45, 0.45]) {
      const e = spot(turn);
      if (e.z < 0.02) continue;
      const p = at(e.x * 0.95, -0.04), w = 0.046 * Math.min(1, e.z + 0.12), { face } = BODY;
      if (face === 'heartglasses' || face === 'starglasses') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(tilt - Math.PI / 2);
        c.scale(Math.min(1, e.z + 0.12), -1);
        for (const [q, r] of [[face === 'starglasses' ? '#ffb93a' : '#e0283f', 0.062], [face === 'starglasses' ? '#ffe78a' : '#ff8fa8', 0.04]] as const) { c.fillStyle = q; glyph(c, face === 'starglasses' ? 'star' : 'heart', 0, 0, face === 'starglasses' ? r * 1.15 : r * 0.8); }
        c.restore();
        continue;
      }
      if (face === 'patch') {
        if (turn < 0) continue;
        c.fillStyle = '#1c1a28';
        c.beginPath();
        c.ellipse(p.x, p.y, 0.04, w * 0.95, tilt, 0, 7);
        c.fill();
        continue;
      }
      c.beginPath();
      c.ellipse(p.x, p.y, dark ? 0.036 : 0.044, w, tilt, 0, 7);
      if (dark || face === 'round') {
        c.fillStyle = dark ? tone : '#6f4bd8d0';
        c.fill();
        if (!dark) c.stroke();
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

  /** Paint and small things stuck on the face. They sit on the ball and slide round with it. */
  private paint(c: Ctx, at: (x: number, y: number) => Vec, spot: (t: number) => { x: number; z: number }): void {
    const on = (turn: number, y: number, out = 0.95) => { const s = spot(turn); return { ...at(s.x * out * Math.sqrt(1 - y * y * 0.7), y), z: s.z }; };
    const seen = (z: number) => Math.min(1, Math.max(0, z * 3)), line = (color: string, a: [number, number], b: [number, number], w: number) => { const p = on(...a), q = on(...b); if (p.z > 0 && q.z > 0) limb(c, color, p, q, w, w); };
    const { face } = BODY;
    if (face === 'clown') { const n = on(0, -0.24, 1.05); if (n.z > -0.3) dot(c, '#ff3b3b', n, 0.042 * Math.min(1, seen(n.z + 0.3))); if (n.z > -0.3) dot(c, '#ffb0a8', off(n, SUN, 0.014), 0.012); }
    if (face === 'plaster') { line('#ffe2bd', [-0.24, -0.2], [0.24, -0.26], 0.021); line('#f2b98a', [-0.07, -0.22], [0.07, -0.24], 0.017); }
    if (face === 'stripes') for (const s of [-1, 1]) for (const [y, q] of [[-0.24, BODY.stripe], [-0.38, BODY.back]] as const) line(q, [s * 0.4, y], [s * 0.86, y + 0.04], 0.014);
    if (face === 'cheeks') for (const s of [-1, 1]) { const p = on(s * 0.68, -0.32); if (p.z > 0) { c.fillStyle = '#ff4f7f'; glyph(c, 'heart', p.x, p.y, 0.026 * seen(p.z), Math.PI); } }
    if (face === 'stars') for (const s of [-1, 1]) for (const [t, y, r] of [[0.62, -0.28, 0.026], [0.9, -0.1, 0.017]]) { const p = on(s * t, y); if (p.z > 0) { c.fillStyle = '#ffc83a'; glyph(c, 'star', p.x, p.y, r * seen(p.z), Math.PI); } }
    if (face === 'whiskers') {
      const n = on(0, -0.26, 1); if (n.z > -0.1) dot(c, '#ff7f9f', n, 0.018 * seen(n.z + 0.2));
      for (const s of [-1, 1]) for (const y of [-0.24, -0.36, -0.48]) line('#2a2438', [s * 0.5, -0.34 + (y + 0.36) * 0.4], [s * 0.95, y], 0.005);
    }
    if (face === 'hero') { // a band with eyes cut in it
      const N = 14, p = Array.from({ length: N + 1 }, (_, i) => spot(-1.25 + (2.5 * i) / N)).filter((s) => s.z > -0.02);
      if (p.length < 2) return;
      c.fillStyle = BODY.stripe;
      c.beginPath();
      for (const s of p) { const q = at(s.x * 0.98, 0.18); c.lineTo(q.x, q.y); }
      for (const s of p.reverse()) { const q = at(s.x * 0.98, -0.2); c.lineTo(q.x, q.y); }
      c.fill();
      for (const turn of [-0.42, 0.42]) { const e = spot(turn), k = Math.min(1, Math.max(0, e.z / 0.3)); if (!k) continue; const q = at(e.x * 0.88, -0.02); c.fillStyle = '#ffffff'; c.beginPath(); const u = at(0, 1), m = at(0, 0); c.ellipse(q.x, q.y, 0.026, 0.026 * k, Math.atan2(u.y - m.y, u.x - m.x), 0, 7); c.fill(); dot(c, BODY.eye, q, 0.013 * k); }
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
    const roof = this.wearing === 'beanie' || this.wearing === 'cap' || this.wearing === 'back' || !!hatOf(this.wearing)?.covers;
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
}
