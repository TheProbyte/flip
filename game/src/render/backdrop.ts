import { blend, hourAt, LAYERS, mixColor, type Hour, type Palette } from './palette';
import { Plate } from './plates';
import { paintRange, plant, SCENE, type Plant } from './scenery';
import { rainbow, SKY } from './weather';

type Ctx = CanvasRenderingContext2D;
type P = [number, number];
export interface View {
  w: number;
  h: number;
  scale: number; // px per metre
  camY: number; // m, the height at the middle of the screen
  up: number; // px the view has climbed
  floor?: number; // px down the screen from where the ground in front hides everything
  pan?: number; // px everything near has slid to the left
  lift?: number; // px the near shore stands higher
  open?: number; // 0..1 how far the view has moved out to the cliff, where there is no near shore
}

const RISE = 0.34; // share of the screen the mountains take up
const SUN = 0.66; // across the screen; everything is lit from here
/** x, height, half-width (shares of the screen) of each mountain, back row first. */
const FAR: P3[] = [[-0.02, 0.15, 0.3], [0.24, 0.19, 0.26], [0.5, 0.13, 0.24], [0.8, 0.17, 0.26], [1.04, 0.2, 0.26]];
const NEAR: P3[] = [[0.98, 0.29, 0.44], [0.1, 0.255, 0.42], [0.45, 0.115, 0.3]];
type P3 = [number, number, number];
/** x, height in m, depth, size, colour. */
const BALLOONS: [number, number, number, number, string][] = [
  [0.17, 8.5, 0.5, 0.064, '#ff5d4d'], [0.85, 13, 0.55, 0.08, '#1f8f98'], [0.3, 17.5, 0.42, 0.046, '#ffb14a'],
];

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const alpha = (hex: string, a: number) => hex + Math.round(clamp(a) * 255).toString(16).padStart(2, '0');

function path(points: P[], close = true): Path2D {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (close) p.closePath();
  return p;
}
/** A crooked line from a to b. */
function jag(r: () => number, a: P, b: P, steps: number, rough: number): P[] {
  const out: P[] = [];
  for (let i = 1; i < steps; i++) {
    const t = (i + (r() - 0.5) * 0.5) / steps, off = (r() - 0.5) * rough;
    out.push([a[0] + (b[0] - a[0]) * t + off, a[1] + (b[1] - a[1]) * t + off * 0.35]);
  }
  return [...out, b];
}

/** A mountain in its own units: summit at 0,0, foot at y 1, sides at x -1 and 1. The sun is to the right. */
interface Mountain { body: Path2D; lit: Path2D; ribs: Path2D; snow: Path2D; snowLit: Path2D }
function mountain(r: () => number): Mountain {
  const top: P = [0, 0];
  const left = jag(r, top, [-1, 1], 10, 0.1), right = jag(r, top, [1, 1], 10, 0.1);
  const crest = jag(r, top, [0.02 + r() * 0.16, 1], 8, 0.13); // the edge between light and shade
  const body = path([...left.slice().reverse(), top, ...right]);
  const lit = path([top, ...right, ...crest.slice().reverse()]);
  // Shaded gullies running down the lit face, and lit shoulders on the dark one.
  const ribs = new Path2D();
  for (let i = 0; i < 5; i++) {
    const t = 0.2 + i * 0.15, at = crest[Math.min(crest.length - 1, Math.floor(t * crest.length))];
    const len = 0.13 + r() * 0.2, out = 0.2 + r() * 0.24;
    ribs.addPath(path([at, [at[0] + out * 0.45, at[1] + len * 0.55], [at[0] + out, at[1] + len * 1.5], [at[0] + out * 0.3, at[1] + len * 0.95]]));
  }
  // Snow down to a ragged line that hangs lower in the gullies.
  const line = 0.27, on = (side: P[]) => side.filter((p) => p[1] < line);
  const l = on(left), g = on(right), k = on(crest);
  const drip = (from: P, to: P, n: number): P[] => Array.from({ length: n * 2 - 1 }, (_, i) => {
    const t = (i + 1) / (n * 2);
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + (i % 2 ? -0.03 : 0.02 + r() * 0.06)] as P;
  });
  const le: P = l[l.length - 1] ?? [-0.2, 0.2], ge: P = g[g.length - 1] ?? [0.2, 0.2], ke: P = k[k.length - 1] ?? [0, 0.25];
  const snow = path([top, ...l, ...drip(le, ke, 2), ke, ...k.slice().reverse()]);
  const snowLit = path([top, ...g, ...drip(ge, ke, 2), ke, ...k.slice().reverse()]);
  return { body, lit, ribs, snow, snowLit };
}

/** A conifer standing on 0,0 and one unit tall, with drooping tiers. */
function conifer(r: () => number): { body: Path2D; lit: Path2D } {
  const tiers = 6 + Math.floor(r() * 3), wide = 0.19 + r() * 0.05;
  const side = (s: number): P[] => {
    const out: P[] = [[0, -1]];
    for (let i = 1; i <= tiers; i++) {
      const t = i / tiers, reach = wide * t ** 0.85 * (0.85 + r() * 0.3);
      out.push([s * reach, -1 + t * 0.94 + 0.02], [s * reach * 0.52, -1 + t * 0.94 - 0.03]);
    }
    return out;
  };
  const a = side(-1), b = side(1);
  const inner = b.map(([x, y], i) => [i % 2 ? x * 0.42 : x * 0.12, y - 0.01] as P);
  return { body: path([...a, [-0.025, 0.02], [0.025, 0.02], ...b.slice().reverse()]), lit: path([...b, ...inner.reverse()]) };
}

/** Puffs on a flat base. Three nested shapes give it a lit side, a middle and a shaded belly. */
interface Cloud { puffs: Path2D[] }
function cloud(r: () => number, long: number): Cloud {
  const n = 5 + Math.floor(r() * 3), circles: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), hump = Math.sin(Math.PI * (0.12 + 0.76 * t));
    const size = 0.1 + 0.24 * hump * (0.7 + r() * 0.6);
    circles.push([(t - 0.5) * long, -size * 0.62, size]);
  }
  for (let i = 0; i < 3; i++) circles.push([(r() - 0.5) * long * 0.5, -0.24 - r() * 0.12, 0.13 + r() * 0.1]);
  const puffs = [[1, 0], [0.86, 0.13], [0.66, 0.31]].map(([size, shift]) => {
    const p = new Path2D();
    for (const [x, y, q] of circles) {
      const cx = x + q * shift * 0.72, cy = y - q * shift * 0.66;
      p.moveTo(cx + q * size, cy);
      p.arc(cx, cy, q * size, 0, 7);
    }
    return p;
  });
  return { puffs };
}

