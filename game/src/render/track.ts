import { END, PAD, PIT } from '../sim/floor';
import { laneArt, padArt } from './mats';
import { BED, mixColor, TRACK, type Hour, type Palette } from './palette';
import { Plate } from './plates';
import { SCENE, texture } from './scenery';

type Ctx = CanvasRenderingContext2D;

const FAR = 0.42; // m above and below the feet that the two edges of the floor are drawn
const NEAR = -0.4;
const THICK = 0.13; // the padded board
const SOIL = NEAR - THICK - 0.2; // the grass, a coil's height under it
const FIELD = FAR + 0.2; // the far edge of the grass
const TILE = 4.8; // m after which the floor repeats
const DEEP = 3.4; // m of picture below the far edge
const HEDGE = 0.34; // m of picture above it
const COILS = 12;
const CUBE = 0.3; // m across a block of foam
const RIM = NEAR + 0.12; // the near wall of the pit
const HEAP = 0.62; // m of picture above the foam's level, for blocks that stick up

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

/** The spring floor: a long sprung runway through the meadow, painted once as a length that repeats. */
export class Track {
  /** The middle of the near edge, where the lights run, and the grass. */
  static readonly LIGHTS = NEAR - THICK / 2;
  static readonly GROUND = SOIL;
  static readonly RIM = RIM;
  private tile!: Plate;
  private flag!: Plate;
  private bare!: Plate; // the meadow with no floor on it
  private foam!: Plate; // the pit, behind and in front of whoever is in it
  private front!: Plate;
  private bits: { x: number; y: number; vx: number; vy: number; a: number; va: number; color: string; age: number }[] = [];
  private m = 1; // px per metre the pictures are painted at
  private look = '';
  private wave = { x: 0, deep: 0 }; // where the floor gives, for a moment

  resize(m: number): void {
    this.m = m;
    this.look = '';
  }

  private prepare(): void {
    const look = `${TRACK.art}${TRACK.carpet}${TRACK.pad}${SCENE.id}`;
    if (look === this.look) return;
    this.look = look;
    const { m } = this;
    this.tile = new Plate(Math.round(TILE * m), (DEEP + HEDGE) * m, (c, p) => this.paint(c, p, true), true);
    this.bare = new Plate(Math.round(TILE * m), (DEEP + HEDGE) * m, (c, p) => this.paint(c, p, false), true);
    this.foam = new Plate(PIT * m, (HEAP - RIM) * m, (c) => this.paintFoam(c, false));
    this.front = new Plate(PIT * m, (0.3 - SOIL) * m, (c, p) => this.paintFoam(c, true, p));
    this.flag = new Plate(TILE * 2 * m, 1.7 * m, (c, p) => this.paintFlags(c, p));
  }

