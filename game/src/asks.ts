import { ENTRIES, type Entry } from './sim/book';
import { DEMOS } from './sim/demos';
import type { Surface } from './sim/tricks';

export type Place = 'bed' | 'wall' | 'floor' | 'spot' | 'cliff';
export const PLACES: Place[] = ['bed', 'wall', 'floor', 'spot', 'cliff'];
interface At { floor: boolean; cliff: boolean; atWall: boolean; spot: boolean }
export const placeOf = (s: At): Place => (s.floor ? 'floor' : s.spot ? 'spot' : s.cliff ? 'cliff' : s.atWall ? 'wall' : 'bed');
/** One place at a time. */
export const setPlace = (s: At, p: Place): void => { [s.floor, s.spot, s.cliff, s.atWall] = [p === 'floor', p === 'spot', p === 'cliff', p === 'wall']; };
/** Whether that is the place it is at. */
export const isAt = (s: At, p: Place): boolean => (p === 'floor' ? s.floor : p === 'spot' ? s.spot : p === 'cliff' ? s.cliff : p === 'wall' && s.atWall);
/** A combo to land: tricks in a row. There is always one, and the next comes as soon as this one is landed. */
export interface Ask {
  n: number; // how many there have been here, landed or swapped
  tricks: string[];
  dive?: boolean; // the last of them is a dive
}
/** What makes a combo fit the player. */
export interface Level { best: number; tricks: Record<string, number>; twoHands: boolean; dives: Record<string, number>; passBest: number; spotBest?: number; lines?: number }

