import { lowest, placeJoints, pose, reach, shapeOf, sockets, STILL, type Joints, type Pose } from './body';
import { cheerStanding, type Cheer } from './moves';
import { CLIPS } from './clips';
import { Ragdoll } from './ragdoll';
import { clamp, COUNT, offUpright, STEP, TAU, Trampoline, type Controls } from './trampoline';
import { nameTrick } from './tricks';
import type { Tuning } from './tuning';

const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

/** s of run-up from standing. */
const RUN = 1.5;
/** m in a left and a right step, by how fast it is run. */
const strideAt = (v: number) => 0.78 + 0.31 * v;
const runAt = (t: number) => 0.4 + 3.1 * smooth(t / 0.9);
/** How much of each stride a foot is on the floor. */
const duty = (v: number) => clamp(0.62 - 0.075 * v, 0.33, 0.6);
/** s of the last, longest step, when both feet are off the floor. */
const HURDLE = 0.25;
/** Whole strides in the run-up. The left foot comes down at the end. */
const stridesIn = (time: number) => { let n = 0.5 - duty(runAt(time)); for (let t = STEP; t <= time - HURDLE; t += STEP) n += (runAt(t) / strideAt(runAt(t))) * STEP; return n; };
const STRIDES: Record<number, number> = {};

/** The floor plays by the trampoline's numbers, but for how springy it is. */
export const floorTuning = (t: Tuning): Tuning => ({
  ...t, spin: t.spin * 1.25, bedTime: t.bedTime * 0.62, perfect: t.perfect * 1.5, minHeight: 1, startHeight: 1.6, flipHeight: 1.6, lowHeight: 1.5, maxHeight: 9,
});

/** m from the start to where the floor ends and the foam pit begins, and how much of the end of it is the launch pad. */
export const END = 38.4;
export const PAD = 4.8;
export const PIT = 9.6;

export type LimbName = 'toeL' | 'toeR' | 'handL' | 'handR';
const LIMBS: LimbName[] = ['toeL', 'toeR', 'handL', 'handR'];
type Holds = [limb: LimbName, down: number, up: number][];
type LinkName = keyof typeof CLIPS;
/** Moves on the hands. Times are the solver's: the feet push off at `off`, `holds` is what is on the floor when. */
const LINKS: Record<LinkName, { name: string; off: number; hands: number; holds: Holds; twist: (t: number) => number }> = {
  roundoff: {
    name: 'Roundoff', off: 0.3, hands: 0.38, holds: [['toeL', 0, 0.21], ['toeR', 0.14, 0.37], ['handR', 0.38, 0.57], ['handL', 0.44, 0.65]],
    twist: (t) => { const u = clamp((t - 0.2) / 0.56, 0, 1); return Math.PI * u * u * u * (u * (6 * u - 15) + 10); },
  },
  handspring: { name: 'Handspring', off: 0.28, hands: 0.48, holds: [['toeL', 0, 0.27], ['toeR', 0, 0.27], ['handL', 0.48, 0.67], ['handR', 0.48, 0.67]], twist: () => 0 },
};
const FRAME = 0.02; // s between rows
const lastsFor = (name: LinkName) => (CLIPS[name].length - 3) * FRAME;
/** What a row of a clip, and everything else the floor moves by itself, is made of. */
const PARTS = ['x', 'y', 'angle', 'hip', 'knee', 'shoulder', 'elbow', 'spine', 'split', 'kick', 'swing', 'apart', 'point', 'look', 'wide'] as const;
type Row = number[];
const rowOf = (x: number, y: number, angle: number, p: Pose): Row => [x, y, angle, p.hip, p.knee, p.shoulder, p.elbow, p.spine, p.split, p.kick, p.swing, p.apart, p.point, p.look, p.wide];
const poseOf = (r: Row): Pose => Object.fromEntries(PARTS.slice(3).map((k, i) => [k, r[i + 3]])) as unknown as Pose;

/** A clip at any moment, on a smooth curve through its rows. */
function rowAt(name: LinkName, t: number): Row {
  const rows = CLIPS[name] as Row[], at = clamp(t / FRAME, 0, rows.length - 2.0001), i = Math.floor(at), u = at - i;
  const [a, b, c, d] = [rows[i], rows[i + 1], rows[i + 2], rows[Math.min(rows.length - 1, i + 3)]];
  return PARTS.map((_, k) => (k >= b.length ? 0 : b[k] + 0.5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k])))));
}

/** Where the feet are, next to the middle of the body, as a roundoff sets off. */
const LUNGE = (() => { const r = rowAt('roundoff', 0); return placeJoints(shapeOf(poseOf(r)), 0, r[1], r[2], 0); })();

/** One hand or foot. `gone` once it has been pulled off the floor, `led` while the run says where it goes: `from` there. While `on` it stays where it is on the floor and the limb bends to suit. Otherwise it eases back to the pose. */
interface Limb { on: boolean; gone: boolean; led: boolean; air: boolean; start: number; to: number; from: number; heel: number; x: number; y: number; off: [x: number, y: number]; vel: [x: number, y: number]; flat: number }
const limb = (): Limb => ({ on: false, gone: false, led: false, air: false, start: 0, to: 0, from: 0, heel: 0.05, x: 0, y: 0, off: [0, 0], vel: [0, 0], flat: 0 });