  private paint(c: Ctx, p: Palette, floor: boolean): void {
    const sx = c.canvas.width / TILE, r = seeded(31);
    c.setTransform(sx, 0, 0, -this.m, 0, (HEDGE + FIELD) * this.m);
    const dark = mixColor(p.lawn[1], '#04142a', 0.25), green = p.lawn[0], tip = mixColor(p.lawn[0], p.sun[0], 0.35);
    /** The same mark again on either side, so the ends meet. */
    const blades = (color: string, n: number, wide: number, at: () => [number, number, number]) => {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const [x, y, tall] = at(), lean = (r() - 0.5) * tall * 0.7;
        for (const k of [-TILE, 0, TILE]) {
          c.moveTo(x + k, y);
          c.quadraticCurveTo(x + k, y + tall * 0.6, x + k + lean, y + tall);
        }
      }
      c.stroke();
    };
    const g = c.createLinearGradient(0, FIELD, 0, FIELD - 2.2);
    g.addColorStop(0, green);
    g.addColorStop(1, p.lawn[1]);
    c.fillStyle = g;
    c.fillRect(0, FIELD - DEEP - 1, TILE, DEEP + 1);
    const grass = SCENE.ground === 'grass';
    if (grass) blades(dark, 90, 0.02, () => [r() * TILE, FIELD - 0.05, 0.08 + r() * 0.12]);
    if (grass) blades(green, 130, 0.026, () => [r() * TILE, FIELD - 0.06, 0.06 + r() * 0.12]);
    if (grass) blades(tip, 60, 0.012, () => [r() * TILE, FIELD - 0.08, 0.06 + r() * 0.12]);
    c.globalAlpha = 0.3;
    if (grass) for (const color of [dark, tip]) blades(color, 120, 0.014, () => [r() * TILE, SOIL - 0.1 - r() * 2.4, 0.05 + r() * 0.05]);
    c.globalAlpha = 1;
    if (!grass) texture(c, p, TILE, FIELD, DEEP, r, true);
    if (!floor) return;
    // Its shadow on the grass, then the coils that hold it up.
    c.globalAlpha = 0.6;
    c.fillStyle = mixColor(p.lawn[1], '#04142a', 0.6);
    c.fillRect(0, SOIL - 0.1, TILE, NEAR - SOIL + 0.1);
    c.globalAlpha = 1;
    const gap = TILE / COILS;
    for (const [color, wide] of [[mixColor(TRACK.coil, '#0b1826', 0.65), 0.05], [TRACK.coil, 0.026]] as const) {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < COILS; i++) for (let k = 0; k <= 6; k++) {
        const x = (i + 0.5) * gap + (k % 2 ? 0.065 : -0.065), y = SOIL - 0.04 + (k / 6) * (NEAR - THICK - SOIL + 0.04);
        if (k) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    }
    // The carpet: darker far away, a coloured border down both sides, and a line to tumble along.
    const { carpet } = TRACK, top = mixColor(carpet, p.haze, 0.22), low = mixColor(carpet, '#10263a', 0.07);
    c.fillStyle = TRACK.padFar;
    c.fillRect(0, NEAR, TILE, FAR - NEAR);
    const mat = c.createLinearGradient(0, FAR, 0, NEAR);
    mat.addColorStop(0, top);
    mat.addColorStop(1, low);
    c.fillStyle = mat;
    c.fillRect(0, NEAR + 0.1, TILE, FAR - NEAR - 0.16);
    laneArt(c, TRACK.art, TRACK.ink, TILE, NEAR + 0.1, FAR - 0.06);
    c.fillStyle = TRACK.mark;
    c.fillRect(0, NEAR + 0.1, TILE, 0.022);
    c.fillRect(0, FAR - 0.075, TILE, 0.015);
    // The padded near edge, lit along its top.
    c.fillStyle = TRACK.padDark;
    c.fillRect(0, NEAR - THICK, TILE, THICK);
    c.fillStyle = TRACK.pad;
    c.fillRect(0, NEAR - THICK + 0.03, TILE, THICK - 0.03);
    padArt(c, TRACK.padArt, TRACK.padInk, 0, TILE, NEAR - THICK / 2 + 0.004, THICK - 0.052, 0.24);
    c.fillStyle = mixColor(TRACK.pad, '#fff6e0', 0.42);
    c.fillRect(0, NEAR - 0.022, TILE, 0.022);
  }

  private get blocks(): string[] {
    return TRACK.foam.length === 6 ? TRACK.foam : [TRACK.pad, BED.now, '#fff3d6', '#58b7cf', mixColor(TRACK.pad, '#fff3d6', 0.45), '#1f8f98'];
  }

  /** Heaped blocks of foam. The front ones lie against the near wall, which holds them in. */
  private paintFoam(c: Ctx, near: boolean, p?: Palette): void {
    const { m } = this, r = seeded(near ? 77 : 41), top = near ? 0.3 : HEAP;
    c.setTransform(m, 0, 0, -m, 0, top * m);
    const block = (x: number, y: number, size: number, dim: number) => {
      const a = (r() - 0.5) * 1.5, color = mixColor(this.blocks[Math.floor(r() * 6)], '#0b1a3a', dim);
      c.save();
      c.translate(x, y);
      c.rotate(a);
      const s = size / 2, lift = size * 0.3;
      c.lineJoin = 'round';
      c.lineWidth = 0.03;
      const face = (fill: string, ...at: [number, number][]) => {
        c.fillStyle = c.strokeStyle = fill;
        c.beginPath();
        for (const [px, py] of at) c.lineTo(px, py);
        c.closePath();
        c.fill();
        c.stroke();
      };
      face(mixColor(color, '#0b1a3a', 0.28), [s, -s], [s + lift, -s + lift], [s + lift, s + lift], [s, s]);
      face(mixColor(color, '#fff6e0', 0.38), [-s, s], [-s + lift, s + lift], [s + lift, s + lift], [s, s]);
      face(color, [-s, -s], [s, -s], [s, s], [-s, s]);
      c.restore();
    };
    if (!near) {
      c.fillStyle = mixColor(TRACK.pad, '#0b1a3a', 0.6);
      c.fillRect(0, RIM, PIT, FAR - RIM - 0.05);
      for (const [y, dim] of [[FAR - 0.02, 0.34], [FAR - 0.16, 0.22], [FAR - 0.32, 0.12]] as const) for (let x = 0.2; x < PIT - 0.2; x += CUBE * 0.8) block(x + (r() - 0.5) * 0.12, y + (r() - 0.5) * 0.1, CUBE * (0.85 + r() * 0.3), dim);
      return;
    }
    for (const [y, dim] of [[-0.02, 0.04], [-0.16, 0]] as const) for (let x = 0.2; x < PIT - 0.2; x += CUBE * 0.84) block(x + (r() - 0.5) * 0.12, y + (r() - 0.5) * 0.08, CUBE * (0.9 + r() * 0.3), dim);
    // The padded wall that keeps it all in, with its shadow on the grass.
    c.globalAlpha = 0.5;
    c.fillStyle = mixColor(p!.lawn[1], '#04142a', 0.6);
    c.fillRect(0, SOIL, PIT, 0.14);
    c.globalAlpha = 1;
    const low = SOIL + 0.07;
    c.fillStyle = TRACK.padDark;
    c.fillRect(0, low, PIT, RIM - low - 0.03);
    c.fillStyle = TRACK.pad;
    c.fillRect(0, low + 0.06, PIT, RIM - low - 0.06);
    c.fillStyle = mixColor(TRACK.pad, '#fff6e0', 0.42);
    c.fillRect(0, RIM - 0.03, PIT, 0.03);
    c.fillStyle = TRACK.padDark;
    for (let x = 1.2; x < PIT; x += 1.2) c.fillRect(x - 0.008, low + 0.06, 0.016, RIM - low - 0.09);
  }

  /** The foam in front of whoever has landed in it, and the blocks they sent flying. */
  over(c: Ctx, hour: Hour, from: number, to: number, dt: number): void {
    if (to < END - 1) return;
    if (from < END + PIT) this.put(c, hour, this.front, END, 0.3, PIT, 0.3 - SOIL);
    for (const b of this.bits) {
      b.age += dt;
      b.vy -= 7 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.va * dt;
      if (b.y < -0.05 && b.vy < 0) [b.vy, b.vx, b.va] = [Math.abs(b.vy) > 1 ? b.vy * -0.3 : 0, b.vx * 0.5, b.va * 0.4];
      if (b.y < -0.05) b.y = -0.05;
      const s = CUBE * 0.46;
      c.globalAlpha = Math.min(1, (2.4 - b.age) * 2);
      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.a);
      c.fillStyle = mixColor(b.color, '#0b1a3a', 0.25);
      c.fillRect(-s + 0.05, -s - 0.02, s * 2, s * 2);
      c.fillStyle = b.color;
      c.fillRect(-s, -s, s * 2, s * 2);
      c.restore();
    }
    c.globalAlpha = 1;
    this.bits = this.bits.filter((b) => b.age < 2.4);
  }

  /** Someone lands in it. */
  burst(x: number, force: number): void {
    const n = Math.round(12 + 16 * force), colors = this.blocks;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.12 + (0.76 * (i + Math.random())) / n), v = (2 + Math.random() * 3.6) * (0.6 + 0.6 * force);
      this.bits.push({ x: x + Math.cos(a) * 0.4, y: 0.05, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v, a: Math.random() * 6, va: (Math.random() - 0.5) * 12, color: colors[i % colors.length], age: Math.random() * 0.3 });
    }
  }
  clear(): void {
    this.bits = [];
  }

  private put(c: Ctx, hour: Hour, plate: Plate, x: number, top: number, w: number, h: number): void {
    c.save();
    c.translate(x, top);
    c.scale(1, -1);
    plate.draw(c, hour, 0, 0, w, h);
    c.restore();
  }

  /** Little flags on a line between two posts. */
  private paintFlags(c: Ctx, p: Palette): void {
    const { m } = this, W = TILE * 2, tall = 1.45;
    c.setTransform(m, 0, 0, -m, 0, 1.62 * m);
    const wood = mixColor('#8a5a3c', p.haze, 0.25), hang = (x: number) => tall - 0.3 * (1 - ((x / W) * 2 - 1) ** 2) * 1.5;
    c.lineCap = 'round';
    for (const [color, wide, dx] of [[mixColor(wood, '#0b1826', 0.35), 0.075, 0], [wood, 0.04, 0.012]] as const) {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      for (const x of [0.06, W - 0.06]) {
        c.moveTo(x + dx, 0);
        c.lineTo(x + dx, tall + 0.08);
      }
      c.stroke();
    }
    c.strokeStyle = mixColor('#fff3d6', p.haze, 0.3);
    c.lineWidth = 0.014;
    c.beginPath();
    for (let i = 0; i <= 40; i++) c.lineTo(0.06 + ((W - 0.12) * i) / 40, hang((W * i) / 40));
    c.stroke();
    const colors = [TRACK.pad, '#fff3d6', '#1f8f98', '#ffb14a'];
    for (let i = 0; i < 24; i++) {
      const x = ((i + 0.75) / 24.5) * W, y = hang(x);
      c.fillStyle = mixColor(colors[i % 4], p.haze, 0.22);
      c.beginPath();
      c.moveTo(x - 0.11, y + 0.004);
      c.lineTo(x + 0.11, y);
      c.lineTo(x + 0.01, y - 0.24);
      c.fill();
    }
  }

  /** The floor from the far edge to under the hints. `from` and `to` are what can be seen of it. */
  draw(c: Ctx, hour: Hour, p: Palette, from: number, to: number, low: number): void {
    this.prepare();
    if (low < FIELD - DEEP + 0.1) {
      c.fillStyle = p.lawn[1];
      c.fillRect(from, low - 0.1, to - from, FIELD - DEEP + 0.2 - low);
    }
    const put = (plate: Plate, x: number, top: number, w: number, h: number) => this.put(c, hour, plate, x, top, w, h);
    const W = TILE * 2, every = W * 2;
    for (let i = Math.floor((from - W) / every); i * every < to; i++) put(this.flag, i * every, FIELD + 1.56, W, 1.7);
    // A hair wider than it is, so no gap shows between lengths.
    for (let i = Math.floor(from / TILE); i * TILE < to; i++) put(i * TILE < END - 0.1 ? this.tile : this.bare, i * TILE, FIELD + HEDGE, TILE + 0.012, DEEP + HEDGE);
    if (to > END - PAD) this.pad(c);
    if (to > END && from < END + PIT) put(this.foam, END, HEAP, PIT, HEAP - RIM);
  }

  /** The launch pad: gold, with arrows toward the foam. */
  private pad(c: Ctx): void {
    const x = END - PAD, low = NEAR + 0.122, high = FAR - 0.075;
    c.fillStyle = BED.now;
    c.globalAlpha = 0.85;
    c.fillRect(x, low, PAD, high - low);
    c.globalAlpha = 0.55;
    c.strokeStyle = mixColor(BED.now, '#7a3d10', 0.6);
    c.lineWidth = 0.09;
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const at = x + 0.62 + i * 0.86;
      c.moveTo(at, low + 0.14);
      c.lineTo(at + 0.24, (low + high) / 2);
      c.lineTo(at, high - 0.12);
    }
    c.stroke();
    c.globalAlpha = 1;
  }

  /** What the jumper does to it: the shadow, the dip and the glow of where a good landing would be. */
  under(c: Ctx, x: number, height: number, sag: number, glow: number, dt: number): void {
    if (sag > 0) this.wave = { x, deep: sag };
    else this.wave.deep *= Math.exp(-dt * 14);
    const { deep } = this.wave;
    if (glow > 0.03) {
      c.globalAlpha = glow * 0.55;
      c.fillStyle = BED.matLand;
      c.beginPath();
      c.ellipse(x, 0, 0.75, 0.2, 0, 0, 7);
      c.fill();
    }
    if (deep > 0.004) { // rings pressed into the carpet
      for (const [r, a] of [[0.72, 0.5], [0.46, 0.8]] as const) {
        c.globalAlpha = Math.min(1, deep * 9) * a * 0.5;
        c.fillStyle = mixColor(BED.mat, '#04090f', 0.4);
        c.beginPath();
        c.ellipse(this.wave.x, -deep * 0.5, r, r * 0.27, 0, 0, 7);
        c.fill();
      }
    }
    c.globalAlpha = 0.5 / (1 + height * 0.5);
    c.fillStyle = '#04090f';
    c.beginPath();
    c.ellipse(x, 0, 0.3 + 0.05 * Math.min(6, height), 0.06, 0, 0, 7);
    c.fill();
    c.globalAlpha = 1;
  }
}
