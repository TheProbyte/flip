// Prints how often a simulated player lands. Run: npx vite-node tests/feel.report.ts [plan name]
import { play, tally } from './bot';

const rows: Record<string, string | number>[] = [];
for (const [name, plan] of [
  ['just bouncing', { lean: 0, flips: 0 }], ['back flip', { lean: -1, flips: 1 }],
  ['small swipe', { lean: -0.45, flips: 1 }], ['drops', { lean: -0.25, flips: 0 }], ['pikes', { lean: 1, flips: 1, shape: 'pike' }], ['fulls', { lean: -1, flips: 1, twist: true }], ['double', { lean: 1, flips: 2 }], ['triple', { lean: 1, flips: 3 }],
] as const) for (const ms of [0, 60, 120, 180]) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const { lands, peak, calls } = play(90, plan, ms);
  const c = tally(lands), n = lands.length, tricks: Record<string, number> = {};
  for (const l of lands) tricks[l.trick || '-'] = (tricks[l.trick || '-'] ?? 0) + 1;
  const top = Object.entries(tricks).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} x${v}`).join(', ');
  rows.push({ plan: name, ms, n, good: Math.round((100 * (c.stomped + c.clean)) / n) + '%', stomped: c.stomped,
    sketchy: c.sketchy, flop: c.flop, peak: peak.toFixed(1), end: lands[n - 1].height.toFixed(1), perfect: Math.round((100 * calls.perfect) / n) + '%', top });
}
console.table(rows);
