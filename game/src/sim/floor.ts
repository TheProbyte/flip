import { JOINTS, lowest, mixPose, pose, type JointName, type Pose } from './body';
import { along, type Frames } from './moves';
import { Ragdoll } from './ragdoll';
import { clamp, COUNT, offUpright, STEP, TAU, Trampoline, type Controls } from './trampoline';
import type { Tuning } from './tuning';

/** s of run-up from standing. */
const RUN = 1.5;
/** m covered by a left and a right step. */
const STRIDE = 2.1;

/** The floor plays by the trampoline's numbers, but for how springy it is. */
export const floorTuning = (t: Tuning): Tuning => ({
  ...t, spin: t.spin * 1.25, bedTime: t.bedTime * 0.62, perfect: t.perfect * 1.5, minHeight: 1, startHeight: 1.6, flipHeight: 1.6, lowHeight: 1.5, maxHeight: 3.9,
});

/** The hands go down here and come up there, as shares of the move. */
interface Link { name: string; time: number; hands: [down: number, up: number]; hop: [before: number, after: number]; frames: Frames; twists: boolean }
const LINKS: Record<'roundoff' | 'handspring', Link> = {
  // A long lunge off the run: the front leg stays under the hips while the back one kicks over. Hands down sideways, feet
  // together over the top, then the legs whip down behind.
  roundoff: {
    name: 'Roundoff', time: 0.98, hands: [0.32, 0.56], hop: [0.03, 0.26], twists: true,
    frames: [
      [0, pose({ hip: 0.2, knee: 0.4, shoulder: 2.95, elbow: 0.1, spine: 0.04, split: 0.3, look: 0.1, kick: -0.1, point: 0.4 })],
      [0.14, pose({ hip: 0.22, knee: 0.3, shoulder: 2.9, elbow: 0.08, spine: 0.2, split: 0.72, look: 0.05, kick: -0.24, point: 0.6 })],
      [0.24, pose({ hip: 0.26, knee: 0.24, shoulder: 2.85, elbow: 0.06, spine: 0.26, split: 1.22, look: -0.1, kick: -0.2, point: 0.8 })],
      [0.34, pose({ hip: 0.16, knee: 0.1, shoulder: 3.0, elbow: 0.05, spine: 0.14, split: 1.2, look: -0.25, kick: -0.04, point: 1, apart: 0.15, wide: 0.12 })],
      [0.46, pose({ hip: 0, knee: 0.04, shoulder: 3.1, elbow: 0.04, spine: 0, split: 0.42, look: -0.25, point: 1, apart: 0.28, wide: 0.12 })],
      [0.56, pose({ hip: 0.08, knee: 0.04, shoulder: 3.1, elbow: 0.05, spine: 0.02, split: 0.04, look: -0.15, point: 1 })],
      [0.7, pose({ hip: 0.95, knee: 0.08, shoulder: 2.75, elbow: 0.08, spine: 0.36, look: 0.1, point: 0.9 })],
      [0.84, pose({ hip: 0.92, knee: 0.18, shoulder: 2.35, elbow: 0.1, spine: 0.32, look: 0.2, point: 0.5 })],
      [1, pose({ hip: 0.34, knee: 0.42, shoulder: 2.1, elbow: 0.15, spine: 0.14, look: 0.2, point: 0.05 })],
    ],
  },
  // Sit, throw the arms over, reach back long for the floor, and snap the legs down.
  handspring: {
    name: 'Handspring', time: 0.92, hands: [0.42, 0.6], hop: [0.42, 0.26], twists: false,
    frames: [
      [0, pose({ hip: 0.62, knee: 0.85, shoulder: 1.6, elbow: 0.1, spine: 0.06, look: 0 })],
      [0.12, pose({ hip: 0.12, knee: 0.42, shoulder: 2.8, elbow: 0.08, spine: -0.14, look: -0.3, point: 0.6 })],
      [0.26, pose({ hip: -0.3, knee: 0.22, shoulder: 3.3, elbow: 0.06, spine: -0.34, look: -0.5, point: 1 })],
      [0.42, pose({ hip: -0.34, knee: 0.42, shoulder: 3.3, elbow: 0.06, spine: -0.34, look: -0.5, point: 1 })],
      [0.54, pose({ hip: -0.14, knee: 0.18, shoulder: 3.2, elbow: 0.05, spine: -0.12, look: -0.35, point: 1 })],
      [0.7, pose({ hip: 0.86, knee: 0.08, shoulder: 2.75, elbow: 0.08, spine: 0.34, look: 0.1, point: 0.9 })],
      [0.84, pose({ hip: 0.9, knee: 0.18, shoulder: 2.35, elbow: 0.1, spine: 0.32, look: 0.2, point: 0.5 })],
      [1, pose({ hip: 0.34, knee: 0.42, shoulder: 2.1, elbow: 0.15, spine: 0.14, look: 0.2, point: 0.05 })],
    ],
  },
};
/** Landed it: arms high, then at ease. */
const SALUTE = pose({ hip: 0.02, knee: 0.06, shoulder: 2.75, elbow: 0.08, spine: -0.08, look: -0.05, wide: 0.55 });
const EASE = pose({ hip: 0.05, knee: 0.09, shoulder: 0.2, elbow: 0.25, spine: 0.02, look: 0.05, wide: 0.15 });
/** How far over a move on the hands is: under way within a few hundredths, quickest through the middle, still turning as it lands. */
const turnedBy = (u: number) => 0.5 * ((u - 0.05 * (1 - Math.exp(-u / 0.05))) / 0.95) + 0.5 * smooth(u);
const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

