import { describe, expect, it } from 'vitest';
import { JOINTS, lowest, placeJoints, POSES, relativeInertia, shapeOf } from '../src/sim/body';
import { upgrade, type Save } from '../src/save';
import { nameTrick, type AirShape, type Surface, type TrickInput } from '../src/sim/tricks';
import { offUpright, STEP, Trampoline, type Controls } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { play, rng, tally } from './bot';

const idle = { down: false, dx: 0, dy: 0 };

describe('body', () => {
  it('spins faster the tighter it gets, by the tuned ratio', () => {
    const open = relativeInertia(shapeOf(POSES.open), 3.2);
    const tuck = relativeInertia(shapeOf(POSES.tuck), 3.2);
    expect(open).toBeCloseTo(1);
    expect(open / tuck).toBeCloseTo(3.2);
  });

  it('keeps its size through rotation and mirrors after a half twist', () => {
    const s = shapeOf(POSES.crouch);
    const right = placeJoints(s, 0, 0, 0, 0), left = placeJoints(s, 0, 0, 0, Math.PI);
    expect(left.toeL.x).toBeCloseTo(-right.toeL.x);
    const turned = placeJoints(s, 0, 0, Math.PI, 0);
    expect(turned.head.y).toBeCloseTo(-right.head.y);
  });
});

describe('trampoline', () => {
  it('keeps momentum constant in the air whatever the thumb does', () => {
    const sim = new Trampoline({ ...DEFAULTS });
    sim.momentum = -2;
    let slow = Infinity, fast = 0;
    for (let i = 0; i < 300 && sim.phase === 'air'; i++) {
      sim.step({ down: i > 60 && i < 160, dx: 0, dy: 0 });
      expect(sim.momentum).toBe(-2);
      slow = Math.min(slow, Math.abs(sim.spinRate));
      fast = Math.max(fast, Math.abs(sim.spinRate));
    }
    expect(fast / slow).toBeGreaterThan(2.8);
  });

  it('bounces gently for ever when left alone, without flopping', () => {
    const { lands, sim } = play(120, { lean: 0, flips: 0 }, 0);
    const alone = new Trampoline({ ...DEFAULTS });
    for (let i = 0; i < 60 / STEP; i++) alone.step(idle);
    expect(alone.jumpHeight).toBeCloseTo(DEFAULTS.minHeight, 1);
    expect(tally(lands).flop).toBe(0);
    expect(sim.jumpHeight).toBeGreaterThan(5); // well-timed presses climb
  });

  it('lands most single flips for a casual player', () => {
    const { lands } = play(120, { lean: -1, flips: 1 }, 100);
    const c = tally(lands);
    expect((c.clean + c.stomped) / lands.length).toBeGreaterThan(0.7);
    expect(lands.some((l) => l.trick === 'Back tuck')).toBe(true);
  });

  it('flops when still tucked and upside down, then recovers by itself', () => {
    const sim = new Trampoline({ ...DEFAULTS });
    sim.angle = 2.6;
    const seen = new Set<string>();
    for (let i = 0; i < 12 / STEP; i++) {
      sim.step({ down: i > 20 && !seen.has('land'), dx: 0, dy: 0 });
      for (const e of sim.events.splice(0)) seen.add(e.type === 'land' ? 'land' : e.type), seen.add(e.type === 'land' ? e.grade : '');
    }
    expect(seen.has('flop')).toBe(true);
    expect(seen.has('recover')).toBe(true);
    expect(sim.phase).not.toBe('flop');
  });

  it('counts a full twist', () => {
    const { lands } = play(90, { lean: -1, flips: 1, twist: true }, 0);
    expect(lands.some((l) => l.halfTwists === 2)).toBe(true);
  });

  it('gives the same result every time for the same input', () => {
    const a = play(60, { lean: 1, flips: 2 }, 80, 3), b = play(60, { lean: 1, flips: 2 }, 80, 3);
    expect(a.lands).toEqual(b.lands);
    expect(a.sim.y).toBe(b.sim.y);
  });

  it('survives a minute of random mashing with sane numbers', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = rng(seed * 991), sim = new Trampoline({ ...DEFAULTS });
      let down = false, dx = 0, dy = 0;
      for (let i = 0; i < 60 / STEP; i++) {
        if (r() < 0.02) down = !down;
        if (!down) dx = dy = 0;
        else if (r() < 0.05) dx = (r() - 0.5) * 300, dy = (r() - 0.5) * 300;
        sim.step({ down, dx, dy });
        sim.events.length = 0;
        const j = sim.drawJoints();
        for (const k of JOINTS) {
          if (!Number.isFinite(j[k].x + j[k].y) || Math.abs(j[k].x) > 3.2 || j[k].y < -2) {
            throw new Error(`seed ${seed} step ${i} ${sim.phase} ${k} ${j[k].x},${j[k].y}`);
          }
        }
        if (sim.phase === 'bed') expect(lowest(sim.joints)).toBeCloseTo(-sim.sag, 5);
      }
    }
  });

  it('measures lean from upright either way round', () => {
    expect(offUpright(Math.PI * 4 + 0.1)).toBeCloseTo(0.1);
    expect(offUpright(-Math.PI * 2 - 0.1)).toBeCloseTo(-0.1);
  });
});

