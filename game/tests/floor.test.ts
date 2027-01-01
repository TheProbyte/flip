import { describe, expect, it } from 'vitest';
import { JOINTS, lowest } from '../src/sim/body';
import { END, Floor, floorTuning } from '../src/sim/floor';
import { Playback, Tape } from '../src/sim/tape';
import { School } from '../src/school';
import { STEP } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { PASSES } from '../src/asks';
import { pass, R, type Move } from './pass';

describe('the spring floor', () => {
  it('strings a pass together: roundoff, handsprings, a flip, and stood up at the end', () => {
    const { names, stuck, s } = pass(['', '', '', { x: R }]);
    expect(names).toEqual(['Roundoff', 'Handspring', 'Handspring', 'Back layout']);
    expect(stuck).toEqual({ type: 'stick', moves: 4, clean: true });
    expect([s.phase, s.faces]).toEqual(['stand', -1]);
    expect(s.x).toBeGreaterThan(12);
  });

  it.each([
    [['Roundoff', 'Back tuck'], ['', { x: R, hold: 0.5 }]],
    [['Front tuck', 'Roundoff'], [{ x: R, hold: 0.5 }, '']],
    [['Webster', 'B-twist'], [{ x: R, y: -R, hold: 0.4 }, { x: R, y: R }]],
    [['Gainer', 'Cork'], [{ x: -R, y: -R, hold: 0.4 }, { x: -R, y: R }]],
    [['Raiz', 'Roundoff'], [{ x: -R, y: R, second: true }, '']],
    [['Aerial', 'Aerial'], [{ x: R, second: true }, { x: R, second: true }]],
  ] as [string[], Move[]][])('%s', (want, moves) => {
    const { names, stuck } = pass(moves);
    expect(names).toEqual(want);
    expect(stuck).toMatchObject({ moves: 2 });
  });

  it.each(PASSES.map(([, ...want]) => want as string[]))('can really do the combo it asks for: %s %s %s %s', (...want) => {
    const WAYS: Move[] = [[R, 0], [-R, 0], [R, R], [R, -R], [-R, R], [-R, -R]].flatMap(([x, y]): Move[] => [{ x, y, hold: 0 }, { x, y, hold: 0.3 }, { x, y, hold: 0.6, twist: 60 }]);
    const tricks = want.filter(Boolean), done: Move[] = [];
    for (const [i, name] of tricks.entries()) {
      const way = (/^(Roundoff|Handspring)$/.test(name) ? [''] as Move[] : WAYS).find((m) => pass([...done, m]).names[i] === name);
      expect([name, way !== undefined]).toEqual([name, true]);
      done.push(way!);
    }
    expect(pass(done).names).toEqual(tricks);
  });

  it('turns speed into height: more handsprings, a higher flip', () => {
    const top = (moves: Move[]) => pass(moves).events.reduce((h, e) => (e.type === 'land' ? e.height : h), 0);
    const heights = [top([{ x: R }]), top(['', { x: R }]), top(['', '', { x: R }]), top(['', '', '', { x: R }])];
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1] + 0.15);
    expect(heights[3]).toBeLessThan(5);
  });

  it('ends at the pad: the last one always goes big and lands in the foam, and the next pass starts from the start', () => {
    for (const last of [{ x: R, hold: 1.2 }, '', { x: -R, y: R }, { x: R, y: R }] as Move[]) {
      const { events, s } = pass([...Array<Move>(3).fill(''), ...Array<Move>(10).fill({ x: R }).flatMap((m) => [m]).slice(0, 2), ...Array<Move>(8).fill(last)]);
      const pit = events.find((e) => e.type === 'pit');
      const before = events.reduce((h, e) => (e.type === 'land' ? Math.max(h, e.height) : h), 0);
      expect(pit).toBeTruthy();
      if (pit?.type === 'pit') {
        expect(pit.height).toBeGreaterThan(before + 1);
        expect(pit.x).toBeGreaterThan(END + 1);
        expect(pit.x).toBeLessThan(END + 7);
        if (last) expect(pit.trick).not.toBe('');
      }
      expect([s.phase, Math.abs(s.angle) < 0.05]).toEqual(['pit', true]);
      s.step({ down: true, dx: 0, dy: 0 });
      expect(s.phase).toBe('run');
      expect(s.x).toBeLessThan(0.1);
      expect(s.events).toContainEqual({ type: 'go', again: true });
    }
  });

  it('names what a swipe during a roundoff will really be', () => {
    const { events } = pass(['', { x: R, hold: 0.5 }]);
    expect(events.filter((e) => e.type === 'pick').map((e) => e.type === 'pick' && e.name)).toEqual(['Back']);
  });

  it('a tap is enough to run and go into a roundoff', () => {
    const s = new Floor(floorTuning(DEFAULTS)), seen: string[] = [];
    for (let i = 0; i < 240 * 5; i++) {
      s.step({ down: i > 20 && i < 40, dx: 0, dy: 0 });
      for (const e of s.events.splice(0)) seen.push(e.type);
    }
    expect(seen.filter((t) => ['go', 'link', 'stick'].includes(t))).toEqual(['go', 'link', 'stick']);
  });

  it('never sinks in, and keeps its hands and feet still where they are planted', () => {
    for (const moves of [['', '', { x: R, hold: 0.5 }], [{ x: R, y: -R, hold: 0.4 }, { x: R, y: R }]] as Move[][]) {
      let deep = 0, jump = 0, was: Floor['joints'] | null = null;
      pass(moves, (s) => {
        deep = Math.max(deep, -lowest(s.joints));
        const j = structuredClone(s.drawJoints());
        if (was) for (const k of JOINTS) jump = Math.max(jump, Math.hypot(j[k].x - was[k].x, j[k].y - was[k].y));
        was = j;
      });
      expect(deep).toBeLessThan(0.13);
      expect(jump).toBeLessThan(0.11);
    }
  });

  it('flows through roundoffs and handsprings: never backwards, never braking hard, never slipping', () => {
    let was = { x: 0, y: 0 }, slow = 9, up = 0, slip = 0, before: Floor['joints'] | null = null;
    pass(['', '', '', { x: R, hold: 0.5 }], (s) => {
      if (s.phase === 'link') {
        const { x, y } = s;
        if (before) {
          slow = Math.min(slow, (x - was.x) / STEP);
          up = Math.max(up, Math.abs(y - was.y) / STEP);
          for (const k of ['handL', 'handR', 'toeL', 'toeR'] as const) if (before[k].y < 0.005 && s.joints[k].y < 0.005) slip = Math.max(slip, Math.abs(s.joints[k].x - before[k].x) / STEP);
        }
        was = { x, y };
        before = structuredClone(s.joints);
      } else before = null;
    });
    expect(slow).toBeGreaterThan(0.8);
    expect(up).toBeLessThan(2.5);
    expect(slip).toBeLessThan(0.9);
  });

  it('shows a pass that ends stuck, and the thumb drawn beside it is the one doing it', () => {
    const s = new Floor(floorTuning(DEFAULTS)), school = new School(), seen: string[] = [], said: string[] = [];
    school.watch();
    for (let i = 0; i < 240 * 20 && !school.shown; i++) {
      s.step(school.told(s));
      if (school.cue && said[said.length - 1] !== school.cue.text) said.push(school.cue.text);
      for (const e of s.events.splice(0)) seen.push(e.type === 'link' ? e.name : e.type === 'land' ? e.trick : e.type === 'stick' ? 'stuck' : '');
    }
    expect(seen.filter(Boolean)).toEqual(['Roundoff', 'Handspring', 'Back tuck', 'stuck']);
    expect(said[0]).toBe('Hold to run');
    expect(said).toContain('Swipe right to flip');
  });

  it('waits at the lights for someone new, however long they take', () => {
    for (const late of [0.2, 1.5, 4]) {
      const s = new Floor(floorTuning(DEFAULTS)), school = new School();
      let down = false, cue = '', since = 0, owed = 0, call = '', link = false;
      for (let f = 0; f < 60 * 30 && !link; f++) { // frames of real time
        school.guide(s, 0, down, 1 / 60);
        const now = school.cue?.show ?? '';
        since = now === cue ? since + 1 / 60 : 0;
        cue = now;
        if (since > late && now === 'press') down = true;
        if (since > late && now === 'lift') down = false;
        for (owed += school.pace / 60; owed >= STEP; owed -= STEP) {
          s.step({ down, dx: 0, dy: 0 });
          for (const e of s.events.splice(0)) {
            if (e.type === 'timing') call = e.call;
            link ||= e.type === 'link';
          }
        }
      }
      expect([late, link]).toEqual([late, true]);
      if (late < 2) expect(call).toBe('perfect');
    }
  });

  it('a bad landing sprawls on top of the floor, where it fell, and gets up to go again', () => {
    let deep = 0;
    const { names, s, stuck } = pass(['', { x: R, hold: 0.75 }], (f) => { if (f.ragdoll && f.ragdoll.time > 0.05) deep = Math.max(deep, -lowest(f.ragdoll.joints)); });
    expect(names).toEqual(['Roundoff', 'crash']);
    expect(stuck).toBeUndefined();
    expect(s.phase).toBe('stand');
    expect(s.x).toBeGreaterThan(6);
    expect(deep).toBeLessThan(0.14);
  });

  it('replays a pass exactly', () => {
    const tape = new Tape(), live: number[][] = [], at = (f: Floor) => [f.x, f.y, f.angle, f.joints.toeL.x, f.joints.handR.y];
    pass(['', '', { x: R, hold: 0.5 }], (f, c) => {
      if (live.length || f.phase === 'run') live.push(at(f));
      if (live.length === 1) tape.cut(f, false, false);
      if (live.length) tape.note(f, c, false);
    });
    tape.name('all of it', 'trick');
    const again = new Playback(tape.clips()[0]);
    expect(again.sim).toBeInstanceOf(Floor);
    for (const was of live) {
      expect(at(again.sim as Floor)).toEqual(was);
      again.step();
    }
  });
});
