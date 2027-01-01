import { describe, expect, it } from 'vitest';
import { makeAsk, WALLS } from '../src/asks';
import { fresh } from '../src/save';
import { Climber, CLIMBS, type Go } from '../src/sim/climb';
import { Playback, Tape } from '../src/sim/tape';
import { STEP, type Controls } from '../src/sim/trampoline';

const LIE: Go = { do: 'lie' }, UP: Go = { do: 'climb' };
/** Plays it to the end. `each` sees every step. */
function play(plan: Go[], height?: number, each?: (c: Climber) => void): Climber {
  const c = new Climber(plan, height);
  for (let i = 0; i < 12000 && !c.landed; i++) {
    c.step();
    each?.(c);
  }
  return c;
}

/** How each name is done, from the back or from the feet. */
const how = new Map<string, Go>([['Wall walk', UP], ['Drop in', { do: 'drop' }], ['Back drop', LIE], ...CLIMBS.slice(2).map((e): [string, Go] => [e.name, e.plan[2]])]);

describe('the wall', () => {
  it('does every trick in its book from any sensible height', () => {
    for (const e of CLIMBS) for (const h of [2.2, 3.5, 6]) {
      const c = play(e.plan, h);
      expect(c.names[c.names.length - 1], `${e.name} from ${h} m`).toBe(e.name);
      expect(c.names[0]).toBe('Back drop');
    }
  });

  it('only asks for what can be done in a row', () => {
    for (const [, ...tricks] of WALLS) {
      const first = tricks[0] === 'Back drop' ? [] : tricks[0] === 'Drop in' ? [LIE, UP] : [LIE], plan: Go[] = [...first];
      tricks.forEach((t, i) => {
        const go = how.get(t)!;
        expect(go, t).toBeDefined();
        if (go.do === 'push') plan.push(UP);
        if (go.do === 'flip' && !i) plan.push(UP);
        plan.push(go);
      });
      expect(play(plan).names.slice(-tricks.length), tricks.join(' x ')).toEqual(tricks);
    }
  });

  it('asks for more as more has been landed', () => {
    const you = fresh(), first = new Set<string>(), later = new Set<string>();
    for (let n = 0; n < 60; n++) first.add(makeAsk('wall', n, you).tricks.join());
    for (const t of ['Drop in', 'Wall flip', 'Wall layout', 'Wall layout to back', 'Wall full', 'Wall double full']) you.tricks[t] = 1;
    for (let n = 0; n < 200; n++) later.add(makeAsk('wall', n, you).tricks.join());
    expect(first.size).toBe(2);
    expect(later.size).toBeGreaterThan(18);
  });

  it('never jumps, and never goes through the wall', () => {
    for (const e of CLIMBS) {
      let x = 0, y = 0, angle = 0, seen = 0;
      play([...e.plan, LIE], 3.5, ({ sim }) => {
        if (seen++ && sim.phase !== 'flop') {
          expect(Math.hypot(sim.x - x, sim.y - y) / STEP, `${e.name} moves in ${sim.phase}`).toBeLessThan(13);
          expect(Math.abs(Math.sin(sim.angle - angle)) / STEP, `${e.name} turns in ${sim.phase}`).toBeLessThan(13);
          for (const [k, p] of Object.entries(sim.joints)) if (p.y < 2.8) expect(p.x, `${k} in ${e.name}`).toBeLessThan(1.95);
        }
        [x, y, angle] = [sim.x, sim.y, sim.angle];
      });
    }
  });

  it('turns back to the wall by itself after landing the other way round', () => {
    const c = play([LIE, UP, { do: 'push', twist: 1 }, { do: 'wait' }, LIE, UP]);
    expect(c.names).toEqual(['Back drop', 'Wall half', '-', 'Back drop', 'Wall walk']);
  });

  it('can be watched again just as it was', () => {
    const c = new Climber(CLIMBS[2].plan), again = new Climber(CLIMBS[2].plan).sim, told: Controls[] = [], tape = new Tape(), way: number[] = [];
    while (!c.landed) {
      c.step();
      told.push({ ...c.thumb });
    }
    for (const t of told) {
      tape.note(again, t, false);
      again.step(t);
      way.push(again.x, again.y, again.angle);
      again.events.length = 0;
    }
    tape.name('Wall flip', 'trick');
    const show = new Playback(tape.clips()[0]), seen: number[] = [];
    for (let i = 0; i < told.length; i++) {
      show.step();
      seen.push(show.sim.x, show.sim.y, show.sim.angle);
    }
    expect(seen).toEqual(way);
  });
});