/** How high the middle of a body in this shape is when it stands. */
const standing = (p: Pose) => -lowest(placeJoints(shapeOf(p), 0, 0, 0, 0));

/** Landed it: arms high, then at ease. */
const SALUTE = pose({ hip: 0.02, knee: 0.06, shoulder: 2.75, elbow: 0.08, spine: -0.08, look: -0.05, wide: 0.55 });
/** m lower than on the toes, so the heels come down. */
const HEELS = 0.085;
/** Whatever way up, everything gives in the foam. */
const SPRAWL = pose({ hip: 0.5, knee: 0.7, shoulder: 1.6, elbow: 0.7, spine: 0.2, split: 0.2, wide: 0.8 });
const EASE = pose({ hip: 0.05, knee: 0.09, shoulder: 0.2, elbow: 0.25, spine: 0.02, look: 0.05, wide: 0.15 });

/**
 * A spring floor to tumble along, with a foam pit at the end. Everything travels to the right. Off a run or out of a trick, letting go with no swipe is
 * a roundoff or a handspring, which build up speed. A swipe is a flip, exactly as on the trampoline, and speed makes it higher.
 * With no thumb down at all she stands it up, and the pass is over.
 */
export class Floor extends Trampoline {
  override readonly hard = true;
  /** m from the start to the end of it. */
  get end(): number {
    return END;
  }
  /** s of run-up. */
  protected get runs(): number {
    return RUN;
  }
  /** 0..1 how much speed the pass has built up. */
  go = 0;
  /** On the launch pad, so what comes next goes into the foam. */
  protected send = false;
  /** Moves so far in this pass. */
  moves = 0;
  at = 0; // s into standing, running or a move on the hands
  protected ground = 0; // strides still to run, counting up to 0
  protected together = 0; // 0..1 landing the run on both feet, to jump
  protected carryOn = false; // tapped: keep going, though no thumb is down now
  protected link: LinkName = 'roundoff';
  protected rate = 0.9; // how fast a clip plays
  protected following = ''; // what the body is following: a clip, the run, or '' when it moves by itself
  protected off: Row = PARTS.map(() => 0); // how far it is from that, which soon goes
  protected offVel: Row = PARTS.map(() => 0);
  protected was: Row | null = null; // last step's x, y, angle and pose, and how fast they change
  protected vel: Row = PARTS.map(() => 0);
  protected extra = 0; // m/s along on top of what is being followed
  protected fromTwist = 0;
  protected limbs: Record<LimbName, Limb> = { toeL: limb(), toeR: limb(), handL: limb(), handR: limb() };
  protected dive: { p: number; y: number; v: number; vx: number } | null = null; // where the knees began to give
  protected clean = true;
  protected turnTo = 0;

  constructor(tuning: Tuning) {
    super(tuning);
    this.home();
  }

  /** Standing at the start. */
  protected home(): void {
    this.phase = 'stand';
    this.at = 9;
    this.pose = { ...EASE };
    this.poseVel = { ...STILL };
    this.vy = this.vx = this.sag = this.angle = this.angVel = 0;
    this.settleHere();
  }

  /** Both feet flat under a body that is not moving. */
  protected settleHere(): void {
    this.limbs = { toeL: limb(), toeR: limb(), handL: limb(), handR: limb() };
    this.following = '';
    this.was = this.dive = null;
    this.y = 0;
    this.y = -lowest(this.place());
    this.joints = this.place();
    this.hold('toeL', true);
    this.hold('toeR', true);
  }

  override restart(): void {
    super.restart();
    this.x = this.go = this.moves = 0;
    this.send = false;
    this.home();
  }

  override step(input: Controls): void {
    if (this.phase === 'air') this.stepLimbs();
    super.step(input);
    if (this.ragdoll) return void (this.was = null);
    const now = rowOf(this.x, this.y, this.angle, this.pose);
    if (this.was) for (let i = 0; i < now.length; i++) this.vel[i] = (i === 2 ? offUpright(now[i] - this.was[i]) : now[i] - this.was[i]) / STEP;
    else this.vel.fill(0);
    this.was = now;
  }

  // Hands and feet

