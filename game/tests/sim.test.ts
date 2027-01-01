import { hourAt } from '../src/render/palette';
import { dive } from './dives';
import { jumpOnce } from './flat';
import { heldThrough, KINDS, OTHERS, score } from './thumbs';
import { advice, Guide } from '../src/guide';
import { BEDS, costOf, earn, freshFit, GIFTS, goFor, keyOf, newLooks, nextGift, owns, PARTS, SCENES, SETS, surprise, TRACKS, TRAILS, wearable } from '../src/looks';
import { HAIR } from '../src/render/hair';
import { CLIFFS, DIVES, makeAsk, PASSES, progress, reward, soFar, Tally, worth } from '../src/asks';
import { BOOK, ENTRIES } from '../src/sim/book';
import { Demo, type Script } from '../src/sim/demo';
import { DEMOS } from '../src/sim/demos';
import { describe, expect, it } from 'vitest';
import { JOINTS, lowest, placeJoints, seenTwist, POSES, relativeInertia, shapeOf, type Joints } from '../src/sim/body';
import { fresh, upgrade, type Save } from '../src/save';
import { nameTrick, type AirShape, type Surface, type TrickInput } from '../src/sim/tricks';
import { offUpright, STEP, Trampoline, type Controls, type GameEvent } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { play, rng, tally } from './bot';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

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
  it('tucks after a full that ended with the thumb held, once it has lifted and come down on the bed', () => {
    const demo = new Demo(DEMOS.Full, 'feet'), { sim } = demo;
    for (let i = 0; i < 20 / STEP && !demo.landed; i++) demo.step();
    expect([demo.landed, sim.phase]).toEqual(['Full', 'bed']);
    for (let i = 0; i < 12; i++) sim.step(idle);
    for (let i = 0; i < 2 / STEP && !(sim.phase === 'air' && sim.airTime > 0.5); i++) sim.step({ down: true, dx: sim.phase === 'air' || sim.bedProgress > 0.57 ? -70 : 0, dy: 0 });
    expect(sim.thumb?.now).toBe('tuck');
  });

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

  it('never jolts on an open landing: speed carries through touchdown and take-off', () => {
    const sim = new Trampoline({ ...DEFAULTS });
    let y = sim.y, v = NaN, worst = 0;
    for (let i = 0; i < 40 / STEP; i++) {
      const thrown = sim.phase === 'bed' ? sim.bedProgress > 0.57 : sim.airTime < 0.7;
      sim.step({ down: thrown || sim.phase === 'bed', dx: thrown ? -70 : 0, dy: 0 });
      sim.events.length = 0;
      const now = (sim.y - y) / STEP;
      if (sim.phase === 'flop') v = NaN;
      else {
        if (!Number.isNaN(v)) worst = Math.max(worst, Math.abs(now - v) / Math.max(5, Math.abs(sim.vy)));
        v = now;
      }
      y = sim.y;
    }
    expect(worst).toBeLessThan(0.2); // of the speed it is moving at, in one step
  });

  it('a single, a double or a triple is a choice at any height', () => {
    for (const height of [5, 9, 14]) {
      for (const want of [1, 2, 3]) {
        const sim = new Trampoline({ ...DEFAULTS });
        const vy = Math.sqrt(2 * sim.tuning.gravity * height);
        Object.assign(sim, { vy: -vy, jumpHeight: height, y: 1.2 });
        let done = false, flips = -1, bounced = false;
        while (flips < 0) {
          const ready = sim.phase === 'bed' && sim.bedProgress >= 0.57;
          bounced ||= ready;
          const o = sim.outlook();
          done ||= bounced && sim.phase === 'air' && sim.airTime > 0.2 && o.flips >= want && o.good > 0.8;
          sim.step({ down: !done, dx: bounced ? -70 : 0, dy: 0 });
          for (const e of sim.events.splice(0)) if (e.type === 'land' && bounced) {
            flips = e.flips;
            expect([height, want, e.flips, e.grade === 'flop']).toEqual([height, want, want, false]);
          }
        }
      }
    }
  });

  it('gives the same result every time for the same input', () => {
    const a = play(60, { lean: 1, flips: 2 }, 80, 3), b = play(60, { lean: 1, flips: 2 }, 80, 3);
    expect(a.lands).toEqual(b.lands);
    expect(a.sim.y).toBe(b.sim.y);
  });

  it.each(Array.from({ length: 12 }, (_, i) => i + 1))('survives a minute of random mashing with sane numbers, seed %i', (seed) => {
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

  it('a quick flick in the air lands on the back or the front, out of a jump or a flip', () => {
    for (const h of [2, 4, 8]) for (const swipe of [0, -70, 70]) for (const [px, to] of [[-50, 'back'], [50, 'front']] as const) {
      const T = Math.sqrt((8 * h) / DEFAULTS.gravity);
      for (const at of [0.15, 0.35, 0.5]) {
        const { lands: [e], said } = jumpOnce({ h, swipe, flicks: [[T * at, px]] });
        expect([h, swipe, at, said, e.surface, e.grade, e.trick]).toEqual([h, swipe, at, [to], to, 'clean', to === 'back' ? 'Back drop' : 'Front drop']);
      }
    }
  });
  it('does what it said, whatever else is going on, or says it is too late', () => {
    const r = rng(5);
    let yes = 0, late = 0;
    for (let i = 0; i < 160; i++) {
      const h = 2 + r() * 12, T = Math.sqrt((8 * h) / DEFAULTS.gravity), at = T * (0.1 + 0.75 * r()), px = r() < 0.5 ? -50 : 50, swipe = [0, -70, 70][i % 3], slant = swipe ? [0, 0, 62, -62][i % 4] : 0;
      const { lands: [e], said } = jumpOnce({ h, swipe, slant, flicks: [[at, px]], ...(i % 2 && at > 0.4 && { tuck: [0.05, at - 0.1] }), ...(i % 5 === 0 && at > 0.9 && { twist: [0.2, at - 0.2, 70] }) });
      if (!said.length) continue; // so late that it is for the next one
      if (said[0] === 'late') { late++; continue; }
      yes++;
      expect([i, e.surface, e.grade]).toEqual([i, px < 0 ? 'back' : 'front', 'clean']);
    }
    expect(yes).toBeGreaterThan(100);
    expect(late).toBeLessThan(32);
  });
  it('the same flick again is back to the feet, and the other one swaps', () => {
    const land = (flicks: [number, number][], swipe = 0) => jumpOnce({ h: 6, swipe, flicks }).lands[0];
    expect(land([[0.5, -50], [0.9, -50]])).toMatchObject({ surface: 'feet', trick: '' });
    expect(land([[0.5, -50], [0.9, 50]]).surface).toBe('front');
    expect(land([[0.5, 50], [0.9, 50]], -70)).toMatchObject({ surface: 'feet', trick: 'Back layout' });
  });
  it('lies back smoothly', () => {
    for (const h of [2, 5, 12]) for (const at of [0.3, 0.6]) expect(jumpOnce({ h, flicks: [[at, -50]] }).jolt).toBeLessThan(45);
  });
  it('a back drop goes straight into a kaboom', () => {
    for (const h of [3, 5, 9]) expect(jumpOnce({ h, flicks: [[0.5, -50]], then: 'kaboom' }).lands.map((e) => [e.trick, e.grade === 'flop'])).toEqual([['Back drop', false], ['Kaboom', false]]);
  });

  it('the jump after a good run is a cheer, and after a near thing or a fall it is not', () => {
    // Comes down `off` rad from upright out of a flip, having landed `line` already, then does nothing, or swipes.
    const after = (off: number, line = 0, swipe = 0) => {
      const s = new Trampoline({ ...DEFAULTS });
      Object.assign(s, { y: 2.1, vy: -7, angle: off + 2 * Math.PI, startAngle: 0, momentum: 0.02, jumpHeight: 5, assistLeft: 0, line });
      let land: GameEvent | undefined, moved = 0;
      for (let i = 0; i < 5 / STEP; i++) {
        s.step({ down: s.phase === 'bed' && !!swipe && s.bedProgress < 0.55, dx: swipe * Math.min(1, s.bedProgress * 5), dy: 0 });
        for (const e of s.events.splice(0)) {
          if (e.type === 'land') land ??= e;
          if (e.type === 'launch' && land && !(land.type === 'land' && land.grade === 'flop' && s.cheer === '')) return { land, cheer: s.cheer, moved, s };
        }
        if (s.phase === 'bed') moved = Math.max(moved, Math.abs(s.x));
      }
      throw new Error('never left again');
    };
    expect(after(0, 6).cheer).toBe('pump');
    expect(after(0).cheer).toBe(''); // one flip is nothing special
    expect(after(0, 6, 70).cheer).toBe(''); // busy
    const near = after(0.8, 6);
    expect(near.cheer).toBe('phew');
    expect(near.land).toMatchObject({ grade: 'sketchy' });
    expect(near.land.type === 'land' && near.land.over).toBeGreaterThan(33);
    expect(near.moved).toBeGreaterThan(0.1); // a step to catch it
    expect(near.moved).toBeLessThan(0.5);
    expect(after(-0.8).land).toMatchObject({ over: expect.closeTo(-48, -1) });
    expect(after(2.6, 6).cheer).toBe('shake');
  });
  it('a cheer is only for show: it comes down square, at the same moment', () => {
    const fly = (line: number) => {
      const s = new Trampoline({ ...DEFAULTS });
      Object.assign(s, { y: 2.1, vy: -7, jumpHeight: 5, line, landing: { grade: 'stomped', flips: 1 } });
      for (let i = 0, up = false; i < 8 / STEP; i++) {
        s.step({ down: false, dx: 0, dy: 0 });
        for (const e of s.events.splice(0)) {
          if (e.type === 'launch') up = true;
          if (e.type === 'land' && up) return { at: s.airTime, grade: e.grade, trick: e.trick };
        }
      }
      throw new Error('never landed');
    };
    const plain = fly(0), cheer = fly(9);
    expect(cheer).toMatchObject({ grade: 'stomped', trick: '' });
    expect(Math.abs(cheer.at - plain.at)).toBeLessThan(0.03);
  });

  it('names a plain pike jump', () => {
    const pike = (s: Trampoline) => ({ down: s.airTime > 0.3 && s.airTime < 0.8, dx: 0, dy: s.airTime > 0.32 ? 60 : 0 });
    expect(jump(() => {}, pike).trick).toBe('Pike jump');
  });

  it('landing flat out of a flip is rare, and never clean', () => {
    const { lands } = play(120, { lean: -1, flips: 1 }, 260, 11);
    const flat = lands.filter((l) => l.surface === 'back' || l.surface === 'front');
    expect(flat.length / lands.length).toBeLessThan(0.15);
    expect(flat.every((l) => l.grade === 'sketchy')).toBe(true);
  });

  it('kabooms and codys work from a modest height, with a forgiving moment to let go', () => {
    for (const [surface, way, name] of [['back', -1, 'Kaboom'], ['front', -1, 'Cody'], ['back', 1, 'Ball-out']] as const) {
      let good = 0;
      const holds = [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95];
      for (const hold of holds) {
        const sim = new Trampoline({ ...DEFAULTS });
        const rest = surface === 'back' ? -Math.PI / 2 : Math.PI / 2;
        Object.assign(sim, { phase: 'air', vy: -6, y: 0.9, jumpHeight: 4, angle: rest, startAngle: rest, meantFlat: true });
        let landed = '', first = true;
        for (let i = 0; i < 1600 && !landed; i++) {
          const swing = sim.phase === 'bed' ? sim.bedProgress > 0.57 : !first && sim.airTime < hold;
          sim.step({ down: swing || sim.phase === 'bed', dx: swing ? way * 70 : 0, dy: 0 });
          for (const e of sim.events.splice(0)) if (e.type === 'land') {
            if (first) expect(e.surface).toBe(surface);
            else landed = `${e.trick} ${e.grade}`;
            first = false;
          }
        }
        if (landed.startsWith(name) && /clean|stomped/.test(landed)) good++;
      }
      expect([name, good >= 4]).toEqual([name, true]);
    }
  });

  it('a kaboom drives the heels into the bed', () => {
    const sim = new Trampoline({ ...DEFAULTS });
    let slid = 0, gap = Infinity, seenBack = false, trick = '', kicks = 0;
    for (let i = 0; i < 9 / STEP && !trick; i++) {
      const bed = sim.phase === 'bed', onBack = bed && sim.surface === 'back';
      seenBack ||= onBack;
      const swing = onBack ? sim.bedProgress >= 0.57 : bed && sim.bedProgress < 0.57;
      sim.step({ down: bed && (onBack || swing), dx: swing && onBack ? -70 : onBack ? 0 : -Math.min(18, swing ? (slid += 180 * STEP) : slid), dy: 0 });
      if (onBack && sim.phase === 'bed') gap = Math.min(gap, Math.min(sim.joints.ankleL.y, sim.joints.toeL.y) + sim.sag);
      for (const e of sim.events.splice(0)) {
        if (e.type === 'touch' && onBack && sim.bedProgress > 0.3) kicks++;
        if (e.type === 'launch' && onBack) trick = 'gone';
      }
    }
    expect(seenBack).toBe(true);
    expect(gap).toBeLessThan(0.03); // the feet reach the mat
    expect(kicks).toBe(1);
  });
});

