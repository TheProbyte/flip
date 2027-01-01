import { JOINTS, type Joints, type Vec } from '../sim/body';
import { STEP, type Timing, type Trampoline } from '../sim/trampoline';
import { howMany, type Surface } from '../sim/tricks';
import { CLIFF, OUT, UP_AT } from '../sim/dive';
import { Backdrop } from './backdrop';
import { Cliff } from './cliff';
import { Figure } from './figure';
import { glyph } from './brush';
import { matArt, padArt } from './mats';
import { BED, hourAt, mixColor, paletteAt, RIBBON, TRAIL, WALL, type Palette } from './palette';
import { Plate } from './plates';
import { SCENE, texture } from './scenery';
import { Spot } from '../sim/spot';
import { Track } from './track';
import { WallFace } from './wall';
import { WALL_H, WALL_X } from '../sim/wall';
import { SKY, Weather } from './weather';

const GROUND = -1.2; // m, the grass; the bed is at 0
const BED_R = 1.72; // m, half the length of the frame
const RIM_V = 0.3; // half-depth of the frame as we see it, and of the mat
const MAT_V = 0.215;
const MAT_U = 0.86; // the mat's share of the length
const SPLAY = 0.075; // the near edge looks this much longer than the middle
const GRASS = 1.05; // m of ground kept below the trampoline's feet, where the hints go
const LAWN = GROUND + 0.62; // m, the far edge of the ground the trampoline stands on
const MOTES = 26; // that are always about. Some weather brings more
const WALL_W = 1.2; // m, how far along the wall goes: just past the edge of the view
const TURF_W = 7.6;
const TURF_H = 2.1;

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

/** Draws one frame of the trampoline. Reads the simulation, never changes it. */
const CLOSE = 3.7; // m across the screen at the tricking spot, where everything is low

export class Scene {
  private c: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private css = 1; // canvas px per css px
  private scale = 0; // px per metre, 0 until the first frame or a resize
  private camY = 3;
  private camX = 0;
  private cliff = new Cliff();
  private track = new Track();
  private face = new WallFace();
  /** Looking out to the cliff the meadow ends at, rather than just the trampoline. */
  high = false;
  /** The wall stands at the end of the trampoline. */
  walled = false;
  private wallAt = 0; // 0..1 how far it is in, before easing and after
  private wallIn = 0;
  private open = 0; // 0..1 how far the view has moved out there
  private outAt = 0; // the same, before easing
  private left = { x: 0, y: 0, scale: 1 }; // where the view was when it set off back up from the water
  private riseAt = 9; // s since then
  private figure = new Figure();
  private ribbon: (Vec & { at: number; side: number })[] = []; // side: cosine of the twist, + or - by which way it faces
  private clock = 0; // game time, for the ribbon
  private traced = 0;
  private time = 0;
  private wobble = 0;
  private wobbleVel = 0;
  private lastSag = 0;
  private glow = 0;
  private backdrop = new Backdrop();
  readonly weather = new Weather();
  private kick = 0;
  private grass: { x: number; y: number; s: number }[] = [];
  private turf!: Plate;
  private tuft!: Plate;
  private blooms: Plate[] = [];
  private flowers: { x: number; y: number; s: number; kind: number }[] = [];
  private motes: { x: number; y: number; s: number; at: number; vy: number }[] = [];
  private mood = 0;
  private petals: { x: number; y: number; vx: number; vy: number; a: number; age: number; kind: number; low: number }[] = [];
  private said = '';
  private turned = '';
  private twistAlpha = 0;
  /** css px kept free under the bed, for the hints or the steps of a trick. */
  room = 190;
  private roomNow = 190;
  private wordAlpha = 0;
  private wordSide = 1;
  private wordX = 1;
  private prints: { u: number; deep: number }[] = []; // each part of a crashed body that is in the mat
  private press = { x: 0, sag: 0, wide: 0 };
  private lift = 0; // the body's thickness: keeps skin on top of the mat instead of in it
  private called: { at: number; age: number; call: Timing } | null = null; // where the lights stopped
  private punch = 0; // how far the view has jumped in on a crash
  private cap: { x: number; y: number; vx: number; vy: number; a: number; va: number } | null = null; // the hat, once it has come off
  private rings: { x: number; force: number; gold: boolean; age: number }[] = [];
  private sparks: { x: number; y: number; vx: number; vy: number; age: number }[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d', { alpha: false })!;
    const r = seeded(21);
    for (let i = 0; i < 64; i++) {
      const y = GROUND + (r() - 0.62) * 0.95;
      this.grass.push({ x: (r() - 0.5) * 8, y, s: 0.07 + r() * 0.07 + (GROUND - y) * 0.05 });
    }
    for (const x of [-1.72, -1.3, 1.24, 1.66]) this.grass.push({ x, y: GROUND - 0.12, s: 0.13 }); // tucked round the feet
    for (let i = 0; i < 34; i++) {
      const y = GROUND + 0.36 - r() * 1.25, near = GROUND - y;
      const x = (r() < 0.5 ? -1 : 1) * (near > 0.35 ? 0.9 + r() * 1.6 : 0.3 + r() * 3);
      this.flowers.push({ x, y, s: 0.05 + Math.max(0, near) * 0.035, kind: Math.floor(r() * 4) });
    }
    this.flowers.sort((a, b) => b.y - a.y);
    this.grass.sort((a, b) => b.y - a.y);
    for (let i = 0; i < MOTES * 3; i++) this.motes.push({ x: (r() - 0.5) * 6, y: r() * 9, s: 0.008 + r() * 0.016, at: r() * 20, vy: 0 });
    this.resize();
  }

  /** The place has changed, so everything in it is painted again. */
  repaint(): void {
    const { scale } = this;
    this.backdrop.forget();
    this.resize();
    this.scale = scale;
  }

  private sharp = 2;
  private slow = 0;
  /** If the phone can't keep up, draw a little less sharply. Called with each frame's time while it's on the bed. */
  pace(dt: number): void {
    this.slow = Math.max(0, this.slow + (dt > 1 / 48 ? dt : -dt));
    if (this.slow < 0.8 || this.sharp <= 1) return;
    this.slow = 0;
    this.sharp -= 0.5;
    const { css, scale } = this;
    this.resize();
    this.scale = (scale * this.css) / css; // the view stays put
  }

  resize(): void {
    const dpr = Math.min(this.sharp, window.devicePixelRatio || 1);
    this.w = this.canvas.width = Math.round(this.canvas.clientWidth * dpr);
    this.h = this.canvas.height = Math.round(this.canvas.clientHeight * dpr);
    this.css = this.h / Math.max(1, this.canvas.clientHeight);
    this.scale = 0;
    this.paintLawn();
    this.cliff.resize(Math.min(this.w / 4.1, this.h / 7.4));
    this.track.resize(Math.min(this.w / 5, this.h / 7.4), Math.min(this.w / CLOSE, this.h / 6.2));
  }

