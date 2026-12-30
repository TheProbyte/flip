import {
  easePose, lowest, mixJoints, mixPose, placeJoints, POSES, relativeInertia, shapeOf, type Joints, type Pose,
} from './body';
import { Ragdoll } from './ragdoll';
import { nameTrick, type AirShape, type Surface } from './tricks';
import type { Tuning } from './tuning';

export const STEP = 1 / 240;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export interface Controls {
  down: boolean;
  /** Sideways thumb travel since the press, in css px. */
  dx: number;
  /** Up and down travel since the press, down is positive. */
  dy: number;
}

export type Timing = 'perfect' | 'good' | 'early' | 'late';
export type Grade = 'stomped' | 'clean' | 'sketchy' | 'flop';

export type GameEvent =
  | { type: 'touch'; speed: number }
  | { type: 'land'; grade: Grade; trick: string; surface: Surface; flips: number; halfTwists: number; height: number }
  | { type: 'lowest'; loading: boolean }
  | { type: 'timing'; call: Timing; row: number } // the moment the thumb lets go
  | { type: 'launch'; height: number; timing: number; lean: number; dropping: boolean }
  | { type: 'recover' };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Signed distance from upright, -PI..PI. */
export const offUpright = (a: number) => a - TAU * Math.round(a / TAU);

const STAND_COM = (() => {
  const s = shapeOf(POSES.open);
  return -lowest(placeJoints(s, 0, 0, 0, 0));
})();

/** The whole trampoline game with no drawing in it: feed it controls, read its state and events. */
export class Trampoline {
  phase: 'air' | 'bed' | 'flop' = 'air';
  x = 0;
  y = STAND_COM;
  vx = 0;
  vy: number;
  angle = 0;
  twist = 0;
  /** Angular velocity an open body would have. Constant in the air: this is the conserved momentum. */
  momentum = 0;
  pose: Pose = { ...POSES.open };
  joints: Joints;
  /** How far the bed is pushed down, in metres. */
  sag = 0;
  airTime = 0;
  /** Height of the current jump, measured from standing on the bed. */
  jumpHeight: number;
  ragdoll: Ragdoll | null = null;
  /** What the jumper is on, or last left. */
  surface: Surface = 'feet';
  /** Perfect releases in a row. */
  perfects = 0;
  events: GameEvent[] = [];

  private wasDown = false;
  private loading = false; // this press belongs to the bed, not to a tuck
  private lean = 0;
  private dropping = false; // a short swipe: go flat instead of flipping
  private timing = 0; // 0..1 quality of the release
  private released = false;
  private dxRef = 0;
  private dyRef = 0;
  private bedPhase = 0; // 0 touch, 0.5 lowest, 1 take-off
  private bedDepth = 0;
  private vIn = 0;
  private landing: { grade: Grade; flips: number } = { grade: 'clean', flips: 0 };
  private startAngle = 0;
  private startTwist = 0;
  private twistVel = 0;
  private twistMarks: number[] = []; // twist so far at the end of each flip
  private held = { tuck: 0, pike: 0, kick: 0 }; // seconds in each shape
  private assistLeft = 0;
  private flightTime = 1;
  private blendFrom: Joints | null = null;
  private blend = 0;

  constructor(readonly tuning: Tuning) {
    this.jumpHeight = tuning.startHeight;
    this.vy = Math.sqrt(2 * tuning.gravity * tuning.startHeight);
    this.joints = this.place();
    this.assistLeft = tuning.assist * DEG;
  }

  /** Metres above standing on the bed. */
  get height(): number {
    return Math.max(0, this.y - STAND_COM);
  }

  /** 0 touching down, 0.5 lowest, 1 taking off. */
  get bedProgress(): number {
    return this.bedPhase;
  }

  get spinRate(): number {
    return this.phase === 'air' ? this.momentum / this.inertia() : 0;
  }

  step(input: Controls): void {
    const pressed = input.down && !this.wasDown;
    const let_go = !input.down && this.wasDown;
    this.wasDown = input.down;
    if (this.phase === 'air') this.stepAir(input, pressed, let_go);
    else if (this.phase === 'bed') this.stepBed(input, pressed, let_go);
    else this.stepFlop(pressed);
    if (this.blendFrom) {
      this.blend -= STEP / 0.4;
      if (this.blend <= 0) this.blendFrom = null;
    }
  }

