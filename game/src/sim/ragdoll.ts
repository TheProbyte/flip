import { JOINTS, type JointName, type Joints } from './body';

/** Bones hold their length; the looser pairs stop limbs folding flat through the body. */
const BONES: [JointName, JointName][] = [
  ['pelvis', 'neck'], ['neck', 'head'],
  ['pelvis', 'kneeL'], ['kneeL', 'ankleL'], ['ankleL', 'toeL'], ['neck', 'elbowL'], ['elbowL', 'handL'],
  ['pelvis', 'kneeR'], ['kneeR', 'ankleR'], ['ankleR', 'toeR'], ['neck', 'elbowR'], ['elbowR', 'handR'],
];
const LENGTH: Partial<Record<JointName, number>> = {
  neck: 0.5, head: 0.17, kneeL: 0.43, kneeR: 0.43, ankleL: 0.42, ankleR: 0.42,
  toeL: 0.14, toeR: 0.14, elbowL: 0.28, elbowR: 0.28, handL: 0.27, handR: 0.27,
};
const KEEP_APART: [JointName, JointName, number][] = [
  ['pelvis', 'head', 0.5], ['neck', 'kneeL', 0.34], ['neck', 'kneeR', 0.34], ['head', 'kneeL', 0.2], ['head', 'kneeR', 0.2],
  ['pelvis', 'ankleL', 0.27], ['pelvis', 'ankleR', 0.27], ['kneeL', 'toeL', 0.38], ['kneeR', 'toeR', 0.38],
];
/** Weight of each part. The hips and chest carry on through whatever has already stopped, so arms buckle and the body folds. */
const MASS: Record<JointName, number> = {
  pelvis: 7, neck: 6, head: 2.2, kneeL: 2, kneeR: 2, ankleL: 1, ankleR: 1, toeL: 0.5, toeR: 0.5, elbowL: 0.8, elbowR: 0.8, handL: 0.5, handR: 0.5,
};
const FRAME = 1.42; // m from the middle to the padded frame, which doesn't give

/** A floppy body for bad landings. Bounces on the bed until the jumper gets it together. */
export class Ragdoll {
  joints: Joints;
  time = 0;
  /** How far the deepest joint has pushed the bed down, in metres. */
  sag = 0;
  /** m/s of a fresh hit on the bed this step, or 0. */
  hit = 0;
  /** s since it came down again after being thrown up. */
  downFor = 0;
  private prev: Joints;
  private thrown = false;
  private way: number;
  private quiet = 0; // s since the last hit
  private clear = 0; // s since anything touched the bed

  constructor(from: Joints, vx: number, vy: number, spin: number, cx: number, cy: number, dt: number, readonly force: number, private water?: number, private hard = false) {
    this.way = Math.sign(spin) || 1;
    this.joints = {} as Joints;
    this.prev = {} as Joints;
    for (const k of JOINTS) {
      const p = from[k];
      this.joints[k] = { ...p };
      // The whole fall and the rotation carry on into it, and loose ends whip round furthest.
      const whip = MASS[k] > 2 ? 1 : 1.35;
      const v = { x: vx + spin * (p.y - cy) * whip, y: vy - spin * (p.x - cx) * whip };
      this.prev[k] = { x: p.x - v.x * dt, y: p.y - v.y * dt };
    }
  }

