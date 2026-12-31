import type { Vec } from '../sim/body';
import { CLIFF, EDGE } from '../sim/dive';
import { mixColor, type Hour, type Palette } from './palette';
import { Plate } from './plates';
import { SCENE } from './scenery';

type Ctx = CanvasRenderingContext2D;
const TOP = -1.45; // m, the top of the rock
const LIP = -1.75; // where the turf hanging over it ends
const BROW = 0.75; // m, the strip of earth and hanging grass under the turf
const LEFT = -6;
const RIGHT = EDGE + 1.1;
const FOOT = -CLIFF - 0.7;
const SEA = -CLIFF;

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Where the rock ends at a height: craggy, cut away underneath, with a foot of boulders. */
function wall(y: number): number {
  const d = -y;
  return EDGE - 0.02 - 0.028 * d + 0.13 * Math.sin(d * 1.9 + 0.6) + 0.07 * Math.sin(d * 4.7) + 0.7 * Math.max(0, (d - CLIFF + 1.5) / 1.5) ** 2;
}

/** The cliff, the falling air, and everything the water does. In metres with y up, like the rest of the scene. */
export class Cliff {
  private rock!: Plate;
  private brow!: Plate;
  private away = 0; // m the edge stands further off, and its underside lower, while the view is in the meadow
  private drops: { x: number; y: number; vx: number; vy: number; s: number }[] = [];
  private rings: { x: number; age: number; big: number }[] = [];
  private jet: { x: number; age: number; tall: number; wide: number } | null = null;
  private fan: { x: number; age: number; power: number } | null = null;
  private bubbles: { x: number; y: number; s: number; age: number }[] = [];
  private r = seeded(11);
  private gusts = Array.from({ length: 22 }, () => ({ x: this.r(), y: this.r(), long: 0.5 + this.r() * 0.9 }));

  /** `m` is px per metre. */
  resize(m: number): void {
    const q = m * 0.7, w = (RIGHT - LEFT) * q, h = (TOP - FOOT) * q;
    this.rock = new Plate(w, h, (c, p) => {
      c.setTransform(q, 0, 0, -q, -LEFT * q, TOP * q);
      this.paint(c, p);
    }, true);
    const n = m * 0.9;
    this.brow = new Plate((RIGHT - LEFT) * n, BROW * n, (c, p) => {
      c.setTransform(n, 0, 0, -n, -LEFT * n, 0);
      this.paintBrow(c, p);
    }, true);
  }

