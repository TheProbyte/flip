import { STEP, type Controls, type GameEvent } from './trampoline';
import { DEFAULTS } from './tuning';
import { Wall } from './wall';

interface Air { flips?: number; twist?: number; feet?: boolean; open?: boolean }
/** What the thumb does in one bounce by the wall. */
export type Go =
  | { do: 'wait' } // nothing
  /** On the back: hold, swipe for what the run is for, and let go at the lights. `late` swipes on the way up instead. */
  | ({ do: 'run'; to?: 'off' | 'top' | 'over'; late?: boolean } & Air)
  | { do: 'drop' } // on the top, touch and let go
  /** Swipe off the top or the feet, right if `x` is more than 0. Hold for so many flips, slide for so many half twists, or flick down for the feet. */
  | ({ do: 'flip'; x: number; y?: number } & Air);

type Press = [down: boolean, dx: number, dy: number];
const SWIPES = { off: [-70, 0], top: [0, -70], over: [70, 0] } as const;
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
  private wasTop = false;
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
    return this.names.length >= this.plan.length || this.names.includes('crash');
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
      if (e.type === 'off' && e.from === 'wall') [this.slid, this.twisted] = [0, false]; // the same bounce goes on
      else if (e.type === 'launch' && (sim.springs || this.wasTop)) {
        this.i++;
        this.slid = 0;
        this.twisted = false;
      }
      if (e.type === 'link') this.names.push(e.name);
      if (e.type === 'land' && this.i) this.names.push(e.grade === 'flop' ? 'crash' : e.trick || '-');
    }
    this.wasTop = sim.phase === 'top';
  }

  private move(): Press {
    const { sim } = this, go = this.plan[this.i], last = this.plan[this.i - 1], off: Press = [false, 0, 0];
    const swipe = (x: number, y = 0): Press => {
      this.slid = Math.max(0, this.slid) + STEP;
      const far = Math.min(1, this.slid / RAMP);
      [this.x, this.y] = [x * far, y * far];
      return [true, this.x, this.y];
    };
    if (sim.phase === 'air' && !(sim.vy < 0 && sim.nearBed && !this.busy)) return last ? this.fly(last) : off;
    if (sim.phase === 'wall') return last?.do === 'run' && last.to && last.late && this.since > 0.1 && this.since < 0.3 ? swipe(SWIPES[last.to][0], SWIPES[last.to][1]) : off;
    if (!go) return off;
    if (sim.phase === 'bed' || sim.phase === 'air') {
      const early = sim.phase === 'air' || sim.bedProgress < sim.tuning.sweetSpot;
      if (go.do === 'run') return !early ? off : go.to && !go.late ? swipe(SWIPES[go.to][0], SWIPES[go.to][1]) : [true, 0, 0];
      if (go.do === 'flip') return !early && (go.open || go.twist) ? off : swipe(go.x, go.y);
    }
    if (sim.phase === 'top' && this.since > 0.45) {
      if (go.do === 'drop') return [this.since < 0.7, 0, 0];
      if (go.do === 'flip') return swipe(go.x, go.y);
    }
    return off;
  }

  /** Still turning, or coming down on the top: the thumb is not free yet. */
  private get busy(): boolean {
    return this.sim.phase === 'air' && !this.sim.springs && this.sim.y > 2;
  }

  /** What it does in the air after setting off for `go`. */
  private fly(go: Go): Press {
    const { sim } = this, t = sim.airTime, flick = (at: number): Press => [t >= at && t < at + 0.11, 0, 60 * Math.min(1, Math.max(0, t - at) / 0.08)];
    if (go.do === 'wait' || go.do === 'drop') return [false, 0, 0];
    if (go.twist && !this.twisted) {
      if (t < 0.12) return [false, 0, 0];
      if (sim.halfTwists < go.twist) return [true, 82 * Math.min(1, (t - 0.12) / RAMP), 0];
      this.twisted = true;
    }
    if (go.feet && sim.flat) return flick(0.3);
    const { flips, good } = sim.outlook();
    if (go.open || go.feet || this.slid < 0 || (go.do === 'run' && !go.to) || (t > 0.3 && flips >= (go.flips ?? 1) && good > 0.4) || go.twist) {
      this.slid = -1; // let go for good
      return [false, 0, 0];
    }
    return go.do === 'flip' ? [true, this.x, this.y] : [t > 0.05, 0, 0]; // it never left since the swipe, or it is back down to tuck
  }
}