  step(dt: number, gravity: number): void {
    this.time += dt;
    const clear = this.clear, fall = -this.velocityY(dt);
    this.sag = this.hit = 0;
    if (this.downFor) this.downFor += dt;
    for (const k of JOINTS) {
      const p = this.joints[k], q = this.prev[k];
      let vx = (p.x - q.x) * 0.9992;
      let vy = (p.y - q.y) * 0.9992;
      let ay = -gravity;
      if (this.water !== undefined) {
        // Water stops a flat body almost dead, then holds it up.
        const deep = this.water - p.y;
        if (deep > 0) {
          ay += Math.min(1, deep / 0.3) * gravity * 2.6;
          vx *= 0.985;
          vy *= vy < 0 ? 0.915 : 0.96;
        }
        q.x = p.x;
        q.y = p.y;
        p.x += vx;
        p.y += vy + ay * dt * dt;
        continue;
      }
      const skin = !this.hard ? 0 : k === 'head' ? 0.13 : MASS[k] > 5 ? 0.09 : 0.03; // nothing sinks into a floor
      if (p.y < skin) {
        const depth = skin - p.y;
        this.sag = Math.max(this.sag, depth);
        // The mat runs out of give, sooner near the frame.
        if (this.hard) { // a sprung floor gives a hand's width, throws back a little and grips
          ay += 7000 * depth;
          vy *= vy < 0 ? 0.82 : vy > 0.9 * (1 + this.force) * dt ? 0.86 : 1;
          vx *= 0.955;
          q.x = p.x;
          q.y = p.y;
          p.x += vx;
          p.y += vy + ay * dt * dt;
          continue;
        }
        const over = depth - 0.8 * Math.max(0.08, 1 - (p.x / 1.5) ** 2);
        ay += 95 * depth;
        if (over > 0) {
          ay += 2200 * over;
          vy *= vy < 0 ? 0.95 : 1;
        }
        // Thrown back up, but never so far that getting up takes for ever.
        vy *= vy > (3 + 2.6 * this.force) * dt ? 0.95 : vy > 0 ? 0.99 : 0.996;
        vx *= this.thrown ? 0.98 : 0.93; // the first hit digs in and holds
      }
      if (!this.hard && Math.abs(p.x) > FRAME && p.y < 0.05 && vy < 0) { // smack on to the pads
        if (vy < -1.5 * dt) this.hit = Math.max(this.hit, -vy / dt);
        vy *= -0.2;
        vx *= 0.7;
      }
      const ax = this.hard ? 0 : -Math.sign(p.x) * Math.max(0, Math.abs(p.x) - 1.1) * 22; // stay over the bed
      q.x = p.x;
      q.y = p.y;
      p.x += vx + ax * dt * dt;
      p.y += vy + ay * dt * dt;
    }
    this.clear = this.sag > 0 ? 0 : clear + dt;
    if (this.water === undefined && !this.thrown && this.time > 0.12 && this.velocityY(dt) > 0 && (this.clear || this.joints.pelvis.y > 0.05)) this.tumble(dt);
    if (this.sag > 0 && clear > 0.12 && fall > 1.5) this.hit = Math.max(this.hit, fall);
    if (this.thrown && this.sag > 0 && clear > 0.12) this.downFor ||= dt;
    this.quiet += dt;
    if (this.hit && this.quiet < 0.18) this.hit = 0; // one smack, not a rattle
    if (this.hit) this.quiet = 0;
    for (let i = 0; i < 10; i++) {
      for (const [a, b] of BONES) this.hold(a, b, LENGTH[b]!, false);
      for (const [a, b, min] of KEEP_APART) this.hold(a, b, min, true);
    }
  }

  /** Leaving the bed the first time, it is thrown up at least a little and goes over once more the way it was turning. */
  private tumble(dt: number): void {
    this.thrown = true;
    const { x, y } = this.joints.pelvis, by = this.way * (this.hard ? 0.55 : 1) * (2.5 + 3.5 * this.force) * dt;
    const toss = this.way * (this.hard ? 0.4 : 1) * (0.5 + 1.1 * this.force) * dt; // and across the bed
    const lift = Math.max(0, (this.hard ? 0.26 : 1) * (2.4 + 2.2 * this.force) - this.velocityY(dt)) * dt;
    for (const k of JOINTS) {
      this.prev[k].y -= lift;
      this.prev[k].x -= toss;
      this.prev[k].x -= by * (this.joints[k].y - y);
      this.prev[k].y += by * (this.joints[k].x - x);
    }
  }

  private hold(a: JointName, b: JointName, len: number, onlyIfCloser: boolean): void {
    const p = this.joints[a], q = this.joints[b];
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1e-6;
    if (onlyIfCloser && d >= len) return;
    const f = (d - len) / d / (MASS[a] + MASS[b]), fa = f * MASS[b], fb = f * MASS[a];
    p.x += dx * fa; p.y += dy * fa;
    q.x -= dx * fb; q.y -= dy * fb;
  }

  velocityY(dt: number): number {
    return (this.joints.pelvis.y - this.prev.pelvis.y) / dt;
  }
}
