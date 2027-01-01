import { lowest, mixPose, placeJoints, pose, shapeOf, type Pose } from './body';
import { Floor, type LimbName } from './floor';
import { along, landingPose, meetFor, windUp, wayOf, type Frames } from './moves';
import { clamp, STEP, TAU, type Controls } from './trampoline';
import type { TrickInput } from './tricks';
import type { Tuning } from './tuning';

const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

/** Flat ground gives nothing back: lower and quicker than anything with springs in it. */
export const spotTuning = (t: Tuning): Tuning => ({
  ...t, gravity: 7.4, spin: t.spin * 1.72, perfect: t.perfect * 1.35, minHeight: 0.5, startHeight: 1, flipHeight: 0.9, lowHeight: 0.8, maxHeight: 4, lowSpin: 0.97,
});

/** The leg she is on. '' is both. */
export type Leg = 'L' | 'R' | '';
/** What gets her from one trick into the next. It follows from the leg the last one lands on, the one the next leaves from and which way each faces. */
export type Link = 'J-step' | 'Punch' | 'Pop' | 'Reverse pop' | 'Swingthrough' | 'Reversal' | 'Vanish' | 'Wrap';
/** s on the ground: three steps out of the run, one leg or a step across, and off two feet. */
const TIME = { run: 0.84, step: 0.56, both: 0.48 };

type Foot = 'toeL' | 'toeR';
/** One foot lifted and put down again, between these parts of the time on the ground. */
interface Move { k: Foot; from: number; to: number; x: number; high: number; was: [x: number, y: number] | null }
/** Where the feet go this time. `way`: which way she ends up facing. `set`: when the leg she leaves from is down. `off`: when each foot comes away for good. `x`: where she leaves from. */
interface Steps { key: string; way: number; moves: Move[]; set: number; off: Record<Foot, number>; turned: number; x: number }

/** The ends of the legs in a pose, from the front one's point of view: on one leg with the other still behind. */
const DOWN: Record<'L' | 'R', Pose> = {
  L: pose({ hip: -0.02, knee: 0.44, shoulder: 1.3, elbow: 0.35, spine: 0.16, split: 0.34, look: 0.2, kick: 0.26, point: 0.3, wide: 0.75 }),
  R: pose({ hip: -0.02, knee: 0.44, shoulder: 1.3, elbow: 0.35, spine: 0.16, split: -0.34, look: 0.2, kick: -0.26, point: 0.3, wide: 0.75 }),
};
/** Turning on the ball of a foot: tall, arms out and low. */
const TURN = pose({ hip: 0.2, knee: 0.42, shoulder: 0.6, elbow: 0.85, spine: 0.14, look: 0.1, wide: 0.55, swing: 0.3, point: 0.3 });
const standing = (p: Pose) => -lowest(placeJoints(shapeOf(p), 0, 0, 0, 0));
/** A smooth way through heights at these times, with these speeds at the ends. */
function through(keys: [t: number, y: number][], at: number, v0: number, v1: number): number {
  const n = keys.length - 1, i = Math.max(0, Math.min(n - 1, keys.findIndex(([t]) => at < t) - 1 + (at >= keys[n][0] ? n + 1 : 0)));
  const slope = (k: number) => (k === 0 ? v0 : k === n ? v1 : (keys[k + 1][1] - keys[k][1]) * (keys[k][1] - keys[k - 1][1]) <= 0 ? 0 : (keys[k + 1][1] - keys[k - 1][1]) / (keys[k + 1][0] - keys[k - 1][0]));
  const [a, b] = [keys[i], keys[i + 1]], w = b[0] - a[0], u = clamp((at - a[0]) / w, 0, 1);
  return a[1] * (1 + 2 * u) * (1 - u) ** 2 + slope(i) * w * u * (1 - u) ** 2 + b[1] * u * u * (3 - 2 * u) - slope(i + 1) * w * u * u * (1 - u);
}
const SINK: Record<'L' | 'R', Pose> = {
  L: pose({ hip: 0.5, knee: 0.92, shoulder: 0.7, elbow: 0.5, spine: 0.3, split: 0.3, look: 0.15, kick: 0.16, point: 0.4, wide: 0.7 }),
  R: pose({ hip: 0.5, knee: 0.92, shoulder: 0.7, elbow: 0.5, spine: 0.3, split: -0.3, look: 0.15, kick: -0.16, point: 0.4, wide: 0.7 }),
};

