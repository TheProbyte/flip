import { STEP, type Controls, type GameEvent } from './trampoline';
import { DEFAULTS } from './tuning';
import { Wall } from './wall';

/** What the thumb does in one bounce by the wall. */
export type Go =
  | { do: 'lie' } // flick up in the air, to land on the back
  | { do: 'climb' } // lying by the wall, let go at the lights
  | { do: 'drop' } // on the top, touch and let go
  | { do: 'wait' } // nothing
  /** Swipe off whatever it is on, right if `x` is more than 0. Hold for so many flips, slide for so many half twists, or flick to the back. */
  | { do: 'flip'; x: number; y?: number; flips?: number; twist?: number; flat?: boolean; open?: boolean }
  /** Off the wall, `at` s after setting off up it. */
  | { do: 'push'; x?: number; at?: number; flips?: number; twist?: number; flat?: boolean; open?: boolean };

const RAMP = 0.1; // s a slide takes

/** Plays a row of these in the real physics, thumb and all. */
export class Climber {
  readonly sim = new Wall({ ...DEFAULTS });
  readonly thumb: Controls = { down: false, dx: 0, dy: 0, presses: 0 };
  /** What has been landed so far, '-' for a plain bounce. */
  readonly names: string[] = [];
  events: GameEvent[] = [];
  private i = 0; // the one it is on
  private phase = '';
  private since = 0; // s in this phase
  private slid = 0; // s since a swipe or a slide began
  private twisted = false;
  private x = 0;
  private y = 0;

  constructor(private plan: Go[], height = 3.5) {
    Object.assign(this.sim, { jumpHeight: height, y: 1 + height * 0.5, vy: -Math.sqrt(this.sim.tuning.gravity * height) });
  }

  /** The last one is under way. */
  get up(): boolean {
    return this.i >= this.plan.length;
  }
  /** All of it is over. */
  get landed(): boolean {
    return this.names.length >= this.plan.filter((g) => g.do !== 'push').length || this.names.includes('crash');
  }

  step(): void {
    const { sim, thumb } = this, was = thumb.down;
    this.since = this.phase === sim.phase ? this.since + STEP : 0;
    this.phase = sim.phase;
    const [down, dx, dy] = this.landed ? [false, 0, 0] : this.move();
    thumb.down = down;
    if (down) [thumb.dx, thumb.dy] = [dx, dy];
    if (down && !was) thumb.presses!++;
    sim.step(thumb);
    for (const e of sim.events.splice(0)) {
      this.events.push(e);
      if (e.type === 'launch') {
        this.i++;
        this.slid = 0;
        this.twisted = false;
      }
      if (e.type === 'link') this.names.push(e.name);
      if (e.type === 'land' && this.i) this.names.push(e.grade === 'flop' ? 'crash' : e.trick || '-');
    }
  }

  private move(): [down: boolean, dx: number, dy: number] {
    const { sim } = this, go = this.plan[this.i], last = this.plan[this.i - 1], off: [boolean, number, number] = [false, 0, 0];
    const swipe = (x: number, y = 0): [boolean, number, number] => {
      this.slid += STEP;
      const far = Math.min(1, this.slid / RAMP);
      [this.x, this.y] = [x * far, y * far];
      return [true, this.x, this.y];
    };
    if (sim.phase === 'air' && !(sim.vy < 0 && sim.nearBed)) return last ? this.fly(last) : off;
    if (!go) return off;
    if (sim.phase === 'bed' || sim.phase === 'air') {
      const early = sim.phase === 'air' || sim.bedProgress < sim.tuning.sweetSpot;
      if (go.do === 'climb') return [early, 0, 0];
      if (go.do === 'flip') return !early && (go.open || go.twist) ? off : swipe(go.x, go.y);
    }
    if (sim.phase === 'top' && this.since > 0.45) {
      if (go.do === 'drop') return [this.since < 0.7, 0, 0];
      if (go.do === 'flip') return swipe(go.x, go.y);
    }
    if (sim.phase === 'wall' && go.do === 'push' && this.since > (go.at ?? 0.62)) return swipe(go.x ?? -70);
    return off;
  }

  /** What it does in the air after setting off for `go`. */
  private fly(go: Go): [down: boolean, dx: number, dy: number] {
    const { sim } = this, t = sim.airTime, flick = (at: number): [boolean, number, number] => [t >= at && t < at + 0.11, 0, -60 * Math.min(1, Math.max(0, t - at) / 0.08)];
    if (go.do === 'lie') return flick(0.35);
    if (go.do !== 'flip' && go.do !== 'push') return [false, 0, 0];
    if (go.twist && !this.twisted) {
      if (t < 0.12) return [false, 0, 0];
      if (sim.halfTwists < go.twist) {
        this.slid += STEP;
        return [true, 82 * Math.min(1, (t - 0.12) / RAMP), 0];
      }
      this.twisted = true;
    }
    if (go.flat && sim.flat !== 'back') return flick(0.26);
    const { flips, good } = sim.outlook();
    if (go.open || go.flat || this.slid < 0 || (t > 0.45 && flips >= (go.flips ?? 1) && good > 0.4) || go.twist) {
      this.slid = -1; // let go for good
      return [false, 0, 0];
    }
    return [true, this.x, this.y]; // it never left since the swipe
  }
}