/**
 * A spring floor to tumble along. Everything travels to the right. Off a run or out of a trick, letting go with no swipe is
 * a roundoff or a handspring, which build up speed. A swipe is a flip, exactly as on the trampoline, and speed makes it higher.
 * With no thumb down at all she stands it up, and the pass is over.
 */
export class Floor extends Trampoline {
  override readonly hard = true;
  /** 0..1 how much speed the pass has built up. */
  go = 0;
  /** Moves so far in this pass. */
  moves = 0;
  private at = 0; // s into standing, running or a move on the hands
  private ground = 0; // m run, for the legs
  private carryOn = false; // tapped: keep going, though no thumb is down now
  private link: Link = LINKS.roundoff;
  private from = { pose: { ...EASE }, angle: 0, twist: 0, x: 0 }; // where a move on the hands set off
  private planted: { joint: JointName; x: number } | null = null;
  private rolling = 0; // m/s along, during a move on the hands
  private clean = true;
  private turnTo = 0;

  constructor(tuning: Tuning) {
    super(tuning);
    this.home();
  }

  /** Standing at the start. */
  private home(): void {
    this.phase = 'stand';
    this.at = 9;
    this.pose = { ...EASE };
    this.vy = this.vx = this.sag = 0;
    this.stand();
  }

  override restart(): void {
    super.restart();
    this.x = this.go = this.moves = 0;
    this.home();
  }

  /** Feet on the floor, whatever shape the body is in. */
  private stand(lift = 0, loose = 0): void {
    this.y = 0;
    const j = this.place();
    let low = lowest(j);
    if (loose) { // between hands and feet no single point decides, so the change from one to the other is never sudden
      let sum = 0;
      for (const k of JOINTS) sum += Math.exp((low - j[k].y) * 9);
      low -= (loose * (Math.log(sum) - 0.7)) / 9;
    }
    this.y = lift - low;
    this.joints = this.place();
  }

  /** m/s along the floor. */
  private get travel(): number {
    return 1.3 + 1.7 * this.go;
  }

  /** s until this move meets the floor again. */
  private get left(): number {
    return this.phase === 'run' ? RUN - this.at : this.phase === 'link' ? this.link.time - this.at : 9;
  }

  override get countdown(): number {
    if (this.phase !== 'run' && this.phase !== 'link') return super.countdown;
    return Math.max(0, 1 - (this.left + this.timeOnBed(4) * this.tuning.sweetSpot) / COUNT);
  }

  /** The way she will face once a roundoff, or turning round to run, is done. */
  protected override get facing(): number {
    if (this.phase === 'link') return Math.cos(this.from.twist + (this.link.twists ? Math.PI : 0)) >= 0 ? 1 : -1;
    return this.phase === 'run' ? 1 : super.facing;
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
    this.at += STEP;
    this.airTime = 0;
    if (this.phase === 'stand') return this.stepStand(pressed);
    this.choose(input, pressed, letGo);
    if (this.phase === 'run') this.stepRun(input);
    else this.stepLink(input);
  }

