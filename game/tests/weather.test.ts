import { expect, it } from 'vitest';
import { goTo } from '../src/render/scenery';
import { SKY, Weather } from '../src/render/weather';

const run = (w: Weather, s: number, each = () => {}) => { for (let t = 0; t < s; t += 1 / 30) { w.step(1 / 30); each(); } };

it('comes and goes, one kind at a time, and is clear more than half the time', () => {
  const w = new Weather(), seen = new Set<string>();
  let clear = 0, n = 0;
  run(w, 3600, () => {
    n++;
    const up = (['rain', 'snow', 'gust', 'flurry', 'stars'] as const).filter((k) => SKY[k] > 0.5);
    expect(up.length).toBeLessThan(2);
    for (const k of up) seen.add(k);
    if (!up.length) clear++;
  });
  expect([...seen].sort()).toEqual(['gust', 'rain']);
  expect(clear / n).toBeGreaterThan(0.5);
});

it('leaves a rainbow after rain, and nothing once turned off', () => {
  const w = new Weather();
  run(w, 1);
  w.set('rain', 20);
  run(w, 19);
  expect(SKY.rain).toBeGreaterThan(0.9);
  run(w, 12);
  expect(SKY.bow).toBeGreaterThan(0.5);
  w.on = false;
  run(w, 20);
  expect(Object.values(SKY).every((v) => v === 0)).toBe(true);
});

it('starts clear in another place', () => {
  const w = new Weather();
  run(w, 1);
  w.set('rain', 60);
  run(w, 10);
  goTo('snow');
  w.step(1 / 30);
  expect(SKY.rain).toBe(0);
  goTo('lake');
});
