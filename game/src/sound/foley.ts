import type { Trampoline } from '../sim/trampoline';
import type { Held, Mixer } from './mixer';

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export type Place = 'bed' | 'cliff' | 'floor';

/** The sounds of the body itself, heard by watching it move: air, cloth, feet. And of the place, by how high up it is. */
export class Foley {
  private was: { angle: number; twist: number; folded: boolean; feet: number; phase: string; vy: number } | null = null;
  private wind: Held;
  private under: Held;
  private places: Record<'meadow' | 'dusk' | 'sea' | 'glass', Held>;
  private bird = 2;

  constructor(private mix: Mixer) {
    this.wind = mix.hold('wind', 'world', { tone: 500 });
    this.wind.tone!.type = 'bandpass';
    this.wind.tone!.Q.value = 0.7;
    this.under = mix.hold('under', 'near');
    this.places = { meadow: mix.hold('meadow', 'far'), dusk: mix.hold('dusk', 'far'), sea: mix.hold('sea', 'far'), glass: mix.hold('glass', 'music') };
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
    const rush = clamp(speed / (sim.diving ? 20 : 15)), blow = air ? clamp(rush ** 1.6 * (sim.diving ? 1 : 0.6) + spin * 0.018) : rush * 0.15;
    this.wind.level(blow * 0.62, 0.05);
    this.wind.tone!.frequency.setTargetAtTime((260 + 900 * rush + 55 * spin) * slow, mix.now, 0.06);

    if (air) {
      // Once every half turn something sweeps past: quicker, higher and louder the faster it goes.
      if (Math.floor(angle / Math.PI + 0.3) !== Math.floor(was.angle / Math.PI + 0.3) && spin > 1.4) {
        const v = clamp(spin / 13);
        mix.play('swish', { gain: 0.25 + 1.05 * v ** 1.2, rate: (0.72 + 0.75 * v) * slow, pan: pan + (Math.floor(angle / Math.PI + 0.3) % 2 ? 0.28 : -0.28), wet: 0.1 });
      }
      if (Math.floor(twist / Math.PI + 0.5) !== Math.floor(was.twist / Math.PI + 0.5) && turn > 2.5) {
        const v = clamp(turn / 26);
        mix.play('twist', { gain: 0.3 + 0.9 * v, rate: (0.8 + 0.6 * v) * slow, pan: pan + (Math.floor(twist / Math.PI + 0.5) % 2 ? 0.35 : -0.35), wet: 0.1 });
      }
      if (folded !== was.folded) mix.play(folded ? 'fold' : 'open', { gain: folded ? 0.75 : 0.55 + 0.05 * Math.min(10, spin), rate: (0.92 + 0.02 * Math.min(12, spin)) * slow, pan, wet: 0.14 });
    }
    if (sim.hard && phase !== 'air') for (const bit of [1, 2]) {
      if (feet & bit && !(was.feet & bit)) mix.play('step', { gain: 0.6 + 0.1 * Math.abs(sim.vx), rate: (0.94 + Math.random() * 0.12) * slow, pan: bit > 1 ? 0.14 : -0.14, wet: 0.08 });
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

  /** `up` is m above the ground. The day gets later the higher it is seen from. */
  around(place: Place, up: number, dt: number): void {
    const { meadow, dusk, sea, glass } = this.places, at = (lo: number, hi: number) => clamp((up - lo) / (hi - lo));
    const low = 1 - at(2.5, 9);
    meadow.level(place === 'cliff' ? 0.4 * low : 0.35 + 0.65 * low, 0.4);
    sea.level(place === 'cliff' ? 0.45 + 0.55 * low : 0, 0.7);
    dusk.level(place === 'cliff' ? 0 : at(4, 8) * (1 - 0.7 * at(10, 15)), 0.5);
    glass.level(0.9 * at(6, 13), 0.4);
    if ((this.bird -= dt) > 0) return;
    this.bird = 2.2 + Math.random() * 6;
    if (low > 0.25) this.mix.play(place === 'cliff' ? 'gull' : 'bird', { gain: (0.45 + 0.55 * Math.random()) * low, rate: 0.94 + Math.random() * 0.12, pan: Math.random() * 1.6 - 0.8, wet: 0.35, bus: 'far' });
  }
}
