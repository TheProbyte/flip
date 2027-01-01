import { lowest, mixPose, pose, POSES, reach, shapeOf, sockets, type Joints, type Pose, type Vec } from './body';
import { windUp, type Style } from './moves';
import { clamp, offUpright, STEP, Trampoline, type Controls } from './trampoline';
import { nameTrick, type TrickInput } from './tricks';
import type { Tuning } from './tuning';

/** m along to the face of the wall, and up to the top of it. */
export const WALL_X = 1.8;
export const WALL_H = 4.2;
/** Where the middle of the body is when it lies on the bed with its feet by the wall. */
const BY_WALL = WALL_X - 0.95;
const ON_TOP = WALL_X + 0.34;
const STANDING = 1.0;
/** As high as the middle has to get to step over on to the top. */
const OVER = WALL_H + 0.3;
const STRIDE = 1.6; // m climbed between one foot's step and its next
const CROUCH = 0.3; // s from letting go to leaving the top
/** What a run up the wall is for. '' comes straight back down. */
type Aim = '' | 'off' | 'top' | 'over';
/** How high the middle is when each leaves the wall, and m/s up by then. */
const LEAVES: Record<Aim, [y: number, v: number]> = { '': [WALL_H - 0.25, 4.2], off: [WALL_H - 0.7, 4.8], top: [OVER, 4.4], over: [WALL_H - 0.35, 5.6] };
const SAYS: Record<Aim, string> = { '': '', off: 'Flip off', top: 'Up on top', over: 'Flip on top' };

const TAU = Math.PI * 2;
const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const mix = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z });

const EASY = pose({ hip: 0.05, knee: 0.1, shoulder: 0.25, elbow: 0.3, spine: 0.02, look: 0.1, wide: 0.15 });

interface Foot { ankle: Vec; toe: Vec }
/** A sole flat on the wall, or `off` m away from it. */
const onWall = (y: number, off: number): Foot => ({ ankle: { x: WALL_X - 0.06 - off, y: y - 0.06 }, toe: { x: WALL_X - 0.02 - off * 0.8, y: y + 0.08 } });
const onTop = (x: number): Foot => ({ ankle: { x: x - 0.09, y: WALL_H + 0.07 }, toe: { x: x + 0.04, y: WALL_H + 0.02 } });

/**
 * The trampoline with a wall at the end of it. Here the back is home: whatever is thrown comes down on it by the wall, and
 * the bounce from there runs the feet up. Which way the thumb swipes is where that goes: away for a flip off the wall, up to
 * stand on top, toward the wall to flip on to the top, and with no swipe it drops back to the bed.
 */
export class Wall extends Trampoline {
  override readonly wall = true;
  at = 0; // s on the wall, or on the top
  private left: 'bed' | 'wall' | 'top' = 'bed'; // where this jump began
  private aimed: Aim = '';
  private onto = false; // this flip comes down on the top
  private grip = 0; // 0..1 how much the feet are held where they should be
  private feet: { L: Foot; R: Foot } | null = null;
  private from = { x: 0, angle: 0 }; // off the usual way up when it set off, and fading
  private speed = 0; // m/s it set off up the wall at
  private steps = [0, 0];
  private going = -1; // s since it was decided to leave the top
  private held2 = 0; // s the thumb has been down up there
  private swipedFor = 0;

  constructor(tuning: Tuning) {
    super(tuning);
    this.goHome();
  }

  override restart(): void {
    super.restart();
    this.at = this.grip = this.held2 = 0;
    this.going = -1;
    this.feet = null;
    this.left = 'bed';
    this.onto = false;
    this.goHome();
  }

  override take(from: Trampoline): void {
    super.take(from);
    this.at = this.grip = this.held2 = 0;
    this.going = -1;
    this.feet = null;
    this.left = 'bed';
    this.onto = false;
    if (this.phase === 'air' && !this.flipping && !this.flat && this.surface === 'feet' && this.timeToBed() > 0.75) this.goHome();
  }