  /** The pose, with every hand and foot that is holding on kept where it is. */
  protected override place(): Joints {
    const j = super.place(), limbs = this.limbs as typeof this.limbs | undefined;
    if (!limbs || !LIMBS.some((k) => limbs[k].on || limbs[k].off[0] || limbs[k].off[1])) return j;
    const from = sockets(shapeOf(this.pose), this.x, this.y, this.angle, this.twist + this.turned, this.axis);
    for (const k of LIMBS) {
      const l = limbs[k], side = k.endsWith('L') ? 'L' : 'R', at = j[k];
      if (!l.on && !l.off[0] && !l.off[1]) continue;
      const x = at.x + l.off[0], y = at.y + l.off[1], z = at.z ?? 0;
      if (k.startsWith('hand')) {
        const arm = reach(from[side].shoulder, j[`elbow${side}`], at, [x, y, z], from, false, l.flat);
        [j[`elbow${side}`], j[k]] = [arm.middle, arm.end];
        continue;
      }
      // The heel stays off the floor, and not straight above the toes.
      const ankle = j[`ankle${side}`], h = ankle.y - at.y, hip = from[side].hip, up = smooth((Math.hypot(hip[0] - x, hip[1] - y) - 0.82) / 0.12); // on to the toes as the leg runs out
      const flat = (l.led ? l.heel : clamp(h, 0.05, 0.12)) * (1 - this.heels) + 0.04 * this.heels, high = h + (flat + (0.136 - flat) * up - h) * l.flat;
      const wide = Math.sqrt(Math.max(0, 0.14 ** 2 - high * high)), spin = this.twist + this.turned;
      const dx = ankle.x - at.x + (-Math.cos(spin) * wide - ankle.x + at.x) * l.flat, dz = (ankle.z ?? 0) - z + (Math.sin(spin) * wide - (ankle.z ?? 0) + z) * l.flat;
      const leg = reach(from[side].hip, j[`knee${side}`], ankle, [x + dx, y + high, z + dz], from, true, l.flat);
      [j[`knee${side}`], j[`ankle${side}`]] = [leg.middle, leg.end];
      j[k] = { x: leg.end.x - dx, y: leg.end.y - high, z: (leg.end.z ?? 0) - dz };
    }
    return j;
  }

  protected hold(k: LimbName, on: boolean): void {
    const l = this.limbs[k];
    if (on && !l.on && !l.gone) Object.assign(l, { x: this.joints[k].x, y: this.joints[k].y });
    l.on = on && !l.gone;
    if (!on) l.gone = false;
    l.led = false;
  }

  protected letGo(): void {
    for (const k of LIMBS) this.hold(k, false);
  }

  protected heels = 0; // 1 = both heels down, standing

  /** Keeps what is on the floor there, eases the rest back to the pose, and lets nothing through the floor. */
  protected stepLimbs(): void {
    const still = this.phase === 'stand' || (this.phase === 'bed' && this.bedPhase > 0.4 && !(this.loading || this.picked || this.carryOn));
    this.heels += ((still ? 1 : 0) - this.heels) * (1 - Math.exp(-14 * STEP));
    const j = super.place();
    // Coming down on two feet they reach out ahead, the way the body is moving, to stop it.
    const block = this.phase === 'air' && this.vy < 0 && !this.styleNow() && !this.style ? smooth(1.4 - this.timeToBed() / 0.18) * smooth(2 - Math.abs(offUpright(this.angle)) / 0.4) : 0;
    for (const k of LIMBS) {
      const l = this.limbs[k], at = j[k], was = [...l.off];
      l.flat += ((l.on ? 1 : 0) - l.flat) * (1 - Math.exp(-24 * STEP));
      if (l.on) {
        if (!l.led) l.y += (-this.sag - l.y) * (1 - Math.exp(-40 * STEP));
        l.off = [l.x - at.x, l.y - at.y];
      } else {
        const aim = [k.startsWith('toe') ? this.reachFor(k, at.x, block) : 0, 0];
        for (const i of [0, 1] as const) {
          l.vel[i] += ((aim[i] - l.off[i]) * 19 * 19 - 2 * 19 * l.vel[i]) * STEP;
          l.off[i] += l.vel[i] * STEP;
        }
        const over = this.clears(k) * (1 - l.flat), low = at.y + l.off[1] - over;
        if (over > 0.001) l.off[1] = over + (low + Math.hypot(low, over)) / 2 - at.y;
        else if (this.phase !== 'air' && at.y + l.off[1] < 0) l.off[1] = -at.y;
        if (!aim[0] && Math.abs(l.off[0]) + Math.abs(l.off[1]) + Math.abs(l.vel[0]) + Math.abs(l.vel[1]) < 1e-4) l.off = [0, 0];
      }
      l.vel = [clamp((l.off[0] - was[0]) / STEP, -9, 9), clamp((l.off[1] - was[1]) / STEP, -9, 9)];
    }
    this.joints = this.place();
    // Stretched right out: it comes away.
    for (const k of LIMBS) {
      const l = this.limbs[k];
      if (!l.on || l.led || Math.hypot(this.joints[k].x - l.x, this.joints[k].y - l.y) < 0.035) continue;
      l.off = [this.joints[k].x - j[k].x, this.joints[k].y - j[k].y];
      l.on = false;
      l.gone = true;
    }
  }

  /** m a foot in the air reaches out from where the pose has it. */
  protected reachFor(_k: LimbName, at: number, block: number): number {
    return block * (this.x + this.vx * 0.12 - at);
  }

  /** m off the floor a free foot is kept as it swings by. */
  protected clears(_k: LimbName): number {
    return 0;
  }

  // Following

  /** From here on the body follows something else, without a jolt: whatever it is doing now fades out. */
  protected follow(what: string, row: Row, speed: Row): void {
    this.following = what;
    const now = rowOf(this.x, this.y, this.angle, this.pose);
    this.angle = now[2] = row[2] + offUpright(now[2] - row[2]);
    this.off = now.map((v, i) => v + this.vel[i] * STEP - row[i]); // where it would be by now
    this.offVel = this.vel.map((v, i) => v - speed[i]);
    this.extra = this.vel[0] - speed[0];
    this.dive = null;
  }

