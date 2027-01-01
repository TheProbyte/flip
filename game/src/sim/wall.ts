import { mixPose, pose, POSES, reach, shapeOf, sockets, type Joints, type Pose, type Vec } from './body';
import { clamp, offUpright, STEP, Trampoline, type Controls } from './trampoline';
import { windUp } from './moves';
import { nameTrick, type TrickInput } from './tricks';

/** m along to the face of the wall, and up to the top of it. */
export const WALL_X = 1.8;
export const WALL_H = 3;
/** Where the middle of the body is when it lies on the bed with its feet by the wall. */
const BY_WALL = WALL_X - 0.95;
const STANDING = 1.0;
/** As high as the middle has to get to step over on to the top. */
const OVER = WALL_H + 0.3;
const STRIDE = 1.5; // m climbed between one foot's step and its next
const CLIMB = 0.6; // share of its weight the legs leave it with on the way up
const HANG = 0.75; // s it can wait near the top for a thumb that is still down
const CROUCH = 0.34; // s from letting go to leaving the top

const TAU = Math.PI * 2;
const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const mix = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z });

const EASY = pose({ hip: 0.05, knee: 0.1, shoulder: 0.25, elbow: 0.3, spine: 0.02, look: 0.1, wide: 0.15 });

interface Foot { ankle: Vec; toe: Vec }
/** A sole flat on the wall, or `off` m away from it. */
const onWall = (y: number, off: number): Foot => ({ ankle: { x: WALL_X - 0.06 - off, y: y - 0.06 }, toe: { x: WALL_X - 0.02 - off * 0.8, y: y + 0.08 } });
const onTop = (x: number): Foot => ({ ankle: { x: x - 0.09, y: WALL_H + 0.07 }, toe: { x: x + 0.04, y: WALL_H + 0.02 } });

/**
 * The trampoline with a wall at the end of it. Land on your back by the wall and the bounce runs your feet up it.
 * Swipe away from it on the way for a flip off it, or go over on to the top and drop back in from there.
 */
export class Wall extends Trampoline {
  override readonly wall = true;
  at = 0; // s on the wall, or on the top
  private left: 'bed' | 'wall' | 'top' = 'bed'; // where this jump began
  private grip = 0; // 0..1 how much the feet are held where they should be
  private feet: { L: Foot; R: Foot } | null = null;
  private from = { x: 0, angle: 0 }; // off the usual way up when it set off, and fading
  private steps = [0, 0];
  private going = -1; // s since it was decided to leave the top
  private held2 = 0; // s the thumb has been down up there
  private swipedFor = 0;
  private toTurn = 0; // radians left to turn back to the wall
  private waited = 0; // s spent waiting near the top

  override restart(): void {
    super.restart();
    this.at = this.grip = this.held2 = 0;
    this.going = -1;
    this.feet = null;
    this.toTurn = 0;
    this.left = 'bed';
  }

  override get springs(): boolean {
    return this.left === 'bed';
  }

  /** Lying with the feet to the wall, so a bounce with nothing else in it runs up. */
  get byWall(): boolean {
    return this.surface === 'back' && this.faces > 0 && this.phase === 'bed';
  }

  protected override get above(): number {
    return this.left === 'bed' ? 0 : this.y - STANDING;
  }