  /** The wall is about to go: off it, or off the top of it, and back over the bed. */
  letGo(): void {
    const nothing: Controls = { down: false, dx: 0, dy: 0 };
    if (this.phase === 'wall') this.fly(Math.max(2.4, Math.min(5, this.vy)), nothing, 0);
    else if (this.phase === 'top') {
      this.angle = offUpright(this.angle);
      this.fly(3.4, nothing, 0);
      this.flat = '';
      this.meantFlat = false;
    }
    this.onto = false;
    this.feet = null;
    this.grip = 0;
  }

  /** Comes down on the back by the wall, unless told otherwise in the air. */
  private goHome(): void {
    this.flat = 'back';
    this.flatAsked = 0;
    this.meantFlat = Math.abs(this.momentum) < 0.5;
  }

  /** On its back, or on its way there. */
  private get home(): boolean {
    return this.phase === 'air' ? this.flat === 'back' && this.vy < 0 : this.phase === 'bed' && this.surface === 'back';
  }

  /** What the thumb has asked of the wall so far. */
  private get wish(): Aim {
    const { way, lift } = this.swing;
    return way < 0 ? 'off' : lift > 0 || (way > 0 && this.slant < -0.5) ? 'top' : way > 0 ? 'over' : '';
  }

  override get springs(): boolean {
    return this.left === 'bed';
  }

  /** Lying with the feet to the wall, so a bounce with a thumb in it runs up. */
  get byWall(): boolean {
    return this.surface === 'back' && this.faces > 0 && this.phase === 'bed';
  }

  protected override get above(): number {
    return this.left === 'bed' ? 0 : this.y - STANDING - (this.onto ? WALL_H : 0);
  }

  protected override get canChoose(): boolean {
    return this.phase === 'top' ? this.going < 0 : super.canChoose;
  }

  override get thrown(): string {
    return this.home || this.phase === 'wall' ? SAYS[this.phase === 'wall' ? this.aimed : this.wish] : super.thrown;
  }

  override get choices(): { names: string[]; now: number } | null {
    if (!this.home && this.phase !== 'wall') return super.choices;
    if (!this.loading || !this.wasDown) return null;
    return { names: ['', SAYS.off, '', SAYS.top, SAYS.over, ''], now: { '': -1, off: 1, top: 3, over: 4 }[this.phase === 'wall' ? this.aimed : this.wish] };
  }

  /** A second finger does nothing here. */
  protected override styleNow(): Style | undefined {
    this.sideways = false;
    return super.styleNow();
  }

  /** Lying here a swipe is for the wall, so it is chosen like a throw and waits for the lights. */
  protected override get stillTime(): boolean {
    return this.byWall ? this.bedPhase < this.tuning.sweetSpot - this.tuning.perfect : super.stillTime;
  }

  /** Nothing is thrown off the back: it stays flat and the wall does the rest. */
  protected override throwOf(flight: number): number {
    return this.surface === 'back' ? 0 : super.throwOf(flight);
  }

  protected override onBed(vOut: number, input: Controls): void {
    const { lean } = this;
    if (this.surface === 'back') this.lean = 0;
    super.onBed(vOut, input);
    this.lean = lean;
  }

  protected override place(): Joints {
    const j = super.place(), { feet, grip } = this;
    if (!feet || !grip) return j;
    const body = sockets(shapeOf(this.pose), this.x, this.y, this.angle, this.twist + this.turned, this.axis);
    for (const side of ['L', 'R'] as const) {
      const ankle = j[`ankle${side}`], to = mix(ankle, feet[side].ankle, grip), toe = mix(j[`toe${side}`], feet[side].toe, grip);
      const leg = reach(body[side].hip, j[`knee${side}`], ankle, [to.x, to.y, to.z ?? 0], body, true, 0.3);
      j[`knee${side}`] = leg.middle;
      j[`ankle${side}`] = leg.end;
      j[`toe${side}`] = { x: toe.x + leg.end.x - to.x, y: toe.y + leg.end.y - to.y, z: toe.z };
    }
    return j;
  }