/** Everything behind the trampoline. The higher the view, the later it gets: lake, sunset, cloud sea, night. */
export class Backdrop {
  private far: Mountain[];
  private near: Mountain[];
  private foothills: Path2D[];
  private pines: Plant[];
  private plants = new Map<string, Plant[]>();
  private bank: { x: number; s: number; kind: number; row: number }[] = [];
  private shapes: Cloud[];
  private clouds: { x: number; y: number; s: number; depth: number; kind: number }[] = [];
  private seaRows: Path2D[][] = [];
  private stars: { x: number; y: number; s: number; at: number }[] = [];
  private heaven?: HTMLCanvasElement; // painted a little after the start, it is only seen from high up
  private curtain: HTMLCanvasElement;
  private veil = document.createElement('canvas');
  private time = 0;
  private size = '';
  // Sky and glows are worked out point by point and kept as small images. As live gradients with this many
  // colours they crashed the graphics of Google's Android emulator, and they cost more.
  private air!: Plate;
  private halo = new Plate(256, 256, (c, p) => light(c, [[0.48, p.sun[0], 0.7], [0.62, blend(p.sun[0], p.sun[1], 0.5), 0.3], [1, p.sun[1], 0]]), false, true);
  private glow = new Plate(256, 256, (c, p) => light(c, [[0, p.sun[1], 0.34], [0.37, p.sun[1], 0.24], [0.73, p.sun[1], 0.088], [1, p.sun[1], 0]]), false, true);
  private hills!: Plate;
  private bankPlate!: Plate;
  private cloudPlates: Plate[] = [];
  private seaPlates: Plate[] = [];

  constructor() {
    const r = seeded(77);
    this.far = FAR.map(() => mountain(r));
    this.near = NEAR.map(() => mountain(r));
    this.pines = Array.from({ length: 6 }, () => conifer(r));
    // Wooded foothills: a rolling line with a sawtooth of treetops.
    this.foothills = [0, 1].map((k) => {
      const pts: P[] = [[-0.02, 0.4]];
      for (let i = 0; i <= 190; i++) {
        const x = -0.02 + (i / 190) * 1.04;
        const hill = k ? 0.012 + 0.035 * Math.abs(x - 0.52) ** 1.1 + 0.007 * Math.sin(x * 17) : 0.03 + 0.024 * Math.sin(x * 5.2 + 0.6) + 0.01 * Math.sin(x * 13);
        pts.push([x + (r() - 0.5) * 0.005, -hill - (i % 2 ? 0.003 + r() ** 2 * 0.013 : -r() * 0.002)]);
      }
      return path([...pts, [1.02, 0.4]]);
    });
    // Pines on the near shore: tall at the sides, open in the middle where the jumper is.
    for (let i = 0; i < 34; i++) {
      const row = i % 2, out = (i / 34) ** 0.8, side = r() < 0.5 ? -1 : 1;
      this.bank.push({ x: 0.5 + side * (0.2 + (1 - out) * 0.33), s: (0.05 + 0.115 * (1 - out)) * (0.75 + r() * 0.5) * (row ? 1 : 0.8), kind: i % 6, row });
    }
    this.bank.sort((a, b) => a.row - b.row);
    this.shapes = Array.from({ length: 7 }, (_, i) => cloud(r, 0.9 + (i % 3) * 0.35));
    for (let i = 0; i < 22; i++) {
      this.clouds.push({ x: r(), y: 4.5 + i * 0.85 + r(), s: 0.55 + r() * 0.75, depth: 0.3 + r() * 0.55, kind: i % 7 });
    }
    this.clouds.sort((a, b) => a.depth - b.depth);
    // Rows of cloud tops, lit like the single ones.
    for (let row = 0; row < 5; row++) {
      const circles: [number, number, number][] = [];
      for (let i = 0; i <= 22; i++) circles.push([(i + r() * 0.7) / 22 * 1.3 - 0.15, r() * 0.022, (0.03 + r() * 0.045) * (1 + row * 0.22)]);
      this.seaRows.push([[1, 0], [0.84, 0.15], [0.62, 0.34]].map(([size, shift]) => {
        const p = new Path2D();
        for (const [x, y, q] of circles) {
          const cx = x + q * shift * 0.72, cy = y - q * shift * 0.66;
          p.moveTo(cx + q * size, cy);
          p.arc(cx, cy, q * size, 0, 7);
        }
        return p;
      }));
    }
    for (let i = 0; i < 44; i++) this.stars.push({ x: r(), y: r(), s: 0.5 + r() ** 3 * 1.9, at: r() * 20 });
    this.curtain = strip([[0, 0], [0.18, 0.1], [0.66, 0.6], [0.84, 1], [1, 0]]);
  }

  /** Somewhere else now: everything has to be painted afresh. */
  forget(): void {
    this.size = '';
    this.halo.forget();
    this.glow.forget();
  }

  /** Trees of the kinds that grow here. */
  private tree(i: number): Plant {
    const kind = SCENE.trees[i % SCENE.trees.length];
    if (kind === 'pine') return this.pines[i % 6];
    if (!this.plants.has(kind)) { const r = seeded(19); this.plants.set(kind, Array.from({ length: 6 }, () => plant(kind, r))); }
    return this.plants.get(kind)![i % 6];
  }

  /** Set up the paintings for this screen, and paint the ones needed soon in quiet moments. */
  private prepare(w: number, h: number): void {
    if (this.size === `${w}x${h}`) return;
    this.size = `${w}x${h}`;
    // Half size is plenty for a smooth sky, and leaves the grain about as coarse as print.
    this.air = new Plate(w / 2, h * 0.36, (c, p) => {
      const at = [0, 0.27, 0.52, 0.78, 1], tall = c.canvas.height;
      for (let i = 0, y = 0; y < tall; y++) {
        const u = (y + 0.5) / tall;
        while (i < 3 && u > at[i + 1]) i++;
        c.fillStyle = blend(p.sky[i], p.sky[i + 1], clamp((u - at[i]) / (at[i + 1] - at[i])));
        c.fillRect(0, y, c.canvas.width, 1);
      }
    }, true, true);
    this.hills = new Plate(w, h * RISE, (c, p) => {
      const shore = h * RISE;
      if (SCENE.range !== 'peaks') return paintRange(c, w, h, shore, p, seeded(13));
      this.range(c, w, h, this.far, FAR, shore - h * 0.012, 0, p, 0.5, false);
      this.mist(c, w, p, shore - h * 0.1, h * 0.13, 0.55);
      this.range(c, w, h, this.near, NEAR, shore, 1, p, 0.16, true);
      this.mist(c, w, p, shore - h * 0.11, h * 0.12, 0.5);
      c.translate(0, shore);
      c.scale(w, h);
      c.fillStyle = mixColor(p.rock[2], p.haze, 0.32);
      c.fill(this.foothills[0]);
      c.fillStyle = p.rock[2];
      c.fill(this.foothills[1]);
    }, true);
    this.bankPlate = new Plate(w, h * 0.3, (c, p) => this.paintBank(c, w, h, p), true);
    const unit = w * 0.2;
    this.cloudPlates = this.shapes.map((q) => new Plate(unit * 2.4, unit * 0.95, (c, p) => {
      c.translate(unit * 1.2, unit * 0.8);
      c.scale(unit, unit);
      this.paintCloud(c, q, p);
    }));
    this.seaPlates = this.seaRows.map((_, i) => new Plate(w * 0.8, w * 0.8 * 0.22, (c, p) => this.paintSea(c, w * 0.8, i, p)));
    // The night is a long way up, so there is time to paint it between frames.
    const jobs: (() => void)[] = [];
    for (let k = 0; k < 5; k++) {
      jobs.push(() => this.air.at(k), () => this.hills.at(k));
      if (k < 3) jobs.push(() => this.bankPlate.at(k));
      for (const q of this.cloudPlates) jobs.push(() => q.at(k));
      if (k) for (const q of this.seaPlates) jobs.push(() => q.at(k));
    }
    jobs.push(() => (this.heaven ??= milkyWay(seeded(5))));
    const size = this.size, next = () => {
      if (this.size !== size || !jobs.length) return;
      jobs.shift()!();
      setTimeout(next, 30);
    };
    setTimeout(next, 200);
  }

