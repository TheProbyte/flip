import { CLIFF, CLOSE, nameDive, OUT, scoreDive, UP_AT, type Dive, type Entry } from './dive';
import {
  easePose, lowest, mixJoints, mixPose, placeJoints, POSES, relativeInertia, seenTwist, shapeOf, springPose, STILL, twistAlong, type Axis, type Joints, type Pose,
} from './body';
import { OFF_AXIS, type PathName } from './offaxis';
import { Ragdoll } from './ragdoll';
import { nameTrick, type AirShape, type Surface, type TrickInput } from './tricks';
import { dropMove, flipMove, jumpMove, kickOver, landingPose, meetFor, wayOf, windUp, type Style, catchPose, cheerMove, CHEERS, CHEER_TURN, type Cheer } from './moves';
import type { Tuning } from './tuning';

export const STEP = 1 / 240;
/** s after take-off in which the arms are still throwing the flip. */
const SWING = 0.18;
/** How steep a swipe has to be to count as slanted: about 35 degrees. */
const SLANT = 0.7;
/** s after take-off in which a late swipe still throws a flip. */
const FLAT_BY = 0.72; // s before the water a layout has come round to lie flat
const LATE = 0.28;
/** The steer that needs no effort: let go when it takes this and the landing is stomped. */
const EASY = 0.6;
/** What each throw is called, backwards and forwards. */
export const THROWS: Record<Style | 'plain', [string, string]> = {
  plain: ['Back', 'Front'], cork: ['Cork', 'B-twist'], gainer: ['Gainer', 'Webster'], side: ['Side flip', 'Side flip'], raiz: ['Raiz', 'Butterfly kick'],
};

/** s of warning before the moment to swing. */
export const COUNT = 0.75;
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export interface Controls {
  down: boolean;
  /** Sideways thumb travel since the press, in css px. */
  dx: number;
  /** Up and down travel since the press, down is positive. */
  dy: number;
  /** A second finger is down. With a throw it goes sideways. */
  second?: boolean;
  /** Counts every touch of the second finger, so a quick tap is never missed. In the air each one is a kick. */
  taps?: number;
  /** Counts every time the thumb goes down, so lifting and pressing between two steps is never missed. */
  presses?: number;
}

export type Timing = 'perfect' | 'good' | 'early' | 'late' | 'soft';
export type Grade = 'stomped' | 'clean' | 'sketchy' | 'flop';

export type GameEvent =
  | { type: 'touch'; speed: number }
  | { type: 'land'; grade: Grade; trick: string; did: TrickInput; surface: Surface; flips: number; halfTwists: number; height: number; tight: boolean; over: number; // degrees past upright, or short of it below 0
    crash?: Crash }
  | { type: 'slam'; force: number } // the body hits the bed again after a crash
  | { type: 'pick'; name: string; early: boolean }
  | { type: 'flat'; to: Surface; late: boolean } // changed in the air what to land on, or asked too late to
  | { type: 'lowest'; loading: boolean }
  | { type: 'timing'; call: Timing; row: number; loaded?: boolean } // the moment the thumb lets go
  | { type: 'launch'; height: number; timing: number; lean: number; dropping: boolean; fast: boolean }
  | { type: 'kick' }
  | { type: 'recover' }
  | { type: 'go'; again: boolean } // set off running down the floor, `again` when it was from somewhere along it
  | { type: 'link'; name: string } // a roundoff or a handspring, hands down
  | { type: 'stick'; moves: number; clean: boolean } // stopped, standing
  | { type: 'pit'; trick: string; did: TrickInput; flips: number; halfTwists: number; feet: boolean; height: number; force: number; x: number } // into the foam at the end
  | { type: 'dive'; dive: Dive; speed: number; x: number } // into the water
  | { type: 'flow'; link: string; on: string } // from one trick into the next on flat ground, and the leg that was landed on
  | { type: 'step' } // a foot on the wall
  | { type: 'off'; from: 'wall' | 'top'; good: boolean } // about to leave it
  | { type: 'back' }; // out of it and above the bed again

/** A bad landing: what hit first and how hard, 0..1. */
export interface Crash { hit: 'head' | 'front' | 'back' | 'ball' | 'feet'; force: number }

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Signed distance from upright, -PI..PI. */
export const offUpright = (a: number) => a - TAU * Math.round(a / TAU);

export const STAND_COM = (() => {
  const s = shapeOf(POSES.open);
  return -lowest(placeJoints(s, 0, 0, 0, 0));
})();

/** The whole trampoline game with no drawing in it: feed it controls, read its state and events. */
export class Trampoline {
  /** The spring floor, rather than the trampoline. */
  readonly hard: boolean = false;
  phase: 'air' | 'bed' | 'flop' | 'water' | 'stand' | 'run' | 'link' | 'pit' | 'wall' | 'top' = 'air'; // the last ones only on the floor, and on the wall
  /** The next take-off goes over the edge of the cliff. */
  armed = false;
  /** There is a wall at the end of it. */
  readonly wall: boolean = false;
  /** This jump came off the bed, and not off something else. */
  get springs(): boolean {
    return true;
  }
  /** Off the cliff, on the way down to the water. */
  diving = false;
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

  /** The step before this one, so drawing can fall between two steps. */
  protected before: { joints: Joints; y: number; sag: number; twist: number } | null = null;
  protected poseVel: Pose = { ...STILL };
  protected angVel = 0; // on the bed
  protected aim: number | null = null; // how many flips an opened-up body is heading to land
  protected offBy = 0; // rad short of upright it will come down, from when the thumb let go
  protected steer = 1; // how far the open body is stretching out (less) or hurrying (more) its turn
  protected steerTo = 1;
  protected ticks = 0;
  protected wasDown = false;
  protected loading = false; // this press belongs to the bed, not to a tuck
  protected lean = 0;
  protected picked = false; // the throw was chosen on the way down, so the body can set itself for it
  protected picking = false; // and the swipe that chose it is still being made
  protected style: Style | undefined; // how this jump was thrown
  protected slant = 0; // the swing's rise or fall over its length: down is positive
  protected flatAt: number | null = null; // the belly-down angle an open body is turning to in a dive
  protected laid = 0; // 0..1 how far it has spread out flat
  protected flatFor = 0; // s it has stayed so
  protected closing = false; // folding up for the water
  protected closedAt = 0; // s before the water that began
  protected wet = 0; // s since going in
  protected presses = 0;
  protected movedFrom: [number, number] = [0, 0]; // where the thumb was before it last began to move
  protected moving = 0; // s since then
  protected kept = false; // pressed again after a swipe: the swipe stands unless this touch makes a new one
  protected sinking = 0; // px/s the thumb is moving down
  protected doing: '' | 'tuck' | 'pike' | 'twist' = '';
  protected snap = 0; // how quickly the arms were swung, 0..1
  protected charge = 0; // m of height saved for the next flip by staying low
  protected given = 0; // m of height that went into this jump's spin
  protected quick = false; // thrown clearly faster than usual
  protected squeeze = 0; // 0 a loose tuck, 1 a tight one
  protected tightFor = 0; // s spent in a tight tuck this jump
  protected tilt = 0; // rad the axis of the flip is tipped
  protected axisSide = 0; // which way that axis leans
  protected path: PathName | '' = ''; // the way through the air of a move that has its own
  protected along = 0; // 0..1 how far it has got
  protected tucked = 0; // 0..1 how much smaller the body counts than it looks while a leg swings through
  protected onPath = 0; // 0..1 how much the body follows it
  protected onPathVel = 0;
  protected tiltVel = 0;
  protected turnedVel = 0;
  protected pathWay = 1; // -1 for a jumper who set off facing left
  protected turned = 0; // rad turned toward us for a sideways throw
  protected sideways = false; // the second finger was down for the throw
  protected taps = 0; // of the second finger, already dealt with
  protected kickAge = 9; // s since the last kick began
  protected kicks = 0; // this jump
  protected halfAt = 9; // flips done when the first half twist was
  protected freeTwist = false; // a cork brings one twist with it, until the thumb takes over
  protected lastDy = 0;
  protected big = 0; // 0..1 how far past a normal swipe the throw went
  protected dropping = false; // a short swipe: go flat instead of flipping
  protected timing = 0; // 0..1 quality of the release
  protected released = false;
  protected threwBig = 0; // `big` for the flip in the air, while the next one is being chosen
  protected touch = { age: 0, second: false, twisted: false, idle: false, twist: 0, air: false, was: { tuck: 0, pike: 0, folds: 0, stalls: 0, open: 0 } }; // the thumb that is down now. Idle: nothing left to do in this jump but twist
  protected dxRef = 0;
  protected dyRef = 0;
  protected bedPhase = 0; // 0 touch, 0.5 lowest, 1 take-off
  protected bedDepth = 0;
  protected bedTime = 0.5; // s, touch to take-off
  protected vIn = 0;
  protected vOut = 0;
  protected vDip = 0; // how fast whatever touched first was going
  protected landing: { grade: Grade; flips: number; tip?: number } = { grade: 'clean', flips: 0 }; // tip: how far it was falling forward, 1 as far as it can save
  protected line = 0; // how much has been landed in a row
  protected fell = false; // just got up
  protected cheered = 0;
  /** What a plain jump is being used for. */
  cheer: Cheer | '' = '';
  protected startAngle = 0;
  protected startTwist = 0;
  protected twistVel = 0;
  protected twistTo: number | null = null; // where it is coming to rest, once the thumb has let it go
  protected topTwist = 99; // rad/s it had then
  protected twistMarks: number[] = []; // twist so far at the end of each flip
  protected held = { tuck: 0, pike: 0 }; // seconds in each shape
  protected assistLeft = 0;
  protected swung = false; // left the bed with a lean
  protected swingHeld = false;
  protected throwUntil = 0; // airTime until which the arms are still throwing
  protected lastDx = 0;
  protected still = 0; // s since the thumb last moved sideways
  protected followThrough = 0; // which way a long swipe is still travelling
  /** The swing: how far the thumb has gone from its furthest point the other way. Once it is a swipe it only grows. */
  protected swing = { hi: 0, lo: 0, x: 0, lead: 0, way: 0, size: 0, dy: 0, lift: 0, sank: false, bent: false, cornerX: 0, cornerY: 0 };
  protected pace = 0; // px/s the thumb is moving sideways, smoothed
  protected power = 0; // 0..1 how hard the twist is being pulled
  protected foldFor = 0; // s since this fold began
  protected folds = 0; // separate tucks or pikes this jump
  protected openTime = 0; // s hung open since the last fold
  protected stalls = 0;
  protected heeled = false;
  protected kicking = false; // heels on their way into the bed
  meantFlat = false; // this jump was started as a drop
  flat: '' | 'back' | 'front' = ''; // asked for in the air, flipping or not
  flatAsked = 9; // s since that last changed
  protected flightTime = 1;
  protected blendFrom: Joints | null = null;
  protected blend = 0;

  constructor(readonly tuning: Tuning) {
    this.jumpHeight = tuning.startHeight;
    this.vy = Math.sqrt(2 * tuning.gravity * tuning.startHeight);
    this.joints = this.place();
    this.assistLeft = tuning.assist * DEG;
  }

  /** Metres above standing on the bed. */
  get height(): number {
    return this.diving ? Math.max(0, this.y + CLIFF) : Math.max(0, this.y - STAND_COM);
  }