  protected override nameOf(did: TrickInput): string {
    const { left } = this, flips = Math.floor((did.quarters + 1) / 4), h = did.twists.reduce((a, b) => a + b, 0), home = did.to === 'back';
    if (did.to === 'seat' || did.to === 'front' || (left === 'bed' && !flips)) return did.from === 'back' && home ? '' : nameTrick(did);
    const turn = h ? ` ${h * 180}` : '';
    if (!flips) return left === 'top' ? (home ? `Drop in${turn}` : '') : turn && `Wall${turn}`;
    // Landing on the back is how it goes here, so only the feet are worth a word.
    const plain = nameTrick({ ...did, from: 'feet', to: 'feet', quarters: flips * 4 }), end = home || left === 'bed' ? '' : ' to feet';
    if (left !== 'wall' || !plain) return plain + end;
    const own = plain === 'Back tuck' ? 'flip' : plain === 'Coca-Cola' ? plain : plain.replace(/^Back (?!out)/, '').replace(/^./, (c) => c.toLowerCase());
    return `Wall ${own}${end}`;
  }

  protected override stepGround(input: Controls, pressed: boolean, letGo: boolean): void {
    this.at += STEP;
    this.airTime = 0;
    for (const k of ['tilt', 'turned', 'onPath'] as const) this[k] *= Math.exp(-16 * STEP);
    this.onPathVel = this.tiltVel = this.turnedVel = 0;
    this.taps = input.taps ?? 0;
    if (pressed) this.fresh();
    if (this.phase === 'wall') this.stepWall(input, letGo);
    else this.stepTop(input, letGo);
  }

  private fresh(x = 0, y = 0): void {
    this.loading = true;
    this.kept = this.released = this.swingHeld = this.picked = this.picking = false;
    this.timing = 0;
    this.dxRef = this.dyRef = this.swipedFor = this.held2 = 0;
    this.startSwing(x, y);
  }

  // The wall

  /** How far up it is, 0 lying by the wall and 1 over the top. */
  private get up(): number {
    return clamp((this.y - 0.3) / (OVER - 0.3), 0, 1);
  }

  /** Where the body goes for how high it is: lying back from the wall at first, and upright by the top. */
  private way(): { x: number; angle: number } {
    const u = this.up;
    return { x: BY_WALL + 0.2 * smooth(u / 0.6) + 0.12 * smooth((u - 0.7) / 0.3), angle: (-Math.PI / 2) * (1 - smooth(u) * 0.84) };
  }

  /** Each foot is held against the wall while the body goes by, then steps up past the other one. */
  private walk(): void {
    const feet = [0, 1].map((k) => {
      const c = (this.y - 0.3) / STRIDE + 0.25 + k * 0.5, i = Math.floor(c), f = c - i;
      const meets = (n: number) => { // where the foot goes down for its step number `n`
        const y = 0.3 + (n - 0.25 - k * 0.5) * STRIDE;
        return clamp(y + 0.72 - 0.34 * clamp(y / OVER, 0, 1), 0.3, WALL_H - 0.12);
      };
      if (i !== this.steps[k]) {
        this.steps[k] = i;
        this.events.push({ type: 'step' });
      }
      const s = smooth((f - 0.5) * 2);
      return onWall(meets(i) + (meets(i + 1) - meets(i)) * s, 0.22 * 4 * s * (1 - s));
    });
    this.feet = { L: feet[0], R: feet[1] };
  }

  private climb(aim: Aim): void {
    this.phase = 'wall';
    this.aimed = aim;
    this.at = this.grip = 0;
    this.surface = 'feet';
    this.momentum = this.sag = 0;
    this.flat = '';
    this.meantFlat = this.dropping = false;
    this.cheer = '';
    this.speed = clamp(this.vy * 1.1, 7.4, 11);
    const way = this.way();
    this.from = { x: this.x - way.x, angle: offUpright(this.angle - way.angle) };
    this.angle = way.angle + this.from.angle;
    this.steps = [0, 1].map((k) => Math.floor((this.y - 0.3) / STRIDE + 0.25 + k * 0.5));
  }