describe('swing', () => {
  /** Holds from `press` s before touching down and swipes at a point in the bounce. */
  const swing = (press: number, at: number, dx = -70, hold = 0) => {
    const sim = new Trampoline({ ...DEFAULTS });
    let call = '', held = false, launched = false;
    for (let i = 0; i < 6 / STEP && !launched; i++) {
      const g = sim.tuning.gravity;
      const left = sim.phase === 'air' && sim.vy < 0 ? (sim.vy + Math.sqrt(sim.vy ** 2 + 2 * g * sim.height)) / g : 9;
      held ||= left < press || sim.phase === 'bed';
      sim.step({ down: held, dx: held ? hold + (sim.phase === 'bed' && sim.bedProgress >= at ? dx : 0) : 0, dy: 0 });
      for (const e of sim.events.splice(0)) {
        if (e.type === 'timing') call = e.call;
        if (e.type === 'launch') launched = true;
      }
    }
    return { sim, call };
  };

  it('works however early the hold starts', () => {
    for (const press of [0, 0.1, 0.25, 0.45, 0.8]) {
      const { sim, call } = swing(press, 0.57);
      expect([press, call]).toEqual([press, 'perfect']);
      expect(sim.momentum).toBeLessThan(-2);
    }
  });

  /** Bounces to the second landing with a thumb path given in px, then says whether a back flip was thrown. */
  const thrown = (press: number, path: (bed: number, s: Trampoline) => number, wait = (_: number) => 0, lift = 9) => {
    const sim = new Trampoline({ ...DEFAULTS });
    let held = -1, spin = 0;
    for (let i = 0; i < 6 / STEP; i++) {
      const g = sim.tuning.gravity;
      const left = sim.phase === 'air' && sim.vy < 0 ? (sim.vy + Math.sqrt(sim.vy ** 2 + 2 * g * sim.height)) / g : 9;
      if (held < 0 && left < press) held = 0;
      if (held >= 0) held += STEP;
      const since = sim.phase === 'bed' ? sim.bedProgress : sim.vy > 0 && held >= 0 ? 1 + sim.airTime * 2 : -1;
      sim.step({ down: held >= 0 && since < lift, dx: held < 0 ? 0 : wait(held) + (since > 0 ? path(since, sim) : 0), dy: 0 });
      sim.events.length = 0;
      if (held >= 0 && sim.phase === 'air' && sim.vy > 0 && sim.airTime > 0.4) { spin = sim.momentum; break; }
    }
    return spin;
  };
  const flick = (at: number, px: number, over = 0.16) => (p: number) => Math.min(1, Math.max(0, (p - at) / over)) * -px;

  it('a flip is never lost: thumb drifting while it waits', () => {
    expect(thrown(0.45, flick(0.5, 48), (t) => Math.min(30, t * 60))).toBeLessThan(-0.9);
  });
  it('a flip is never lost: thumb springing back after the flick', () => {
    expect(thrown(0.3, (p) => (p < 0.7 ? flick(0.5, 60)(p) : -60 + Math.min(56, (p - 0.7) * 300)))).toBeLessThan(-0.9);
  });
  it('a flip is never lost: swipe finishing just after take-off', () => {
    expect(thrown(0.3, flick(1.25, 60, 0.2))).toBeLessThan(-0.9);
  });
  it('a flip is never lost: a flick that ends within a frame', () => {
    expect(thrown(0.3, (p) => (p > 0.6 ? -60 : 0), undefined, 0.6)).toBeLessThan(-0.9);
  });
  it('a flip is never lost: holding early while coming down from a flip', () => {
    for (const early of [1.1, 1, 0.9, 0.8, 0.7, 0.5, 0.3]) {
      const sim = new Trampoline({ ...DEFAULTS });
      Object.assign(sim, { vy: -7, jumpHeight: 5, y: 1.2 });
      let stage = 0, spin = 0, let_go = false;
      for (let i = 0; i < 8 / STEP && !spin; i++) {
        const g = sim.tuning.gravity, left = (sim.vy + Math.sqrt(Math.max(0, sim.vy ** 2 + 2 * g * sim.height))) / g;
        if (stage === 0 && sim.phase === 'bed') stage = 1; // first bounce: throw a single
        if (stage === 1 && sim.phase === 'air' && sim.vy < 0 && left < early) stage = 2; // thumb back down, early
        const o = sim.outlook();
        if (stage === 1 && sim.phase === 'air' && sim.airTime > 0.2 && o.good > 0.9) let_go = true;
        const swipe = sim.phase === 'bed' && sim.bedProgress > 0.57 ? -60 : 0;
        if (stage === 1) sim.step({ down: !let_go, dx: sim.phase === 'air' ? -60 : swipe, dy: 0 });
        else sim.step({ down: stage === 2, dx: stage === 2 ? (sim.vy > 0 && sim.phase === 'air' ? -60 : swipe) : 0, dy: 0 });
        sim.events.length = 0;
        if (stage === 2 && sim.phase === 'flop') spin = 99;
        if (stage === 2 && sim.phase === 'air' && sim.vy > 0 && sim.airTime > 0.25) spin = sim.momentum;
      }
      expect([early, spin < -0.9]).toEqual([early, true]);
    }
  });

  it('a well-timed swing spins harder than a poor one', () => {
    const good = swing(0.2, 0.57), poor = swing(0.2, 0.05);
    expect(poor.call).toBe(''); // straight after touching down it only chooses, and holding on through is not a timed throw
    expect(swing(0.2, 0.88).call).toBe('late');
    expect(Math.abs(good.sim.momentum)).toBeGreaterThan(Math.abs(poor.sim.momentum) * 1.05);
  });

  it('the thumb can stay down from the swing into the tuck without changing the flip', () => {
    const { sim } = swing(0.2, 0.57);
    const spin = sim.momentum;
    for (let i = 0; i < 100; i++) sim.step({ down: true, dx: -70, dy: 0 });
    expect(sim.momentum).toBeCloseTo(spin, 5);
    expect(sim.pose.hip).toBeGreaterThan(1.8);
  });

  it('a long swipe does not turn into a twist, a second slide does', () => {
    const { sim } = swing(0.2, 0.57, -50);
    for (let i = 0; i < 160; i++) sim.step({ down: true, dx: -50 - Math.min(90, i * 1.5), dy: 0 });
    expect(Math.abs(sim.twist)).toBeLessThan(0.05);
    for (let i = 0; i < 60; i++) sim.step({ down: true, dx: -80, dy: 0 });
    expect(Math.abs(sim.twist)).toBeGreaterThan(0.8);
  });

  it('counts down to the moment without jumping about', () => {
    const sim = new Trampoline({ ...DEFAULTS });
    let last = 0, at = -1;
    for (let i = 0; i < 3 / STEP; i++) {
      sim.step(idle);
      const now = sim.countdown;
      if (now > 0 && last > 0) expect(Math.abs(now - last)).toBeLessThan(0.06);
      if (at < 0 && now >= 1) at = sim.bedProgress;
      last = now;
    }
    expect(at).toBeCloseTo(DEFAULTS.sweetSpot, 1);
  });
});