  /** Flat-shaded slabs, lit from the right like the mountains. */
  private paint(c: Ctx, p: Palette): void {
    const r = seeded(4), shade = mixColor(p.rock[1], p.bank[0], 0.42), mid = mixColor(shade, p.lit[1], 0.24), lit = mixColor(p.lit[1], p.rock[1], 0.12);
    const face = new Path2D();
    face.moveTo(LEFT, TOP);
    face.lineTo(wall(TOP), TOP);
    for (let y = TOP; y >= FOOT; y -= 0.3) face.lineTo(wall(y) + (r() - 0.5) * 0.1, y);
    face.lineTo(LEFT, FOOT);
    c.fillStyle = shade;
    c.fill(face);
    c.save();
    c.clip(face);
    // Slabs across the front.
    for (let i = 0; i < 120; i++) {
      const x = LEFT + r() * (EDGE - LEFT), y = TOP - r() * (TOP - FOOT), w = 0.35 + r() * 1.1, h = 0.25 + r() * 0.8;
      c.globalAlpha = 0.25 + r() * 0.35;
      c.fillStyle = r() < 0.55 ? mid : mixColor(shade, p.bank[0], 0.35);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w, y - 0.06 - r() * 0.12);
      c.lineTo(x + w * (0.6 + r() * 0.3), y - h);
      c.lineTo(x - w * 0.12, y - h * (0.5 + r() * 0.3));
      c.fill();
    }
    c.globalAlpha = 1;
    // The side that faces the sun.
    const inner = (y: number) => wall(y) - 0.42 - 0.22 * Math.sin(y * 1.3) - 0.12 * Math.sin(y * 3.7);
    c.fillStyle = lit;
    c.beginPath();
    c.moveTo(wall(TOP) + 0.4, TOP);
    for (let y = TOP; y >= FOOT; y -= 0.3) c.lineTo(wall(y) + 0.3, y);
    for (let y = FOOT; y <= TOP; y += 0.45) c.lineTo(inner(y) + (r() - 0.5) * 0.24, y);
    c.fill();
    for (let i = 0; i < 26; i++) { // gullies cut into the light
      const y = TOP - 0.3 - (i / 26) * (TOP - FOOT - 0.6), x = inner(y);
      c.fillStyle = i % 3 ? mixColor(lit, shade, 0.4) : mid;
      c.globalAlpha = 0.8;
      c.beginPath();
      c.moveTo(x - 0.05, y + 0.1);
      c.lineTo(x + 0.18 + r() * 0.3, y - 0.12);
      c.lineTo(x + 0.05 + r() * 0.1, y - 0.42 - r() * 0.2);
      c.fill();
    }
    // Ledges with a little green, and shade under the turf.
    c.globalAlpha = 1;
    if (SCENE.ground === 'grass') for (let i = 0; i < 9; i++) {
      const y = TOP - 1.2 - i * 1.45 - r() * 0.5, x = wall(y) - 0.2 - r() * 1.7;
      c.fillStyle = mixColor(p.bank[1], p.lawn[0], 0.35 + r() * 0.3);
      c.beginPath();
      for (let k = 0; k < 5; k++) c.ellipse(x + (k - 2) * 0.12, y + 0.03 * Math.sin(k * 2), 0.13, 0.05 + r() * 0.05, 0, 0, 7);
      c.fill();
      c.lineWidth = 0.022;
      c.strokeStyle = c.fillStyle;
      c.beginPath();
      for (let k = 0; k < 5; k++) {
        c.moveTo(x + (k - 2) * 0.13, y);
        c.quadraticCurveTo(x + (k - 2) * 0.15, y + 0.15, x + (k - 2) * 0.14 + 0.04, y + 0.16 + r() * 0.2);
      }
      c.stroke();
    }
    const under = c.createLinearGradient(0, TOP, 0, TOP - 0.7);
    under.addColorStop(0, p.bank[0] + 'b0');
    under.addColorStop(1, p.bank[0] + '00');
    c.fillStyle = under;
    c.fillRect(LEFT, TOP - 0.7, RIGHT - LEFT, 0.7);
    // Wet and dark at the waterline.
    const wet = c.createLinearGradient(0, SEA + 1.3, 0, SEA);
    wet.addColorStop(0, p.water[2] + '00');
    wet.addColorStop(1, p.water[2] + 'd0');
    c.fillStyle = wet;
    c.fillRect(LEFT, FOOT, RIGHT - LEFT, SEA + 1.3 - FOOT);
    c.restore();
  }

  /** `open` 0..1 is how far the view has come over from the meadow. `wide` is half the view, in m. */
  set(open: number, wide: number): void {
    this.away = (1 - open) * Math.max(1.2, wide + 0.7 - EDGE);
  }

  /** Where the ground ends. */
  get edge(): number {
    return EDGE + this.away;
  }

  /** The height of the turf's underside. */
  get under(): number {
    return LIP - this.away * 1.4;
  }

  /** The turf's outline on the cliff top, to clip the lawn with: a rounded shoulder on the right, then the underside. */
  turf(c: Ctx, top: number): void {
    const x = this.edge, low = LIP - this.away * 1.4;
    c.beginPath();
    c.moveTo(LEFT - 4, top + 0.6);
    c.lineTo(x - 0.62, top + 0.6);
    c.lineTo(x - 0.62, top);
    c.bezierCurveTo(x - 0.28, top - 0.02, x - 0.06, top - 0.16, x + 0.02, top - 0.42);
    c.bezierCurveTo(x + 0.1, top - 0.66, x + 0.12, top - 0.86, x + 0.03, low + 0.02);
    c.lineTo(LEFT - 4, low + 0.02);
    c.closePath();
  }

  /** The grass that hangs over the edge, in front of the rock. `top` is the far edge of the lawn. */
  overhang(c: Ctx, hour: Hour, top: number, p: Palette, wind: number): void {
    c.save();
    c.transform(1, 0, 0, -1, LEFT + this.away, LIP + 0.28 - this.away * 1.4);
    this.brow.draw(c, hour, 0, 0, RIGHT - LEFT, BROW);
    c.restore();
    if (SCENE.ground !== 'grass') return;
    // Blades round the shoulder, leaning out over the drop.
    const x = this.edge, r = seeded(23);
    const dark = mixColor(p.lawn[0], p.lawn[1], 0.55), tip = mixColor(p.lawn[0], p.sun[0], 0.3);
    c.lineCap = 'round';
    for (const [color, wide, shift] of [[dark, 0.05, 0], [p.lawn[0], 0.036, 0.4], [tip, 0.022, 0.7]] as const) {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      for (let i = 0; i < 30; i++) {
        const t = clamp((i + shift + r() * 1.4) / 31), u = 1 - t; // along the same curve as the turf
        const bx = u ** 3 * -0.62 + 3 * u * u * t * -0.2 + 3 * u * t * t * 0.08 + t ** 3 * 0.05, by = 3 * u * u * t * -0.04 + 3 * u * t * t * -0.55 + t ** 3 * -1.12;
        const lean = -0.35 + r() * 0.8 + t * 1.5, long = (0.05 + 0.13 * r() ** 1.6) * (1 - 0.25 * t), sway = wind * 0.05 * (1 - t);
        const gx = x + bx - 0.03, gy = top + by - 0.03;
        c.moveTo(gx, gy);
        c.quadraticCurveTo(gx + Math.sin(lean * 0.5) * long * 0.6, gy + Math.cos(lean * 0.5) * long * 0.6, gx + Math.sin(lean) * long + sway, gy + Math.cos(lean) * long - t * 0.04);
      }
      c.stroke();
    }
  }

  /** Earth under the turf, roots, and tufts hanging down over it. Its own zero is the top of the plate. */
  private paintBrow(c: Ctx, p: Palette): void {
    const r = seeded(31), end = EDGE + 0.03;
    const soil = mixColor(p.bank[0], '#5a3a2c', 0.45), green = p.lawn[1], dark = mixColor(p.lawn[1], p.bank[0], 0.5), light = mixColor(p.lawn[0], p.lawn[1], 0.5);
    c.fillStyle = soil;
    c.beginPath();
    c.moveTo(LEFT, -0.2);
    c.lineTo(end - 0.02, -0.2);
    c.quadraticCurveTo(end - 0.04, -0.4, end - 0.16, -0.5);
    for (let x = end - 0.16; x > LEFT; x -= 0.34) c.quadraticCurveTo(x - 0.17, -0.5 - 0.14 * r(), x - 0.34, -0.46 - 0.08 * r());
    c.lineTo(LEFT, -0.2);
    c.fill();
    c.fillStyle = mixColor(soil, p.lit[1], 0.35); // stones in it
    for (let i = 0; i < 26; i++) {
      c.beginPath();
      c.ellipse(LEFT + r() * (end - LEFT - 0.3), -0.36 - r() * 0.1, 0.03 + 0.05 * r(), 0.02 + 0.025 * r(), r(), 0, 7);
      c.fill();
    }
    c.lineCap = 'round';
    if (SCENE.ground !== 'grass') { // a smooth lip hanging over instead, in long drips if it is icing or snow
      const drip = SCENE.ground === 'icing' ? 0.3 : SCENE.ground === 'snow' ? 0.17 : 0.05;
      for (const [color, more] of [[dark, 0.05], [green, 0]] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(LEFT, 0);
        for (let x = LEFT, i = 0; x < end - 0.05; x += 0.17, i++) c.quadraticCurveTo(x + 0.085, -0.24 - more - drip * (i % 2 ? 0.25 : 0.4 + r() * 0.9), Math.min(end, x + 0.17), -0.22 - more);
        c.lineTo(end, -0.1);
        c.lineTo(end, 0);
        c.fill();
      }
      return;
    }
    for (const [color, wide, long] of [[dark, 0.05, 0.36], [green, 0.045, 0.27], [light, 0.026, 0.2]] as const) {
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      for (let x = LEFT; x < end; x += 0.045) {
        const clump = 0.55 + 0.45 * Math.sin(x * 4.1 + wide * 60) * Math.sin(x * 1.7 + 2), l = long * (0.35 + 0.65 * r()) * (0.5 + 0.7 * Math.max(0, clump));
        c.moveTo(x, -0.2);
        c.quadraticCurveTo(x + 0.02, -0.24 - l * 0.5, x + (r() - 0.4) * 0.09, -0.24 - l);
      }
      c.stroke();
    }
    c.fillStyle = green;
    c.fillRect(LEFT, -0.27, end - LEFT, 0.12);
  }

  draw(c: Ctx, hour: Hour, time: number, p: Palette): void {
    c.save();
    c.transform(1, 0, 0, -1, LEFT, TOP);
    this.rock.draw(c, hour, 0, 0, RIGHT - LEFT, TOP - FOOT);
    c.restore();
    // Water lapping at the foot.
    c.strokeStyle = p.cloud[0];
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const s = Math.sin(time * 1.1 + i * 2);
      c.globalAlpha = 0.5 - i * 0.13;
      c.lineWidth = 0.05 - i * 0.01;
      c.beginPath();
      c.moveTo(LEFT, SEA - 0.32 - i * 0.12);
      for (let x = LEFT; x < EDGE + 0.4 + i * 0.25 + s * 0.06; x += 0.3) c.lineTo(x, SEA - 0.32 - i * 0.12 + 0.035 * Math.sin(x * 4 + time * 1.6 + i));
      c.quadraticCurveTo(EDGE + 0.75 + i * 0.25 + s * 0.06, SEA - 0.28, EDGE + 0.62 + i * 0.25, SEA - 0.05);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /**
   * The water as if cut open just in front of the dive: dark and plain below, one bright line on top. The reflections
   * stay behind it, so there is never a doubt where the surface is.
   */
  sea(c: Ctx, camX: number, half: number, low: number, time: number, p: Palette): void {
    if (low > SEA + 0.5) return;
    const from = camX - half - 0.2, to = camX + half + 0.2, foam = p.cloud[0], deep = mixColor(p.water[2], p.bank[0], 0.62);
    const y = (x: number, k = 0) => SEA + 0.045 * Math.sin(x * 1.9 + time * 1.7 + k) + 0.025 * Math.sin(x * 4.3 - time * 2.3 + k * 2);
    const line = (dy: number, k = 0) => { for (let x = from; x <= to + 0.2; x += 0.2) c.lineTo(x, y(x, k) + dy); };
    const g = c.createLinearGradient(0, SEA, 0, SEA - 3.4);
    g.addColorStop(0, mixColor(p.water[2], p.water[1], 0.3));
    g.addColorStop(0.35, mixColor(p.water[2], deep, 0.55));
    g.addColorStop(1, deep);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(from, low - 0.5);
    line(0);
    c.lineTo(to, low - 0.5);
    c.fill();
    // Shafts of light going down into it.
    c.fillStyle = p.water[0];
    c.globalAlpha = 0.09;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const span = to - from + 2, x = from - 1 + ((((i * 0.37 * span + time * 0.05 - camX * 0) % span) + span) % span), w = 0.16 + 0.12 * Math.sin(i * 5);
      c.moveTo(x, SEA - 0.05);
      c.lineTo(x + w, SEA - 0.05);
      c.lineTo(x + w * 2.2 - 0.9, SEA - 3.2);
      c.lineTo(x - 0.9, SEA - 3.2);
    }
    c.fill();
    c.lineJoin = 'round';
    for (const [color, wide, dy, a] of [[p.water[0], 0.2, -0.13, 0.4], [foam, 0.075, 0, 1]] as const) {
      c.globalAlpha = a;
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      line(dy);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** Streaks of air going past, more the faster the fall. */
  air(c: Ctx, camX: number, camY: number, half: Vec, speed: number): void {
    const much = clamp((speed - 5) / 9);
    if (!much) return;
    c.strokeStyle = '#ffffff';
    c.lineCap = 'round';
    c.lineWidth = 0.022;
    c.globalAlpha = 0.34 * much;
    c.beginPath();
    for (const g of this.gusts) {
      const span = half.y * 2 + 2, y = camY - half.y - 1 + ((((g.y * span - camY * 0.8) % span) + span) % span), x = camX + (g.x * 2 - 1) * half.x;
      if (y < SEA + 0.6) continue;
      c.moveTo(x, y);
      c.lineTo(x, y + g.long * (0.4 + much));
    }
    c.stroke();
    c.globalAlpha = 1;
  }

  /** A ring closing round the body: fold when it turns gold. */
  cue(c: Ctx, at: Vec, count: number, time: number): void {
    if (!count) return;
    const now = count >= 1, r = 0.8 + 1.5 * (1 - count);
    c.globalAlpha = now ? 1 : 0.35 + 0.5 * count;
    c.strokeStyle = now ? '#ffc55c' : '#fff3d6';
    c.lineWidth = now ? 0.1 + 0.03 * Math.sin(time * 40) : 0.045;
    c.beginPath();
    c.arc(at.x, at.y, r, 0, 7);
    c.stroke();
    if (!now) {
      c.globalAlpha = 0.4;
      c.lineWidth = 0.03;
      c.beginPath();
      c.arc(at.x, at.y, 0.8, 0, 7);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** Where the dive will go in: a shadow that gathers as it comes, and rings running out from it. */
  mark(c: Ctx, x: number, near: number, time: number): void {
    c.fillStyle = '#04142a';
    c.globalAlpha = 0.5 * near;
    c.beginPath();
    c.ellipse(x, SEA + 0.02, 1.5 - 0.75 * near, 0.1, 0, 0, 7);
    c.fill();
    c.strokeStyle = '#fff3d6';
    c.lineWidth = 0.035;
    for (let i = 0; i < 2; i++) {
      const k = (time * 0.7 + i / 2) % 1;
      c.globalAlpha = 0.55 * near * (1 - k);
      c.beginPath();
      c.ellipse(x, SEA, 0.35 + 0.8 * k, (0.35 + 0.8 * k) * 0.2, 0, 0, 7);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** In it goes. A tight fold throws a tall column straight up, a flat body a wide sheet. */
  splash(x: number, kind: 'column' | 'plain' | 'sheet', power: number): void {
    const n = { column: 90, plain: 60, sheet: 120 }[kind];
    for (let i = 0; i < n; i++) {
      const side = Math.random() * 2 - 1;
      const [out, up] = { column: [1.3, 9.5], plain: [2.2, 6], sheet: [6.5, 4.4] }[kind];
      this.drops.push({
        x: x + side * (kind === 'sheet' ? 0.8 : 0.3), y: SEA, vx: side * out * (0.4 + Math.random() * 0.8),
        vy: up * (0.3 + Math.random() * 0.75) * (0.7 + 0.4 * power) * (kind === 'sheet' ? 0.5 + 0.6 * Math.abs(side) : 1 - 0.4 * Math.abs(side)), s: 0.018 + Math.random() ** 3 * 0.06,
      });
    }
    this.fan = kind === 'sheet' ? { x, age: 0, power } : null;
    this.jet = kind === 'sheet' ? null : { x, age: 0, tall: (kind === 'column' ? 4 : 2) * (0.7 + 0.5 * power), wide: kind === 'column' ? 0.42 : 0.55 };
    for (let i = 0; i < 4; i++) this.rings.push({ x, age: -i * 0.16, big: kind === 'sheet' ? 1.35 : 1 });
    for (let i = 0; i < 26; i++) this.bubbles.push({ x: x + (Math.random() - 0.5) * 0.9, y: SEA - 0.2 - Math.random() * 1.7, s: 0.02 + Math.random() * 0.05, age: -Math.random() * 0.4 });
  }

  /** Under and round the swimmer. */
  water(c: Ctx, dt: number, p: Palette): void {
    const foam = p.cloud[0];
    c.strokeStyle = foam;
    for (const q of this.rings) {
      q.age += dt;
      if (q.age < 0) continue;
      const k = q.age / 2.4, rx = 0.4 + 2.7 * q.big * (1 - (1 - k) ** 2);
      c.globalAlpha = 0.75 * (1 - k);
      c.lineWidth = 0.07 * (1 - k) + 0.01;
      c.beginPath();
      c.ellipse(q.x, SEA, rx, rx * 0.2, 0, 0, 7);
      c.stroke();
    }
    this.rings = this.rings.filter((q) => q.age < 2.4);
    c.fillStyle = foam;
    for (const b of this.bubbles) {
      b.age += dt;
      if (b.age < 0) continue;
      b.y += (0.7 + b.s * 12) * dt;
      c.globalAlpha = 0.5;
      c.beginPath();
      c.arc(b.x + 0.04 * Math.sin(b.age * 9 + b.s * 200), b.y, b.s, 0, 7);
      c.fill();
    }
    this.bubbles = this.bubbles.filter((b) => b.y < SEA);
    c.globalAlpha = 1;
  }

  /** In front of the swimmer. */
  spray(c: Ctx, dt: number, p: Palette): void {
    const foam = p.cloud[0];
    const j = this.jet;
    if (j) {
      j.age += dt;
      const t = j.age / 1.15;
      if (t >= 1) this.jet = null;
      else {
        const tall = j.tall * 4 * t * (1 - t) * (1 - 0.25 * t), w = j.wide * (0.6 + 0.9 * t);
        for (const [color, k, a] of [[mixColor(p.water[1], foam, 0.45), 1, 0.85], [foam, 0.6, 0.95]] as const) {
          c.globalAlpha = a * Math.min(1, (1 - t) * 3);
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(j.x - w * 1.7 * k, SEA);
          c.quadraticCurveTo(j.x - w * 0.6 * k, SEA + tall * 0.2, j.x - w * 0.45 * k, SEA + tall * 0.7 * k);
          c.quadraticCurveTo(j.x - w * 0.3 * k, SEA + tall * 1.05 * k, j.x + 0.03, SEA + tall * k);
          c.quadraticCurveTo(j.x + w * 0.4 * k, SEA + tall * 0.92 * k, j.x + w * 0.42 * k, SEA + tall * 0.6 * k);
          c.quadraticCurveTo(j.x + w * 0.65 * k, SEA + tall * 0.18, j.x + w * 1.7 * k, SEA);
          c.fill();
        }
      }
    }
    const q = this.fan;
    if (q) {
      q.age += dt;
      const t = q.age / 0.75;
      if (t >= 1) this.fan = null;
      else {
        // Two sheets thrown out sideways, curling over.
        const out = 0.9 + 2.1 * (1 - (1 - t) ** 2), up = 1.9 * (0.7 + 0.4 * q.power) * 4 * t * (1 - t) + 0.08;
        for (const side of [-1, 1]) for (const [color, k] of [[mixColor(p.water[1], foam, 0.5), 1], [foam, 0.72]] as const) {
          c.globalAlpha = Math.min(1, (1 - t) * 2.4) * 0.9;
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(q.x + side * 0.55, SEA);
          c.quadraticCurveTo(q.x + side * (0.6 + out * 0.35), SEA + up * 0.75 * k, q.x + side * out * (0.9 + 0.1 * k), SEA + up * k);
          c.quadraticCurveTo(q.x + side * out * 0.86, SEA + up * 0.62 * k, q.x + side * out * 0.8, SEA + up * 0.34 * k);
          c.quadraticCurveTo(q.x + side * out * 0.72, SEA + up * 0.08, q.x + side * (0.62 + out * 0.42), SEA);
          c.fill();
        }
      }
    }
    c.globalAlpha = 0.92;
    c.fillStyle = foam;
    c.beginPath();
    for (const d of this.drops) {
      d.vy -= 9.5 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      c.moveTo(d.x + d.s, d.y);
      c.ellipse(d.x, d.y, d.s, d.s * (1 + Math.min(1.5, Math.abs(d.vy) * 0.12)), 0, 0, 7);
    }
    c.fill();
    this.drops = this.drops.filter((d) => d.y > SEA - 0.1);
    c.globalAlpha = 1;
  }

  clear(): void {
    this.drops = [];
    this.rings = [];
    this.bubbles = [];
    this.jet = this.fan = null;
  }
}