  /** In a dive: counts up to the moment to fold. 1 from when folding is perfect. 0 when there is nothing to wait for. */
  get closeCount(): number {
    if (!this.diving || this.phase !== 'air' || this.vy > 0 || this.closing) return 0;
    return clamp((CLOSE.from - this.timeToBed()) / (CLOSE.from - CLOSE.late), 0, 1);
  }

  /** Where a dive will go in. */
  get splashX(): number {
    return this.x + (this.phase === 'air' ? this.vx * this.timeToBed() : 0);
  }

  /** s since going into the water. */
  get soaked(): number {
    return this.phase === 'water' ? this.wet : 0;
  }

  /** Flips turned so far this jump. */
  get turned360(): number {
    return Math.abs(this.angle - this.startAngle) / TAU;
  }

  /** Thrown into a flip or a drop. */
  get spinning(): boolean {
    return Math.abs(this.momentum) > 0.2 && (!this.lying || this.swung);
  }

  /** s hung open since the last tuck. */
  get hung(): number {
    return this.openTime;
  }

  get kicked(): boolean {
    return this.kicks > 0;
  }

  /** s since the last kick began. */
  get kickedFor(): number {
    return this.kickAge;
  }

  /** The way the jumper faced at take-off. */
  get faced(): number {
    return Math.cos(this.startTwist) >= 0 ? 1 : -1;
  }

  /** m of height given up that is waiting to become spin: from this bounce, or saved by staying low on the last one. */
  protected get stored(): number {
    if (this.phase === 'air') return this.given;
    return this.charge + (this.swing.lift < 0 ? Math.max(0, this.jumpHeight - this.nextHeight()) : 0);
  }

  /** How many times faster than usual a flip leaves, for the height it was traded for. */
  protected get tradeSpin(): number {
    return 1 + this.tuning.trade * (1 - Math.exp(-this.stored / 5));
  }

  /** Clearly faster than an ordinary throw. */
  get fast(): boolean {
    return this.lean !== 0 && !this.dropping && this.tradeSpin > 1.15;
  }

  /** Going low, with the swipe across still to come. */
  get waiting(): boolean {
    const s = this.swing;
    return this.phase === 'bed' && this.loading && !s.way && (s.lift < 0 || s.sank);
  }

  /** Where the thumb's middle is, in px from where it went down, and what it is doing now. Null with no thumb down. */
  get thumb(): { x: number; y: number; now: '' | 'low' | 'tuck' | 'tight' | 'pike' | 'twist'; spent?: boolean } | null {
    if (!this.wasDown || this.phase === 'flop' || this.phase === 'water' || this.closing) return null;
    if (this.phase === 'bed' || this.loading) return { x: this.swing.x, y: this.waiting ? this.lastDy : this.swing.dy, now: this.waiting ? 'low' : '' };
    return { x: this.dxRef, y: this.dyRef, now: this.doing === 'tuck' && this.squeeze > 0.6 ? 'tight' : this.doing, spent: this.touch.idle };
  }

  /** What the swipe was taken as, or '' for a plain bounce. */
  get thrown(): string {
    if (this.swing.lift && !this.swing.way) return this.swing.lift < 0 ? 'Stay low' : 'Push';
    if (!this.lean && Math.abs(this.momentum) < 0.5) return '';
    const back = this.lean ? this.lean * this.facing < 0 : this.throwsBack;
    const choosing = this.phase !== 'air' || ((this.loading || this.picked) && this.vy < 0);
    if (choosing ? this.dropping : this.meantFlat) return back ? 'Back drop' : 'Front drop';
    if (this.lying) return '';
    const [b, f] = THROWS[(choosing ? this.styleNow() : this.style) ?? 'plain'];
    return !choosing && this.quick ? `Fast ${(back ? b : f).toLowerCase().replace('b-', 'B-')}` : back ? b : f;
  }

  /** What each way to swipe would throw, while there is a thumb down choosing one. Up, level and down, to the left and then to the right. */
  get choices(): { names: string[]; now: number } | null {
    if (!this.loading || !this.wasDown || this.lying || this.flat || (this.touch.twisted && !this.picked) || !this.canChoose) return null;
    const kinds = this.sideways ? (['side', 'side', 'raiz'] as const) : (['gainer', 'plain', 'cork'] as const);
    const names = [-1, 1].flatMap((way) => kinds.map((k) => THROWS[k][way * this.facing < 0 ? 0 : 1]));
    if (this.sideways) names[0] = names[3] = '';
    const style = this.styleNow(), row = !style || style === 'side' ? 1 : style === 'gainer' ? 0 : 2;
    return { names, now: this.picked && this.lean && !this.dropping ? (this.lean > 0 ? 3 : 0) + row : -1 };
  }

  protected get canChoose(): boolean {
    return this.phase === 'air' ? this.vy < 0 : this.phase === 'bed' && this.stillTime;
  }

  /** The throw already chosen for the next bounce, while still in the air. */
  get next(): string {
    return this.phase === 'air' && this.vy < 0 && this.picked && !this.picking ? this.thrown : '';
  }

  /** Feet down, but early enough to still choose a throw and shift onto the leg for it. After that a swipe is the throw itself. */
  protected get stillTime(): boolean {
    return this.surface === 'feet' && this.bedPhase < this.tuning.sweetSpot - this.tuning.perfect;
  }

  /** 1 facing the right of the screen, -1 the left. */
  get faces(): number {
    return this.facing;
  }

  /** Which feet are on the floor, 1 for the left and 2 for the right. The trampoline doesn't say. */
  get feetDown(): number {
    return 0;
  }

  /** Too late in the air for anything but getting ready to land. */
  get nearBed(): boolean {
    return this.timeToBed() < 0.3;
  }

  /** 0 touching down, 0.5 lowest, 1 taking off. */
  get bedProgress(): number {
    return this.bedPhase;
  }

  get spinRate(): number {
    if (this.phase !== 'air') return 0;
    if (this.flatAt !== null) return this.angVel;
    const size = this.size();
    return this.turnRate(size, this.steer) * (1 + 0.3 * Math.min(1, Math.abs(this.twistVel) / 10));
  }

  /**
   * Spin for a body this big. A tight one simply spins. An open one can hold its shape to float round
   * slowly or pull in a touch to hurry, which is what `steer` is.
   */
  protected turnRate(size: number, steer: number): number {
    const open = clamp((size - 0.4) / 0.35, 0, 1);
    return (this.momentum / size) * (1 + (steer - 1) * open);
  }

  step(input: Controls): void {
    const j = this.drawJoints();
    this.before = { joints: this.ragdoll ? mixJoints(j, j, 0) : j, y: this.y, sag: this.sag, twist: this.seen };
    const pressed = input.down && (!this.wasDown || (input.presses ?? 0) !== this.presses);
    this.presses = input.presses ?? 0;
    if (pressed) [this.lastDx, this.lastDy, this.pace, this.sinking] = [input.dx, input.dy, 0, 0]; // a new touch, not a jump of the old one
    if ((this.loading || this.swingHeld) && !(this.picked && this.phase === 'bed')) this.sideways = !!input.second || (this.swing.way !== 0 && this.sideways);
    const let_go = !input.down && this.wasDown;
    this.wasDown = input.down;
    this.pace += ((input.dx - this.lastDx) / STEP - this.pace) * (1 - Math.exp(-20 * STEP));
    this.sinking += ((input.dy - this.lastDy) / STEP - this.sinking) * (1 - Math.exp(-20 * STEP));
    this.still = Math.abs(input.dx - this.lastDx) + Math.abs(input.dy - this.lastDy) > 0.5 ? 0 : this.still + STEP;
    this.moving += STEP;
    if (this.still > 0.06 || pressed) [this.movedFrom, this.moving] = [[input.dx, input.dy], 0];
    if (this.phase === 'air') this.stepAir(input, pressed, let_go);
    else if (this.phase === 'bed') this.stepBed(input, pressed, let_go);
    else if (this.phase === 'water') this.stepWater(pressed);
    else if (this.phase === 'flop') this.stepFlop(pressed);
    else this.stepGround(input, pressed, let_go);
    this.lastDx = input.dx;
    this.lastDy = input.dy;
    if (this.blendFrom) {
      this.blend -= STEP / 0.4;
      if (this.blend <= 0) this.blendFrom = null;
    }
  }

  /** Whatever happens on feet and hands between flips. */
  protected stepGround(_input: Controls, _pressed: boolean, _letGo: boolean): void {}

  protected get seen(): number {
    return seenTwist(this.angle, this.twist + this.turned, this.axis);
  }

  /** What to draw `t` of the way from the last step to this one. */
  view(t: number): { joints: Joints; y: number; sag: number; twist: number } {
    const now = { joints: this.drawJoints(), y: this.y, sag: this.sag, twist: this.seen };
    const b = this.before;
    if (!b || t >= 1) return now;
    const mix = (from: number, to: number) => from + (to - from) * t;
    return { joints: mixJoints(b.joints, now.joints, t), y: mix(b.y, now.y), sag: mix(b.sag, now.sag), twist: b.twist + Math.atan2(Math.sin(now.twist - b.twist), Math.cos(now.twist - b.twist)) * t };
  }

  /** The live joints, eased out of a flop when recovering. */
  drawJoints(): Joints {
    if (this.ragdoll) return this.ragdoll.joints;
    if (!this.blendFrom) return this.joints;
    const t = 1 - this.blend;
    return mixJoints(this.blendFrom, this.joints, t * t * (3 - 2 * t));
  }

  /**
   * Counts up to the moment to swing: 0 is a while off, 1 is now, more is late. It starts in the air,
   * so there is time to see it coming. Zero when there is nothing to wait for.
   */
  get countdown(): number {
    const { sweetSpot } = this.tuning;
    let left: number;
    if (this.phase === 'bed') left = (sweetSpot - this.bedPhase) * this.bedTime;
    else if (this.phase === 'air' && this.vy < 0 && !this.diving) left = this.timeToBed() + this.timeOnBed(this.vy) * sweetSpot;
    else return 0;
    return Math.max(0, 1 - left / COUNT);
  }

  /** Half the width of the perfect window, on the same scale as `countdown`. */
  get perfectWindow(): number {
    return (this.tuning.perfect * this.timeOnBed(this.phase === 'bed' ? this.vIn : this.vy)) / COUNT;
  }

  /** 0..1: how good the landing would be if the jumper opened up right now. */
  landingOutlook(): number {
    return this.outlook().good;
  }

  /** What letting go right now would land: how well, and how many flips. */
  outlook(): { good: number; flips: number } {
    if (this.phase !== 'air' || !this.flipping) return { good: 0, flips: 0 };
    if (this.diving) {
      const dir = Math.sign(this.momentum), at = this.flatAt ?? this.nextFlat(), turn = Math.max(0, dir * (at - this.angle));
      const time = turn / Math.max(1.5, Math.abs(this.momentum)) + 0.35;
      return { good: clamp((this.timeToBed() - time) * 3 + 0.5, 0, 1), flips: Math.floor((Math.round((dir * (at - this.startAngle)) / (TAU / 4)) + 1) / 4) };
    }
    const { flips, err } = this.plan();
    return { good: clamp(1.25 - err / DEG / this.tuning.clean, 0, 1), flips };
  }

  /** Half twists this jump would land with if the twist stopped now. */
  get halfTwists(): number {
    if (this.phase !== 'air') return 0;
    return Math.max(0, Math.abs(this.restHalves(0.1)) - this.flatHalves);
  }