describe('twist', () => {
  /** Half twists a second with the thumb slid this far. */
  const speed = (px: number) => {
    const sim = new Trampoline({ ...DEFAULTS });
    Object.assign(sim, { vy: 9, y: 2 });
    for (let i = 0; i < 40; i++) sim.step(idle);
    const slide = (i: number) => Math.min(px, i * 1.2);
    for (let i = 0; i < 180; i++) sim.step({ down: true, dx: slide(i), dy: 0 });
    const from = sim.twist;
    for (let i = 0; i < 60; i++) sim.step({ down: true, dx: px, dy: 0 });
    return Math.abs(sim.twist - from) / Math.PI / (60 * STEP);
  };
  it('sliding further twists faster, by about three times', () => {
    const [small, middle, far] = [40, 80, 125].map(speed);
    expect(small).toBeGreaterThan(1.2);
    expect(middle).toBeGreaterThan(small * 1.5);
    expect(far).toBeGreaterThan(small * 2.5);
  });

  it('comes back low after a flop, however high it was', () => {
    const sim = new Trampoline({ ...DEFAULTS });
    Object.assign(sim, { jumpHeight: 20, vy: -14, y: 1.5, angle: 2.6 });
    let back = 0;
    for (let i = 0; i < 1500 && !back; i++) {
      sim.step(idle);
      for (const e of sim.events.splice(0)) if (e.type === 'recover') back = sim.jumpHeight;
    }
    expect(back).toBe(DEFAULTS.recoverHeight);
  });

  it('flip, hang open, flip again is a Coca-Cola; straight through is a double back', () => {
    const go = (gap: number) => {
      const sim = new Trampoline({ ...DEFAULTS });
      Object.assign(sim, { vy: -10, jumpHeight: 9, y: 1.2 });
      let thrown = false, second = -1, dx = 0;
      for (let i = 0; i < 3000; i++) {
        thrown ||= sim.phase === 'bed' && sim.bedProgress >= 0.57;
        const turned = Math.abs(sim.angle) / (Math.PI * 2);
        const air = sim.phase === 'air' && thrown;
        if (air && turned > 0.72 && second < 0) second = sim.airTime + gap;
        const o = sim.outlook();
        const down = !air || second < 0 || (sim.airTime > second && !(o.flips >= 2 && o.good > 0.8));
        if (air && sim.airTime > second && second > 0 && !down) second = 99; // done: stay open
        sim.step({ down, dx: (dx = thrown && second < 0 ? Math.max(-70, dx - 3) : 0), dy: 0 });
        for (const e of sim.events.splice(0)) if (e.type === 'land' && thrown) return `${e.trick} ${e.grade}`;
      }
      return '';
    };
    expect(go(0.45)).toMatch(/^Coca-Cola (stomped|clean)/);
    expect(go(0)).toMatch(/^Double back (stomped|clean)/);
  });
});

describe('spin', () => {
  /** One jump from `height`: come down, move the thumb, hold the tuck. `path` gives the thumb at each point of the bounce. */
  const jump = (height: number, path: (p: number) => [dx: number, dy: number], after: (sim: Trampoline) => [number, number] = () => [0, 0]) => {
    const sim = new Trampoline({ ...DEFAULTS });
    Object.assign(sim, { vy: -Math.sqrt(2 * DEFAULTS.gravity * height), jumpHeight: height, y: 1.2 });
    const events: GameEvent[] = [];
    let at: [number, number] = [0, 0], peak = 0;
    const go = (down = true) => { sim.step({ down, dx: at[0], dy: at[1] }); events.push(...sim.events.splice(0)); };
    while (sim.phase === 'air' && sim.vy < 0) go();
    while (sim.phase === 'bed') { at = path(sim.bedProgress); go(); }
    const up = sim.jumpHeight, end = at;
    while (sim.phase === 'air' && sim.airTime < 0.9) {
      const [x, y] = after(sim);
      at = [end[0] + x, end[1] + y];
      go();
      peak = Math.max(peak, Math.abs(sim.spinRate));
    }
    return { sim, events, up, peak };
  };
  const slow = (p: number): [number, number] => [-clamp01((p - 0.5) / 0.2) * 72, 0], quick = (p: number): [number, number] => [-clamp01((p - 0.55) / 0.06) * 72, 0];

  it('quick arms at the right moment spin faster than slow ones', () => {
    expect(jump(6, quick).peak).toBeGreaterThan(jump(6, slow).peak * 1.08);
  });

  it('down and then across gives up height for a much faster flip, more so from higher', () => {
    const whip = (p: number): [number, number] => [-clamp01((p - 0.5) / 0.1) * 72, clamp01((p - 0.1) / 0.2) * 60];
    const usual = jump(8, slow), low = jump(3, whip), mid = jump(8, whip), high = jump(14, whip);
    expect(mid.up).toBeLessThan(usual.up * 0.5);
    expect(mid.peak).toBeGreaterThan(usual.peak * 1.35);
    expect(high.peak).toBeGreaterThan(mid.peak);
    expect(mid.peak).toBeGreaterThan(low.peak);
    expect(mid.events.some((e) => e.type === 'launch' && e.fast)).toBe(true);
    expect(usual.events.some((e) => e.type === 'launch' && e.fast)).toBe(false);
  });

  it('swipes that mean a flip get one, however early, late, short, crooked or busy the thumb is', () => {
    for (const kind of Object.keys(KINDS)) expect([kind, (score(kind, 60).flip ?? 0) >= 96]).toEqual([kind, true]);
    for (const [kind, { want }] of Object.entries(OTHERS)) expect([kind, score(kind, 60)[want]]).toEqual([kind, 100]);
    for (let start = -0.2; start < 0.35; start += 0.05) for (const len of [0.06, 0.18]) expect(heldThrough(start, len, 60)).toBe('flip');
  });

  it('a curved swipe down and across counts however round the corner and whenever it starts, and straight slants stay corks', () => {
    /** The thumb goes down `lead` s before landing and draws `path` from `at` s after it, in `len` s. */
    const throwIt = (path: (u: number) => [number, number], at: number, len: number) => {
      const sim = new Trampoline({ ...DEFAULTS });
      Object.assign(sim, { vy: -9, jumpHeight: 8, y: 4 });
      let since = -1;
      for (let i = 0; i < 1200; i++) {
        const g = DEFAULTS.gravity;
        if (sim.phase === 'bed' && since < 0) since = 0;
        const t = since >= 0 ? since : -(sim.vy + Math.sqrt(Math.max(0, sim.vy ** 2 + 2 * g * sim.height))) / g;
        const [x, y] = path(clamp01((t - at) / len));
        sim.step({ down: t > -0.35, dx: -x, dy: y });
        if (since >= 0) since += STEP;
        if (sim.events.splice(0).some((e) => e.type === 'launch')) return sim.thrown;
      }
      return '';
    };
    const bend = (round: number) => (u: number): [number, number] => {
      const a = (u * Math.PI) / 2, sharp = u < 0.45 ? [0, (60 * u) / 0.45] : [(80 * (u - 0.45)) / 0.55, 60];
      return [sharp[0] * (1 - round) + 80 * (1 - Math.cos(a)) * round, sharp[1] * (1 - round) + 60 * Math.sin(a) * round];
    };
    for (const round of [0, 0.5, 1]) for (const at of [-0.15, -0.05, 0.05, 0.15]) for (const len of [0.18, 0.28]) expect([round, at, len, throwIt(bend(round), at, len)]).toEqual([round, at, len, 'Fast back']);
    for (const deg of [40, 45, 50]) for (const at of [-0.1, 0.1]) {
      const r = (deg * Math.PI) / 180;
      expect([deg, at, throwIt((u) => [95 * Math.cos(r) * u, 95 * Math.sin(r) * u], at, 0.2)]).toEqual([deg, at, 'Cork']);
    }
  });

  it('staying low saves the height for the next flip, and only the next one', () => {
    const { sim, events } = jump(9, (p) => [0, clamp01((p - 0.1) / 0.2) * 60]);
    expect(events.some((e) => e.type === 'timing' && e.loaded)).toBe(true);
    const flip = () => {
      let peak = 0, dx = 0;
      while (sim.phase === 'air') sim.step({ down: sim.vy < 0 && sim.height < 0.6, dx: 0, dy: 0 });
      while (sim.phase === 'bed') sim.step({ down: true, dx: (dx = sim.bedProgress > 0.5 ? Math.max(-72, dx - 3) : 0), dy: 0 });
      for (let i = 0; i < 80; i++) { sim.step({ down: true, dx, dy: 0 }); peak = Math.max(peak, Math.abs(sim.momentum)); }
      while (!(sim.outlook().good > 0.9) && sim.airTime < 9) sim.step({ down: true, dx, dy: 0 });
      return peak;
    };
    const first = flip(), next = flip();
    expect(first).toBeGreaterThan(next * 1.35);
  });

  it('sliding up while tucked squeezes tighter and spins about a third faster', () => {
    const loose = jump(6, slow), tight = jump(6, slow, (s) => [0, s.airTime > 0.45 ? -80 : 0]);
    expect(tight.peak / loose.peak).toBeGreaterThan(1.25);
    expect(tight.peak / loose.peak).toBeLessThan(1.5);
  });
});

