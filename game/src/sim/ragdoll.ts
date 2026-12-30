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
  ['pelvis', 'head', 0.58], ['neck', 'kneeL', 0.42], ['neck', 'kneeR', 0.42],
  ['pelvis', 'ankleL', 0.4], ['pelvis', 'ankleR', 0.4], ['kneeL', 'toeL', 0.42], ['kneeR', 'toeR', 0.42],
];

/** A floppy body for bad landings. Bounces on the bed until the jumper gets it together. */
export class Ragdoll {
  joints: Joints;
  time = 0;
  /** How far the deepest joint has pushed the bed down, in metres. */
  sag = 0;
  private prev: Joints;

  constructor(from: Joints, vx: number, vy: number, spin: number, cx: number, cy: number, dt: number) {
    this.joints = {} as Joints;
    this.prev = {} as Joints;
    for (const k of JOINTS) {
      const p = from[k];
      this.joints[k] = { ...p };
      // Keep some of the fall and the rotation so the flop follows on from the flip.
      const v = { x: vx + spin * (p.y - cy) * 0.6, y: vy * 0.8 - spin * (p.x - cx) * 0.6 };
      this.prev[k] = { x: p.x - v.x * dt, y: p.y - v.y * dt };
    }
  }

  step(dt: number, gravity: number): void {
    this.time += dt;
    this.sag = 0;
    for (const k of JOINTS) {
      const p = this.joints[k], q = this.prev[k];
      let vx = (p.x - q.x) * 0.9992;
      let vy = (p.y - q.y) * 0.9992;
      let ay = -gravity;
      if (p.y < 0) {
        const depth = -p.y;
        this.sag = Math.max(this.sag, depth);
        ay += 95 * depth;
        vy *= vy > 0 ? 0.986 : 0.994;
        vx *= 0.985;
      }
      const ax = -Math.sign(p.x) * Math.max(0, Math.abs(p.x) - 0.9) * 14; // stay over the bed
      q.x = p.x;
      q.y = p.y;
      p.x += vx + ax * dt * dt;
      p.y += vy + ay * dt * dt;
    }
    for (let i = 0; i < 6; i++) {
      for (const [a, b] of BONES) this.hold(a, b, LENGTH[b]!, false);
      for (const [a, b, min] of KEEP_APART) this.hold(a, b, min, true);
    }
  }

  private hold(a: JointName, b: JointName, len: number, onlyIfCloser: boolean): void {
    const p = this.joints[a], q = this.joints[b];
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1e-6;
    if (onlyIfCloser && d >= len) return;
    const f = ((d - len) / d) * 0.5;
    p.x += dx * f; p.y += dy * f;
    q.x -= dx * f; q.y -= dy * f;
  }

  velocityY(dt: number): number {
    return (this.joints.pelvis.y - this.prev.pelvis.y) / dt;
  }
}
