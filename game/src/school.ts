import type { Floor } from './sim/floor';
import { Spot } from './sim/spot';
import { STEP, type Controls, type Trampoline } from './sim/trampoline';

/** What the thumb should be doing, and how it is drawn. */
export type Cue = { show: 'press' | 'held' | 'lift' | 'swipe'; text: string; way?: number } | null; // `way`: degrees round from a swipe to the right

/** A pass to watch: '' lets go at the lights with no swipe. */
const PASS = ['', '', 'swipe'];
const SWIPE = 80; // px
/** And on the grass: two corks, one leg to the next, and a backflip to end on. */
const SESSION: [x: number, y: number, text: string][] = [[-SWIPE, SWIPE, 'Swipe left and down for a cork'], [-SWIPE, SWIPE, 'Hold again in the air. Same swipe'], [-SWIPE, 0, 'Swipe left for a flip']];
/** How many of the floor's lessons come with a thumb to copy and time that waits. */
export const GUIDED = 3;
/** The same for the trampoline: letting go at the lights, picking a flip, and tucking it round. */
export const FIRST = 3;
const PATIENCE = 4; // s time waits for one thing before going on without it

/**
 * The first go on the spring floor. First she does a pass by herself, with the thumb that does it drawn beside her. Then it
 * is the player's turn, and time slows right down at each thing there is to do until they have done it.
 */
export class School {
  /** She is showing how it goes, and the player is watching. */
  watching = false;
  private grass = false;
  /** How fast time runs. */
  pace = 1;
  cue: Cue = null;
  private n = 0; // moves done
  private since = 0; // s the thumb has been down for this one
  private let = false; // gone for this landing
  private at = 0;
  private after = 0;
  private waited = 0;

  watch(grass = false): void {
    Object.assign(this, { grass, watching: true, pace: 0.7, cue: null, n: 0, since: 0, let: false, at: 0, after: 0 });
  }

  stop(): void {
    this.watching = false;
    this.pace = 1;
    this.cue = null;
  }

  /** The pass is over and has been looked at. */
  get shown(): boolean {
    return this.watching && this.after > 1.3;
  }

  /** What the thumb that shows the pass does next. */
  told(sim: Floor): Controls {
    const c: Controls = { down: false, dx: 0, dy: 0 }, { phase } = sim, move = PASS[this.n], next = this.grass ? SESSION[this.n] : undefined;
    this.at += STEP;
    if (phase !== 'bed') this.let = false;
    if (phase === 'stand') {
      if (this.n) {
        this.after += STEP;
        this.cue = null;
      } else {
        c.down = this.at > 1;
        this.cue = { show: 'press', text: 'Hold to run' };
      }
      return c;
    }
    if (this.grass && next && (phase !== 'air' || (sim.vy < 0 && sim.height < 1.2))) { // coming down, or running up to it
      if (this.let) return c;
      this.since += STEP;
      c.down = true;
      const k = Math.min(1, Math.max(0, this.since - 0.1) / 0.16);
      [c.dx, c.dy] = [next[0] * k, next[1] * k];
      this.cue = { show: 'swipe', text: next[2], way: next[1] ? 135 : 180 };
      if (phase === 'bed' && sim.countdown >= 1) {
        [c.down, c.dx, c.dy, this.let, this.since] = [false, 0, 0, true, 0];
        this.n++;
        this.cue = { show: 'lift', text: 'Let go when the lights meet' };
      }
      return c;
    }
    if (this.grass && phase === 'air' && next) return c;
    if (phase === 'air') {
      c.down = sim.airTime > 0.25 && sim.airTime < 0.62;
      this.cue = c.down ? { show: 'held', text: 'Hold to tuck' } : sim.airTime < 0.25 ? this.cue : { show: 'lift', text: 'Thumb off to stick it' };
      return c;
    }
    if (this.grass || move === undefined || this.let) return c;
    if (phase === 'link' && sim.left > 0.4) {
      if (sim.left < 0.5) this.cue = { show: 'press', text: 'Hold again' };
      return c;
    }
    this.since += STEP;
    c.down = true;
    if (move) c.dx = SWIPE * Math.min(1, Math.max(0, this.since - 0.1) / 0.16);
    this.cue = move ? { show: 'swipe', text: 'Swipe right to flip' } : { show: 'held', text: 'Hold' };
    if (phase === 'bed' && sim.countdown >= 1) {
      c.down = false;
      this.let = true;
      this.since = 0;
      this.n++;
      this.cue = { show: 'lift', text: 'Let go when the lights meet' };
    }
    return c;
  }