  protected stepAlong(row: Row, vx: number): void {
    for (let i = 1; i < row.length; i++) {
      const w = i === 1 ? 13 : i === 2 ? 11 : 15;
      this.offVel[i] += (-this.off[i] * w * w - 2 * w * this.offVel[i]) * STEP;
      this.off[i] += this.offVel[i] * STEP;
    }
    this.extra *= Math.exp(-7 * STEP);
    this.vx = vx + this.extra;
    this.x += this.vx * STEP;
    this.y = row[1] + this.off[1];
    const angle = row[2] + this.off[2];
    this.angVel = (angle - this.angle) / STEP;
    this.angle = angle;
    const next = poseOf(row.map((v, i) => v + this.off[i]));
    for (const k in next) this.poseVel[k as keyof Pose] = (next[k as keyof Pose] - this.pose[k as keyof Pose]) / STEP;
    this.pose = next;
  }

  /** `t` s into a move on the hands, feet first. */
  protected stepClip(t: number, rate: number): void {
    const row = rowAt(this.link, t), next = rowAt(this.link, t + 0.005), speed = row.map((v, i) => ((next[i] - v) / 0.005) * rate), what = `${this.link} ${rate}`;
    const { holds, twist } = LINKS[this.link];
    if (this.following !== what) {
      if (!this.following.startsWith(this.link)) this.fromTwist = this.twist - twist(t);
      this.follow(what, row, speed);
    }
    this.stepAlong(row, speed[0]);
    this.twist = this.fromTwist + twist(t);
    this.unwind();
    this.joints = this.place();
    for (const k of LIMBS) {
      const on = holds.some(([limb, a, b]) => limb === k && t >= a && t < b);
      if (on && !this.limbs[k].on && this.joints[k].y > 0.05 + (this.phase === 'bed' ? 0 : 1)) continue; // not down yet
      if (on && !this.limbs[k].on && k.startsWith('hand')) this.events.push({ type: 'slam', force: 0.1 });
      this.hold(k, on);
    }
    this.stepLimbs();
  }

  /** m/s along the floor. */
  protected get travel(): number {
    return 1.4 + 1.8 * this.go;
  }

  override get feetDown(): number {
    return +this.limbs.toeL.on + 2 * +this.limbs.toeR.on;
  }

  /** s until this move meets the floor again. */
  get left(): number {
    return this.phase === 'run' ? this.runs - this.at : this.phase === 'link' ? (lastsFor(this.link) - this.at) / this.rate : 9;
  }

  override get countdown(): number {
    if (this.phase !== 'run' && this.phase !== 'link') return super.countdown;
    return Math.max(0, 1 - (this.left + this.timeOnBed(4) * this.tuning.sweetSpot) / COUNT);
  }

  /** The way she will face once a roundoff, or turning round to run, is done. */
  protected override get facing(): number {
    if (this.phase === 'link') return Math.cos(this.fromTwist + (this.link === 'roundoff' ? Math.PI : 0)) >= 0 ? 1 : -1;
    return this.phase === 'run' ? 1 : super.facing;
  }

  /** The thumb has chosen a flip or a throw for the next one. */
  get chosen(): boolean {
    return this.lean !== 0 || (this.picked && !!(this.swing.way || this.swing.lead));
  }

  /** It has let go for this landing, so what comes next is settled. */
  get thrownNow(): boolean {
    return this.phase === 'bed' && this.released;
  }

  protected override get canChoose(): boolean {
    return this.phase === 'run' || this.phase === 'link' || super.canChoose;
  }

  override get next(): string {
    return (this.phase === 'run' || this.phase === 'link') && this.picked && !this.picking ? this.thrown : super.next;
  }

  /** The punch off a floor is too quick to swing the arms all the way through, so off two feet they stay up. */
  protected override setFor(): Pose {
    const p = super.setFor();
    return this.styleNow() ? p : { ...p, shoulder: Math.max(p.shoulder, 2) };
  }

  /** There is no dropping on to a floor: a swipe too short for a flip is no swipe. */
  protected override setLean(dx: number): void {
    super.setLean(dx);
    if (this.dropping) [this.lean, this.dropping] = [0, false];
  }

  protected override stepGround(input: Controls, pressed: boolean, letGo: boolean): void {
    this.at += STEP * (this.phase === 'link' ? this.rate : 1);
    this.airTime = 0;
    if (this.phase === 'stand') return this.stepStand(pressed);
    if (this.phase === 'pit') return this.stepPit(pressed);
    this.choose(input, pressed, letGo);
    if (this.phase === 'run') this.stepRun(input);
    else this.stepLink(input);
  }

  /** The hips come to rest over the feet. Returns m/s along. */
  protected over(quick: number): number {
    const { toeL, toeR } = this.limbs, feet = [toeL, toeR].filter((l) => l.on), over = feet.length ? feet.reduce((a, l) => a + l.x, 0) / feet.length - 0.1 * this.faces : this.x;
    this.vx += ((over - this.x) * quick * quick - this.vx * 2 * quick) * STEP;
    return this.vx;
  }