// A tornado kick: up off the left leg with the right knee driving and the arms wrapping, then the left leg kicks over the top of it.
const CHEAT: Frames = [
  [0, pose({ hip: 0.3, knee: 0.95, shoulder: -0.3, elbow: 0.5, spine: 0.24, split: 0.5, look: 0.1, kick: 0.1, point: 0.4, wide: 0.5, swing: -0.3 })],
  [0.45, pose({ hip: 0.34, knee: 0.85, shoulder: 0.7, elbow: 0.7, spine: 0.1, split: -0.25, look: 0, kick: 0.35, point: 0.7, wide: 0.5, swing: -0.2 })],
  [1, pose({ hip: 0.5, knee: 0.72, shoulder: 1.9, elbow: 0.9, spine: -0.04, split: -0.66, look: -0.05, kick: 0.64, point: 0.9, wide: 0.3 })],
];
const TORNADO: Frames = [
  [0, CHEAT[2][1]],
  [0.24, pose({ hip: 0.62, knee: 0.86, shoulder: 1.5, elbow: 1.5, spine: 0, split: -0.55, look: 0, kick: 0.5, point: 1, wide: 0.2 })],
  [0.42, pose({ hip: 0.95, knee: 0.95, shoulder: 1.2, elbow: 1.2, spine: -0.08, split: 0.45, look: 0, kick: 0.1, point: 1, wide: 0.6, apart: 0.35 })],
  [0.56, pose({ hip: 1.2, knee: 0.5, shoulder: 1.2, elbow: 0.5, spine: -0.32, split: 1.16, look: 0.15, kick: 0.46, point: 0.9, wide: 0.95, swing: -0.3, apart: 0.2 })],
  [0.7, pose({ hip: 0.95, knee: 0.5, shoulder: 1.1, elbow: 0.5, spine: -0.24, split: 0.95, look: 0.2, kick: 0.44, point: 0.9, wide: 0.95, swing: -0.2 })],
  [0.86, pose({ hip: 0.4, knee: 0.5, shoulder: 1.2, elbow: 0.45, spine: 0.04, split: 0.1, look: 0.25, kick: 0.24, point: 0.5, wide: 0.8 })],
];
const BEGUN = 0.7; // rad it has turned by the time it leaves the ground
/** s of its flight at which the leg goes up. */
const KICK_AT = 0.46;

/**
 * Tricking on flat ground. A thumb still down as she lands keeps it going: she comes down on the leg that trick really lands on,
 * and gets on to the leg the next one leaves from. Always down the line to the right, so a swipe means the same every time.
 * With no swipe it is a tornado kick, or a 540 when it lands on the kicking leg to go on.
 */
export class Spot extends Floor {
  /** The leg the last thing came down on. */
  landed: Leg = 'L';
  private spun = false; // a kick, this jump
  private whipped = false; // and the leg has gone up
  private way2: Link = 'Vanish'; // how this landing goes on
  private first = true; // nothing to go on from yet
  private steps: Steps | null = null;
  private way = 1; // the way she faces as she leaves, -1 with her back to where she is going
  private met: [y: number, v: number] = [0, 0]; // how she came down
  private tapped = false; // the free foot has touched down and is off again

  override get end(): number {
    return Infinity;
  }

  protected override get runs(): number {
    return 0.95;
  }