  /** What to draw: the live joints, eased out of a flop when recovering. */
  drawJoints(): Joints {
    if (this.ragdoll) return this.ragdoll.joints;
    if (!this.blendFrom) return this.joints;
    const t = 1 - this.blend;
    return mixJoints(this.blendFrom, this.joints, t * t * (3 - 2 * t));
  }

  /** 0..1: how close the thumb is to the moment to let go. Zero unless loading. */
  get sweetness(): number {
    if (this.phase !== 'bed' || !this.loading || this.released) return 0;
    const { sweetSpot, perfect } = this.tuning;
    return clamp(1.5 - Math.abs(this.bedPhase - sweetSpot) / perfect / 1.6, 0, 1);
  }

  /** 0..1: how good the landing would be if the jumper opened up right now. */
  landingOutlook(): number {
    if (this.phase !== 'air' || Math.abs(this.angle - this.startAngle) < Math.PI) return 0;
    let pose = this.pose, angle = this.angle;
    const left = this.timeToBed();
    const dt = 1 / 60;
    for (let t = 0; t < left; t += dt) {
      pose = easePose(pose, this.restingPose(left - t), this.tuning.poseSpeed * dt);
      angle += (this.momentum / relativeInertia(shapeOf(pose), this.tuning.tuckRatio)) * dt;
    }
    const err = Math.max(0, Math.abs(offUpright(angle)) / DEG - this.tuning.assist * 0.7);
    return clamp(1.25 - err / this.tuning.clean, 0, 1);
  }

  private get facing(): number {
    return Math.cos(this.twist) >= 0 ? 1 : -1;
  }

  /** The body with no thumb on it: arms swing through a bounce, and it stretches out in a flip. */
  private restingPose(toBed: number): Pose {
    const reach = clamp(1.6 - toBed * 3.2, 0, 1); // arms come up to meet the landing
    if (Math.abs(this.momentum) > 0.5) {
      const back = this.momentum * this.facing < 0;
      return mixPose(back ? POSES.arch : POSES.hollow, POSES.open, reach);
    }
    if (this.dropping || this.surface === 'back' || this.surface === 'front') return POSES.stand;
    return mixPose(POSES.open, POSES.sides, clamp(0.45 - this.vy * 0.3, 0, 1));
  }

  private inertia(): number {
    return relativeInertia(shapeOf(this.pose), this.tuning.tuckRatio);
  }

  private place(): Joints {
    return placeJoints(shapeOf(this.pose), this.x, this.y, this.angle, this.twist);
  }

  private shapeTo(target: Pose, speed = this.tuning.poseSpeed): void {
    this.pose = easePose(this.pose, target, speed * STEP);
  }