  draw(c: Ctx, v: View, p: Palette, dt: number, title: boolean): void {
    this.time += dt;
    const { w, h } = v, night = Math.max(SCENE.night, clamp((v.camY - 11) / 9)), hour = hourAt(v.camY);
    this.prepare(w, h);
    // The far shore of the lake: the line everything hangs from.
    const shore = h * 0.705 + v.up * 0.1;
    const top = shore - h * RISE;
    this.sky(c, v, p, hour, shore, night, Math.min(shore + 2, top + this.hills.solid(hour) * h * RISE + 2));
    if (SCENE.sun === 'sun') rainbow(c, w, shore);
    c.fillStyle = p.water[0]; // the line where they meet
    c.fillRect(0, Math.floor(shore) - 1, w, 3);
    this.hills.draw(c, hour, 0, top, w, h * RISE);
    const base = h - 1.62 * v.scale + v.up * 0.5 + (v.open ?? 0) * h * 0.55 - (v.lift ?? 0), ground = Math.min(h + 1, v.floor ?? Infinity);
    const banked = !((v.open ?? 0) >= 0.97 || base - h * 0.24 >= h || hour.from >= 2);
    this.lake(c, v, p, hour, shore, night, banked ? Math.min(ground, base - h * 0.24 + this.bankPlate.solid(hour) * h * 0.3 + 2) : ground);
    this.bloom(c, v, hour, night);
    if (SCENE.flock === 'birds') this.birds(c, v, p);
    else if (SCENE.flock === 'fish') this.fish(c, v);
    if (SCENE.clouds) this.drawClouds(c, v, hour, title);
    if (SCENE.flying === 'balloons') this.balloons(c, v, p);
    else if (SCENE.flying !== 'none') this.floaters(c, v, p);
    if (SCENE.clouds) this.cloudSea(c, v, p, hour);
    if (!banked) return;
    // Going along the shore: every other length is turned round, so the ends always meet.
    const pan = v.pan ?? 0;
    for (let i = Math.floor(pan / w); i * w < pan + w; i++) {
      const back = i % 2 !== 0;
      c.save();
      c.translate((back ? i + 1 : i) * w - pan, 0);
      if (back) c.scale(-1, 1);
      this.bankPlate.draw(c, hour, 0, base - h * 0.24, w, h * 0.3, ground);
      c.restore();
    }
  }

  /** A small picture of the place, painted in one go. */
  thumb(c: Ctx, w: number, h: number): void {
    const { p } = LAYERS[0], shore = h * 0.56, r = seeded(3);
    for (let y = 0; y < shore; y++) { const u = Math.min(3.999, (y / shore) * 4), i = Math.floor(u); c.fillStyle = blend(p.sky[i], p.sky[i + 1], u - i); c.fillRect(0, y, w, 1.5); }
    if (SCENE.night) { c.fillStyle = '#ffffff'; for (let i = 0; i < 26; i++) { c.globalAlpha = SCENE.night * r(); c.fillRect(r() * w, r() * shore * 0.8, 1.3, 1.3); } c.globalAlpha = 1; }
    const R = h * 0.15, g = c.createLinearGradient(0, shore - R * 2.4, 0, shore - R * 0.2);
    g.addColorStop(0, p.sun[0]);
    g.addColorStop(1, p.sun[1]);
    c.fillStyle = g;
    c.beginPath();
    c.arc(w * SUN, shore - R * 1.5, R, 0, 7);
    c.fill();
    c.save(); // the horizon, as wide as the picture and a good deal taller than life
    c.beginPath();
    c.rect(0, 0, w, shore + 1);
    c.clip();
    const tall = h * 1.25;
    if (SCENE.range === 'peaks') { this.range(c, w, tall, this.far, FAR, shore, 0, p, 0.5, false); this.range(c, w, tall, this.near, NEAR, shore, 1, p, 0.16, true); }
    else paintRange(c, w, tall, shore, p, seeded(13));
    c.restore();
    const wet = c.createLinearGradient(0, shore, 0, h * 0.8), land = SCENE.dry ? [mixColor(p.lawn[0], p.haze, 0.5), p.lawn[0]] : [p.water[0], p.water[1]];
    wet.addColorStop(0, land[0]);
    wet.addColorStop(1, land[1]);
    c.fillStyle = wet;
    c.fillRect(0, shore, w, h - shore);
    c.save();
    c.translate(0, h * 0.86 - h * 0.24 * 1.25);
    c.scale(1, 1.25);
    this.paintBank(c, w, h, p);
    c.restore();
    c.fillStyle = p.lawn[0];
    c.beginPath();
    c.ellipse(w / 2, h * 1.06, w * 0.8, h * 0.2, 0, 0, 7);
    c.fill();
  }

  private sunAt(v: View): { x: number; y: number; R: number } {
    return { x: v.w * SUN, y: v.h * 0.44 + (Math.max(1.5, v.camY) - 3) * v.h * 0.0165, R: Math.min(v.w * 0.25, v.h * 0.17) };
  }

  private sky(c: Ctx, v: View, p: Palette, hour: Hour, shore: number, night: number, to: number): void {
    this.air.draw(c, hour, 0, 0, v.w, shore + 2, to);
    if (night > 0) this.heavens(c, v, p, night, to);

    const { x, y, R } = this.sunAt(v);
    if (y - R * 1.1 > shore + v.h * 0.02) return;
    const veil = 1 - 0.62 * SKY.rain - 0.3 * SKY.snow; // behind cloud
    this.shine(c, this.halo, hour, x, y, R * 2, veil * (1 - (SCENE.sun === 'bands' ? 0 : night) * 0.4), to);
    if (SCENE.sun === 'sun') c.globalAlpha = veil;
    const face = c.createLinearGradient(0, y - R, 0, y + R);
    face.addColorStop(0, p.sun[0]);
    face.addColorStop(1, p.sun[1]);
    c.fillStyle = face;
    c.beginPath();
    c.arc(x, y, R, 0, 7);
    if (SCENE.sun === 'bands') { // slices taken out of it, wider toward the bottom
      c.save();
      c.beginPath();
      for (let i = 0, t = -1.05; i <= 6; i++) {
        const cut = 0.08 + i * 0.16;
        c.rect(x - R * 1.1, y + t * R, R * 2.2, (cut - t) * R);
        t = cut + 0.02 + i * 0.014;
      }
      c.clip();
      c.beginPath();
      c.arc(x, y, R, 0, 7);
      c.fill();
      c.restore();
      return;
    }
    c.fill();
    c.globalAlpha = 1;
    if (SCENE.sun === 'sun') return;
    c.save();
    c.beginPath();
    c.arc(x, y, R, 0, 7);
    c.clip();
    if (SCENE.sun === 'planet') { // home, from a long way off
      c.fillStyle = '#58c46a';
      for (const [dx, dy, a, b, t] of [[-0.35, -0.3, 0.42, 0.3, 0.5], [0.35, 0.1, 0.36, 0.46, -0.3], [-0.45, 0.45, 0.26, 0.2, 0.2], [0.2, -0.75, 0.3, 0.14, 0]]) { c.beginPath(); c.ellipse(x + dx * R, y + dy * R, a * R, b * R, t, 0, 7); c.fill(); }
      c.fillStyle = '#ffffffd0';
      for (const [dx, dy, a, b] of [[0.1, -0.35, 0.6, 0.07], [-0.4, 0.12, 0.5, 0.06], [0.3, 0.6, 0.5, 0.07], [0, -0.96, 0.5, 0.12]]) { c.beginPath(); c.ellipse(x + dx * R, y + dy * R, a * R, b * R, -0.2, 0, 7); c.fill(); }
      c.fillStyle = '#04081e88';
      c.beginPath(); c.arc(x, y, R * 1.02, 0, 7); c.arc(x + R * 0.34, y - R * 0.26, R * 1.08, 0, 7, true); c.fill('evenodd');
    } else {
      c.fillStyle = mixColor(p.sun[1], p.sky[3], 0.3);
      for (const [dx, dy, q] of [[-0.35, -0.2, 0.24], [0.28, 0.32, 0.3], [0.3, -0.42, 0.13], [-0.3, 0.45, 0.14]]) { c.beginPath(); c.arc(x + dx * R, y + dy * R, q * R, 0, 7); c.fill(); }
    }
    c.restore();
  }