  /** A jog, not a sprint. */
  protected override runAt(t: number): number {
    return 0.5 + 1.9 * smooth(t / 0.7);
  }

  protected override get joins(): boolean {
    return false;
  }

  /** With a thumb down and nowhere swiped, it is a kick. */
  private get kicks540(): boolean {
    return this.going && !this.lean && this.swing.lift <= 0;
  }

  /** The leg the next one leaves from. */
  private get leaves(): Leg {
    if (this.kicks540) return 'L';
    const style = this.lean ? this.styleNow() : undefined, back = this.lean < 0;
    return !style ? '' : back ? 'R' : 'L';
  }

  /** The leg what she is doing now comes down on, when it is to carry on. */
  private get lands(): Leg {
    if (this.phase === 'run') return 'R'; // the stride ends with that one out in front
    if (this.spun) return 'L';
    const back = this.throwsBack;
    if (!this.style) return this.halfTwists >= 2 && this.leaves === 'R' ? 'R' : ''; // a full can come down ready to swing through
    if (wayOf(this.style, back).path) return 'R';
    return back ? (this.style === 'gainer' && (this.kicked || this.leaves === 'R') ? 'R' : 'L') : 'R'; // to swing through again, or after a gainer switch, the legs change in the air
  }

  private linkFor(on: Leg, off: Leg, turns: boolean): Link {
    if (!on) return off ? 'Reverse pop' : 'Punch';
    if (!off) return 'Pop';
    if (on !== off) return 'Vanish';
    if (turns) return 'Wrap';
    return this.landing.grade === 'sketchy' && this.phase === 'bed' ? 'Reversal' : 'Swingthrough';
  }

  protected override timeOnBed(): number {
    const run = this.phase === 'run' || (this.phase === 'bed' && this.first);
    return (run ? TIME.run : this.lands || this.leaves || !this.going ? TIME.step : TIME.both) * this.tuning.bedTime;
  }

  /** Nothing chosen yet, and still time to. */
  private get open(): boolean {
    return this.kicks540 && !this.released && this.bedPhase < 0.3;
  }

  /** The way to face for what comes next. A cork goes in backwards, and so does a backflip out of the run. */
  private wayFor(now: number): number {
    if (!this.going || this.open) return now;
    const style = this.styleNow();
    if (!this.lean || this.lean > 0 || style === 'side') return 1;
    if (style === 'gainer') return this.first ? 1 : now;
    return style || this.first ? -1 : now;
  }

  // A swipe means the same whichever way she is facing, so they are all read as if she faced down the line.
  protected override get facing(): number {
    return this.phase === 'bed' ? 1 : super.facing;
  }
  override get faces(): number {
    return 1;
  }
  private down<T>(what: () => T): T {
    const real = this.twist;
    this.twist = 0;
    try { return what(); } finally { this.twist = real; }
  }
  override get thrown(): string {
    return this.down(() => super.thrown);
  }
  override get choices(): { names: string[]; now: number } | null {
    return this.down(() => super.choices);
  }

  protected override get gathers(): Pose {
    return this.setFor();
  }

  /** Coming down on the leg it lands on, wherever the next one leaves from. */
  protected override setFor(): Pose {
    const on = this.phase === 'bed' ? '' : this.lands, off = this.leaves;
    if (this.phase === 'bed') return this.kicks540 ? CHEAT[2][1] : off ? windUp(this.styleNow(), this.lean < 0, 0, 1) : this.down(() => super.setFor());
    if (on && on !== off) return DOWN[on];
    if (!on && off) { // both feet first, then up off the one, with the arms on their way already
      const { shoulder, elbow, swing, wide } = meetFor(this.styleNow(), this.lean < 0);
      return { ...landingPose(undefined, true), shoulder, elbow, swing, wide };
    }
    if (this.kicks540) return DOWN.L;
    return off ? meetFor(this.styleNow(), this.lean < 0) : this.down(() => super.setFor());
  }

