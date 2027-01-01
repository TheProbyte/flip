import { describe, expect, it } from 'vitest';
import { DIVES, makeAsk, PASSES, TRICKING, WALLS, type Level, type Place } from '../src/asks';
import { canDo } from './cando';
import { pass } from './pass';

describe('combos that can really be done', () => {
  it.each(PASSES.map((p) => p.join(' x ')))('on the floor: %s', (line) => canDo(line.split(' x '), pass));
});

describe('combos get harder', () => {
  const you: Level = { best: 20, tricks: {}, twoHands: true, dives: {}, passBest: 0 };
  const LISTS: [Place, string[][]][] = [['floor', PASSES], ['spot', TRICKING], ['wall', WALLS], ['cliff', DIVES.map((d) => [d])]];
  const rung = (place: Place, list: string[][], n: number, who = you) => list.findIndex((l) => l.join() === makeAsk(place, n, who).tricks.join());

  it.each(LISTS)('step by step: %s', (place, list) => {
    const at = Array.from({ length: 120 }, (_, n) => rung(place, list, n)), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(Math.min(...at)).toBe(0);
    expect(at.slice(0, 2)).toEqual([0, 1]);
    expect(mean(at.slice(10, 20))).toBeGreaterThan(mean(at.slice(0, 5)) + 2);
    expect(mean(at.slice(80))).toBeGreaterThan(list.length * 0.6);
    expect(Math.min(...at.slice(80))).toBeGreaterThanOrEqual(Math.floor(list.length * 0.5)); // no easy ones once they are past that
    expect(new Set(at.slice(80)).size).toBeGreaterThan(list.length * 0.25);
    for (let n = 1; n < at.length; n++) expect([n, at[n]]).not.toEqual([n, at[n - 1]]);
  });

  it('starts further up for someone who can do it already', () => {
    expect(rung('floor', PASSES, 0, { ...you, passBest: 1200 })).toBeGreaterThan(5);
    expect(rung('spot', TRICKING, 0, { ...you, spotBest: 1200 })).toBeGreaterThan(5);
  });

  it('asks for nothing that takes two thumbs until they have been used', () => {
    for (let n = 0; n < 150; n++) expect(makeAsk('spot', n, { ...you, twoHands: false }).tricks.join()).not.toMatch(/Raiz|Aerial|Butterfly/);
  });
});