  private stepWall(input: Controls, letGo: boolean): void {
    const was = { x: this.x, angle: this.angle };
    if (!this.aimed && this.loading && (input.down || letGo) && this.trackSwing(input.dx, input.dy)) {
      if (this.wish) {
        this.aimed = this.wish;
        this.events.push({ type: 'pick', name: this.thrown, early: false });
      } else this.startSwing(input.dx, input.dy);
    }
    if (letGo) this.loading = false;
    // A sprint: quick off the bed, and only a little slower by the top.
    const [leave, v] = LEAVES[this.aimed], gone = clamp((this.y - 0.3) / (leave - 0.3), 0, 1);
    this.vy += (this.speed + (v - this.speed) * gone - this.vy) * (1 - Math.exp(-24 * STEP));
    this.y += this.vy * STEP;
    const way = this.way(), fade = Math.exp(-9 * this.at);
    this.x = way.x + this.from.x * fade;
    this.angle = way.angle + this.from.angle * fade;
    this.vx = (this.x - was.x) / STEP;
    this.angVel = (this.angle - was.angle) / STEP;
    this.grip = smooth(this.at / 0.09);
    this.walk();
    const s = Math.sin(((this.y - 0.3) / STRIDE) * TAU);
    this.shapeTo(pose({ hip: 1.05 - 0.55 * this.up, knee: 0.9, shoulder: 0.9 + 0.5 * (1 - this.up), elbow: 1.1, spine: 0.3 - 0.15 * this.up, swing: 0.95 * s, look: -0.1, wide: 0.15 }), 20);
    this.twistVel = 0;
    this.joints = this.place();
    if (this.y < leave) return;
    if (this.aimed === 'top') this.overTop();
    else this.shove(input);
  }

  /** Off the wall with both feet. */
  private shove(input: Controls): void {
    const { aimed } = this, more = 0.14 * (this.speed - 7.4) + 0.9 * (this.timing - 0.4);
    this.events.push({ type: 'off', from: 'wall', good: true });
    this.slant = 0;
    this.left = 'wall';
    this.onto = aimed === 'over';
    this.fly(aimed === 'over' ? 5.5 : aimed ? 4.4 + more : 2.2 + more, input, aimed ? (aimed === 'off' ? -1 : 1) : 0);
    this.vx = this.onto ? 0 : aimed ? -1.5 : -0.9;
    if (this.onto) this.comeRound();
  }

  /** Just enough to come round on to the top once by itself. A tuck gets there sooner, or twice. */
  private comeRound(): void {
    this.momentum = ((TAU - this.angle) / this.timeToBed()) * 0.8;
  }

  /** Into the air from the wall or the top, at `v` m/s up. */
  private fly(v: number, input: Controls, lean: number): void {
    const { angle, x } = this, cheer = this.line;
    this.surface = 'feet';
    this.landing = { grade: 'clean', flips: 0 };
    this.lean = lean;
    this.bedPhase = 1;
    super.launch(v, input);
    this.line = cheer;
    this.cheer = '';
    this.angle = angle;
    this.x = x;
    if (input.down) this.toTuck(input); // still down: it goes on to tuck
    else this.loading = false;
    this.touch.air = false;
    this.touch.idle = !lean; // but there is nothing to tuck on the way back down
    if (this.style === 'cork' && lean > 0) this.flat = ''; // a B-twist comes round on to the feet
    else if (!this.onto) this.goHome();
  }

  // The top

  private overTop(name = 'Wall walk'): void {
    this.phase = 'top';
    this.at = this.held2 = 0;
    this.going = -1;
    this.loading = this.picked = this.onto = false;
    this.line += 1;
    this.events.push({ type: 'touch', speed: name === 'Wall walk' ? 2.5 : 6 }, { type: 'link', name });
  }

  /** Down on the top, out of a flip. */
  private landTop(): void {
    const { did } = this.describe('feet', 'feet');
    this.angVel = this.spinRate * 0.3;
    this.angle = offUpright(this.angle);
    const square = Math.round(this.twist / TAU) * TAU;
    this.turned += this.twist - square;
    this.twist = square;
    this.twistVel = this.momentum = 0;
    this.flat = '';
    this.overTop(`${nameTrick({ ...did, quarters: Math.max(4, Math.round(did.quarters / 4) * 4) })} to top`);
    this.at = 1; // both feet are there already
    this.grip = 0;
  }