  /** Stars, the Milky Way, northern lights and a moon. */
  private heavens(c: Ctx, v: View, p: Palette, night: number, to: number): void {
    const { w, h, camY } = v, slide = camY * h * 0.006;
    c.globalCompositeOperation = 'screen';
    const deep = clamp((night - 0.35) / 0.65);
    if (deep > 0) {
      c.globalAlpha = deep * 0.9;
      const size = Math.max(w * 1.5, h * 0.95);
      const t = this.heaven, top = h * 0.3 - size / 2 + slide - h * 0.12, part = clamp((to - top) / size);
      if (t && part) c.drawImage(t, 0, 0, t.width, t.height * part, w * 0.5 - size / 2, top, size, size * part);
      if (camY > 11) this.aurora(c, v, clamp((camY - 14) / 6));
    }
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fff6e0';
    for (const s of this.stars) {
      c.globalAlpha = night * (0.35 + 0.65 * Math.abs(Math.sin(this.time * 0.7 + s.at)));
      c.beginPath();
      c.arc(s.x * w, ((s.y * 0.75 * h + slide) % (h * 0.75)), (s.s * w) / 400, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    this.shootingStar(c, v, night);
    if (camY < 11) return;

    // The moon comes down into view as you climb.
    const R = w * 0.085, x = w * 0.24, y = h * 0.29 - (23 - Math.min(26, camY)) * h * 0.034;
    if (y < 0) return;
    c.globalAlpha = clamp((y / h - 0.1) / 0.06); // clear of the numbers at the top
    const glow = c.createRadialGradient(x, y, R * 0.8, x, y, R * 4);
    glow.addColorStop(0, '#dfe6ff66');
    glow.addColorStop(1, '#dfe6ff00');
    c.fillStyle = glow;
    c.fillRect(x - R * 4, y - R * 4, R * 8, R * 8);
    c.fillStyle = '#fff6e0';
    c.beginPath();
    c.arc(x, y, R, 0, 7);
    c.fill();
    c.fillStyle = mixColor('#fff6e0', p.sky[2], 0.2);
    c.beginPath();
    for (const [dx, dy, q] of [[-0.35, -0.2, 0.24], [0.28, 0.32, 0.3], [0.3, -0.42, 0.13], [-0.3, 0.45, 0.14], [0.02, -0.02, 0.09]]) {
      c.moveTo(x + (dx + q) * R, y + dy * R);
      c.arc(x + dx * R, y + dy * R, q * R, 0, 7);
    }
    c.fill();
    c.globalAlpha = 1;
  }

  /** Curtains of light: many thin columns that sway, painted small and stretched, which is cheaper and softer. */
  private aurora(c: Ctx, v: View, deep: number): void {
    const t = this.time * 0.22, N = 90, w = 180, h = Math.round((w * v.h) / v.w), g = this.veil.getContext('2d')!;
    if (this.veil.height !== h) [this.veil.width, this.veil.height] = [w, h];
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < N; i++) {
        const u = i / N, a = u * 6 + k * 2.4;
        const y = h * (0.4 + k * 0.07) + h * 0.05 * Math.sin(a * 0.9 + t) + h * 0.022 * Math.sin(a * 2.3 - t * 1.7);
        const tall = h * (0.2 + 0.07 * Math.sin(a * 1.7 + t * 1.3 + k)) * (0.8 + 0.2 * Math.sin(i * 2.1 + t * 5));
        g.globalAlpha = (0.3 + 0.22 * Math.sin(a * 1.3 - t * 1.9)) * (0.75 + 0.25 * Math.sin(i * 1.7 + t * 3)) * Math.sin(Math.PI * clamp(u * 1.1 + 0.02));
        g.drawImage(this.curtain, k * 8, 0, 8, 128, u * w * 1.05 - w * 0.02, y - tall, (w * 1.05) / N + 1, tall);
      }
    }
    c.globalAlpha = deep;
    c.drawImage(this.veil, 0, 0, w, h * 0.62, 0, 0, v.w, v.h * 0.62);
  }

  private shootingStar(c: Ctx, v: View, night: number): void {
    const { w, h } = v, t = (this.time % 11) / 0.7, n = Math.floor(this.time / 11);
    if (t > 1 || night < 0.3) return;
    const x = w * (0.15 + ((n * 0.37) % 0.6) + t * 0.3), y = h * (0.12 + ((n * 0.23) % 0.2) + t * 0.1);
    const g = c.createLinearGradient(x - w * 0.16, y - h * 0.026, x, y);
    g.addColorStop(0, '#fff3d600');
    g.addColorStop(1, '#fff3d6');
    c.globalAlpha = night * Math.sin(Math.PI * t);
    c.strokeStyle = g;
    c.lineWidth = w / 190;
    c.beginPath();
    c.moveTo(x - w * 0.16, y - h * 0.026);
    c.lineTo(x, y);
    c.stroke();
    c.globalAlpha = 1;
  }

  private range(c: Ctx, w: number, h: number, shapes: Mountain[], spots: P3[], base: number, row: number, p: Palette, air: number, detail: boolean): void {
    const dark = mixColor(p.rock[row], p.haze, air * 0.35), lit = mixColor(p.lit[row], p.haze, air * 0.5);
    shapes.forEach((m, i) => {
      const [x, tall, wide] = spots[i];
      c.save();
      c.translate(x * w, base - tall * h);
      c.scale(x < SUN ? wide * w : -wide * w, tall * h); // the lit side faces the sun
      c.fillStyle = dark;
      c.fill(m.body);
      c.fillStyle = lit;
      c.fill(m.lit);
      c.fillStyle = mixColor(dark, lit, 0.5);
      c.fill(m.ribs);
      if (detail && tall > 0.2) {
        c.fillStyle = p.snow[1];
        c.fill(m.snow);
        c.fillStyle = p.snow[0];
        c.fill(m.snowLit);
      }
      c.restore();
    });
  }

  private mist(c: Ctx, w: number, p: Palette, top: number, deep: number, a: number): void {
    const g = c.createLinearGradient(0, top, 0, top + deep);
    g.addColorStop(0, alpha(p.haze, 0));
    g.addColorStop(1, alpha(p.haze, a));
    c.fillStyle = g;
    c.fillRect(0, top, w, deep + 2);
  }