  /** Follow the feet. Called every physics step, so the ribbon is smooth however slow the drawing is. */
  trace(sim: Trampoline): void {
    this.clock += STEP;
    if (sim.phase === 'bed' || sim.phase === 'run' || sim.phase === 'stand' || sim.phase === 'pit' || this.clock - this.traced < 1 / 85) return;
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
    this.weather.step(dt);
    const now = sim.view(t);
    this.outAt = this.fresh ? +this.high : Math.max(0, Math.min(1, this.outAt + (!this.high ? -dt : this.wallAt < 0.5 ? dt : 0) / 1.5));
    // One thing makes way for the other: the edge of the cliff and the wall are in the same place.
    this.wallAt = this.fresh ? +this.walled : Math.max(0, Math.min(1, this.wallAt + (!this.walled ? -dt : this.outAt < 0.45 ? dt : 0) / 0.8));
    this.open = smooth(this.outAt);
    this.wallIn = smooth(this.wallAt);
    this.follow(sim, now.y, dt, opts.calm);
    const { c, w, h } = this;
    // A crash pulls the view in on the bed, which stays where it is on screen.
    this.punch *= Math.exp(-dt * 5);
    const wet = sim.phase === 'water';
    const zoom = opts.calm ? 1 : 1 + 0.2 * this.punch, steady = { scale: this.scale, camY: this.camY, camX: this.camX };
    this.travel(dt);
    this.scale *= zoom;
    this.camY = wet ? -CLIFF + (this.camY + CLIFF) / zoom : this.camY / zoom;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const pal = paletteAt(this.camY);
    const up = (this.camY - GROUND + GRASS) * this.scale - h / 2;
    const near = !sim.hard && !this.open ? { floor: h / 2 + (this.camY - LAWN + 0.12) * this.scale } : {};
    this.backdrop.draw(c, { w, h, scale: this.scale, camY: this.camY, up, open: this.open, ...near, ...(sim.hard && { pan: this.camX * this.scale * 0.22, lift: 1.02 * this.scale }) }, pal, dt, opts.title);

    // From here on, metres with y up.
    c.setTransform(this.scale, 0, 0, -this.scale, w / 2 - this.camX * this.scale + (opts.calm ? 0 : this.kick * 0.5 * Math.sin(this.time * 47) * this.scale), h / 2 + this.camY * this.scale);
    const half = { x: w / this.scale / 2, y: h / this.scale / 2 };
    this.cliff.set(this.open, half.x + Math.abs(this.camX));
    if (this.open) this.cliff.draw(c, hourAt(this.camY), this.time, pal);
    if (sim.hard) this.track.draw(c, sim instanceof Spot, hourAt(this.camY), pal, this.camX - half.x - 0.1, this.camX + half.x + 0.1, this.camY - half.y, dt);
    else this.lawn();
    if (this.open) this.cliff.sea(c, this.camX, half.x, this.camY - half.y, this.time, pal);
    if (!sim.hard) this.weather.drops(c, this.camX, half.x * 2, GROUND + 0.1, 0.9);
    const seen = { w, h, x: this.camX * this.scale, y: this.camY * this.scale, m: this.scale }, high = Math.max(0, Math.min(1, (12 - this.camY) / 4));
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.weather.light(c, seen);
    this.weather.draw(c, seen, high);
    c.restore();
    const sag = this.bedSag(sim, now.sag, dt);
    const out = opts.glow ? sim.outlook() : { good: 0, flips: 0 };
    this.glow += (out.good - this.glow) * ease(dt, 16);
    if (this.called && (this.called.age += dt) > 0.7) this.called = null;
    for (const q of this.rings) q.age += dt;
    this.rings = this.rings.filter((q) => q.age < 0.6);
    const flat = sim.surface !== 'feet' && sim.phase === 'bed';
    this.lift += ((flat ? 0.1 : 0.05) - this.lift) * ease(dt, 20);

    this.drawPetals(dt);
    this.prints = sim.hard || sim.phase !== 'flop' ? [] : JOINTS.filter((k) => now.joints[k].y < 0)
      .map((k) => ({ u: Math.max(-0.97, Math.min(0.97, now.joints[k].x / (BED_R * MAT_U))), deep: (k === 'head' ? 0.2 : 0.07) - now.joints[k].y * 1.05 }));
    if (sim.hard) this.track.under(c, sim.x, Math.max(0, now.y - 1), sag, this.glow, dt);
    else this.bed(sim.diving ? sim.x : Math.min(sim.x, 1), sag, sim.surface, sim.diving ? 99 : Math.max(0, now.y - 1));
    if (this.wallAt) this.wall(sim, now.y);
    this.trail();
    if (sim.phase === 'air') this.rush(sim, now.y);
    if (!sim.ragdoll) this.figure.bare = this.figure.dazed = false;
    if (this.open && !sim.diving) this.cliff.water(c, dt, pal);
    if (sim.diving) {
      this.cliff.air(c, this.camX, this.camY, half, sim.phase === 'air' ? -sim.vy : 0);
      if (!wet) this.cliff.mark(c, sim.splashX, Math.max(0, 1 - (now.y + CLIFF) / 11), this.time);
      this.cliff.water(c, dt, pal);
    }
    c.save();
    c.translate(0, sim.diving ? 0 : this.lift);
    this.mood *= Math.exp(-dt * 0.35);
    this.figure.mood += (this.mood - this.figure.mood) * ease(dt, 8);
    const rim = mixColor(pal.sun[0], pal.cloud[0], 0.35);
    if (sim.diving && now.y < 2 - CLIFF) { // what is under the surface only shows faintly
      const side = (from: number, to: number, alpha: number, step: number) => {
        c.save();
        c.beginPath();
        c.rect(this.camX - half.x - 1, from, half.x * 2 + 2, to - from);
        c.clip();
        c.globalAlpha = alpha;
        this.figure.draw(c, now.joints, now.twist, step, rim);
        c.restore();
      };
      const there = 1 - Math.max(0, sim.soaked - UP_AT) / OUT; // slips away under the surface
      side(-CLIFF - 9, -CLIFF, 0.3 * there, dt);
      side(-CLIFF, 9, there, 0);
    } else {
      if (sim.phase === 'pit') { // nothing shows below the wall of the pit
        c.beginPath();
        c.rect(sim.x - 3, Track.RIM, 6, 9);
        c.clip();
      }
      this.figure.draw(c, now.joints, now.twist, dt, rim);
    }
    c.restore();
    if (sim.diving) {
      this.cliff.cue(c, { x: sim.x, y: now.y }, opts.title ? 0 : sim.closeCount, this.time);
    }
    if (sim.hard && !(sim instanceof Spot)) this.track.over(c, hourAt(this.camY), this.camX - half.x - 0.1, this.camX + half.x + 0.1, dt);
    if (this.open) this.cliff.spray(c, dt, pal);
    this.drawCap(dt, !!sim.ragdoll, sim.diving ? -CLIFF : 0.05);
    if (sim.phase === 'pit') { /* no lights to meet in there */ } else if (sim.hard) {
      c.save();
      c.translate(this.camX - this.ahead(), 0);
      this.lights(Track.LIGHTS, sim instanceof Spot ? 1.3 : 1.75, opts.title ? 0 : sim.countdown, sim.perfectWindow);
      c.restore();
    } else this.bedFront(sag, opts.title ? 0 : sim.countdown, sim.perfectWindow);
    this.drawSparks(dt);
    this.drawMotes(pal, now.y, sim.phase === 'air' ? sim.vy : 0, dt);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.weather.draw(c, seen, high, true);
    c.restore();
    this.word(out.good > 0.8 && !opts.title ? out.flips : 0, opts.glow && !opts.title ? sim.twistSoon : 0, sim.x, now.y, dt);
    Object.assign(this, steady);
  }

