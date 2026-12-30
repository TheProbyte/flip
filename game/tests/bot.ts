import { STEP, Trampoline, type GameEvent } from '../src/sim/trampoline';
import { DEFAULTS, type Tuning } from '../src/sim/tuning';

export type Land = Extract<GameEvent, { type: 'land' }>;

/** Small seeded generator so every run is repeatable. */
export function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

interface Plan {
  lean: number; // -1..1
  flips: number; // tuck until this many are in reach
  twist?: boolean;
  pike?: boolean; // instead of a tuck
}

/** Plays like a person: watches the landing glow, but presses and lets go a bit early or late. */
export function play(seconds: number, plan: Plan, errorMs: number, seed = 7, tuning: Partial<Tuning> = {}) {
  const sim = new Trampoline({ ...DEFAULTS, ...tuning });
  const rand = rng(seed);
  const jitter = () => ((rand() + rand() + rand()) / 1.5 - 1) * (errorMs / 1000);
  const lands: Land[] = [];
  const calls = { perfect: 0, good: 0, early: 0, late: 0, soft: 0 };
  let t = 0, press = 0.02, letGoBed = 0, letGoAir = -1, down = false, dx = 0, dy = 0, airPress = 0.25;
  let bedTime = 0, prev = sim.phase, launchTwist = 0;
  let bounced = false; // the first fall is just a fall
  let peak = 0, look = 0, tick = 0, slid = 0, lastDx = 0;
  while (t < seconds) {
    if (sim.phase === 'bed') {
      bounced = true;
      if (prev !== 'bed') {
        bedTime = 0;
        press = Math.max(0, 0.03 + jitter());
        letGoBed = sim.tuning.sweetSpot + jitter() * 2.3; // aims for the lights, a bit early or late
        down = false;
      }
      bedTime += STEP;
      // Holds, then swipes (or lets go) when the lights meet. A flip keeps holding straight into the tuck.
      const thrown = sim.bedProgress >= letGoBed, flip = Math.abs(plan.lean) >= 0.42;
      down = bedTime > press && (!thrown || flip);
      dx = down && (thrown || !flip) ? plan.lean * 70 : 0;
      dy = 0;
    } else if (sim.phase === 'air') {
      if (prev !== 'air') {
        airPress = 0.22 + jitter();
        letGoAir = -1;
        launchTwist = sim.twist;
      }
      // Nobody tries a triple from knee height: bigger tricks wait for the room to do them.
      const goalFlips = Math.min(plan.flips, sim.jumpHeight < 4 ? 1 : sim.jumpHeight < 8 ? 2 : 9);
      if (tick++ % 8 === 0) { // eyes, not a computer: 30 looks a second
        const o = sim.outlook();
        look = o.flips >= goalFlips ? o.good : 0; // waits for the word it wants
      }
      const goal = plan.twist
        ? Math.abs(sim.twist - launchTwist) > 1.75 * Math.PI
        : look > 0.85;
      if (letGoAir < 0 && goal) letGoAir = sim.airTime + 0.05 + jitter();
      down = plan.flips > 0 && bounced && (letGoAir < 0 || sim.airTime < letGoAir);
      const shaping = down && sim.airTime > airPress;
      dx = down ? plan.lean * 70 + (shaping && plan.twist ? 60 * Math.sign(plan.lean) : 0) : 0;
      dy = shaping && plan.pike ? 60 : 0;
    } else down = false;
    prev = sim.phase;
    if (down && Math.abs(plan.lean) < 0.42) dx = Math.sign(dx) * Math.min(Math.abs(dx), (slid = Math.min(99, slid + 180 * STEP))); // a drop is a slow slide
    else slid = 0;
    if (!down && Math.abs(plan.lean) < 0.42) dx = lastDx; // a thumb lifts from where it is
    lastDx = dx;
    sim.step({ down, dx, dy });
    peak = Math.max(peak, sim.height);
    for (const e of sim.events.splice(0)) {
      if (e.type === 'land') lands.push(e);
      if (e.type === 'timing') calls[e.call]++;
    }
    t += STEP;
  }
  return { sim, lands, peak, calls };
}

export function tally(lands: Land[]) {
  const out = { stomped: 0, clean: 0, sketchy: 0, flop: 0 };
  for (const l of lands) out[l.grade]++;
  return out;
}
