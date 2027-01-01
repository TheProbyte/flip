import { describe, expect, it } from 'vitest';
import { makeAsk, WALLS } from '../src/asks';
import { fresh } from '../src/save';
import { Climber, CLIMBS, type Go } from '../src/sim/climb';
import { Playback, Tape } from '../src/sim/tape';
import { STEP, Trampoline, type Controls } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { Wall, WALL_H } from '../src/sim/wall';

const RUN: Go = { do: 'run' }, UP: Go = { do: 'run', to: 'top' };
/** Plays it to the end. `each` sees every step. */
function play(plan: Go[], height?: number, each?: (c: Climber) => void): Climber {
  const c = new Climber(plan, height);
  for (let i = 0; i < 12000 && !c.landed; i++) {
    c.step();
    each?.(c);
  }
  return c;
}

/** How each name is done, from the back or from the top. */
const how = new Map<string, Go>(CLIMBS.map((e): [string, Go] => [e.name, e.plan[e.plan.length - 1]]));

describe('the wall', () => {
  it.each([2.2, 3.5, 6, 12])('does every trick in its book from %f m', (h) => {
    for (const e of CLIMBS) {
      const c = play(e.plan, h);
      expect(c.names[c.names.length - 1], `${e.name} from ${h} m`).toBe(e.name);
      expect(c.sim.phase === 'top' || c.sim.byWall, `${e.name} ends where the next can start`).toBe(true);
    }
  });

  it.each([0, 1, 2, 3, 4, 5, 6])('only asks for what can be done in a row, part %i', (part) => {
    for (const tricks of WALLS.filter((_, i) => i % 7 === part)) {
      const plan = tricks.map((t) => how.get(t)!), first = plan[0].do === 'run' ? [] : [UP];
      expect(plan.every(Boolean), tricks.join()).toBe(true);
      expect(play([...first, ...plan]).names.slice(-tricks.length), tricks.join(' x ')).toEqual(tricks);
    }
  });

  it('lands on the back by itself, whatever the last bounce was', () => {
    for (const plan of [[{ do: 'wait' }, { do: 'wait' }, { do: 'wait' }], [RUN, RUN, RUN], [{ do: 'run', to: 'off', feet: true }, { do: 'wait' }, RUN], [UP, { do: 'flip', x: -70, twist: 1 }, RUN]] as Go[][]) {
      const c = play(plan);
      expect(c.names).not.toContain('crash');
      expect(c.sim.byWall, JSON.stringify(plan)).toBe(true);
    }
  });

  it('runs up quickly and never hangs there', () => {
    for (const to of [undefined, 'off', 'top', 'over'] as const) for (const h of [2, 6]) {
      let up = 0, slow = Infinity;
      play([{ do: 'run', to }, { do: 'wait' }], h, ({ sim }) => { if (sim.phase === 'wall') [up, slow] = [up + STEP, Math.min(slow, sim.vy)]; });
      expect(up, `${to} from ${h}`).toBeLessThan(0.75);
      expect(slow).toBeGreaterThan(3.5);
    }
  });

  it('does what a sloppy thumb meant', () => {
    const ends = { left: /^Wall (flip|layout|double back)/, up: /^Wall walk$/, right: / to top$/ }, ways = { left: [-65, 12], up: [12, -60], right: [65, -14] };
    for (const way of ['left', 'up', 'right'] as const) for (const early of [0.2, 0.5, 0.9]) for (const off of [-0.15, 0, 0.12]) for (const tuck of [0, 0.4]) {
      const sim = new Wall({ ...DEFAULTS }), [x, y] = ways[way];
      let lands = 0, t = 0, since = 0, got = '', down = false, used = false;
      for (let i = 0; i < 3600 && !got; i++) {
        if (lands === 1 && !used && sim.phase === 'air' && sim.vy < 0 && sim.y < 1 + early * 3) [used, down] = [true, true];
        if (down && sim.phase !== 'wall') t += STEP;
        if (sim.countdown >= 1 + off) down = false;
        if (sim.phase === 'air' && !sim.springs) { since += STEP; down = since > 0.12 && since < 0.12 + tuck; }
        const far = sim.springs ? Math.min(1, t / 0.14) : 0;
        sim.step({ down, dx: x * far, dy: y * far });
        for (const e of sim.events.splice(0)) {
          if (e.type === 'link') got = e.name;
          if (e.type === 'land' && ++lands > 2) got = e.grade === 'flop' ? 'crash' : e.trick || '-';
        }
      }
      expect(got, `${way}, held from ${early}, let go ${off}, tucked ${tuck}`).toMatch(ends[way]);
    }
  });

  it('asks for more as more has been landed', () => {
    const you = fresh(), first = new Set<string>(), later = new Set<string>();
    for (let n = 0; n < 4; n++) first.add(makeAsk('wall', n, you).tricks.join());
    for (const t of ['Drop in', 'Wall flip', 'Wall layout', 'Front layout to top', 'Wall full', 'Wall double full']) you.tricks[t] = 1;
    for (let n = 0; n < 200; n++) later.add(makeAsk('wall', n, you).tricks.join());
    expect(WALLS.findIndex((w) => w.join() === [...first].pop())).toBeLessThan(8);
    expect(later.size).toBeGreaterThan(11);
    for (const easy of first) expect(later.has(easy)).toBe(false);
  });

  it('never jumps, and never goes through the wall', () => {
    for (const e of CLIMBS) {
      let x = 0, y = 0, angle = 0, seen = 0;
      play([...e.plan, ...(e.plan.length > 1 || e.name.startsWith('Wall ') && e.name !== 'Wall walk' ? [RUN] : [{ do: 'drop' } as Go])], 3.5, ({ sim }) => {
        if (seen++ && sim.phase !== 'flop') {
          expect(Math.hypot(sim.x - x, sim.y - y) / STEP, `${e.name} moves in ${sim.phase}`).toBeLessThan(13);
          expect(Math.abs(Math.sin(sim.angle - angle)) / STEP, `${e.name} turns in ${sim.phase}`).toBeLessThan(13);
          for (const [k, p] of Object.entries(sim.joints)) if (p.y < WALL_H - 0.15) expect(p.x, `${k} in ${e.name}`).toBeLessThan(1.95);
        }
        [x, y, angle] = [sim.x, sim.y, sim.angle];
      });
    }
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

it('takes over from the trampoline and hands back to it at any moment, without a jump or a fall', () => {
  const none = { down: false, dx: 0, dy: 0 }, spare = (s: Trampoline) => Object.assign(Object.create(Object.getPrototypeOf(s) as object) as Trampoline, structuredClone({ ...s, events: [] }));
  const goesOn = (to: Trampoline, from: Trampoline) => {
    const was = { ...from.drawJoints().pelvis };
    if (from instanceof Wall) from.letGo();
    to.take(from);
    const now = to.drawJoints().pelvis;
    expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(0.05);
    for (let i = 0; i < 240 * 3; i++) {
      to.step(none);
      for (const e of to.events.splice(0)) if (e.type === 'land') expect(e.grade).not.toBe('flop');
    }
    expect(Math.abs(to.x)).toBeLessThan(1.1);
  };
  for (const dx of [0, -90]) {
    const bed = new Trampoline({ ...DEFAULTS }), wall = new Wall({ ...DEFAULTS });
    for (let i = 0; i < 240 * 8; i++) {
      for (const s of [bed, wall]) {
        const at = s.countdown;
        s.step(at > 0.3 && at < 1 ? { down: true, dx: dx * Math.min(1, (at - 0.3) / 0.2), dy: 0 } : none);
        s.events.length = 0;
        if (i % 53 === 0 && !s.ragdoll && s.phase !== 'flop') goesOn(s === wall ? new Trampoline({ ...DEFAULTS }) : new Wall({ ...DEFAULTS }), spare(s));
      }
    }
  }
});