  protected override get spins(): boolean {
    return this.spun;
  }

  protected override restingPose(toBed: number): Pose {
    if (!this.spun) {
      const going = this.going && this.vy < 0, near = clamp(1.4 - toBed * 4, 0, 1), p = super.restingPose(toBed);
      return going && !this.style && near > 0 && !(this.picked && this.lean) && this.lands ? mixPose(p, this.setFor(), near) : p;
    }
    const s = clamp(this.airTime / this.flightTime, 0, 1), near = smooth((s - 0.8) / 0.18);
    return mixPose(along(TORNADO, s), this.going ? this.setFor() : landingPose(undefined, true), near);
  }

  /** The turn of a kick is part of the jump, and all in the same direction. */
  protected override corkTwist(): void {
    if (!this.spun) return super.corkTwist();
    const s = clamp(this.airTime / (this.flightTime * 0.92), 0, 1), on = s * (1.5 - 0.5 * s * s);
    this.twistVel = clamp((this.startTwist + BEGUN + (TAU - BEGUN) * on - this.twist) / STEP, -45, 45);
  }

  protected override restHalves(ahead: number): number {
    if (!this.spun) return super.restHalves(ahead);
    return 2 * Math.max(1, Math.round((this.twist + this.twistVel * ahead - this.startTwist) / TAU));
  }

  protected override nameOf(did: TrickInput): string {
    if (!this.spun) return super.nameOf(did);
    const n = Math.max(1, Math.round((this.twist - this.startTwist) / TAU)), on = this.going;
    return n === 1 ? (on ? '540 kick' : 'Tornado kick') : `Cheat ${n * 360 + (on ? 180 : 0)}`;
  }

  protected override setMomentum(): void {
    super.setMomentum();
    this.first = false;
    if (!this.spun) return;
    if (this.lean) this.spun = false; // the swipe came late, but it came
    else this.freeTwist = true;
  }

  protected override react(height: number): void {
    super.react(height);
    if (this.spun) this.cheer = '';
  }

  protected override stepAir(input: Controls, pressed: boolean, letGo: boolean): void {
    super.stepAir(input, pressed, letGo);
    if (!this.spun || this.whipped || this.phase !== 'air' || this.airTime < this.flightTime * KICK_AT) return;
    this.whipped = true;
    this.events.push({ type: 'kick' });
  }

  // On the ground

  protected override touchDown(input: Controls): void {
    super.touchDown(input);
    this.first = false;
  }

  protected override toBed(): void {
    const { twist, twistVel, phase, turned } = this, on = phase === 'run' ? 'R' : this.lands;
    this.landed = on;
    if (phase === 'run') {
      this.first = true;
      this.go = 0.35; // a good J-step carries a lot
    }
    this.facedDown = Math.cos(twist) >= 0 ? 1 : -1;
    this.setOffFrom = { ...this.pose };
    this.begun = 0;
    this.met = [this.y, this.vel[1]];
    super.toBed();
    this.twist = twist;
    this.turned = turned;
    this.twistVel = phase === 'air' ? clamp(twistVel, -12, 12) : 0;
    this.spun = this.whipped = this.tapped = false;
    this.steps = null;
    this.joints = this.place();
    for (const k of ['toeL', 'toeR'] as const) {
      this.limbs[k].gone = false;
      this.hold(k, on ? k === `toe${on}` && this.joints[k].y < 0.12 : this.joints[k].y < 0.05);
    }
  }

  protected override square(): void {}

  protected override get dips(): number {
    return this.going && (this.landed || this.leaves) ? 0.74 : 0.66;
  }

  protected override get onward(): boolean {
    return false;
  }