  private stepStand(pressed: boolean): void {
    this.vx *= Math.exp(-7 * STEP);
    this.x += this.vx * STEP;
    this.angVel += (-this.angle * 180 - this.angVel * 24) * STEP;
    this.angle += this.angVel * STEP;
    this.settleTwist();
    this.twist += this.twistVel * STEP;
    this.unwind();
    const breath = Math.sin(this.at * 1.9) * 0.03, held = this.at < 1.1;
    this.shapeTo(held ? SALUTE : { ...EASE, spine: EASE.spine + breath, shoulder: EASE.shoulder - breath }, held ? 11 : 6);
    this.stand();
    if (!pressed) return;
    this.phase = 'run';
    this.at = this.ground = this.moves = this.perfects = 0;
    this.go = 0.25;
    this.clean = this.carryOn = true;
    this.turnTo = Math.ceil(this.twist / TAU - 0.25) * TAU; // round to face down the floor
    this.angle = offUpright(this.angle);
    this.fresh();
    this.events.push({ type: 'go' });
  }

  /** A thumb that has just gone down starts choosing from nothing. */
  private fresh(): void {
    this.loading = true;
    this.kept = this.released = this.swingHeld = false;
    this.timing = 0;
    this.dxRef = this.dyRef = 0;
    this.touch = { age: 0, second: false, twisted: false, idle: false, twist: this.twist };
    this.startSwing(0);
  }

  /** What was left of a lean, a turn or a path of its own eases out. */
  private unwind(): void {
    for (const k of ['tilt', 'turned', 'onPath'] as const) this[k] *= Math.exp(-20 * STEP);
    this.onPathVel = this.tiltVel = this.turnedVel = 0;
  }

