import { describe, expect, it } from 'vitest';
import { JOINTS, lowest, placeJoints, POSES, relativeInertia, shapeOf } from '../src/sim/body';
import { nameTrick } from '../src/sim/tricks';
import { offUpright, STEP, Trampoline } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { play, rng, tally } from './bot';

const idle = { down: false, dx: 0 };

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
      sim.step({ down: i > 60 && i < 160, dx: 0 });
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
    expect(lands.some((l) => l.trick.name === 'Back flip')).toBe(true);
  });

  it('flops when still tucked and upside down, then recovers by itself', () => {
    const sim = new Trampoline({ ...DEFAULTS });
    sim.angle = 2.6;
    const seen = new Set<string>();
    for (let i = 0; i < 12 / STEP; i++) {
      sim.step({ down: i > 20 && !seen.has('land'), dx: 0 });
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
      let down = false, dx = 0;
      for (let i = 0; i < 60 / STEP; i++) {
        if (r() < 0.02) down = !down;
        if (!down) dx = 0;
        else if (r() < 0.05) dx = (r() - 0.5) * 300;
        sim.step({ down, dx });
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

describe('trick names', () => {
  const n = (flips: number, forward: boolean, halfTwists: number, tucked = true, twistedEarly = false) =>
    nameTrick({ flips, forward, halfTwists, tucked, twistedEarly }).name;
  it('uses the real ones', () => {
    expect(n(1, true, 1)).toBe('Barani');
    expect(n(1, false, 2)).toBe('Full');
    expect(n(2, false, 2, true, true)).toBe('Full-in');
    expect(n(2, false, 6)).toBe('Miller');
    expect(n(3, true, 1)).toBe('Triffis');
  });
  it('describes everything else plainly', () => {
    expect(n(1, false, 0)).toBe('Back flip');
    expect(n(1, false, 0, false)).toBe('Back layout');
    expect(n(2, true, 0)).toBe('Double front');
    expect(n(1, false, 1)).toBe('Back flip, half twist');
    expect(n(7, false, 3)).toBe('7x back, 1½ twist');
    expect(n(0, true, 2)).toBe('Full turn');
    expect(n(0, true, 0, false)).toBe('');
  });
});