  /** Works out the footwork, and again whenever something else is chosen. */
  private tread(): Steps {
    const { landed: on, leaves, going, open, bedPhase: p } = this, now = Math.cos(this.twist) >= 0 ? 1 : -1;
    const off = going && !open ? leaves : '', was = this.steps, late = (1 - p) * this.bedTime < 0.24;
    const key = `${open ? 'wait' : off || (going ? 'both' : 'stop')}${this.wayFor(was && !late ? was.way * (was.way === now ? 1 : -1) : now)}${this.styleNow() ?? ''}`;
    if (was && (was.key === key || late)) return was;
    const way = late ? now : this.wayFor(now), turns = way !== now, moves: Move[] = [], away: Record<Foot, number> = { toeL: 9, toeR: 9 };
    const step = (k: Foot, from: number, to: number, x: number, high = 0.1) => { // later if it is late already, but never cut short
      const at = Math.max(from, p), end = Math.min(0.9, Math.max(to, at + (to - from) * 0.75));
      moves.push({ k, from: at, to: end, x, high, was: null });
      return end;
    };
    const at = (k: Foot) => (this.limbs[k].on ? this.limbs[k].x : this.joints[k].x);
    let set = 0, x = this.x;
    if (this.first) { // right, left, and then round or on
      const l = was ? (was.moves.find((m) => m.k === 'toeL')?.x ?? at('toeL')) : at('toeR') + 0.46;
      if (!was || p < 0.36) step('toeL', 0.04, 0.34, l, turns ? 0.15 : 0.1);
      x = l;
      set = 0.34;
      if (going && !open && off !== 'L') {
        x = off ? l + (way < 0 ? -0.2 : 0.44) : l - 0.02;
        set = step('toeR', 0.38, 0.6, x, 0.08);
        if (off) away.toeL = set + 0.02;
      } else if (off === 'L') away.toeR = 0.42;
      else if (!going) step('toeR', 0.4, 0.66, l + 0.04);
    } else if (!on && !off) {
      x = (at('toeL') + at('toeR')) / 2;
      x = clamp(this.x + this.vx * 0.1, x, x + 0.16);
      if (turns) {
        step('toeL', 0.06, 0.34, x + 0.16);
        set = step('toeR', 0.3, 0.56, x + 0.16);
        x += 0.16;
      }
    } else if (!off) { // the other one comes down beside it
      const a: Foot = on === 'L' ? 'toeL' : 'toeR', b: Foot = on === 'L' ? 'toeR' : 'toeL';
      if (open) {
        x = at(a);
        away[b] = 0;
      } else {
        const to = Math.max(at(a) + 0.05, this.x + 0.08 + this.vx * 0.14);
        set = step(b, 0.05, 0.42, to);
        x = at(a) + (to - at(a)) * 0.7;
      }
    } else {
      const b: Foot = off === 'L' ? 'toeL' : 'toeR', a: Foot = off === 'L' ? 'toeR' : 'toeL';
      if (on === off) {
        x = at(b);
        away[a] = 0;
      } else if (!on && !turns) { // down with the feet left behind: that one steps in under the hips
        x = at(b);
        away[a] = 0.25;
        if (x < this.x - 0.14) {
          x = this.x + 0.06;
          set = step(b, 0.06, 0.34, x, 0.06);
          away[a] = 0.4;
        }
      } else {
        x = at(a) + (way < 0 ? (turns ? 0.06 : 0.26) : 0.44);
        set = step(b, 0.05, 0.42, x, turns ? 0.14 : 0.1);
        away[a] = set + 0.04;
      }
    }
    this.way = way;
    return { key, way, moves, set, off: away, turned: turns ? (this.first ? 0.58 : on === off && on ? 0.66 : 0.52) : 0.4, x };
  }

