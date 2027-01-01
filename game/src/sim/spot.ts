import { mixPose, pose, type Pose } from './body';
import { Floor, type LimbName } from './floor';
import { along, landingPose, meetFor, windUp, wayOf, type Frames } from './moves';
import { clamp, offUpright, STEP, TAU, type Controls } from './trampoline';
import type { TrickInput } from './tricks';
import type { Tuning } from './tuning';

const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

/** Flat ground gives nothing back: lower and quicker than the spring floor. */
export const spotTuning = (t: Tuning): Tuning => ({
  ...t, spin: t.spin * 1.5, perfect: t.perfect * 1.5, minHeight: 0.8, startHeight: 1.4, flipHeight: 1.4, lowHeight: 1.2, maxHeight: 6,
});

/** The leg she is on. '' is both. */
export type Leg = 'L' | 'R' | '';
/** What gets her from one trick into the next. It follows from the leg the last one lands on and the one the next leaves from. */
export type Link = 'Punch' | 'Pop' | 'Reverse pop' | 'Swingthrough' | 'Reversal' | 'Vanish';
/** s on the ground for each. */
const TIME: Record<Link, number> = { Punch: 0.36, Pop: 0.46, 'Reverse pop': 0.46, Swingthrough: 0.48, Reversal: 0.54, Vanish: 0.58 };