  /** Still water: the sky upside down, the hills' dark edge, and a path of light under the sun. */
  private lake(c: Ctx, v: View, p: Palette, hour: Hour, shore: number, night: number, to: number): void {
    const { w, h } = v;
    if (shore > h) return;
    const deep = h * 0.17 + (v.up < 0 ? v.up * -0.07 : v.up * 0.16);
    if (SCENE.dry) return this.plain(c, v, p, shore, deep);
    const g = c.createLinearGradient(0, shore, 0, shore + deep);
    g.addColorStop(0, p.water[0]);
    g.addColorStop(0.5, p.water[1]);
    g.addColorStop(1, p.water[2]);
    c.fillStyle = g;
    c.fillRect(0, shore, w, Math.max(0, to - shore));
    // The mountains stand on their heads in it, broken up by ripples.
    c.save();
    c.beginPath();
    c.rect(0, shore, w, deep);
    c.clip();
    c.globalAlpha = 0.42;
    const tall = 0.62 + Math.max(-0.2, Math.min(0.5, v.up / h)) * 0.4;
    c.translate(0, shore);
    c.scale(1, -tall);
    this.hills.draw(c, hour, 0, -h * RISE, w, h * RISE);
    c.restore();
    const fade = c.createLinearGradient(0, shore, 0, shore + deep);
    fade.addColorStop(0.25, alpha(p.water[1], 0));
    fade.addColorStop(1, alpha(p.water[2], 0.95));
    c.fillStyle = fade;
    c.fillRect(0, shore, w, deep + 1);
    c.fillStyle = p.sky[3];
    c.beginPath();
    for (let i = 0; i < 26; i++) {
      const t = (i + 0.5) / 26, y = shore + deep * 1.2 * t ** 1.5 + 3, len = w * (0.06 + 0.13 * t) * (1 + 0.3 * Math.sin(this.time * 0.6 + i));
      bar(c, ((i * 0.387) % 1) * w * 1.15 - w * 0.1 + Math.sin(this.time * 0.25 + i * 3) * w * 0.02, y, len, h * (0.0008 + 0.0016 * t));
    }
    c.globalAlpha = 0.34;
    c.fill();
    c.globalAlpha = 1;
    if (SCENE.range !== 'volcano') this.boat(c, v, p, shore, deep);
    // A path of light under the sun, or the moon once it is out: a bright heart that breaks up toward us.
    const sun = this.sunAt(v), set = clamp((sun.y - sun.R * 0.3 - shore) / (h * 0.08)), R = sun.R * (1 - set * 0.55);
    const at = set > 0.5 ? w * 0.24 : sun.x, strength = Math.abs(set - 0.5) * 2;
    if (set > 0.5 && night < 0.4) return;
    c.fillStyle = set > 0.5 ? '#eef0ff' : p.sun[0];
    c.beginPath();
    const rows = 20;
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.3) / rows, y = shore + deep * 1.1 * t ** 1.4 + 2, thick = h * (0.0012 + 0.0034 * t);
      const s = Math.sin(this.time * (0.9 + (i % 5) * 0.21) + i * 2.4), q = Math.sin(this.time * (0.7 + (i % 3) * 0.3) + i * 4.1);
      const len = R * (1.15 - 0.35 * t) * (0.62 + 0.38 * s * s);
      bar(c, at + q * R * 0.16 - len / 2, y, len, thick);
      if (i % 2) bar(c, at + (q > 0 ? 1 : -1) * R * (0.62 + 0.3 * t) - len * 0.17, y + thick * 1.5, len * 0.34 * Math.abs(q), thick * 0.7);
    }
    c.globalAlpha = 0.85 * strength;
    c.fill();
    c.globalAlpha = 1;
  }

  /** Open country where the lake would be. */
  private plain(c: Ctx, v: View, p: Palette, shore: number, deep: number): void {
    const { w, h } = v, near = mixColor(p.lawn[0], p.lawn[1], 0.35), g = c.createLinearGradient(0, shore, 0, shore + deep * 1.3);
    g.addColorStop(0, mixColor(p.lawn[0], p.haze, 0.6));
    g.addColorStop(1, near);
    c.fillStyle = g;
    c.fillRect(0, shore, w, h - shore + 1);
    if (SCENE.ground === 'grid') { // lines running away to where they meet, and coming on
      c.strokeStyle = p.lit[0];
      c.lineWidth = w / 260;
      c.beginPath();
      for (let i = -16; i <= 16; i++) { c.moveTo(w / 2 + i * w * 0.05, shore); c.lineTo(w / 2 + i * w * 0.42, h); }
      const go = (this.time * 0.25) % 1;
      for (let i = 0; i < 14; i++) { const y = shore + (h - shore) * ((i + go) / 14) ** 2.2; c.moveTo(0, y); c.lineTo(w, y); }
      c.globalAlpha = 0.75;
      c.stroke();
      c.globalAlpha = 1;
      return;
    }
    const rows = SCENE.range === 'fields';
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.4) / 7, y = shore + deep * 1.35 * t ** 1.4;
      c.fillStyle = rows ? mixColor(i % 2 ? '#8a5ad8' : '#b48af0', p.haze, 0.45 * (1 - t)) : i % 2 ? mixColor(p.lawn[0], '#ffffff', 0.16) : mixColor(p.lawn[1], p.haze, 0.45);
      c.globalAlpha = rows ? 0.9 : 0.5;
      c.beginPath();
      c.moveTo(0, y + h);
      for (let k = 0; k <= 24; k++) c.lineTo((k / 24) * w, y + Math.sin(k * 0.5 + i * 2.1) * h * 0.005 * (0.5 + t * 1.6));
      c.lineTo(w, y + h);
      c.fill();
      this.lying(c, v, p, i, t, y);
    }
    c.globalAlpha = 1;
  }

  /** What lies about on one band of open country, bigger the nearer it is. Each band is a fill or two. */
  private lying(c: Ctx, v: View, p: Palette, i: number, t: number, y: number): void {
    const { w, h } = v, { range } = SCENE, s = w * (0.012 + 0.034 * t), at = (k: number, n: number) => (((k + 0.5) / n + i * 0.137 + 0.06 * Math.sin(k * 7.3 + i * 3)) % 1) * w, low = (k: number) => y + h * (0.012 + 0.03 * t * Math.abs(Math.sin(k * 4.7 + i)));
    const ovals = (color: string, n: number, wide: number, high: number, dx = 0, dy = 0) => {
      c.fillStyle = color;
      c.beginPath();
      for (let k = 0; k < n; k++) { const x = at(k, n) + dx * s, q = low(k) + dy * s, r = s * (0.7 + 0.5 * Math.abs(Math.sin(k * 2.9 + i))); c.moveTo(x + r * wide, q); c.ellipse(x, q, r * wide, r * high, 0, 0, 7); }
      c.fill();
    };
    c.globalAlpha = 0.35 + 0.55 * t;
    if (range === 'craters') {
      ovals(mixColor(p.lawn[1], '#ffffff', 0.45), 4, 1.5, 0.42);
      ovals(mixColor(p.lawn[1], '#1a1f48', 0.25), 4, 1.3, 0.34, 0.05, 0.1);
    } else if (range === 'mesa') {
      ovals(mixColor(p.lawn[1], '#5a2a1c', 0.3), 5, 1.1, 0.2, 0.2, 0.26);
      ovals(mixColor(p.lawn[0], '#b8683f', 0.55), 5, 0.7, 0.36);
    } else if (range === 'reef') {
      c.strokeStyle = mixColor(p.leaf[0], p.lawn[1], 0.35);
      c.lineWidth = s * 0.22;
      c.lineCap = 'round';
      c.beginPath();
      for (let k = 0; k < 6; k++) for (const d of [-0.5, 0, 0.5]) { const x = at(k, 6) + d * s, q = low(k), tall = s * (2.1 - Math.abs(d)); c.moveTo(x, q); c.quadraticCurveTo(x - s * 0.3, q - tall * 0.5, x + Math.sin(this.time * 0.9 + k + d) * s * 0.5 + d * s * 0.6, q - tall); }
      c.stroke();
    } else if (range === 'fields') { // bushes in rows
      ovals('#6a40b8', 14, 0.9, 0.4, 0, 0.1);
      ovals('#c9a4ff', 14, 0.62, 0.26, 0.15, -0.05);
    }
    c.globalAlpha = 1;
  }

  /** A few fish going by together. */
  private fish(c: Ctx, v: View): void {
    const { w } = v;
    for (let i = 0; i < 9; i++) {
      const way = i % 3 ? 1 : -1, x = ((((this.time * 0.035 * way * (1 + (i % 4) * 0.2) + i * 0.29) % 1.3) + 1.3) % 1.3 - 0.15) * w, s = w * (0.018 + (i % 3) * 0.008);
      const y = this.farY(v, 2.6 + i * 1.7, 0.4) + Math.sin(this.time * 0.8 + i) * s * 0.5, wag = Math.sin(this.time * 6 + i) * 0.35;
      c.fillStyle = ['#ffb03a', '#ff6f8f', '#ffe15c', '#8af0e0'][i % 4];
      c.beginPath();
      c.ellipse(x, y, s, s * 0.5, 0, 0, 7);
      c.moveTo(x - way * s * 0.8, y);
      c.lineTo(x - way * s * 1.6, y - s * (0.5 + wag));
      c.lineTo(x - way * s * 1.6, y + s * (0.5 - wag));
      c.fill();
      c.fillStyle = '#12203c';
      c.beginPath();
      c.arc(x + way * s * 0.55, y - s * 0.1, s * 0.1, 0, 7);
      c.fill();
    }
  }

  /** Other things to climb past where balloons would be out of place. */
  private floaters(c: Ctx, v: View, p: Palette): void {
    const { w, h } = v, many = SCENE.flying === 'lanterns' ? 9 : 4;
    for (let i = 0; i < many; i++) {
      const height = 6.5 + i * (SCENE.flying === 'lanterns' ? 1.9 : 4.4), r = w * (SCENE.flying === 'lanterns' ? 0.018 + 0.008 * (i % 3) : 0.05 + 0.018 * (i % 2));
      const x = (((i * 0.37 + 0.14 + Math.sin(this.time * 0.08 + i) * 0.05) % 0.84) + 0.08) * w, y = this.farY(v, height, 0.5) + Math.sin(this.time * 0.6 + i * 2) * r * 0.25;
      if (y < -r * 3 || y > h + r * 3) continue;
      const fade = clamp((y / h - 0.14) / 0.06);
      if (!fade) continue;
      c.save();
      c.globalAlpha = fade;
      c.translate(x, y);
      if (SCENE.flying === 'donuts') {
        c.rotate(Math.sin(this.time * 0.3 + i) * 0.3);
        for (const [q, k, dy] of [['#d99a5a', 1, 0.08], [['#ff8fbc', '#8a5038', '#8ae0d0', '#ffe08a'][i % 4], 0.92, 0]] as const) { c.strokeStyle = mixColor(q, p.haze, 0.1); c.lineWidth = r * 0.72 * k; c.beginPath(); c.ellipse(0, dy * r, r * 0.72, r * 0.6, 0, 0, 7); c.stroke(); }
        for (let k = 0; k < 12; k++) { const a = k * 0.55; c.fillStyle = ['#ffffff', '#ffe15c', '#5fd0c0', '#a06bff'][k % 4]; c.save(); c.translate(Math.cos(a) * r * (0.62 + 0.2 * (k % 2)), Math.sin(a) * r * 0.62); c.rotate(k * 1.3); c.fillRect(-r * 0.1, -r * 0.03, r * 0.2, r * 0.06); c.restore(); }
      } else if (SCENE.flying === 'saucers') {
        c.rotate(Math.sin(this.time * 0.8 + i) * 0.12);
        c.fillStyle = '#9af0ff'; c.beginPath(); c.ellipse(0, -r * 0.18, r * 0.46, r * 0.48, 0, Math.PI, 0); c.fill();
        c.fillStyle = '#6a7098'; c.beginPath(); c.ellipse(0, r * 0.05, r * 1.1, r * 0.3, 0, 0, 7); c.fill();
        c.fillStyle = '#c8d0ea'; c.beginPath(); c.ellipse(0, -r * 0.03, r * 1.1, r * 0.24, 0, 0, 7); c.fill();
        for (let k = -2; k <= 2; k++) { c.fillStyle = (Math.floor(this.time * 3) + k) % 2 ? '#ffd34f' : '#ff6f9f'; c.beginPath(); c.arc(k * r * 0.38, r * (0.08 - Math.abs(k) * 0.02), r * 0.075, 0, 7); c.fill(); }
      } else if (SCENE.flying === 'jellies') {
        const beat = 1 + 0.12 * Math.sin(this.time * 2 + i * 2), q = ['#ff9fd0', '#c0a0ff', '#ffd0a0', '#a0f0e8'][i % 4];
        c.strokeStyle = q; c.lineWidth = r * 0.07; c.lineCap = 'round'; c.globalAlpha = fade * 0.7;
        c.beginPath(); for (let k = -2; k <= 2; k++) { c.moveTo(k * r * 0.28, 0); c.bezierCurveTo(k * r * 0.3 + Math.sin(this.time * 2 + k) * r * 0.2, r * 0.6, k * r * 0.2 - Math.sin(this.time * 2 + k) * r * 0.2, r * 1, k * r * 0.26, r * 1.5); } c.stroke();
        c.globalAlpha = fade * 0.86; c.fillStyle = q; c.beginPath(); c.ellipse(0, 0, r * 0.8 * beat, r * 0.78 / beat, 0, Math.PI, 0); c.quadraticCurveTo(r * 0.4, r * 0.22, 0, r * 0.06); c.quadraticCurveTo(-r * 0.4, r * 0.22, -r * 0.8 * beat, 0); c.fill();
        c.fillStyle = '#ffffff66'; c.beginPath(); c.ellipse(r * 0.28, -r * 0.4, r * 0.16, r * 0.22, 0.5, 0, 7); c.fill();
      } else { // paper lanterns
        const tall = r * 1.3;
        c.rotate(Math.sin(this.time * 0.7 + i) * 0.1);
        c.fillStyle = '#ffb04a40'; c.beginPath(); c.arc(0, 0, r * 2.2, 0, 7); c.fill();
        c.fillStyle = '#ff8f3a'; c.beginPath(); c.moveTo(-r * 0.6, tall * 0.7); c.quadraticCurveTo(-r * 1.15, -tall * 0.5, -r * 0.6, -tall * 0.8); c.lineTo(r * 0.6, -tall * 0.8); c.quadraticCurveTo(r * 1.15, -tall * 0.5, r * 0.6, tall * 0.7); c.fill();
        c.fillStyle = '#ffdf8a'; c.beginPath(); c.ellipse(0, tall * 0.2, r * 0.5, tall * 0.5, 0, 0, 7); c.fill();
      }
      c.restore();
    }
  }

  /** One small sail going slowly across. */
  private boat(c: Ctx, v: View, p: Palette, shore: number, deep: number): void {
    const { w, h } = v, s = w * 0.03, x = w * (((this.time * 0.0035 + 0.3) % 1.3) - 0.15), y = shore + deep * 0.16 + h * 0.008;
    c.save();
    c.translate(x, y);
    for (const flip of [-0.8, 1]) {
      c.save();
      c.scale(s, s * flip);
      c.rotate(Math.sin(this.time * 0.9) * 0.04);
      c.globalAlpha = flip < 0 ? 0.3 : 1;
      c.fillStyle = p.cloud[0];
      c.beginPath();
      c.moveTo(0.02, -1.35);
      c.quadraticCurveTo(0.62, -0.75, 0.66, -0.24);
      c.lineTo(0.02, -0.24);
      c.fill();
      c.fillStyle = p.cloud[1];
      c.beginPath();
      c.moveTo(-0.05, -1.15);
      c.quadraticCurveTo(-0.34, -0.6, -0.5, -0.24);
      c.lineTo(-0.05, -0.24);
      c.fill();
      c.fillStyle = p.bank[0];
      c.beginPath();
      c.moveTo(-0.66, -0.16);
      c.lineTo(0.74, -0.16);
      c.quadraticCurveTo(0.6, 0.06, 0.4, 0.06);
      c.lineTo(-0.44, 0.06);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /** Glow round the sun, spilling over the edges of whatever stands in front of it. */
  private bloom(c: Ctx, v: View, hour: Hour, night: number): void {
    const { x, y, R } = this.sunAt(v);
    this.shine(c, this.glow, hour, x, y, R * 2.2, 1 - night * 0.6);
  }

  /** A round light, added to what is there. */
  private shine(c: Ctx, light: Plate, hour: Hour, x: number, y: number, reach: number, power: number, to = Infinity): void {
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = power;
    light.draw(c, hour, x - reach, y - reach, reach * 2, reach * 2, to);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  private birds(c: Ctx, v: View, p: Palette): void {
    const { w } = v;
    c.strokeStyle = mixColor(p.rock[2], p.haze, 0.15);
    c.lineWidth = w / 240;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2);
      const x = (((this.time * 0.02 + 0.2) % 1.6) - 0.3 - row * 0.042) * w, y = this.farY(v, 5.4, 0.4) + side * row * w * 0.018;
      const glide = clamp(Math.sin(this.time * 0.8 - row * 0.3) * 2 + 0.6), flap = Math.sin(this.time * 7 - row * 0.7) * 0.55 * glide + 0.25, s = w * 0.015;
      c.moveTo(x - s, y - flap * s);
      c.quadraticCurveTo(x - s * 0.4, y - s * 0.3, x, y);
      c.quadraticCurveTo(x + s * 0.4, y - s * 0.3, x + s, y - flap * s);
    }
    c.stroke();
  }

  /** Where something at this height and depth sits on screen. Far things move less as the view climbs. */
  private farY(v: View, height: number, depth: number): number {
    return v.h / 2 + (v.camY - height) * v.scale * depth;
  }

  private drawClouds(c: Ctx, v: View, hour: Hour, title: boolean): void {
    const { w, h, scale } = v, clear = title ? 0.34 : 0.17; // thinner at the top, where the words are
    for (const k of this.clouds) {
      const y = this.farY(v, k.y, k.depth) - h * 0.1, s = scale * k.s * (0.5 + k.depth);
      const fade = Math.min(1, (y / h - clear) / 0.14);
      if (fade <= 0 || y > h + s) continue;
      const span = w + s * 2.6, x = ((((k.x * span + this.time * scale * 0.06 * k.depth) % span) + span) % span) - s * 1.3;
      c.globalAlpha = fade * Math.min(1, 0.5 + k.depth * 0.65);
      this.cloudPlates[k.kind].draw(c, hour, x - s * 1.2, y - s * 0.8, s * 2.4, s * 0.95);
    }
    c.globalAlpha = 1;
  }

  /** Three tones, each melting into the air at the bottom. */
  private paintCloud(c: Ctx, { puffs }: Cloud, p: Palette): void {
    puffs.forEach((q, n) => {
      const color = mixColor(p.cloud[2 - n], p.haze, 0.14 - n * 0.04), g = c.createLinearGradient(0, -0.5, 0, [0.1, 0.02, -0.06][n]);
      g.addColorStop([0.55, 0.4, 0.3][n], color);
      g.addColorStop(1, alpha(color, 0));
      c.fillStyle = g;
      c.fill(q);
    });
  }

  /** High up, a floor of cloud closes over the valley. */
  private cloudSea(c: Ctx, v: View, p: Palette, hour: Hour): void {
    const { w, h, camY } = v, in_ = clamp((camY - 7.5) / 5);
    if (in_ <= 0) return;
    for (let i = 0; i < 5; i++) {
      const y = h * (1.13 - in_ * 0.29 + i * 0.05) + (camY - 12) * h * 0.004 * (i + 1);
      if (y > h * 1.1) continue;
      const drift = Math.sin(this.time * 0.03 * (i + 1) + i * 2) * 0.06 * w;
      c.globalAlpha = Math.min(1, in_ * 1.6);
      this.seaPlates[i].draw(c, hour, drift - w * 0.15, y - w * 0.13, w * 1.3, w * 1.3 * 0.22);
      c.fillStyle = mixColor(p.cloud[2], p.haze, Math.max(0, 0.42 - i * 0.13));
      c.fillRect(0, y + w * 0.154, w, i < 4 ? h * 0.12 : h);
    }
    c.globalAlpha = 1;
  }

  /** One row: puffs across the top of a solid bank. `w` is 1.3 screens wide. */
  private paintSea(c: Ctx, w: number, i: number, p: Palette): void {
    const mixes = [p.cloud[2], p.cloud[1], p.cloud[0]].map((q) => mixColor(q, p.haze, Math.max(0, 0.42 - i * 0.13)));
    c.scale(w / 1.3, w / 1.3);
    c.translate(0.15, 0.13);
    c.fillStyle = mixes[0];
    c.fillRect(-0.15, 0, 1.3, 1);
    this.seaRows[i].forEach((q, n) => {
      const g = c.createLinearGradient(0, -0.09 - i * 0.012, 0, 0.07 - n * 0.03);
      g.addColorStop(0.3, mixes[n]);
      g.addColorStop(1, n ? alpha(mixes[n], 0) : mixes[n]);
      c.fillStyle = g;
      c.fill(q);
    });
  }

  /** Hot-air balloons to climb up to. */
  private balloons(c: Ctx, v: View, p: Palette): void {
    const { w, h } = v;
    for (const [at, height, depth, size, hue] of BALLOONS) {
      const r = size * w, x = (at + Math.sin(this.time * 0.07 + height) * 0.05) * w;
      const y = this.farY(v, height, depth) + Math.sin(this.time * 0.5 + height) * r * 0.12;
      if (y < -r * 2 || y > h + r * 2) continue;
      const far = 0.34 - depth * 0.4, main = mixColor(hue, p.haze, far), pale = mixColor('#fff3d6', p.haze, far), dark = mixColor(p.bank[0], p.haze, far);
      c.save();
      c.globalAlpha = clamp((y / h - 0.14) / 0.06); // not across the numbers at the top
      c.translate(x, y);
      c.rotate(Math.sin(this.time * 0.4 + height) * 0.035);
      c.strokeStyle = dark;
      c.lineWidth = r * 0.04;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * r * 0.24, r * 1.22);
        c.lineTo(s * r * 0.15, r * 1.66);
      }
      c.stroke();
      c.fillStyle = mixColor('#a8693f', p.bank[0], 0.25);
      c.beginPath();
      c.roundRect(-r * 0.17, r * 1.62, r * 0.34, r * 0.26, r * 0.06);
      c.fill();
      // Gores of the envelope: nested ellipses, then light from the sun's side.
      const skin = new Path2D();
      skin.arc(0, 0, r, Math.PI * 0.86, Math.PI * 0.14);
      skin.quadraticCurveTo(r * 0.62, r * 0.95, r * 0.24, r * 1.26);
      skin.lineTo(-r * 0.24, r * 1.26);
      skin.quadraticCurveTo(-r * 0.62, r * 0.95, Math.cos(Math.PI * 0.86) * r, Math.sin(Math.PI * 0.86) * r);
      c.fillStyle = main;
      c.fill(skin);
      c.clip(skin);
      [0.8, 0.55, 0.22].forEach((k, i) => {
        c.fillStyle = i % 2 ? main : pale;
        c.beginPath();
        c.ellipse(0, r * 0.12, r * k, r * 1.3, 0, 0, 7);
        c.fill();
      });
      const g = c.createRadialGradient(r * (x < v.w * SUN ? 0.5 : -0.5), -r * 0.35, r * 0.1, 0, r * 0.1, r * 1.35);
      g.addColorStop(0, alpha(p.sun[0], 0.35));
      g.addColorStop(0.45, alpha(p.sun[0], 0));
      g.addColorStop(1, alpha(p.bank[0], 0.5));
      c.fillStyle = g;
      c.fillRect(-r * 1.1, -r * 1.1, r * 2.2, r * 2.6);
      c.restore();
    }
  }

  /** The near bank and its pines, just behind the lawn. The waterline is 0.24 h down. */
  private paintBank(c: Ctx, w: number, h: number, p: Palette): void {
    const base = h * 0.24;
    for (const row of [0, 1]) {
      const dark = row ? p.bank[0] : mixColor(p.bank[0], p.haze, 0.22);
      const y = base - (1 - row) * h * 0.012;
      for (const t of this.bank) {
        if (t.row !== row) continue;
        const short = SCENE.trees.includes('rock') && SCENE.trees[t.kind % SCENE.trees.length] === 'rock' ? 0.55 : 1;
        const s = t.s * h * 1.15 * short, tree = this.tree(t.kind);
        c.save();
        c.translate(t.x * w, y + h * 0.012);
        c.scale(t.x < SUN ? s : -s, s);
        if (tree.trunk) { c.fillStyle = SCENE.trees[0] === 'lolly' ? '#fff6ee' : dark; c.fill(tree.trunk); }
        c.fillStyle = row ? p.leaf[0] : mixColor(p.leaf[0], p.haze, 0.22);
        c.fill(tree.body);
        c.fillStyle = SCENE.trees[t.kind % SCENE.trees.length] === 'lamp' ? '#ffe9a8' : row ? p.leaf[1] : mixColor(p.leaf[1], p.haze, 0.2);
        c.fill(tree.lit);
        c.restore();
      }
      c.fillStyle = dark;
      c.beginPath();
      c.moveTo(0, h);
      for (let i = 0; i <= 30; i++) {
        const u = i / 30;
        c.lineTo(u * w, y - h * (0.004 + 0.022 * Math.abs(u - 0.5) ** 1.3 * 2) - Math.sin(u * 11 + row * 2) * h * 0.003);
      }
      c.lineTo(w, h);
      c.fill();
    }
  }
}

