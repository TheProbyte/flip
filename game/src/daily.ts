import { ENTRIES, type Entry } from './sim/book';
import { DEMOS } from './sim/demos';
import type { Surface } from './sim/tricks';

/** Three tricks to land in a row. `n` counts the extra lines asked for that day. */
export interface Line {
  day: string;
  n: number;
  tricks: string[];
  done: boolean;
  away?: boolean; // put away for today
}

/** The day where the player is, so a new line arrives at their midnight. */
export const today = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function random(seed: string): () => number {
  let s = 7;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  for (let i = 0; i < 5; i++) s = (s * 48271) % 2147483647;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

/** Tricks within the player's reach, joined up so each starts where the last one landed. One is new to them if possible. */
export function makeLine(day: string, n: number, best: number, landed: Record<string, number>, twoHands = false): Line {
  const r = random(`${day}#${n}`);
  const reach = Math.max(3, best * 0.7);
  const pool = ENTRIES.filter((e) => DEMOS[e.name].h <= reach && (twoHands || !(DEMOS[e.name].second || DEMOS[e.name].taps)) && e.t.to !== 'seat' && e.t.from !== 'seat');
  const known = (e: Entry) => landed[e.name] > 0 || e.name === 'Back tuck' || e.name === 'Front tuck' || e.name === 'Back drop';
  const fresh = Math.floor(r() * 3); // the place in the line for something new
  const tricks: Entry[] = [];
  let at: Surface = 'feet';
  for (let i = 0; i < 3; i++) {
    const fits = pool.filter((e) => e.t.from === at && !tricks.includes(e)
      && (i < 2 || e.t.to === 'feet')
      && (e.t.quarters > 0 || !tricks.some((t) => !t.t.quarters))); // one plain jump at most
    const wanted = fits.filter((e) => known(e) !== (i === fresh));
    const from = wanted.length ? wanted : fits;
    const pick = from[Math.floor(r() * from.length)];
    tricks.push(pick);
    at = pick.t.to;
  }
  return { day, n, tricks: tricks.map((e) => e.name), done: false };
}

/** How much of the line the latest tricks in the combo have covered. */
export function progress(line: string[], combo: string[]): number {
  for (let n = Math.min(line.length, combo.length); n > 0; n--) {
    if (line.slice(0, n).every((name, i) => combo[combo.length - n + i] === name)) return n;
  }
  return 0;
}
