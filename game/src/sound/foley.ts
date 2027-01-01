import type { Trampoline } from '../sim/trampoline';
import { SCENE } from '../render/scenery';
import { SKY } from '../render/weather';
import { LIST } from './list';
import type { Held, Mixer } from './mixer';
import { AIRS, type Air } from './places';

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export type Place = 'bed' | 'cliff' | 'floor';

/** The sounds of the body itself, heard by watching it move: air, cloth, feet. And of the place, by how high up it is. */
export class Foley {
  private was: { angle: number; twist: number; folded: boolean; feet: number; phase: string; vy: number } | null = null;
  private wind: Held;
  private under: Held;
  private air: Air = AIRS.lake;
  private at = ''; // the scene that is heard
  private low!: Held;
  private high?: Held;
  private sea!: Held;
  private rain: Held;
  private windAt = 0;
  private rounds = 0; // times round since the feet left, over and across. Each is heard less than the last
  private bird = 3; // s until the next call

  constructor(private mix: Mixer) {
    this.wind = mix.hold('wind', 'world', { tone: 500 });
    this.wind.tone!.type = 'bandpass';
    this.wind.tone!.Q.value = 0.7;
    this.under = mix.hold('under', 'near');
    this.rain = mix.hold('rain', 'far');
    this.arrive();
  }

  /** What was heard of the last place fades, and this one is heard instead. */
  private arrive(): void {
    const { mix, air, at } = this;
    if (at) {
      for (const h of [this.low, this.high, this.sea]) h?.stop(0.4);
      const gone = LIST[air.low].pack;
      setTimeout(() => { if (LIST[this.air.low].pack !== gone) mix.forget(gone); }, 4000);
    }
    this.at = SCENE.id;
    const now = (this.air = AIRS[SCENE.id] ?? AIRS.lake);
    this.low = mix.hold(now.low, 'far');
    this.high = now.high && mix.hold(now.high, 'far');
    this.sea = mix.hold('sea', 'far', { rate: now.thick });
    this.bird = 3;
    mix.open = now.lid;
    if (!this.sunk) mix.close(now.lid, 0.3);
  }

  /** After a jump in time nothing should be heard of what was skipped. */
  cut(): void {
    this.was = null;
  }

  /** One frame, `dt` s of the body's time after the last, going by at `pace`. */
  follow(sim: Trampoline, dt: number, pace: number): void {
    const { mix } = this, { phase, angle, twist, vy } = sim, pan = clamp((sim.x - (sim.hard ? sim.x : 0)) * 0.3, -0.6, 0.6);
    const hip = sim.pose.hip, was = this.was, folded = was?.folded ? hip > 0.75 : hip > 1.35, feet = sim.feetDown;
    this.was = { angle, twist, folded, feet, phase, vy };
    const deep = phase === 'water' && sim.soaked > 0.04;
    if (was && deep !== (this.sunk ?? false)) this.dip(deep);
    const slow = 0.62 + 0.38 * pace; // slowed down, everything is lower
    const speed = phase === 'air' ? Math.hypot(sim.vx * 0.5, vy) : sim.hard && phase === 'run' ? Math.abs(sim.vx) * 0.5 : 0;
    if (!was || dt <= 0 || Math.abs(angle - was.angle) > 2.5) {
      if (dt <= 0) this.wind.level(0, 0.05);
      return;
    }
    const spin = Math.abs(angle - was.angle) / dt, turn = Math.abs(twist - was.twist) / dt, air = phase === 'air';
    const rush = clamp(speed / (sim.diving ? 20 : 15)), blow = air ? clamp(rush ** 1.6 * (sim.diving ? 1 : 0.6) + spin * 0.007) : rush * 0.15;
    this.wind.level(blow * 0.3 * this.air.rush, 0.14);
    const tone = (240 + 560 * rush + 10 * spin) * slow;
    if (Math.abs(tone - this.windAt) > this.windAt * 0.03) this.wind.tone!.frequency.setTargetAtTime((this.windAt = tone), mix.now, 0.1);

    if (!air) this.rounds = 0;
    else {
      // Once every time round the air goes past. Only the first is really heard: a long spin settles into the wind.
      const less = 0.6 ** this.rounds;
      const round = (at: number) => Math.floor(at / (2 * Math.PI) + 0.4), rolls = round(angle), turns = round(twist);
      if (rolls !== round(was.angle) && spin > 2) {
        const v = clamp(spin / 13);
        mix.play('swish', { gain: (0.2 + 0.45 * v) * less, rate: (0.72 + 0.24 * v) * slow, pan: pan + (rolls % 2 ? 0.25 : -0.25), wet: 0.12 });
        this.rounds++;
      }
      if (turns !== round(was.twist) && turn > 2.5) {
        const v = clamp(turn / 26);
        mix.play('twist', { gain: (0.18 + 0.32 * v) * less, rate: (0.76 + 0.2 * v) * slow, pan: pan + (turns % 2 ? 0.3 : -0.3), wet: 0.12 });
        this.rounds++;
      }
      if (folded !== was.folded) mix.play(folded ? 'fold' : 'open', { gain: folded ? 0.5 : 0.4 + 0.02 * Math.min(10, spin), rate: (0.9 + 0.01 * Math.min(12, spin)) * slow, pan, wet: 0.14 });
    }
    if (sim.hard && phase !== 'air') for (const bit of [1, 2]) {
      if (feet & bit && !(was.feet & bit)) mix.play('step', { gain: 0.4 + 0.07 * Math.abs(sim.vx), rate: (0.94 + Math.random() * 0.12) * slow, pan: bit > 1 ? 0.14 : -0.14, wet: 0.08 });
    }
  }
  private sunk = false;