function bar(c: Ctx, x: number, y: number, w: number, t: number): void {
  c.moveTo(x, y);
  c.quadraticCurveTo(x + w / 2, y - t, x + w, y);
  c.quadraticCurveTo(x + w / 2, y + t, x, y);
}

/** A soft diagonal river of small stars, painted once. */
/** Fills a small canvas dot by dot. `at` gets 0 to 1 across and down, and gives a colour and how solid it is. */
function dots(c: Ctx, w: number, h: number, at: (x: number, y: number) => [string, number]): void {
  const d = c.createImageData(w, h);
  for (let i = 0, y = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const [color, a] = at((x + 0.5) / w, (y + 0.5) / h), n = parseInt(color.slice(1, 7), 16);
      d.data.set([n >> 16, (n >> 8) & 255, n & 255, a * 255], i);
    }
  }
  c.putImageData(d, 0, 0);
}

/** A round light from colours at distances from the middle. */
function light(c: Ctx, stops: [number, string, number][]): void {
  // One row of answers, looked up by distance.
  const row = Array.from({ length: 257 }, (_, n): [string, number] => {
    const r = n / 256, i = stops.findIndex(([at]) => at >= r);
    if (i < 1) return [stops[0][1], stops[0][2]];
    const [a, from, x] = stops[i - 1], [b, to, y] = stops[i], t = (r - a) / (b - a);
    return [blend(from, to, t), x + (y - x) * t];
  });
  dots(c, 256, 256, (x, y) => row[Math.min(256, Math.round(Math.hypot(x - 0.5, y - 0.5) * 512))]);
}