  private timeToBed(): number {
    const g = this.tuning.gravity;
    return Math.max(0, this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 2 * g * (this.y - STAND_COM)))) / g;
  }

  private stepAir(input: Controls, pressed: boolean, letGo: boolean): void {
    const T = this.tuning;
    this.airTime += STEP;
    const toBed = this.timeToBed();

    if (pressed) {
      const nearlyDown = this.vy < 0 && toBed < T.loadBuffer;
      this.loading = nearlyDown && this.pose.hip < 0.9;
      this.dxRef = 0;
      this.dyRef = 0;
      this.timing = 0;
      this.released = false;
    }
    // Still holding from the bed: the swipe can finish leaning a moment after take-off.
    if (this.loading && this.vy > 0) {
      if (letGo || !input.down) this.loading = false;
      else if (this.airTime < 0.15) {
        this.setLean(input.dx);
        this.setMomentum();
      } else {
        this.loading = false;
        this.dxRef = input.dx;
        this.dyRef = input.dy;
      }
    }
    if (this.loading && this.vy < 0) {
      if (input.down) this.setLean(input.dx);
      if (letGo) this.release(0); // a quick tap just before touching down still counts, only softer
    }

    const holding = input.down && !this.loading;
    const across = input.dx - this.dxRef, down = input.dy - this.dyRef;
    const twisting = holding && Math.abs(across) > T.twistSlide && Math.abs(across) >= Math.abs(down);
    if (twisting) {
      this.shapeTo(POSES.twist, T.poseSpeed * 1.2);
      this.twistVel += (Math.sign(across) * T.twistRate - this.twistVel) * (1 - Math.exp(-14 * STEP));
    } else {
      const shape = down > T.twistSlide ? 'pike' : down < -T.twistSlide ? 'kick' : 'tuck';
      if (holding) this.held[shape] += STEP;
      this.shapeTo(holding ? POSES[shape] : this.restingPose(toBed));
      this.settleTwist();
    }
    this.twist += this.twistVel * STEP;

    this.angle += this.spinRate * STEP;
    if (!holding && this.vy < 0 && toBed > 0.02) this.lineUp(toBed);
    const flips = Math.floor(Math.abs(this.angle - this.startAngle) / TAU);
    if (flips > this.twistMarks.length) this.twistMarks.push(Math.abs(this.twist - this.startTwist));

    this.vy -= T.gravity * STEP;
    this.x += this.vx * STEP;
    this.y += this.vy * STEP;
    this.joints = this.place();
    if (this.vy < 0 && lowest(this.joints) <= 0) this.touchDown(input);
  }

  /** Ease the twist on to the next half turn so the jumper always lands facing the camera plane. */
  private settleTwist(): void {
    const aim = Math.round((this.twist + this.twistVel * 0.1) / Math.PI) * Math.PI;
    this.twistVel += ((aim - this.twist) * 130 - this.twistVel * 21) * STEP;
  }

  /** Hidden help toward feet, or toward flat for a drop, within a budget per jump. A stomp is up to the player. */
  private lineUp(toBed: number): void {
    const T = this.tuning;
    if (toBed > 0.8) return;
    let err = offUpright(this.angle + this.momentum * toBed);
    let slack = T.stomped * 1.3;
    if (Math.abs(err) > (T.clean + T.assist) * DEG) {
      err -= Math.sign(err) * Math.PI / 2;
      slack = 8;
      if (Math.abs(err) > T.drop * DEG) return;
    }
    const excess = Math.sign(err) * Math.max(0, Math.abs(err) - slack * DEG);
    const nudge = clamp((excess / toBed) * STEP * 1.6, -this.assistLeft, this.assistLeft);
    this.angle -= nudge;
    this.assistLeft -= Math.abs(nudge);
  }

  private setLean(dx: number): void {
    const { minLean, dropSwipe, slideRange } = this.tuning;
    const size = Math.min(1, Math.abs(dx / slideRange));
    // Already lying down, a short swipe has nothing to add: just swing back up.
    const lying = this.surface === 'back' || this.surface === 'front';
    this.dropping = size >= 0.12 && size < dropSwipe && !lying;
    this.lean = size < (lying ? dropSwipe : 0.12) ? 0 : Math.sign(dx) * (this.dropping ? 0.35 : minLean + (1 - minLean) * size);
  }

  /** Set the spin for this jump from the lean, and from whatever the jumper is lying on. */
  private setMomentum(): void {
    if (this.dropping) this.momentum = (Math.sign(this.lean) * Math.PI) / 2 / this.flightTime;
    else if (this.lean) {
      const { spin, longFlight } = this.tuning;
      this.momentum = this.lean * spin * Math.min(1, (longFlight / this.flightTime) ** 0.75);
    }
    else this.momentum = -this.startAngle / this.flightTime; // up from a drop: swing back to the feet
  }

  private touchDown(input: Controls): void {
    const T = this.tuning;
    const off = offUpright(this.angle);
    const err = Math.abs(off) / DEG;
    const folded = this.pose.hip > 1.25;
    const piked = folded && this.pose.knee < 1;
    const from = this.surface;
    let to: Surface = 'feet';
    let grade: Grade =
      err < T.stomped ? 'stomped' : err < T.clean ? 'clean' : err < T.sketchy ? 'sketchy' : 'flop';
    if (piked && err < 48) {
      to = 'seat';
      grade = 'clean';
    } else if (folded) grade = err < T.clean ? 'sketchy' : 'flop';
    else if (Math.abs(err - 90) < T.drop) {
      to = off * this.facing > 0 ? 'front' : 'back';
      grade = 'clean';
    }

    const quarters = Math.round(Math.abs(this.angle - this.startAngle) / (TAU / 4));
    const flips = Math.floor((quarters + 1) / 4);
    const turned = Math.abs(this.twist - this.startTwist);
    const halfTwists = Math.round(turned / Math.PI);
    // Share the twist out between the flips, keeping the total exact.
    const twists: number[] = [];
    for (let i = 0, used = 0; i < Math.max(1, flips); i++) {
      const by = i >= flips - 1 ? halfTwists : Math.min(halfTwists, Math.round((this.twistMarks[i] ?? turned) / Math.PI));
      twists.push(by - used);
      used = by;
    }
    const { tuck, pike, kick } = this.held;
    const most = Math.max(tuck, pike, kick);
    const shape: AirShape = most < 0.12 ? 'layout' : most === tuck ? 'tuck' : most === pike ? 'pike' : 'kick';
    const facedRight = Math.cos(this.startTwist) > 0;
    const trick = nameTrick({
      from, to, quarters, twists, shape, forward: this.angle > this.startAngle === facedRight,
    });
    this.vIn = Math.max(2, -this.vy);
    this.events.push({ type: 'touch', speed: this.vIn });
    this.events.push({ type: 'land', grade, trick, surface: to, flips, halfTwists, height: this.jumpHeight });
    this.landing = { grade, flips };
    this.surface = to;

    if (grade === 'flop') {
      this.surface = 'feet';
      this.perfects = 0;
      this.ragdoll = new Ragdoll(this.joints, this.vx, this.vy, this.spinRate, this.x, this.y, STEP);
      this.phase = 'flop';
      return;
    }
    this.angle = off;
    if (!this.loading) {
      this.lean = 0;
      this.dropping = false;
      this.timing = 0;
      this.released = !input.down; // a held shape can't load the bed
    } else this.setLean(this.released ? this.lean * T.slideRange : input.dx);
    this.toBed();
  }

  /** The angle to rest at on the bed: upright, or flat on the back or front. */
  private get restAngle(): number {
    if (this.surface === 'back') return (-Math.PI / 2) * this.facing;
    if (this.surface === 'front') return (Math.PI / 2) * this.facing;
    return 0;
  }

  private toBed(): void {
    this.phase = 'bed';
    this.bedPhase = 0;
    this.bedDepth = Math.min(1.05, 0.36 + 0.07 * this.vIn) * this.tuning.bedTime * (this.surface === 'feet' ? 1 : 0.72);
    this.sag = 0;
    this.twist = Math.round(this.twist / Math.PI) * Math.PI;
    this.twistVel = 0;
    this.y -= lowest(this.place());
    this.joints = this.place();
  }

  private nextHeight(): number {
    const T = this.tuning, h = this.jumpHeight;
    const { grade, flips } = this.landing;
    let next: number;
    if (grade === 'sketchy' || grade === 'flop') next = h * 0.84;
    else if (!this.loading && !this.released) next = h * 0.9;
    else if (this.timing <= 0) next = h * 0.9;
    else {
      const bonus = grade === 'stomped' ? 1.25 : 1;
      const room = 1 - h / T.maxHeight;
      const row = T.pushPerPerfect * Math.min(5, this.perfects);
      const gain = (this.timing - 0.3) * (T.push + T.pushPerFlip * flips + row) * bonus * room;
      next = h + gain;
    }
    return clamp(next, T.minHeight, T.maxHeight);
  }

  /** The thumb lets go at this point in the bounce; 0 means just before touching down. */
  private release(phase: number): void {
    const T = this.tuning;
    this.released = true;
    const off = phase - T.sweetSpot;
    const call: Timing =
      Math.abs(off) < T.perfect ? 'perfect' : Math.abs(off) < T.perfect * 2.2 ? 'good' : off < 0 ? 'early' : 'late';
    this.timing = { perfect: 1, good: 0.8, early: 0.5, late: 0.5 }[call];
    this.perfects = call === 'perfect' ? this.perfects + 1 : 0;
    this.events.push({ type: 'timing', call, row: this.perfects });
  }

  private stepBed(input: Controls, pressed: boolean, letGo: boolean): void {
    const T = this.tuning;
    if (pressed) {
      this.loading = true;
      this.released = false;
      this.dxRef = 0;
      this.dyRef = 0;
    }
    if (this.loading && input.down) this.setLean(input.dx);
    if (this.loading && letGo && !this.released) this.release(this.bedPhase);
    if (this.loading && !this.released) this.timing = 0.4; // holding right through still works

    // Lying down starts lower, so it takes a little more to reach the same height.
    const lift = this.surface === 'feet' ? 0 : 0.8;
    const vOut = Math.sqrt(2 * T.gravity * (this.nextHeight() + lift));
    const speed = this.bedPhase < 0.5 ? this.vIn : vOut;
    const before = this.bedPhase;
    this.bedPhase += ((speed / this.bedDepth) * STEP) / Math.PI;
    if (before < 0.5 && this.bedPhase >= 0.5) this.events.push({ type: 'lowest', loading: this.loading });
    const push = Math.sin(Math.PI * Math.min(1, this.bedPhase));
    this.sag = this.bedDepth * push;

    if (this.surface === 'feet') {
      const crouch = push * (this.loading ? 1 : 0.45);
      const reach = this.bedPhase < 0.5 ? POSES.stand : POSES.open;
      this.shapeTo(mixPose(reach, POSES.crouch, crouch), 22);
    } else this.shapeTo(POSES[({ seat: 'seat', back: 'onBack', front: 'onFront' } as const)[this.surface]], 22);
    const rest = this.restAngle;
    this.angle += (rest + this.lean * (rest ? 0.08 : 0.16) - this.angle) * (1 - Math.exp(-13 * STEP));
    this.x += this.vx * 0.3 * STEP;
    this.y = 0;
    this.y = -lowest(this.place()) - this.sag;
    this.joints = this.place();
    if (this.bedPhase >= 1) this.launch(vOut, input);
  }

  private launch(vOut: number, input: Controls): void {
    const T = this.tuning;
    const height = this.nextHeight();
    if (this.timing < 0.45) this.perfects = 0; // no press, or held right through
    this.events.push({ type: 'launch', height, timing: this.timing, lean: this.lean, dropping: this.dropping });
    this.phase = 'air';
    this.jumpHeight = height;
    this.vy = vOut;
    this.sag = 0;
    this.airTime = 0;
    this.startAngle = this.restAngle;
    this.startTwist = this.twist;
    this.twistMarks = [];
    this.held = { tuck: 0, pike: 0, kick: 0 };
    this.assistLeft = T.assist * DEG;
    // Time until the feet, or a flat body, would meet the bed again.
    const drop = (this.dropping ? 0.8 : 0) - (this.surface === 'feet' ? 0 : 0.8);
    this.flightTime = (vOut + Math.sqrt(vOut * vOut + 2 * T.gravity * drop)) / T.gravity;
    this.setMomentum();
    // Drift a little toward the lean, never off the bed.
    this.vx = (this.lean * 0.45 - this.x) / this.flightTime;
    this.loading = this.loading && input.down;
    if (!this.loading) this.lean = 0;
  }

  private stepFlop(pressed: boolean): void {
    const doll = this.ragdoll!;
    doll.step(STEP, this.tuning.gravity * 1.25);
    this.sag = doll.sag;
    this.x = doll.joints.pelvis.x;
    this.y = doll.joints.pelvis.y;
    const settling = doll.joints.pelvis.y < 0.35 && doll.velocityY(STEP) < 0;
    const ready = doll.time > 1.3 || (pressed && doll.time > 0.45);
    if (!(ready && settling) && doll.time < 2.6) return;

    this.blendFrom = doll.joints;
    this.blend = 1;
    this.ragdoll = null;
    this.angle = 0;
    this.x = clamp(this.x, -1, 1);
    this.vx = 0;
    this.pose = { ...POSES.crouch };
    this.jumpHeight = Math.max(this.tuning.startHeight, this.jumpHeight * 0.55);
    this.vIn = Math.sqrt(2 * this.tuning.gravity * this.jumpHeight);
    this.landing = { grade: 'clean', flips: 0 };
    this.loading = false;
    this.lean = 0;
    this.timing = 0;
    this.released = true;
    this.toBed();
    this.events.push({ type: 'recover' });
  }
}
