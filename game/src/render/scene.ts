import type { Vec } from '../sim/body';
import { STEP, type Trampoline } from '../sim/trampoline';
import { Figure } from './figure';
import { BED, mixColor, paletteAt, RIBBON, type Palette } from './palette';

const GROUND = -1.2; // m, the grass; the bed is at 0
const BED_R = 1.75;
const GRASS = 1.05; // m of ground kept below the trampoline's feet, where the hints go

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
  private scale = 0; // px per metre, 0 until the first frame or a resize
  private camY = 3;
  private figure = new Figure();
  private ribbon: (Vec & { at: number })[] = [];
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
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.width = Math.round(this.canvas.clientWidth * dpr);
    this.h = this.canvas.height = Math.round(this.canvas.clientHeight * dpr);
    this.scale = 0;
  }

  /** Follow the feet. Called every physics step, so the ribbon is smooth however slow the drawing is. */
  trace(sim: Trampoline): void {
    this.clock += STEP;
    if (sim.phase === 'bed' || this.clock - this.traced < 1 / 85) return;
    this.traced = this.clock;
    const j = sim.drawJoints();
    this.ribbon.push({ x: (j.ankleL.x + j.ankleR.x) / 2, y: (j.ankleL.y + j.ankleR.y) / 2, at: this.clock });
  }

  /** A small camera nudge, e.g. on a hard landing. */
  bump(amount: number): void {
    this.kick = amount;
  }

  draw(sim: Trampoline, dt: number, opts: { glow: boolean; calm: boolean; title: boolean }): void {
    this.time += dt;
    this.follow(sim, dt, opts.calm);
    const { c, w, h } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const pal = paletteAt(this.camY);
    this.sky(pal);
    this.land(pal);
    this.drawClouds(pal, opts.title);

    // From here on, metres with y up.
    c.setTransform(this.scale, 0, 0, -this.scale, w / 2, h / 2 + this.camY * this.scale);
    const sag = this.bedSag(sim, dt);
    const want = opts.glow ? sim.landingOutlook() : 0;
    this.glow += (want - this.glow) * Math.min(1, dt * 16);
    this.bed(sim.x, sag);
    const joints = sim.drawJoints();
    this.trail();
    this.figure.draw(c, joints, sim.twist, dt);
    this.bedFront();

  }

  private follow(sim: Trampoline, dt: number, calm: boolean): void {
    // Frame the whole jump: closer when low, wider when high.
    const base = Math.min(this.w / 4.1, this.h / 7.4);
    const wide = base / (1 + Math.min(1, Math.max(0, sim.jumpHeight - 4) / 16) * 0.75);
    if (!this.scale) this.scale = wide;
    this.scale += (wide - this.scale) * Math.min(1, dt * 1.2);
    const half = this.h / this.scale / 2;
    const rest = GROUND - GRASS + half; // bed sits near the bottom of the screen
    const target = Math.max(rest, sim.y + half * 0.12 + sim.vy * (calm ? 0 : 0.05));
    this.camY += (target - this.camY) * Math.min(1, dt * 9);
    this.camY = Math.max(rest, Math.min(this.camY, Math.max(rest, sim.y + half * 0.62)));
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
    for (let i = 0; i < 4; i++) {
      const near = [0.16, 0.3, 0.52, 1][i];
      const groundY = h / 2 + (this.camY - GROUND) * scale; // true ground line on screen
      const restY = h - GRASS * scale;
      const base = restY + (groundY - restY) * near - [0.2, 0.145, 0.085, 0.01][i] * h;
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
  private bedSag(sim: Trampoline, dt: number): number {
    if (sim.sag > 0) {
      this.lastSag = sim.sag;
      this.wobble = 0;
      this.wobbleVel = 0;
      return sim.sag;
    }
    if (this.lastSag > 0) {
      this.wobbleVel = -3.4 * Math.min(1, this.lastSag);
      this.lastSag = 0;
    }
    const d = Math.min(dt, 1 / 30);
    this.wobbleVel += (-this.wobble * 1100 - this.wobbleVel * 7) * d;
    this.wobble += this.wobbleVel * d;
    return this.wobble;
  }

  private bed(x: number, sag: number): void {
    const { c } = this;
    const at = Math.max(-1.2, Math.min(1.2, x));
    c.lineCap = 'round';
    c.strokeStyle = BED.leg;
    c.lineWidth = 0.075;
    for (const k of [-1, -0.36, 0.36, 1]) {
      const back = Math.abs(k) < 1;
      c.beginPath();
      c.moveTo(k * BED_R * 0.93, back ? -0.2 : -0.02);
      c.lineTo(k * BED_R * 0.97, GROUND + (back ? -0.16 : 0.04));
      c.stroke();
    }
    c.fillStyle = BED.rim;
    c.beginPath();
    c.ellipse(0, 0, BED_R, 0.255, 0, 0, 7);
    c.fill();
    const r = BED_R * 0.86;
    c.fillStyle = mixColor(BED.mat, BED.matGlow, this.glow * 0.85);
    c.beginPath();
    c.ellipse(0, 0, r, 0.185, 0, 0, Math.PI); // far edge
    if (sag > 0.12) {
      // Sagging: the near edge is pulled down into a pouch under the feet.
      c.bezierCurveTo(-r * 0.7, -0.15 - sag * 0.25, at - 0.55, -sag - 0.09, at, -sag - 0.09);
      c.bezierCurveTo(at + 0.55, -sag - 0.09, r * 0.7, -0.15 - sag * 0.25, r, 0);
    } else c.ellipse(0, -Math.min(0.1, Math.max(-0.1, sag)) * 0.6, r, 0.185, 0, Math.PI, Math.PI * 2);
    c.fill();
  }

  private bedFront(): void {
    const { c } = this;
    c.strokeStyle = BED.rimFront;
    c.lineWidth = 0.075;
    c.beginPath();
    c.ellipse(0, 0, BED_R * 0.955, 0.222, 0, Math.PI, Math.PI * 2);
    c.stroke();
  }

  private trail(): void {
    const LIFE = 1.9;
    const { c, ribbon } = this;
    while (ribbon.length && this.clock - ribbon[0].at > LIFE) ribbon.shift();
    c.lineCap = 'round';
    for (let i = 1; i < ribbon.length; i++) {
      const a = ribbon[i - 1], b = ribbon[i];
      if (b.at - a.at > 0.05) continue; // lifted off again: a new stroke
      const age = (this.clock - b.at) / LIFE;
      const z = Math.min(1.999, age * 2);
      c.strokeStyle = mixColor(RIBBON[Math.floor(z)], RIBBON[Math.floor(z) + 1], z % 1);
      c.lineWidth = 0.14 * (1 - age) ** 0.8 + 0.004;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
  }
}

function pill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = h / 2;
  c.moveTo(x + r, y);
  c.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  c.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
  c.closePath();
}
