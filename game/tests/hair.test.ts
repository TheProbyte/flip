import { expect, it } from 'vitest';
import { HAIR, Ropes, type Hair, type Rope } from '../src/render/hair';

const R = 0.145;
/** Whips a head round through a flip, a twist and a landing, and looks at every strand in every frame. */
function whip(set: Rope[], fps: number, look: (run: { x: number; y: number; z: number }[], head: { x: number; y: number }, frame: number) => void): number[] {
  const ropes = new Ropes(), n = 2 * fps;
  for (let i = 0; i <= n; i++) {
    const t = i / fps, a = -9 * t, twist = 8 * Math.max(0, t - 0.7), at = { x: 0.4 * Math.sin(a), y: 5 * t - 5 * t * t + 0.4 * Math.cos(a), z: 0 };
    const up = { x: Math.sin(a), y: Math.cos(a) }, across = { x: up.y, y: -up.x };
    ropes.swing(set, { at, up, r: R }, ({ at: [turn, h] }) => {
      const flat = Math.cos(h), x = Math.cos(turn - twist) * flat, z = Math.sin(turn - twist) * flat, y = Math.sin(h);
      const out = { x: across.x * x + up.x * y * 0.5, y: across.y * x + up.y * y * 0.5, z };
      return { at: { x: at.x + (across.x * x + up.x * y) * R, y: at.y + (across.y * x + up.y * y) * R, z: z * R }, out };
    }, i ? 1 / fps : 0);
    ropes.each((_, run) => look(run, at, i));
  }
  const ends: number[] = [];
  ropes.each((_, run) => ends.push(run[run.length - 1].x, run[run.length - 1].y));
  return ends;
}

it('never lets hair through the head, or jump between two frames', () => {
  for (const [name, hair] of Object.entries(HAIR as Record<string, Hair>)) {
    if (!hair.ropes) continue;
    let was: { x: number; y: number }[] = [], now: typeof was = [], frame = 0;
    whip(hair.ropes, 60, (run, head, i) => {
      if (i !== frame) [was, now, frame] = [now, [], i];
      for (const p of run.slice(1)) {
        expect(Math.hypot(p.x - head.x, p.y - head.y, p.z), name).toBeGreaterThan(R * 0.8);
        const q = { x: p.x - head.x, y: p.y - head.y }, old = was[now.length];
        if (old && i > 1) expect(Math.hypot(q.x - old.x, q.y - old.y), name).toBeLessThan(0.12);
        now.push(q);
      }
    });
  }
});

it('moves hair the same way at 60 and 120 frames a second', () => {
  const at60 = whip(HAIR.tail.ropes, 60, () => {}), at120 = whip(HAIR.tail.ropes, 120, () => {});
  at60.forEach((v, i) => expect(Math.abs(v - at120[i])).toBeLessThan(0.05));
});