describe('crashes', () => {
  const crash = (height: number, angle: number) => {
    const sim = new Trampoline({ ...DEFAULTS });
    Object.assign(sim, { jumpHeight: height, vy: -Math.sqrt(2 * DEFAULTS.gravity * height), y: 1.5, angle, momentum: 2 });
    let hit = '', force = 0, top = 0, slams = 0, time = 0;
    for (; time < 5; time += STEP) {
      sim.step(idle);
      for (const e of sim.events.splice(0)) {
        if (e.type === 'land' && e.crash) ({ hit, force } = e.crash);
        if (e.type === 'slam') slams++;
        if (e.type === 'recover') return { hit, force, top, slams, time };
      }
      if (sim.phase === 'flop') top = Math.max(top, sim.y);
      for (const j of Object.values(sim.drawJoints())) expect(Number.isFinite(j.x + j.y) && Math.abs(j.x) < 2.6).toBe(true);
    }
    throw new Error('never got up');
  };
  it('a harder fall hits harder, is thrown back up, and always gets up again', () => {
    const soft = crash(2.5, 3), hard = crash(16, 3);
    for (const c of [soft, hard, crash(8, 2.2), crash(8, -2.2), crash(26, 3), crash(26, 3.7)]) expect(c.time).toBeLessThan(3);
    expect(hard.force).toBeGreaterThan(soft.force);
    expect(hard.top).toBeGreaterThan(soft.top);
    expect(hard.slams).toBeGreaterThan(0);
    expect(hard.hit).toBe('head');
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

describe('saves from 0.2', () => {
  it('folds the confusing names into the drops they were', () => {
    const now = upgrade({ version: 2, lessons: 6, tricks: {
      'Back drop': 1, '¾ front': 2, 'Back layout to back': 1, 'Full to stomach': 3, '1¼ back, full twist': 1, 'Flash kick': 2, 'Back layout': 1, 'Split jump': 4, Full: 5,
    } } as unknown as Save);
    expect(now.tricks).toEqual({ 'Back drop': 5, 'Front drop': 3, 'Back layout': 3, Full: 5 });
    expect(now.lessons).toBe(0);
  });
});

describe('saves from 0.17', () => {
  const from = (tricks: Record<string, number>) => upgrade({
    version: 6, tricks, combo: ['Cork', 'Cork-in back-out'], used: {},
  } as unknown as Save);
  it('calls a snatch cannon by its name everywhere', () => {
    const now = from({ 'Cork-in back-out': 3, Cork: 2 });
    expect(now.tricks).toEqual({ 'Snatch cannon': 3, Cork: 2 });
    expect(now.combo).toEqual(['Cork', 'Snatch cannon']);
    expect(ENTRIES.map((e) => e.name)).toContain('Snatch cannon');
  });
  it('stops spelling out the basics for someone who has played a while, not for someone new', () => {
    expect(from({ Cork: 40 }).used.tuck).toBeGreaterThan(6);
    expect(from({ Cork: 3 }).used).toEqual({});
  });
});

it('gives old saves the names past quint', () => {
  const now = upgrade({ version: 8, tricks: { '6x back': 3, 'Front 6x full': 1, Full: 2 }, dives: { 'Gainer 7x layout': 8 }, combo: ['8x front', 'Full'] } as never);
  expect(now.tricks).toEqual({ 'Sextuple back': 3, 'Front sextuple full': 1, Full: 2 });
  expect(now.dives).toEqual({ 'Gainer septuple layout': 8 });
  expect(now.combo).toEqual(['Octuple front', 'Full']);
});

describe('trick names', () => {
  const n = (dir: 'back' | 'front', twists: number[], shape: AirShape = 'tuck', o: Partial<TrickInput> = {}) =>
    nameTrick({ from: 'feet', to: 'feet', quarters: twists.length * 4, forward: dir === 'front', twists, shape, ...o });
  it.each([
    ['Back tuck', n('back', [0])], ['Back pike', n('back', [0], 'pike')], ['Back layout', n('back', [0], 'layout')],
    ['Back half', n('back', [1])], ['Full', n('back', [2])],
    ['Back 1½', n('back', [3])], ['Double full', n('back', [4])], ['Triple full', n('back', [6])],
    ['Front tuck', n('front', [0])], ['Barani', n('front', [1])], ['Front full', n('front', [2])],
    ['Rudi', n('front', [3])], ['Randi', n('front', [5])], ['Adolph', n('front', [7])], ['Frydolph', n('front', [9])],
    ['Coca-Cola', n('back', [0, 0], 'tuck', { stalls: 1 })], ['Pike Coca-Cola', n('back', [0, 0], 'pike', { stalls: 1 })],
    ['Triple Coca-Cola', n('back', [0, 0, 0], 'tuck', { stalls: 2 })], ['Front Coca-Cola', n('front', [0, 0], 'tuck', { stalls: 1 })],
    ['Double back', n('back', [0, 0])], ['Double back pike', n('back', [0, 0], 'pike')], ['Double layout', n('back', [0, 0], 'layout')],
    ['Full-in', n('back', [2, 0])], ['Full-out', n('back', [0, 2])], ['Half-in half-out', n('back', [1, 1])],
    ['Full-in full-out', n('back', [2, 2])], ['Miller', n('back', [2, 4])],
    ['Barani-out', n('front', [0, 1])], ['Rudi-out', n('front', [0, 3])], ['Triffis', n('front', [0, 0, 1])],
    ['Full-mid triple back', n('back', [0, 2, 0])], ['Quad back', n('back', [0, 0, 0, 0])],
    ['Sextuple back', n('back', Array(6).fill(0))], ['Septuple layout', n('back', Array(7).fill(0), 'layout')], ['Octuple front', n('front', Array(8).fill(0))],
    ['Nonuple back pike', n('back', Array(9).fill(0), 'pike')], ['Decuple back', n('back', Array(10).fill(0))], ['Sextuple full', n('back', [12])],
  ])('%s', (want, got) => expect(got).toBe(want));

  it('names what starts or ends on the bed', () => {
    const q = (quarters: number, dir: 'back' | 'front', from: Surface, to: Surface, h = 0) =>
      nameTrick({ from, to, quarters, forward: dir === 'front', twists: [h], shape: 'tuck' });
    expect(q(5, 'front', 'back', 'feet')).toBe('Ball-out');
    expect(q(5, 'front', 'back', 'feet', 1)).toBe('Barani ball-out');
    expect(q(5, 'back', 'front', 'feet')).toBe('Cody');
    expect(q(3, 'back', 'back', 'feet')).toBe('Kaboom');
    expect(q(3, 'front', 'feet', 'back')).toBe('Back drop');
    expect(q(5, 'back', 'feet', 'front', 2)).toBe('Front drop');
    expect(q(9, 'front', 'back', 'feet')).toBe('Double ball-out');
    expect(q(5, 'back', 'front', 'feet', 2)).toBe('Full cody');
    expect(q(0, 'back', 'seat', 'seat', 1)).toBe('Swivel hips');
    expect(q(1, 'front', 'back', 'feet')).toBe('');
    expect(q(0, 'back', 'feet', 'feet', 2)).toBe('Full turn');
  });
});

describe('book', () => {
  const NAMES = ENTRIES.map((e) => e.name);
  it('names every trick once', () => {
    expect(NAMES.filter((n, i) => !n || NAMES.indexOf(n) !== i)).toEqual([]);
    for (const n of ['Miller', 'Killer', 'Triffis', 'Half-in rudi-out', 'Full-in full-out', 'Frydolph', 'Double layout', 'Roller']) expect(NAMES).toContain(n);
  });
  // If this fails after a physics change, run `npm run demos`.
  it('shows each trick being landed for real', () => {
    const wrong = ENTRIES.filter((e) => {
      const d = new Demo(DEMOS[e.name], e.t.from);
      for (let i = 0; i < 3000 && !d.landed; i++) d.step();
      return d.landed !== e.name || !/clean|stomped/.test(d.grade);
    });
    expect(wrong.map((e) => e.name)).toEqual([]);
  });
  it('draws up combos that can be done in a row, one after another without end', () => {
    for (const best of [0, 6, 14, 26]) for (let n = 0; n < 400; n++) {
      const you = { best, tricks: { 'Back tuck': 3, Full: 2, 'Back drop': 1 }, twoHands: false, dives: {}, passBest: 0 }, ask = makeAsk('bed', n, you);
      expect(ask).toEqual(makeAsk('bed', n, you));
      const t = ask.tricks.map((name) => ENTRIES.find((e) => e.name === name)!);
      expect(t.length).toBeGreaterThanOrEqual(2);
      expect(t.length).toBeLessThanOrEqual(n < 4 ? 2 : 4);
      let at: Surface = 'feet';
      for (const e of t) {
        expect(e.t.from).toBe(at);
        at = e.t.to;
        expect(DEMOS[e.name].h).toBeLessThanOrEqual(Math.max(3, best * 0.7));
      }
      expect(at).toBe('feet');
      expect(new Set(ask.tricks).size).toBe(t.length);
    }
  });
  it('follows a line through a longer combo', () => {
    const line = ['Full', 'Full', 'Back tuck'];
    expect(progress(line, ['Barani'])).toBe(0);
    expect(progress(line, ['Barani', 'Full'])).toBe(1);
    expect(progress(line, ['Full', 'Full', 'Full'])).toBe(2);
    expect(progress(line, ['Full', 'Full', 'Full', 'Back tuck'])).toBe(3);
  });
  it('a big swipe floats a double layout, a normal one a single', () => {
    const go = (swipe: number) => {
      const d = new Demo({ h: 11, swipe, holds: [] }, 'feet');
      for (let i = 0; i < 3000 && !d.landed; i++) d.step();
      return d.landed;
    };
    expect([go(-95), go(-150)]).toEqual(['Back layout', 'Double layout']);
  });
});

describe('off axis', () => {
  it('a tipped flip never goes straight upside down, and starts and ends upright', () => {
    const s = shapeOf(POSES.open), head = (a: number, tilt: number) => { const j = placeJoints(s, 0, 0, a, 0, { lean: tilt, side: 0 }); return j.head.y - j.pelvis.y; };
    expect(head(Math.PI, 0)).toBeLessThan(-0.6);
    expect(head(Math.PI, 0.6)).toBeGreaterThan(-0.3);
    for (const a of [0, Math.PI * 2]) {
      const flat = placeJoints(s, 0, 0, a, 0), tipped = placeJoints(s, 0, 0, a, 0, { lean: 0.6, side: 0.7 });
      for (const k of JOINTS) expect(Math.hypot(flat[k].x - tipped[k].x, flat[k].y - tipped[k].y)).toBeLessThan(1e-9);
    }
    expect(seenTwist(1, 2.5, { lean: 0, side: 0 })).toBe(2.5);
  });

  /** Each frame of a trick in the air: how far the head is above the hips, on screen and in depth, and the feet. */
  const film = (name: string) => {
    const d = new Demo(DEMOS[name], 'feet'), out: { round: number; up: number; feet: number; twist: number; joints: Joints }[] = [];
    for (let i = 0; i < 3000 && !d.landed; i++) {
      d.step();
      const j = d.sim.drawJoints();
      if (d.up) out.push({ round: d.sim.turned360, up: (j.neck.y - j.pelvis.y) / 0.5, feet: Math.max(j.ankleL.y, j.ankleR.y) - j.pelvis.y, twist: d.sim.twist, joints: j });
    }
    return out;
  };
  it('a cork lies back and sinks past level without going straight upside down, one straight leg high', () => {
    const f = film('Cork');
    expect(Math.min(...f.map((q) => q.up))).toBeLessThan(-0.3);
    expect(Math.min(...f.map((q) => q.up))).toBeGreaterThan(-0.75);
    expect(Math.max(...f.map((q) => q.feet))).toBeGreaterThan(0.7);
  });
  it('a B-twist dips first, twists lying level with the chest down at each end, and rises last', () => {
    for (const name of ['B-twist', 'Double B-twist', 'Butterfly kick']) {
      const f = film(name), mid = f.filter((q) => q.round > 0.25 && q.round < 0.65);
      for (const q of mid) expect(Math.abs(q.up)).toBeLessThan(0.45);
      expect(f.find((q) => q.round > 0.12)!.up).toBeLessThan(0.75);
    }
    const f = film('B-twist'), before = f.find((q) => q.round > 0.27)!, after = f.find((q) => q.round > 0.76)!;
    expect(Math.abs(after.twist - before.twist)).toBeGreaterThan(5.4);
  });
  it('corks and B-twists turn toward the leg that swings, whichever way she faces', () => {
    for (const [name, up, round] of [['Cork', 'L', 1], ['Raiz', 'L', 1], ['B-twist', 'R', -1], ['Butterfly kick', 'R', -1]] as const) for (const left of [false, true]) {
      const s = DEMOS[name], d = new Demo({ ...s, swipe: left ? -s.swipe : s.swipe }, 'feet');
      if (left) Object.assign(d.sim, { twist: Math.PI, startTwist: Math.PI });
      let from = 0, most = 0, high = 0;
      for (let i = 0; i < 3000 && !d.landed; i++) {
        d.step();
        if (!d.thrown) from = d.sim.twist;
        else if (d.up) most = Math.max(most, d.sim.twist - from);
        const j = d.sim.joints;
        if (d.up && !high) high = j.ankleL.y - j.ankleR.y;
      }
      expect([name, left, d.landed]).toEqual([name, left, name]);
      expect(most).toBeGreaterThan(2.8); // to her own left
      expect(Math.sign(high)).toBe(up === 'L' ? 1 : -1);
      expect(Math.sign(Math.cos(d.sim.twist) * (left ? -1 : 1))).toBe(round); // which way she ends up facing
    }
  });
  it('gainers, websters, corks and B-twists swing a leg from the bed, and nothing ever jumps', () => {
    for (const name of ['Gainer', 'Webster', 'Cork', 'B-twist', 'Butterfly kick', 'Raiz', 'Snatch cannon', 'Double cork']) for (const left of [false, true]) {
      const s = DEMOS[name], d = new Demo({ ...s, swipe: left ? -s.swipe : s.swipe }, 'feet');
      if (left) Object.assign(d.sim, { twist: Math.PI, startTwist: Math.PI });
      let was: Joints | null = null, x = 0, y = 0, apart = 0;
      for (let i = 0; i < 3000 && !d.landed; i++) {
        d.step();
        const j = d.sim.drawJoints();
        if (d.thrown && d.sim.phase === 'bed') apart = Math.max(apart, Math.hypot(j.ankleL.x - j.ankleR.x, j.ankleL.y - j.ankleR.y));
        if (was && d.up) for (const k of JOINTS) expect(Math.hypot(j[k].x - d.sim.x - was[k].x + x, j[k].y - d.sim.y - was[k].y + y)).toBeLessThan(0.115); // in 1/240 s
        [was, x, y] = [j, d.sim.x, d.sim.y];
      }
      expect([name, left, d.landed]).toEqual([name, left, name]);
      expect(apart).toBeGreaterThan(0.45);
    }
  });

  /** Throws one jump with a swipe of this shape, lets go, and says what it was. */
  const throwOne = (dx: number, dy: number) => {
    const d = new Demo({ h: 4, swipe: dx, slant: dy, holds: [] }, 'feet');
    for (let i = 0; i < 3000 && !d.landed; i++) d.step();
    return d.landed;
  };
  it('the slant of the swipe picks the throw, and an ordinary curved swipe stays an ordinary flip', () => {
    expect(throwOne(-70, 62)).toBe('Cork');
    expect(throwOne(70, 62)).toBe('B-twist');
    expect(throwOne(-70, -62)).toBe('Gainer layout');
    for (const arc of [-38, -20, 0, 20, 38]) expect(throwOne(-70, arc)).toBe('Back layout');
  });
});

describe('picking on the way down', () => {
  /** One bounce from a height, with the thumb's path given by the time to touching down (then negative on the bed, and past it in the air). */
  const bounce = (thumb: (left: number, s: Trampoline) => Partial<Controls> | null, watch?: (s: Trampoline, left: number) => void) => {
    const s = new Trampoline({ ...DEFAULTS }), names: string[] = [], calls: string[] = [];
    Object.assign(s, { vy: 0, y: 5, jumpHeight: 4 });
    let since = 0, last: Partial<Controls> = {}, lean = 0;
    for (let i = 0; i < 2000; i++) {
      const g = DEFAULTS.gravity;
      if (s.phase === 'bed' || since) since += STEP;
      const left = since ? -since : (s.vy + Math.sqrt(Math.max(0, s.vy ** 2 + 2 * g * s.height))) / g;
      const now = thumb(left, s);
      if (now) last = now;
      s.step({ dx: 0, dy: 0, ...last, down: !!now });
      watch?.(s, left);
      for (const e of s.events.splice(0)) {
        if (e.type === 'pick') names.push(e.name);
        if (e.type === 'timing') calls.push(e.call);
        if (e.type === 'launch') lean = e.lean;
      }
      if (since && s.phase === 'air' && s.airTime > 0.25) break;
    }
    return { s, names, calls, lean };
  };
  const swipe = (dx: number, dy = 0, at = 0.45, until = 9) => (left: number, s: Trampoline) =>
    left > at + 0.08 || (s.phase === 'bed' && s.bedProgress >= until) || (s.phase === 'air' && left < 0) ? null : { dx: dx * clamp01((at - left) / 0.1), dy: dy * clamp01((at - left) / 0.1) };

  it('each way picks its throw, whichever way the jumper faces', () => {
    const got = [[-70, 0], [-70, 62], [-70, -62], [70, 0], [70, 62], [70, -62]].map(([x, y]) => bounce(swipe(x, y, 0.45, 0.57)));
    expect(got.map((g) => g.names)).toEqual([['Back'], ['Cork'], ['Gainer'], ['Front'], ['B-twist'], ['Webster']]);
    for (const g of got) expect(g.calls).toEqual(['perfect']);
    expect(got.map((g) => g.s.thrown)).toEqual(['Back', 'Cork', 'Gainer', 'Front', 'B-twist', 'Webster']);
  });
  it('a flick with the thumb gone before landing still throws, and so does holding right through', () => {
    const flick = bounce((left) => (left < 0.5 && left > 0.35 ? { dx: -70 * clamp01((0.48 - left) / 0.08), dy: 0 } : null));
    expect([flick.names, flick.s.thrown, flick.calls]).toEqual([['Back'], 'Back', []]);
    const held = bounce((left) => (left < 0.55 ? { dx: -70 * clamp01((0.45 - left) / 0.1), dy: 0 } : null));
    expect(held.s.thrown).toBe('Back');
    expect(held.s.pose.hip).toBeGreaterThan(0.9); // already pulling into a tuck
  });
  it('swiping again changes the pick, and once the feet are down nothing does', () => {
    const again = bounce((left, s) => (left > 0.35 && left < 0.6 ? { dx: -70 * clamp01((0.58 - left) / 0.08), dy: 0 }
      : left < 0.3 && !(s.phase === 'bed' && s.bedProgress > 0.57) && !(s.phase === 'air' && left < 0) ? { dx: 70 * clamp01((0.28 - left) / 0.08), dy: 62 * clamp01((0.28 - left) / 0.08) } : null));
    expect([again.names, again.s.thrown]).toEqual([['Back', 'B-twist'], 'B-twist']);
    const late = bounce((left, s) => (left > 0.55 || (s.phase === 'air' && left < 0) ? null : left > 0 ? { dx: -70 * clamp01((0.45 - left) / 0.1), dy: 0 } : { dx: -70 + 160 * clamp01(-left / 0.2), dy: 0 }));
    expect([late.names, late.s.thrown]).toEqual([['Back'], 'Back']);
  });
  it('comes down on the foot it leaves from, and the other never touches the bed', () => {
    for (const [x, y, foot] of [[-70, 62, 'R'], [-70, -62, 'R'], [70, -62, 'L'], [70, 62, 'L']] as const) {
      let least = 9;
      bounce(swipe(x, y, 0.45, 0.57), (s, left) => {
        if (s.phase !== 'bed' && !(left > 0 && left < 0.06)) return;
        const low = (k: 'L' | 'R') => Math.min(s.joints[`ankle${k}`].y, s.joints[`toe${k}`].y);
        least = Math.min(least, low(foot === 'R' ? 'L' : 'R') - low(foot));
      });
      expect([x, y, least > 0.02]).toEqual([x, y, true]);
    }
  });
  it('a swipe while the bed is still going down picks too, and steps onto one leg', () => {
    for (const at of [0.05, 0.2, 0.35]) {
      let least = 9;
      const got = bounce((left, s) => (left > 0.5 || (s.phase === 'bed' && s.bedProgress >= 0.57) || (s.phase === 'air' && left < 0) ? null
        : { dx: s.phase === 'bed' && s.bedProgress > at ? -70 * clamp01((s.bedProgress - at) / 0.1) : 0, dy: s.phase === 'bed' && s.bedProgress > at ? 62 * clamp01((s.bedProgress - at) / 0.1) : 0 }), (s) => {
        if (s.phase !== 'bed' || s.bedProgress < 0.55 || s.bedProgress > 0.97) return;
        const low = (k: 'L' | 'R') => Math.min(s.joints[`ankle${k}`].y, s.joints[`toe${k}`].y);
        least = Math.min(least, low('L') - low('R'));
      });
      expect([at, got.names, got.s.thrown, got.calls, least > 0.01]).toEqual([at, ['Cork'], 'Cork', ['perfect'], true]);
    }
  });
  it('a quick flick high up picks, does not twist, and a hold and let go at the lights times it', () => {
    for (const at of [1.1, 0.9, 0.7]) {
      let half = 0;
      const got = bounce((left, s) => {
        if (left < at && left > at - 0.1) return { dx: -80 * clamp01((at - left) / 0.07), dy: 0 };
        if (left < 0.4 && !(s.phase === 'bed' && s.bedProgress > 0.57) && !(s.phase === 'air' && left < 0)) return { dx: 0, dy: 0 };
        return null;
      }, (s, left) => { if (left > 0 && left < 0.1) half = Math.max(half, s.halfTwists); });
      expect([at, got.names, got.s.thrown, got.calls, half]).toEqual([at, ['Back'], 'Back', ['perfect'], 0]);
    }
  });
  it('after a flick the thumb can still twist this jump, and the pick stands', () => {
    let half = 0;
    const got = bounce((left) => (left < 1.15 && left > 1.05 ? { dx: 80 * clamp01((1.15 - left) / 0.07), dy: 0 } : left < 0.95 && left > 0.35 ? { dx: 90 * clamp01((0.95 - left) / 0.1), dy: 0 } : null),
      (s, left) => { if (left > 0 && left < 0.1) half = Math.max(half, s.halfTwists); });
    expect([got.names, got.s.thrown, half > 0]).toEqual([['Front'], 'Front', true]);
  });
  it('twisting on the way down after a flip never opens the choices, however long it lasts', () => {
    for (const from of [1.4, 1.1, 0.9, 0.7]) {
      const s = new Trampoline({ ...DEFAULTS });
      Object.assign(s, { vy: -9, y: 1.4, jumpHeight: 9 });
      let threw = false, opened = 0, half = 0, picks = 0, up = false, done = false;
      for (let i = 0; i < 4000 && !done; i++) {
        const left = (s.vy + Math.sqrt(Math.max(0, s.vy ** 2 + 2 * DEFAULTS.gravity * s.height))) / DEFAULTS.gravity, air = s.phase === 'air';
        threw ||= s.phase === 'bed' && s.bedProgress > 0.57;
        const o = s.outlook();
        up ||= threw && air && s.airTime > 0.2 && o.flips >= 1 && o.good > 0.9;
        const twist = threw && air && s.vy < 0 && left < from;
        s.step({ down: threw ? !up || twist : s.phase === 'bed', dx: twist ? 90 * clamp01((from - left) / 0.1) : threw && !up ? -70 : 0, dy: 0 });
        if (twist && s.choices) opened++;
        if (threw && air) half = Math.max(half, s.halfTwists);
        for (const e of s.events.splice(0)) { if (e.type === 'pick') picks++; if (threw && e.type === 'land') done = true; }
      }
      expect([from, done, opened, picks, half > 0]).toEqual([from, true, 0, 0, true]);
    }
  });
  it('holding still early after a flip gets ready instead of tucking past the landing, and the choices open near the bed', () => {
    const got = bounce((left, s) => (left < 0.75 && !(s.phase === 'air' && left < 0) ? { dx: 0, dy: 0 } : null), (s, left) => {
      if (left > 0.6 && left < 0.72) expect([s.choices, s.pose.hip < 0.8]).toEqual([null, true]);
      if (left > 0.05 && left < 0.5) expect(s.choices).not.toBeNull();
    });
    expect(got.names).toEqual([]);
  });
  it('sliding straight down high up is still a pike, and close to the bed it stays low', () => {
    expect(bounce(swipe(0, 60, 0.7)).calls).not.toContain('soft');
    expect(bounce(swipe(0, 60, 0.25)).calls).toEqual(['soft']);
  });
});

describe('second finger', () => {
  const run = (script: Partial<Script>, watch?: (d: Demo) => void) => {
    const d = new Demo({ h: 4, swipe: -70, holds: [], ...script }, 'feet');
    for (let i = 0; i < 3000 && !d.landed; i++) { d.step(); watch?.(d); }
    return d.landed;
  };
  it('held for the throw it goes sideways, with the same spin and landing', () => {
    expect(run({ second: true })).toBe('Aerial');
    expect(run({ second: true, holds: [[0, 0.7, 't']] })).toBe('Side flip');
    expect(run({ second: true, slant: 62 })).toBe('Raiz');
    expect(run({ second: true, slant: 62, swipe: 70 })).toBe('Butterfly kick');
  });
  it('a tap in the air kicks and changes nothing else about the flip', () => {
    let spin = 0, kicked = 0;
    const plain = run({}, (d) => { if (d.up) spin = d.sim.momentum; });
    expect(plain).toBe('Back layout');
    expect(run({ taps: [0.4] }, (d) => { if (d.up) kicked = d.sim.momentum; })).toBe('Flashkick');
    expect(kicked).toBe(spin);
  });
  it('a tap too close to landing, or while loading, does nothing', () => {
    expect(run({ taps: [2.1] })).toBe('Back layout');
  });
  it('is never needed: every other trick in the book is done with one thumb, and lines wait until it has been used', () => {
    const needs = (n: string) => !!(DEMOS[n].second || DEMOS[n].taps);
    for (const g of BOOK) expect(g.entries.some((e) => needs(e.name))).toBe(/Two thumbs/.test(g.title));
    for (let n = 0; n < 60; n++) expect(makeAsk('bed', n, { best: 20, tricks: {}, twoHands: false, dives: {}, passBest: 0 }).tricks.some(needs)).toBe(false);
  });
});

describe('guide', () => {
  it('walks through the steps of every trick in time with its demo, and ends on the last', () => {
    for (const e of ENTRIES) {
      const g = new Guide(e), d = new Demo(DEMOS[e.name], e.t.from);
      let was = 0;
      for (let i = 0; i < 3000 && !d.landed; i++) {
        d.step();
        if (d.landed) break;
        g.follow(d.sim);
        if (d.up) expect(g.now, e.name).toBeGreaterThanOrEqual(was);
        was = d.up ? g.now : 0;
      }
      expect([e.name, g.now]).toEqual([e.name, g.steps.length - 1]);
    }
  });
  it('says what to change: every other trick gets a different answer than nearly', () => {
    const pick = (n: string) => ENTRIES.find((e) => e.name === n)!;
    const say = (want: string, did: string) => advice(pick(want), pick(did).t, 'clean');
    expect(say('Aerial', 'Back layout')).toMatch(/other thumb/);
    expect(say('Flashkick', 'Back layout')).toMatch(/opposite side/);
    expect(say('B-twist', 'Front layout')).toMatch(/down more/);
    expect(say('Double back', 'Back tuck')).toMatch(/short/);
    expect(say('Back tuck', 'Front tuck')).toMatch(/arrow/);
    expect(say('Back tuck', 'Back layout')).toMatch(/holding/);
    const vague = ENTRIES.flatMap((a) => ENTRIES.filter((b) => b !== a && /^Nearly/.test(advice(a, b.t, 'clean'))).map((b) => `${a.name} / ${b.name}`));
    expect(vague).toEqual([]);
  });
});

describe('looks', () => {
  it('an outfit worn in an old version becomes its parts, and everything earned stays earned', () => {
    const now = upgrade({ version: 5, outfit: 'street', bed: 'plum', lines: 4, best: 11, tricks: { 'Coca-Cola': 1 }, looks: ['street'], combo: [], closet: [] } as never);
    expect(now.fit).toMatchObject({ top: 'hoodie', legs: 'joggers', back: '#4c6a80', skin: freshFit().skin });
    expect(now.bed).toBe('plum');
    expect('outfit' in now).toBe(false);
    expect(now.gifts).toContain('hat:ears');
    expect(now.unseen).toContain('hat:ears');
    expect(newLooks(now)).toEqual(expect.arrayContaining(['Shades', 'Tied band']));
    expect(newLooks(now)).toEqual([]);
  });
  const blank = (more = {}) => upgrade({ ...fresh(), version: 11, tricks: {}, best: 0, lines: 0, looks: [], combo: [], closet: [], ...more } as never);
  it('keeps what the daily lines earned, and counts them toward new things', () => {
    const now = blank({ lines: 8, looks: ['ears', 'cream'], day: { tricks: [] }, closet: [{ ...freshFit(), top: 'tee' }] });
    expect(now.gifts).toEqual(expect.arrayContaining(['hat:ears', 'bed:cream']));
    expect(now.gifts.length).toBeGreaterThan(4);
    expect(now.unseen).toEqual(now.gifts.slice(2));
    expect('day' in now).toBe(false);
    const { print: _, extra: __, ...older } = freshFit();
    expect(blank({ fit: older }).fit).toEqual(freshFit());
    expect(now.closet[0]).toMatchObject({ top: 'tee', print: 'plain', extra: 'none' });
  });
  it('unlocks every single thing in time, and none of it twice', () => {
    const s = blank();
    expect(new Set(GIFTS.map((g) => g.key)).size).toBe(GIFTS.length);
    expect(GIFTS.length).toBeGreaterThan(150);
    let first = 0;
    for (let n = 0; n < 2000 && nextGift(s, 'bed'); n++) { if (earn(s, 1, 'bed').length && !first) first = n + 1; }
    expect(first).toBe(1);
    expect(GIFTS.filter((g) => !owns({ id: '', name: '', gift: g.key }, s)).every((g) => g.place)).toBe(true); // the rest is for the others
    for (const place of ['floor', 'spot', 'cliff'] as const) {
      for (let n = 0; n < 2000 && nextGift(s, place); n++) earn(s, 1, place);
      expect(nextGift(s, place)).toBeUndefined();
    }
    expect(new Set(s.gifts).size).toBe(s.gifts.length);
    const feats = Object.fromEntries(ENTRIES.map((e) => [e.name, 1]));
    Object.assign(s, { best: 20, combo: ['a', 'b', 'c', 'd', 'e', 'f'], tricks: { ...feats, Frydolph: 1, 'Coca-Cola': 1 } });
    for (const l of [...PARTS.flatMap((p) => p.options), ...SETS, ...BEDS, ...TRACKS, ...SCENES, ...TRAILS]) expect([l.name, owns(l, s)]).toEqual([l.name, true]);
  });
  it('goes for whatever the player picked, and carries the rest over', () => {
    const s = blank({ gifts: [] });
    s.gifts = GIFTS.filter((g) => g.what === 'Trail').map((g) => g.key); // some behind them, so nothing is cheap
    s.want.bed = 'scene:moon';
    const g = nextGift(s, 'bed')!;
    s.toward.bed = 0;
    const all = costOf(g, s);
    expect(g.name).toBe('Moon base');
    expect(all).toBeGreaterThan(3);
    expect(earn(s, all - 1, 'bed')).toEqual([]);
    expect(earn(s, 2, 'bed').map((x) => x.key)).toEqual(['scene:moon']);
    expect([s.want.bed, s.toward.bed]).toEqual(['', 1]);
  });
  it('leaves the unlocking to the combo on the card, one thing at a time', () => {
    const s = blank({ gifts: GIFTS.slice(0, 40).map((g) => g.key) }), before = s.gifts.length;
    s.toward.bed = 0;
    goFor(s, GIFTS.find((g) => g.key === 'scene:moon')!, 'bed');
    for (let i = 0; i < 20; i++) expect(earn(s, 2, 'bed', 0)).toEqual([]); // only fills up
    expect([s.want.bed, s.toward.bed]).toEqual(['scene:moon', 40]);
    expect(earn(s, 1, 'bed').map((g) => g.key)).toEqual(['scene:moon']);
    expect(s.gifts.length).toBe(before + 1);
    expect(s.toward.bed).toBeGreaterThan(20); // and nothing is lost
  });
  it('never lines up at one place what was picked for another', () => {
    const s = blank({ gifts: GIFTS.filter((g) => g.place).map((g) => g.key) }), next = nextGift(s, 'bed')!;
    goFor(s, next, 'cliff');
    expect(nextGift(s, 'cliff')).toBe(next);
    expect(nextGift(s, 'bed')).not.toBe(next);
  });
  it('picks the saved combos again now that they get harder, once', () => {
    const now = upgrade({ ...fresh(), version: 15, passBest: 500, asks: { floor: { n: 6, tricks: ['B-twist', 'Roundoff'] } } } as never);
    expect(PASSES).toContainEqual(now.asks.floor!.tricks);
    const fine = { n: 6, tricks: ['Roundoff', 'Full'] };
    expect(PASSES.findIndex((p) => p.join() === upgrade({ ...fresh(), version: 18, passBest: 2000, asks: { floor: { n: 40, tricks: fine.tricks } } } as never).asks.floor!.tricks.join())).toBeGreaterThan(20);
    expect(upgrade({ ...fresh(), asks: { floor: fine } } as never).asks.floor).toEqual(fine);
  });
  it('brings back a combo card that was put away for good, as a button', () => {
    expect(upgrade({ ...fresh(), version: 18, showLine: false } as never)).toMatchObject({ showLine: true, lineAway: true });
    expect(upgrade({ ...fresh(), version: 18 } as never)).toMatchObject({ showLine: true, lineAway: false });
    expect(upgrade({ ...fresh(), showLine: false } as never)).toMatchObject({ showLine: false, lineAway: false });
  });
  it('moves what was picked to the place it comes from now', () => {
    expect(upgrade({ ...fresh(), version: 18, want: { bed: 'scene:autumn', wall: '', floor: '', cliff: '' } } as never).want).toMatchObject({ bed: '', spot: 'scene:autumn' });
  });
  it('keeps some things for the track and some for dives', () => {
    const s = blank({ gifts: [] }), at = (key: string) => GIFTS.find((g) => g.key === key)!;
    for (const place of ['floor', 'spot', 'cliff'] as const) {
      expect(GIFTS.filter((g) => g.place === place).length).toBeGreaterThan(20);
      expect(nextGift(s, place)!.place).toBe(place);
    }
    for (let n = 0; n < 40; n++) for (const g of earn(s, 1, 'bed')) expect(g.place).toBeUndefined();
    expect(s.toward.floor + s.toward.spot + s.toward.cliff).toBe(0);
    s.gifts = [];
    goFor(s, at('scene:reef'), 'bed'); // picked while on the trampoline: still one for dives
    goFor(s, at('scene:moon'), 'floor'); // from anywhere, so from there as well
    expect([s.want.bed, nextGift(s, 'cliff')!.key, nextGift(s, 'floor')!.key]).toEqual(['', 'scene:reef', 'scene:moon']);
    s.want.bed = 'scene:reef';
    expect(nextGift(s, 'bed')!.place).toBeUndefined();
    // No way round it: a costume never brings a piece that belongs to another place.
    for (const set of SETS) {
      const own = GIFTS.find((g) => g.key === set.gift)?.place;
      for (const g of GIFTS) if (g.place && g.place !== own) expect([set.name, g.key, owns({ id: '', name: '', gift: g.key }, { ...s, gifts: [set.gift ?? ''] })]).toEqual([set.name, g.key, false]);
    }
  });
  it('splits what was saved up and picked between the places', () => {
    const was = (more: object) => upgrade({ ...fresh(), version: 14, toward: 3, want: '', ...more } as never);
    expect(was({ want: 'scene:moon' })).toMatchObject({ toward: { bed: 3, floor: 0, cliff: 0 }, want: { bed: 'scene:moon', floor: '', cliff: '' } });
    expect(was({ want: 'track:piano', gifts: ['scene:reef'] })).toMatchObject({ want: { bed: '', floor: 'track:piano', cliff: '' }, gifts: ['scene:reef'] });
  });
  it('takes more the further down its list a thing is, and the first few come cheap', () => {
    const s = blank({ gifts: [] });
    for (const g of GIFTS) expect(costOf(g, s)).toBe(1);
    s.gifts = GIFTS.slice(0, 60).map((g) => g.key);
    for (const what of new Set(GIFTS.map((g) => g.what))) {
      const costs = GIFTS.filter((g) => g.what === what).map((g) => costOf(g, s));
      expect([what, costs]).toEqual([what, [...costs].sort((a, b) => a - b)]);
      expect(costs[costs.length - 1]).toBeGreaterThan(costs[0]);
    }
  });
  it('combos grow longer and harder with how many have been landed', () => {
    const tricks = Object.fromEntries(ENTRIES.map((e) => [e.name, 3]));
    const mean = (lines: number) => {
      let long = 0, high = 0;
      for (let n = 10; n < 210; n++) {
        const a = makeAsk('bed', n, { best: 20, tricks, twoHands: true, dives: {}, passBest: 0, lines }).tricks;
        long += a.length / 200;
        high += a.reduce((q, name) => q + DEMOS[name].h, 0) / a.length / 200;
      }
      return [long, high];
    };
    const [a, b, c] = [mean(0), mean(40), mean(200)];
    expect(b[0]).toBeGreaterThan(a[0] + 0.4);
    expect(c[0]).toBeGreaterThan(b[0] + 0.4);
    expect(c[1]).toBeGreaterThan(a[1] + 0.5);
  });
  it('marks a look earned by a feat as new, under the name its card goes by', () => {
    const s = blank({ gifts: [], best: 16 });
    s.unseen = [];
    newLooks(s);
    expect(s.unseen).toContain('bed:night');
    const keys = new Set([...PARTS.flatMap((p) => (p.style ? p.options.map((o) => keyOf(p.style!, o)) : [])), ...BEDS.map((b) => keyOf('bed', b))]);
    expect(s.unseen.filter((k) => !keys.has(k))).toEqual([]);
  });
  it('gives another cut to someone wearing one that went', () => {
    const now = upgrade({ ...fresh(), version: 12, fit: { ...freshFit(), hair: 'crop' }, closet: [{ ...freshFit(), hair: 'crop' }] } as never);
    expect([now.fit.hair, now.closet[0].hair]).toEqual(['curltop', 'curltop']);
    const cuts = PARTS.find((p) => p.style === 'hair')!.options.map((o) => o.id);
    expect(cuts.filter((c) => !(c in HAIR))).toEqual([]);
  });
  it('a costume brings every piece of it, and every costume is made of real pieces', () => {
    for (const set of SETS) {
      for (const p of PARTS) if (p.style && (set.clothes as Record<string, string>)[p.style] !== undefined) expect([set.name, p.options.some((o) => o.id === (set.clothes as Record<string, string>)[p.style!])]).toEqual([set.name, true]);
      if (!set.gift) expect([set.name, wearable(set.clothes, blank({ gifts: [] }))]).toEqual([set.name, true]);
      const s = blank(), hat = PARTS.find((p) => p.style === 'hat')!.options.find((o) => o.id === set.clothes.hat)!;
      if (!set.gift || !hat.gift) continue;
      s.gifts = [set.gift];
      expect(owns(hat, s)).toBe(true);
    }
  });
  it('pays for the combo asked for, or for enough different tricks', () => {
    const ask = { n: 0, tricks: ['Full', 'Back tuck'] };
    expect(reward(ask, ['Full'])).toBeNull();
    expect(reward(ask, ['Barani', 'Full', 'Back tuck'])).toEqual({ points: 1, asked: true });
    expect(reward(ask, ['A', 'B', 'C', 'D'])).toBeNull();
    expect(reward(ask, ['A', 'B', 'A', 'C', 'D', 'E'])).toEqual({ points: 2, asked: false });
    expect(reward({ n: 0, tricks: ['Classic'] }, ['Classic'])!.points).toBeLessThan(reward({ n: 0, tricks: [DIVES[7]] }, [DIVES[7]])!.points);
    expect(reward({ n: 0, tricks: ['A', 'B', 'C', 'D'] }, ['A', 'B', 'C', 'D'])!.points).toBeGreaterThan(reward({ n: 0, tricks: ['A', 'B', 'C'] }, ['A', 'B', 'C'])!.points);
    for (let n = 0; n < 50; n++) {
      expect(PASSES).toContainEqual(makeAsk('floor', n, { best: 9, tricks: {}, twoHands: true, dives: {}, passBest: 2000 }).tricks);
      expect(CLIFFS).toContainEqual(makeAsk('cliff', n, { best: 9, tricks: {}, twoHands: true, dives: {}, passBest: 0 }).tricks);
    }
  });
  it('pays for each trick once, however long the combo gets', () => {
    const ask = { n: 0, tricks: ['Rudi', 'Rudi'] }, tally = new Tally(), combo: string[] = [], paid: number[] = [];
    for (let i = 1; i <= 20; i++) {
      combo.push(`trick ${i}`);
      if (tally.pay(ask, combo)) paid.push(i);
    }
    expect(paid).toEqual([5, 10, 15, 20]);
    combo.push('Rudi', 'Rudi');
    expect(tally.pay(ask, combo)).toEqual({ points: 1, asked: true });
    combo.push('Rudi');
    expect(tally.pay(ask, combo)).toBeNull();
  });
  it('sets right a count that ran away', () => {
    const asks = { bed: { n: 9, tricks: ['Full', 'Rudi'] }, cliff: { n: 2, tricks: ['Classic'] } };
    expect(upgrade({ ...fresh(), version: 13, lines: 400, asks } as never).lines).toBe(11);
    expect(upgrade({ ...fresh(), version: 13, lines: 5, asks, gifts: ['set:frog'] } as never)).toMatchObject({ lines: 5, gifts: ['set:frog'] });
  });
  it('a surprise only uses what the player owns', () => {
    const s = upgrade({ version: 6, tricks: {}, best: 0, lines: 0, looks: [], combo: [], closet: [] } as never);
    for (let i = 0; i < 200; i++) {
      const fit = surprise(s) as unknown as Record<string, string>;
      for (const p of PARTS) if (p.style) expect(owns(p.options.find((o) => o.id === fit[p.style!])!, s)).toBe(true);
    }
  });
});

describe('choosing a height', () => {
  /** Bounces from `h` with this thumb path at the lights, `n` times. Returns the height each jump left at. */
  const heights = (h: number, dx: number, dy: number, n = 1, at = 0.57) => {
    const s = new Trampoline({ ...DEFAULTS }), out: number[] = [], calls: string[] = [];
    Object.assign(s, { jumpHeight: h, vy: -Math.sqrt(2 * DEFAULTS.gravity * h), y: 1.4 });
    let since = 0;
    for (let i = 0; i < 9000 && out.length < n; i++) {
      since = s.phase === 'bed' && s.bedProgress >= at ? since + STEP : 0;
      const k = Math.min(1, since / 0.05), swiping = dx || dy;
      s.step({ down: s.phase === 'bed' && (swiping ? since < 0.08 : !since), dx: dx * k, dy: dy * k });
      for (const e of s.events.splice(0)) {
        if (e.type === 'launch') out.push(e.height);
        if (e.type === 'timing') calls.push(e.call);
      }
    }
    return { out, calls, spin: (s as unknown as { momentum: number }).momentum };
  };
  it('swiping straight down soaks the bounce up, from any height and at any moment', () => {
    expect(heights(12, 0, 60, 2).out[1]).toBeLessThan(2.6);
    for (const at of [0.1, 0.4, 0.57, 0.8]) {
      const low = heights(6, 0, 60, 1, at);
      expect(low.out[0]).toBeLessThan(3);
      expect(low.calls).toEqual(['soft']);
      expect(Math.abs(low.spin)).toBeLessThan(0.1);
    }
    expect(heights(2, 0, 60).out[0]).toBeLessThanOrEqual(2.01); // already low: no higher
  });
  it('an ordinary flip holds the height, a long swipe climbs, and so does a plain bounce', () => {
    const flip = heights(5, -65, 0).out[0], long = heights(5, -140, 0).out[0], plain = heights(5, 0, 0).out[0], up = heights(5, 0, -60).out[0];
    expect(flip).toBeGreaterThan(4.9);
    expect(flip).toBeLessThan(5.2);
    expect(long).toBeGreaterThan(5.3);
    expect(plain).toBeGreaterThan(5.3);
    expect(up).toBeGreaterThan(plain + 0.2);
  });
  it('a wobbly thumb does not soak the bounce by accident', () => {
    expect(heights(6, 8, 22).out[0]).toBeGreaterThan(5);
    expect(heights(6, -70, 40).calls).toEqual(['perfect']);
  });
});

/** Ways to hold on the way down. */
const WAYS = [[], [[0, 0.7, 't']], [[0, 1.4, 't']], [[0.9, 1.4, 'x']], [[0, 1.1, 't']], [[0, 1.9, 't']], [[0, 2.4, 't']], [[0.5, 0.9, 'x']], [[0.5, 1.4, 'x']], [[0.4, 2, 'x']], [[0.3, 0.6, 'x']]] as Parameters<typeof dive>[0]['holds'][];

describe('cliff', () => {
  it('clears the rock, goes in and comes back up from any bounce', () => {
    for (const h of [1.5, 2.5, 5, 9, 16, 24]) for (const swipe of [0, 70, -70]) {
      const r = dive({ h, swipe });
      expect([h, swipe, r.clear > 0.2, r.back, r.sim.phase, r.sim.diving]).toEqual([h, swipe, true, true, 'air', false]);
    }
  });

  it('is judged on folding late: too soon costs points, not at all is a belly flop', () => {
    const at = (close: number) => dive({ close }).dive;
    expect([0.2, 0.45, 0.8].map((c) => at(c).entry)).toEqual(['perfect', 'good', 'early']);
    expect(at(0.2).score).toBeGreaterThan(at(0.45).score);
    expect(at(0.45).score).toBeGreaterThan(at(0.8).score);
    expect(at(0)).toMatchObject({ entry: 'slap', belly: true });
    expect(at(0).score).toBeLessThan(2);
  });

  it('opens out belly down after any flips, and names them', () => {
    const name = (o: Parameters<typeof dive>[0]) => { const { dive: d } = dive(o); return `${d.name}, ${d.entry}`; };
    expect(name({})).toBe('Classic, perfect');
    expect(name({ holds: [[0.9, 1.4, 'x']] })).toBe('Full twist classic, perfect');
    expect(name({ swipe: 70, holds: [[0, 0.8, 't']] })).toBe('Front tuck, perfect');
    expect(name({ swipe: -70, holds: [[0, 0.7, 't']] })).toBe('Gainer, perfect');
    expect(name({ swipe: 70, face: -1, holds: [[0, 0.7, 't']] })).toBe('Back tuck, perfect');
    expect(name({ swipe: -70, holds: [[0, 1.4, 't']] })).toBe('Gainer double back, perfect');
    expect(dive({ swipe: -70, holds: [[0, 1.4, 't']] }).dive.score).toBeGreaterThan(dive({}).dive.score);
  });

  it.each(DIVES)('can really do the dive it asks for: %s', (want) => {
    const slant = /Webster/.test(want) ? -62 : /^(Cork|B-twist|Snatch cannon)$/.test(want) ? 62 : 0;
    for (const h of [2, 5, 11]) { // from any height, as the card doesn't say which
      const names = (slant ? [70, -70] : [0, 70, -70]).flatMap((swipe) => WAYS.map((holds) => dive({ h, swipe, slant, holds }).dive.name));
      expect([h, names.includes(want)]).toEqual([h, true]);
    }
  });

  it.each(CLIFFS.filter((c) => c.length > 1).map((c) => c.join(' x ')))('can go straight from the trampoline into the dive: %s', (line) => {
    const tricks = line.split(' x '), want = tricks.pop()!, last = tricks[tricks.length - 1];
    expect(DIVES).toContain(want);
    for (const name of tricks) expect(ENTRIES.find((e) => e.name === name)?.t).toMatchObject({ from: 'feet', to: 'feet' });
    const landed = () => {
      const demo = new Demo(DEMOS[last], 'feet');
      for (let i = 0; i < 20 / STEP && !demo.landed; i++) demo.step();
      expect([demo.landed, Math.cos(demo.sim.twist) > 0]).toEqual([last, true]); // and facing the edge
      return demo.sim;
    };
    const slant = /Webster/.test(want) ? -62 : /^(Cork|B-twist|Snatch cannon)$/.test(want) ? 62 : 0, swipes = slant ? [70, -70] : [0, 70, -70];
    const found = swipes.some((swipe) => WAYS.some((holds) => dive({ after: landed(), swipe, slant, holds }).dive.name === want));
    expect([line, found]).toEqual([line, true]);
  });

  it('counts a combo off the cliff only once the dive is done', () => {
    const ask = { n: 0, tricks: ['Back tuck', 'Gainer'], dive: true }, tally = new Tally();
    expect(tally.pay(ask, ['Back tuck', 'Gainer'])).toBeNull(); // both on the trampoline
    expect(reward(ask, ['Back tuck', 'Gainer'])).toMatchObject({ asked: true });
    expect(reward(ask, ['Full', 'Gainer'])).toBeNull();
    expect([soFar(ask, ['Back tuck']), soFar(ask, ['Back tuck', 'Gainer'])]).toEqual([1, 0]);
    expect(worth(ask)).toBeGreaterThan(worth({ tricks: ['Gainer'], dive: true }));
  });

  it('keeps a layout turning until just before the water', () => {
    for (const h of [2.5, 5, 9, 16]) for (const swipe of [70, -70]) {
      const { dive: d, log } = dive({ h, swipe }), at = log.map((l) => Number(l.split(':')[1])), n = Math.floor(at.length * 0.7);
      expect([h, swipe, d.entry]).toEqual([h, swipe, 'perfect']);
      expect(d.name).toMatch(/layout/i);
      // Once round in the time there is, so it floats from high up, but never stops or goes back the other way.
      for (let i = 2; i < n; i++) expect((at[i] - at[i - 1]) * Math.sign(swipe)).toBeGreaterThan(4.5);
    }
  });

  it('makes one of whatever is thrown, from any height, and more only for a huge swipe', () => {
    for (const h of [2.5, 4, 7, 11, 16, 24]) {
      for (const [swipe, slant, name] of [[-70, 62, 'Cork'], [70, 62, 'B-twist'], [-70, -62, 'Gainer layout'], [-70, 0, 'Gainer layout'], [70, 0, 'Front layout']] as const) {
        for (const much of [1, 1.35]) expect([h, much, dive({ h, swipe: swipe * much, slant: slant * much }).dive.name]).toEqual([h, much, name]);
      }
    }
    expect(dive({ h: 8, swipe: -150, slant: 130 }).dive.name).toMatch(/double|triple|Snatch cannon/);
  });

  it('leaves the ordinary bounce as it was afterwards', () => {
    const { sim } = dive({ swipe: 70 });
    let lands = 0;
    for (let i = 0; i < 6 / STEP; i++) {
      sim.step({ down: false, dx: 0, dy: 0 });
      for (const e of sim.events.splice(0)) if (e.type === 'land') { lands++; expect(e.grade).not.toBe('flop'); }
    }
    expect(lands).toBeGreaterThan(1);
  });
});

it('blends one time of day into the next without a jump, and rests on each', () => {
  let was = hourAt(-20), resting = 0, n = 0;
  for (let y = -20; y < 60; y += 0.05, n++) {
    const now = hourAt(y);
    expect(Math.abs(now.from + now.mix - was.from - was.mix)).toBeLessThan(0.1);
    if (now.mix === 0 || now.mix === 1) resting++;
    was = now;
  }
  expect(resting / n).toBeGreaterThan(0.3);
});