  /** The first bounces. Time slows at each thing to do, so the very first flip can be landed by following along. */
  bounce(sim: Trampoline, lesson: number, down: boolean, real: number): void {
    const { phase, countdown: close } = sim;
    let pace = 1, cue: Cue = null;
    if (lesson < FIRST && phase === 'air' && sim.spinning && lesson === 2 && sim.airTime > 0.1) {
      const { good, flips } = sim.outlook(), round = flips >= 1 && good > 0.8;
      if (down && round) [cue, pace] = [{ show: 'lift', text: 'Let go!' }, 0.05];
      else if (down) [cue, pace] = [{ show: 'held', text: 'Hold the tuck' }, 0.8];
      else if (!round && !sim.nearBed) [cue, pace] = [{ show: 'press', text: 'Hold to tuck' }, 0.08];
    } else if (lesson < FIRST && (phase === 'bed' || (phase === 'air' && sim.vy < 0 && close > 0)) && sim.surface === 'feet') {
      const flip = lesson > 0, wait = sim.nearBed ? 0.05 : 0.5;
      if (!down) {
        if (phase === 'air') [cue, pace] = [{ show: 'press', text: flip && !sim.next ? 'Hold, then swipe right' : 'Hold' }, wait];
      } else if (flip && !sim.next && phase === 'air') [cue, pace] = [{ show: 'swipe', text: 'Swipe right to flip' }, wait];
      else if (close < 0.97) [cue, pace] = [{ show: 'held', text: 'Keep holding' }, 1 - 0.65 * Math.max(0, (close - 0.55) / 0.42)];
      else [cue, pace] = [{ show: 'lift', text: 'Let go!' }, 0.03];
    }
    // It does not wait for ever: someone just looking at it still sees bounces.
    if (pace > 0.1) this.waited = 0;
    else if ((this.waited += real) > PATIENCE) pace = 1;
    if (lesson < FIRST || this.pace < 0.99) this.settle(cue, pace, real);
    else this.stop();
  }
  private settle(cue: Cue, pace: number, real: number): void {
    this.cue = cue?.text ? cue : null;
    this.pace += (pace - this.pace) * (1 - Math.exp(-(pace < this.pace ? 26 : 14) * real));
  }

  /** The player's turn. `lesson` is what they are on, `picked` that a flip has been chosen. */
  guide(sim: Floor, lesson: number, down: boolean, real: number): void {
    const { phase } = sim, flip = lesson === 2 && (phase === 'link' || sim.moves > 0), close = sim.countdown;
    let pace = 1, cue: Cue = null;
    if (lesson < GUIDED && sim instanceof Spot) {
      // Running up to the first one, or coming down from it to go on.
      const falls = phase === 'air' && sim.vy < 0 && sim.height < 1.1, swipe = lesson > 0, asks = phase === 'run' || (falls && lesson === 2) || (phase === 'bed' && !sim.thrownNow);
      if (phase === 'stand') cue = { show: 'press', text: sim.at < 1.1 ? '' : 'Hold to run' };
      else if (asks && !down) {
        if (falls) [cue, pace] = [{ show: 'press', text: 'Hold again, then swipe' }, sim.nearBed ? 0.05 : 0.5];
      } else if (asks && swipe && !sim.chosen) [cue, pace] = [{ show: 'swipe', text: 'Swipe left and down', way: 135 }, phase === 'run' && sim.left > 0.4 ? 0.6 : 0.05];
      else if (asks && close < 0.97) [cue, pace] = [{ show: 'held', text: 'Keep holding' }, 1 - 0.65 * Math.max(0, (close - 0.55) / 0.42)];
      else if (asks) [cue, pace] = [{ show: 'lift', text: 'Let go!' }, 0.03];
    } else if (lesson < GUIDED) {
      if (phase === 'stand') cue = { show: 'press', text: sim.at < 1.1 ? '' : 'Hold to run' };
      else if (phase === 'run' || phase === 'link' || (phase === 'bed' && !sim.thrownNow)) {
        const land = phase === 'bed' ? 0 : sim.left;
        if (!down && phase === 'link' && lesson > 0) {
          cue = { show: 'press', text: flip ? 'Hold, then swipe right' : 'Hold again' };
          pace = land > 0.3 ? 0.55 : 0.05;
        } else if (down && flip && !sim.chosen) {
          cue = { show: 'swipe', text: 'Swipe right' };
          pace = land > 0.3 ? 0.55 : 0.05;
        } else if (down && close < 0.97) {
          cue = { show: 'held', text: 'Keep holding' };
          pace = 1 - 0.65 * Math.max(0, (close - 0.55) / 0.42);
        } else if (down) {
          cue = { show: 'lift', text: 'Let go!' };
          pace = 0.03;
        }
      }
    }
    this.settle(cue, pace, real);
  }
}