  protected override get canChoose(): boolean {
    return this.phase === 'top' ? this.going < 0 : super.canChoose;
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
    const { left } = this, flips = Math.floor((did.quarters + 1) / 4), down = did.to === 'back' || did.to === 'front';
    if (left === 'bed' || did.to === 'seat') return nameTrick(did);
    if (!flips && down) return left === 'top' && did.to === 'back' ? 'Drop in' : nameTrick(did);
    // Landing flat is the same trick, and says so at the end.
    const plain = nameTrick({ ...did, to: 'feet', quarters: flips * 4 }), end = down ? ` to ${did.to === 'back' ? 'back' : 'stomach'}` : '';
    if (!plain) return '';
    if (left === 'top') return plain + end;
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

  private climb(): void {
    const { gravity } = this.tuning;
    this.phase = 'wall';
    this.at = this.grip = 0;
    this.surface = 'feet';
    this.momentum = this.sag = 0;
    this.meantFlat = this.dropping = false;
    this.cheer = '';
    this.vy = Math.min(this.vy, Math.sqrt(2 * gravity * CLIMB * (OVER + 0.16 - this.y)));
    this.waited = 0;
    const way = this.way();
    this.from = { x: this.x - way.x, angle: offUpright(this.angle - way.angle) };
    this.angle = way.angle + this.from.angle;
    this.steps = [0, 1].map((k) => Math.floor((this.y - 0.3) / STRIDE + 0.25 + k * 0.5));
  }

  private stepWall(input: Controls, letGo: boolean): void {
    const T = this.tuning, was = { x: this.x, angle: this.angle };
    this.vy -= T.gravity * CLIMB * STEP;
    if (this.loading && input.down && this.up > 0.72 && this.waited < HANG) { // a thumb that is down may still be choosing
      this.waited += STEP;
      this.vy += (0.35 - this.vy) * (1 - Math.exp(-9 * STEP));
    }
    this.y += this.vy * STEP;
    const way = this.way(), fade = Math.exp(-5 * this.at);
    this.x = way.x + this.from.x * fade;
    this.angle = way.angle + this.from.angle * fade;
    this.vx = (this.x - was.x) / STEP;
    this.angVel = (this.angle - was.angle) / STEP;
    this.grip = smooth(this.at / 0.14);
    this.walk();
    const s = Math.sin(((this.y - 0.3) / STRIDE) * TAU);
    this.shapeTo(pose({ hip: 1.05 - 0.55 * this.up, knee: 0.9, shoulder: 0.9 + 0.5 * (1 - this.up), elbow: 1.1, spine: 0.3 - 0.15 * this.up, swing: 0.75 * s, look: -0.1, wide: 0.15 }), 15);
    this.twistVel = 0;
    this.joints = this.place();
    if (this.loading && (input.down || letGo)) {
      this.trackSwing(input.dx, input.dy);
      if (this.swing.way < 0) this.swipedFor += STEP;
      // A thumb that has slowed down or gone has made its mind up.
      if (this.swing.way < 0 && (letGo || this.swipedFor > 0.1 || Math.abs(this.pace) < 120)) return this.shove(input);
      if (this.swing.way > 0 || this.swing.lift) this.startSwing(input.dx, input.dy); // there is only the wall that way
      if (letGo) this.loading = false;
    }
    if (this.y >= OVER) return this.overTop();
    if (this.vy < 0 && this.y < 1.3) { // ran out of steam: back down on to the back
      this.phase = 'air';
      this.feet = null;
      this.left = 'bed';
      this.startAngle = 0;
      this.startTwist = this.twist;
      this.flat = 'back';
      this.meantFlat = true;
      this.flatAsked = 0;
      this.momentum = this.angVel * this.size();
    }
  }

  /** Off the wall with both feet, and round backwards. The highest point is the best. */
  private shove(input: Controls): void {
    const good = this.up > 0.6, lean = this.lean;
    this.events.push({ type: 'off', from: 'wall', good });
    this.slant = 0;
    this.sideways = false;
    this.timing = good ? 1 : 0.8;
    this.left = 'wall';
    this.fly(Math.max(0, this.vy) * 0.55 + (good ? 3.5 : 2.9), input, lean);
    this.vx = -1.5;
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
  }

  // The top

  private overTop(): void {
    this.phase = 'top';
    this.at = this.held2 = 0;
    this.going = -1;
    this.loading = this.picked = false;
    this.jumpHeight = WALL_H + 0.6;
    this.line += 1;
    this.events.push({ type: 'touch', speed: 2.5 }, { type: 'link', name: 'Wall walk' });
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
    this.grip = 1;
    const high = WALL_H + STANDING + 0.02 - 0.24 * sink * (1 - lift) + 0.05 * lift, k = this.going >= 0 ? 24 : 11;
    const pull = (now: number, v: number, to: number, w: number) => v + ((to - now) * w * w - 2 * w * v) * STEP;
    this.vx = pull(this.x, this.vx, WALL_X + 0.34, 9);
    this.vy = pull(this.y, this.vy, high, k);
    this.angVel = pull(this.angle, this.angVel, 0, 10);
    this.x += this.vx * STEP;
    this.y += this.vy * STEP;
    this.angle += this.angVel * STEP;
    this.joints = this.place();
    if (this.going >= CROUCH) this.hop(input);
  }

  private hop(input: Controls): void {
    const { lift, way } = this.swing, { gravity } = this.tuning, lean = this.dropping ? 0 : this.lean;
    const more = lift > 0 ? 0.9 : lift < 0 ? 0.25 : 0.5 + 0.5 * clamp(this.held2 / 0.5, 0, 1) + (lean ? 0.35 + 0.5 * this.big : 0);
    this.left = 'top';
    this.timing = 0.8;
    this.dropping = false;
    this.feet = null;
    this.fly(Math.sqrt(2 * gravity * more), input, lean);
    this.jumpHeight = WALL_H + more;
    this.vx = -2.3;
    if (!way || !lean) { // nothing thrown: lie back on to the bed
      this.flat = 'back';
      this.meantFlat = true;
      this.flatAsked = 0;
    }
  }

  // The air

  protected override launch(vOut: number, input: Controls): void {
    const climbs = this.byWall && !this.lean && this.swing.lift >= 0 && (this.released || this.loading) && this.timing > 0;
    this.left = 'bed';
    super.launch(vOut, input);
    if (climbs) return this.climb();
    this.toTurn = this.surface === 'feet' && !this.lean && this.faces < 0 ? Math.PI : 0;
    this.vx = 0;
  }

  protected override nextHeight(): number {
    return this.left === 'bed' || this.phase === 'bed' ? super.nextHeight() : this.jumpHeight;
  }

  /** A plain jump that faces away from the wall turns back to it, which is no trick. */
  protected override settleTwist(): void {
    if (!this.toTurn) return super.settleTwist();
    const by = Math.min(this.toTurn, (1.5 + 9 * Math.sin(this.toTurn)) * STEP);
    this.toTurn -= by;
    this.twist += by;
    this.startTwist += by;
    this.twistVel = 0;
  }

  protected override stepAir(input: Controls, pressed: boolean, letGo: boolean): void {
    if (this.toTurn && this.doing === 'twist') { // twisting on from there
      this.startTwist += this.toTurn;
      this.toTurn = 0;
    }
    super.stepAir(input, pressed, letGo);
    if (this.phase !== 'air') return void (this.grip = 0);
    if (this.grip) { // the feet let go of where they were
      this.grip *= Math.exp(-22 * STEP);
      if (this.grip < 0.01) [this.grip, this.feet] = [0, null];
    }
    // Over to the wall for a landing that can use it, and clear of it for the rest.
    const flat = this.flat === 'back' || (this.meantFlat && !this.flat && this.momentum * this.facing < 0);
    const to = flat && this.flatTurnsIn ? BY_WALL : -0.1, w = this.left === 'bed' ? 2.6 : 2.3;
    this.vx += ((to - this.x) * w * w - 2 * w * this.vx) * STEP;
    // Nothing goes through the wall.
    let far = 0;
    for (const p of Object.values(this.joints)) if (p.y < WALL_H) far = Math.max(far, p.x - (WALL_X - 0.05));
    if (far > 0 && this.grip < 0.3) {
      const by = Math.min(far, 3 * STEP);
      this.x -= by;
      this.vx = Math.min(this.vx, 0);
      this.joints = this.place();
    }
  }

  /** Coming down on its back with the feet to the wall, and not the head. */
  private get flatTurnsIn(): boolean {
    return Math.cos(Math.round((this.twist + this.twistVel * 0.1) / Math.PI) * Math.PI) > 0;
  }
}
