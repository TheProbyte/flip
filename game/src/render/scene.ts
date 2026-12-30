import type { Vec } from '../sim/body';
import { STEP, type Timing, type Trampoline } from '../sim/trampoline';
import type { Surface } from '../sim/tricks';
import { Figure } from './figure';
import { BED, mixColor, paletteAt, RIBBON, type Palette } from './palette';

const GROUND = -1.2; // m, the grass; the bed is at 0
const BED_R = 1.72; // m, half the length of the frame
const RIM_V = 0.3; // half-depth of the frame as we see it, and of the mat
const MAT_V = 0.215;
const MAT_U = 0.86; // the mat's share of the length
const SPLAY = 0.075; // the near edge looks this much longer than the middle
const GRASS = 1.05; // m of ground kept below the trampoline's feet, where the hints go
const LAWN = GROUND + 0.62; // m, the far edge of the ground the trampoline stands on
const FLIPS = ['', 'Single', 'Double', 'Triple', 'Quad', 'Quint'];

interface Spot { x: number; y: number; s: number; depth: number }

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

/** Draws one frame of the trampoline. Reads the simulation, never changes it. */
export class Scene {
  private c: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private css = 1; // canvas px per css px
  private scale = 0; // px per metre, 0 until the first frame or a resize
  private camY = 3;
  private figure = new Figure();
  private ribbon: (Vec & { at: number; side: number })[] = []; // side: cosine of the twist, + or - by which way it faces
  private clock = 0; // game time, for the ribbon
  private traced = 0;
  private time = 0;
  private wobble = 0;
  private wobbleVel = 0;
  private lastSag = 0;
  private glow = 0;
  private clouds: Spot[] = [];
  private stars: Spot[] = [];
  private trees: Spot[][] = [];
  private kick = 0;
  private grass: { x: number; y: number; s: number }[] = [];
  private said = '';
  private wordAlpha = 0;
  private wordSide = 1;
  private wordX = 1;
  private press = { x: 0, sag: 0, wide: 0 };
  private lift = 0; // the body's thickness: keeps skin on top of the mat instead of in it
  private called: { at: number; age: number; call: Timing } | null = null; // where the lights stopped
  private sparks: { x: number; y: number; vx: number; vy: number; age: number }[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d', { alpha: false })!;
    const r = seeded(21);
    for (let i = 0; i < 26; i++) {
      this.clouds.push({ x: (r() - 0.5) * 9, y: 3.5 + i * 0.75 + r(), s: 0.7 + r() * 0.8, depth: 0.45 + r() * 0.5 });
    }
    for (let i = 0; i < 90; i++) this.stars.push({ x: r(), y: r(), s: 0.6 + r() * 1.5, depth: r() });
    for (let row = 0; row < 2; row++) {
      this.trees.push(Array.from({ length: 11 }, (_, i) => ({ x: (i + r() * 0.8) / 11, y: 0, s: 0.75 + r() * 0.6, depth: 0 })));
    }
    for (let i = 0; i < 46; i++) {
      const y = GROUND + (r() - 0.62) * 0.95;
      this.grass.push({ x: (r() - 0.5) * 8, y, s: 0.07 + r() * 0.07 + (GROUND - y) * 0.05 });
    }
    for (const x of [-1.72, -1.3, 1.24, 1.66]) this.grass.push({ x, y: GROUND - 0.12, s: 0.13 }); // tucked round the feet
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.width = Math.round(this.canvas.clientWidth * dpr);
    this.h = this.canvas.height = Math.round(this.canvas.clientHeight * dpr);
    this.css = this.h / Math.max(1, this.canvas.clientHeight);
    this.scale = 0;
  }

  /** Follow the feet. Called every physics step, so the ribbon is smooth however slow the drawing is. */
  trace(sim: Trampoline): void {
    this.clock += STEP;
    if (sim.phase === 'bed' || this.clock - this.traced < 1 / 85) return;
    this.traced = this.clock;
    const j = sim.drawJoints();
    this.ribbon.push({ x: (j.ankleL.x + j.ankleR.x) / 2, y: (j.ankleL.y + j.ankleR.y) / 2, at: this.clock, side: Math.cos(sim.twist) });
  }

  /** A small camera nudge, e.g. on a hard landing. */
  bump(amount: number): void {
    this.kick = amount;
  }