  /** The same for somebody to read and then let go: a moment ahead, as eyes and thumbs take one. */
  get twistSoon(): number {
    return this.doing !== 'twist' ? this.halfTwists : Math.max(0, Math.abs(this.restHalves(0.2)) - this.flatHalves);
  }

  /**
   * The half turn a twist would come to rest on, looking this many s ahead. A slow one stops at the nearest. A fast one is over in a
   * blink, so it goes on to a whole twist for a back flip, or a whole and a half for a front, unless it is let go right on another.
   */
  protected restHalves(ahead: number): number {
    const so = (this.twist + this.twistVel * ahead - this.startTwist) / Math.PI, way = Math.sign(so), at = Math.abs(so);
    const fast = clamp((Math.abs(this.twistVel) - 7) / 6, 0, 1) * clamp((at - 1.4) / 0.6, 0, 1) * clamp((this.timeToBed() - 0.25) * 5, 0, 1);
    if (!fast || this.flat || this.diving || !this.flipping) return Math.round(so);
    const { path, twists } = wayOf(this.style, this.throwsBack), odd = path ? twists % 2 : this.throwsBack ? 0 : 1;
    const before = 2 * Math.floor((at - odd) / 2) + odd, past = at - before;
    return way * Math.max(0, past < 0.5 + 0.1 * fast ? before : past < 1.5 - 0.6 * fast ? before + 1 : before + 2);
  }

  protected get flipping(): boolean {
    return Math.abs(this.momentum) > 0.5 && !this.meantFlat;
  }

  /** s before touching down that a thumb starts to be about the next bounce. */
  protected get loadTime(): number {
    return this.tuning.loadBuffer;
  }

  /** How far an open body can float or hurry. Less off a drop; a tight twist can hurry more, so a full fits a low jump. */
  protected steerRange(): [lo: number, hi: number] {
    const help = (this.tuning.assist / 24) * (this.lying ? 0.8 : 1);
    const twisting = Math.min(1, Math.abs(this.twist - this.startTwist) / 2);
    const hurry = 0.66 + 0.28 * help + 0.3 * twisting + 0.2 * this.threwBig;
    // In a low jump an open body may hurry enough for one flip. A tuck gets nothing extra, so doubles still take height.
    const enough = this.lying ? 0 : (this.tuning.lowSpin * help * TAU) / this.flightTime / Math.max(1, Math.abs(this.momentum));
    // The longer the fall, the slower an open body can take it, so one flip fits any height.
    const lo = (0.5 - 0.4 * Math.min(help, 1.2)) * clamp(2.6 / this.flightTime, 0.3, 1), hi = Math.max(hurry, Math.min(1.7, enough));
    return this.flat ? [lo * 0.5, hi * 1.35] : [lo, hi]; // a quarter turn off is a long way, and the arms and legs do a lot
  }

  /** The upright an opening body can best reach from here, the steer it takes and what would be left over. */
  protected plan(more = 0): { n: number; flips: number; steer: number; err: number } {
    const dir = Math.sign(this.momentum), left = this.flat ? this.timeToFlat() : this.timeToBed(), flat = dir * this.flatTurn;
    // Turn while still opening, and turn once open, which steer scales.
    let fixed = 0, open = 0, pose = this.pose;
    for (let t = 0; t < left; ) {
      const dt = Math.min(left - t, t < 0.4 ? 1 / 60 : 0.1);
      pose = easePose(pose, this.restingPose(left - t), this.tuning.poseSpeed * dt);
      const size = this.sizeOf(pose), none = Math.abs(this.turnRate(size, 0)) * dt;
      fixed += none;
      open += Math.abs(this.turnRate(size, 1)) * dt - none;
      t += dt + 1e-9;
    }
    const [lo, hi] = this.steerRange();
    let best = { n: 1, flips: 1, steer: 1, err: Infinity }, cost = Infinity;
    for (let n = this.flat ? this.least : 1; n < 16; n++) {
      const need = n * TAU + flat - dir * this.angle - fixed;
      if (this.flat && need + fixed < 0.1) continue; // gone past already
      const want = need / Math.max(open, 1e-3), steer = clamp(want, lo, hi);
      // The fewest flips that fit, so from high up it is the tuck that makes it two and not the length of the swipe. A huge one still asks for more.
      const err = Math.abs(need - steer * open), c = err * 10 + Math.abs(steer - EASY - 0.4 * this.threwBig) + (0.6 * (1 - this.threwBig) - more) * n;
      if (c < cost) [cost, best] = [c, { n, flips: this.flat ? Math.floor((Math.round((n * TAU + flat - dir * this.startAngle) / (TAU / 4)) + 1) / 4) : n, steer, err }];
    }
    return best;
  }

  /** The fewest times round that count, when coming down flat. */
  protected get least(): number {
    return 0;
  }

  /** Once opened up, head for one landing and keep to it. Letting go at a good moment lands it dead upright. */
  protected steerHome(open: boolean): void {
    if (!open || !this.flipping || this.airTime < SWING) {
      this.aim = null;
      this.steerTo = 1;
    } else if (this.aim === null) {
      const { n, steer } = this.plan(0.03); // let go just as the count goes up: take the higher one
      this.aim = n;
      this.steerTo = steer;
      this.offBy = this.flat ? 0 : clamp((steer - EASY) / 0.6, -0.6, 1) * 26 * DEG;
    } else if (this.ticks++ % 4 === 0) {
      const dir = Math.sign(this.momentum), left = Math.max(this.flat ? this.timeToFlat() : this.timeToBed(), 0.02);
      const size = this.size(), none = Math.abs(this.turnRate(size, 0)), all = Math.abs(this.turnRate(size, 1));
      const need = this.aim * TAU + dir * this.flatTurn - this.offBy - dir * this.angle;
      if (all - none > 0.05) this.steerTo = clamp((need / left - none) / (all - none), ...this.steerRange());
    }
    this.steer += (this.steerTo - this.steer) * (1 - Math.exp(-14 * STEP));
  }

  protected get facing(): number {
    return Math.cos(this.twist) >= 0 ? 1 : -1;
  }

  /** Coming down ready for the throw that was chosen. */
  protected setFor(): Pose {
    return this.dropping || this.lying ? POSES.ready : meetFor(this.styleNow(), this.lean * this.facing < 0);
  }

  /** The body with no thumb on it: a throw into the flip, a stretch through it, arms up to land. */
  protected restingPose(toBed: number): Pose {
    if (this.flat && !this.flipping) return dropMove(this.flat === 'back', clamp(1.5 - toBed * 1.7, 0, 1), Math.sin(this.airTime * 4.3));
    const own = !!this.style && !!wayOf(this.style, this.throwsBack).path; // its last pose is the landing already
    const reach = own ? clamp((this.round - 0.85) * 8, 0, 1) * clamp(1.5 - toBed * 3, 0, 1) : clamp(1.5 - toBed * 3, 0, 1), meet = clamp(1 - toBed * 5, 0, 1);
    // Weightless arms and legs are never quite still.
    const drift = Math.sin(this.airTime * 4.3) * (1 - reach);
    if (Math.abs(this.momentum) > 0.5 && !this.dropping) {
      const back = this.momentum * this.facing < 0;
      const first = Math.abs(this.angle - this.startAngle) < TAU;
      const slow = first && !this.style ? clamp((0.5 - this.steer) * 4, 0, 1) * clamp(this.round * 4 - 1, 0, 1) : 0; // floating round: hang right open
      const move = mixPose(flipMove(this.style, back, this.round), POSES.stall, slow * 0.7);
      move.shoulder += 0.12 * drift;
      move.swing += 0.1 * drift;
      move.split += 0.05 * drift;
      const land = mixPose(landingPose(this.style, back), POSES.meet, meet * (this.style ? 0.35 : 1));
      if (this.flat) return mixPose(move, dropMove(this.flat === 'back', 1, drift), clamp(1.5 - toBed * 2.4, 0, 1));
      // A thumb already down for the next one: the arms start back early.
      // One already chosen: in time to come down on the leg it leaves from.
      if (this.picked && this.lean) return mixPose(mixPose(move, land, reach), this.setFor(), clamp(1.45 - toBed * 3.6, 0, 1));
      return mixPose(move, this.loading && this.vy < 0 ? mixPose(land, POSES.ready, meet * 0.7) : land, reach);
    }
    if (this.dropping && !this.picked) return dropMove(this.momentum * this.facing < 0, clamp(1.5 - toBed * 1.7, 0, 1), drift);
    if (this.lying) return POSES.stand;
    const speed = -this.vy / Math.max(2, Math.sqrt(2 * this.tuning.gravity * this.jumpHeight));
    const move = this.cheer && !this.picked ? cheerMove(this.cheer, speed, this.airTime) : jumpMove(speed);
    move.swing += 0.16 * drift;
    move.split += 0.08 * drift;
    move.shoulder += 0.1 * drift;
    return move;
  }

  protected get lying(): boolean {
    return this.surface === 'back' || this.surface === 'front';
  }

  /** Faster falls spend a little less time on the bed. */
  protected timeOnBed(speed: number): number {
    return clamp(0.6 - 0.013 * Math.abs(speed), 0.42, 0.58) * this.tuning.bedTime;
  }

  protected sizeOf(pose: Pose): number {
    return relativeInertia(shapeOf(pose), this.tuning.tuckRatio);
  }
  /** Moment of inertia next to an open body's. */
  protected size(): number {
    return this.sizeOf(this.tucked > 0.01 ? mixPose(this.pose, POSES.tuck, this.tucked) : this.pose);
  }

  protected place(): Joints {
    return placeJoints(shapeOf(this.pose), this.x, this.y, this.angle, this.twist + this.turned, this.axis);
  }

  protected shapeTo(target: Pose, speed = this.tuning.poseSpeed, armPace?: number): void {
    springPose(this.pose, this.poseVel, target, speed, STEP, armPace);
  }