  protected stepStand(pressed: boolean): void {
    this.angVel += (-this.angle * 180 - this.angVel * 24) * STEP;
    this.angle += this.angVel * STEP;
    this.settleTwist();
    this.twist += this.twistVel * STEP;
    this.unwind();
    const breath = Math.sin(this.at * 1.9) * 0.03, held = this.at < 1.1;
    const ease = held ? SALUTE : { ...EASE, spine: EASE.spine + breath, shoulder: EASE.shoulder - breath };
    // Then what it felt like: a good pass is worth a cheer, and a near thing a wipe of the brow.
    const cheer = this.finish ? smooth((this.at - 0.85) / 0.25) * smooth((2.7 - this.at) / 0.3) : 0;
    this.shapeTo(cheer ? cheerStanding(ease, this.finish || 'pump', this.at, cheer) : ease, held && !cheer ? 11 : 7);
    this.x += this.over(8) * STEP;
    const low = lowest(placeJoints(shapeOf(this.pose), 0, 0, this.angle, this.twist));
    this.vy += ((-low - HEELS - this.y) * 260 - this.vy * 32) * STEP;
    this.y += this.vy * STEP;
    this.joints = this.place();
    for (const k of ['toeL', 'toeR'] as const) if (!this.limbs[k].on && this.joints[k].y < 0.02) {
      this.limbs[k].gone = false;
      this.hold(k, true);
    }
    this.stepLimbs();
    if (pressed) this.setOff();
  }

  /** Off down the floor, always from the start of it. */
  protected setOff(): void {
    const again = this.x > 1 && this.end < Infinity;
    if (again || this.phase === 'pit') {
      this.x = this.angle = this.angVel = this.twist = this.twistVel = 0;
      this.home();
      this.before = null;
    }
    this.send = false;
    this.phase = 'run';
    this.at = this.moves = this.perfects = 0;
    this.ground = -(STRIDES[this.runs] ??= stridesIn(this.runs));
    this.go = 0.25;
    this.clean = this.carryOn = true;
    this.turnTo = Math.ceil(this.twist / TAU - 0.25) * TAU; // round to face down the floor
    this.following = '';
    this.together = 0;
    this.letGo();
    this.fresh();
    this.events.push({ type: 'go', again });
  }

  /** A thumb that has just gone down starts choosing from nothing. */
  protected fresh(): void {
    this.loading = true;
    this.kept = this.released = this.swingHeld = false;
    this.timing = 0;
    this.dxRef = this.dyRef = 0;
    this.touch = { age: 0, second: false, twisted: false, idle: false, twist: this.twist, air: false, was: { tuck: 0, pike: 0, folds: 0, stalls: 0, open: 0 } };
    this.startSwing(0);
  }

  /** What was left of a lean, a turn or a path of its own eases out. */
  protected unwind(): void {
    for (const k of ['tilt', 'turned', 'onPath'] as const) this[k] *= Math.exp(-20 * STEP);
    this.onPathVel = this.tiltVel = this.turnedVel = 0;
  }

  /** Swiping during the run or a move on the hands chooses what comes next. Letting go near the lights times it. */
  protected choose(input: Controls, pressed: boolean, letGo: boolean): void {
    this.taps = input.taps ?? 0;
    if (pressed) {
      if (this.picked) this.loading = this.kept = true;
      else this.fresh();
    }
    if (!this.loading || (!input.down && !letGo)) return;
    if (letGo && !this.picked && !this.trackSwing(input.dx, input.dy)) {
      this.carryOn = true;
      if (this.left < 0.3) this.release(0);
      else this.loading = false; // a tap is enough to keep going
      return;
    }
    this.pick(input, letGo, 0);
  }

  protected stepRun(input: Controls): void {
    const all = this.runs, v = runAt(this.at), hurdle = clamp((this.at - all + HURDLE) / HURDLE, 0, 1), was = this.ground;
    this.ground = Math.min(0, this.ground + (hurdle ? (0.5 - duty(runAt(all))) / HURDLE : v / strideAt(v)) * STEP);
    this.twistVel += ((this.turnTo - this.twist) * 170 - this.twistVel * 26) * STEP;
    this.twist += this.twistVel * STEP;
    this.unwind();
    this.together += ((this.picked && this.lean ? 1 : 0) - this.together) * (1 - Math.exp(-14 * STEP));
    this.runFeet(v, hurdle, was);
    const row = this.gait(v, smooth((this.at - all + 0.32) / 0.32), hurdle);
    if (this.following !== 'run') this.follow('run', row, row.map((_, i) => (i ? 0 : v)));
    this.stepAlong(row, v);
    this.stepLimbs();
    if (this.at < all) return;
    const { toeL, toeR } = this.limbs;
    toeL.led = toeR.led = false;
    if (toeR.y > 0.03) toeR.on = false;
    this.meet(input, 3.2);
  }

  /** m ahead of the hips that the run puts its last foot down. */
  protected get plants(): number {
    return LUNGE.toeL.x;
  }