function milkyWay(r: () => number): HTMLCanvasElement {
  const S = 1024, t = document.createElement('canvas');
  t.width = t.height = S;
  const c = t.getContext('2d')!;
  c.translate(S / 2, S / 2);
  c.rotate(-0.95);
  const gauss = () => (r() + r() + r() + r() - 2) / 2;
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * S * 1.2, y = gauss() * S * 0.13, q = 40 + r() * 90, edge = 1 - Math.min(1, Math.abs(x) / (S * 0.52));
    const g = c.createRadialGradient(x, y, 0, x, y, q);
    g.addColorStop(0, ['#6f7be0', '#a86fd0', '#4f9fd8'][i % 3] + Math.round(30 * edge).toString(16).padStart(2, '0'));
    g.addColorStop(1, '#00000000');
    c.fillStyle = g;
    c.fillRect(x - q, y - q, q * 2, q * 2);
  }
  for (let i = 0; i < 1500; i++) {
    const wide = i % 3 === 0, x = (r() - 0.5) * S * 1.3, y = wide ? (r() - 0.5) * S * 1.3 : gauss() * S * 0.17;
    c.globalAlpha = 0.25 + r() * 0.65;
    c.fillStyle = ['#ffffff', '#cfd8ff', '#ffe9c8'][i % 3];
    c.beginPath();
    c.arc(x, y, 0.35 + r() ** 4 * 1.5, 0, 7);
    c.fill();
  }
  return t;
}

/** Two columns of light, green and violet, faded along their length. */
function strip(stops: P[]): HTMLCanvasElement {
  const t = document.createElement('canvas');
  t.width = 16;
  t.height = 128;
  const c = t.getContext('2d')!;
  dots(c, 16, 128, (x, y) => {
    const i = Math.max(1, stops.findIndex(([at]) => at >= y)), [a, from] = stops[i - 1], [b, to] = stops[i];
    return [blend('#b06bff', x < 0.5 ? '#5fffc0' : '#8f9bff', clamp((y - 0.18) / 0.48)), from + ((to - from) * (y - a)) / (b - a)];
  });
  return t;
}
