import {
  lowest, mixJoints, mixPose, placeJoints, POSES, relativeInertia, shapeOf, type Joints, type Pose,
} from './body';
import { Ragdoll } from './ragdoll';
import { nameTrick, type Trick } from './tricks';
import type { Tuning } from './tuning';

export const STEP = 1 / 240;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export interface Controls {
  down: boolean;
  /** Sideways thumb travel since the press, in css px. */
  dx: number;
}

export type Grade = 'stomped' | 'clean' | 'sketchy' | 'flop';

export type GameEvent =
  | { type: 'touch'; speed: number }
  | { type: 'land'; grade: Grade; trick: Trick; flips: number; halfTwists: number; height: number }
  | { type: 'launch'; height: number; timing: number; lean: number }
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
  events: GameEvent[] = [];

  private wasDown = false;
  private loading = false; // this press belongs to the bed, not to a tuck
  private lean = 0;
  private timing = 0; // 0..1 quality of the release
  private released = false;
  private dxRef = 0;
  private bedPhase = 0; // 0 touch, 0.5 lowest, 1 take-off
  private bedDepth = 0;
  private vIn = 0;
  private landing: { grade: Grade; flips: number } = { grade: 'clean', flips: 0 };
  private startAngle = 0;
  private startTwist = 0;
  private twistVel = 0;
  private earlyTwist = 0;
  private tucked = false;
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

  /** 0..1: how good the landing would be if the jumper opened up right now. */
  landingOutlook(): number {
    if (this.phase !== 'air' || Math.abs(this.angle - this.startAngle) < Math.PI) return 0;
    let pose = this.pose, angle = this.angle;
    const left = this.timeToBed();
    const dt = 1 / 60;
    for (let t = 0; t < left; t += dt) {
      if (t > 0.4) { // open by now, the rest is a straight line
        angle += this.momentum * (left - t);
        break;
      }
      pose = mixPose(pose, POSES.open, 1 - Math.exp(-this.tuning.poseSpeed * dt));
      angle += (this.momentum / relativeInertia(shapeOf(pose), this.tuning.tuckRatio)) * dt;
    }
    const err = Math.max(0, Math.abs(offUpright(angle)) / DEG - this.tuning.assist * 0.7);
    return clamp(1.25 - err / this.tuning.clean, 0, 1);
  }

  private inertia(): number {
    return relativeInertia(shapeOf(this.pose), this.tuning.tuckRatio);
  }

  private place(): Joints {
    return placeJoints(shapeOf(this.pose), this.x, this.y, this.angle, this.twist);
  }

  private shapeTo(target: Pose, speed = this.tuning.poseSpeed): void {
    this.pose = mixPose(this.pose, target, 1 - Math.exp(-speed * STEP));
  }

  private timeToBed(): number {
    const g = this.tuning.gravity;
    const h = Math.max(0, this.y - STAND_COM);
    return (this.vy + Math.sqrt(this.vy * this.vy + 2 * g * h)) / g;
  }

  private stepAir(input: Controls, pressed: boolean, letGo: boolean): void {
    const T = this.tuning;
    this.airTime += STEP;
    const toBed = this.timeToBed();

    if (pressed) {
      const nearlyDown = this.vy < 0 && toBed < T.loadBuffer;
      const lined = Math.abs(offUpright(this.angle + this.momentum * toBed)) < T.clean * DEG * 1.5;
      this.loading = nearlyDown && lined && this.pose.hip < 0.9;
      this.dxRef = 0;
      this.timing = 0;
      this.released = false;
    }
    // Still holding from the bed: the swipe can finish leaning a moment after take-off.
    if (this.loading && this.vy > 0) {
      if (letGo || !input.down) this.loading = false;
      else if (this.airTime < 0.15) {
        this.setLean(input.dx);
        this.momentum = this.lean * T.spin;
      } else {
        this.loading = false;
        this.dxRef = input.dx;
      }
    }
    if (this.loading && this.vy < 0) {
      if (input.down) this.setLean(input.dx);
      if (letGo) { // a quick tap just before touching down still counts, only softer
        this.released = true;
        this.timing = 0.5;
      }
    }

    const holding = input.down && !this.loading;
    const slide = input.dx - this.dxRef;
    const twisting = holding && Math.abs(slide) > T.twistSlide;
    if (twisting) {
      this.shapeTo(POSES.twist, T.poseSpeed * 1.2);
      this.twistVel += (Math.sign(slide) * T.twistRate - this.twistVel) * (1 - Math.exp(-14 * STEP));
    } else {
      this.shapeTo(holding ? POSES.tuck : POSES.open);
      this.settleTwist();
    }
    if (this.pose.hip > 1.4) this.tucked = true;
    this.twist += this.twistVel * STEP;
    if (this.airTime < this.flightTime / 2) this.earlyTwist = Math.abs(this.twist - this.startTwist);

    this.angle += this.spinRate * STEP;
    if (!holding && this.vy < 0 && toBed > 0.02) this.lineUp(toBed);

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

  /** Hidden help toward a clean landing, within a budget per jump. A stomp is up to the player. */
  private lineUp(toBed: number): void {
    const err = offUpright(this.angle + this.momentum * toBed);
    if (Math.abs(err) > (this.tuning.clean + this.tuning.assist) * DEG || toBed > 0.8) return;
    const excess = Math.sign(err) * Math.max(0, Math.abs(err) - this.tuning.stomped * 1.3 * DEG);
    const nudge = clamp((excess / toBed) * STEP * 1.6, -this.assistLeft, this.assistLeft);
    this.angle -= nudge;
    this.assistLeft -= Math.abs(nudge);
  }

  private setLean(dx: number): void {
    const r = dx / this.tuning.slideRange;
    const { minLean } = this.tuning;
    const size = Math.min(1, Math.abs(r));
    this.lean = size < 0.15 ? 0 : Math.sign(r) * (minLean + (1 - minLean) * size);
  }

  private touchDown(input: Controls): void {
    const T = this.tuning;
    const err = Math.abs(offUpright(this.angle)) / DEG;
    const tuckedIn = this.pose.hip > 1.3;
    let grade: Grade =
      err < T.stomped ? 'stomped' : err < T.clean ? 'clean' : err < T.sketchy ? 'sketchy' : 'flop';
    if (tuckedIn) grade = err < T.clean ? 'sketchy' : 'flop';

    const flips = Math.round(Math.abs(this.angle - this.startAngle) / TAU);
    const turned = Math.abs(this.twist - this.startTwist);
    const halfTwists = Math.round(turned / Math.PI);
    const facingRight = Math.cos(this.startTwist) > 0;
    const trick = nameTrick({
      flips, halfTwists, tucked: this.tucked,
      forward: this.angle > this.startAngle === facingRight,
      twistedEarly: this.earlyTwist > turned / 2,
    });
    this.vIn = Math.max(2, -this.vy);
    this.events.push({ type: 'touch', speed: this.vIn });
    this.events.push({ type: 'land', grade, trick, flips, halfTwists, height: this.jumpHeight });
    this.landing = { grade, flips };

    if (grade === 'flop') {
      this.ragdoll = new Ragdoll(this.joints, this.vx, this.vy, this.spinRate, this.x, this.y, STEP);
      this.phase = 'flop';
      return;
    }
    this.angle = offUpright(this.angle);
    if (!this.loading) {
      this.lean = 0;
      this.timing = 0;
      this.released = !input.down; // a held tuck can't load the bed
    }
    this.toBed();
  }

  private toBed(): void {
    this.phase = 'bed';
    this.bedPhase = 0;
    this.bedDepth = Math.min(1.05, 0.36 + 0.07 * this.vIn) * this.tuning.bedTime;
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
      const gain = (this.timing - 0.3) * (T.push + T.pushPerFlip * flips) * bonus * room;
      next = h + gain;
    }
    return clamp(next, T.minHeight, T.maxHeight);
  }

  private stepBed(input: Controls, pressed: boolean, letGo: boolean): void {
    const T = this.tuning;
    if (pressed) {
      this.loading = true;
      this.released = false;
      this.dxRef = 0;
    }
    if (this.loading && input.down) this.setLean(input.dx);
    if (this.loading && letGo && !this.released) {
      this.released = true;
      // Best just after the lowest point; generous either side.
      this.timing = clamp(1.25 - Math.abs(this.bedPhase - 0.56) * 2.1, 0.35, 1);
    }
    if (this.loading && !this.released) this.timing = 0.4; // holding right through still works

    const vOut = Math.sqrt(2 * T.gravity * this.nextHeight());
    const speed = this.bedPhase < 0.5 ? this.vIn : vOut;
    this.bedPhase += ((speed / this.bedDepth) * STEP) / Math.PI;
    const push = Math.sin(Math.PI * Math.min(1, this.bedPhase));
    this.sag = this.bedDepth * push;

    const crouch = push * (this.loading ? 1 : 0.4);
    const reach = this.bedPhase < 0.5 ? POSES.stand : POSES.open;
    this.shapeTo(mixPose(reach, POSES.crouch, crouch), 20);
    this.angle += (this.lean * 0.16 - this.angle) * (1 - Math.exp(-13 * STEP));
    this.x += this.vx * 0.3 * STEP;
    this.y = 0;
    this.y = -lowest(this.place()) - this.sag;
    this.joints = this.place();
    if (this.bedPhase >= 1) this.launch(vOut, input);
  }

  private launch(vOut: number, input: Controls): void {
    const T = this.tuning;
    this.events.push({ type: 'launch', height: this.nextHeight(), timing: this.timing, lean: this.lean });
    this.phase = 'air';
    this.jumpHeight = this.nextHeight();
    this.vy = vOut;
    this.sag = 0;
    this.airTime = 0;
    this.momentum = this.lean * T.spin;
    this.startAngle = 0;
    this.startTwist = this.twist;
    this.earlyTwist = 0;
    this.tucked = false;
    this.assistLeft = T.assist * DEG;
    this.flightTime = (2 * vOut) / T.gravity;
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
