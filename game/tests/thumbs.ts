/** How often a swipe meant as a flip becomes one, for thumbs that are early, late, short, crooked or already busy. npx vite-node tests/thumbs.ts */
import { STEP, Trampoline } from '../src/sim/trampoline';
import { DEFAULTS } from '../src/sim/tuning';
import { rng } from './bot';

export interface Try { press: number; start: number; len: number; far: number; deg: number; hold: boolean; wobble: number; busy: '' | 'held' | 'again' }
/** One bounce with one swipe to the left. Times are s after touching the bed. Returns what the game made of it. */
export function attempt(t: Try, height = 5, seed = 1): string {
  const sim = new Trampoline({ ...DEFAULTS }), r = rng(seed), g = DEFAULTS.gravity;
  Object.assign(sim, { vy: 0, jumpHeight: height, y: 1 + height });
  const rad = (t.deg * Math.PI) / 180, wob = [r() - 0.5, r() - 0.5].map((v) => v * 2 * t.wobble);
  let since = -1, x = 0, y = 0, frame = 0;
  for (let i = 0; i < 2400; i++) {
    if (sim.phase === 'bed' && since < 0) since = 0;
    const now = since >= 0 ? since : -(sim.vy + Math.sqrt(Math.max(0, sim.vy ** 2 + 2 * g * sim.height))) / g;
    const u = Math.max(0, Math.min(1, (now - t.start) / t.len)), end = t.start + t.len;
    let down = now >= t.press && (t.hold || now < end + 0.02);
    if (t.busy === 'again' && now > end + 0.02 && now < end + 0.07) down = false; // lifts, then comes back to tuck
    else if (t.busy === 'again' && now >= end + 0.07) down = true;
    // Touches arrive with each frame, not each step.
    if (frame++ % 4 === 0) {
      const again = t.busy === 'again' && now >= end + 0.07;
      x = again ? 0 : -Math.cos(rad) * t.far * u + wob[0] * Math.min(1, Math.max(0, (now - t.press) * 6));
      y = again ? 0 : Math.sin(rad) * t.far * u + wob[1] * Math.min(1, Math.max(0, (now - t.press) * 6));
    }
    sim.step({ down, dx: x, dy: y });
    if (since >= 0) since += STEP;
    sim.events.length = 0;
    if (sim.phase === 'air' && since > 0 && sim.airTime > 0.32) return sim.meantFlat ? 'drop' : Math.abs(sim.momentum) < 0.6 ? 'none' : sim.momentum > 0 ? 'wrong way' : 'flip';
  }
  return 'none';
}

/** The thumb never leaves the screen: it is still holding the last flip's tuck when it swipes for the next. */
export function heldThrough(start: number, len: number, far: number): string {
  const sim = new Trampoline({ ...DEFAULTS });
  Object.assign(sim, { vy: -6, jumpHeight: 5, y: 3.2, angle: -4.9, momentum: -1.1 });
  let since = -1;
  for (let i = 0; i < 900; i++) {
    if (sim.phase === 'bed' && since < 0) since = 0;
    if (sim.phase === 'flop') return 'flop';
    const now = since >= 0 ? since : -(sim.vy + Math.sqrt(Math.max(0, sim.vy ** 2 + 2 * DEFAULTS.gravity * sim.height))) / DEFAULTS.gravity;
    sim.step({ down: true, dx: -far * Math.max(0, Math.min(1, (now - start) / len)), dy: 0 });
    if (since >= 0) since += STEP;
    sim.events.length = 0;
    if (sim.phase === 'air' && since > 0 && sim.airTime > 0.3) return sim.meantFlat ? 'drop' : sim.momentum < -0.6 ? 'flip' : 'none';
  }
  return 'none';
}

/** Groups of messy swipes that all plainly mean a flip. */
export const KINDS: Record<string, (r: () => number) => Try> = {
  'on time': (r) => ({ press: -0.2 - r() * 0.2, start: 0.12 + r() * 0.2, len: 0.06 + r() * 0.1, far: 45 + r() * 70, deg: r() * 40 - 20, hold: r() < 0.6, wobble: 4, busy: '' }),
  'press and swipe in one flick': (r) => { const s = -0.15 + r() * 0.45; return { press: s, start: s, len: 0.05 + r() * 0.08, far: 45 + r() * 60, deg: r() * 40 - 20, hold: r() < 0.5, wobble: 0, busy: '' }; },
  'before landing': (r) => { const s = -0.42 + r() * 0.35; return { press: s - r() * 0.05, start: s, len: 0.06 + r() * 0.08, far: 45 + r() * 60, deg: r() * 40 - 20, hold: r() < 0.5, wobble: 3, busy: '' }; },
  'held early, then swiped': (r) => ({ press: -1.1 + r() * 0.5, start: -0.3 + r() * 0.6, len: 0.06 + r() * 0.12, far: 45 + r() * 60, deg: r() * 40 - 20, hold: r() < 0.6, wobble: 6, busy: '' }),
  'short quick flick': (r) => ({ press: -0.2, start: 0.1 + r() * 0.25, len: 0.03 + r() * 0.03, far: 22 + r() * 14, deg: r() * 30 - 15, hold: r() < 0.5, wobble: 2, busy: '' }),
  'swiped, then pressed again to tuck': (r) => ({ press: -0.25, start: -0.15 + r() * 0.4, len: 0.06 + r() * 0.05, far: 50 + r() * 50, deg: r() * 30 - 15, hold: false, wobble: 3, busy: 'again' }),
  'late, as the feet leave': (r) => { const s = 0.4 + r() * 0.2; return { press: r() < 0.5 ? -0.2 : s, start: s, len: 0.05 + r() * 0.07, far: 50 + r() * 50, deg: r() * 30 - 15, hold: r() < 0.6, wobble: 3, busy: '' }; },
};

/** And touches that are not a flip, with what they are. */
export const OTHERS: Record<string, { want: string; make: (r: () => number) => Try }> = {
  'a wobbly tap': { want: 'none', make: (r) => ({ press: -0.2 + r() * 0.3, start: 9, len: 1, far: 0, deg: 0, hold: false, wobble: 9, busy: '' }) },
  'a hold with a wobble': { want: 'none', make: (r) => ({ press: -0.3, start: 9, len: 1, far: 0, deg: 0, hold: true, wobble: 9 * r(), busy: '' }) },
  'a slow little slide': { want: 'drop', make: (r) => ({ press: -0.2, start: 0.02 + r() * 0.1, len: 0.14 + r() * 0.12, far: 18 + r() * 9, deg: r() * 20 - 10, hold: false, wobble: 0, busy: '' }) },
};

export function score(kind: string, n = 400): Record<string, number> {
  const r = rng(kind.length * 97 + 5), out: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    const got = attempt((KINDS[kind] ?? OTHERS[kind].make)(r), [2.5, 5, 9, 15][i % 4], i + 1);
    out[got] = (out[got] ?? 0) + 100 / n;
  }
  for (const k in out) out[k] = Math.round(out[k] * 10) / 10;
  return out;
}
