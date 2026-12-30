import type { Entry } from './book';
import { STEP, Trampoline, type Controls } from './trampoline';
import { DEFAULTS } from './tuning';

/** One hold in the air: from, to (s after take-off), what the thumb does, and how far it slides for a twist. */
export type Hold = [from: number, to: number, kind: 't' | 'p' | 'x', px?: number];
/** A trick as thumb moves. `h` is the bounce height it was found at, `swipe` the slide on the bed in px. */
export interface Script {
  h: number;
  swipe: number;
  slant?: number; // px the swipe goes down, or up if negative
  second?: boolean; // a second finger is down for the throw
  taps?: number[]; // s after take-off that it taps, for kicks
  holds: Hold[];
}

const PRESS = 0.32; // s before landing that the thumb goes down
const RAMP = 0.1; // s a slide takes

/** Plays one trick in the real physics, thumb and all. */
export class Demo {
  readonly sim = new Trampoline({ ...DEFAULTS });
  readonly thumb: Controls = { down: false, dx: 0, dy: 0, second: false, taps: 0 };
  landed = ''; // name of the trick, once it is down
  grade = '';
  thrown = false; // the swing for it has begun
  get up(): boolean { return this.thrown && this.sim.phase === 'air'; }
  private swung = 0; // s since the swipe began
  private seated: boolean;
  private dy = 0; // where the thumb got to on the bed

  constructor(private script: Script, from: Entry['t']['from']) {
    const { sim } = this, { gravity } = sim.tuning;
    const lying = from === 'back' ? -Math.PI / 2 : from === 'front' ? Math.PI / 2 : 0;
    const y = lying ? 1.9 : 3.2, fall = y - 1;
    Object.assign(sim, {
      phase: 'air', y, jumpHeight: script.h, vy: -Math.sqrt(2 * gravity * Math.max(0.5, script.h - fall)),
      angle: lying, startAngle: lying, meantFlat: lying !== 0,
    });
    this.seated = from !== 'seat';
  }

  step(): void {
    const { sim, thumb, script } = this;
    this.move();
    sim.step(thumb);
    for (const e of sim.events.splice(0)) {
      if (e.type !== 'land') continue;
      if (this.thrown) {
        this.landed ||= e.trick || '-';
        this.grade ||= e.grade;
      } else if (e.surface === 'seat') this.seated = true;
      if (!this.thrown && !script.swipe) this.swung = 0;
    }
  }

  private move(): void {
    const { sim, thumb, script } = this;
    const tapping = this.up ? (script.taps ?? []).filter((t) => sim.airTime >= t) : [];
    thumb.taps = tapping.length;
    thumb.second = !this.landed && (!!script.second && (sim.phase === 'bed' || this.up && sim.airTime < 0.15)
      || tapping.length > 0 && sim.airTime < tapping[tapping.length - 1] + 0.16);
    const set = (down: boolean, dx = 0, dy = 0) => { thumb.down = down; if (down) { thumb.dx = dx; thumb.dy = dy; } };
    if (this.landed) return set(false);
    if (sim.phase === 'bed') {
      if (sim.bedProgress < sim.tuning.sweetSpot) return set(this.seated && sim.surface !== 'seat');
      this.thrown = true;
      this.swung += STEP;
      const small = Math.abs(script.swipe) < 30, dx = script.swipe * Math.min(1, this.swung / RAMP);
      this.dy = (script.slant ?? 0) * Math.min(1, this.swung / RAMP);
      return set(script.swipe !== 0 && (!small || this.swung < RAMP * 1.3), dx, this.dy);
    }
    if (sim.phase !== 'air') return set(false);
    if (!this.thrown) {
      if (!this.seated) return set(true, 0, 60 * Math.min(1, sim.airTime / RAMP)); // sit down first
      const left = (sim.vy + Math.sqrt(Math.max(0, sim.vy ** 2 + 2 * sim.tuning.gravity * sim.height))) / sim.tuning.gravity;
      return set(left < PRESS);
    }
    const t = sim.airTime, hold = script.holds.find(([a, b]) => t >= a && t < b);
    if (!hold) return set(false);
    const slid = Math.min(1, (t - hold[0]) / RAMP);
    const kept = hold[0] === 0 ? script.swipe : 0; // the thumb never left since the swipe
    const low = hold[0] === 0 ? this.dy : 0;
    if (hold[2] === 'x') set(true, kept + (hold[3] ?? 80) * slid, low);
    else set(true, kept, low + (hold[2] === 'p' ? 60 * Math.min(1, Math.max(0, t - 0.2) / RAMP + (hold[0] ? slid : 0)) : 0));
  }
}
