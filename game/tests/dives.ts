import { EDGE, type Dive } from '../src/sim/dive';
import { STEP, Trampoline } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';

export type Hold = [from: number, to: number, kind: 't' | 'p' | 'x'];
/** One dive: a bounce to `h` m (or `after` something else that has just touched down), a swipe, some holds, and a press `close` s before the water. */
export function dive(o: { h?: number; swipe?: number; slant?: number; holds?: Hold[]; close?: number; face?: number; after?: Trampoline }): { dive: Dive; time: number; sim: Trampoline; clear: number; back: boolean; log: string[] } {
  const sim = o.after ?? new Trampoline({ ...DEFAULTS }), g = DEFAULTS.gravity, h = o.h ?? 5, face = o.face === -1 ? Math.PI : 0;
  if (o.after) sim.armed = true;
  else Object.assign(sim, { jumpHeight: h, y: 1.8, vy: -Math.sqrt(2 * g * (h - 0.8)), armed: true, twist: face, startTwist: face });
  let got: Dive | undefined, time = 0, clear = Infinity, back = false, slid = 0;
  const log: string[] = [];
  for (let i = 0; i < 14 / STEP && !back; i++) {
    let down = false, dx = 0, dy = 0;
    if (sim.phase === 'bed') {
      down = (sim.bedProgress < 0.57 || !!o.swipe) && !(o.after && i < 12); // the last touch is over first
      if (sim.bedProgress >= 0.57) slid = Math.min(1, slid + STEP / 0.08);
    } else if (sim.phase === 'air' && sim.diving) {
      const t = sim.airTime, on = (o.holds ?? []).find(([a, b]) => t >= a && t < b);
      const left = (sim.vy + Math.sqrt(sim.vy ** 2 + 2 * g * Math.max(0, sim.height - 0.35))) / g;
      if (sim.vy < 0 && left < (o.close ?? 0.25)) [down, slid] = [o.close !== 0, 0];
      else if (on) {
        down = true;
        if (on[0] > 0) slid = 0;
        if (on[2] === 'p') dy = 60;
        if (on[2] === 'x') dx = 90;
      }
      // Clear of the rock while the body passes it.
      for (const j of Object.values(sim.joints)) if (j.y < -0.9) clear = Math.min(clear, j.x - EDGE);
      if (i % 24 === 0) log.push(`${t.toFixed(1)}:${((sim.angle * 180) / Math.PI).toFixed(0)}`);
    }
    dx += (o.swipe ?? 0) * slid;
    dy += (o.slant ?? 0) * slid;
    sim.step({ down, dx, dy });
    for (const e of sim.events.splice(0)) {
      if (e.type === 'dive') [got, time] = [e.dive, sim.airTime];
      if (e.type === 'back') back = true;
    }
  }
  return { dive: got!, time, sim, clear, back, log };
}