  protected timeToBed(): number {
    const g = this.tuning.gravity, over = this.y - (this.diving ? 0.35 - CLIFF : STAND_COM);
    return Math.max(0, this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 2 * g * over))) / g;
  }

  /** s until a body lying flat would meet the bed: it falls further than one on its feet. */
  protected timeToFlat(): number {
    const g = this.tuning.gravity, over = this.y - 0.16;
    return Math.max(0, this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 2 * g * over))) / g;
  }

  /** How far from upright that is, rad: a quarter turn one way or the other, by which way the twist will leave her facing. */
  protected get flatTurn(): number {
    if (!this.flat) return 0;
    const twist = this.freeTwist ? this.startTwist + wayOf(this.style, this.throwsBack).twists * Math.PI : Math.round((this.twist + this.twistVel * 0.1) / Math.PI) * Math.PI;
    return ((this.flat === 'front' ? 1 : -1) * (Math.cos(twist) >= 0 ? 1 : -1) * Math.PI) / 2;
  }

  /** A quick flick up in the air is for the back, face up, and down for the front. The same again is for the feet after all. */
  protected goFlat(input: Controls, toBed: number): boolean {
    const { touch } = this, { dx, dy } = input;
    if (!touch.air || this.loading || this.diving || this.hard || touch.age > 0.2 || Math.abs(dy) < 28 || Math.abs(dy) < Math.abs(dx) * 1.6) return false;
    const side = dy < 0 ? 'back' : 'front', was = { flat: this.flat, meant: this.meantFlat, momentum: this.momentum }, spun = this.flipping;
    // Too short to have been a tuck or a pike.
    ({ folds: this.folds, stalls: this.stalls, open: this.openTime } = touch.was);
    this.held = { tuck: touch.was.tuck, pike: touch.was.pike };
    this.flat = this.flat === side ? '' : side;
    this.aim = null;
    let late = toBed < 0.12;
    if (spun) late ||= this.plan().err > (this.flat ? 14 : 50) * DEG;
    else {
      late ||= Math.abs(this.flatLeft) / Math.max(0.05, this.timeToFlat()) > 6.5;
      this.meantFlat = !!this.flat;
      if (!late) [this.lean, this.dropping] = this.picked ? [this.lean, this.dropping] : [0, false];
    }
    if (late) ({ flat: this.flat, meant: this.meantFlat, momentum: this.momentum } = was);
    else this.flatAsked = 0;
    this.events.push({ type: 'flat', to: late ? side : this.flat || 'feet', late });
    return true;
  }

  /** With no flip to steer: the turn still to go, rad, the short way. */
  protected get flatLeft(): number {
    return offUpright(this.flatTurn - this.angle);
  }

  protected stepAir(input: Controls, pressed: boolean, letGo: boolean): void {
    const T = this.tuning;
    this.airTime += STEP;
    const toBed = this.timeToBed();

    if (pressed) {
      const coming = this.vy < 0 && !this.diving, spare = coming && (this.flipping ? !this.roomForAnother(toBed) : toBed < this.loadTime + 0.25);
      this.kept = coming && this.loading && this.swipedAlready;
      this.picking = false;
      this.dxRef = this.dyRef = 0;
      this.touch = { age: 0, second: false, twisted: false, idle: spare && toBed >= this.loadTime, twist: this.twist, air: false, was: { ...this.held, folds: this.folds, stalls: this.stalls, open: this.openTime } };
      if (!this.kept && !this.ahead) {
        this.loading = spare && toBed < this.loadTime;
        this.swingHeld = this.vy > 0 && this.airTime < 0.16 && !this.swung;
        this.startSwing(0);
        this.timing = 0;
        this.released = false;
      }
      this.touch.air = !this.loading && !this.swingHeld;
    }
    if (this.vy > 0 && this.picked) {
      this.picked = false;
      if (this.loading) this.toTuck(input); // thrown already, so a thumb that is still down tucks at once
      this.followThrough = 0;
    }
    if (this.vy > 0 && (this.loading || this.swingHeld)) {
      // The swing carries on past take-off, whether the thumb never left or came a touch late.
      const lifted = letGo && this.trackSwing(input.dx, input.dy);
      const time = this.airTime < (this.swung ? SWING : LATE);
      if (time && (input.down || lifted)) {
        const had = this.swing.way;
        this.trackSwing(input.dx, input.dy);
        if (!had && this.swing.way) {
          this.release(1 + this.airTime / this.bedTime);
          this.throwUntil = this.airTime + SWING;
          this.swung = true;
        }
        this.setMomentum();
      }
      if (!time || !input.down) this.toTuck(input);
    }
    if (this.vy > 0) {
      // A long swipe is still finishing here. Only a new move after it is a twist or a pike.
      if (pressed || !input.down || this.airTime > 0.42 || this.still > 0.07) this.followThrough = 0;
      if (this.followThrough) {
        this.dyRef = input.dy;
        if ((input.dx - this.dxRef) * this.followThrough > 0) this.dxRef = input.dx;
      }
    }
    const upright = Math.abs(this.momentum) < 0.5 && !this.lying, { touch, spins } = this;
    touch.age += STEP;
    touch.second ||= !!input.second && input.down;
    if (letGo && !this.goFlat(input, toBed)) this.flick(input);
    this.flatAsked += STEP;
    if (this.vy < 0 && !this.diving && !this.loading && toBed < this.loadTime) {
      // A thumb that is still, in a jump with nothing left to do, turns into getting ready, so holding early is never wrong.
      // One that has twisted stays with this jump until it lifts or comes back to rest in the middle.
      const free = input.down && (upright || touch.idle) && this.doing !== 'twist' && input.dy - this.dyRef < T.twistSlide && (!touch.twisted || this.still > 0.06);
      if (this.ahead) {
        this.loading = !input.down || (free && Math.hypot(input.dx, input.dy) < 26);
        this.kept = this.loading && input.down;
      } else if (free) {
        this.loading = true;
        this.released = false;
        this.timing = 0;
        this.startMoving(input);
      }
    }
    if (this.loading && this.vy < 0) {
      const slow = Math.abs(this.pace) < 70 && Math.abs(this.sinking) < 70;
      if (slow && !this.picked) this.drift(input.dx - this.lastDx, input.dy - this.lastDy);
      this.pick(input, letGo, toBed);
    }

    const across = input.dx - this.dxRef, down = input.dy - this.dyRef;
    const resting = (touch.idle || spins) && Math.abs(across) <= T.twistSlide && down <= T.twistSlide; // held early to get ready: no tuck, which would only turn too far
    const holding = input.down && !this.loading && !resting;
    if (this.diving) {
      // Coming up to the water, a press folds the body instead of tucking for another flip.
      if (pressed && this.vy < 0 && (toBed < CLOSE.late || (toBed < 1 && this.laid > 0.5))) [this.closing, this.closedAt] = [true, toBed];
      this.closing &&= input.down;
    }
    const twisting = holding && !this.closing && Math.abs(across) > T.twistSlide && Math.abs(across) >= Math.abs(down);
    // Tip off axis at take-off, and square up again to meet the bed.
    const way = wayOf(this.style, this.throwsBack), flying = this.diving ? toBed > 0.5 && this.laid < 0.3 && !this.closing : toBed > 0.3;
    // All of these are springs that keep their speed, so nothing starts or stops with a jerk.
    const tip = flying ? 16 : 22;
    this.tiltVel += (((flying ? way.axis.lean : 0) - this.tilt) * tip * tip - this.tiltVel * 2 * tip) * STEP;
    this.tilt += this.tiltVel * STEP;
    this.axisSide = way.axis.side * Math.sign(this.momentum);
    this.tucked *= Math.exp(-14 * STEP);
    if (way.path) this.path = way.path;
    this.along = this.round;
    this.pathWay = Math.cos(this.startTwist) >= 0 ? 1 : -1;
    // The path ends upright, so one that will be done by the landing is followed all the way down.
    const lands = this.round + (Math.abs(this.angVel) * toBed) / TAU, onTime = !this.diving && lands > 0.9 && lands < 1.12;
    const go = (flying || onTime) && way.path && this.round < 0.97 ? 1 : 0, pull = go ? 34 : 18;
    this.onPathVel += ((go - this.onPath) * pull * pull - this.onPathVel * 2 * pull) * STEP;
    this.onPath += this.onPathVel * STEP;
    // A sideways throw turns toward us, and back again to land.
    const face = (this.diving ? flying : toBed > 0.36) ? (-(this.cheer && !this.picked && !this.loading && upright ? CHEER_TURN[this.cheer] : way.turned) * Math.PI) / 2 * Math.sign(Math.cos(this.startTwist)) : 0;
    const swivel = this.cheer ? 13 : 22;
    this.turnedVel += ((face - this.turned) * swivel * swivel - this.turnedVel * 2 * swivel) * STEP;
    this.turned += this.turnedVel * STEP;
    this.trackKick(input, toBed);
    this.foldFor = holding && !twisting ? this.foldFor + STEP : 0;
    this.doing = !holding ? '' : twisting ? 'twist' : down > T.twistSlide ? 'pike' : 'tuck';
    if (twisting) {
      touch.twisted = true;
      this.freeTwist = false;
      this.twistTo = null;
      this.topTwist = 99;
      // Further is faster, and a quick flick counts for more. Tight arms go with a fast twist.
      const slid = clamp((Math.abs(across) - T.twistSlide) / 85, 0, 1), flicked = clamp((Math.abs(this.pace) - 250) / 900, 0, 1);
      this.power = Math.max(slid, this.power * Math.exp(-1.2 * STEP), flicked);
      const wrap = mixPose(POSES.twistWide, POSES.twist, this.power ** 0.6);
      // One arm drops to start the twist and the other follows it down.
      const start = clamp(1 - Math.abs(this.twist - this.startTwist) / 1.5, 0, 1) * (this.style ? 0 : 1);
      wrap.shoulder += 1.1 * start;
      wrap.swing -= 1.1 * start * Math.sign(across);
      wrap.elbow *= 1 - 0.7 * start;
      this.shapeTo(kickOver(wrap, this.kickOut, upright, this.style === 'gainer'), T.poseSpeed * 1.2);
      const rate = T.twistRate * (0.3 + 0.7 * this.power);
      // It winds up rather than starting at full speed, so many twists take height.
      this.twistVel += ((way.path || spins ? 1 : Math.sign(across)) * rate - this.twistVel) * (1 - Math.exp(-4.5 * STEP));
    } else {
      const shape = down > T.twistSlide ? 'pike' : 'tuck';
      const swinging = this.airTime < this.throwUntil && this.vy > 0;
      this.power = 0;
      if (this.closing) this.shapeTo(POSES.shrimp, T.poseSpeed * 1.15);
      else if (holding && !swinging) {
        this.held[shape] += STEP;
        // Sliding up while holding pulls the knees in: a tighter ball spins faster.
        this.squeeze = shape === 'tuck' ? clamp((-down - T.twistSlide * 0.7) / 45, 0, 1) : 0;
        if (this.squeeze > 0.6) this.tightFor += STEP;
        this.fold();
        // Drawn in rather than snapped shut. It counts as smaller a touch sooner than it looks, so the spin still answers the thumb.
        const drawn = clamp(this.foldFor / 0.32, 0, 1);
        if (drawn < 1) this.tucked = Math.max(this.tucked, 0.75 * Math.min(1, this.foldFor / 0.07) * (1 - drawn * drawn));
        this.shapeTo(kickOver(this.folded(shape, toBed), this.kickOut, upright, this.style === 'gainer'), T.poseSpeed * (0.5 + 0.5 * drawn));
      } else if (this.loading && this.vy < 0 && upright && !spins && !this.flat) this.shapeTo(this.picked && this.lean ? this.setFor() : POSES.ready, T.poseSpeed * 0.8);
      else {
        this.shapeTo(kickOver(this.diving ? this.divePose() : this.restingPose(toBed), this.kickOut, upright, this.style === 'gainer'), T.poseSpeed * (this.folds ? 0.6 + 0.4 * clamp(this.openTime / 0.25, 0, 1) : 1), swinging ? 1.5 : undefined);
        if (this.folds) this.openTime += STEP;
      }
      if (this.freeTwist) this.corkTwist();
      else this.settleTwist();
    }
    this.twist += this.twistVel * STEP;

    if (this.diving) this.steerFlat(!holding || this.closing || (twisting && !this.flipping), toBed);
    else {
      if (this.flatAsked < 9 && !this.flipping && toBed > 0.02) { // lie back, or tip forward, in time
        const want = clamp((this.flatLeft / (this.flat ? this.timeToFlat() : toBed)) * this.size(), -7, 7);
        this.momentum += (want - this.momentum) * (1 - Math.exp(-12 * Math.min(1, this.flatAsked / 0.15) * STEP)); // eased into
      }
      this.steerHome(!holding || twisting);
      this.angle += this.spinRate * STEP;
    }
    if (!this.diving && !holding && !this.flipping && this.flatAsked >= 9 && this.vy < 0 && toBed > 0.02) this.lineUp(toBed);
    const flips = Math.floor(Math.abs(this.angle - this.startAngle) / TAU);
    if (this.halfAt > 8 && Math.abs(this.twist - this.startTwist) > Math.PI * 0.8) this.halfAt = Math.abs(this.angle - this.startAngle) / TAU;
    if (flips > this.twistMarks.length) this.twistMarks.push(Math.abs(this.twist - this.startTwist));

    this.vy -= T.gravity * STEP;
    this.x += this.vx * STEP;
    this.y += this.vy * STEP;
    this.joints = this.place();
    if (this.diving) {
      if (this.vy < 0 && lowest(this.joints) <= -CLIFF) this.goIn();
    } else if (this.vy < 0 && lowest(this.joints) <= 0) this.touchDown(input);
  }

  /** Off the edge in full stride, then whatever the flip looks like, then spread out. */
  protected divePose(): Pose {
    const open = mixPose(this.restingPose(9), POSES.flat, this.laid);
    if (this.faced < 0) return open;
    const stride = clamp(1.5 - this.airTime / (this.flipping ? 0.16 : 0.3), 0, 1);
    return mixPose(open, POSES.leap, stride * (!this.flipping ? 1 : this.throwsBack ? 0.35 : 0.5));
  }

  /** The next belly-down angle the way the body is turning, far enough on to stop at. */
  protected nextFlat(): number {
    const { twists } = wayOf(this.style, this.throwsBack);
    const twist = this.freeTwist ? this.startTwist + twists * Math.PI : Math.round((this.twist + this.twistVel * 0.1) / Math.PI) * Math.PI;
    const base = (Math.cos(twist) >= 0 ? 1 : -1) * (Math.PI / 2);
    if (!this.flipping) return base + Math.round((this.angle - base) / TAU) * TAU;
    const dir = Math.sign(this.momentum), room = Math.abs(this.spinRate) * 0.07 - 0.3;
    const turn = (((dir * (base - this.angle) - room) % TAU) + TAU) % TAU;
    return this.angle + dir * (turn + room);
  }

  /** Thrown long and never tucked: a layout, which goes on turning all the way down. */
  protected get longFlip(): boolean {
    return this.flipping && this.held.tuck + this.held.pike < 0.12;
  }

  /**
   * In a dive an open body comes to lie flat, belly down. Out of a tuck that is the next time round. A layout goes round once
   * however high it is, floating so that it lasts, and only a huge swipe makes it go on for as long as there is room.
   */
  protected steerFlat(open: boolean, toBed: number): void {
    const near = (rate: number) => 1 - Math.exp(-rate * STEP);
    if (!open || this.airTime < SWING) {
      this.flatAt = null;
      this.angVel = this.spinRate;
      this.laid += (0 - this.laid) * near(9);
    } else {
      const dir = this.flipping ? Math.sign(this.momentum) : 1, long = this.longFlip, time = toBed - FLAT_BY;
      const own = Math.max(2.5, Math.abs(this.turnRate(this.size(), 1)));
      if (this.flatAt === null) {
        this.flatAt = this.nextFlat();
        if (long && dir * (this.flatAt - this.startAngle) < TAU * 0.6) this.flatAt += dir * TAU;
        if (long && this.threwBig > 0.5) this.flatAt += dir * TAU * Math.max(0, Math.round((own * time - dir * (this.flatAt - this.angle)) / TAU));
      }
      const left = dir * (this.flatAt - this.angle);
      const most = long && !this.closing ? clamp(left / Math.max(0.05, time), own * 0.42, own * 1.6) : Math.max(1.9, Math.abs(this.momentum) * 1.1);
      const lean = this.closing ? -0.3 * this.facing * clamp(1 - toBed * 3, 0, 1) : 0; // feet and hands go in together
      const want = dir * clamp(left * 3.6 + dir * lean * 8, -most, most);
      this.angVel += (want - this.angVel) * near(11);
      if (!this.closing) {
        this.laid += ((Math.abs(left) < 1.1 ? 1 : 0) - this.laid) * near(6);
        if (this.laid > 0.7 || long) this.flatFor += STEP; // spread out either way
      }
    }
    this.angle += this.angVel * STEP;
  }

  /** What the jump was, for naming it. */
  /** What it is called here. */
  protected nameOf(did: TrickInput): string {
    return nameTrick(did);
  }

  protected describe(from: Surface, to: Surface): { did: TrickInput; flips: number; halfTwists: number } {
    const quarters = Math.round(Math.abs(this.angle - this.startAngle) / (TAU / 4));
    const flips = Math.floor((quarters + 1) / 4);
    const turned = Math.abs(this.twist - this.startTwist);
    const halfTwists = Math.max(0, Math.round(turned / Math.PI) - this.flatHalves);
    // Share the twist out between the flips, keeping the total exact.
    const twists: number[] = [];
    for (let i = 0, used = 0; i < Math.max(1, flips); i++) {
      const by = i >= flips - 1 ? halfTwists : Math.min(halfTwists, Math.max(0, Math.round((this.twistMarks[i] ?? turned) / Math.PI) - this.flatHalves));
      twists.push(by - used);
      used = by;
    }
    const { tuck, pike } = this.held;
    const shape: AirShape = Math.max(tuck, pike) < 0.12 ? 'layout' : tuck >= pike ? 'tuck' : 'pike';
    const facedRight = Math.cos(this.startTwist) > 0;
    return {
      flips, halfTwists,
      did: {
        from, to, quarters, twists, shape, stalls: this.stalls, style: this.style, forward: this.angle > this.startAngle === facedRight,
        kick: this.kicks > 0, early: halfTwists === 1 && this.halfAt < 0.42 && tuck > 0.12,
      },
    };
  }

  /** Into the water: folded in time, balled up all the way, or flat. */
  protected goIn(): void {
    const { did, flips, halfTwists } = this.describe('feet', 'feet');
    const folded = this.pose.hip > 1.15, off = Math.abs(offUpright(this.angle)) / DEG;
    const straight = !folded && (off < 28 || off > 152); // feet or head first
    const entry: Entry = folded ? (!this.closing || this.closedAt > 1 ? 'ball' : this.closedAt <= CLOSE.late ? 'perfect' : this.closedAt <= CLOSE.good ? 'good' : 'early')
      : straight ? 'early' : 'slap';
    this.vIn = -this.vy;
    const force = clamp((this.vIn - 8) / 12, 0.45, 1);
    const dive: Dive = {
      name: nameDive(did, Math.cos(this.startTwist) > 0), entry, flips, halfTwists, hold: this.flatFor, force, belly: Math.sin(this.angle) * this.facing > 0,
      score: scoreDive({ entry, hold: this.flatFor, flips, halfTwists, style: !!this.style, kick: this.kicks > 0, force }),
    };
    this.events.push({ type: 'dive', dive, speed: this.vIn, x: this.x });
    this.phase = 'water';
    this.wet = 0;
    if (entry === 'slap') this.ragdoll = new Ragdoll(this.joints, this.vx, this.vy, this.angVel, this.x, this.y, STEP, force, -CLIFF);
  }

  /** Plunge, come up for air, and then it's back to the top. */
  protected stepWater(pressed: boolean): void {
    this.wet += STEP;
    if (this.ragdoll) {
      this.ragdoll.step(STEP, this.tuning.gravity * 1.7);
      this.x = this.ragdoll.joints.pelvis.x;
      this.y = this.ragdoll.joints.pelvis.y;
    } else {
      const up = clamp((this.wet - 0.45) * 2, 0, 1), rest = -CLIFF - 0.42 + 0.05 * Math.sin(this.wet * 4);
      this.vy += ((rest - this.y) * 26 * up - this.vy * (5.5 + 2 * up)) * STEP;
      this.vx *= Math.exp(-3 * STEP);
      this.x += this.vx * STEP;
      this.y += this.vy * STEP;
      this.angVel += (-offUpright(this.angle) * 30 * up - this.angVel * 8) * STEP;
      this.angle += this.angVel * STEP;
      this.settleTwist();
      this.twist += this.twistVel * STEP;
      this.shapeTo(up > 0.2 ? POSES.float : POSES.shrimp, 7);
      this.joints = this.place();
    }
    if (pressed && this.wet > 0.6) this.wet = Math.max(this.wet, UP_AT);
    if (this.wet > UP_AT + OUT) this.restart();
  }

  /** Dropped in above the bed again. */
  restart(): void {
    this.ragdoll = null;
    this.blendFrom = this.before = null;
    this.phase = 'air';
    this.diving = this.closing = this.armed = this.loading = this.swingHeld = this.dropping = this.picked = this.picking = false;
    this.flatAt = this.twistTo = null;
    this.flat = '';
    this.flatAsked = 9;
    this.meantFlat = false;
    this.angle = this.startAngle = this.twist = this.startTwist = this.twistVel = this.momentum = this.angVel = 0;
    this.tilt = this.turned = this.onPath = this.onPathVel = this.tiltVel = this.turnedVel = this.laid = this.lean = this.timing = this.x = this.vx = this.vy = 0;
    this.style = undefined;
    this.surface = 'feet';
    this.jumpHeight = this.tuning.recoverHeight;
    this.y = STAND_COM + 5; // time for the view to get back up here first
    this.pose = { ...POSES.sides };
    this.poseVel = { ...STILL };
    this.airTime = 1;
    this.held = { tuck: 0, pike: 0 };
    this.joints = this.place();
    this.events.push({ type: 'back' });
  }

  /** Goes on with what another one was in the middle of, as when the place changes around it. */
  take(from: Trampoline): void {
    const { tuning, hard, wall } = this;
    Object.assign(this, Object.fromEntries([...Object.keys(new Trampoline(tuning)), 'style'].map((k) => [k, from[k as keyof Trampoline]])), { tuning, hard, wall, events: [] });
    // A throw that was being made was meant for the other place.
    if (this.phase === 'bed' || this.vy < 0) {
      this.loading = this.picked = this.picking = this.dropping = this.kept = false;
      if (!this.flipping || this.phase === 'bed') this.lean = this.timing = 0;
      this.startSwing(0);
    }
    // On its way down to the middle again, and on its feet if there is time for that.
    if (this.phase === 'air') this.vx = -this.x / Math.max(0.3, this.timeToBed());
    if (this.phase !== 'air' || this.flipping || this.flat !== 'back' || Math.abs(this.momentum) > 0.3 || Math.abs(offUpright(this.angle)) > 1.6 * this.timeToBed()) return;
    this.flat = '';
    this.meantFlat = false;
    this.flatAsked = 0;
  }

  protected get throwsBack(): boolean {
    return this.momentum * Math.cos(this.startTwist) < 0;
  }

  /** A tap of the second finger in the air snaps a leg out and back. */
  protected trackKick(input: Controls, toBed: number): void {
    this.kickAge += STEP;
    const tapped = (input.taps ?? 0) !== this.taps;
    this.taps = input.taps ?? 0;
    if (!tapped || this.lying || this.loading || toBed < 0.3 || this.airTime < 0.05 || this.kickAge < 0.3) return;
    this.kicks++;
    this.kickAge = 0;
    this.events.push({ type: 'kick' });
  }

  /** How far out a kicking leg is, 0..1: it snaps, hangs a moment and folds back. */
  protected get kickOut(): number {
    const t = this.kickAge;
    return clamp(t / 0.07, 0, 1) * clamp((0.44 - t) / 0.2, 0, 1);
  }

  /** Is there time for one more whole flip if the jumper tucks up again now? If not, the thumb is getting ready to land. */
  protected roomForAnother(toBed: number): boolean {
    const done = Math.abs(this.angle - this.startAngle) / TAU, { good, flips } = this.outlook();
    // Already heading for a landing: only a whole flip more counts. Otherwise a tuck may be what finishes this one.
    const next = good > 0.6 ? flips + 1 : Math.floor(done + 0.35) + 1;
    return Math.abs(this.momentum) * this.tuning.tuckRatio * toBed * (good > 0.6 ? 1 : 0.8) > (next - done) * TAU;
  }

  /** Tucked or piked this step. Counts a stall when the body hung open since the last time. */
  protected fold(): void {
    if (!this.folds || this.openTime > 0.2) {
      if (this.folds) this.stalls++;
      this.folds++;
    }
    this.openTime = 0;
  }

  protected get axis(): Axis {
    return { lean: this.tilt, side: this.axisSide, path: this.path, at: this.along, much: this.onPath, way: this.pathWay };
  }

  /** How far round the first flip is, 0..1. */
  protected get round(): number {
    return Math.min(1, Math.abs(this.angle - this.startAngle) / TAU);
  }

  /** A tuck or pike. After a kick the legs are still apart, and close on the way in. */
  protected folded(shape: 'tuck' | 'pike', toBed: number): Pose {
    // Folded with no spin and coming down: sit up into it, hands by the hips.
    if (shape === 'pike' && Math.abs(this.momentum) < 0.5 && this.vy < 0) return mixPose(POSES.pike, POSES.seat, clamp(1.6 - toBed * 2.2, 0, 1));
    const t = clamp(this.foldFor / 0.2, 0, 1), into = t * t * (3 - 2 * t);
    const base = mixPose(shape === 'pike' ? { ...POSES.gather, knee: 0.15 } : POSES.gather, shape === 'tuck' && this.squeeze ? mixPose(POSES.tuck, POSES.tight, this.squeeze) : POSES[shape], into);
    if (!this.style) return base;
    const back = this.momentum * Math.cos(this.startTwist) < 0;
    // The leg swings right through before the knees come in. It is for the eye: the spin builds as if they were coming in already.
    const swing = 0.95 * clamp(1.95 - this.round * 3.6, 0, 1), counts = 0.6 * clamp(1.5 - this.round * 3.6, 0, 1);
    this.tucked = swing ? 1 - counts / swing : 0;
    return mixPose(base, flipMove(this.style, back, this.round), swing);
  }

  /** Halves of the turn that are the body swinging round flat, not twist. */
  protected get flatHalves(): number {
    const { path } = wayOf(this.style, this.throwsBack);
    return path ? OFF_AXIS[path].flat : 0;
  }

  /** The twist that comes with a cork, spread over the flip. */
  protected corkTwist(): void {
    const { path } = wayOf(this.style, this.throwsBack);
    if (path) this.twistVel = clamp((this.startTwist + twistAlong(path, this.round) - this.twist) / STEP, -45, 45);
  }

  /** Ease the twist on to the next half turn so the jumper always lands facing the camera plane. */
  protected settleTwist(): void {
    // Lying flat in a dive, only a whole twist leaves the belly down.
    const whole = this.diving && !this.flipping ? TAU : Math.PI, from = whole === TAU ? this.startTwist : 0;
    if (whole === TAU) this.twistTo = null;
    else this.twistTo ??= this.phase === 'air' ? this.startTwist + this.restHalves(0.1) * Math.PI : null;
    const aim = this.twistTo ?? from + Math.round((this.twist + this.twistVel * 0.1 - from) / whole) * whole;
    // With a way still to go it keeps its pace, and does not speed up.
    this.topTwist = Math.max(12, Math.min(this.topTwist, Math.abs(this.twistVel) + 3));
    this.twistVel += (clamp((aim - this.twist) * 130, -21 * this.topTwist, 21 * this.topTwist) - this.twistVel * 21) * STEP;
  }

  /** Hidden help toward feet, or toward flat for a meant drop, within a budget per jump. A stomp is up to the player. */
  protected lineUp(toBed: number): void {
    const T = this.tuning;
    if (toBed > 0.8) return;
    let err = offUpright(this.angle + this.momentum * toBed);
    let slack = T.stomped * 1.3;
    if (this.meantFlat) {
      err -= Math.sign(err) * Math.PI / 2;
      slack = 8;
      if (Math.abs(err) > T.drop * DEG) return;
    } else if (Math.abs(err) > (T.clean + T.assist) * DEG) return;
    const excess = Math.sign(err) * Math.max(0, Math.abs(err) - slack * DEG);
    const nudge = clamp((excess / toBed) * STEP * 1.6, -this.assistLeft, this.assistLeft);
    this.angle -= nudge;
    this.assistLeft -= Math.abs(nudge);
  }

  /** From here the thumb that threw tucks, pikes or twists. */
  protected toTuck(input: Controls): void {
    this.loading = this.swingHeld = false;
    this.dxRef = input.dx;
    this.dyRef = input.dy;
    this.followThrough = this.swing.way || this.swing.lift * 1e-3;
  }

  /** On the way down a swipe chooses the throw, and letting go at the lights times it. Swiping again changes it. */
  protected pick(input: Controls, letGo: boolean, toBed: number): void {
    if (this.kept && input.down && Math.hypot(input.dx, input.dy) < 26) return; // back on the screen, nothing new yet
    if (this.kept && !input.down) return;
    if (this.picked && !this.picking && !this.kept) return;
    if (this.kept) this.picked = false;
    const swiped = (input.down || letGo) && this.trackSwing(input.dx, input.dy);
    if (!swiped) {
      if (letGo && !this.picked) this.release(0); // before touching down: still counts, only softer
      return;
    }
    if (this.swing.lift < 0 && !this.swing.way) {
      if (toBed < 0.4 || this.flipping || this.lying) return this.release(0);
      this.loading = false; // straight down with time to spare is a pike
      this.dxRef = this.dyRef = 0;
      return;
    }
    if (!this.picked) {
      this.picked = this.picking = true;
      this.released = false;
      this.timing = 0;
    }
    // A thumb that has come to rest, or gone, has made up its mind.
    if (letGo || (Math.abs(this.pace) < 120 && Math.abs(this.sinking) < 120)) this.settle();
  }

  /** Turning round upright all by itself, for a kick. */
  protected get spins(): boolean {
    return false;
  }

  /** Chosen for the next bounce while this jump still has the thumb. */
  protected get ahead(): boolean {
    return this.phase === 'air' && this.vy < 0 && this.picked && !this.loading;
  }

  /** A quick flick, thumb gone again, is too short to twist: anywhere on the way down it chooses the next throw. */
  protected flick(input: Controls): void {
    const { touch } = this;
    if (this.loading || this.diving || this.vy >= 0 || touch.age > 0.18 || Math.abs(input.dx) < 32 || Math.abs(input.dx) < Math.abs(input.dy) * 0.75) return;
    this.startSwing(0);
    this.sideways = touch.second;
    this.trackSwing(input.dx, input.dy);
    if (!this.swing.way || this.swing.lift) return this.startSwing(0);
    this.picked = true;
    this.released = false;
    this.timing = 0;
    this.freeTwist = this.freeTwist && !touch.twisted;
    // Whatever twist it had begun swings back.
    const most = 1.2 - Math.abs(this.twist - touch.twist);
    this.twistTo = null;
    this.twistVel = clamp(this.twistVel, -Math.max(0, most) / 0.1, Math.max(0, most) / 0.1);
    this.events.push({ type: 'pick', name: this.thrown, early: true });
  }

  protected settle(): void {
    if (!this.picking) return;
    this.picking = false;
    this.events.push({ type: 'pick', name: this.thrown, early: false });
  }

  protected get swipedAlready(): boolean {
    return this.swing.way !== 0 || this.swing.lift !== 0;
  }

  /** Start reading a swing from a thumb that is already down. If it is on its way somewhere, count that from where it set off. */
  protected startMoving(input: Controls): void {
    const [x, y] = this.still < 0.06 && this.doing !== 'twist' ? this.movedFrom : [input.dx, input.dy];
    this.startSwing(x, y);
  }

  protected startSwing(dx: number, dy = 0): void {
    this.kept = this.picked = this.picking = false;
    this.swing = { hi: dx, lo: dx, x: dx, lead: 0, way: 0, size: 0, dy, lift: 0, sank: false, bent: false, cornerX: dx, cornerY: dy };
    this.slant = this.snap = 0;
    this.sideways = false;
    this.setLean(0);
  }

  /** The thumb is wandering while it waits, not swiping: move the starting point with it. */
  protected drift(by: number, down: number): void {
    this.swing.dy += down;
    this.swing.x += by;
    this.swing.hi += by;
    this.swing.lo += by;
  }

  /** Follow the thumb. True once it has gone far enough to be a swipe rather than a wobble; springing back can't undo it. */
  protected trackSwing(dx: number, dy: number): boolean {
    if (this.kept) {
      if (Math.abs(dx) < 26 && Math.abs(dy) < 26) return true;
      this.startSwing(0);
      this.released = false;
    }
    const s = this.swing;
    s.hi = Math.max(s.hi, dx);
    s.lo = Math.min(s.lo, dx);
    const left = s.hi - dx, right = dx - s.lo, { slideRange, dropSwipe } = this.tuning;
    // Straight up or down is about height, not spin: soak the bounce up, or push for more.
    const rise = dy - s.dy, wide = Math.max(left, right);
    this.snap = Math.max(this.snap, clamp((Math.abs(this.pace) - 700) / 800, 0, 1));
    if (this.trackBend(dx, dy)) {
      // Down and then across: stay low and throw everything into the spin.
      if (!s.bent) {
        s.bent = true;
        s.lift = -1;
        this.slant = 0;
        if (!s.way) this.released = false; // the swipe is what counts for timing
        s.way = s.lead = Math.sign(dx - s.cornerX);
      }
      s.size = Math.max(s.size, slideRange * dropSwipe + 5, (dx - s.x) * s.way);
      this.setLean(s.way * s.size);
      return true;
    }
    if (s.lift) return true;
    if (!s.way && Math.abs(rise) > 32 && Math.abs(rise) > wide * 1.8) {
      s.lift = Math.sign(-rise);
      s.lead = s.size = 0;
      s.hi = s.lo = dx;
      this.setLean(0);
      return true;
    }
    if (!s.way) {
      const far = wide, way = right >= left ? 1 : -1;
      // A quick flick is a flip however short. Only a slow little slide is a drop.
      const speed = Math.abs(dx - this.movedFrom[0]) / Math.max(0.03, this.moving - this.still);
      const flick = far > 15 && speed > 220 && (dx - this.movedFrom[0]) * way > 0;
      const swipe = flick || far > slideRange * (dropSwipe + 0.02);
      if (swipe) s.way = way;
      // A small slide keeps its direction too, unless a real swipe goes the other way.
      if (swipe || (!s.lead && far > slideRange * 0.18)) {
        if (way !== s.lead) s.size = 0;
        s.lead = way;
      }
    }
    s.size = Math.max(s.size, s.lead > 0 ? right : s.lead < 0 ? left : 0);
    if (s.way) s.size = Math.max(s.size, slideRange * dropSwipe + 1);
    if (!s.way) s.size = Math.min(s.size, slideRange * (dropSwipe - 0.01)); // not a swipe yet
    // A thumb swings in an arc, so only a clear slant counts.
    if (s.way && Math.abs(rise) > 20) this.slant = rise / s.size;
    this.setLean(s.lead * s.size);
    return s.way !== 0;
  }

  /** Has the thumb gone down and then turned across? Real thumbs round the corner off, so look for the bend and not the shape. */
  protected trackBend(dx: number, dy: number): boolean {
    const s = this.swing, down = dy - s.dy;
    if (s.bent) return true;
    if (s.lift > 0) return false;
    if (!s.sank) {
      if (down < 16 || down < Math.abs(dx - s.x) * 1.15) return false;
      s.sank = true;
      [s.cornerX, s.cornerY] = [dx, dy];
    }
    const across = Math.abs(dx - s.cornerX), on = Math.abs(dy - s.cornerY);
    // Still heading down or at a slant: the corner is further on. A straight cork swipe never turns one.
    if (across + on > 9 && across < on * 2.2) [s.cornerX, s.cornerY] = [dx, dy];
    return across > 26 && across >= on * 2.6;
  }

  protected setLean(dx: number): void {
    const { minLean, dropSwipe, slideRange } = this.tuning;
    const size = Math.min(1, Math.abs(dx / slideRange));
    // Already lying down, a short swipe has nothing to add: just swing back up.
    this.dropping = size >= 0.18 && size < dropSwipe && !this.lying;
    // Going well past a normal swipe is a big throw: harder, and heading for one flip more if there is room.
    this.big = clamp((Math.abs(dx) - slideRange * 1.5) / (slideRange * 0.6), 0, 1);
    this.lean = size < (this.lying ? dropSwipe : 0.18) ? 0 : Math.sign(dx) * (this.dropping ? 0.35 : minLean + (1 - minLean) * size + 0.35 * this.big);
  }

  /** The spin this jump would leave with, from the swing and from whatever the jumper is lying on. */
  protected throwOf(flight: number): number {
    const { spin, flatSpin } = this.tuning;
    if (this.dropping) return (Math.sign(this.lean) * Math.PI) / 2 / flight;
    // A well-timed swing throws harder.
    // Quick arms at the perfect moment, and height given up, throw harder still.
    const whip = this.timing === 1 ? 1 + this.tuning.whip * this.snap : 1;
    if (this.lean) return this.lean * spin * (0.78 + 0.3 * Math.max(0.4, this.timing)) * whip * this.tradeSpin * (this.lying ? flatSpin : 1);
    return -this.restAngle / flight; // up from a drop: swing back to the feet
  }

  protected styleNow(): Style | undefined {
    if (!this.lean || this.dropping || this.lying) return undefined;
    if (this.sideways) return this.slant > SLANT ? 'raiz' : 'side';
    return Math.abs(this.slant) > SLANT ? (this.slant > 0 ? 'cork' : 'gainer') : undefined;
  }

  protected setMomentum(): void {
    if (this.diving && this.dropping) [this.lean, this.dropping] = [0, false]; // a small slide off the cliff is simply a classic
    this.meantFlat = this.dropping;
    this.style = this.styleNow();
    this.momentum = this.throwOf(this.flightTime);
    this.quick = this.fast;
    this.threwBig = this.big;
    if (this.flipping) this.charge = 0; // used up
    this.freeTwist = wayOf(this.style, this.throwsBack).twists > 0;
  }

  protected touchDown(input: Controls): void {
    const T = this.tuning;
    const off = offUpright(this.angle);
    const err = Math.abs(off) / DEG;
    const folded = this.pose.hip > 1.25;
    const piked = folded && this.pose.knee < 1;
    const from = this.surface;
    let to: Surface = 'feet';
    let grade: Grade =
      err < T.stomped ? 'stomped' : err < T.clean ? 'clean' : err < T.sketchy ? 'sketchy' : 'flop';
    if (piked && err < 48 && !this.hard) {
      to = 'seat';
      grade = 'clean';
    } else if (folded) grade = err < T.clean ? 'sketchy' : 'flop';
    else if (!this.hard && Math.abs(err - 90) < (this.meantFlat || this.flat ? T.drop : T.flat)) {
      to = off * this.facing > 0 ? 'front' : 'back';
      grade = this.meantFlat || this.flat ? 'clean' : 'sketchy';
    }

    const { did, flips, halfTwists } = this.describe(from, to);
    const trick = this.nameOf(did);
    this.vIn = Math.max(2, -this.vy);
    // A turning body's feet meet the bed faster or slower than its middle does.
    const feet = this.before ? (lowest(this.before.joints) - lowest(this.joints)) / STEP : this.vIn;
    this.vDip = clamp(feet, this.vIn * 0.4, this.vIn * 1.6);
    this.events.push({ type: 'touch', speed: this.vIn });
    const crash: Crash | undefined = grade !== 'flop' ? undefined : {
      hit: err > 128 ? 'head' : folded ? 'ball' : err < 62 ? 'feet' : off * this.facing > 0 ? 'front' : 'back',
      force: clamp((this.vIn - 3) / 10 + Math.abs(this.spinRate) / 40, 0.25, 1),
    };
    this.events.push({ type: 'land', grade, trick, did, surface: to, flips, halfTwists, height: this.jumpHeight, tight: this.tightFor > 0.12, over: (off / DEG) * (Math.sign(this.momentum) || 1), crash });
    this.landing = { grade, flips, tip: to === 'feet' ? (off * this.facing) / (T.sketchy * DEG) : 0 };
    this.line = trick && grade !== 'flop' ? this.line + 1 + flips + halfTwists / 2 : trick || grade === 'flop' ? 0 : this.line;
    this.angVel = this.spinRate;
    this.surface = to;

    if (grade === 'flop') {
      this.surface = 'feet';
      this.perfects = 0;
      this.picked = this.picking = false;
      this.ragdoll = this.fall(crash!.force);
      this.charge = 0;
      this.phase = 'flop';
      return;
    }
    this.angle = off;
    this.kickAge = 9;
    if (!this.loading && !this.picked) {
      // Whatever the thumb was doing, holding as you land loads the bed.
      this.startMoving(input);
      this.timing = 0;
      this.loading = input.down;
      this.released = !input.down;
    } else if (this.picked) {
      this.loading = true;
      this.setLean((this.swing.way || this.swing.lead) * this.swing.size); // lying down it takes a longer swipe
      if (!this.lean && !this.swing.lift) this.startMoving(input);
    } else if (input.down) this.trackSwing(input.dx, input.dy);
    else if (this.lying && this.dropping) this.startSwing(input.dx, input.dy);
    this.toBed();
  }

  protected fall(force: number): Ragdoll {
    return new Ragdoll(this.joints, this.vx, this.vy, this.spinRate, this.x, this.y, STEP, force);
  }

  /** The angle to rest at on the bed: upright, or flat on the back or front. */
  protected get restAngle(): number {
    if (this.surface === 'back') return (-Math.PI / 2) * this.facing;
    if (this.surface === 'front') return (Math.PI / 2) * this.facing;
    return 0;
  }

  protected toBed(): void {
    this.phase = 'bed';
    this.kicking = this.heeled = false;
    this.bedTime = this.timeOnBed(this.vIn);
    this.bedDepth = Math.min(0.92, 0.36 + 0.05 * this.vIn) * { feet: 1, seat: 0.6, back: 0.42, front: 0.42 }[this.surface];
    const square = Math.round(this.twist / Math.PI) * Math.PI;
    this.turned += this.twist - square; // what is left of the twist unwinds on the bed
    this.twist = square;
    this.twistVel = 0;
    this.twistTo = null;
    // Contact falls part-way through a step: start that far into the dip instead of snapping back to the surface.
    const under = -lowest(this.place());
    this.sag = clamp(under, 0, 0.06);
    this.bedPhase = this.sag / (this.vDip * this.bedTime * this.give);
    this.y += under - this.sag;
    this.vOut = this.vIn;
    this.joints = this.place();
  }

  /** A flat landing spreads out and stops short. */
  protected get give(): number {
    return this.surface === 'feet' ? 1 : 0.6;
  }

  /** m higher than the bed that this jump starts from. */
  protected get above(): number {
    return 0;
  }

  protected nextHeight(): number {
    const T = this.tuning, h = this.jumpHeight;
    const { grade, flips } = this.landing;
    let next: number;
    // Soaked up: bend the knees and stay low, whatever the timing.
    if (this.swing.lift < 0) return Math.max(Math.min(h, T.lowHeight), h * T.soak);
    if (grade === 'sketchy' || grade === 'flop') next = h * 0.84;
    else if (!this.loading && !this.released) next = h * 0.9;
    else if (this.timing <= 0) next = h * 0.9;
    else {
      const bonus = grade === 'stomped' ? 1.25 : 1;
      const room = 1 - h / T.maxHeight;
      const row = T.pushPerPerfect * Math.min(5, this.perfects);
      // A flip keeps the height you have. Plain bounces climb, and so does a long swipe or a push straight up.
      const flipping = this.lean !== 0 && !this.dropping;
      const wish = flipping ? T.flipLift + (1 - T.flipLift) * this.big : this.swing.lift > 0 ? 1.8 : 1;
      const gain = (this.timing - 0.3) * (T.push + T.pushPerFlip * flips + row) * bonus * room * wish;
      next = h + gain;
    }
    return clamp(next, this.lean && !this.dropping && !this.lying ? T.flipHeight : T.minHeight, T.maxHeight);
  }

  /** The throw: letting go, or swiping, at this point in the bounce. 0 means before touching down. */
  protected release(phase: number): void {
    if (this.released) return;
    const T = this.tuning;
    this.released = true;
    if (this.swing.lift < 0 && !this.swing.way) { // nothing to time
      this.timing = 0.8;
      this.events.push({ type: 'timing', call: 'soft', row: 0, loaded: this.jumpHeight - this.nextHeight() > 1.2 });
      return;
    }
    const off = phase - T.sweetSpot;
    const call: Timing =
      Math.abs(off) < T.perfect ? 'perfect' : Math.abs(off) < T.perfect * 2.2 ? 'good' : off < 0 ? 'early' : 'late';
    this.timing = { perfect: 1, good: 0.8, early: 0.5, late: 0.5, soft: 0.8 }[call];
    this.perfects = call === 'perfect' ? this.perfects + 1 : 0;
    this.events.push({ type: 'timing', call, row: this.perfects });
  }

  protected newTouch(): void {
    this.touch = { age: 0, second: false, twisted: false, idle: false, twist: this.twist, air: false, was: { tuck: 0, pike: 0, folds: 0, stalls: 0, open: 0 } };
  }

  protected stepBed(input: Controls, pressed: boolean, letGo: boolean): void {
    const T = this.tuning;
    if (pressed) {
      this.kept = this.swipedAlready;
      this.settle();
      this.loading = true;
      this.dxRef = this.dyRef = 0;
      this.newTouch(); // what the last one was in the middle of has nothing to do with the next flip
      if (!this.kept) {
        this.released = false;
        this.startSwing(0);
      }
    }
    // The last of a quick flick can arrive in the same frame as the thumb lifting, so read that too.
    if (this.picked) {
      // The feet are down, so what was chosen stands. A swipe still on its way may finish.
      if (this.picking && input.down && this.stillTime && (this.bedPhase < 0.2 || Math.abs(this.pace) > 120)) this.trackSwing(input.dx, input.dy);
      else this.settle();
      if (letGo && this.bedPhase > 0.3) this.release(this.bedPhase); // sooner is just the end of the swipe
    } else if (this.loading && (input.down || letGo)) {
      const swiped = this.trackSwing(input.dx, input.dy);
      if (swiped && !this.released && this.stillTime && this.swing.way && !this.swing.lift && !this.kept) this.picked = this.picking = true;
      else if (swiped || letGo) this.release(this.bedPhase);
    }
    if (this.loading && !this.released) this.timing = this.picked ? 0.65 : 0.4; // holding right through still works

    // Lying down starts lower, so it takes a little more to reach the same height.
    const lift = this.surface === 'feet' ? 0 : 0.8;
    const vOut = Math.sqrt(2 * T.gravity * (this.nextHeight() + lift));
    const before = this.bedPhase;
    this.bedPhase += STEP / this.bedTime;
    if (before < 0.5 && this.bedPhase >= 0.5) this.events.push({ type: 'lowest', loading: this.loading });
    this.vOut += (vOut - this.vOut) * (1 - Math.exp(-22 * STEP)); // the swing changes the jump, not the bed's shape at once
    this.onBed(vOut, input);
    if (this.kicking && !this.heeled && Math.min(this.joints.ankleL.y, this.joints.toeL.y) + this.sag < 0.06) {
      this.heeled = true;
      this.events.push({ type: 'touch', speed: 7 });
    }
    if (this.bedPhase >= 1) {
      this.y += vOut * (this.bedPhase - 1) * this.bedTime; // the part of this step already in the air
      this.joints = this.place();
      this.launch(vOut, input);
    }
  }

  /** What the body does while it is down. */
  protected onBed(vOut: number, input: Controls): void {
    const T = this.tuning;
    // The dip leaves and returns at the speeds of the fall and the jump, so nothing jolts at either end.
    const p = Math.min(1, this.bedPhase), q = p * (1 - p);
    const speed = (v: number) => v * this.bedTime * this.give;
    const middle = speed((this.vDip + this.vOut) / 2), depth = Math.max(this.bedDepth, middle / 7.5);
    this.sag = (speed(this.vDip) * (1 - p) + speed(this.vOut) * p) * q + (16 * depth - 4 * middle) * q * q;
    if (this.hard) this.sag = this.gives * Math.min(0.1, 0.03 + 0.012 * this.vIn) * Math.sin(Math.PI * p); // the legs do the bending
    const push = Math.sin(Math.PI * p) ** 2;

    const rising = this.bedPhase > 0.5;
    if (this.surface === 'feet') {
      this.shapeTo(this.bedPose(p, push, rising), 22, rising ? 0.75 : 1);
    } else {
      // A kaboom is thrown by driving the heels into the bed.
      const kaboom = this.surface === 'back' && this.lean * this.facing < 0 && this.bedPhase > 0.3;
      const lie = { seat: POSES.seat, back: POSES.onBack, front: POSES.onFront }[this.surface];
      this.shapeTo(kaboom ? POSES.heels : lie, 24, 1);
      this.kicking = kaboom;
    }
    // Settle while sinking, then turn into the flip on the way up so it leaves the bed already moving.
    // About to leave the edge, the whole body tips out over it, pushing from the feet.
    const out = this.armed ? clamp((this.bedPhase - 0.42) / 0.5, 0, 1) : 0;
    const rest = this.restAngle + (this.lean < 0 ? 0.16 : 0.42) * out * out, off = rest - this.angle;
    if (!rising) this.angVel += (off * 225 - 30 * this.angVel) * STEP;
    else {
      const t = 2 * this.bedPhase - 1, ramp = t * t * (3 - 2 * t);
      const want = this.throwOf((2 * vOut) / T.gravity) * ramp + off * 10 * (1 - ramp);
      this.angVel += (want + (this.armed && !this.lean ? 1.1 * ramp : 0) - this.angVel) * (1 - Math.exp(-30 * STEP));
    }
    this.angle += this.angVel * STEP;
    if (out) this.x += 1.5 * out * STEP;
    this.tilt *= Math.exp(-20 * STEP);
    this.turned *= Math.exp(-20 * STEP);
    this.onPath *= Math.exp(-20 * STEP);
    this.onPathVel = this.tiltVel = this.turnedVel = 0;
    this.taps = input.taps ?? 0; // on the bed it means sideways, not a kick
    this.x += (this.slide() + this.stagger) * STEP;
    this.rest();
    this.joints = this.place();
  }

  /** How springy a hard floor is, 0 for solid ground. */
  protected get gives(): number {
    return 1;
  }

  /** The shape to be in on the feet, `p` of the way through. */
  protected bedPose(p: number, push: number, rising: boolean): Pose {
    // Arms go back as the bed sinks and swing through as it rises, toward wherever the thumb is going.
    const way = this.lean * this.facing;
    const set = this.picked && way !== 0 && !this.dropping; // chosen in time to set the feet; anything later leaves from both
    let throwTo = this.dropping || !way ? POSES.open : way < 0 ? POSES.setBack : POSES.reachUp;
    if (this.armed && this.facing > 0) throwTo = mixPose(throwTo, POSES.leap, way < 0 ? 0.35 : way > 0 ? 0.6 : 1);
    let target: Pose;
    if (set && !(this.armed && !this.styleNow())) {
      target = windUp(this.styleNow(), way < 0, push, clamp(this.bedPhase * 2 - 1, 0, 1));
      if (this.hard && !this.styleNow()) target.shoulder = Math.max(target.shoulder, 2);
    } else {
      target = mixPose(rising ? throwTo : POSES.ready, POSES.crouch, push * (this.loading ? 1 : 0.5));
      if (rising) target.shoulder = throwTo.shoulder;
      if (this.hard) [target.shoulder, target.elbow] = [rising ? 2.95 : 2.15, 0.3]; // no time to swing them: they stay up by the ears
    }
    const { tip = 0, grade } = this.landing, rough = grade === 'sketchy';
    if ((rough || Math.abs(tip) > 0.25) && p < 0.8) { // arms and hips save it
      const left = clamp((0.8 - p) * 4, 0, 1);
      target = mixPose(target, catchPose(target, rough ? Math.sign(tip || 1) * Math.max(0.7, Math.abs(tip)) : tip, rough, p * this.bedTime), left);
    } else if (grade === 'stomped' && this.landing.flips && !rising) { // nailed: the chest stays up
      target.spine -= 0.22 * push;
      target.look -= 0.25;
    }
    return target;
  }

  /** On the bed the lowest part of the body rides the dip. */
  protected rest(): void {
    this.y = 0;
    this.y = -lowest(this.place()) - this.sag;
  }

  /** m/s of a step to keep its balance, the way it was falling. */
  protected get stagger(): number {
    const { grade, tip = 0 } = this.landing;
    return grade === 'sketchy' && this.surface === 'feet' && !this.hard && !this.armed ? 1.1 * clamp(tip * 1.3, -1, 1) * this.facing * Math.max(0, 1 - this.bedPhase * 2) : 0;
  }

  /** m/s along while the feet are down. */
  protected slide(): number {
    return this.vx * 0.3;
  }

  protected launch(vOut: number, input: Controls): void {
    const T = this.tuning;
    const height = this.nextHeight();
    this.given = this.stored;
    this.charge = this.swing.lift < 0 ? Math.max(0, this.jumpHeight - height) : 0; // kept for the next jump, unless this one flips
    if (this.timing < 0.45) this.perfects = 0; // no press, or held right through
    this.flat = '';
    this.flatAsked = 9;
    this.touch.air = false;
    this.react(height);
    this.events.push({ type: 'launch', height, timing: this.timing, lean: this.lean, dropping: this.dropping, fast: this.fast });
    this.phase = 'air';
    this.jumpHeight = height;
    this.vy = vOut;
    this.sag = 0;
    this.airTime = 0;
    this.startAngle = this.restAngle;
    this.startTwist = this.twist;
    this.twistTo = null;
    this.twistMarks = [];
    this.held = { tuck: 0, pike: 0 };
    this.assistLeft = T.assist * DEG;
    this.aim = null;
    this.steer = this.steerTo = 1;
    // Time until the feet, or a flat body, would meet the bed again.
    const drop = (this.dropping ? 0.8 : 0) - (this.surface === 'feet' ? 0 : 0.8) + this.above;
    this.flightTime = (vOut + Math.sqrt(vOut * vOut + 2 * T.gravity * drop)) / T.gravity;
    this.swung = this.lean !== 0;
    this.swingHeld = false;
    this.throwUntil = SWING;
    this.folds = this.stalls = this.openTime = this.kicks = 0;
    this.halfAt = this.kickAge = 9;
    this.squeeze = this.tightFor = 0;
    this.diving = this.armed;
    if (this.diving) {
      this.surface = 'feet';
      this.flightTime = (vOut + Math.sqrt(vOut * vOut + 2 * T.gravity * CLIFF)) / T.gravity;
      this.laid = this.flatFor = 0;
      this.flatAt = null;
      this.closing = false;
    }
    this.setMomentum();
    // Drift a little toward the lean, never off the bed.
    // A gainer or a webster travels the other way from its spin.
    this.vx = (this.lean * (this.style === 'gainer' ? -0.7 : 0.45) - this.x) / this.flightTime;
    if (this.diving) this.vx = Math.max(2.1, (5.6 * T.gravity) / (2 * vOut)); // past the edge well before it is level with it
    this.loading = this.loading && input.down;
    if (!this.loading) this.lean = 0;
    this.armed = false;
  }

  /** A jump with nothing thrown in it is a chance to enjoy the last few, or to get over them. */
  protected react(height: number): void {
    const plain = !this.lean && !this.swing.lift && !this.armed && this.surface === 'feet' && height > 1.7, { grade } = this.landing;
    this.cheer = !plain ? '' : this.fell ? 'shake' : grade === 'sketchy' ? 'phew' : this.line >= 5 ? CHEERS[this.cheered++ % CHEERS.length] : '';
    if (plain || this.lean) this.fell = false;
    if (plain) this.line = 0;
  }

  protected getUp(): void {
    this.fell = true;
    this.line = 0;
    this.toBed();
  }

  protected stepFlop(pressed: boolean): void {
    const doll = this.ragdoll!;
    doll.step(STEP, this.tuning.gravity * 1.7);
    if (doll.hit) this.events.push({ type: 'slam', force: clamp(doll.hit / 9, 0.1, 1) });
    this.sag = doll.sag;
    this.x = doll.joints.pelvis.x;
    this.y = doll.joints.pelvis.y;
    const settling = doll.joints.pelvis.y < 0.35 && doll.velocityY(STEP) < 0;
    const ready = (doll.time > 1 + 0.6 * doll.force && (doll.downFor > 0.1 + 0.4 * doll.force || doll.time > 2.1)) || (pressed && doll.time > 0.45);
    if (!(ready && settling) && doll.time < 3.2) return;

    this.blendFrom = doll.joints;
    this.blend = 1;
    this.ragdoll = null;
    this.angle = this.tilt = this.turned = this.onPath = this.onPathVel = this.tiltVel = this.turnedVel = 0;
    this.style = undefined;
    if (!this.hard) this.x = clamp(this.x, -1, 1);
    this.vx = 0;
    this.pose = { ...POSES.crouch };
    this.poseVel = { ...STILL };
    this.angVel = 0;
    this.jumpHeight = clamp(this.jumpHeight * 0.4, this.tuning.startHeight, this.tuning.recoverHeight);
    this.vIn = this.vDip = Math.sqrt(2 * this.tuning.gravity * this.jumpHeight);
    this.landing = { grade: 'clean', flips: 0 };
    this.loading = false;
    this.lean = 0;
    this.timing = 0;
    this.released = true;
    this.getUp();
    this.events.push({ type: 'recover' });
  }
}