  protected override onBed(vOut: number, input: Controls): void {
    const was = this.steps, s = (this.steps = this.tread()), left = Math.max(0.06, (s.turned - this.bedPhase) * this.bedTime);
    if (s !== was) this.way2 = this.first ? 'J-step' : this.linkFor(this.landed, this.leaves, s.way !== (Math.cos(this.twist) >= 0 ? 1 : -1));
    // Round to the way it has to face, on in the direction it was turning when there is nothing between them.
    let to = Math.round((this.twist + 0.5) / TAU) * TAU;
    if (s.way < 0) to = Math.round((this.twist + 0.5 - Math.PI) / TAU) * TAU + Math.PI;
    const begun = this.kicks540 && !this.open ? BEGUN * smooth((this.bedPhase - 0.6) / 0.4) ** 1.5 : 0, rest = this.twist - this.begun;
    this.twistVel += clamp((6 * (to - rest)) / (left * left) - (4 * this.twistVel) / left, -900, 900) * STEP;
    this.faceTo = to;
    const next = rest + this.twistVel * STEP;
    this.begun = begun;
    super.onBed(vOut, input);
    this.twist = next + begun;
  }
  private begun = 0; // rad of a kick's own turn in `twist` already
  private faceTo = 0;

  /** The spin is for the way she will be facing. */
  protected override throwOf(flight: number): number {
    return super.throwOf(flight) * this.way;
  }

  protected override get gives(): number {
    return 0;
  }

  protected override bedPose(p: number, push: number, rising: boolean): Pose {
    const { landed: on, leaves: off, steps } = this, { set } = steps!;
    if (!this.going || (!on && !off && !set)) return super.bedPose(p, push, rising);
    // Down on to what it landed on, over to what it leaves from, and up.
    const late = Math.max(0, set - 0.14), q = clamp((p - late) / (1 - late), 0, 1), up = clamp((q - 0.36) / 0.62, 0, 1) ** 0.88, sunk = Math.sin(Math.PI * q) ** 2;
    const next = this.open ? SINK[on || 'R'] : !off ? super.bedPose(q, sunk, q > 0.5) : this.kicks540 ? along(CHEAT, up) : windUp(this.styleNow(), this.lean < 0, sunk, up);
    let from = this.first ? TURN : on ? mixPose(DOWN[on], SINK[on], smooth(p / 0.3)) : super.bedPose(p, push, rising);
    if (this.first) from = mixPose(this.setOffFrom, TURN, smooth(p / 0.25));
    else if (this.way !== this.facedDown && set) from = mixPose(from, TURN, 0.7 * smooth((p - 0.05) / 0.25));
    const k = set ? smooth((p - set + 0.24) / 0.34) : on ? smooth(p / 0.3) : smooth((p - 0.16) / 0.4);
    return mixPose(from, next, k);
  }
  private setOffFrom: Pose = { ...TURN };
  private facedDown = 1; // the way she faced as she came down

  /** Down, over the steps, down again and up. */
  protected override rest(): void {
    if (!this.going) return super.rest();
    const { set } = this.steps!, [y, v] = this.met, T = this.bedTime, end = standing(this.setFor()), deep = this.dips, load = set + (1 - set) * 0.4;
    const keys: [number, number][] = [[0, y]];
    if (set > 0.3) keys.push([0.15, this.first ? 0.84 : deep + 0.03], [Math.max(0.28, set - 0.04), 0.83]);
    keys.push([load, deep], [1, end]);
    this.y = through(keys, this.bedPhase, v * T, this.vOut * T);
  }

  protected override stepFeet(): void {
    const { steps, bedPhase: p } = this;
    for (const k of ['toeL', 'toeR'] as const) {
      const l = this.limbs[k], mine = steps!.moves.filter((m) => m.k === k), move = mine.find((m) => p >= m.from && p < m.to);
      if (p >= steps!.off[k]) {
        // Not quite balanced, so the free foot touches down on its way through.
        const tap = this.way2 === 'Reversal' && !this.tapped && p > 0.1 && p < 0.42;
        if (tap && (l.on || this.joints[k].y < 0.03)) this.hold(k, true);
        else {
          this.tapped ||= p >= 0.42;
          this.hold(k, false);
        }
      } else if (move) {
        move.was ??= [l.on ? l.x : this.joints[k].x, Math.max(0, this.joints[k].y)];
        const u = (p - move.from) / (move.to - move.from), s = smooth((u - 0.1) / 0.9), [x, y] = move.was;
        Object.assign(l, { on: true, led: true, gone: false, x: x + (move.x - x) * s, y: y * (1 - s) + move.high * Math.sin(Math.PI * u) * (1 - u * 0.5), heel: 0.08 - 0.03 * s });
      } else if (l.led) [l.led, l.y] = [false, 0];
      else if (!mine.some((m) => p < m.from) || l.on) this.plant(k, p);
    }
  }