  /** `t` is how far between the last two physics steps this frame falls. */
  draw(sim: Trampoline, dt: number, opts: { glow: boolean; calm: boolean; title: boolean }, t = 1): void {
    this.time += dt;
    const now = sim.view(t);
    this.follow(now.y, sim.jumpHeight, dt, opts.calm);
    const { c, w, h } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const pal = paletteAt(this.camY);
    this.sky(pal);
    this.land(pal);
    this.drawClouds(pal, opts.title);

    // From here on, metres with y up.
    c.setTransform(this.scale, 0, 0, -this.scale, w / 2, h / 2 + this.camY * this.scale);
    this.lawn(pal);
    const sag = this.bedSag(sim, now.sag, dt);
    const out = opts.glow ? sim.outlook() : { good: 0, flips: 0 };
    this.glow += (out.good - this.glow) * ease(dt, 16);
    if (this.called && (this.called.age += dt) > 0.7) this.called = null;
    const flat = sim.surface !== 'feet' && sim.phase === 'bed';
    this.lift += ((flat ? 0.1 : 0.05) - this.lift) * ease(dt, 20);

    this.bed(sim.x, sag, sim.surface, Math.max(0, now.y - 1));
    this.trail();
    c.save();
    c.translate(0, this.lift);
    this.figure.draw(c, now.joints, now.twist, dt);
    c.restore();
    this.bedFront(sag, opts.title ? 0 : sim.countdown, sim.perfectWindow);
    this.drawSparks(dt);
    this.word(out.good > 0.8 && !opts.title ? out.flips : 0, sim.x, now.y, dt);
  }

  private follow(y: number, jump: number, dt: number, calm: boolean): void {
    // Frame the whole jump: closer when low, wider when high.
    const base = Math.min(this.w / 4.1, this.h / 7.4);
    const wide = base / (1 + Math.min(1, Math.max(0, jump - 4) / 16) * 0.75);
    if (!this.scale) this.scale = wide;
    this.scale += (wide - this.scale) * ease(dt, 1.2);
    const half = this.h / this.scale / 2;
    const rest = GROUND - GRASS + half; // bed sits near the bottom of the screen
    // Round the corner where it starts to follow, so the camera never starts or stops dead.
    const over = y + half * 0.12 - rest;
    const target = rest + (over + Math.sqrt(over * over + 0.5)) / 2;
    this.camY += (target - this.camY) * ease(dt, 13);
    this.camY = Math.max(rest, this.camY);
    this.kick *= Math.exp(-dt * 9);
    if (!calm) this.camY -= this.kick * Math.sin(this.time * 34);
  }

