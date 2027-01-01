import type { Trampoline } from '../sim/trampoline';
import { SCENE } from '../render/scenery';
import { SKY } from '../render/weather';
import type { Held, Mixer } from './mixer';

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export type Place = 'bed' | 'cliff' | 'floor';

/** The sounds of the body itself, heard by watching it move: air, cloth, feet. And of the place, by how high up it is. */
export class Foley {
  private was: { angle: number; twist: number; folded: boolean; feet: number; phase: string; vy: number } | null = null;
  private wind: Held;
  private under: Held;
  private places: Record<'meadow' | 'dusk' | 'sea' | 'rain', Held>;
  private rounds = 0; // times round since the feet left, over and across. Each is heard less than the last
  private bird = 3; // s until the next one sings

  constructor(private mix: Mixer) {
    this.wind = mix.hold('wind', 'world', { tone: 500 });
    this.wind.tone!.type = 'bandpass';
    this.wind.tone!.Q.value = 0.7;
    this.under = mix.hold('under', 'near');
    this.places = { meadow: mix.hold('meadow', 'far'), dusk: mix.hold('dusk', 'far'), sea: mix.hold('sea', 'far'), rain: mix.hold('rain', 'far') };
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
    this.wind.level(blow * 0.3, 0.14);
    this.wind.tone!.frequency.setTargetAtTime((240 + 560 * rush + 10 * spin) * slow, mix.now, 0.1);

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
    this.mix.close(deep ? 420 : 20000, deep ? 0.05 : 0.12);
    if (!deep) this.mix.play('surface', { wet: 0.2 });
  }

  /** `up` is m above the ground. The day gets later the higher it is seen from. `flow` is 0..1: the better it goes, the more the birds join in. */
  around(place: Place, up: number, dt: number, flow: number): void {
    const { meadow, dusk, sea, rain } = this.places, at = (lo: number, hi: number) => clamp((up - lo) / (hi - lo));
    const low = 1 - at(3, 10), { sound } = SCENE, shore = place === 'cliff' || sound === 'sea', day = sound === 'meadow';
    rain.level(SKY.rain * (0.25 + 0.75 * low), 0.6);
    meadow.level((1 + 0.7 * SKY.gust) * (shore ? (day ? 0.3 : 0.12) * low : day ? 0.5 + 0.5 * low : sound === 'wind' ? 0.45 : 0.15), 0.6);
    sea.level(shore ? 0.5 + 0.5 * low : 0, 0.9);
    dusk.level(shore ? 0 : sound === 'night' ? 1 : day ? at(4, 9) : 0, 0.7);
    if ((this.bird -= dt * (0.7 + 1.1 * flow)) > 0) return;
    this.bird = 5 + Math.random() * 7;
    if (low > 0.25 && day && SKY.rain < 0.3) this.sing((shore ? 0.5 : 0.8) * low * (0.6 + 0.4 * Math.random()));
  }
  sing(gain: number, after = 0): void {
    this.mix.play('bird', { gain, after, rate: 0.95 + Math.random() * 0.08, pan: Math.random() * 1.6 - 0.8, wet: 0.3, bus: 'far' });
  }
  /** Something fell. Nobody sings for a bit. */
  hush(): void {
    this.bird = 7;
  }
}
