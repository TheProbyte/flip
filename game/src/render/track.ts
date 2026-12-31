import { BED, mixColor, type Hour, type Palette } from './palette';
import { Plate } from './plates';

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

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

/** The spring floor: a long sprung runway through the meadow, painted once as a length that repeats. */
export class Track {
  /** The middle of the near edge, where the lights run, and the grass. */
  static readonly LIGHTS = NEAR - THICK / 2;
  static readonly GROUND = SOIL;
  private tile!: Plate;
  private flag!: Plate;
  private m = 1; // px per metre the pictures are painted at
  private look = '';
  private wave = { x: 0, deep: 0 }; // where the floor gives, for a moment

  resize(m: number): void {
    this.m = m;
    this.look = '';
  }

  private prepare(): void {
    const look = `${BED.mat}${BED.pad}`;
    if (look === this.look) return;
    this.look = look;
    const { m } = this;
    this.tile = new Plate(Math.round(TILE * m), (DEEP + HEDGE) * m, (c, p) => this.paint(c, p), true);
    this.flag = new Plate(TILE * 2 * m, 1.7 * m, (c, p) => this.paintFlags(c, p));
  }

  private paint(c: Ctx, p: Palette): void {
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
    blades(dark, 90, 0.02, () => [r() * TILE, FIELD - 0.05, 0.08 + r() * 0.12]);
    blades(green, 130, 0.026, () => [r() * TILE, FIELD - 0.06, 0.06 + r() * 0.12]);
    blades(tip, 60, 0.012, () => [r() * TILE, FIELD - 0.08, 0.06 + r() * 0.12]);
    c.globalAlpha = 0.3;
    for (const color of [dark, tip]) blades(color, 120, 0.014, () => [r() * TILE, SOIL - 0.1 - r() * 2.4, 0.05 + r() * 0.05]);
    // Its shadow on the grass, then the coils that hold it up.
    c.globalAlpha = 0.6;
    c.fillStyle = mixColor(p.lawn[1], '#04142a', 0.6);
    c.fillRect(0, SOIL - 0.1, TILE, NEAR - SOIL + 0.1);
    c.globalAlpha = 1;
    const gap = TILE / COILS;
    for (const [color, wide] of [[mixColor(BED.legFar, '#0b1826', 0.5), 0.05], [BED.spring, 0.026]] as const) {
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
    const carpet = mixColor(BED.mat, '#58b7cf', 0.5), top = mixColor(carpet, p.haze, 0.22), low = mixColor(carpet, BED.mat, 0.14);
    c.fillStyle = BED.padFar;
    c.fillRect(0, NEAR, TILE, FAR - NEAR);
    const mat = c.createLinearGradient(0, FAR, 0, NEAR);
    mat.addColorStop(0, top);
    mat.addColorStop(1, low);
    c.fillStyle = mat;
    c.fillRect(0, NEAR + 0.1, TILE, FAR - NEAR - 0.16);
    c.fillStyle = mixColor(BED.mark, BED.mat, 0.15);
    c.fillRect(0, NEAR + 0.1, TILE, 0.022);
    c.fillRect(0, FAR - 0.075, TILE, 0.015);
    // Laid in panels, every other one a shade darker, to judge the travel by.
    for (let i = 0; i < 4; i++) {
      const x = i * (TILE / 4);
      c.fillStyle = BED.mat;
      c.globalAlpha = 0.13;
      if (i % 2) c.fillRect(x, NEAR + 0.122, TILE / 4, FAR - NEAR - 0.197);
      c.globalAlpha = 0.4;
      c.fillRect(x - 0.006, NEAR + 0.122, 0.012, FAR - NEAR - 0.197);
      c.globalAlpha = 1;
    }
    // The padded near edge, lit along its top.
    c.fillStyle = BED.padDark;
    c.fillRect(0, NEAR - THICK, TILE, THICK);
    c.fillStyle = BED.pad;
    c.fillRect(0, NEAR - THICK + 0.03, TILE, THICK - 0.03);
    c.fillStyle = mixColor(BED.pad, '#fff6e0', 0.42);
    c.fillRect(0, NEAR - 0.022, TILE, 0.022);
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
    const colors = [BED.pad, '#fff3d6', '#1f8f98', '#ffb14a'];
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
    const put = (plate: Plate, x: number, top: number, w: number, h: number) => {
      c.save();
      c.translate(x, top);
      c.scale(1, -1);
      plate.draw(c, hour, 0, 0, w, h);
      c.restore();
    };
    const W = TILE * 2, every = W * 2;
    for (let i = Math.floor((from - W) / every); i * every < to; i++) put(this.flag, i * every, FIELD + 1.56, W, 1.7);
    // A hair wider than it is, so no gap shows between lengths.
    for (let i = Math.floor(from / TILE); i * TILE < to; i++) put(this.tile, i * TILE, FIELD + HEDGE, TILE + 0.012, DEEP + HEDGE);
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