  /** Each foot is planted, then swings through to where the body will be by the time it lands. */
  protected runFeet(v: number, hurdle: number, was: number): void {
    const down = duty(v), far = strideAt(v), ahead = (down * far) / 2 - 0.01, there = this.x + v * (1 - hurdle) * HURDLE, land = there + this.plants;
    for (const [k, lag] of [['toeL', 0], ['toeR', 0.5]] as const) {
      const l = this.limbs[k], on = this.ground + lag, at = on - Math.floor(on);
      if (this.ground === 0 && !lag) { // down for whatever is next
        l.y = 0;
        continue;
      }
      if (!l.led || Math.floor(on) !== Math.floor(was + lag)) Object.assign(l, { on: true, led: true, gone: false, y: 0, from: at }); // `from`: when it set off
      const left = Math.max(down, l.from), u = clamp((at - left) / (1 - left), 0, 1);
      if (!u) {
        l.air = false;
        l.heel = 0.05 + 0.05 * smooth((at / down - 0.6) / 0.4);
        continue;
      }
      const to = hurdle && !lag ? land : this.x + (1 - at) * far + ahead;
      if (!l.air) [l.air, l.start, l.to] = [true, l.x, to];
      l.to += (to - l.to) * (1 - Math.exp(-20 * STEP));
      const s = u * u * u * (u * (6 * u - 15) + 10);
      let x = l.start + (l.to - l.start) * s, y = (0.05 + 0.1 * v) * 16 * u ** 1.7 * (1 - u ** 0.85) ** 2;
      if (lag && hurdle) { // the back foot comes through to lead the lunge, or lands beside the other, ready to jump
        const h = smooth(hurdle), k = this.together;
        x += (there + LUNGE.toeR.x + (land - there - LUNGE.toeR.x) * k - x) * h;
        y += (LUNGE.toeR.y * (1 - k) - y) * h;
      }
      [l.x, l.y] = [x, y];
      l.heel = 0.135 - 0.08 * smooth(u * 1.15);
      if (u >= 1) l.air = false;
    }
  }

  /** The rest of the run: the hips ride over the feet, arms against the legs. */
  protected gait(v: number, last: number, hurdle: number): Row {
    const lean = 0.15 * smooth(this.at / 0.35) * (1 - last), much = clamp(v / 3.4, 0.2, 1);
    const hips = 0.86 + 0.025 * Math.cos(this.ground * 2 * TAU) * much, middle = this.joints.pelvis.x - this.x;
    const leg = (l: Limb): [hip: number, knee: number] => {
      const dx = l.x - Math.sqrt(0.14 ** 2 - l.heel ** 2) - this.x - middle, dy = hips - l.y - l.heel, d = clamp(Math.hypot(dx, dy), 0.3, 0.84), up = 0.43, lo = 0.42;
      const bend = Math.PI - Math.acos(clamp((up * up + lo * lo - d * d) / (2 * up * lo), -1, 1));
      return [Math.atan2(dx, dy) + Math.acos(clamp((up * up + d * d - lo * lo) / (2 * up * d), -1, 1)) + lean, bend];
    };
    const [hl, kl] = leg(this.limbs.toeL), [hr, kr] = leg(this.limbs.toeR), s = Math.sin((this.ground + 0.2) * TAU);
    const run = pose({ hip: (hl + hr) / 2, knee: (kl + kr) / 2, split: (hl - hr) / 2, kick: (kr - kl) / 2, shoulder: 0.1, elbow: 1.45, spine: 0.1, swing: -0.5 * s * much, look: -0.05, point: 0.5 });
    const shape = shapeOf(run), y = hips + shape.comUp * Math.cos(lean) - shape.comFwd * Math.sin(lean);
    // The last step is longer and higher and gathers: arms up for whatever comes next.
    if (!last) return rowOf(this.x, y, lean, run);
    const set = this.gathers, to = set ? rowOf(0, standing(set) - 0.04, 0, set) : rowAt('roundoff', 0);
    return rowOf(this.x, y, lean, run).map((a, i) => a + (to[i] - a) * last + (i === 1 ? 0.36 * hurdle * (1 - hurdle) : 0));
  }

  /** What the last step of the run gathers into, or null for a roundoff. */
  protected get gathers(): Pose | null {
    return this.picked && this.lean ? this.setFor() : null;
  }

  /** Feet on the floor again, ready for the next one. */
  protected meet(input: Controls, speed: number): void {
    this.events.push({ type: 'touch', speed });
    this.vIn = this.vDip = speed;
    this.landing = { grade: 'clean', flips: 0 };
    this.surface = 'feet';
    this.angle -= Math.round((this.angle + 0.5) / TAU) * TAU;
    if (this.picked) {
      this.loading = true;
      this.setLean((this.swing.way || this.swing.lead) * this.swing.size);
    } else if (this.loading && input.down) this.trackSwing(input.dx, input.dy);
    this.toBed();
  }

  protected override toBed(): void {
    const { y } = this, blur = this.phase === 'air' ? null : [this.twist, this.turned];
    super.toBed();
    this.send = this.x >= this.end - PAD;
    if (blur) [this.twist, this.turned] = blur;
    this.y = y;
    this.sag = this.bedPhase = 0;
    this.vOut = this.vIn;
    this.link = this.facing > 0 ? 'roundoff' : 'handspring';
    this.following = '';
    this.dive = null;
    this.joints = this.place();
    if (blur) return; // a clip or the run knows which feet are down
    for (const k of ['toeL', 'toeR'] as const) this.hold(k, this.joints[k].y < 0.05);
  }

