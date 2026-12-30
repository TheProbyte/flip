// Prints how often a simulated player lands. Run: npx vite-node tests/feel.report.ts
import { play, tally } from './bot';

const rows: Record<string, string | number>[] = [];
for (const [name, plan] of [
  ['hands off', { lean: 0, flips: 0 }], ['back flip', { lean: -1, flips: 1 }],
  ['small swipe', { lean: -0.2, flips: 1 }], ['double', { lean: 1, flips: 2 }], ['triple', { lean: 1, flips: 3 }],
] as const) for (const ms of [0, 60, 120, 180]) {
  const { lands, peak } = play(180, plan, ms);
  const c = tally(lands), n = lands.length, tricks: Record<string, number> = {};
  for (const l of lands) tricks[l.trick.name || '-'] = (tricks[l.trick.name || '-'] ?? 0) + 1;
  const top = Object.entries(tricks).sort((a, b) => b[1] - a[1])[0];
  rows.push({ plan: name, ms, n, good: Math.round((100 * (c.stomped + c.clean)) / n) + '%', stomped: c.stomped,
    sketchy: c.sketchy, flop: c.flop, peak: peak.toFixed(1), end: lands[n - 1].height.toFixed(1), top: `${top[0]} x${top[1]}` });
}
console.table(rows);
