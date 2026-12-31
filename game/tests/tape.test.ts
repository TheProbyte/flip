import { describe, expect, it } from 'vitest';
import { Playback, Tape } from '../src/sim/tape';
import { JOINTS } from '../src/sim/body';
import { STEP, Trampoline, type Controls } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { rng } from './bot';

/** Plays with a wild thumb, taping it all the way the game does, and keeps where the body really was. */
function wild(seconds: number, seed: number, cliff = false) {
  const sim = new Trampoline({ ...DEFAULTS }), tape = new Tape(), r = rng(seed), was: string[] = [], named: number[] = [];
  const c: Controls = { down: false, dx: 0, dy: 0, second: false, taps: 0, presses: 0 };
  let next = 0, vx = 0, vy = 0;
  for (let i = 0; i * STEP < seconds; i++) {
    if (i >= next) {
      next = i + 10 + Math.floor(r() * 70);
      if (r() < 0.5) { c.down = !c.down; if (c.down) { c.presses!++; c.dx = c.dy = 0; } }
      if (r() < 0.15) c.taps!++;
      c.second = r() < 0.1;
      [vx, vy] = [(r() - 0.5) * 4, (r() - 0.5) * 2];
      if (cliff && r() < 0.2) sim.armed = !sim.armed;
    }
    if (c.down) { c.dx += vx; c.dy += vy; }
    tape.note(sim, { ...c }, cliff);
    sim.step(c);
    let down = false;
    for (const e of sim.events.splice(0)) {
      if (e.type === 'land' && e.crash) { tape.name('Crash', 'crash'); tape.endRun(); named.push(i + 1); }
      else if (e.type === 'land' && e.trick) { tape.name(e.trick, 'trick'); named.push(i + 1); }
      else if (e.type === 'land') tape.endRun();
      if (e.type === 'dive') { tape.name(e.dive.name, 'dive'); tape.endRun(); named.push(i + 1); }
      down ||= e.type === 'touch';
    }
    if (down && !sim.ragdoll) tape.cut(sim, cliff);
    was.push(where(sim));
  }
  return { tape, was, named };
}
const where = (sim: Trampoline) => { const j = sim.drawJoints(); return JOINTS.map((k) => `${j[k].x},${j[k].y}`).join() + sim.twist; };

describe('replay', () => {
  // Each group of games is its own test, so none of them takes long.
  it.each([['tricks and crashes in the meadow', 1, 7, false], ['more of them', 8, 13, false], ['dives', 1, 7, true], ['more dives', 8, 13, true]] as const)('shows exactly what happened, at any moment: %s', (_, first, end, cliff) => {
    let seen = 0;
    const kinds = new Set<string>();
    for (let seed = first; seed < end; seed++) {
      const { tape, was, named } = wild(14 + seed * 1.3, seed * 31, cliff);
      for (const clip of tape.clips()) {
        const play = new Playback(clip), from = named[named.length - 1] - clip.marks[clip.marks.length - 1], film: string[] = [];
        while (!play.over) { play.step(); film.push(where(play.sim)); }
        kinds.add(clip.name === 'Crash' ? 'crash' : / combo$/.test(clip.name) ? 'combo' : 'one');
        expect(film.length).toBe(clip.steps);
        expect(film.every((f, i) => from + i >= was.length || f === was[from + i])).toBe(true);
        for (const share of [0.9, 0.2, 0.55, 0, 1]) {
          const to = Math.round(play.length * share);
          play.seek(to);
          expect(play.at).toBe(to);
          if (to) expect(where(play.sim)).toBe(film[to - 1]);
        }
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(4);
    expect(kinds.size).toBeGreaterThan(1);
  }, 15000);

  it('has nothing to show before anything was done, and forgets when told to', () => {
    expect(new Tape().clips()).toEqual([]);
    const { tape } = wild(20, 5);
    tape.clear();
    expect(tape.clips()).toEqual([]);
  });
});