  /** The view starts afresh, rather than flying across from where it was. */
  cut(): void {
    this.fresh = true;
    this.roomNow = this.room;
    this.scale = 0;
    this.ribbon = [];
    this.petals = [];
    this.cap = this.called = null;
    this.sparks = [];
    this.rings = [];
    this.punch = this.kick = 0;
    this.riseAt = 9;
    this.cliff.clear();
    this.track.clear();
  }

  /** Back up from the water, along the cliff. */
  rise(): void {
    this.left = { x: this.camX, y: this.camY, scale: this.scale };
    this.riseAt = 0;
    this.down = 0;
    this.ribbon = [];
    this.cap = null;
  }

  /** The climb back up, laid over the usual view so that it can take over at any time. */
  private travel(dt: number): void {
    if ((this.riseAt += dt) < RISE) {
      const t = smooth(this.riseAt / RISE), { left } = this;
      this.camX = left.x + (this.camX - left.x) * smooth(this.riseAt / RISE / 0.65); // in to the rock first, then up it
      this.camY = left.y + (this.camY - left.y) * t;
      this.scale = left.scale * (this.scale / left.scale) ** t;
    }
  }

  private fresh = true;
  private down = 0; // 0..1 how far the view has gone over to following a dive

  private follow(sim: Trampoline, y: number, dt: number, calm: boolean): void {
    const { diving } = sim, jump = diving ? 13 : sim.jumpHeight;
    // Frame the whole jump: closer when low, wider when high. On the cliff there is an edge to fit in.
    const spot = sim instanceof Spot, base = Math.min(this.w / (spot ? CLOSE : sim.hard ? 5 : 4.1 + Math.max(0.9 * this.open, 0.8 * this.wallIn)), this.h / (spot ? 6.2 : 7.4));
    const wide = base / (1 + Math.min(1, Math.max(0, jump - 4) / 16) * 0.5);
    if (!this.scale) this.scale = wide;
    this.scale += (wide - this.scale) * ease(dt, 1.2);
    const half = this.h / this.scale / 2;
    this.roomNow += (this.room - this.roomNow) * ease(dt, 6);
    // The bed sits near the bottom of the screen, with room under it for the hints.
    const rest = Math.min(GROUND - GRASS, (-this.roomNow * this.css) / this.scale) + half;
    // Round the corner where it starts to follow, so the camera never starts or stops dead.
    const over = y - half * (spot ? 0.45 : 0.1) - rest;
    const target = rest + (over + Math.sqrt(over * over + 0.5)) / 2;
    if (this.fresh) this.down = diving ? 1 - Math.exp(-2.2 * sim.airTime) : 0; // as far over as it would be by now
    this.down += ((diving ? 1 : 0) - this.down) * ease(dt, 2.2);
    // Look ahead, down to where the water is, and stop above it.
    const dive = Math.max(-CLIFF + Math.min(half * 0.46, half - ((this.roomNow + 57) * this.css) / this.scale), y - half * 0.28), to = target + (dive - target) * this.down ** 1.5;
    this.camY = this.fresh ? to : this.camY + (to - this.camY) * ease(dt, 13);
    if (!diving) this.camY = Math.max(rest, this.camY);
    const across = sim.hard ? sim.x + this.ahead() : !diving ? Math.max(0.5 * this.open, 0.56 * this.wallIn) : Math.max(0.5, sim.x - (this.w / this.scale / 2) * 0.12);
    this.camX = this.fresh || (!diving && !sim.hard) ? across : this.camX + (across - this.camX) * ease(dt, diving ? 7 : sim.hard ? 9 : 3);
    this.fresh = false;
    this.kick *= Math.exp(-dt * 9);
    if (!calm) this.camY -= this.kick * Math.sin(this.time * 34);
  }

  /** m the view looks ahead along the floor. */
  private ahead(): number {
    return (this.w / this.scale) * 0.13;
  }

  /** Flat ground the trampoline stands on, in metres. It runs from behind the far feet to under the hints. */
  private lawn(): void {
    const { c } = this, wide = this.w / this.scale / 2 + 0.1 + Math.abs(this.camX);
    if (this.camY - this.h / this.scale / 2 > LAWN + 0.2 || this.camY + this.h / this.scale / 2 < GROUND - 2) return;
    const hour = hourAt(this.camY);
    /** Plates are painted top down, so turn them over in here where y goes up. */
    const put = (q: Plate, x: number, y: number, w: number, h: number, lean: number) => {
      c.save();
      c.transform(1, 0, lean, -1, x, y);
      q.draw(c, hour, -w / 2, -h, w, h);
      c.restore();
    };
    // More of the same green under the painted part, for when the steps of a trick lift the trampoline.
    c.save();
    if (this.open) {
      this.cliff.turf(c, LAWN);
      c.clip();
    }
    const end = LAWN + 0.15 - TURF_H, low = this.camY - this.h / this.scale / 2;
    if (low < end) {
      c.fillStyle = paletteAt(this.camY).lawn[1];
      c.fillRect(-wide, low - 0.1, wide * 2, end - low + 0.12);
    }
    put(this.turf, 0, LAWN + 0.15 - TURF_H, TURF_W, TURF_H, 0);
    c.restore();
    if (this.open) this.cliff.overhang(c, hour, LAWN, paletteAt(this.camY), this.wind(this.cliff.edge));
    // Nothing grows right at the edge. What it reaches shrinks away instead of vanishing.
    const room = (q: { x: number; y: number }) => !this.open ? 1 : smooth((this.cliff.edge - 0.3 - q.x - Math.max(0, q.y - LAWN + 0.35)) / 0.35) * smooth((q.y - this.cliff.under) / 0.3);
    if (SCENE.ground !== 'grid') for (const g of SCENE.ground === 'grass' ? this.grass : this.grass.filter((_, i) => i % 5 === 2)) {
      const k = Math.abs(g.x) < wide ? room(g) : 0;
      if (k) put(this.tuft, g.x, g.y, g.s * 1.9 * k, g.s * 1.3 * k, SCENE.ground === 'grass' || SCENE.ground === 'seabed' ? this.wind(g.x) * 6 : 0);
    }
    if (SCENE.bloom !== 'none') for (const f of this.flowers) {
      const k = Math.abs(f.x) < wide ? room(f) : 0;
      if (k) put(this.blooms[f.kind], f.x, f.y, f.s * 2 * k, f.s * 3.6 * k, SCENE.bloom === 'flower' ? this.wind(f.x) * 7 : 0);
    }
  }