export interface Climb {
  name: string;
  how: string;
  plan: Go[];
  /** What to do, and when: lying down to it, on the back, on the wall, on the top, in the air after, and to finish. */
  steps: { at: 'down' | 'lie' | 'wall' | 'top' | 'off' | 'end'; icon: 'down' | 'up' | 'swipe' | 'across' | 'body'; text: string; way?: [number, number] }[];
}
const LIE: Go = { do: 'lie' }, UP: Go = { do: 'climb' };
type Steps = Climb['steps'];
const start: Steps = [{ at: 'down', icon: 'swipe', way: [0, -1], text: 'In the air, quick flick up' }, { at: 'lie', icon: 'up', text: 'On your back, hold and let go at the lights' }];
const away: Steps = [...start, { at: 'wall', icon: 'swipe', way: [-1, 0], text: 'Running up, swipe left' }];
const over: Steps = [...start, { at: 'wall', icon: 'body', text: 'Run up to the top' }];
const tuck: Steps = [{ at: 'off', icon: 'down', text: 'Keep holding to tuck' }, { at: 'end', icon: 'up', text: 'Let go at Single' }];
const off = (way: [number, number], text: string): Steps => [...over, { at: 'top', icon: 'swipe', way, text }];
const wall = (how: string, plan: Omit<Extract<Go, { do: 'push' }>, 'do'>, steps: Steps, name: string): Climb => ({ name, how, plan: [LIE, UP, { do: 'push', ...plan }], steps: [...away, ...steps] });
const top = (how: string, x: number, y: number, plan: object, text: string, name: string, more: Steps = [{ at: 'off', icon: 'up', text: 'Let go' }]): Climb =>
  ({ name, how, plan: [LIE, UP, { do: 'flip', x, y, ...plan }], steps: [...off([Math.sign(x), Math.sign(y)], text), ...more] });

/** What the wall is for, easiest first. Names come from the same code that names a landing, which a test makes sure of. */
export const CLIMBS: Climb[] = [
  { name: 'Wall walk', how: 'Land on your back and the bounce runs your feet up the wall. Let go at the lights and do nothing else, and you end up on top.', plan: [LIE, UP], steps: over },
  { name: 'Drop in', how: 'On top, touch and let go to drop back in on your back, ready to run up again.', plan: [LIE, UP, { do: 'drop' }], steps: [...over, { at: 'top', icon: 'down', text: 'Touch and let go' }] },
  wall('Swipe away from the wall while your feet are on it, and keep holding to tuck. Best near the top.', {}, tuck, 'Wall flip'),
  wall('Swipe off the wall and let go at once. Stay long.', { open: true }, [{ at: 'off', icon: 'up', text: 'Let go, stay long' }], 'Wall layout'),
  wall('A wall flip, then a quick flick up in the air, so you land on your back and can run straight up again.', { flat: true, open: true }, [{ at: 'off', icon: 'swipe', way: [0, -1], text: 'Quick flick up' }], 'Wall layout to back'),
  wall('Swipe off the wall, then slide across for one twist.', { twist: 2 }, [{ at: 'off', icon: 'across', text: 'Slide across: one twist' }, { at: 'end', icon: 'up', text: 'Let go' }], 'Wall full'),
  wall('Slide right across, and hold it for two twists.', { twist: 4 }, [{ at: 'off', icon: 'across', text: 'Slide across: two twists' }, { at: 'end', icon: 'up', text: 'Let go' }], 'Wall double full'),
  top('From the top, swipe left and keep holding to tuck.', -70, 0, {}, 'On top, swipe left', 'Back tuck', tuck),
  top('From the top, swipe right and keep holding to tuck.', 70, 0, {}, 'On top, swipe right', 'Front tuck', tuck),
  top('From the top, swipe left and up at a slant. One leg kicks it over.', -70, -62, { open: true }, 'On top, swipe left, slanting up', 'Gainer layout'),
  top('From the top, swipe left and down at a slant.', -70, 62, { open: true }, 'On top, swipe left, slanting down', 'Cork'),
  top('From the top, a long swipe left, and hold on for two.', -130, 0, { flips: 2 }, 'On top, long swipe left', 'Double back', [tuck[0], { at: 'end', icon: 'up', text: 'Let go at Double' }]),
];