  /** A thumb is down, or has asked for more. */
  protected get going(): boolean {
    return this.loading || this.picked || this.carryOn;
  }

  /** Nothing chosen, and still going: on to the hands. */
  protected get onward(): boolean {
    return !this.lean && this.swing.lift <= 0 && this.going;
  }

  protected override onBed(vOut: number, input: Controls): void {
    this.sag = Math.min(0.05, 0.015 + 0.006 * this.vIn) * Math.sin(Math.PI * Math.min(1, this.bedPhase)) ** 2;
    if (this.onward) {
      const { off } = LINKS[this.link];
      this.stepClip(this.bedPhase * off, off / this.bedTime);
      return;
    }
    if (!this.dive) {
      this.dive = { p: this.bedPhase, y: this.y, v: this.vel[1], vx: this.vx };
      this.following = '';
      this.square();
    }
    super.onBed(vOut, input);
    this.joints = this.place();
    this.stepFeet();
    this.stepLimbs();
  }

  /** No twist is left once the feet are down. */
  protected square(): void {
    this.twist = Math.round(this.twist / Math.PI) * Math.PI;
  }

  /** Which feet hold on to the floor during a take-off. */
  protected stepFeet(): void {
    // One leg swings through on a throw off one foot. Any other foot that gets to the floor stays there.
    const swinging = !!this.styleNow() && this.bedPhase > 0.3, light = this.lean * this.facing < 0 ? 'toeL' : 'toeR';
    for (const k of ['toeL', 'toeR'] as const) {
      if (k === light && swinging) this.hold(k, false);
      else if (this.joints[k].y < 0.012 && !(k === light && this.styleNow())) this.hold(k, true);
    }
  }

  /** m the hips stay up at the very least. */
  protected get dips(): number {
    return 0.62;
  }

  /** The knees give and push: one smooth curve from how it came down to how it leaves. */
  protected override rest(): void {
    const { p, y, v } = this.dive!, going = this.loading || this.picked || this.carryOn, wide = Math.max(0.05, 1 - p), T = wide * this.bedTime;
    const u = clamp((this.bedPhase - p) / wide, 0, 1), end = standing(going ? this.setFor() : { ...this.pose, hip: 0.08, knee: 0.1 }) - (going ? 0 : HEELS), out = going ? this.vOut : 0, q = u * (1 - u);
    const middle = (y + end) / 2 + (T * (v - out)) / 8, deep = clamp(middle, this.dips, going ? 0.86 : 0.93);
    this.y = y * (1 + 2 * u) * (1 - u) ** 2 + v * T * u * (1 - u) ** 2 + end * u * u * (3 - 2 * u) - out * T * u * u * (1 - u) + (deep - middle) * 16 * q * q;
  }

  protected stepLink(input: Controls): void {
    const all = lastsFor(this.link);
    this.stepClip(Math.min(this.at, all), this.rate);
    if (this.at < all) return;
    this.moves++;
    this.events.push({ type: 'link', name: LINKS[this.link].name });
    this.meet(input, 3.6);
  }

  /** s until the feet are down for the next move, and whether that is on the launch pad. */
  get sending(): boolean {
    if (this.phase === 'bed') return this.send;
    const by = this.phase === 'air' && this.vy < 0 ? this.timeToBed() : this.phase === 'link' ? this.left : 9;
    return by < 1 && this.x < this.end && this.x + this.vx * by >= this.end - PAD;
  }

  /** Into the foam, any way up. Nothing hurts in there. */
  protected sink(): void {
    const { did, flips, halfTwists } = this.describe('feet', 'feet'), off = offUpright(this.angle), force = clamp((-this.vy - 3) / 7, 0.3, 1);
    did.quarters = flips * 4;
    this.moves++;
    this.events.push({ type: 'pit', trick: nameTrick(did), did, flips, halfTwists, feet: Math.abs(off) < 0.6, height: this.jumpHeight, force, x: this.x });
    this.phase = 'pit';
    this.at = 0;
    this.jumpHeight = 1.6; // the view comes back in
    this.angle = off;
    this.angVel = clamp(this.spinRate, -5, 5);
    this.style = undefined;
    this.momentum = 0;
    this.loading = this.picked = this.picking = this.swingHeld = false;
    this.lean = 0;
    this.letGo();
  }

  /** Foam stops everything softly. Then the arms come up out of it. */
  protected stepPit(pressed: boolean): void {
    const up = smooth((this.at - 0.75) / 0.5), rest = 0.02 + 0.22 * up + 0.012 * Math.sin(this.at * 5) * up;
    this.vy += ((rest - this.y) * 34 - this.vy * 11) * STEP;
    this.vx *= Math.exp(-6 * STEP);
    this.x = Math.min(END + PIT - 1, this.x + this.vx * STEP);
    this.y += this.vy * STEP;
    this.angVel += (-this.angle * 60 * up - this.angVel * (7 + 6 * up)) * STEP;
    this.angle += this.angVel * STEP;
    this.settleTwist();
    this.twist += this.twistVel * STEP;
    this.unwind();
    const wave = Math.sin(this.at * 7) * 0.25 * up;
    this.shapeTo(up > 0.05 ? { ...SALUTE, shoulder: SALUTE.shoulder + wave * 0.4, swing: wave } : SPRAWL, up > 0.05 ? 9 : 7);
    this.joints = super.place();
    if (pressed && this.at > 0.35) this.setOff();
  }

