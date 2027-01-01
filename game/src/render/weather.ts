import { glyph, type Ctx } from './brush';
import { SCENE } from './scenery';

export type Kind = 'rain' | 'snow' | 'gust' | 'flurry' | 'stars';
/** What can come over each place. The others get a breeze and now and then some rain. */
const KINDS: Record<string, Kind[]> = {
  snow: ['snow'], canyon: ['gust'], jungle: ['rain'], sweets: ['flurry'], city: ['rain'], wave: ['stars'], volcano: ['flurry'], moon: ['stars'], reef: ['flurry'],
};
const USUAL: Kind[] = ['gust', 'rain'];

/** How much of each there is right now, 0..1. What makes the sounds of the place reads it too. */
export const SKY: Record<Kind | 'bow', number> = { rain: 0, snow: 0, gust: 0, flurry: 0, stars: 0, bow: 0 };

/** Where the view is, in px: how big it is, what it has moved by, and a metre. */
interface Seen { w: number; h: number; x: number; y: number; m: number }
interface Bit { x: number; y: number; v: number; s: number; at: number }

const mod = (a: number, n: number) => ((a % n) + n) % n;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const bits = (n: number): Bit[] => Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), v: between(0.8, 1.2), s: between(0.7, 1.3), at: Math.random() * 20 }));

/**
 * Light that slowly changes, and weather that comes and goes. Only ever something to look at: nothing in the game knows about it.
 * Each kind is a few dozen small things drawn in one go, and the light is one flat colour over the view.
 */
export class Weather {
  on = true;
  private now: Kind | '' = '';
  private left = between(22, 40); // s until it changes
  private last: Kind | '' = '';
  private place = '';
  private time = Math.random() * 200;
  private bits = bits(90);
  private near = bits(16);
  private bow = 0; // s of a rainbow left
  private star = { at: 0, x: 0, y: 0, way: 1 };

  /** Brings one on now, or '' for a clear sky. */
  set(kind: Kind | '', long = between(40, 65)): void {
    if (this.now === 'rain' && kind !== 'rain' && SKY.rain > 0.5) this.bow = 26;
    if (this.now) this.last = this.now;
    this.now = kind;
    this.left = long;
  }

  step(dt: number): void {
    this.time += dt;
    if (SCENE.id !== this.place) { // a new place starts with its own sky
      this.place = SCENE.id;
      if (this.now || SKY.bow) { this.set(''); this.bow = 0; }
      for (const k of Object.keys(SKY) as (keyof typeof SKY)[]) SKY[k] = 0;
      this.left = between(18, 34);
    }
    if (!this.on) [this.now, this.bow] = ['', 0];
    else if ((this.left -= dt) < 0) {
      if (this.now) this.set('', between(60, 110));
      else {
        const some = KINDS[SCENE.id] ?? USUAL, other = some.filter((k) => k !== this.last), from = other.length ? other : some;
        this.set(from[Math.floor(Math.random() * from.length)]);
      }
    }
    this.bow = Math.max(0, this.bow - dt);
    const ease = 1 - Math.exp(-dt / 2.2), to = (k: keyof typeof SKY, v: number) => { SKY[k] += (v - SKY[k]) * ease; if (SKY[k] < 0.004 && !v) SKY[k] = 0; };
    for (const k of ['rain', 'snow', 'gust', 'flurry', 'stars'] as const) to(k, this.now === k ? 1 : 0);
    to('bow', this.bow > 0 && SKY.rain < 0.5 ? 1 : 0);
  }

  /** How hard the grass leans, beyond its usual sway. */
  get wind(): number {
    return SKY.gust * (0.65 + 0.35 * Math.sin(this.time * 0.9)) + 0.25 * SKY.rain;
  }