  /** The parts of the lawn, painted once for each time of day. */
  private paintLawn(): void {
    const m = Math.min(this.w / 4.1, this.h / 7.4); // px per metre close up
    const parts = (p: Palette) => ({ tip: mixColor(p.lawn[0], p.sun[0], 0.42), blade: mixColor(p.lawn[0], p.sun[0], 0.22), dark: mixColor(p.lawn[0], p.lawn[1], 0.6) });
    this.turf = new Plate(TURF_W * m, TURF_H * m, (c, p) => {
      const { tip, dark } = parts(p);
      c.setTransform(m, 0, 0, -m, (TURF_W * m) / 2, (LAWN + 0.15) * m);
      const edge = (x: number) => LAWN + 0.03 * Math.sin(x * 1.7 + 1) + 0.012 * Math.sin(x * 5), wide = TURF_W / 2;
      const green = c.createLinearGradient(0, LAWN, 0, GROUND - GRASS);
      green.addColorStop(0, p.lawn[0]);
      green.addColorStop(0.5, mixColor(p.lawn[0], p.lawn[1], 0.62));
      green.addColorStop(1, p.lawn[1]);
      c.lineCap = 'round';
      const grass = SCENE.ground === 'grass';
      if (grass) for (const [color, off] of [[dark, 0.03], [tip, 0]] as const) {
        c.strokeStyle = color;
        c.lineWidth = 0.018;
        c.beginPath();
        for (let i = 0; i < 260; i++) {
          const x = (i / 130 - 1) * wide + off + 0.02 * Math.sin(i * 7), y = edge(x) - 0.03;
          c.moveTo(x, y);
          c.quadraticCurveTo(x, y + 0.05, x + 0.035 * Math.sin(i * 2.3 + off * 40), y + 0.06 + 0.07 * ((i * 0.37) % 1) ** 2);
        }
        c.stroke();
      }
      c.fillStyle = green;
      c.beginPath();
      c.moveTo(-wide, LAWN - TURF_H);
      for (let i = 0; i <= 60; i++) c.lineTo((i / 30 - 1) * wide, edge((i / 30 - 1) * wide));
      c.lineTo(wide, LAWN - TURF_H);
      c.fill();
      // A sunny patch, then the trampoline's shadow, thrown away from the sun.
      c.fillStyle = mixColor(p.lawn[0], p.sun[0], 0.16);
      c.globalAlpha = 0.4;
      c.beginPath();
      c.ellipse(0.2, GROUND + 0.06, BED_R * 1.62, 0.5, 0, 0, 7);
      c.fill();
      c.fillStyle = mixColor(p.lawn[1], '#04142a', 0.42);
      c.globalAlpha = 0.72;
      c.beginPath();
      c.ellipse(-0.16, GROUND + 0.03, BED_R * 1.1, 0.22, 0, 0, 7);
      c.fill();
      // Short grass all over, a little lighter or darker than what it grows on.
      const r = seeded(9);
      c.globalAlpha = 1;
      if (!grass) texture(c, p, wide, LAWN, TURF_H - 0.1, r);
      else for (const color of [dark, tip]) {
        c.strokeStyle = color;
        c.globalAlpha = 0.28;
        c.lineWidth = 0.014;
        c.beginPath();
        for (let i = 0; i < 260; i++) {
          const x = (r() * 2 - 1) * wide, y = LAWN - 0.1 - r() * (TURF_H - 0.3);
          c.moveTo(x, y);
          c.lineTo(x + (r() - 0.5) * 0.04, y + 0.04 + r() * 0.04);
        }
        c.stroke();
      }
    }, true);
    const T = 0.24 * m;
    this.tuft = new Plate(T * 1.9, T * 1.3, (c, p) => {
      const { blade, dark, tip } = parts(p);
      c.setTransform(T, 0, 0, -T, T * 0.95, T * 1.3);
      c.lineCap = 'round';
      const { ground } = SCENE;
      if (ground !== 'grass' && ground !== 'sand') { // a mound, a gumdrop, a rock or some weed
        if (ground === 'seabed') {
          for (const [color, wide] of [[p.leaf[0], 0.15], [p.leaf[1], 0.06]] as const) for (const k of [-1, 0, 1]) { c.strokeStyle = color; c.lineWidth = wide; c.beginPath(); c.moveTo(k * 0.2, 0.05); c.bezierCurveTo(k * 0.3 - 0.2, 0.4, k * 0.3 + 0.25, 0.7, k * 0.45, 1.05 - Math.abs(k) * 0.25); c.stroke(); }
          return;
        }
        const main = ground === 'icing' ? SCENE.blooms[0] : ground === 'snow' ? '#ffffff' : mixColor(p.bank[1], p.lawn[0], 0.35), low = ground === 'snow' ? 0.4 : ground === 'icing' ? 0.72 : 0.5;
        for (const [color, k] of [[mixColor(main, p.lawn[1], 0.45), 1], [main, 0.82]] as const) {
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(-0.6 * k, 0.03);
          if (ground === 'dust' || ground === 'ash') for (const [x, y] of [[-0.5, 0.6], [-0.1, 1], [0.35, 0.8], [0.62, 0.03]]) c.lineTo(x * k + (1 - k) * 0.3, y * low * 1.1);
          else c.bezierCurveTo(-0.5 * k, low * 1.35, 0.5 * k + 0.05, low * 1.35, 0.62 * k, 0.03);
          c.fill();
        }
        return;
      }
      for (const [color, shift, tall] of [[dark, 0.1, 0.85], [blade, 0, 1], [tip, -0.05, 0.8]] as const) {
        c.strokeStyle = color;
        c.lineWidth = 0.12;
        c.beginPath();
        for (let k = -3; k <= 3; k++) {
          c.moveTo(k * 0.1 + shift, 0.06);
          c.quadraticCurveTo(k * 0.13 + shift, 0.6, k * 0.23 + shift, tall * (1.12 - Math.abs(k) * 0.17));
        }
        c.stroke();
      }
    });
    const F = 0.1 * m;
    this.blooms = SCENE.blooms.map((color, kind) => new Plate(F * 2, F * 3.6, (c, p) => {
      c.setTransform(F, 0, 0, -F, F, F * 3.6);
      if (SCENE.bloom !== 'flower') { // lying on the ground instead of growing
        const low = mixColor(color, p.lawn[1], 0.42), high = mixColor(color, p.lawn[1], 0.06);
        for (const [q, k] of [[low, 1], [high, 0.8]] as const) {
          c.fillStyle = q;
          c.beginPath();
          if (SCENE.bloom === 'shell') { c.moveTo(0, 0); for (let i = 0; i <= 5; i++) { const a = Math.PI * (0.12 + (0.76 * i) / 5); c.quadraticCurveTo(Math.cos(a + 0.24) * 1.02 * k, 0.05 + Math.sin(a + 0.24) * 1.02 * k, Math.cos(a) * 0.88 * k, 0.05 + Math.sin(a) * 0.88 * k); } }
          else if (SCENE.bloom === 'gum') { c.moveTo(-0.6 * k, 0); c.bezierCurveTo(-0.55 * k, 1.5 * k, 0.6 * k, 1.5 * k, 0.6 * k, 0); }
          else for (const [x, y] of [[-0.7, 0], [-0.5, 0.45], [-0.05, 0.68], [0.45, 0.5], [0.7, 0]]) c.lineTo(x * k + (1 - k) * 0.3, y * k);
          c.fill();
        }
        if (SCENE.bloom === 'shell') { c.strokeStyle = low; c.lineWidth = 0.07; c.beginPath(); for (const a of [0.9, 1.35, 1.8, 2.25]) { c.moveTo(0, 0.08); c.lineTo(Math.cos(a) * 0.62, 0.05 + Math.sin(a) * 0.62); } c.stroke(); }
        return;
      }
      c.strokeStyle = c.fillStyle = parts(p).dark;
      c.lineWidth = 0.26;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0.1);
      c.lineTo(0, 2.6);
      c.stroke();
      c.beginPath();
      c.ellipse(0.32, 1, 0.4, 0.15, 0.7, 0, 7);
      c.ellipse(-0.3, 0.7, 0.36, 0.14, 2.4, 0, 7);
      c.fill();
      for (const [q, size] of [[mixColor(color, p.lawn[1], 0.3), 1.08], [mixColor(color, p.lawn[1], 0.08), 0.94]] as const) {
        c.fillStyle = q;
        c.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = k * 1.2566 + kind;
          c.moveTo(0, 2.7);
          c.ellipse(Math.cos(a) * 0.5, 2.7 + Math.sin(a) * 0.4, 0.42 * size, 0.3 * size, a, 0, 7);
        }
        c.fill();
      }
      c.fillStyle = kind === 2 ? '#c9652f' : '#ffc04f';
      c.beginPath();
      c.arc(0, 2.7, 0.25, 0, 7);
      c.fill();
    }));
  }

  private wind(x: number): number {
    const { wind } = this.weather;
    return 0.03 * Math.sin(this.time * 1.4 + x * 2) + 0.014 * Math.sin(this.time * 3.1 + x * 5) * (1 + wind) + 0.06 * wind;
  }

  /** Pollen in the evening light. It floats on its own and is stirred by the jumper going past. */
  private drawMotes(p: Palette, y: number, vy: number, dt: number): void {
    const { c } = this, half = this.h / this.scale / 2, wide = this.w / this.scale / 2;
    const d = SCENE.drift, fall = d?.fall ?? 0;
    c.fillStyle = p.sun[0];
    this.motes.forEach((m, i) => {
      const there = i < MOTES ? 1 : SKY.flurry;
      if (!there) return;
      const near = Math.exp(-((m.x * m.x + (m.y - y) ** 2) * 1.6));
      m.vy += (vy * near * 0.35 - m.vy) * ease(dt, near > 0.05 ? 6 : 1.4);
      m.x += (0.07 + 1.1 * SKY.gust + 0.09 * Math.sin(this.time * 0.6 + m.at) + Math.sign(m.x || 1) * near * 0.8) * dt;
      m.y += (m.vy - fall * (0.6 + m.s * 28) + 0.05 * Math.cos(this.time * 0.8 + m.at * 2)) * dt;
      // Keep them around the view, coming back in on the other side.
      const w2 = wide + 0.3, h2 = half + 0.3;
      m.x = ((((m.x - this.camX + w2) % (2 * w2)) + 2 * w2) % (2 * w2)) - w2 + this.camX;
      m.y = ((((m.y - this.camY + h2) % (2 * h2)) + 2 * h2) % (2 * h2)) - h2 + this.camY;
      c.globalAlpha = there * 0.75 * (0.35 + 0.65 * Math.abs(Math.sin(this.time * 0.9 + m.at)));
      if (!d) {
        c.beginPath();
        c.arc(m.x, m.y, m.s, 0, 7);
        c.fill();
        return;
      }
      const s = d.size * (0.6 + m.s * 28), t = this.time * 1.6 + m.at;
      c.fillStyle = c.strokeStyle = d.colors[i % d.colors.length];
      if (d.shape !== 'dot' && d.shape !== 'star') c.globalAlpha = 0.9 * there;
      c.beginPath();
      if (d.shape === 'petal') { c.ellipse(m.x, m.y, s, s * (0.25 + 0.35 * Math.abs(Math.cos(t))), t * 0.6, 0, 7); c.fill(); }
      else if (d.shape === 'leaf') glyph(c, 'leaf', m.x, m.y, s, t * 0.7);
      else if (d.shape === 'star') glyph(c, 'star', m.x, m.y, s);
      else if (d.shape === 'ring') { c.lineWidth = s * 0.22; c.arc(m.x, m.y, s, 0, 7); c.stroke(); }
      else if (d.shape === 'bar') { c.lineWidth = s * 0.5; c.lineCap = 'round'; c.moveTo(m.x - Math.cos(t) * s, m.y - Math.sin(t) * s); c.lineTo(m.x + Math.cos(t) * s, m.y + Math.sin(t) * s); c.stroke(); }
      else { c.arc(m.x, m.y, s, 0, 7); c.fill(); }
    });
    c.globalAlpha = 1;
  }

  /** Petals and dust thrown up from the ground round the trampoline when it takes a hit. */
  puff(power: number, at?: number): void {
    const n = Math.round((6 + 14 * power) * (at === undefined ? 1 : 0.5));
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1, r = Math.random();
      this.petals.push({
        x: at === undefined ? s * (0.5 + r * 1.5) : at + s * (0.2 + r * 0.5), y: (at === undefined ? GROUND : -0.05) + 0.05 + Math.random() * 0.2, vx: s * (0.3 + Math.random() * 0.9), vy: (1.2 + Math.random() * 2.2) * (0.5 + power * 0.7),
        a: Math.random() * 6, age: 0, kind: i % SCENE.blooms.length, low: at === undefined ? GROUND - 0.3 : -0.3 * Math.random(),
      });
    }
    if (this.petals.length > 90) this.petals.splice(0, this.petals.length - 90);
  }

  private drawPetals(dt: number): void {
    const { c } = this;
    for (const q of this.petals) {
      q.age += dt;
      const drag = Math.exp(-dt * 1.9);
      q.vx = q.vx * drag + 0.12 * Math.sin(this.time * 2 + q.a) * dt * 8;
      q.vy = q.vy * drag - 1.5 * dt; // so light that they flutter down
      q.x += q.vx * dt;
      q.y = Math.max(q.low, q.y + q.vy * dt);
      const t = this.time * 3 + q.a;
      c.globalAlpha = Math.min(1, (2.6 - q.age) * 1.4);
      c.fillStyle = SCENE.blooms[q.kind] ?? SCENE.blooms[0];
      c.beginPath();
      c.ellipse(q.x, q.y, 0.036, 0.008 + 0.017 * Math.abs(Math.cos(t)), t * 0.7, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    this.petals = this.petals.filter((q) => q.age < 2.6);
  }

  /** What letting go now would land, beside the jumper where the eyes are. */
  private word(flips: number, halves: number, x: number, y: number, dt: number): void {
    if (flips) this.said = howMany(flips);
    if (halves) this.turned = `${halves > 1 ? Math.floor(halves / 2) : ''}${halves % 2 ? '½' : ''} twist${halves > 2 ? 's' : ''}`;
    this.wordAlpha += ((flips ? 1 : 0) - this.wordAlpha) * ease(dt, flips ? 22 : 9);
    this.twistAlpha += ((halves ? 1 : 0) - this.twistAlpha) * ease(dt, halves ? 22 : 9);
    if (this.wordAlpha < 0.02 && this.twistAlpha < 0.02) return;
    const { c } = this, px = this.css / this.scale; // one css px in metres
    const half = this.w / this.scale / 2;
    c.save();
    c.font = "800 100px 'Gabarito Variable', sans-serif";
    const size = 22 * px, long = (Math.max(c.measureText(this.said).width, c.measureText(this.turned).width * 0.78) / 100) * size;
    // On whichever side has room, sliding across if that changes.
    const off = x - this.camX, side = off > 0.35 ? -1 : off < -0.35 ? 1 : this.wordSide;
    this.wordSide = side;
    this.wordX += (side - this.wordX) * ease(dt, 10);
    const at = x + this.wordX * (0.85 + long / 2);
    c.translate(this.camX + Math.max(-half + long / 2 + 12 * px, Math.min(half - long / 2 - 12 * px, at - this.camX)), y);
    c.scale(size / 100, -size / 100);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeStyle = BED.mat;
    c.lineJoin = 'round';
    const put = (text: string, color: string, alpha: number, line: number) => {
      if (alpha < 0.02) return;
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.lineWidth = 16;
      c.strokeText(text, 0, line);
      c.fillText(text, 0, line);
    };
    put(this.said, BED.word, this.wordAlpha, 0);
    c.font = "700 78px 'Gabarito Variable', sans-serif";
    put(this.turned, BED.now, this.twistAlpha, 98);
    c.restore();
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
    if (this.prints.length) { // a sprawled body: the mat hangs under every part of it
      let deep = 0;
      for (const p of this.prints) {
        const near = Math.max(0, 1 - Math.hypot(u - p.u, v * 0.7) * 1.05) ** 1.3 * Math.min(1, (1 - Math.abs(u)) / (1 - Math.abs(p.u)));
        deep = Math.max(deep, p.deep * near);
      }
      return v * MAT_V - deep * (1 - Math.abs(v) ** 5);
    }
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
    this.slab(BED.padDark, 0.985, RIM_V * 0.95);
    c.save();
    c.translate(0, 0.022);
    this.slab(mixColor(BED.padFar, BED.pad, 0.45), 0.985, RIM_V * 0.95);
    c.restore();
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
    // The far side of the weave picks up the sky.
    const sheen = c.createLinearGradient(-0.5, -MAT_V, 0.4, MAT_V);
    sheen.addColorStop(0, mat);
    sheen.addColorStop(0.45, mat);
    sheen.addColorStop(1, mixColor(mat, BED.under, 0.9));
    c.fillStyle = sheen;
    c.beginPath();
    c.moveTo(this.matX(-1, 1), MAT_V);
    c.lineTo(this.matX(1, 1), MAT_V);
    for (let i = N; i >= 0; i--) {
      const u = (i / N) * 2 - 1;
      c.lineTo(this.matX(u, -1), this.lowAt(u));
    }
    c.fill();

    const art = matArt(BED.art);
    if (art) { // painted on, and it stretches too
      c.globalAlpha = 1 - this.glow * 0.45;
      for (const { color, at } of art) {
        c.fillStyle = color;
        c.beginPath();
        for (const [u, v] of at) c.lineTo(this.matX(u, v), this.matY(u, v));
        c.fill();
      }
      c.globalAlpha = 1;
    }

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
    this.drawRings();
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

  private drawRings(): void {
    const { c } = this;
    for (const q of this.rings) {
      const t = q.age / 0.6, out = 1 - (1 - t) ** 2.2, wide = 0.08 + (0.35 + 0.75 * q.force) * out, mid = q.x / (BED_R * MAT_U);
      c.globalAlpha = (1 - t) ** 1.3 * (q.gold ? 0.95 : 0.4 * q.force);
      c.strokeStyle = q.gold ? BED.now : BED.mark;
      c.lineWidth = (q.gold ? 0.06 : 0.04) * (1 - 0.7 * t);
      c.beginPath();
      let on = false; // it runs off the edge of the mat
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2, u = mid + Math.cos(a) * wide, v = Math.sin(a) * wide * 1.5;
        if (Math.abs(u) > 0.97 || Math.abs(v) > 0.95) { on = false; continue; }
        c[on ? 'lineTo' : 'moveTo'](this.matX(u, v), this.matY(u, v));
        on = true;
      }
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** The lowest the mat hangs at this point along it, from the near edge to the far one. */
  private lowAt(u: number): number {
    let low = Infinity;
    for (let k = 0; k <= 8; k++) low = Math.min(low, this.matY(u, k / 6 - 1));
    return low;
  }

  /** The wall at the end, standing on the grass as deep as the trampoline is. The jumper goes up the middle of its side. */
  private wall(sim: Trampoline, y: number): void {
    const { c } = this, near = WALL_X * (1 + SPLAY * 0.8), away = WALL_X * (1 - SPLAY * 0.8), foot = GROUND - 0.16, V = RIM_V * 0.8, end = near + WALL_W;
    c.save();
    c.translate((1 - this.wallIn) * (this.w / this.scale / 2 + this.camX - away + 0.5), 0); // it slides in over the grass from the side
    // Its shadow on the grass, then the side by the trampoline, the top, and the face.
    c.globalAlpha = 0.3;
    c.fillStyle = '#04142a';
    c.beginPath();
    c.ellipse(near + WALL_W * 0.45, foot + 0.02, WALL_W * 0.72, 0.16, 0, 0, 7);
    c.fill();
    c.globalAlpha = 1;
    const quad = (color: string, ...p: number[]) => {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
      c.fill();
    };
    const side = mixColor(WALL.face, '#10162e', 0.34);
    quad(side, away, foot + V * 1.6, near + 0.01, foot, near + 0.01, WALL_H - V, away, WALL_H + V);
    quad(WALL.top, away, WALL_H + V, near, WALL_H - V, end + 0.02, WALL_H - V, end * 0.93, WALL_H + V);
    quad(mixColor(WALL.top, '#fff6e0', 0.45), near, WALL_H - V - 0.01, near, WALL_H - V + 0.03, end, WALL_H - V + 0.03, end, WALL_H - V - 0.01);
    this.face.draw(c, near, foot, WALL_W, WALL_H - V - foot, this.scale);
    // Where the feet are about to go, or are.
    const on = !sim.wall ? 0 : sim.phase === 'wall' ? 0.3 : Math.max(0, 0.22 - Math.abs(WALL_X - 0.3 - sim.x) * 0.2);
    if (sim.phase === 'top') {
      c.globalAlpha = 0.28;
      c.fillStyle = '#04090f';
      c.beginPath();
      c.ellipse(sim.x + 0.06, WALL_H - 0.02, 0.34, 0.06, 0, 0, 7);
      c.fill();
    } else if (on > 0.02 && y > 0 && y < WALL_H) {
      c.globalAlpha = on;
      c.fillStyle = '#04090f';
      c.beginPath();
      c.ellipse(WALL_X, y + 0.1, 0.05, 0.42, 0, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();
  }

  private legs(far: boolean, flex: number): void {
    const { c } = this;
    const paint = (color: string, wide: number, shift: number) => {
    c.save();
    c.translate(shift, 0);
    c.strokeStyle = color;
    c.lineWidth = wide;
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
    c.restore();
    };
    const tone = far ? BED.legFar : BED.leg;
    paint(mixColor(tone, '#0b1826', 0.35), far ? 0.06 : 0.078, 0);
    paint(tone, far ? 0.036 : 0.05, 0.008);
    if (!far) paint(mixColor(tone, '#ffffff', 0.45), 0.012, 0.02);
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
    if (BED.padArt !== 'none') { c.globalAlpha = 1 - hit; padArt(c, BED.padArt, BED.padInk, -half, half, y, 0.15); c.globalAlpha = 1; }
    // Light along its top, and the seams between the cushions.
    c.translate(0, 0.055);
    bar(mixColor(mixColor(BED.pad, BED.now, hit), '#fff6e0', 0.42), -half * 0.99, half * 0.99, 0.022);
    c.translate(0, -0.055);
    c.strokeStyle = mixColor(BED.pad, BED.padDark, 0.6);
    c.lineWidth = 0.012;
    c.beginPath();
    for (const u of [-0.72, -0.36, 0.36, 0.72]) {
      c.moveTo(u * half, y - 0.075);
      c.lineTo(u * half, y + 0.075);
    }
    c.stroke();

    this.lights(y, half * 0.93, count, window);
    c.restore();
  }

  private lights(y: number, run: number, count: number, window: number): void {
    const { c } = this;
    const bar = (color: string, x0: number, x1: number, w: number) => {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x0, y);
      c.lineTo(x1, y);
      c.stroke();
    };
    c.lineCap = 'round';
    // Two lights run in from the ends and meet at the moment to swing. Gold in the middle is the perfect
    // window, drawn to scale: inside it counts.
    const gate = Math.max(0.05, run * window);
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

  /** A ring runs out over the bed from the feet: gold when it was done right. */
  ripple(x: number, force: number, gold: boolean): void {
    this.rings.push({ x, force, gold, age: 0 });
    if (this.rings.length > 6) this.rings.shift();
  }

  /** A bad landing: the view jumps in and shakes, and the hat goes flying. */
  crash(force: number, at: Joints, vx: number): void {
    this.punch = force;
    this.bump(0.1 + 0.28 * force);
    this.figure.dazed = true;
    if (this.figure.loose && force > 0.45) {
      this.figure.bare = true;
      const way = Math.sign(at.head.x - at.pelvis.x) || 1;
      this.cap = { x: at.head.x, y: at.head.y > -2 ? Math.max(0.1, at.head.y) : at.head.y, vx: vx + way * (0.5 + 0.5 * force), vy: 3.6 + 2 * force, a: 0, va: way * (5 + 5 * force) };
    }
  }

  /** The hat tumbles off, bounces on the bed, and is back on the head when the jumper gets up. */
  private drawCap(dt: number, down: boolean, floor: number): void {
    if (!down) this.cap = null;
    const q = this.cap;
    if (!q) return;
    q.vy -= 8.5 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.a += q.va * dt;
    if (q.y < floor && q.vy < 0) {
      q.y = floor;
      q.vy *= -0.55;
      q.vx *= 0.7;
      q.va *= 0.6;
    }
    const { c } = this;
    c.save();
    c.translate(q.x, q.y);
    c.scale(1.35, 1.35);
    this.figure.drawHat(c, { x: 0, y: 0 }, q.a, -0.6);
    c.restore();
  }

  /** Streaks round a body that is really spinning: the faster, the longer. */
  private rush(sim: Trampoline, y: number): void {
    const rate = sim.spinRate, much = Math.min(1, (Math.abs(rate) - 8.2) / 6);
    if (much <= 0) return;
    const { c } = this, way = -Math.sign(rate), now = -sim.angle, long = 0.5 + 1.1 * much;
    c.strokeStyle = '#fffaf0';
    c.lineCap = 'round';
    for (const [turn, r] of [[0.5, 0.66], [0.5 + Math.PI, 0.66], [2.1, 0.8], [2.1 + Math.PI, 0.8]]) {
      for (let i = 0; i < 4; i++) { // fades toward the tail
        const a = now + turn - (way * long * i) / 4, b = now + turn - (way * long * (i + 1.05)) / 4;
        c.globalAlpha = 0.6 * much * (1 - i / 4);
        c.lineWidth = 0.028 * (1 - i / 5);
        c.beginPath();
        c.arc(sim.x, y, r, a, b, way > 0);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  /** Into the foam. */
  foam(x: number, force: number): void {
    this.track.burst(x, force);
  }

  /** A dive goes in. */
  splash(x: number, kind: 'column' | 'plain' | 'sheet', power: number): void {
    this.cliff.splash(x, kind, power);
  }

  /** What the face says, for a while. */
  /** The friends at the tricking spot shout for it, or wince. */
  cheer(much: number): void {
    this.track.crew.feel(much);
  }
  feel(mood: number): void {
    this.mood = mood;
  }

  /** A shower for landing a whole line. */
  celebrate(x: number): void {
    for (let i = 0; i < 46; i++) {
      const a = (Math.PI * (i + 0.5)) / 46, v = 3 + Math.random() * 5;
      this.sparks.push({ x: x + Math.cos(a) * 0.4, y: 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: -Math.random() * 0.25 });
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

  /** A light brush mark behind the feet: thin, see-through and tapering to nothing. */
  private trail(): void {
    const LIFE = 1.05;
    const { c, ribbon } = this;
    while (ribbon.length && this.clock - ribbon[0].at > LIFE) ribbon.shift();
    if (TRAIL.kind !== 'ribbon') return this.fancy(LIFE);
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
    c.globalAlpha = 0.5;
    for (let i = 0; i < ribbon.length; ) {
      // One filled shape per stretch of the same side.
      const face = ribbon[i].side >= 0, left: Vec[] = [], right: Vec[] = [];
      let k = i;
      for (; k < ribbon.length && ribbon[k].side >= 0 === face && (k === i || ribbon[k].at - ribbon[k - 1].at < 0.05); k++) {
        const a = soft[Math.max(i, k - 1)], b = soft[Math.min(ribbon.length - 1, k + 1)];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        const w = 0.036 * (1 - (this.clock - ribbon[k].at) / LIFE) * (0.15 + 0.85 * Math.abs(ribbon[k].side));
        left.push({ x: soft[k].x - (dy / d) * w, y: soft[k].y + (dx / d) * w });
        right.push({ x: soft[k].x + (dy / d) * w, y: soft[k].y - (dx / d) * w });
      }
      if (left.length > 1) {
        c.fillStyle = RIBBON[face ? 0 : 1];
        c.beginPath();
        for (const p of left) c.lineTo(p.x, p.y);
        for (const p of right.reverse()) c.lineTo(p.x, p.y);
        c.fill();
      }
      i = Math.max(k, i + 1);
    }
    c.globalAlpha = 1;
  }

  /** The other things that can follow the feet. Each bit is worked out from where the feet were, so it stays put as it fades. */
  private fancy(LIFE: number): void {
    const { c, ribbon } = this, { kind } = TRAIL;
    if (kind === 'none') return;
    const bits = BITS[kind];
    if (bits) {
      for (const p of ribbon) {
        const id = Math.round(p.at / STEP / 3);
        if (id % bits.every) continue;
        const t = (this.clock - p.at) / LIFE, h = (id * 0.618) % 1, x = p.x + (h - 0.5) * 0.16 + Math.sin(t * 5 + id) * 0.05, y = p.y + ((id * 0.381) % 1 - 0.5) * 0.12 + bits.up * t * t;
        const s = bits.size * (0.7 + 0.6 * h) * (1 - t * t * 0.6), a = t * 3 + id;
        c.globalAlpha = Math.min(1, (1 - t) * 2.2) * 0.92;
        c.fillStyle = c.strokeStyle = bits.colors[Math.floor(h * 97) % bits.colors.length];
        if (bits.shape === 'ring') { c.lineWidth = s * 0.2; c.beginPath(); c.arc(x, y, s, 0, 7); c.stroke(); }
        else if (bits.shape === 'bar') { c.lineWidth = s * 0.55; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s); c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); c.stroke(); }
        else glyph(c, bits.shape, x, y, s, bits.shape === 'heart' || bits.shape === 'bolt' ? Math.PI + Math.sin(a) * 0.3 : a);
      }
      c.globalAlpha = 1;
      return;
    }
    if (kind === 'fire') { // flames that lick upward, red and big at first, then yellow inside
      for (const [k, from, colors] of [[1, 0, ['#ff5a1f', '#ff7a2a', '#e83a1f']], [0.52, 0.02, ['#ffd04a', '#ffb52e', '#ffe98a']]] as const) {
        for (const p of ribbon) {
          const id = Math.round(p.at / STEP / 3), t = (this.clock - p.at) / LIFE + from;
          if (id % 2 || t > 0.8) continue;
          const h = (id * 0.618) % 1, s = 0.23 * k * (1 - t / 0.8) ** 0.8 * (0.65 + 0.6 * h);
          c.fillStyle = colors[id % 3];
          glyph(c, 'leaf', p.x + (h - 0.5) * 0.12 + Math.sin(t * 9 + id) * 0.04, p.y + 0.9 * t * t + s * 0.4, s, Math.PI / 2 + Math.sin(t * 11 + id) * 0.3);
        }
      }
      return;
    }
    if (kind === 'comet') { // one long taper behind a bright head, shedding sparks
      c.lineCap = 'round';
      for (const [color, k, long] of [['#4a7bff', 1, 1], ['#9fdcff', 0.62, 0.72], ['#ffffff', 0.3, 0.45]] as const) {
        c.strokeStyle = color;
        for (let i = 0; i < ribbon.length - 1; i += 2) {
          const p = ribbon[i], q = ribbon[Math.min(i + 2, ribbon.length - 1)], t = (this.clock - p.at) / LIFE / long;
          if (t >= 1 || q.at - p.at > 0.05) continue;
          c.lineWidth = 0.2 * k * (1 - t) ** 1.4;
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(q.x, q.y);
          c.stroke();
        }
      }
      for (const p of ribbon) {
        const id = Math.round(p.at / STEP / 3), t = (this.clock - p.at) / LIFE;
        if (id % 5) continue;
        const h = (id * 0.618) % 1;
        c.globalAlpha = Math.min(1, (1 - t) * 2);
        c.fillStyle = id % 2 ? '#ffffff' : '#bfe6ff';
        glyph(c, 'star', p.x + (h - 0.5) * 0.5 * (0.3 + t), p.y - 0.3 * t * t + ((id * 0.381) % 1 - 0.5) * 0.3, 0.055 * (0.6 + h), t * 3 + id);
      }
      c.globalAlpha = 1;
      return;
    }
    // Bands side by side: a rainbow, or two lines of light.
    const colors = kind === 'rainbow' ? RAINBOW : ['#ff3fc8', '#3ff0ff'], wide = kind === 'rainbow' ? 0.026 : 0.07;
    c.lineCap = c.lineJoin = 'round';
    colors.forEach((color, n) => {
      const across = (n - (colors.length - 1) / 2) * wide;
      c.strokeStyle = color;
      for (let part = 0; part < 4; part++) { // thinner and fainter toward the tail
        c.globalAlpha = 0.24 + part * 0.2;
        c.lineWidth = (kind === 'rainbow' ? 0.028 : 0.022) * (0.4 + 0.2 * part);
        c.beginPath();
        let on = false;
        const from = Math.floor((ribbon.length * part) / 4), to = Math.min(ribbon.length - 1, Math.floor((ribbon.length * (part + 1)) / 4));
        for (let i = from; i <= to; i++) {
          const a = ribbon[Math.max(0, i - 2)], b = ribbon[Math.min(ribbon.length - 1, i + 2)], p = ribbon[i];
          if (!p || (i > from && p.at - ribbon[i - 1].at > 0.05)) { on = false; if (!p) continue; }
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          c[on ? 'lineTo' : 'moveTo'](p.x - (dy / d) * across, p.y + (dx / d) * across);
          on = true;
        }
        c.stroke();
      }
    });
    c.globalAlpha = 1;
  }
}

const RAINBOW = ['#ff5d5d', '#ffa24a', '#ffe15c', '#5ecf7a', '#4a9bff', '#a56bff'];
/** Trails made of small things left behind: what they are, their colours, how fast they rise or sink, and size. */
const BITS: Record<string, { shape: string; colors: string[]; up: number; size: number; every: number }> = {
  stars: { shape: 'star', colors: ['#ffe15c', '#fff6cf', '#ffb93a'], up: -0.5, size: 0.095, every: 3 },
  hearts: { shape: 'heart', colors: ['#ff5d8a', '#ff9fc0', '#ff3f6a'], up: 0.45, size: 0.095, every: 3 },
  petals: { shape: 'leaf', colors: ['#ffc4d8', '#ff9fc0', '#fff0f5'], up: -0.45, size: 0.11, every: 2 },
  leaves: { shape: 'leaf', colors: ['#e2571f', '#ffb52e', '#c43a2a'], up: -0.55, size: 0.095, every: 2 },
  bubbles: { shape: 'ring', colors: ['#dffaff', '#a8ecff'], up: 0.6, size: 0.075, every: 3 },
  snow: { shape: 'dot', colors: ['#ffffff', '#dcefff'], up: -0.4, size: 0.042, every: 1 },
  bolts: { shape: 'bolt', colors: ['#fff27a', '#8ae8ff'], up: 0, size: 0.11, every: 3 },
  confetti: { shape: 'bar', colors: ['#ff5d7a', '#ffd34f', '#4fcf9f', '#3f9bff', '#b06bff'], up: -0.6, size: 0.055, every: 1 },
};
const RISE = 1.6; // s back up the cliff
const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * u * (u * (6 * u - 15) + 10); };
/** Share of the way to go this frame, the same at any frame rate. */
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
