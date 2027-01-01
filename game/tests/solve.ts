/** Finds a thumb script for every trick in the book. Run it again when the physics change: npm run demos (about a minute) */
import { ENTRIES, type Entry } from '../src/sim/book';
import { Demo, type Hold, type Script } from '../src/sim/demo';
import { DEFAULTS } from '../src/sim/tuning';
import { rng } from './bot';

const HEIGHTS = [2.5, 3.5, 5, 6.5, 8, 10, 12, 14.5, 17, 20, 24];
const run = (s: Script, e: Entry) => {
  const d = new Demo(s, e.t.from);
  for (let i = 0; i < 2600 && !d.landed && d.sim.phase !== 'flop'; i++) d.step();
  return d.landed === e.name && d.grade !== 'sketchy' && d.grade !== 'flop';
};
const [part, parts] = (process.argv[2] ?? '0/1').split('/').map(Number);
const tries = Number(process.argv[3] ?? 350);

function solve(e: Entry): Script | null {
  const r = rng(77), { t } = e, flips = t.twists.length;
  const drop = t.from === 'feet' && t.quarters === 1;
  const flat = t.style === 'raiz' && !t.forward || t.style === 'cork' && t.forward; // half of what these turn is the body going round flat
  for (const h of HEIGHTS) {
    const T = 2 * Math.sqrt((2 * h) / 5.9) * 0.98; // about how long the jump lasts
    let best: Script | null = null, score = 0;
    for (let k = 0; k < tries; k++) {
      const holds: Hold[] = [];
      const swipe = !t.quarters || drop ? 0 : (t.forward ? 1 : -1) * (t.shape === 'layout' && flips > 1 && !t.twists.some(Boolean) ? 145 : 70);
      const seat = t.to === 'seat', kind = t.shape === 'pike' ? 'p' : 't';
      if (!drop) {
        const twist = t.twists.some(Boolean) && !(t.style === 'cork' && t.twists[0] === 2) && !(t.style === 'raiz' && t.twists[0] === 1);
        if (!twist) {
          if (seat) holds.push([T * (0.45 + r() * 0.4), 99, 'p']);
          else if (t.shape !== 'layout') {
            const n = (t.stalls ?? 0) + 1;
            let at = t.quarters ? 0 : 0.25 + r() * 0.3;
            for (let i = 0; i < n; i++) {
              const len = (T / n) * (0.15 + r() * 0.7);
              holds.push([at, at + len, kind]);
              at += len + 0.22 + r() * 0.4;
            }
          }
        } else {
          let at = 0.2 + r() * 0.15;
          const share = T / flips;
          for (let i = 0; i < flips; i++) {
            const n = t.twists[i] && t.twists[i] + (i || !flat ? 0 : 1);
            if (n) {
              if (i && at < share * i * 0.8) at = share * i * (0.8 + r() * 0.4);
              const px = 45 + r() * 80, rate = DEFAULTS.twistRate * (0.3 + 0.7 * Math.min(1, (px - 34) / 85));
              const len = Math.max(0.08, (n * Math.PI) / rate + 0.12 + (r() - 0.6) * 0.24);
              holds.push([at, at + len, 'x', Math.round(px)]);
              at += len + 0.06 + r() * 0.25;
              if (i < flips - 1 && t.twists[i + 1] && r() < 0.8) { // tuck round to where the next twist starts
                const tuck = share * r() * 0.7;
                holds.push([at, at + tuck, 't']);
                at += tuck + 0.06 + r() * 0.15;
              }
            } else {
              const len = share * (0.2 + r() * 0.8);
              holds.push([i ? at : 0, at + len, 't']);
              at += len + 0.06 + r() * 0.2;
            }
          }
          if (seat) holds.push([at, 99, 'p']);
          else if (flips > 0 && r() < 0.5 && t.quarters) { // a last tuck to finish the turning
            holds.push([at, at + r() * 0.5, 't']);
          }
        }
      }
      const s: Script = { h, swipe, ...(drop && { flick: [0.4, t.forward ? 60 : -60] as [number, number] }), ...(t.style && { slant: { cork: 62, raiz: 62, gainer: -62, side: 0 }[t.style] }), ...((t.style === 'side' || t.style === 'raiz') && { second: true }), ...(t.kick && { taps: [+(T * (!t.quarters ? 0.3 + r() * 0.25 : t.twists[0] ? 0.58 + r() * 0.15 : 0.16 + r() * 0.25)).toFixed(2)] }), holds: holds.map(([a, b, c, d]) => (d ? [+a.toFixed(2), +b.toFixed(2), c, d] : [+a.toFixed(2), +b.toFixed(2), c])) };
      if (!run(s, e)) continue;
      // How forgiving is it? Shift every hold a little and see what still lands.
      let ok = 0;
      for (const by of [-0.05, -0.03, 0.03, 0.05]) for (const both of [0, 1]) {
        if (run({ ...s, holds: s.holds.map(([a, b, c, d]) => [a && a + (both ? by : 0), b + by, c, d] as Hold) }, e)) ok++;
      }
      if (ok >= score) { score = ok; best = s; }
      if (ok >= 8 || (drop && ok)) break;
    }
    if (best && score >= 5) return best;
  }
  return null;
}
ENTRIES.forEach((e, i) => {
  if (i % parts !== part) return;
  const s = solve(e);
  console.log(JSON.stringify([e.name, s]));
});