  private stepTop(input: Controls, letGo: boolean): void {
    if (this.going < 0) {
      if (this.loading) this.held2 += STEP;
      if (this.loading && (input.down || letGo)) {
        const swiped = this.trackSwing(input.dx, input.dy);
        if (this.swing.way) this.swipedFor += STEP;
        if (letGo || (swiped && this.swing.way && (this.swipedFor > 0.12 || Math.abs(this.pace) < 120))) this.going = 0;
        if (this.going === 0) {
          this.picked = true;
          if (this.swing.way) this.events.push({ type: 'pick', name: this.thrown, early: false });
          this.events.push({ type: 'off', from: 'top', good: true });
        }
      }
    } else {
      this.going += STEP;
      if (input.down && this.swing.way) this.trackSwing(input.dx, input.dy); // a swipe may finish
    }
    const p = clamp(this.going / CROUCH, 0, 1), back = this.lean <= 0, breath = Math.sin(this.at * 1.9) * 0.03;
    const sink = this.going >= 0 ? Math.sin(Math.PI * p) ** 2 : this.loading ? 0.75 * smooth(this.held2 / 0.2) : 0;
    const wound = (): Pose => (this.lean ? windUp(this.styleNow(), back, sink, clamp(p * 2 - 1, 0, 1)) : mixPose(p > 0.5 ? POSES.setBack : POSES.ready, POSES.crouch, sink * 0.8));
    const stand = { ...EASY, spine: EASY.spine + breath, shoulder: EASY.shoulder - breath };
    this.shapeTo(this.going >= 0 ? wound() : mixPose(stand, POSES.crouch, sink * 0.7), this.going >= 0 ? 20 : this.at < 0.4 ? 9 : 12);
    // Both feet step over one after the other, and the body comes up over them.
    const first = smooth(this.at / 0.16), second = smooth((this.at - 0.1) / 0.2);
    const step = (s: number, x: number, y: number): Foot => {
      const a = onWall(y, 0.1), b = onTop(x), lift = 0.2 * 4 * s * (1 - s);
      return { ankle: { x: a.ankle.x + (b.ankle.x - a.ankle.x) * s, y: a.ankle.y + (b.ankle.y - a.ankle.y) * s + lift }, toe: { x: a.toe.x + (b.toe.x - a.toe.x) * s, y: a.toe.y + (b.toe.y - a.toe.y) * s + lift } };
    };
    this.feet = { L: step(first, WALL_X + 0.36, WALL_H - 0.1), R: step(second, WALL_X + 0.46, WALL_H - 0.4) };
    const lift = this.going >= 0 ? smooth((p - 0.5) * 2) : 0;
    this.grip = Math.min(1, this.grip + STEP / 0.07);
    const high = WALL_H + STANDING + 0.02 - 0.24 * sink * (1 - lift) + 0.05 * lift, k = this.going >= 0 ? 24 : 11;
    const pull = (now: number, v: number, to: number, w: number) => v + ((to - now) * w * w - 2 * w * v) * STEP;
    this.vx = pull(this.x, this.vx, ON_TOP, 9);
    this.vy = pull(this.y, this.vy, high, k);
    this.angVel = pull(this.angle, this.angVel, 0, 10);
    this.x += this.vx * STEP;
    this.y += this.vy * STEP;
    this.angle += this.angVel * STEP;
    this.joints = this.place();
    if (this.going >= CROUCH) this.hop(input);
  }

  private hop(input: Controls): void {
    const { lift } = this.swing, { gravity } = this.tuning, lean = this.dropping ? 0 : this.lean;
    const more = lift > 0 ? 0.9 : lift < 0 ? 0.25 : 0.5 + 0.5 * clamp(this.held2 / 0.5, 0, 1) + (lean ? 0.35 + 0.5 * this.big : 0);
    this.left = 'top';
    this.timing = 0.8;
    this.dropping = false;
    this.feet = null;
    this.fly(Math.sqrt(2 * gravity * more), input, lean);
    this.vx = -2.3;
  }

  // The air

  protected override launch(vOut: number, input: Controls): void {
    const climbs = this.byWall && this.swing.lift >= 0 && this.timing > 0, aim = this.wish;
    if (this.surface === 'back') {
      this.lean = 0;
      this.dropping = false;
    }
    this.left = 'bed';
    this.onto = false;
    super.launch(vOut, input);
    if (climbs) {
      if (this.loading && aim) this.picked = false;
      return this.climb(aim);
    }
    this.vx = 0;
    if (this.surface !== 'front') this.goHome();
  }

  protected override nextHeight(): number {
    return this.left === 'bed' || this.phase === 'bed' ? super.nextHeight() : this.jumpHeight;
  }

