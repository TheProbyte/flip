import type { Style } from './moves';
import { cap, count, nameTrick, type TrickInput } from './tricks';

/** m from the bed down to the water. */
export const CLIFF = 15;
/** m to the right of the middle of the bed that the rock ends. */
export const EDGE = 2.75;
/** s before the water: fold later than `late` and it's perfect, later than `good` still fine. Under about 0.1 there is no time. */
export const CLOSE = { late: 0.3, good: 0.56, from: 1.15 };

/** s in the water before going back up, and s that takes. */
export const UP_AT = 2;
export const OUT = 0.35;

/** How a dive met the water. */
export type Entry = 'perfect' | 'good' | 'early' | 'ball' | 'slap';

export interface Dive {
  name: string;
  entry: Entry;
  score: number; // out of 10
  flips: number;
  halfTwists: number;
  hold: number; // s lying flat and open
  force: number; // of a slap, 0..1
  belly: boolean; // that side down
}

/** Death dives are named like any flip. With no flip it is a classic; a back flip travelling forward is a gainer. */
export function nameDive(t: TrickInput, outward: boolean): string {
  const h = t.twists.reduce((a, b) => a + b, 0), flips = Math.floor((t.quarters + 1) / 4);
  if (!flips) return h ? `${h % 2 ? `${h > 1 ? Math.floor(h / 2) : ''}½` : h > 2 ? cap(count(h / 2)) : 'Full'} twist classic` : 'Classic';
  const style: Style | undefined = t.style ?? (!t.forward && outward ? 'gainer' : undefined);
  return nameTrick({ ...t, from: 'feet', to: 'feet', quarters: flips * 4, style });
}

/** Judged on staying open, folding late and what was done on the way. */
export function scoreDive(d: { entry: Entry; hold: number; flips: number; halfTwists: number; style: boolean; kick: boolean; force: number }): number {
  const { entry } = d;
  if (entry === 'slap') return Math.round((1.8 - 1.3 * d.force) * 10) / 10;
  const close = { perfect: 3, good: 1.8, early: 0.6, ball: 0 }[entry];
  const trick = 0.75 * d.flips + 0.3 * d.halfTwists + (d.style ? 0.4 : 0) + (d.kick ? 0.3 : 0);
  return Math.round(Math.min(10, 3 + close + 1.6 * Math.min(1, d.hold / 1.1) + Math.min(2.6, trick)) * 10) / 10;
}
