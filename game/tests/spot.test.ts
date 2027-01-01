import { describe, expect, it } from 'vitest';
import { TRICKING } from '../src/asks';
import { JOINTS, lowest, type Joints } from '../src/sim/body';
import { Spot, spotTuning } from '../src/sim/spot';
import { Playback, Tape } from '../src/sim/tape';
import { STEP } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { canDo } from './cando';
import { R, trick, type Move } from './pass';

const M: Record<string, Move> = {
  kick: '', back: { x: -R, hold: 0.35 }, full: { x: -R, twist: 70, hold: 0.6 }, front: { x: R, hold: 0.35 }, gainer: { x: -R, y: -R, hold: 0.3 }, cork: { x: -R, y: R },
  webster: { x: R, y: -R, hold: 0.3 }, btwist: { x: R, y: R }, raiz: { x: -R, y: R, second: true }, aerial: { x: R, second: true }, bkick: { x: R, y: R, second: true },
};
const play = (line: string, each?: Parameters<typeof trick>[1]) => trick(line.split(' ').map((k) => M[k]), each);
const flows = (line: string) => play(line).events.flatMap((e) => (e.type === 'flow' ? [e.link] : []));

describe('the tricking spot', () => {
  it.each(TRICKING.map((p) => p.join(' x ')))('can do %s', (line) => canDo(line.split(' x '), trick));

  it('gets from one trick to the next the way it is really done', () => {
    for (const [line, link] of [
      ['cork cork', 'Swingthrough'], ['btwist cork', 'Swingthrough'], ['kick btwist', 'Swingthrough'], ['kick kick', 'Swingthrough'], ['webster cork', 'Wrap'], ['cork btwist', 'Vanish'], ['gainer cork', 'Wrap'], ['btwist webster', 'Vanish'],
      ['cork full', 'Pop'], ['btwist back', 'Pop'], ['back cork', 'Reverse pop'], ['front webster', 'Reverse pop'], ['back back', 'Punch'], ['front front', 'Punch'],
    ]) expect([line, flows(line)]).toEqual([line, ['J-step', link]]);
  });

  it('names kicks by whether they go on', () => {
    expect(play('kick').names).toEqual(['Tornado kick']);
    expect(play('kick kick back').names).toEqual(['540 kick', '540 kick', 'Back tuck']);
    const far = trick([{ x: 0, twist: 90, hold: 0.7 }]).names[0];
    expect(far).toMatch(/^Cheat (720|1080)$/);
  });

  it('has no end, and sticks it when the thumb comes off', () => {
    const { s, stuck, names } = play(Array(10).fill('cork').join(' '));
    expect(names).toEqual(Array(10).fill('Cork'));
    expect(stuck).toMatchObject({ type: 'stick', clean: true });
    expect(s.x).toBeGreaterThan(22);
    expect(s.phase).toBe('stand');
  });

  it.each(Object.keys(M))('keeps its feet where they land, and never jolts: %s into everything', (first) => {
    for (const next of Object.keys(M)) {
      const line = `${first} ${next}`;
      let was: Joints | null = null, x = -Infinity;
      const { names, stuck } = play(line, (s) => {
        const j = structuredClone(s.drawJoints()), at = `${line} ${s.phase} ${s.bedProgress.toFixed(2)}`;
        expect(-lowest(j), `${at} sinks`).toBeLessThan(0.035);
        if (was) for (const k of JOINTS) expect(Math.hypot(j[k].x - was[k].x, j[k].y - was[k].y), `${at} ${k} jumps`).toBeLessThan(0.14);
        // A foot that is down stays put, but for the moment it arrives.
        if (was && s.phase === 'bed' && s.bedProgress > 0.06) for (const k of ['toeL', 'toeR'] as const) {
          if (j[k].y < 0.004 && was[k].y < 0.004) expect(Math.abs(j[k].x - was[k].x) / STEP, `${at} ${k} slides`).toBeLessThan(1.5);
        }
        if (s.phase !== 'stand') {
          expect(s.x, `${at} goes back`).toBeGreaterThan(x - 0.12);
          x = Math.max(x, s.x);
        }
        was = j;
      });
      expect([line, names.length, names.includes('crash'), !!stuck]).toEqual([line, 2, false, true]);
    }
  });

  it('plays back exactly', () => {
    const tape = new Tape(), s = new Spot(spotTuning(DEFAULTS)), seen: number[] = [];
    let seed = 5;
    const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let c = { down: false, dx: 0, dy: 0, second: false }, left = 0, named = 0;
    for (let i = 0; i < 240 * 40 && named < 6; i++) {
      if (--left < 0) {
        left = 20 + Math.floor(r() * 110);
        c = { down: r() < 0.7, dx: (r() - 0.5) * 220, dy: (r() - 0.5) * 180, second: r() < 0.1 };
      }
      tape.note(s, { ...c }, false);
      s.step(c);
      let down = false;
      for (const e of s.events.splice(0)) {
        down ||= e.type === 'touch';
        if (e.type === 'land' && e.trick) { tape.name(e.trick, 'trick'); named++; seen.push(s.x); }
      }
      if (down && !s.ragdoll) tape.cut(s, false);
    }
    expect(named).toBe(6);
    const clips = tape.clips();
    expect(clips.length).toBeGreaterThan(0);
    for (const clip of clips) {
      const at = new Playback(clip), x: number[] = [];
      at.seek(clip.steps, (sim) => { expect(sim).toBeInstanceOf(Spot); x.push(sim.x); });
      expect(seen.some((q) => x.some((v) => v === q))).toBe(true);
    }
  });

  it('goes into a cork and a backflip backwards, off a J-step, and into a front or a kick forwards', () => {
    const facing = (x: number, y: number) => {
      let at = NaN;
      trick([{ x, y }], (now) => { if (Number.isNaN(at) && now.phase === 'air') at = Math.cos(now.twist); });
      return Math.sign(at);
    };
    expect([facing(-R, R), facing(-R, 0)]).toEqual([-1, -1]);
    expect([facing(R, 0), facing(-R, -R)]).toEqual([1, 1]);
  });
});