  /** Swiping during the run or a move on the hands chooses what comes next. Letting go near the lights times it. */
  private choose(input: Controls, pressed: boolean, letGo: boolean): void {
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

  private stepRun(input: Controls): void {
    const v = (0.4 + 3.9 * smooth(this.at / 0.9)) * (1 - 0.12 * smooth((this.at - RUN + 0.3) / 0.3));
    this.vx = v;
    this.x += v * STEP;
    this.ground += v * STEP;
    this.twist += (this.turnTo - this.twist) * (1 - Math.exp(-11 * STEP));
    this.unwind();
    const lean = 0.17 * smooth(this.at / 0.35) * (1 - smooth((this.at - RUN + 0.25) / 0.25));
    this.angVel += ((lean - this.angle) * 200 - this.angVel * 26) * STEP;
    this.angle += this.angVel * STEP;
    const stride = (this.ground / STRIDE) * TAU, s = Math.sin(stride), c = Math.cos(stride), much = clamp(v / 3.4, 0.25, 1);
    // Knees drive through bent and reach out long; elbows bent, arms against the legs.
    const run = pose({ hip: 0.24, knee: 0.86 * much, split: 0.72 * much * s, kick: -0.74 * much * c, shoulder: 0.05, elbow: 1.45, spine: 0.12, swing: -0.45 * much * s, look: 0, point: 0.45 });
    // The last step gathers: arms up for whatever comes next.
    const last = smooth((this.at - RUN + 0.26) / 0.26);
    const set = this.picked && this.lean ? this.setFor() : LINKS.roundoff.frames[0][1];
    this.shapeTo(mixPose(run, set, last), 15);
    this.stand(0.055 * much * s * s * (1 - last) + 0.1 * Math.sin(Math.PI * last) * (last < 1 ? 1 : 0));
    if (this.at >= RUN) this.meet(input, 3.2);
  }

  /** Feet on the floor again, ready for the next one. */
  private meet(input: Controls, speed: number): void {
    this.events.push({ type: 'touch', speed });
    this.vIn = this.vDip = speed;
    this.landing = { grade: 'clean', flips: 0 };
    this.surface = 'feet';
    this.angle = offUpright(this.angle);
    if (this.picked) {
      this.loading = true;
      this.setLean((this.swing.way || this.swing.lead) * this.swing.size);
    } else if (this.loading && input.down) this.trackSwing(input.dx, input.dy);
    this.toBed();
  }

  protected override toBed(): void {
    super.toBed();
    this.planted = null;
    this.vOut = this.vIn;
  }

  private stepLink(input: Controls): void {
    const { link, from } = this, u = clamp(this.at / link.time, 0, 1), [down, up] = link.hands;
    // Always over to the right, quickest through the middle.
    this.angle = from.angle + (TAU - from.angle) * turnedBy(u);
    this.angVel = ((TAU - from.angle) * (turnedBy(u + 0.01) - turnedBy(u)) * 100) / link.time;
    this.twist = from.twist + (link.twists ? Math.PI * smooth((u - 0.25) / 0.42) : 0);
    this.unwind();
    const move = along(link.frames, u), set = this.picked && this.lean ? smooth((u - 0.8) / 0.2) : 0; // coming down for the throw that was chosen
    this.shapeTo(mixPose(from.pose, set ? mixPose(move, this.setFor(), set) : move, smooth(u / 0.1)), 24);
    const flown = u < down ? Math.sin((Math.PI * u) / down) : u > up ? Math.sin((Math.PI * (u - up)) / (1 - up)) : 0;
    const hop = flown * link.hop[u < down ? 0 : 1];
    const x = this.x;
    this.rolling += (this.vx - this.rolling) * (1 - Math.exp(-13 * STEP));
    this.x += this.rolling * STEP;
    this.stand(hop, link.hop[u < down ? 0 : 1] > 0.1 ? smooth(flown * 1.6) : 0);
    // Hands that are down stay where they are.
    if (u >= down && u <= up) {
      if (!this.planted) {
        const joint = this.joints.handL.y < this.joints.handR.y ? 'handL' : 'handR';
        this.planted = { joint, x: this.joints[joint].x };
        this.events.push({ type: 'slam', force: 0.12 });
      }
      this.x += (this.planted.x - this.joints[this.planted.joint].x) * 0.9;
      this.stand(hop);
      this.rolling += ((this.x - x) / STEP - this.rolling) * 0.15;
    } else this.planted = null;
    if (this.at < link.time) return;
    this.angle -= TAU;
    this.moves++;
    this.events.push({ type: 'link', name: link.name });
    this.meet(input, 3.6);
  }

  protected override touchDown(input: Controls): void {
    const was = this.go;
    super.touchDown(input);
    this.moves++;
    const { grade } = this.landing;
    this.clean &&= grade !== 'sketchy' && grade !== 'flop';
    this.go = was * { stomped: 0.92, clean: 0.82, sketchy: 0.55, flop: 0 }[grade];
  }

  protected override nextHeight(): number {
    const T = this.tuning, { lift } = this.swing, most = 0.82 + 0.18 * this.timing;
    if (!this.lean && lift <= 0) return 0.3; // on to the hands
    const h = (lift > 0 && !this.lean ? 1.5 : 1.6) + 1.95 * this.go * most + 0.35 * this.big;
    return clamp(lift < 0 ? h * 0.72 : h, T.lowHeight, T.maxHeight);
  }

  /** m/s the next move will leave with. Rolling the way you travel carries on down the floor; against it, only a leg swung through keeps you moving. */
  private get nextSpeed(): number {
    if (!this.lean && this.swing.lift <= 0) return this.loading || this.picked || this.carryOn ? 2.45 * (0.75 + 0.5 * this.go) : 0;
    const back = { gainer: 0.75, cork: 0.55, raiz: 0.6, side: 0.12, plain: 0.1 }[this.styleNow() ?? 'plain'];
    return this.travel * (this.lean >= 0 ? 1 : back * (this.facing > 0 ? 1 : 0.5));
  }

  protected override slide(): number {
    const p = this.bedPhase, held = this.vx * (0.25 + 0.75 * Math.exp(-9 * p));
    return held + (this.nextSpeed - held) * smooth((p - 0.65) / 0.35);
  }

  protected override launch(vOut: number, input: Controls): void {
    const going = this.loading || this.picked || this.carryOn;
    this.carryOn = false;
    if (!going) return this.stick();
    const good = this.timing === 1 ? 0.2 : this.timing >= 0.8 ? 0.14 : 0.06;
    if (this.lean || this.swing.lift > 0) {
      const along = this.nextSpeed;
      super.launch(vOut, input);
      this.vx = along;
      this.go = clamp(this.go + good * 0.5, 0, 1);
      return;
    }
    if (this.timing < 0.45) this.perfects = 0;
    this.go = clamp(this.go + good, 0, 1);
    this.link = this.facing > 0 ? LINKS.roundoff : LINKS.handspring;
    this.phase = 'link';
    this.at = 0;
    this.sag = 0;
    this.from = { pose: { ...this.pose }, angle: this.angle, twist: this.twist, x: this.x };
    this.vx = this.rolling = this.nextSpeed;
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

  private stick(): void {
    this.phase = 'stand';
    this.at = this.sag = 0;
    this.momentum = 0;
    this.vx = 0;
    this.loading = this.picked = this.picking = false;
    this.events.push({ type: 'stick', moves: this.moves, clean: this.clean });
    this.moves = this.go = 0;
  }

  protected override fall(force: number): Ragdoll {
    return new Ragdoll(this.joints, this.vx, this.vy, this.spinRate, this.x, this.y, STEP, force, undefined, true);
  }

  protected override getUp(): void {
    this.phase = 'stand';
    this.at = 2;
    this.sag = this.moves = this.go = 0;
    this.stand();
  }
}