  /** Up for the back, which it is for already, and down for the feet. */
  protected override goFlat(input: Controls, toBed: number): boolean {
    if (this.onto) return false;
    const to = input.dy < 0 ? 'back' : '';
    if (this.flat !== to) return super.goFlat({ ...input, dy: -Math.abs(input.dy) }, toBed);
    return false;
  }

  /** With the flip done, or none to do, the thumb is free for the wall from the top of the jump. */
  protected override get loadTime(): number {
    const round = Math.abs(this.angle - this.startAngle) > 4.5 && super.timeToBed() < 0.9;
    return this.home && (!this.flipping || round) ? 9 : super.loadTime;
  }

  /** On the way down a swipe down is for the feet. */
  protected override pick(input: Controls, letGo: boolean, toBed: number): void {
    super.pick(input, letGo, toBed);
    if (!this.home || this.onto || this.swing.lift >= 0 || this.swing.way || toBed < 0.2) return;
    this.touch.air = true;
    this.touch.age = 0;
    this.loading = false;
    super.goFlat({ down: false, dx: 0, dy: -60 }, toBed);
    this.touch.air = false;
    this.startSwing(0);
  }

  /** Always with the feet to the wall. */
  protected override get flatTurn(): number {
    return this.flat ? -Math.PI / 2 : 0;
  }

  /** Once thrown backwards it goes round, and does not just lie back. */
  protected override get least(): number {
    return this.momentum < 0 ? 1 : 0;
  }

  /** By the wall every twist ends facing it. */
  protected override settleTwist(): void {
    if (!this.flat && !this.onto) return super.settleTwist();
    const to = this.twist + this.twistVel * 0.1, aim = Math.sign(to) * Math.round(Math.abs(to) / TAU + 0.12) * TAU; // on round, rather than back
    this.twistVel += (clamp((aim - this.twist) * 130, -150, 150) - this.twistVel * 21) * STEP;
  }

  protected override timeToBed(): number {
    if (!this.onto) return super.timeToBed();
    const g = this.tuning.gravity, over = this.y - WALL_H - STANDING;
    return Math.max(0, this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 2 * g * over))) / g;
  }

  protected override steerRange(): [lo: number, hi: number] {
    return this.onto ? [0.2, 2.6] : super.steerRange();
  }

  protected override stepAir(input: Controls, pressed: boolean, letGo: boolean): void {
    // On to the top it always opens up in time.
    const ready = this.onto && this.vy < 0 && this.timeToBed() < 0.3;
    super.stepAir(ready ? { ...input, down: false } : input, pressed && !ready, letGo && !ready);
    if (this.phase !== 'air') return void (this.grip = 0);
    if (this.onto) this.offBy = 0;
    else if (this.left === 'wall' && !this.aimed && this.momentum > 0.5) { // a swipe that came just too late to be chosen: it still goes over
      [this.aimed, this.onto, this.flat, this.meantFlat] = ['over', true, '', false];
      this.vy = Math.max(this.vy, 5.2);
      this.comeRound();
    }
    if (this.grip) { // the feet let go of where they were
      this.grip *= Math.exp(-22 * STEP);
      if (this.grip < 0.01) [this.grip, this.feet] = [0, null];
    }
    const low = lowest(this.joints);
    if (this.onto && this.vy < 0 && low <= WALL_H && this.x > WALL_X) return this.landTop();
    // Over to the wall for a landing that can use it, and clear of it for the rest. Over the top once the legs are.
    const to = this.onto ? (low > WALL_H - 0.1 || this.x > WALL_X - 0.1 ? ON_TOP : 1.05) : this.flat ? BY_WALL : -0.1, w = this.onto ? 6 : this.left === 'bed' ? 2.6 : 2.3;
    this.vx += ((to - this.x) * w * w - 2 * w * this.vx) * STEP;
    // Nothing goes through the wall.
    let far = 0;
    for (const p of Object.values(this.joints)) if (p.y < WALL_H - (this.onto ? 0.12 : 0)) far = Math.max(far, p.x - (WALL_X - 0.05));
    if (far > 0 && this.grip < 0.3) {
      const by = Math.min(far, 3 * STEP);
      this.x -= by;
      this.vx = Math.min(this.vx, 0);
      this.joints = this.place();
    }
  }
}
