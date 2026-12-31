import { describe, expect, it } from 'vitest';
import { fresh, upgrade } from '../src/save';
import { PassScore } from '../src/sim/score';
import { Tips } from '../src/tips';

describe('tips', () => {
  it('never stay for good, done or not', () => {
    const tips = new Tips(3);
    let n = 0, longest = 0, up = 0;
    for (let i = 0; i < 300 && n < 13; i++) {
      up = tips.showing ? up + 1 : 0;
      longest = Math.max(longest, up);
      if (tips.went(n)) n++;
    }
    expect(n).toBe(13);
    expect(longest).toBeLessThan(16);
  });
  it('one put away leaves some quiet before the next, and one done shows the next at once', () => {
    const tips = new Tips(3);
    tips.away();
    expect(tips.showing).toBe(false);
    for (let i = 0; i < 8; i++) expect(tips.went(4)).toBe(false);
    expect(tips.showing).toBe(true);
    tips.away();
    tips.done();
    expect(tips.showing).toBe(true);
  });
  it('a save stuck on the last tip is let go', () => {
    expect(upgrade({ ...fresh(), version: 10, lessons: 12, floorLessons: 6 })).toMatchObject({ lessons: 13, floorLessons: 3 });
    expect(upgrade({ ...fresh(), version: 10, lessons: 4, floorLessons: 1 })).toMatchObject({ lessons: 4, floorLessons: 1 });
  });
});

describe('the score of a pass', () => {
  const flight = (flips: number, halfTwists = 0) => ({ did: { shape: 'tuck' } as never, flips, halfTwists, grade: 'clean' as const });
  it('pays for new tricks, bigger tricks, a longer pass and the foam at the end', () => {
    const s = new PassScore(), first = s.add('Back tuck', flight(1)), again = s.add('Back tuck', flight(1)), full = s.add('Full', flight(1, 2));
    expect(again).toBeLessThan(first);
    expect(full).toBeGreaterThan(first);
    const a = new PassScore(), b = new PassScore();
    expect(b.add('Double back', flight(2), true)).toBeGreaterThan(a.add('Double back', flight(2)));
    expect(s.total).toBe(first + again + full);
  });
});