  /** The light, over everything behind the jumper. */
  light(c: Ctx, { w, h }: Seen): void {
    if (!this.on) return;
    // It comes and goes, and in between there is nothing to lay over the view.
    const turn = Math.sin(this.time / 31), some = Math.max(0, Math.abs(turn) - 0.45) / 0.55, warm = turn > 0 ? 0.1 * some : 0, cool = turn < 0 ? 0.13 * some * (1 - SCENE.night) : 0;
    const wash = (color: string, a: number) => { if (a > 0.006) { c.globalAlpha = a; c.fillStyle = color; c.fillRect(0, 0, w, h); } };
    const grey = 0.24 * SKY.rain + 0.07 * SKY.snow;
    wash('#233a5e', grey);
    wash(warm > 0 ? '#ff9a3c' : '#2f3f9a', (warm || cool) * (1 - SKY.rain));
    c.globalAlpha = 1;
  }

  /** What is behind the jumper, and with `front`, the little that is nearer than them. `high` fades it out above the clouds. */
  draw(c: Ctx, v: Seen, high: number, front = false): void {
    const few = front ? this.near : this.bits;
    if (SKY.rain > 0.02) this.rain(c, v, few, SKY.rain * high, front);
    if (SKY.snow > 0.02) this.snow(c, v, few, SKY.snow * high, front);
    if (SKY.gust > 0.02) this.gust(c, v, few, SKY.gust * high, front);
    if (SKY.stars > 0.02 && !front) this.stars(c, v);
    c.globalAlpha = 1;
  }

  private rain(c: Ctx, v: Seen, few: Bit[], a: number, front: boolean): void {
    const k = front ? 1.5 : 0.8, long = 0.34 * v.m * k, lean = 0.1, W = v.w * 1.2, H = v.h + long * 2;
    c.strokeStyle = '#e6f2ff';
    c.lineCap = 'butt';
    c.lineWidth = Math.max(1, 0.013 * v.m * k);
    c.globalAlpha = (front ? 0.42 : 0.5) * a;
    c.beginPath();
    for (const b of few) {
      const fell = this.time * 9 * b.v * v.m * k, y = mod(b.y * H + fell + v.y * k, H) - long, x = mod(b.x * W - fell * lean - v.x * k, W) - v.w * 0.1;
      c.moveTo(x, y);
      c.lineTo(x - long * lean * b.s, y + long * b.s);
    }
    c.stroke();
  }