export interface Climb {
  name: string;
  how: string;
  plan: Go[];
  /** What to do, and when: lying on the back or coming down to it, on the top, in the air after, and to finish. */
  steps: { at: 'lie' | 'go' | 'top' | 'off' | 'end'; icon: 'down' | 'up' | 'swipe' | 'across' | 'body'; text: string; way?: [number, number] }[];
}
type Steps = Climb['steps'];
const lie = (way?: [number, number], text?: string): Steps => [
  way ? { at: 'lie', icon: 'swipe', way, text: text! } : { at: 'lie', icon: 'down', text: 'Coming down on your back, hold' }, { at: 'go', icon: 'up', text: 'Let go at the lights' },
];
const away = lie([-1, 0], 'Hold and swipe left'), over = lie([1, 0], 'Hold and swipe right'), onTop = lie([0, -1], 'Hold and swipe up');
const tuck: Steps = [{ at: 'off', icon: 'down', text: 'Hold to tuck' }, { at: 'end', icon: 'up', text: 'Let go at Single' }];
const long: Steps = [{ at: 'off', icon: 'body', text: 'Stay long' }];
const twist = (text: string): Steps => [{ at: 'off', icon: 'across', text }, { at: 'end', icon: 'up', text: 'Let go' }];
const wall = (name: string, how: string, steps: Steps, to: 'off' | 'over', plan: Air): Climb => ({ name, how, plan: [{ do: 'run', to, ...plan }], steps: [...(to === 'off' ? away : over), ...steps] });
const top = (name: string, how: string, x: number, y: number, plan: Air, text: string, more: Steps = [{ at: 'off', icon: 'up', text: 'Let go' }]): Climb =>
  ({ name, how, plan: [{ do: 'run', to: 'top' }, { do: 'flip', x, y, ...plan }], steps: [...onTop, { at: 'top', icon: 'swipe', way: [Math.sign(x), Math.sign(y)], text }, ...more] });

/** What the wall is for, easiest first. Names come from the same code that names a landing, which a test makes sure of. */
export const CLIMBS: Climb[] = [
  { name: 'Wall walk', how: 'Hold and swipe up, and let go at the lights. Your feet run up the wall and you end up standing on top.', plan: [{ do: 'run', to: 'top' }], steps: onTop },
  { name: 'Drop in', how: 'On top, touch and let go to drop back in on your back, ready to run up again.', plan: [{ do: 'run', to: 'top' }, { do: 'drop' }], steps: [...onTop, { at: 'top', icon: 'down', text: 'Touch and let go' }] },
  wall('Wall flip', 'Hold and swipe left, away from the wall, and let go at the lights. Up at the top hold again to tuck. You come down on your back.', tuck, 'off', {}),
  wall('Wall layout', 'Swipe left and let go, and do nothing else. Stay long.', long, 'off', { open: true }),
  wall('Front layout to top', 'Hold and swipe right, toward the wall, and let go at the lights. You flip and land standing on top.', long, 'over', { open: true }),
  wall('Front tuck to top', 'The same flip on to the top. Hold in the air to tuck it.', tuck, 'over', {}),
  wall('Wall full', 'Swipe left off the wall, then slide across in the air for one twist.', twist('Slide across: one twist'), 'off', { twist: 2 }),
  wall('Front full to top', 'Swipe right to flip on to the top, and slide across for one twist on the way.', twist('Slide across: one twist'), 'over', { twist: 2 }),
  wall('Wall double full', 'Slide right across, and hold it for two twists.', twist('Slide across: two twists'), 'off', { twist: 4 }),
  top('Back tuck', 'From the top, swipe left and keep holding to tuck.', -70, 0, {}, 'On top, swipe left', tuck),
  top('Front tuck', 'From the top, swipe right and keep holding to tuck.', 70, 0, {}, 'On top, swipe right', tuck),
  top('Gainer layout', 'From the top, swipe left and up at a slant. One leg kicks it over.', -70, -62, { open: true }, 'On top, swipe left, slanting up'),
  top('Cork', 'From the top, swipe left and down at a slant.', -70, 62, { open: true }, 'On top, swipe left, slanting down'),
  top('Double back', 'From the top, a long swipe left, and hold on for two.', -130, 0, { flips: 2 }, 'On top, long swipe left', [tuck[0], { at: 'end', icon: 'up', text: 'Let go at Double' }]),
];