describe('drops', () => {
  /** One jump with fixed controls in the air; returns what it landed as. */
  const jump = (set: (s: Trampoline) => void, air: (s: Trampoline) => Controls = () => idle) => {
    const sim = new Trampoline({ ...DEFAULTS });
    set(sim);
    for (let i = 0; i < 1200; i++) {
      sim.step(air(sim));
      const e = sim.events.splice(0).find((x) => x.type === 'land');
      if (e?.type === 'land') return e;
    }
    throw new Error('never landed');
  };

  it('holding a pike to the bed is a seat drop', () => {
    const e = jump(() => {}, (s) => ({ down: s.airTime > 0.3, dx: 0, dy: s.airTime > 0.32 ? 60 : 0 }));
    expect([e.trick, e.surface, e.grade]).toEqual(['Seat drop', 'seat', 'clean']);
  });

  it('a short swipe goes to the back or front and swings up to the feet after', () => {
    const { lands } = play(30, { lean: -0.25, flips: 0 }, 0);
    expect(lands.some((l) => l.surface === 'back' && l.trick === 'Back drop')).toBe(true);
    expect(lands.filter((l) => l.grade === 'flop').length).toBe(0);
    expect(lands.some((l, i) => l.surface === 'feet' && lands[i - 1]?.surface === 'back')).toBe(true);
    expect(play(30, { lean: 0.25, flips: 0 }, 0).lands.some((l) => l.trick === 'Front drop')).toBe(true);
  });

  it('splits and pikes name a plain jump', () => {
    const during = (dy: number) => (s: Trampoline) => ({ down: s.airTime > 0.3 && s.airTime < 0.8, dx: 0, dy: s.airTime > 0.32 ? dy : 0 });
    expect(jump(() => {}, during(-60)).trick).toBe('Split jump');
    expect(jump(() => {}, during(60)).trick).toBe('Pike jump');
  });
});

describe('timing', () => {
  it('counts perfects in a row and rewards them with height', () => {
    const steady = play(40, { lean: 0, flips: 0 }, 0), sloppy = play(40, { lean: 0, flips: 0 }, 260);
    expect(steady.calls.perfect).toBeGreaterThan(steady.lands.length * 0.8);
    expect(sloppy.calls.perfect).toBeLessThan(steady.calls.perfect * 0.8);
    expect(steady.peak).toBeGreaterThan(sloppy.peak);
  });
});

describe('saves', () => {
  it('carries 0.1 tricks over under their new names', () => {
    const old = { version: 1, best: 7.3, tricks: { '1b0': { name: 'Back flip', count: 2 }, '1b2': { name: 'Full', count: 3 } } };
    const now = upgrade(old as unknown as Save);
    expect(now.tricks).toEqual({ 'Back tuck': 2, Full: 3 });
    expect(now.best).toBe(7.3);
    expect(upgrade(now)).toEqual(now);
  });
});

describe('trick names', () => {
  const n = (dir: 'back' | 'front', twists: number[], shape: AirShape = 'tuck', o: Partial<TrickInput> = {}) =>
    nameTrick({ from: 'feet', to: 'feet', quarters: twists.length * 4, forward: dir === 'front', twists, shape, ...o });
  it.each([
    ['Back tuck', n('back', [0])], ['Back pike', n('back', [0], 'pike')], ['Back layout', n('back', [0], 'layout')],
    ['Flash kick', n('back', [0], 'kick')], ['Back half', n('back', [1])], ['Full', n('back', [2])],
    ['Back 1½', n('back', [3])], ['Double full', n('back', [4])], ['Triple full', n('back', [6])],
    ['Front tuck', n('front', [0])], ['Barani', n('front', [1])], ['Front full', n('front', [2])],
    ['Rudi', n('front', [3])], ['Randi', n('front', [5])],
    ['Double back', n('back', [0, 0])], ['Double back pike', n('back', [0, 0], 'pike')], ['Double layout', n('back', [0, 0], 'layout')],
    ['Full-in', n('back', [2, 0])], ['Full-out', n('back', [0, 2])], ['Half-in half-out', n('back', [1, 1])],
    ['Full-in full-out', n('back', [2, 2])], ['Miller', n('back', [2, 4])],
    ['Barani-out', n('front', [0, 1])], ['Rudi-out', n('front', [0, 3])], ['Triffis', n('front', [0, 0, 1])],
    ['Full-mid triple back', n('back', [0, 2, 0])], ['Quad back', n('back', [0, 0, 0, 0])],
  ])('%s', (want, got) => expect(got).toBe(want));

  it('names what starts or ends on the bed', () => {
    const q = (quarters: number, dir: 'back' | 'front', from: Surface, to: Surface, h = 0) =>
      nameTrick({ from, to, quarters, forward: dir === 'front', twists: [h], shape: 'tuck' });
    expect(q(5, 'front', 'back', 'feet')).toBe('Ball-out');
    expect(q(5, 'front', 'back', 'feet', 1)).toBe('Barani ball-out');
    expect(q(5, 'back', 'front', 'feet')).toBe('Cody');
    expect(q(3, 'back', 'back', 'feet')).toBe('Kaboom');
    expect(q(3, 'front', 'feet', 'back')).toBe('¾ front');
    expect(q(5, 'back', 'feet', 'back')).toBe('1¼ back');
    expect(q(0, 'back', 'seat', 'seat', 1)).toBe('Swivel hips');
    expect(q(1, 'front', 'back', 'feet')).toBe('');
    expect(q(0, 'back', 'feet', 'feet', 2)).toBe('Full turn');
  });
});
