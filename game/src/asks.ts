import { ENTRIES, type Entry } from './sim/book';
import { DEMOS } from './sim/demos';
import type { Surface } from './sim/tricks';

export type Place = 'bed' | 'wall' | 'floor' | 'cliff';
export const PLACES: Place[] = ['bed', 'wall', 'floor', 'cliff'];
interface At { floor: boolean; cliff: boolean; atWall: boolean }
export const placeOf = (s: At): Place => (s.floor ? 'floor' : s.cliff ? 'cliff' : s.atWall ? 'wall' : 'bed');
/** One place at a time. */
export const setPlace = (s: At, p: Place): void => { [s.floor, s.cliff, s.atWall] = [p === 'floor', p === 'cliff', p === 'wall']; };
/** A combo to land: tricks in a row. There is always one, and the next comes as soon as this one is landed. */
export interface Ask {
  n: number; // how many there have been here, landed or swapped
  tricks: string[];
  away?: boolean; // off the screen until the next one
}
/** What makes a combo fit the player. */
export interface Level { best: number; tricks: Record<string, number>; twoHands: boolean; dives: Record<string, number>; passBest: number; lines?: number }

function random(seed: string): () => number {
  let s = 7;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  for (let i = 0; i < 5; i++) s = (s * 48271) % 2147483647;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

/** Passes down the floor, easy ones first, as `points` of the best pass so far unlock them. What lands facing forward goes into a roundoff, and a B-twist lands facing back. */
export const PASSES: [from: number, ...moves: string[]][] = [
  [0, 'Roundoff', 'Back tuck'], [0, 'Roundoff', 'Handspring'], [0, 'Roundoff', 'Back layout'], [0, 'Front tuck', 'Roundoff'],
  [150, 'Roundoff', 'Handspring', 'Back tuck'], [150, 'Roundoff', 'Handspring', 'Back layout'], [250, 'Roundoff', 'Handspring', 'Handspring', 'Back layout'], [250, 'Webster', 'Roundoff'],
  [400, 'Roundoff', 'Full'], [400, 'Webster', 'B-twist'], [400, 'Gainer', 'Cork'], [400, 'B-twist', 'Handspring'], [400, 'Front tuck', 'Roundoff', 'Back tuck'],
  [600, 'Roundoff', 'Handspring', 'Full'], [600, 'Webster', 'Roundoff', 'Back layout'], [600, 'Gainer', 'Roundoff', 'Back tuck'], [600, 'Roundoff', 'Back tuck', 'Back tuck'],
  [600, 'B-twist', 'Handspring', 'Back tuck'],
  [900, 'B-twist', 'Handspring', 'Handspring', 'Back layout'], [900, 'Webster', 'Roundoff', 'Handspring', 'Full'], [900, 'Roundoff', 'Back layout', 'Full'],
];
/** Dives, easy ones first. The next few come once the ones before have been done. All of them work from any height, which a gainer layout doesn't: from high up it goes round twice. */
export const DIVES = ['Classic', 'Gainer', 'Front layout', 'Front tuck', 'Webster', 'Full twist classic', 'Cork', 'B-twist', 'Double front', 'Gainer double back'];

/** By the wall, easy ones first, as the wall tricks landed so far unlock them. A trick off the wall starts on the back, and so does the run up it. */
export const WALLS: [from: number, ...tricks: string[]][] = [
  [0, 'Wall walk', 'Drop in'], [0, 'Wall walk', 'Drop in', 'Wall walk'], [1, 'Drop in', 'Wall flip'], [1, 'Wall flip', 'Wall walk'],
  [2, 'Wall flip', 'Wall flip'], [2, 'Wall walk', 'Back tuck'], [2, 'Front layout to top', 'Drop in'], [2, 'Wall layout', 'Wall walk', 'Drop in'], [2, 'Wall walk', 'Front tuck'],
  [3, 'Front tuck to top', 'Back tuck'], [3, 'Wall layout', 'Wall flip', 'Wall walk'], [3, 'Front layout to top', 'Front tuck'], [3, 'Wall flip', 'Front tuck to top', 'Drop in'],
  [4, 'Wall full', 'Wall walk'], [4, 'Wall walk', 'Gainer layout'], [4, 'Front tuck to top', 'Back tuck', 'Wall flip'], [4, 'Drop in', 'Wall full', 'Front layout to top'], [4, 'Wall walk', 'Cork'],
  [5, 'Wall full', 'Front tuck to top', 'Gainer layout'], [5, 'Wall layout', 'Wall full', 'Wall flip'], [5, 'Front full to top', 'Drop in'], [5, 'Cork', 'Wall flip', 'Wall full'],
  [6, 'Wall double full', 'Wall walk'], [6, 'Front full to top', 'Cork', 'Wall full'], [6, 'Wall walk', 'Double back'], [6, 'Wall full', 'Front full to top', 'Back tuck', 'Wall double full'], [6, 'Front tuck to top', 'Double back', 'Wall flip'],
];
const WALL_TRICKS = ['Drop in', 'Wall flip', 'Wall layout', 'Front layout to top', 'Front tuck to top', 'Wall full', 'Wall double full', 'Wall double back', 'Front full to top'];

/** How many tricks a combo has, by how many have been landed. */
const LONG: [from: number, lengths: number[]][] = [[120, [3, 4, 4, 5, 5]], [60, [3, 3, 4, 4, 5]], [25, [3, 3, 3, 4]], [8, [2, 3, 3, 4]], [0, [2, 2, 3]]];

export function makeAsk(place: Place, n: number, you: Level): Ask {
  const r = random(`${place}#${n}`), pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  if (place === 'cliff') {
    const done = DIVES.filter((d) => you.dives[d]).length;
    return { n, tricks: [DIVES[n < 2 && !done ? n : Math.floor(r() * Math.min(DIVES.length, 3 + done))]] };
  }
  if (place === 'floor') {
    const some = PASSES.filter(([from]) => you.passBest >= from);
    return { n, tricks: (n < 2 && you.passBest < 150 ? PASSES[n] : pick(some)).slice(1) as string[] };
  }
  if (place === 'wall') {
    const done = WALL_TRICKS.filter((t) => you.tricks[t]).length;
    return { n, tricks: (n < 2 && !done ? WALLS[n] : pick(WALLS.filter(([from]) => done >= from))).slice(1) as string[] };
  }
  // Tricks within reach, joined up so each starts where the last one landed. Now and then one is new to them.
  // The more combos they have landed, the longer these get, and the more they lean on the big tricks.
  const { lines = 0 } = you, deep = Math.min(1, lines / 150);
  const long = n < 4 ? 2 : pick(LONG.find(([from]) => lines >= from)![1]), reach = Math.max(3, you.best * 0.7);
  const pool = ENTRIES.filter((e) => DEMOS[e.name].h <= reach && (you.twoHands || !(DEMOS[e.name].second || DEMOS[e.name].taps)) && e.t.to !== 'seat' && e.t.from !== 'seat');
  const known = (e: Entry) => you.tricks[e.name] > 0 || e.name === 'Back tuck' || e.name === 'Front tuck' || e.name === 'Back layout';
  const fresh = n > 1 && r() < 0.6 ? Math.floor(r() * long) : -1; // the place in it for something new
  const tricks: Entry[] = [];
  let at: Surface = 'feet';
  for (let i = 0; i < long; i++) {
    const fits = pool.filter((e) => e.t.from === at && !tricks.includes(e) && (i < long - 1 || e.t.to === 'feet')
      && (e.t.quarters > 0 || !tricks.some((t) => !t.t.quarters)) // one plain jump at most
      && (long > 2 || e.t.quarters > 1));
    const wanted = fits.filter((e) => known(e) !== (i === fresh)), sure = fits.filter(known);
    const from = wanted.length ? wanted : sure.length ? sure : fits, one = pick(from), other = pick(from);
    const next = r() < deep && DEMOS[other.name].h > DEMOS[one.name].h ? other : one;
    tricks.push(next);
    at = next.t.to;
  }
  return { n, tricks: tricks.map((e) => e.name) };
}

/** How much of the ask the latest tricks have covered. */
export function progress(ask: string[], combo: string[]): number {
  for (let n = Math.min(ask.length, combo.length); n > 0; n--) {
    if (ask.slice(0, n).every((name, i) => combo[combo.length - n + i] === name)) return n;
  }
  return 0;
}

/** Two tricks 1, three 2, four 4, five 6. The harder dives 2. A perfect fold adds one to a dive. */
export const worth = (tricks: string[]): number => (tricks.length > 1 ? tricks.length - 1 + Math.max(0, tricks.length - 3) : DIVES.indexOf(tricks[0]) > 4 ? 2 : 1);

export const MIXED = 5;
export interface Won { points: number; asked: boolean }
/** Points for the ask, worth more the longer it is, or simply for enough different tricks among the `fresh` ones: those nothing has been paid for yet. */
export function reward(ask: Ask, run: string[], fresh = run): Won | null {
  if (progress(ask.tricks, run) === ask.tricks.length) return { points: worth(ask.tricks), asked: true };
  return new Set(fresh).size >= MIXED ? { points: 2, asked: false } : null;
}
/** Pays for a combo as it grows, and for each trick in it once. */
export class Tally {
  asked = 0; // where in the combo the ask starts
  private paid = 0;

  pay(ask: Ask, combo: string[]): Won | null {
    const won = reward(ask, combo.slice(this.asked), combo.slice(this.paid));
    if (won) this.paid = combo.length; // a mix leaves the ask as far along as it was
    if (won?.asked) this.asked = combo.length;
    return won;
  }
}