/** The ends of the legs in a pose, from the front one's point of view: on one leg with the other still behind. */
const DOWN: Record<'L' | 'R', Pose> = {
  L: pose({ hip: -0.02, knee: 0.44, shoulder: 1.3, elbow: 0.35, spine: 0.16, split: 0.34, look: 0.2, kick: 0.26, point: 0.3, wide: 0.75 }),
  R: pose({ hip: -0.02, knee: 0.44, shoulder: 1.3, elbow: 0.35, spine: 0.16, split: -0.34, look: 0.2, kick: -0.26, point: 0.3, wide: 0.75 }),
};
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
  private pivot = { from: 0, to: 0, v: 0 };
  private stepAt = -1; // `bedPhase` when the other foot set off
  private stepFrom: [number, number] = [0, 0];
  private stepTo = 0; // and where it is going
  private tapped = false; // the free foot has touched down and is off again

  override get end(): number {
    return Infinity;
  }

  protected override get runs(): number {
    return 1.05;
  }

  protected override get plants(): number {
    return this.picked && this.lean ? 0.16 : super.plants;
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
    return back ? (this.style === 'gainer' && this.kicked ? 'R' : 'L') : 'R'; // a gainer switch changes legs in the air
  }

  private linkFor(on: Leg, off: Leg): Link {
    if (!on) return off ? 'Reverse pop' : 'Punch';
    if (!off) return 'Pop';
    if (on !== off) return 'Vanish';
    return this.landing.grade === 'sketchy' && this.phase === 'bed' ? 'Reversal' : 'Swingthrough';
  }

  protected override timeOnBed(): number {
    return (this.going ? TIME[this.linkFor(this.phase === 'bed' ? this.landed : this.lands, this.leaves)] : 0.5) * this.tuning.bedTime;
  }

  // She always turns to face down the line, so that is the way every swipe is read.
  protected override get facing(): number {
    return this.phase === 'bed' ? 1 : super.facing;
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
    const { twist, twistVel, phase } = this, on = this.lands, turned = this.turned;
    this.landed = on;
    if (phase === 'run') this.first = true;
    super.toBed();
    // On round the way it was turning, to face down the line.
    this.twist = twist;
    this.turned = turned;
    const v = phase === 'air' ? clamp(twistVel, -12, 12) : 0, off = offUpright(twist);
    const way = Math.sign(twist - this.startTwist) || 1;
    this.pivot = { from: twist, to: twist - off + (Math.abs(off) > 0.7 && Math.sign(off) === way ? way * TAU : 0), v };
    this.spun = this.whipped = this.tapped = false;
    this.stepAt = -1;
    this.joints = this.place();
    for (const k of ['toeL', 'toeR'] as const) {
      const l = this.limbs[k];
      l.gone = false;
      this.hold(k, on ? k === `toe${on}` && this.joints[k].y < 0.12 : this.joints[k].y < 0.05);
    }
  }

  protected override square(): void {}

  protected override get dips(): number {
    return this.going && (this.landed || this.leaves) ? 0.76 : 0.66;
  }

  protected override get onward(): boolean {
    return false;
  }

  /** How far the other foot has come, for a landing that steps across. */
  private get across(): number {
    return this.stepAt < 0 ? 0 : clamp((this.bedPhase - this.stepAt) / Math.max(0.14, 0.44 - this.stepAt), 0, 1);
  }

  protected override onBed(vOut: number, input: Controls): void {
    this.way2 = this.linkFor(this.landed, this.leaves);
    const { from, to, v } = this.pivot, u = clamp(this.bedPhase / 0.78, 0, 1), T = 0.78 * this.bedTime;
    super.onBed(vOut, input);
    const begun = this.kicks540 ? BEGUN * smooth((this.bedPhase - 0.6) / 0.4) ** 1.5 : 0;
    this.twist = from + (to - from) * u * u * (3 - 2 * u) + v * T * u * (1 - u) ** 2 + begun;
  }

  protected override get gives(): number {
    return 0;
  }

  protected override bedPose(p: number, push: number, rising: boolean): Pose {
    const { landed: on, leaves: off } = this;
    if (!this.going || (!on && !off)) return super.bedPose(p, push, rising);
    // Down on to the one leg, over to the other if need be, and up off it.
    const late = on && on !== off ? 0.3 : 0, q = clamp((p - late) / (1 - late), 0, 1), up = clamp((q - 0.36) / 0.62, 0, 1) ** 0.88, sunk = Math.sin(Math.PI * q) ** 2;
    const next = !off ? super.bedPose(q, sunk, q > 0.5) : this.kicks540 ? along(CHEAT, up) : windUp(this.styleNow(), this.lean < 0, sunk, up);
    if (!on) return mixPose(super.bedPose(p, push, rising), next, smooth((p - 0.16) / 0.4));
    return mixPose(mixPose(DOWN[on], SINK[on], smooth(p / 0.3)), next, smooth(on === off ? p / 0.3 : (p - 0.12) / 0.38));
  }

  protected override stepFeet(): void {
    const { landed: on, leaves: off, way2: link, bedPhase: p } = this;
    if (!on && !(off && this.going)) return super.stepFeet();
    if (!on) { // both are down: the one that swings comes up
      const push: LimbName = off === 'L' ? 'toeL' : 'toeR';
      for (const k of ['toeL', 'toeR'] as const) if (k === push) {
        // Come down with the feet left behind: that one steps in under the hips.
        if (this.stepAt >= 0 || (p > 0.05 && p < 0.2 && this.limbs[k].on && this.limbs[k].x < this.x - 0.14)) this.stride(k, this.x + 0.06);
        else this.plant(k, p);
      } else if (p > (this.stepAt < 0 ? 0.25 : 0.46)) this.hold(k, false);
      else if (this.stepAt < 0 || p > 0.2) this.plant(k, p);
      return;
    }
    const base: LimbName = `toe${on}`, free: LimbName = on === 'L' ? 'toeR' : 'toeL';
    if (on === off) {
      this.plant(base, p);
      if (link !== 'Reversal') return this.hold(free, false);
      // Not quite balanced, so the free foot touches down on its way through.
      if (!this.tapped && this.joints[free].y < 0.03 && p > 0.1) this.hold(free, true);
      if (p > 0.42) {
        this.tapped = true;
        this.hold(free, false);
      }
      return;
    }
    if (off && p > 0.5) this.hold(base, false);
    else this.plant(base, p);
    const { x } = this.limbs[base];
    this.stride(free, off ? x + 0.46 : Math.max(x + 0.06, this.x + 0.06 + this.vx * 0.05)); // to stop, where the hips will have got to
  }

  /** Down it goes, and stays. */
  private plant(k: LimbName, p: number): void {
    if (!this.limbs[k].on && (this.joints[k].y < 0.03 || p > 0.12)) {
      this.limbs[k].gone = false;
      this.hold(k, true);
    }
  }

  /** The free foot travels to where it is wanted and comes down there. */
  private stride(k: LimbName, to: number): void {
    const l = this.limbs[k];
    if (this.stepAt < 0) {
      if (this.bedPhase < 0.05) return this.hold(k, false);
      this.stepAt = this.bedPhase;
      this.stepFrom = [this.joints[k].x, Math.max(0, this.joints[k].y)];
      this.stepTo = to;
    }
    const u = this.across;
    if (u >= 1) {
      if (l.led) [l.led, l.y] = [false, 0];
      return;
    }
    const s = smooth(u), [x, y] = this.stepFrom;
    Object.assign(l, { on: true, led: true, gone: false, x: x + (this.stepTo - x) * s, y: y * (1 - s) + 0.1 * Math.sin(Math.PI * u) * (1 - u * 0.5), heel: 0.08 - 0.03 * s });
  }

  /** The foot she will leave from: the hips have to be over it by then. */
  private get under(): number {
    const { landed: on, leaves: off, limbs } = this, at = (k: 'toeL' | 'toeR') => (limbs[k].on || limbs[k].led ? limbs[k].x : this.x);
    if (!on) return off ? (this.stepAt < 0 ? at(`toe${off}`) : this.stepTo) : (at('toeL') + at('toeR')) / 2;
    return at(`toe${on}`) + (on === off ? 0 : off ? 0.46 : this.stepAt < 0 ? 0.1 : (this.stepTo - at(`toe${on}`)) * 0.6);
  }

  protected override slide(): number {
    if (!this.going && !this.landed) return super.slide();
    const left = Math.max(0.05, (1 - this.bedPhase) * this.bedTime), v = this.freely;
    const to = this.under + 0.1 * clamp(v, 0, 1.6);
    this.vx += clamp((6 * (to - this.x)) / (left * left) - (4 * this.vx + 2 * v) / left, -38, 38) * STEP;
    return this.vx;
  }

  /** It lands a little ahead of the hips, so that they ride over it. */
  protected override reachFor(k: LimbName, at: number, block: number): number {
    if (this.phase !== 'air' || this.vy > 0 || !this.going) return super.reachFor(k, at, block);
    const on = this.lands;
    if (!on) return super.reachFor(k, at, block);
    return k === `toe${on}` ? smooth(1.4 - this.timeToBed() / 0.16) * (this.x + 0.1 + this.vx * 0.06 - at) : 0;
  }

  protected override clears(k: LimbName): number {
    return this.phase === 'bed' && (this.going || !!this.landed) && k.startsWith('toe') && (this.landed || this.leaves) ? 0.05 * smooth(this.bedPhase / 0.12) : 0;
  }

  // Off it

  protected override nextHeight(): number {
    const { lift } = this.swing, most = 0.8 + 0.2 * this.timing, pop = this.way2 === 'Pop' || this.way2 === 'Punch';
    if (this.kicks540) return 0.95 + 0.5 * this.go * most;
    const h = 1.45 + 1.15 * this.go * most + 0.45 * this.big + (pop ? 0.3 * (0.4 + this.go) : 0);
    return clamp(lift < 0 ? h * 0.78 : h, this.tuning.lowHeight, this.tuning.maxHeight);
  }

  protected override get nextSpeed(): number {
    return this.freely;
  }

  protected override get freely(): number {
    if (!this.going) return 0;
    const style = this.styleNow() ?? 'plain';
    const v = this.kicks540 ? 0.9 : !this.lean ? 0.3 : this.lean < 0 ? { gainer: 1.35, cork: 1.45, raiz: 1.4, side: 1.1, plain: 0.05 }[style] : { gainer: 1.5, cork: 1.5, raiz: 1.5, side: 1.35, plain: 0.9 }[style];
    return v * (0.75 + 0.5 * this.go);
  }

  protected override launch(vOut: number, input: Controls): void {
    const { going } = this;
    this.spun = this.kicks540;
    if (going && !this.first) this.events.push({ type: 'flow', link: this.way2, on: this.landed });
    super.launch(vOut, input);
    if (!this.spun) return;
    this.startTwist = this.pivot.to;
    this.freeTwist = true;
  }
}