  /** In or out of the water, with everything above it shut out. */
  private dip(deep: boolean): void {
    this.sunk = deep;
    this.under.level(deep ? 1 : 0, deep ? 0.12 : 0.25);
    this.mix.close(deep ? 420 : this.mix.open, deep ? 0.05 : 0.12);
    if (!deep) this.mix.play('surface', { wet: 0.2 });
  }

  /** `up` is m above the ground. The day gets later the higher it is seen from. `flow` is 0..1: the better it goes, the more there is to hear. */
  around(place: Place, up: number, dt: number, flow: number): void {
    if (SCENE.id !== this.at) this.arrive();
    const { air } = this, at = (lo: number, hi: number) => clamp((up - lo) / (hi - lo)), low = 1 - at(3, 10), cliff = place === 'cliff', alone = air.low === 'sea';
    this.rain.level(SKY.rain * (0.25 + 0.75 * low), 0.6);
    this.low.level(alone ? 0.5 + 0.5 * low : (1 + 0.5 * SKY.gust) * (cliff ? 0.35 + 0.3 * low : 0.55 + 0.45 * low), 0.6);
    this.high?.level(cliff ? 0 : at(4, 9), 0.7);
    this.sea.level(cliff && !alone ? air.sea * (0.5 + 0.5 * low) : 0, 0.9);
    if (!air.call || (this.bird -= dt * (0.7 + 1.1 * flow)) > 0) return;
    this.bird = air.every * (0.6 + 0.8 * Math.random());
    if (SKY.rain < 0.3) this.sing((cliff ? 0.5 : 0.8) * (0.3 + 0.7 * low) * (0.6 + 0.4 * Math.random()), 0, low < 0.3);
  }
  /** Whatever lives here calls once, if anything does. */
  sing(gain: number, after = 0, late = false): void {
    const { call, late: other } = this.air, name = late && other ? other : call;
    if (name) this.mix.play(name, { gain, after, rate: 0.95 + Math.random() * 0.08, pan: Math.random() * 1.6 - 0.8, wet: 0.3, bus: 'far' });
  }
  /** What a good landing stirs up off the ground. */
  stir(gain: number, rate: number, after: number): void {
    this.mix.play(this.air.stir, { gain, rate, after, wet: 0.25 });
  }
  /** Something fell. Nothing calls for a bit. */
  hush(): void {
    this.bird = 7;
  }
}
