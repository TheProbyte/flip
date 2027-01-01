import { describe, expect, it } from 'vitest';
import { FIRST, School } from '../src/school';
import { STEP, Trampoline, type GameEvent } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';

/** Somebody who has never played, and only does what the thumb on screen does, `slow` s after it does. */
function novice(slow: number, limit = 60) {
  const sim = new Trampoline({ ...DEFAULTS }), school = new School(), all: GameEvent[] = [], seen: [number, string][] = [];
  let lesson = 0, real = 0, owed = 0, down = false, dx = 0, flopped = 0;
  const done = (e: GameEvent) => (lesson === 0 ? e.type === 'timing' && e.call === 'perfect' : lesson === 1 ? e.type === 'launch' && e.lean !== 0 && !e.dropping : e.type === 'land' && e.flips > 0 && e.grade !== 'flop');
  while (lesson < FIRST && real < limit) {
    real += 1 / 60;
    school.bounce(sim, lesson, down, 1 / 60);
    seen.push([real, school.cue?.show ?? '']);
    const show = [...seen].reverse().find(([t]) => t <= real - slow)?.[1] ?? '';
    if (show === 'press' || show === 'held') down = true;
    if (show === 'swipe') dx = Math.min(80, dx + 9);
    if (show === 'lift') down = false;
    if (!down) dx = 0;
    for (owed += school.pace / 60; owed >= STEP; owed -= STEP) {
      sim.step({ down, dx, dy: 0 });
      for (const e of sim.events.splice(0)) {
        all.push(e);
        if (e.type === 'land' && e.grade === 'flop') flopped++;
        if (lesson < FIRST && done(e)) lesson++;
      }
    }
  }
  return { lesson, real, flopped, trick: all.filter((e) => e.type === 'land').map((e) => (e.type === 'land' ? `${e.trick || '-'} ${e.grade}` : '')) };
}

describe('the first minute', () => {
  for (const slow of [0.12, 0.25, 0.4, 0.6, 0.9]) it(`ends with a flip landed, doing as shown ${slow} s late`, () => {
    const got = novice(slow);
    expect(got.lesson).toBe(FIRST);
    expect(got.flopped).toBe(0);
    expect(got.real).toBeLessThan(30);
  });

  it('goes on bouncing for someone who only watches', () => {
    const sim = new Trampoline({ ...DEFAULTS }), school = new School();
    let bounces = 0;
    for (let t = 0, owed = 0; t < 40; t += 1 / 60) {
      school.bounce(sim, 0, false, 1 / 60);
      for (owed += school.pace / 60; owed >= STEP; owed -= STEP) {
        sim.step({ down: false, dx: 0, dy: 0 });
        bounces += sim.events.splice(0).filter((e) => e.type === 'land').length;
      }
    }
    expect(bounces).toBeGreaterThan(4);
  });
});
