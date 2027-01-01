import { expect } from 'vitest';
import { pass, R, trick, type Move } from './pass';

// Every throw there is, held and slid by more and more, in the order worth trying.
const WAYS: Move[] = [false, true].flatMap((second) => [[R, 0], [-R, 0], [R, R], [R, -R], [-R, R], [-R, -R]].flatMap(([x, y]) =>
  [[0, 0], [0.3, 0], [0.6, 60], [0.9, 110], [0.9, 0], [1.2, 0], [0.9, 60], [1.2, 110], [1.2, 170], [0.6, 110], [0.9, 170], [0.6, 0], [0.4, 60], [0.7, 170]].map(([hold, twist]): Move => ({ x, y, hold, twist, second }))));
const known = new Map<string, Move[]>();

/** Finds a way to do each one after the last, then does them all. */
export function canDo(tricks: string[], play: typeof trick): void {
  const done: Move[] = [];
  for (const [i, name] of tricks.entries()) {
    const key = `${play === pass}${name}`, had = known.get(key) ?? [], bare = /^(Roundoff|Handspring|540 kick|Tornado kick)$/.test(name);
    const way = (bare ? [''] as Move[] : [...had, ...WAYS]).find((m) => play([...done, m, ...(name === '540 kick' ? [''] as Move[] : [])]).names[i] === name);
    expect([name, way !== undefined]).toEqual([name, true]);
    if (!had.includes(way!)) known.set(key, [...had, way!]);
    done.push(way!);
  }
  const { names, stuck, s } = play(done);
  expect(names).toEqual(tricks);
  expect(!!stuck || s.phase === 'stand').toBe(true);
}