  /** Down it goes, and stays. */
  private plant(k: Foot, p: number): void {
    if (this.limbs[k].on || (this.joints[k].y >= 0.03 && p <= 0.12)) return;
    this.limbs[k].gone = false;
    this.hold(k, true);
  }

  protected override slide(): number {
    if (!this.going && !this.landed) return super.slide();
    const left = Math.max(0.05, (1 - this.bedPhase) * this.bedTime), v = this.freely;
    const to = this.steps!.x + 0.1 * clamp(v, 0, 1.6);
    this.vx += clamp((6 * (to - this.x)) / (left * left) - (4 * this.vx + 2 * v) / left, -38, 38) * STEP;
    return this.vx;
  }

  /** It lands a little ahead of the hips, so that they ride over it. */
  protected override reachFor(k: LimbName, at: number, block: number): number {
    if (this.phase !== 'air' || this.vy > 0 || !k.startsWith('toe')) return super.reachFor(k, at, block);
    const on = this.going ? this.lands : '', near = smooth(1.5 - this.timeToBed() / (this.going ? 0.16 : 0.2));
    if (!on) return near * clamp(this.x + 0.1 * Math.cos(this.twist) + this.vx * 0.1 - at, -0.32, 0.32);
    return k === `toe${on}` ? near * (this.x + 0.1 + this.vx * 0.06 - at) : 0;
  }

  protected override clears(k: LimbName): number {
    return this.phase === 'bed' && (this.going || !!this.landed) && k.startsWith('toe') && (this.landed || this.leaves || this.first) ? 0.05 * smooth(this.bedPhase / 0.12) : 0;
  }

  // Off it

  protected override nextHeight(): number {
    const { lift } = this.swing, most = 0.8 + 0.2 * this.timing, pop = this.way2 === 'Pop' || this.way2 === 'Punch';
    if (this.kicks540) return 0.8 + 0.35 * this.go * most;
    const h = 0.95 + 1.25 * this.go * most + 0.45 * this.big + (pop ? 0.2 * (0.4 + this.go) : 0);
    return clamp(lift < 0 ? h * 0.8 : h, this.tuning.lowHeight, this.tuning.maxHeight);
  }

  protected override get nextSpeed(): number {
    return this.freely;
  }

  protected override get freely(): number {
    if (!this.going) return 0;
    const style = this.styleNow() ?? 'plain';
    const v = this.kicks540 ? 0.9 : !this.lean ? 0.3 : this.lean < 0 ? { gainer: 1.35, cork: 1.45, raiz: 1.4, side: 1.1, plain: this.way < 0 ? 0.9 : 0.05 }[style] : { gainer: 1.5, cork: 1.5, raiz: 1.5, side: 1.35, plain: 0.9 }[style];
    return v * (0.75 + 0.5 * this.go);
  }

  protected override launch(vOut: number, input: Controls): void {
    const { going } = this;
    this.spun = this.kicks540;
    if (!this.spun && Math.abs(this.twist - this.faceTo) < 0.5) this.twist = this.faceTo;
    if (going) this.events.push({ type: 'flow', link: this.way2, on: this.landed });
    super.launch(vOut, input);
    this.begun = 0;
    if (!this.spun) return;
    this.startTwist = this.faceTo;
    this.freeTwist = true;
  }
}