function random(seed: string): () => number {
  let s = 7;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  for (let i = 0; i < 5; i++) s = (s * 48271) % 2147483647;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

const lines = (text: string): string[][] => text.trim().split('\n').map((l) => l.trim().split(' x '));

/** Passes down the floor, easiest first. What lands facing forward goes into a roundoff, and what lands facing back into a handspring. */
export const PASSES = lines(`
  Roundoff x Back tuck
  Roundoff x Handspring
  Roundoff x Back layout
  Front tuck x Roundoff
  Roundoff x Handspring x Back tuck
  Roundoff x Handspring x Back layout
  Webster x Roundoff
  Roundoff x Full
  Roundoff x Handspring x Handspring x Back layout
  Front tuck x Roundoff x Back tuck
  Gainer x Cork
  Webster x B-twist
  B-twist x Handspring
  Roundoff x Back tuck x Back tuck
  Roundoff x Handspring x Full
  Webster x Roundoff x Back layout
  Gainer x Roundoff x Back tuck
  B-twist x Handspring x Back tuck
  Front layout x Front full
  Roundoff x Back layout x Full
  Roundoff x Double back
  B-twist x Handspring x Handspring x Back layout
  Webster x Roundoff x Handspring x Full
  Roundoff x Back 1½ x Front tuck
  Roundoff x Handspring x Double back
  Cork x Roundoff x Back layout
  Front full x Roundoff x Back layout
  Roundoff x Handspring x Double full
  Roundoff x Full x Back tuck
  Gainer x Cork x Roundoff x Full
  Roundoff x Back 1½ x Roundoff x Full
  Front layout x Rudi
  Roundoff x Full x Full
  Roundoff x Handspring x Handspring x Double back
  Roundoff x Back 1½ x Front full
  Gainer x Double cork
  Cork x Cork x Roundoff x Double back
  Front full x Roundoff x Handspring x Double full
  Roundoff x Handspring x Back tuck x Double back
  Roundoff x Back 1½ x Roundoff x Double back
  Roundoff x Back 1½ x Front double full
  Roundoff x Handspring x Triple full
  Roundoff x Full x Double back
  Cork x Double cork
  Front layout x Front full x Roundoff x Double back
  Roundoff x Handspring x Full x Double full
  Roundoff x Double back x Handspring x Back layout
  Front layout x Front double full
  Roundoff x Handspring x Back 1½ x Roundoff x Double full
  Roundoff x Double back x Double back
  Roundoff x Double full x Double full
  Front full x Roundoff x Handspring x Triple full
  Roundoff x Back 1½ x Front full x Roundoff x Double back
  Cork x Double cork x Triple cork
  Roundoff x Handspring x Double back x Triple full
  Roundoff x Double back x Handspring x Double full x Double back
`);

/** On flat ground, easiest first. A kick to end on is a tornado kick, and one to go on from a 540. */
export const TRICKING = lines(`
  540 kick x Back tuck
  Gainer x Back tuck
  540 kick x Tornado kick
  Webster x Tornado kick
  540 kick x Gainer
  Gainer x Gainer
  540 kick x B-twist
  Gainer x Cork
  B-twist x Tornado kick
  540 kick x Cork
  Cork x Back tuck
  540 kick x 540 kick x Back tuck
  Webster x B-twist
  B-twist x Cork
  Cork x Cork
  Raiz x Cork
  540 kick x Full
  B-twist x B-twist
  Cork x Full
  540 kick x Cork x Back tuck
  Aerial x B-twist
  Full x Cork
  Gainer x Cork x Tornado kick
  B-twist x Cork x Back tuck
  Cork x Cork x Cork
  Butterfly kick x Cork
  Cork x 540 kick x Full
  540 kick x B-twist x Cork
  Full x Full
  Gainer x Cork x Full
  Cork x Double cork
  Raiz x Cork x Full
  B-twist x Cork x Full
  540 kick x Cork x Double cork
  Cork x Double full
  Double cork x Cork
  Full x Cork x Double cork
  540 kick x B-twist x Double cork
  Cork x Snatch cannon
  Double full x Cork
  Cork x Cork x Double cork x Back tuck
  B-twist x Double B-twist
  Gainer x Double cork x Full
  Double cork x Double cork
  540 kick x Cork x B-twist x Double full
  Cork x Triple cork
  Raiz x Double cork x Double full
  Full x Double full x Double cork
  Double cork x Double full
  540 kick x Double cork x Cork x Double full
  Cork x Cork x Cork x Triple cork
  Double cork x Double full x Triple cork
`);
const TWO_THUMBS = /Raiz|Aerial|Butterfly|Side flip/;

/** Dives, easiest first. All of them work from any height. */
export const DIVES = ['Classic', 'Gainer', 'Front layout', 'Front tuck', 'Webster', 'Full twist classic', 'Cork', 'B-twist', 'Double front', 'Gainer double back', 'Barani', 'Gainer half', 'Double Webster', 'Rudi', 'Snatch cannon', 'Triple front', 'Gainer triple back'];

/** Off the cliff, easiest first: a dive, or tricks on the trampoline that go straight into one. They all land facing the edge. */
export const CLIFFS = lines(`
  Classic
  Gainer
  Back tuck x Classic
  Front layout
  Front tuck x Classic
  Front tuck
  Back tuck x Gainer
  Webster
  Front tuck x Front tuck
  Full twist classic
  Back layout x Full twist classic
  Back tuck x Front tuck x Classic
  Cork
  Full x Gainer
  Back tuck x Cork
  B-twist
  Back layout x B-twist
  Full x Cork
  Double front
  Double back x Gainer
  Back tuck x Full x Webster
  Gainer double back
  Double back x Double front
  Full x Back tuck x Gainer double back
  Barani
  Double back x Barani
  Back layout x Full x Gainer half
  Double full x Cork
  Double Webster
  Double back x Gainer double back
  Rudi
  Double full x Double front
  Full x Double full x B-twist
  Full x Rudi
  Snatch cannon
  Double back x Double full x Gainer double back
  Double back x Snatch cannon
  Triple front
  Double full x Rudi
  Double back x Double back x Triple front
  Gainer triple back
  Triple back x Gainer triple back
  Double full x Double back x Snatch cannon
  Full x Double back x Double full x Gainer triple back
`);

/** By the wall, easiest first. A trick off the wall starts on the back, and so does the run up it. */
export const WALLS = lines(`
  Wall walk x Drop in
  Wall walk x Drop in x Wall walk
  Drop in x Wall flip
  Wall flip x Wall walk
  Wall flip x Wall flip
  Wall walk x Back tuck
  Front layout to top x Drop in
  Wall layout x Wall walk x Drop in
  Wall walk x Front tuck
  Front tuck to top x Back tuck
  Wall layout x Wall flip x Wall walk
  Front layout to top x Front tuck
  Wall flip x Front tuck to top x Drop in
  Wall full x Wall walk
  Wall walk x Gainer layout
  Front tuck to top x Back tuck x Wall flip
  Drop in x Wall full x Front layout to top
  Wall walk x Cork
  Wall full x Front tuck to top x Gainer layout
  Wall layout x Wall full x Wall flip
  Front full to top x Drop in
  Cork x Wall flip x Wall full
  Wall double full x Wall walk
  Front full to top x Cork x Wall full
  Wall walk x Double back
  Wall full x Front full to top x Back tuck x Wall double full
  Front tuck to top x Double back x Wall flip
`);
const WALL_TRICKS = ['Drop in', 'Wall flip', 'Wall layout', 'Front layout to top', 'Front tuck to top', 'Wall full', 'Wall double full', 'Wall double back', 'Front full to top'];

/**
 * One from a list that starts easy, a little further up it for each one landed, and never the same twice running.
 * `ahead` is how far up someone starts who could do it already. At the top it keeps to the hard half.
 */
function climb<T>(list: T[], place: Place, n: number, ahead: number): T {
  const at = (k: number): number => {
    const top = Math.min(list.length, Math.max(3, Math.round(4 + ahead + k * 0.8))), from = Math.max(0, Math.min(top - 6, Math.round(list.length * 0.55)));
    return k < 2 && !ahead ? k : from + Math.floor(random(`${place}#${k}`)() * (top - from));
  };
  const now = at(n);
  return list[n && now === at(n - 1) ? (now ? now - 1 : 1) : now];
}

/** How many tricks a combo has, by how many have been landed. */
const LONG: [from: number, lengths: number[]][] = [[120, [3, 4, 4, 5, 5]], [60, [3, 3, 4, 4, 5]], [25, [3, 3, 3, 4]], [8, [2, 3, 3, 4]], [0, [2, 2, 3]]];

export function makeAsk(place: Place, n: number, you: Level): Ask {
  const r = random(`${place}#${n}`), pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  if (place === 'cliff') return { n, dive: true, tricks: climb(CLIFFS, place, n, DIVES.filter((d) => you.dives[d]).length) };
  if (place === 'floor') return { n, tricks: climb(PASSES, place, n, Math.min(12, Math.floor(you.passBest / 75))) };
  if (place === 'spot') return { n, tricks: climb(you.twoHands ? TRICKING : TRICKING.filter((c) => !c.some((t) => TWO_THUMBS.test(t))), place, n, Math.min(12, Math.floor((you.spotBest ?? 0) / 75))) };
  if (place === 'wall') return { n, tricks: climb(WALLS, place, n, 2 * WALL_TRICKS.filter((t) => you.tricks[t]).length) };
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

const diveWorth = (name: string): number => (DIVES.indexOf(name) > 11 ? 3 : DIVES.indexOf(name) > 4 ? 2 : 1);
/** Two tricks 1, three 2, four 4, five 6. The harder dives 2, the hardest 3, and one more for each trick before it. A perfect fold adds one to a dive. */
export const worth = ({ tricks, dive }: Pick<Ask, 'tricks' | 'dive'>): number =>
  (dive || tricks.length < 2 ? diveWorth(tricks[tricks.length - 1]) + tricks.length - 1 : tricks.length - 1 + Math.max(0, tricks.length - 3));
/** How far along it is while she is still on the trampoline. The dive itself can't have been done yet. */
export const soFar = ({ tricks, dive }: Ask, combo: string[]): number => progress(dive ? tricks.slice(0, -1) : tricks, combo);

export const MIXED = 5;
export interface Won { points: number; asked: boolean }
/** Points for the ask, worth more the longer it is, or simply for enough different tricks among the `fresh` ones: those nothing has been paid for yet. */
export function reward(ask: Ask, run: string[], fresh = run, done = true): Won | null {
  if (done && progress(ask.tricks, run) === ask.tricks.length) return { points: worth(ask), asked: true };
  return new Set(fresh).size >= MIXED ? { points: 2, asked: false } : null;
}
/** Pays for a combo as it grows, and for each trick in it once. */
export class Tally {
  asked = 0; // where in the combo the ask starts
  private paid = 0;

  pay(ask: Ask, combo: string[]): Won | null {
    const won = reward(ask, combo.slice(this.asked), combo.slice(this.paid), !ask.dive);
    if (won) this.paid = combo.length; // a mix leaves the ask as far along as it was
    if (won?.asked) this.asked = combo.length;
    return won;
  }
}