  protected override touchDown(input: Controls): void {
    if (this.x > this.end - 0.3) return this.sink();
    const was = this.go;
    super.touchDown(input);
    this.moves++;
    const { grade } = this.landing;
    this.clean &&= grade !== 'sketchy' && grade !== 'flop';
    this.go = was * { stomped: 1, clean: 0.94, sketchy: 0.6, flop: 0 }[grade];
  }

  protected override nextHeight(): number {
    const T = this.tuning, { lift } = this.swing, most = 0.82 + 0.18 * this.timing;
    if (!this.lean && lift <= 0 && !this.send) return 0.3; // on to the hands
    const h = 1.6 + 3 * this.go * most + 0.4 * this.big;
    return clamp((lift < 0 ? h * 0.72 : h) * (this.send ? 1.45 : 1) + (this.send ? 0.7 : 0), T.lowHeight, T.maxHeight);
  }

  /** m/s the next move will leave with. Rolling the way you travel carries on down the floor; against it, only a leg swung through keeps you moving. */
  protected get nextSpeed(): number {
    const { gravity } = this.tuning, time = 2 * Math.sqrt((2 * this.nextHeight()) / gravity);
    if (this.send) return this.loading || this.picked || this.carryOn ? (Math.min(END + 4.5, Math.max(END + 2.2, this.x + this.travel * time)) - this.x) / time : 0;
    const v = this.freely;
    return this.lean || this.swing.lift > 0 ? Math.min(v, Math.max(0.1, (this.end - 1.2 - this.x) / time)) : v; // the pad is never flown over
  }

  /** The same, with all the room in the world. */
  protected get freely(): number {
    if (!this.lean && this.swing.lift <= 0) return this.loading || this.picked || this.carryOn ? 2.45 * (0.75 + 0.5 * this.go) : 0;
    const back = { gainer: 0.75, cork: 0.55, raiz: 0.6, side: 0.12, plain: 0.1 }[this.styleNow() ?? 'plain'];
    return this.travel * (this.lean >= 0 ? 1 : back * (this.facing > 0 ? 1 : 0.5));
  }

  protected override slide(): number {
    if (!(this.loading || this.picked || this.carryOn)) return this.over(9);
    const from = this.dive!, p = (this.bedPhase - from.p) / Math.max(0.05, 1 - from.p), held = from.vx * (0.25 + 0.75 * Math.exp(-7 * p));
    return held + (this.nextSpeed - held) * smooth((p - 0.55) / 0.45);
  }

  protected override launch(vOut: number, input: Controls): void {
    const { going } = this, off = this.send || !this.onward;
    this.carryOn = false;
    if (!going) return this.stick();
    const good = this.timing === 1 ? 0.2 : this.timing >= 0.8 ? 0.14 : 0.06;
    if (off) {
      const along = this.nextSpeed;
      super.launch(vOut, input);
      this.vx = along;
      this.letGo();
      this.following = '';
      this.go = clamp(this.go + good * 0.6, 0, 1);
      return;
    }
    if (this.timing < 0.45) this.perfects = 0;
    this.go = clamp(this.go + good, 0, 1);
    this.y -= vOut * (this.bedPhase - 1) * this.bedTime; // a clip knows where it is
    this.joints = this.place();
    this.phase = 'link';
    this.at = this.bedPhase * LINKS[this.link].off;
    this.sag = 0;
    this.rate = 0.9 + 0.2 * this.go;
    this.style = undefined;
    this.momentum = 0;
    // The thumb that let this one go is done; one still down goes on choosing.
    if (input.down) {
      this.fresh();
      this.startSwing(input.dx, input.dy);
    } else {
      this.loading = this.picked = false;
      this.startSwing(0);
    }
  }

  protected finish: Cheer | '' = '';

  protected stick(): void {
    this.phase = 'stand';
    this.at = this.sag = 0;
    this.momentum = 0;
    this.vy = this.vel[1];
    this.vx = this.vel[0];
    this.following = '';
    this.loading = this.picked = this.picking = false;
    this.events.push({ type: 'stick', moves: this.moves, clean: this.clean });
    this.finish = this.moves < 2 ? '' : !this.clean ? 'phew' : this.moves > 2 ? (['pump', 'sky', 'wave'] as const)[this.cheered++ % 3] : '';
    this.moves = this.go = 0;
  }

  protected override fall(force: number): Ragdoll {
    return new Ragdoll(this.joints, this.vx, this.vy, this.spinRate, this.x, this.y, STEP, force, undefined, true);
  }

  protected override getUp(): void {
    this.phase = 'stand';
    this.at = 0.6;
    this.finish = 'shake';
    this.sag = this.moves = this.go = this.vy = 0;
    this.settleHere();
  }
}