  private sky(p: Palette): void {
    const { c, w, h } = this;
    const g = c.createLinearGradient(0, 0, 0, h * 0.84);
    p.sky.forEach((q, i) => g.addColorStop(i / 3, q));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const night = Math.max(0, Math.min(1, (this.camY - 11) / 7));
    if (night > 0) {
      c.fillStyle = '#fff3d6';
      for (const s of this.stars) {
        c.globalAlpha = night * (0.45 + 0.55 * Math.abs(Math.sin(this.time * 0.6 + s.depth * 20)));
        const y = (s.y + this.camY * 0.006 * (1 + s.depth)) % 1;
        c.beginPath();
        c.arc(s.x * w, y * h, (s.s * w) / 420, 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    const drop = (this.camY - 3) * h * 0.016;
    c.fillStyle = p.sun;
    c.beginPath();
    c.arc(w * 0.66, h * 0.43 + drop, Math.min(w * 0.29, h * 0.2), 0, 7);
    c.fill();
  }

  private land(p: Palette): void {
    const { c, w, h, scale } = this;
    for (let i = 0; i < 3; i++) {
      const near = [0.16, 0.3, 0.52][i];
      const groundY = h / 2 + (this.camY - GROUND) * scale; // true ground line on screen
      const restY = h - GRASS * scale;
      const base = restY + (groundY - restY) * near - [0.215, 0.165, 0.12][i] * h;
      if (base > h + h * 0.05) continue;
      const crest = (x: number) =>
        base + Math.sin(x * (5 + i * 0.7) + i * 2.1) * h * (0.024 - i * 0.006) + Math.sin(x * 13 + i) * h * 0.004;
      c.fillStyle = p.hills[i];
      c.beginPath();
      c.moveTo(0, h);
      for (let k = 0; k <= 40; k++) c.lineTo((k / 40) * w, crest(k / 40));
      c.lineTo(w, h);
      c.fill();
      if (i === 1 || i === 2) {
        for (const t of this.trees[i - 1]) {
          if (i === 2 && t.x > 0.26 && t.x < 0.76) continue;
          const s = w * (0.036 + i * 0.016) * t.s, x = t.x * w, y = crest(t.x) + s * 0.4;
          c.beginPath();
          c.moveTo(x - s * 0.36, y);
          c.quadraticCurveTo(x - s * 0.3, y - s * 1.7, x, y - s * 2.4);
          c.quadraticCurveTo(x + s * 0.3, y - s * 1.7, x + s * 0.36, y);
          c.fill();
        }
      }
    }
  }

  /** Flat ground the trampoline stands on, in metres. It runs from behind the far feet to under the hints. */
  private lawn(p: Palette): void {
    const { c } = this;
    const wide = this.w / this.scale / 2 + 0.1, low = this.camY - this.h / this.scale / 2 - 0.1;
    if (low > LAWN + 0.1) return;
    c.fillStyle = mixColor(p.hills[3], p.hills[2], 0.5);
    c.beginPath();
    c.moveTo(-wide, low);
    for (let i = 0; i <= 24; i++) {
      const x = (i / 12 - 1) * wide;
      c.lineTo(x, LAWN + 0.03 * Math.sin(x * 1.7 + 1) + 0.012 * Math.sin(x * 5));
    }
    c.lineTo(wide, low);
    c.fill();
    // A lit patch, then the trampoline's own shadow in it.
    c.fillStyle = mixColor(p.hills[3], p.hills[2], 0.85);
    c.beginPath();
    c.ellipse(0, GROUND + 0.02, BED_R * 1.5, 0.46, 0, 0, 7);
    c.fill();
    c.fillStyle = mixColor(p.hills[3], p.hills[2], 0.22);
    c.beginPath();
    c.ellipse(0, GROUND + 0.05, BED_R * 1.02, 0.21, 0, 0, 7);
    c.fill();
    // Blades of grass, all leaning a little with the wind.
    c.strokeStyle = mixColor(p.hills[2], p.hills[1], 0.7);
    c.lineWidth = 0.022;
    c.lineCap = 'round';
    c.beginPath();
    for (const g of this.grass) {
      if (Math.abs(g.x) > wide) continue;
      const lean = 0.03 * Math.sin(this.time * 1.4 + g.x * 2);
      for (const k of [-1, 0, 1]) {
        c.moveTo(g.x + k * 0.035, g.y);
        c.lineTo(g.x + k * 0.07 + lean, g.y + g.s * (k ? 0.75 : 1));
      }
    }
    c.stroke();
  }

  /** What letting go now would land, beside the jumper where the eyes are. */
  private word(flips: number, x: number, y: number, dt: number): void {
    if (flips) this.said = FLIPS[flips] ?? `${flips} flips`;
    this.wordAlpha += ((flips ? 1 : 0) - this.wordAlpha) * ease(dt, flips ? 22 : 9);
    if (this.wordAlpha < 0.02) return;
    const { c } = this, px = this.css / this.scale; // one css px in metres
    const half = this.w / this.scale / 2;
    c.save();
    c.font = "800 100px 'Gabarito Variable', sans-serif";
    const size = 22 * px, long = (c.measureText(this.said).width / 100) * size;
    // On whichever side has room, sliding across if that changes.
    const side = x > 0.35 ? -1 : x < -0.35 ? 1 : this.wordSide;
    this.wordSide = side;
    this.wordX += (side - this.wordX) * ease(dt, 10);
    const at = x + this.wordX * (0.85 + long / 2);
    c.translate(Math.max(-half + long / 2 + 12 * px, Math.min(half - long / 2 - 12 * px, at)), y);
    c.scale(size / 100, -size / 100);
    c.globalAlpha = this.wordAlpha;
    c.fillStyle = BED.word;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeStyle = BED.mat;
    c.lineWidth = 16;
    c.lineJoin = 'round';
    c.strokeText(this.said, 0, 0);
    c.fillText(this.said, 0, 0);
    c.restore();
  }

  private drawClouds(p: Palette, title: boolean): void {
    const { c, w, h, scale } = this;
    c.fillStyle = p.cloud;
    // Clouds thin out near the top so the words up there stay readable.
    const clear = title ? 0.36 : 0.2;
    for (const k of this.clouds) {
      const depth = k.depth;
      const y = h / 2 + (this.camY - k.y) * scale * depth - h * 0.12;
      const span = w * 1.7;
      const x = (((k.x * scale + this.time * scale * 0.05 * depth) % span) + span) % span - w * 0.35;
      const s = scale * k.s * (0.35 + depth * 0.45);
      const fade = Math.min(1, (y / h - clear) / 0.12);
      if (fade <= 0 || y > h + s) continue;
      c.globalAlpha = fade * (0.3 + depth * 0.55);
      c.beginPath();
      for (const [dx, len, dy] of [[-0.35, 1, -0.17], [0.3, 0.8, -0.33], [0, 1.45, 0], [0.2, 1.7, 0.16]]) {
        pill(c, x + (dx - len / 2) * s, y + dy * s, len * s, 0.18 * s);
      }
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /** The mat follows the jumper down, then rings for a moment after they leave. */
  private bedSag(sim: Trampoline, sag: number, dt: number): number {
    if (sag > 0) {
      this.lastSag = 1;
      this.wobble = 0;
      this.wobbleVel = 0;
      return sag;
    }
    if (this.lastSag > 0) {
      this.wobbleVel = Math.min(5, Math.abs(sim.vy) * 0.6); // the mat carries on up when the feet leave it
      this.lastSag = 0;
    }
    const d = Math.min(dt, 1 / 30);
    this.wobbleVel += (-this.wobble * 700 - this.wobbleVel * 5) * d;
    this.wobble += this.wobbleVel * d;
    return 0;
  }

  /** Height of the mat at a point on it. u runs left to right, v near to far, both -1..1. */
  private matY(u: number, v: number): number {
    // Flat-bottomed under a lying body, close to a point under the feet.
    const { x, sag, wide } = this.press;
    const d = Math.hypot(Math.max(0, Math.abs(u - x) - wide), v * 0.8);
    const edge = (1 - Math.abs(u) ** 5) * (1 - Math.abs(v) ** 5); // held level at the springs
    const pouch = sag * (wide > 0.3 ? Math.max(0, 1 - d * 1.1) : Math.max(0, 1 - d * 0.82) ** 1.5) * edge;
    const ripple = this.wobble * Math.cos(d * 5 - this.time * 9) * edge * 0.5;
    return v * MAT_V - pouch + ripple;
  }
  private matX(u: number, v: number): number {
    return u * BED_R * MAT_U * (1 - v * SPLAY);
  }

  /** A rectangle lying level, seen from a little above. */
  private slab(color: string, u: number, v: number): void {
    const { c } = this;
    const near = u * BED_R * (1 + SPLAY), away = u * BED_R * (1 - SPLAY);
    c.fillStyle = c.strokeStyle = color;
    c.lineWidth = 0.05; // rounds the corners
    c.beginPath();
    c.moveTo(-near, -v);
    c.lineTo(near, -v);
    c.lineTo(away, v);
    c.lineTo(-away, v);
    c.closePath();
    c.fill();
    c.stroke();
  }

  private bed(x: number, sag: number, surface: Surface, height: number): void {
    const { c } = this;
    // The mat dips under whatever is on it and keeps the spot while it springs back.
    const wide = { feet: 0.07, seat: 0.22, back: 0.46, front: 0.46 }[surface];
    const reach = 0.8 - wide;
    if (sag > 0) this.press = { x: Math.max(-reach, Math.min(reach, x / (BED_R * MAT_U))), sag, wide };
    else this.press.sag = 0;
    const flex = Math.max(0, sag) * 0.05; // the frame gives a little too
    c.lineCap = 'round';
    c.lineJoin = 'round';
    this.legs(true, flex);

    c.save();
    c.translate(0, -flex);
    this.slab(mixColor(BED.padFar, BED.pad, 0.35), 0.985, RIM_V * 0.95);
    this.slab(BED.gap, 0.9, RIM_V * 0.76);

    // Springs, longer and thinner as the mat pulls away from them.
    c.strokeStyle = BED.spring;
    c.lineWidth = 0.017;
    c.beginPath();
    const pull = Math.max(0, sag) * 0.03;
    for (let i = 0; i <= 30; i++) {
      const u = (i / 15 - 1) * 0.98;
      c.moveTo(this.matX(u, 1), MAT_V - pull);
      c.lineTo(u * BED_R * 0.9 * (1 - SPLAY), RIM_V * 0.82);
    }
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) {
      const v = i / 3 - 1;
      c.moveTo(this.matX(s, v) - s * pull, v * MAT_V);
      c.lineTo(s * BED_R * 0.915 * (1 - v * SPLAY), v * RIM_V * 0.8);
    }
    c.stroke();

    // The mat itself, down to whichever part of each column hangs lowest.
    const N = 40;
    const mat = mixColor(BED.mat, BED.matLand, this.glow * 0.75);
    c.fillStyle = mat;
    c.beginPath();
    c.moveTo(this.matX(-1, 1), MAT_V);
    c.lineTo(this.matX(1, 1), MAT_V);
    for (let i = N; i >= 0; i--) {
      const u = (i / N) * 2 - 1;
      c.lineTo(this.matX(u, -1), this.lowAt(u));
    }
    c.fill();

    // The lines stretch with it, which is what makes the dip read as depth.
    c.strokeStyle = mixColor(BED.mark, BED.mat, this.glow * 0.6);
    c.lineWidth = 0.026;
    const path = (u0: number, v0: number, u1: number, v1: number) => {
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t;
        c.lineTo(this.matX(u, v), this.matY(u, v));
      }
      c.stroke();
    };
    path(-0.94, 0.8, 0.94, 0.8);
    path(-0.94, -0.8, 0.94, -0.8);
    for (const u of [-0.94, -0.42, 0.42, 0.94]) path(u, -0.8, u, 0.8);
    path(-0.12, 0, 0.12, 0);
    path(0, -0.28, 0, 0.28);
    // The jumper's shadow, to judge the height by.
    c.globalAlpha = (0.45 / (1 + height * 0.45)) * Math.max(0, 1 - sag * 5);
    c.fillStyle = '#04090f';
    c.beginPath();
    const u = Math.max(-0.8, Math.min(0.8, x / (BED_R * MAT_U)));
    c.ellipse(this.matX(u, 0), this.matY(u, 0), 0.3 + 0.03 * Math.min(8, height), 0.055, 0, 0, 7);
    c.fill();
    c.globalAlpha = 1;
    c.restore();
  }

  /** The lowest the mat hangs at this point along it, from the near edge to the far one. */
  private lowAt(u: number): number {
    let low = Infinity;
    for (let k = 0; k <= 8; k++) low = Math.min(low, this.matY(u, k / 6 - 1));
    return low;
  }

  private legs(far: boolean, flex: number): void {
    const { c } = this;
    c.strokeStyle = far ? BED.legFar : BED.leg;
    c.lineWidth = far ? 0.06 : 0.075;
    const top = (far ? RIM_V : -RIM_V) * 0.9 - flex, foot = GROUND + (far ? 0.24 : -0.12);
    const k = BED_R * (far ? 1 - SPLAY : 1 + SPLAY);
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(s * k * 0.9, top);
      c.lineTo(s * k * 0.8, foot);
      c.moveTo(s * k * 0.66, top);
      c.lineTo(s * k * 0.76, foot);
      c.moveTo(s * k * 0.9, foot);
      c.lineTo(s * k * 0.66, foot);
    }
    c.stroke();
  }

  /** Everything between us and the jumper: the near slope of a stretched mat, then the near pad with its lights. */
  private bedFront(sag: number, count: number, window: number): void {
    const { c } = this;
    c.save();
    c.translate(0, -Math.max(0, sag) * 0.05);
    // From the side a deep dip hides whatever is in it. It is a mesh, so a hint still shows through.
    if (this.press.sag > 0) {
      const N = 48;
      c.globalAlpha = 0.86;
      c.fillStyle = BED.under;
      c.beginPath();
      c.moveTo(this.matX(-1, -1), -MAT_V);
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * 2 - 1;
        c.lineTo(this.matX(u, -1), Math.min(-MAT_V, this.lowAt(u)));
      }
      c.lineTo(this.matX(1, -1), -MAT_V);
      c.fill();
      // Threads pulled toward the dip.
      c.globalAlpha = 0.35;
      c.strokeStyle = BED.leg;
      c.lineWidth = 0.012;
      c.beginPath();
      for (let i = -9; i <= 9; i++) {
        const u = i / 10, to = this.press.x + (u - this.press.x) * 0.8;
        const low = this.lowAt(to);
        if (low > -MAT_V - 0.02) continue;
        c.moveTo(this.matX(u, -1), -MAT_V);
        c.lineTo(this.matX(to, -1), low);
      }
      c.stroke();
      c.globalAlpha = 1;
    }
    this.legs(false, 0);

    // The near pad.
    const y = -RIM_V * 0.98, half = BED_R * (1 + SPLAY);
    const bar = (color: string, x0: number, x1: number, w: number) => {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x0, y);
      c.lineTo(x1, y);
      c.stroke();
    };
    const hit = this.called?.call === 'perfect' ? 1 - this.called.age / 0.7 : 0;
    bar(BED.padDark, -half, half, 0.2);
    c.translate(0, 0.02);
    bar(mixColor(BED.pad, BED.now, hit), -half, half, 0.165);

    // Two lights run in from the ends and meet at the moment to swing. Gold in the middle is the perfect
    // window, drawn to scale: inside it counts.
    const run = half * 0.93, gate = Math.max(0.05, run * window);
    bar(BED.padDark, -run, run, 0.05);
    bar(BED.now, -gate, gate, 0.085);
    const at = this.called ? this.called.at : count;
    if (at > 0) {
      const p = run * (1 - at); // goes negative once late: the lights have crossed
      c.globalAlpha = this.called ? Math.min(1, (0.7 - this.called.age) * 4) : 1;
      const good = Math.abs(p) <= gate;
      for (const s of [-1, 1]) {
        if (p > 0) bar(BED.light, s * run, s * p, 0.05);
        else bar(BED.light, s * run, 0, 0.05);
        c.fillStyle = good ? BED.now : BED.light;
        c.beginPath();
        c.arc(s * p, y, good ? 0.115 : 0.09, 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }

  /** The thumb swung or let go: stop the lights there, so early and late can be seen as well as read. */
  swing(call: Timing, at: number, x: number): void {
    this.called = { at, age: 0, call };
    if (call !== 'perfect') return;
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * (0.12 + (0.76 * i) / 11), v = 2.6 + (i % 3) * 0.9;
      this.sparks.push({ x: x + Math.cos(a) * 0.3, y: 0.05, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0 });
    }
  }

  private drawSparks(dt: number): void {
    const { c } = this;
    c.strokeStyle = BED.now;
    for (const s of this.sparks) {
      s.age += dt;
      s.vy -= 6 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const t = Math.max(0, 1 - s.age / 0.5);
      c.lineWidth = 0.045 * t + 0.002;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x - s.vx * 0.06 * t, s.y - s.vy * 0.06 * t);
      c.stroke();
    }
    this.sparks = this.sparks.filter((s) => s.age < 0.5);
  }

  /** Where the middle of the trampoline is on screen, in css px. */
  bedOnScreen(): number {
    return (this.h / 2 + this.camY * this.scale) / this.css;
  }

  private trail(): void {
    const LIFE = 1.9;
    const { c, ribbon } = this;
    while (ribbon.length && this.clock - ribbon[0].at > LIFE) ribbon.shift();
    c.lineCap = 'round';
    // Average each point with its neighbours in the same stroke, so quick kicks curve instead of kinking.
    const soft = ribbon.map((p, i) => {
      let x = p.x, y = p.y, n = 1;
      for (let k = 1; k <= 5; k++) {
        const a = ribbon[i - k], b = ribbon[i + k];
        if (!a || !b || b.at - a.at > k * 0.03) break;
        x += a.x + b.x;
        y += a.y + b.y;
        n += 2;
      }
      return { x: x / n, y: y / n };
    });
    for (let i = 1; i < ribbon.length; i++) {
      const a = soft[i - 1], q = soft[i], b = ribbon[i];
      if (b.at - ribbon[i - 1].at > 0.05) continue; // lifted off again: a new stroke
      const age = (this.clock - b.at) / LIFE;
      const z = Math.min(1.999, age * 2);
      const face = RIBBON[b.side >= 0 ? 0 : 1];
      c.strokeStyle = mixColor(face[Math.floor(z)], face[Math.floor(z) + 1], z % 1);
      // Edge-on halfway through a half twist, then the other side shows.
      c.lineWidth = 0.15 * (1 - age) ** 0.8 * (0.22 + 0.78 * Math.abs(b.side)) + 0.004;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(q.x, q.y);
      c.stroke();
    }
  }
}

/** Share of the way to go this frame, the same at any frame rate. */
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

function pill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = h / 2;
  c.moveTo(x + r, y);
  c.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  c.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
  c.closePath();
}
