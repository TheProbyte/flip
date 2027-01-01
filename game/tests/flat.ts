import { STEP, Trampoline, type Controls, type GameEvent } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';

/** One jump to `h` m, with a throw off the bed, a tuck, a twist and quick flicks (`-50` up, `50` down) at some s after take-off. */
export interface Jump { h: number; swipe?: number; slant?: number; tuck?: [from: number, to: number]; twist?: [from: number, to: number, px: number]; flicks?: [at: number, px: number][]; then?: 'kaboom' | 'cody' }
type Land = Extract<GameEvent, { type: 'land' }>;

/** Plays it, and with `then` the flip out of the drop as well. Returns the landings, what each flick was taken as, and the biggest jolt of the turn. */
export function jumpOnce(o: Jump): { lands: Land[]; said: string[]; jolt: number } {
  const sim = new Trampoline({ ...DEFAULTS }), g = DEFAULTS.gravity, lands: Land[] = [], said: string[] = [];
  Object.assign(sim, { jumpHeight: o.h, y: 1.8, vy: -Math.sqrt(2 * g * Math.max(0.1, o.h - 0.8)) });
  let jumps = 0, slid = 0, jolt = 0, was = 0, last = 0;
  for (let i = 0; i < 14 / STEP && lands.length < (o.then ? 2 : 1); i++) {
    const c: Controls = { down: false, dx: 0, dy: 0 }, t = sim.airTime, toBed = sim.phase === 'air' ? (sim.vy + Math.sqrt(Math.max(0, sim.vy ** 2 + 2 * g * sim.height))) / g : 0;
    if (!jumps && sim.phase === 'bed') {
      slid = Math.min(1, slid + STEP / 0.08);
      Object.assign(c, { down: sim.bedProgress < 0.55, dx: (o.swipe ?? 0) * slid, dy: (o.slant ?? 0) * slid });
    } else if (jumps === 1 && o.then && ((sim.phase === 'air' && sim.vy < 0 && toBed < 0.4) || sim.phase === 'bed')) {
      if (sim.phase === 'air') slid = toBed > 0.38 ? 0 : Math.min(1, slid + STEP / 0.1);
      Object.assign(c, { down: true, dx: -75 * slid }); // and it never lets go
    } else if (jumps === 1 && sim.phase === 'air') {
      for (const [at, px] of o.flicks ?? []) if (t >= at && t < at + 0.11) Object.assign(c, { down: t < at + 0.1, dy: px * Math.min(1, (t - at) / 0.08) });
      if (o.tuck && t >= o.tuck[0] && t < o.tuck[1]) c.down = true;
      if (o.twist && t >= o.twist[0] && t < o.twist[1]) Object.assign(c, { down: true, dx: o.twist[2] });
    } else if (jumps === 2 && sim.phase === 'air') Object.assign(c, { down: sim.outlook().good < 0.8, dx: -75 });
    sim.step(c);
    for (const e of sim.events.splice(0)) {
      if (e.type === 'launch') jumps++;
      if (e.type === 'flat') said.push(e.late ? 'late' : e.to);
      if (e.type === 'land' && jumps) lands.push(e);
    }
    const turn = (sim.angle - last) / STEP;
    if (sim.phase === 'air' && jumps === 1 && t > 0.05) jolt = Math.max(jolt, Math.abs(turn - was) / STEP);
    [was, last] = [turn, sim.angle];
  }
  return { lands, said, jolt };
}