  /** Where drops land on the grass and the water, in metres with y up. */
  drops(c: Ctx, x: number, wide: number, top: number, tall: number): void {
    if (SKY.rain < 0.05) return;
    c.strokeStyle = '#f0f8ff';
    c.lineWidth = 0.012;
    for (let i = 0; i < 14; i++) {
      const b = this.bits[i], t = this.time * 1.5 * b.v + b.at, n = Math.floor(t), q = t - n, r = 0.02 + 0.13 * q * b.s;
      c.globalAlpha = 0.5 * (1 - q) * SKY.rain;
      c.beginPath();
      c.ellipse(x + (mod(n * 0.618 + b.x, 1) - 0.5) * wide, top - mod(n * 0.377 + b.y, 1) * tall, r, r * 0.3, 0, 0, 7);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  private snow(c: Ctx, v: Seen, few: Bit[], a: number, front: boolean): void {
    const k = front ? 1.5 : 0.85, r = 0.027 * v.m * k, W = v.w + r * 4, H = v.h + r * 4;
    c.fillStyle = '#ffffff';
    c.globalAlpha = (front ? 0.75 : 0.9) * a;
    c.beginPath();
    for (const b of few) {
      const t = this.time + b.at, x = mod(b.x * W + (0.3 * Math.sin(t * 0.8) + this.time * 0.14) * v.m * k - v.x * k, W) - r * 2, y = mod(b.y * H + this.time * 0.75 * b.v * v.m * k + v.y * k, H) - r * 2;
      c.moveTo(x + r * b.s, y);
      c.arc(x, y, r * b.s, 0, 7);
    }
    c.fill();
  }

  /** Wind you can see: leaves or petals going by, and a few curling lines. */
  private gust(c: Ctx, v: Seen, few: Bit[], a: number, front: boolean): void {
    const { drift } = SCENE, leaf = !drift || drift.shape === 'leaf', dust = drift?.shape === 'dot', colors = drift && !dust ? drift.colors : dust ? ['#ffe2b4'] : ['#8fbf5a', '#c8d873', '#5f9f52'];
    const k = front ? 1.5 : 0.9, W = v.w + v.m, H = v.h * 1.1;
    for (let i = 0; i < Math.min(16, few.length / (front ? 3 : 1)); i++) {
      const b = few[i], t = this.time * b.v, x = mod(b.x * W + t * 3.1 * v.m * k - v.x * k, W) - v.m * 0.5, y = mod(b.y * H + (0.35 * Math.sin(t * 1.7 + b.at) + t * 0.22) * v.m * k + v.y * k, H) - v.m * 0.1, s = (dust ? 0.018 : 0.055) * v.m * k * b.s;
      c.globalAlpha = 0.9 * a;
      c.fillStyle = c.strokeStyle = colors[i % colors.length];
      if (leaf) glyph(c, 'leaf', x, y, s, t * 3 + b.at);
      else {
        c.beginPath();
        c.ellipse(x, y, s, s * (dust ? 0.6 : 0.3 + 0.4 * Math.abs(Math.cos(t * 3))), t * 2.4 + b.at, 0, 7);
        c.fill();
      }
    }
    if (front) return;
    c.strokeStyle = '#ffffff';
    c.lineCap = 'round';
    c.lineWidth = 0.02 * v.m;
    for (let i = 0; i < 3; i++) { // drawn on from one end and off from the other
      const b = few[40 + i], t = this.time / 2.6 + i * 0.37 + b.at, n = Math.floor(t), q = t - n, x = (mod(n * 0.618 + b.x, 1) * 0.8 - 0.25) * v.w, y = (0.12 + 0.5 * mod(n * 0.381 + b.y, 1)) * v.h, L = 2.3 * v.m, from = Math.max(0, q * 1.7 - 0.7), to = Math.min(1, q * 1.7);
      c.globalAlpha = 0.34 * a * Math.sin(Math.PI * q);
      c.beginPath();
      for (let j = 0; j <= 22; j++) {
        const u = from + ((to - from) * j) / 22, curl = Math.max(0, (u - 0.68) / 0.32), g = curl * 5.2;
        c.lineTo(x + Math.min(u, 0.68) * L + Math.sin(g) * 0.17 * v.m * (1 - curl * 0.45), y + 0.07 * v.m * Math.sin(u * 7) - (1 - Math.cos(g)) * 0.17 * v.m * (1 - curl * 0.45));
      }
      c.stroke();
    }
  }

  private stars(c: Ctx, v: Seen): void {
    const q = (this.time - this.star.at) / 0.9;
    if (q > 4.5) this.star = { at: this.time, x: between(0.1, 0.9), y: between(0.04, 0.3), way: Math.random() < 0.5 ? -1 : 1 };
    if (q < 0 || q > 1) return;
    const { star } = this, go = 1 - (1 - q) ** 2, L = v.w * 0.55, x = star.x * v.w + star.way * L * go, y = star.y * v.h + L * 0.36 * go;
    c.strokeStyle = '#ffffff';
    c.lineCap = 'round';
    for (let i = 0; i < 5; i++) { // thinner and fainter toward the tail
      c.globalAlpha = SKY.stars * Math.sin(Math.PI * q) * (1 - i / 5);
      c.lineWidth = v.w * 0.006 * (1 - i / 6);
      c.beginPath();
      c.moveTo(x - star.way * L * 0.07 * i, y - L * 0.0252 * i);
      c.lineTo(x - star.way * L * 0.07 * (i + 1), y - L * 0.0252 * (i + 1));
      c.stroke();
    }
  }
}

/** A rainbow behind the hills, once the rain has gone. */
export function rainbow(c: Ctx, w: number, shore: number): void {
  if (SKY.bow < 0.02) return;
  const R = w * 0.68;
  c.lineWidth = w * 0.017;
  ['#ff6a5c', '#ffae4a', '#ffe66a', '#6fd68a', '#5aa8ff', '#a67bff'].forEach((q, i) => {
    c.globalAlpha = 0.42 * SKY.bow;
    c.strokeStyle = q;
    c.beginPath();
    c.arc(-w * 0.1, shore + w * 0.04, R - i * w * 0.0165, Math.PI, 2 * Math.PI);
    c.stroke();
  });
  c.globalAlpha = 1;
}
